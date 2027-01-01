import { randomUUID } from 'node:crypto';
import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import CompanyLocation from '@/models/CompanyLocation';
import Business from '@/models/Business';
import StockPoint from '@/models/StockPoint';
import StockMovement from '@/models/StockMovement';
import DocSetup from '@/models/DocSetup';
import StoreDeliveryChallan, { DC_STATUS, MODULE, RECEIVING_STATUS } from '@/models/StoreDeliveryChallan';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import StoreInvoiceDraft from '@/models/StoreInvoiceDraft';
import StoreInvoiceReversal from '@/models/StoreInvoiceReversal';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { Customer } from '@/lib/contacts';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import { nextDocNumber, nextSeriesNumber } from '@/lib/docnumber';
import { gstModeForLocations, resolveLineGst } from '@/lib/storeGst';
import { applyStoreTotals, finalPayableRounding, GST_MODE, r2 } from '@/lib/storeSell';
import { businessOfLocation, groupBusinessIds } from '@/lib/storeLocations';
import { barcodeWspRate, storeInvoiceForDisplay, storeLineMetadata, gstSlabLabel } from '@/lib/storeDocumentView';
import { withTransaction } from '@/lib/inventory';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { resolveRefLabels } from '@/lib/refLabels';
import { escapeRegex } from '@/lib/validate';
import { salesInvoiceRounding } from '@/lib/gstzen/salesInvoiceRounding';
import { transportDetails } from '@/lib/gstzen/invoiceMapper';
import { gstzenQueueFields, statutorySummary } from '@/lib/gstzen/service';
import { barcodeLocked, ChallanStockError, challanStockResponse, guardInvoiceBarcodes, otherReservation, unreservedStock } from '@/lib/deliveryChallanReservations';
import { blockedInterStoreStock } from '@/lib/interStoreStockAvailability';

const SCREEN = { screen: SCREENS.IS_WSP_BILLING, label: 'inter store WSP billing' };
const json = (d, s = 200) => Response.json(d, { status: s });

const customerNameOf = (c) => {
  const biz = String(c?.businessName || '').trim();
  const person = [c?.firstName, c?.middleName, c?.lastName].filter(Boolean).join(' ').trim();
  return biz || person || 'Customer';
};

const customerAddressOf = (c) => [
  c?.billingAddressLine1,
  c?.billingAddressLine2,
  c?.billingCity,
  c?.billingState,
  c?.billingZipCode,
].filter(Boolean).join(', ');

/**
 * Deduct billed WSP quantities directly from the source store's IN_STOCK
 * barcodeLabel rows inside the transaction (customer sale, no IN_TRANSIT hold).
 */
async function deductCustomerWspStock({ invoice, dc, line, sourceFilter, user, session }) {
  await guardInvoiceBarcodes([line], invoice, session);
  const candidates = await BarcodeLabel.find({
    ...sourceFilter,
    $or: [{ barcodeNo: line.barcodeNo }, { barcodeGenerated: line.barcodeNo }],
    status: BARCODE_STATUS.IN_STOCK,
    qtyNum: { $gt: 0 },
  }).sort({ createdAt: 1, _id: 1 }).session(session).lean();
  const locked = otherReservation(candidates);
  if (locked) throw barcodeLocked(locked);
  const blocked = await blockedInterStoreStock(candidates, session);
  const rows = candidates.filter(row => !blocked.has(String(row._id)));

  let remaining = r2(line.qty);
  const moves = [];
  const ledger = [];

  for (const row of rows) {
    if (remaining <= 0) break;
    const take = r2(Math.min(remaining, Number(row.qtyNum) || 0));
    if (take <= 0) continue;

    const afterQty = r2((Number(row.qtyNum) || 0) - take);
    const nextStatus = afterQty <= 0 ? BARCODE_STATUS.SOLD : BARCODE_STATUS.IN_STOCK;

    const updated = await BarcodeLabel.collection.updateOne(
      { _id: row._id, ...unreservedStock, qtyNum: row.qtyNum, status: BARCODE_STATUS.IN_STOCK },
      {
        $set: {
          qtyNum: afterQty,
          qty: String(afterQty),
          status: nextStatus,
          ...(afterQty <= 0 ? { billingId: invoice._id, billingNo: invoice.invoiceNo, soldAt: invoice.invoiceDate } : {}),
          updatedAt: new Date(),
        },
      },
      { session }
    );
    if (!updated.modifiedCount) {
      throw new Error(`Stock changed for barcode ${line.barcodeNo}. Please reload and retry.`);
    }

    moves.push({ barcodeId: String(row._id), qty: take, statusBefore: BARCODE_STATUS.IN_STOCK, sourcePoint: dc.stockPointId });
    ledger.push({
      businessId: invoice.businessId || null,
      finYear: invoice.finYear || '',
      type: 'WSP_SALE',
      barcodeId: row._id,
      barcodeNo: row.barcodeNo || row.barcodeGenerated || line.barcodeNo,
      itemId: row.itemId || line.itemId || null,
      itemCode: row.itemCode || line.itemCode || '',
      itemName: row.printDescription || row.supplierDescription || line.itemName || '',
      uom: row.uom || row.uomType || line.uom || '',
      batchType: row.batchType || '',
      qty: -take,
      fromLocationId: invoice.locationId || null,
      toLocationId: null,
      statusBefore: BARCODE_STATUS.IN_STOCK,
      statusAfter: nextStatus,
      refModel: 'storeSalesInvoice',
      refId: invoice._id,
      refNo: invoice.invoiceNo,
      reason: `WSP Billing to customer ${invoice.customerName || ''} (${dc.dcNo})`,
      userName: user?.name || '',
      userEmail: user?.email || '',
      at: new Date(),
    });

    remaining = r2(remaining - take);
  }

  if (remaining > 0) {
    throw new Error(`Insufficient stock at source location for barcode ${line.barcodeNo}.`);
  }

  if (ledger.length) {
    await StockMovement.insertMany(ledger, { session, ordered: true });
  }
  return moves;
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session,
    ...SCREEN,
    action: PERM.READ,
    businessId: scope.businessId || sp.get('business'),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (sp.get('drafts') === '1') {
    const draftFilter = { billingType: 'wsp' };
    if (scope.businessId) draftFilter.businessId = String(scope.businessId);
    if (scope.locationId) draftFilter.locationId = String(scope.locationId);
    const drafts = await StoreInvoiceDraft.find(draftFilter).sort({ updatedAt: -1 }).limit(30).lean();
    return json({ drafts });
  }

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(200, Math.max(1, Number(sp.get('perPage') || 20)));

  const filter = { module: MODULE, billingType: 'wsp' };
  const and = [];

  const b = scope.businessId || sp.get('business');
  if (b && isValidObjectId(b)) {
    const group = await groupBusinessIds(b);
    const ids = (group.length ? group : [b]).map((id) => new Types.ObjectId(String(id)));
    filter.businessId = { $in: ids };
  }
  if (sp.get('finYear')) filter.finYear = sp.get('finYear');

  if (scope.locationIds?.length) {
    const locOids = scope.locationIds.map((id) => new Types.ObjectId(String(id)));
    filter.locationId = locOids.length === 1 ? locOids[0] : { $in: locOids };
  }

  if (isValidObjectId(sp.get('sourceBusinessId'))) filter.businessId = new Types.ObjectId(sp.get('sourceBusinessId'));
  if (isValidObjectId(sp.get('fromLocationId'))) filter.locationId = new Types.ObjectId(sp.get('fromLocationId'));
  if (isValidObjectId(sp.get('customerId'))) filter.customerId = new Types.ObjectId(sp.get('customerId'));
  if (sp.get('status')) filter.status = sp.get('status');

  const startDate = sp.get('startDate');
  const endDate = sp.get('endDate');
  if (startDate) filter.invoiceDate = { ...(filter.invoiceDate || {}), $gte: new Date(startDate) };
  if (endDate) filter.invoiceDate = { ...(filter.invoiceDate || {}), $lte: new Date(endDate + 'T23:59:59') };

  const search = (sp.get('search') || '').trim();
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    and.push({
      $or: [
        { invoiceNo: rx },
        { wspBillNo: rx },
        { deliveryChallanNos: rx },
        { customerName: rx },
        { customerGstn: rx },
        { customerPhone: rx },
        { toLocationName: rx },
        { 'items.barcodeNo': rx },
        { remarks: rx },
      ],
    });
  }

  if (and.length) filter.$and = and;

  const [total, docs, sumsArr] = await Promise.all([
    StoreSalesInvoice.countDocuments(filter),
    StoreSalesInvoice.find(filter)
      .sort({ invoiceDate: -1, createdAt: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean(),
    StoreSalesInvoice.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalQty: { $sum: { $ifNull: ['$totalQty', 0] } },
          taxableValue: { $sum: { $ifNull: ['$taxableValue', 0] } },
          gstTotal: {
            $sum: {
              $add: [
                { $ifNull: ['$igstTotal', 0] },
                { $ifNull: ['$cgstTotal', 0] },
                { $ifNull: ['$sgstTotal', 0] },
              ],
            },
          },
          netValue: { $sum: { $ifNull: ['$netValue', 0] } },
        },
      },
    ]),
  ]);

  const bizIds = [...new Set(docs.map((d) => d.businessId).filter(isValidObjectId).map(String))];
  const bizDocs = bizIds.length
    ? await Business.find({ _id: { $in: bizIds } }).select('name businessPrintName').lean()
    : [];
  const bizNameById = new Map(bizDocs.map((bz) => [String(bz._id), bz.businessPrintName || bz.name || '']));

  const labels = await resolveRefLabels(docs);
  const rows = docs.map((row) => {
    const safe = storeInvoiceForDisplay(row);
    const gstAmount = r2((row.igstTotal || 0) + (row.cgstTotal || 0) + (row.sgstTotal || 0));
    return {
      ...safe,
      _id: String(row._id),
      wspBillNo: row.wspBillNo || row.invoiceNo,
      sourceBusinessName: bizNameById.get(String(row.businessId || '')) || '',
      customerName: row.customerName || row.toLocationName || '',
      customerGstn: row.customerGstn || '',
      customerPhone: row.customerPhone || '',
      linkedDcId: row.deliveryChallanIds?.[0] ? String(row.deliveryChallanIds[0]) : '',
      linkedDcNo: (row.deliveryChallanNos || []).join(', '),
      itemCount: Array.isArray(row.items) ? row.items.length : 0,
      gstAmount,
      statutory: statutorySummary(row),
    };
  });

  const s = sumsArr[0] || {};
  return json({
    rows,
    labels,
    summary: {
      count: total,
      totalQty: r2(s.totalQty || 0),
      taxableValue: r2(s.taxableValue || 0),
      gstTotal: r2(s.gstTotal || 0),
      netValue: r2(s.netValue || 0),
    },
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    perPage,
  });
}

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json().catch(() => ({}));
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const businessId = scope.businessId || body.business;
  const locationId = scope.locationId || body.location;

  const createDenied = await screenDenial({
    session,
    ...SCREEN,
    action: PERM.CREATE,
    businessId,
  });
  if (createDenied) return json({ error: createDenied.message, code: createDenied.code }, 403);

  const data = body.data || {};
  const intent = data.intent === 'draft' ? 'draft' : 'post';

  if (!isValidObjectId(businessId)) return json({ error: 'Select the source company.' }, 422);
  if (!isValidObjectId(locationId)) return json({ error: 'Select the source location.' }, 422);

  // Save draft without consuming document numbers or moving stock
  if (intent === 'draft') {
    const draftKey = String(data.draftId || '').trim() || `wsp-${session.id || 'user'}-${randomUUID()}`;
    const cleanItems = (Array.isArray(data.items) ? data.items : []).map((it) => ({
      barcodeNo: String(it?.barcodeNo || '').trim(),
      itemCode: String(it?.itemCode || '').trim(),
      itemName: String(it?.itemName || '').trim(),
      supplierDescription: String(it?.supplierDescription || '').trim(),
      hsn: String(it?.hsn || '').trim(),
      uom: String(it?.uom || '').trim(),
      uomType: String(it?.uomType || '').trim(),
      availableQty: Number(it?.availableQty) || 0,
      qty: Number(it?.qty) || 0,
      wspRate: Number(it?.wspRate) || 0,
      discountPct: Number(it?.discountPct) || 0,
      roffDiscount: Number(it?.roffDiscount) || 0,
      gstPct: Number(it?.gstPct) || 0,
      image: String(it?.image || ''),
      remarks: String(it?.remarks || '').trim(),
    }));
    await StoreInvoiceDraft.updateOne(
      { _id: draftKey },
      {
        $set: {
          billingType: 'wsp',
          businessId: String(businessId),
          locationId: String(locationId),
          customerId: String(data.customerId || ''),
          customerName: String(data.customerName || ''),
          customerGstn: String(data.customerGstn || ''),
          customerPhone: String(data.customerPhone || ''),
          customerState: String(data.customerState || ''),
          customerAddress: String(data.customerAddress || ''),
          stockPointId: String(data.stockPointId || ''),
          invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : new Date(),
          remarks: String(data.remarks || '').trim(),
          transport: data.transport || null,
          items: cleanItems,
          createdBy: session.name || session.email || '',
        },
      },
      { upsert: true }
    );
    return json({ ok: true, draft: true, draftId: draftKey });
  }

  // Strict Customer WSP Bill validation
  const errors = {};
  if (!isValidObjectId(data.customerId)) errors.customerId = 'Select a customer for WSP Billing.';
  if (!data.invoiceDate || !Number.isFinite(new Date(data.invoiceDate).valueOf())) errors.invoiceDate = 'Billing date is required.';
  if (!isValidObjectId(data.stockPointId)) errors.stockPointId = 'Select the source stock point.';
  const reqItems = Array.isArray(data.items) ? data.items : [];
  if (!reqItems.length) errors.items = 'Add at least one barcode item.';
  if (Object.keys(errors).length) return json({ errors, error: Object.values(errors)[0] }, 422);

  // Idempotency key prevents double DC / Invoice on repeated clicks or retries
  const postingKey = typeof data.postingKey === 'string' && /^[a-zA-Z0-9-]{16,80}$/.test(data.postingKey)
    ? data.postingKey
    : '';
  if (!postingKey) {
    return json({ error: 'Missing posting key. Please reload the page and submit again.' }, 422);
  }
  const keyScope = { businessId, locationId, postingKey };
  if (await StoreInvoiceReversal.exists(keyScope)) {
    return json({ error: 'This WSP bill was reversed. Start a new bill.' }, 409);
  }
  const existing = await StoreSalesInvoice.findOne(keyScope).lean();
  if (existing) {
    return json({
      ok: true,
      id: String(existing._id),
      invoiceNo: existing.invoiceNo,
      wspBillNo: existing.wspBillNo || existing.invoiceNo,
      dcId: existing.deliveryChallanIds?.[0] ? String(existing.deliveryChallanIds[0]) : '',
      dcNo: (existing.deliveryChallanNos || [])[0] || '',
      customerName: existing.customerName || '',
      netValue: existing.netValue,
      duplicatePrevented: true,
    });
  }

  let validatedTransport = null;
  if (data.transport && typeof data.transport === 'object' && Object.values(data.transport).some((v) => String(v ?? '').trim() !== '')) {
    try {
      const cleanTransport = Object.fromEntries(
        ['mode', 'distance', 'transporterId', 'transporterName', 'vehicleNo', 'vehicleType', 'documentNo', 'documentDate']
          .map((k) => [k, String(data.transport[k] ?? '').trim().slice(0, 100)])
      );
      transportDetails(cleanTransport);
      validatedTransport = cleanTransport;
    } catch (err) {
      return json({ error: err.message || 'Check transport details for E-Way Bill.' }, 422);
    }
  }

  const [source, customer, fromPoint] = await Promise.all([
    CompanyLocation.findById(locationId).lean(),
    Customer.findOne({ _id: data.customerId, contactKind: 'Customer' }).lean(),
    StockPoint.exists({ _id: data.stockPointId, businessId, locationId }),
  ]);
  if (!source) return json({ error: 'Source location not found.' }, 422);
  if (!customer) return json({ error: 'Selected customer was not found.' }, 422);
  if (!fromPoint) return json({ error: 'Check the source stock point.' }, 422);

  const sourceOwner = await businessOfLocation(locationId);
  if (sourceOwner && String(sourceOwner) !== String(businessId)) {
    return json({ error: 'Source location belongs to a different company.' }, 422);
  }

  const customerName = customerNameOf(customer);
  const customerGstn = String(customer.gstNo || '').trim().toUpperCase();
  const customerPhone = String(customer.billingMobile || customer.billingAlternateContactNumber || '').trim();
  const customerState = String(customer.billingState || '').trim();
  const customerAddress = customerAddressOf(customer);

  const [modifyRateDenied, applyDiscDenied] = await Promise.all([
    screenDenial({ session, ...SCREEN, action: PERM.MODIFY_WSP_RATE, businessId }),
    screenDenial({ session, ...SCREEN, action: PERM.APPLY_DISCOUNT, businessId }),
  ]);
  const canModifyWspRate = !modifyRateDenied;
  const canApplyDiscount = !applyDiscDenied;

  const mode = gstModeForLocations(source, { state: customerState, gstin: customerGstn }) || GST_MODE.CGST_SGST;
  const sourceFilter = challanSourceFilter({ businessId, locationId, stockPoint: data.stockPointId });
  const finYear = String(body.finYear || '').trim();

  // Validate & build lines with strict explicit WSP pricing
  const seen = new Set();
  const lines = [];
  try {
    await guardInvoiceBarcodes(reqItems, { businessId, locationId });
  } catch (err) {
    if (err instanceof ChallanStockError) return challanStockResponse(err);
    throw err;
  }
  for (let i = 0; i < reqItems.length; i++) {
    const raw = reqItems[i];
    const barcodeNo = String(raw?.barcodeNo || '').trim();
    const qty = r2(Number(raw?.qty) || 0);
    if (!barcodeNo) return json({ error: `Line ${i + 1}: Barcode number is required.` }, 422);
    if (!(qty > 0)) return json({ error: `Line ${i + 1} (${barcodeNo}): Billing quantity must be greater than zero.` }, 422);

    const stockCandidates = await BarcodeLabel.find({
      ...sourceFilter,
      $or: [{ barcodeNo }, { barcodeGenerated: barcodeNo }],
      status: BARCODE_STATUS.IN_STOCK,
      qtyNum: { $gt: 0 },
    }).sort({ createdAt: 1, _id: 1 }).lean();
    const locked = otherReservation(stockCandidates);
    if (locked) return challanStockResponse(barcodeLocked(locked));
    const blocked = await blockedInterStoreStock(stockCandidates);
    const stockRows = stockCandidates.filter(row => !blocked.has(String(row._id)));

    if (!stockRows.length) {
      return json({ error: `Barcode ${barcodeNo} is not available in stock at the selected source location.` }, 422);
    }
    const row = stockRows[0];
    const canonicalCode = row.barcodeNo || barcodeNo;
    if (seen.has(canonicalCode.toLowerCase())) {
      return json({ error: `Duplicate barcode ${canonicalCode} in WSP bill.` }, 422);
    }
    seen.add(canonicalCode.toLowerCase());

    const available = r2(stockRows.reduce((sum, r) => sum + (Number(r.qtyNum) || 0), 0));
    if (qty > available) {
      return json({ error: `Billing quantity (${qty}) exceeds available stock (${available}) for ${canonicalCode}.` }, 422);
    }

    const masterWsp = barcodeWspRate(row);
    const submittedRate = raw?.wspRate !== undefined && raw?.wspRate !== '' && raw?.wspRate !== null
      ? r2(Number(raw.wspRate))
      : null;

    let unitRate = masterWsp;
    if (submittedRate !== null && Number.isFinite(submittedRate) && submittedRate > 0) {
      const changed = masterWsp === null || Math.abs(submittedRate - masterWsp) > 0.009;
      if (changed) {
        if (!canModifyWspRate) {
          return json({ error: modifyRateDenied?.message || `You do not have permission to modify the WSP rate for ${canonicalCode}.`, code: 'MODIFY_WSP_RATE_FORBIDDEN' }, 403);
        }
        unitRate = submittedRate;
      }
    }

    if (!unitRate || unitRate <= 0) {
      return json({ error: `WSP rate is not configured for this barcode (${canonicalCode}).` }, 422);
    }

    const discountPct = Math.max(0, Math.min(100, r2(Number(raw?.discountPct) || 0)));
    const roffDiscount = Math.max(0, r2(Number(raw?.roffDiscount) || 0));
    if ((discountPct > 0 || roffDiscount > 0) && !canApplyDiscount) {
      return json({ error: applyDiscDenied?.message || 'You do not have permission to apply discounts on WSP bills.', code: 'APPLY_DISCOUNT_FORBIDDEN' }, 403);
    }

    const meta = await storeLineMetadata(row);
    const hsn = String(row.hsn || row.hsnCode || raw?.hsn || '').trim();
    const baseLine = {
      ...meta,
      lineId: randomUUID(),
      barcodeNo: canonicalCode,
      barcodeId: String(row._id),
      supplierDescription: String(row.supplierDescription || row.printDescription || '').trim(),
      hsn,
      uom: row.uom || row.uomType || raw?.uom || '',
      uomType: row.uomType || '',
      qty,
      unitRate,
      wspRate: unitRate,
      discountPct,
      roffDiscount,
      gstPct: 0,
      remarks: String(raw?.remarks || '').trim(),
      billedQty: qty,
      returnedQty: 0,
      debitedQty: 0,
      stockMoves: [],
    };
    const tax = await resolveLineGst({ businessId, documentMode: mode, line: baseLine });
    lines.push({
      ...baseLine,
      gstPct: tax.gstPct,
      gstSlab: await gstSlabLabel(businessId, baseLine),
    });
  }

  const dcTotals = applyStoreTotals(lines, { mode });
  const discountTotal = r2(
    dcTotals.items.reduce(
      (sum, l) => sum + ((Number(l.discount) || 0) * (Number(l.qty) || 0)) + ((Number(l.roffDiscount) || 0) * (Number(l.qty) || 0)),
      0
    )
  );
  const actor = session.name || session.email || '';
  const billDate = new Date(data.invoiceDate);

  const hasDocSetup = await DocSetup.exists({
    documentType: 'Inter Store Sales Invoice',
    $or: [{ businessId }, { companyId: businessId }],
    ...(finYear ? { finYear } : {}),
    status: { $ne: false },
  });

  const dcId = new Types.ObjectId();
  const invoiceId = new Types.ObjectId();
  let dcNo = '';
  let invoiceNo = '';
  let finalNetValue = dcTotals.netValue;

  try {
    await withTransaction(async (dbSession) => {
      if (!dbSession) {
        throw new Error('WSP Billing requires MongoDB transactions.');
      }
      if (await StoreInvoiceReversal.exists(keyScope).session(dbSession)) {
        throw new Error('This WSP bill was reversed. Start a new bill.');
      }

      // Allocate inside the transaction so rolled-back bills never burn ISDC/ or invoice numbers
      dcNo = await nextSeriesNumber(StoreDeliveryChallan, 'dcNo', 'ISDC/', {
        scope: { businessId, locationId, finYear },
        pad: 4,
      }, dbSession);
      invoiceNo = hasDocSetup
        ? await nextDocNumber(StoreSalesInvoice, 'invoiceNo', 'Inter Store Sales Invoice', {
          businessId, locationId, finYear,
        }, dbSession)
        : await nextSeriesNumber(StoreSalesInvoice, 'invoiceNo', 'ISSI/', {
          scope: { businessId, locationId, finYear },
          pad: 4,
        }, dbSession);

      // 1. Auto-create linked Delivery Challan addressed to the CUSTOMER
      const dcDoc = {
        _id: dcId,
        module: MODULE,
        dcType: 'transfer',
        billingType: 'wsp',
        businessId,
        fromBusinessId: businessId,
        locationId,
        finYear,
        toBusinessId: null,
        toLocationId: null,
        toStockPointId: null,
        toLocationName: customerName,
        customerGstn,
        customerAddress,
        dcNo,
        dcDate: billDate,
        stockPointId: data.stockPointId,
        remarks: String(data.remarks || '').trim(),
        gstMode: mode,
        taxableValue: dcTotals.taxableValue,
        igstTotal: dcTotals.igstTotal,
        cgstTotal: dcTotals.cgstTotal,
        sgstTotal: dcTotals.sgstTotal,
        roundOff: dcTotals.roundOff,
        totalQty: dcTotals.totalQty,
        netValue: dcTotals.netValue,
        postingStage: 'invoice',
        status: DC_STATUS.INVOICED,
        receivingStatus: RECEIVING_STATUS.ACCEPTED,
        salesInvoiceId: invoiceId,
        items: dcTotals.items,
        createdBy: actor,
      };

      const baseInvoiceForStock = {
        _id: invoiceId,
        invoiceNo,
        invoiceDate: billDate,
        businessId,
        locationId,
        finYear,
        customerName,
      };

      // 2. Deduct billed stock directly from source store (Customer Sale)
      const billedItems = [];
      for (const item of dcTotals.items) {
        const moves = await deductCustomerWspStock({
          invoice: baseInvoiceForStock,
          dc: dcDoc,
          line: item,
          sourceFilter,
          user: session,
          session: dbSession,
        });
        billedItems.push({
          ...item,
          challanId: String(dcId),
          challanLineId: String(item.lineId),
          dcNo,
          stockPointId: data.stockPointId,
          locationId,
          stockMoves: moves,
        });
      }

      dcDoc.items = billedItems.map((l) => ({ ...l, billedQty: l.qty }));
      await StoreDeliveryChallan.create([dcDoc], { session: dbSession });

      // 3. Create linked Sales Invoice (billingType: 'wsp') for the CUSTOMER
      const posted = {
        _id: invoiceId,
        module: MODULE,
        billingType: 'wsp',
        wspBillNo: invoiceNo,
        businessId,
        locationId,
        finYear,
        toBusinessId: null,
        toLocationId: null,
        toLocationName: customerName,
        customerId: customer._id,
        customerName,
        customerGstn,
        customerPhone,
        customerState,
        customerAddress,
        invoiceNo,
        postingKey,
        stockReceiptDeferred: false,
        invoiceDate: billDate,
        deliveryChallanIds: [dcId],
        deliveryChallanNos: [dcNo],
        gstMode: mode,
        discountTotal,
        taxableValue: dcTotals.taxableValue,
        igstTotal: dcTotals.igstTotal,
        cgstTotal: dcTotals.cgstTotal,
        sgstTotal: dcTotals.sgstTotal,
        roundOff: dcTotals.roundOff,
        totalQty: dcTotals.totalQty,
        netValue: dcTotals.netValue,
        remarks: String(data.remarks || '').trim(),
        status: 'confirmed',
        receivingStatus: RECEIVING_STATUS.ACCEPTED,
        items: billedItems,
        createdBy: actor,
      };

      Object.assign(posted, salesInvoiceRounding(posted, { allocateLineRoundOff: true })?.fields);
      const payable = finalPayableRounding(posted.netValue);
      posted.payableRounding = payable.adjustment;
      posted.netValue = payable.payableAmount;
      finalNetValue = posted.netValue;

      const ewbValue = Number(posted.netValue) - Number(posted.roundOff || 0) - Number(posted.payableRounding || 0);
      const queueFields = gstzenQueueFields({ auto: false, ewbRequired: ewbValue > 50000 });
      if (validatedTransport && queueFields.gstzen) {
        queueFields.gstzen.transport = validatedTransport;
      }

      await StoreSalesInvoice.create([{ ...posted, ...queueFields }], { session: dbSession });

      if (data.draftId) {
        await StoreInvoiceDraft.deleteOne({ _id: String(data.draftId) }, { session: dbSession });
      }
    });
  } catch (err) {
    const retried = await StoreSalesInvoice.findOne(keyScope).lean();
    if (retried) {
      return json({
        ok: true,
        id: String(retried._id),
        invoiceNo: retried.invoiceNo,
        wspBillNo: retried.wspBillNo || retried.invoiceNo,
        dcId: retried.deliveryChallanIds?.[0] ? String(retried.deliveryChallanIds[0]) : '',
        dcNo: (retried.deliveryChallanNos || [])[0] || '',
        customerName: retried.customerName || '',
        netValue: retried.netValue,
        duplicatePrevented: true,
      });
    }
    if (err instanceof ChallanStockError) return challanStockResponse(err);
    return json({ error: err.message || 'Could not generate WSP Bill.' }, 409);
  }

  return json({
    ok: true,
    id: String(invoiceId),
    invoiceNo,
    wspBillNo: invoiceNo,
    dcId: String(dcId),
    dcNo,
    customerName,
    netValue: finalNetValue,
  });
}

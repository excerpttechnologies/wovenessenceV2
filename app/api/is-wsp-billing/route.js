import { randomUUID } from 'node:crypto';
import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import StockPoint from '@/models/StockPoint';
import DocSetup from '@/models/DocSetup';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import StoreDeliveryChallan, { DC_STATUS, MODULE, RECEIVING_STATUS } from '@/models/StoreDeliveryChallan';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import StoreInvoiceDraft from '@/models/StoreInvoiceDraft';
import StoreInvoiceReversal from '@/models/StoreInvoiceReversal';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import { nextDocNumber, nextSeriesNumber } from '@/lib/docnumber';
import { gstModeForLocations, resolveLineGst } from '@/lib/storeGst';
import { applyStoreTotals, finalPayableRounding, GST_MODE, r2 } from '@/lib/storeSell';
import { businessOfLocation, effectiveGstinOf, groupBusinessIds, isDestinationStore } from '@/lib/storeLocations';
import { barcodeWspRate, storeInvoiceForDisplay, storeLineMetadata, gstSlabLabel } from '@/lib/storeDocumentView';
import { withTransaction } from '@/lib/inventory';
import { postStoreInvoiceLine } from '@/lib/storeStock';
import { createPurchaseInvoiceFromInvoice } from '@/lib/interStoreWorkflow';
import { postStoreSharingJournal, priceStoreStock, sharedStoreInvoiceLine, storeCustomerPricing } from '@/lib/storeProfitSharing';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { resolveRefLabels } from '@/lib/refLabels';
import { escapeRegex } from '@/lib/validate';
import { salesInvoiceRounding } from '@/lib/gstzen/salesInvoiceRounding';
import { transportDetails } from '@/lib/gstzen/invoiceMapper';
import { gstzenQueueFields, statutorySummary } from '@/lib/gstzen/service';

const SCREEN = { screen: SCREENS.IS_WSP_BILLING, label: 'inter store WSP billing' };
const json = (d, s = 200) => Response.json(d, { status: s });

const addressOf = (loc) => [
  loc?.addressLine1, loc?.addressLine2, loc?.city, loc?.state, loc?.zipCode,
].filter(Boolean).join(', ');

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

  // Return saved WSP drafts for the active source store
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

  // Top-bar location access scope (either end of the bill)
  if (scope.locationIds?.length) {
    const locOids = scope.locationIds.map((id) => new Types.ObjectId(String(id)));
    const matchVal = locOids.length === 1 ? locOids[0] : { $in: locOids };
    and.push({ $or: [{ locationId: matchVal }, { toLocationId: matchVal }] });
  }

  // Explicit filters
  if (isValidObjectId(sp.get('sourceBusinessId'))) filter.businessId = new Types.ObjectId(sp.get('sourceBusinessId'));
  if (isValidObjectId(sp.get('fromLocationId'))) filter.locationId = new Types.ObjectId(sp.get('fromLocationId'));
  if (isValidObjectId(sp.get('toBusinessId'))) filter.toBusinessId = new Types.ObjectId(sp.get('toBusinessId'));
  if (isValidObjectId(sp.get('toLocationId'))) filter.toLocationId = new Types.ObjectId(sp.get('toLocationId'));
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
        { toLocationName: rx },
        { customerName: rx },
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

  // Enrich linked Purchase Invoice numbers in one batch query
  const piIds = [...new Set(docs.map((d) => d.purchaseInvoiceId).filter(isValidObjectId).map(String))];
  const pis = piIds.length
    ? await PurchaseInvoice.find({ _id: { $in: piIds } }).select('purchaseInvoiceNo status').lean()
    : [];
  const piById = new Map(pis.map((p) => [String(p._id), p]));

  const bizIds = [...new Set(docs.flatMap((d) => [d.businessId, d.toBusinessId]).filter(isValidObjectId).map(String))];
  const bizDocs = bizIds.length
    ? await Business.find({ _id: { $in: bizIds } }).select('name businessPrintName').lean()
    : [];
  const bizNameById = new Map(bizDocs.map((bz) => [String(bz._id), bz.businessPrintName || bz.name || '']));

  const labels = await resolveRefLabels(docs);
  const rows = docs.map((row) => {
    const safe = storeInvoiceForDisplay(row);
    const pi = row.purchaseInvoiceId ? piById.get(String(row.purchaseInvoiceId)) : null;
    const gstAmount = r2((row.igstTotal || 0) + (row.cgstTotal || 0) + (row.sgstTotal || 0));
    return {
      ...safe,
      _id: String(row._id),
      wspBillNo: row.wspBillNo || row.invoiceNo,
      sourceBusinessName: bizNameById.get(String(row.businessId || '')) || '',
      toBusinessName: bizNameById.get(String(row.toBusinessId || '')) || '',
      linkedDcId: row.deliveryChallanIds?.[0] ? String(row.deliveryChallanIds[0]) : '',
      linkedDcNo: (row.deliveryChallanNos || []).join(', '),
      purchaseInvoiceNo: pi?.purchaseInvoiceNo || '',
      purchaseInvoiceStatus: pi?.status || '',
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
          toBusinessId: String(data.toBusinessId || ''),
          toLocationId: String(data.toLocationId || ''),
          stockPointId: String(data.stockPointId || ''),
          toStockPointId: String(data.toStockPointId || ''),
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

  // Strict posting validation
  const errors = {};
  if (!isValidObjectId(data.toLocationId)) errors.toLocationId = 'Destination location is required.';
  if (!data.invoiceDate || !Number.isFinite(new Date(data.invoiceDate).valueOf())) errors.invoiceDate = 'Billing date is required.';
  if (isValidObjectId(data.toLocationId) && String(data.toLocationId) === String(locationId)) {
    errors.toLocationId = 'Destination location must be different from source location.';
  }
  if (!isValidObjectId(data.stockPointId) || !isValidObjectId(data.toStockPointId)) {
    errors.stockPointId = 'Select both source and destination stock points.';
  }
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
      purchaseInvoiceId: existing.purchaseInvoiceId ? String(existing.purchaseInvoiceId) : '',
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

  const [source, destination] = await Promise.all([
    CompanyLocation.findById(locationId).lean(),
    CompanyLocation.findById(data.toLocationId).lean(),
  ]);
  if (!source) return json({ error: 'Source location not found.' }, 422);
  if (!destination) return json({ error: 'Destination location not found.' }, 422);

  const sourceOwner = await businessOfLocation(locationId);
  if (sourceOwner && String(sourceOwner) !== String(businessId)) {
    return json({ error: 'Source location belongs to a different company.' }, 422);
  }
  if (!(await isDestinationStore(businessId, data.toLocationId))) {
    return json({ error: 'Destination location belongs to an unrelated company.' }, 422);
  }

  const [sourceBiz, destBiz] = await Promise.all([
    Business.findById(source.businessId || businessId).select('gstin name businessPrintName').lean(),
    Business.findById(destination.businessId).select('gstin name businessPrintName').lean(),
  ]);
  const srcGstin = effectiveGstinOf(source, sourceBiz);
  const dstGstin = effectiveGstinOf(destination, destBiz);
  if (srcGstin && dstGstin && srcGstin === dstGstin) {
    return json({
      error: 'Source and destination share the same GSTIN. Use Stock Transfers instead of generating a taxable WSP Sales Invoice.',
      code: 'SAME_GSTIN_TRANSFER_REQUIRED',
    }, 422);
  }

  const [fromPoint, toPoint] = await Promise.all([
    StockPoint.exists({ _id: data.stockPointId, businessId, locationId }),
    StockPoint.exists({ _id: data.toStockPointId, businessId: destination.businessId, locationId: destination._id }),
  ]);
  if (!fromPoint || !toPoint) {
    return json({ error: 'Check the source and destination stock points.' }, 422);
  }

  // Check granular pricing permissions once upfront
  const [modifyRateDenied, applyDiscDenied] = await Promise.all([
    screenDenial({ session, ...SCREEN, action: PERM.MODIFY_WSP_RATE, businessId }),
    screenDenial({ session, ...SCREEN, action: PERM.APPLY_DISCOUNT, businessId }),
  ]);
  const canModifyWspRate = !modifyRateDenied;
  const canApplyDiscount = !applyDiscDenied;

  const mode = gstModeForLocations(source, destination) || GST_MODE.CGST_SGST;
  const sourceFilter = challanSourceFilter({ businessId, locationId, stockPoint: data.stockPointId });
  const finYear = String(body.finYear || '').trim();

  // Validate & build lines with strict WSP pricing
  const seen = new Set();
  const lines = [];
  for (let i = 0; i < reqItems.length; i++) {
    const raw = reqItems[i];
    const barcodeNo = String(raw?.barcodeNo || '').trim();
    const qty = r2(Number(raw?.qty) || 0);
    if (!barcodeNo) return json({ error: `Line ${i + 1}: Barcode number is required.` }, 422);
    if (!(qty > 0)) return json({ error: `Line ${i + 1} (${barcodeNo}): Billing quantity must be greater than zero.` }, 422);

    const stockRows = await BarcodeLabel.find({
      ...sourceFilter,
      $or: [{ barcodeNo }, { barcodeGenerated: barcodeNo }],
      status: BARCODE_STATUS.IN_STOCK,
      qtyNum: { $gt: 0 },
    }).sort({ createdAt: 1, _id: 1 }).lean();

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
  const discountTotal = r2(dcTotals.items.reduce((sum, l) => sum + ((Number(l.discount) || 0) * (Number(l.qty) || 0)) + ((Number(l.roffDiscount) || 0) * (Number(l.qty) || 0)), 0));
  const actor = session.name || session.email || '';
  const billDate = new Date(data.invoiceDate);

  // Reserve existing document number sequences (unchanged!)
  const dcNo = await nextSeriesNumber(StoreDeliveryChallan, 'dcNo', 'ISDC/', {
    scope: { businessId, locationId, finYear },
    pad: 4,
  });
  const hasDocSetup = await DocSetup.exists({
    documentType: 'Inter Store Sales Invoice',
    $or: [{ businessId }, { companyId: businessId }],
    ...(finYear ? { finYear } : {}),
    status: { $ne: false },
  });
  const invoiceNo = hasDocSetup
    ? await nextDocNumber(StoreSalesInvoice, 'invoiceNo', 'Inter Store Sales Invoice', {
      businessId, locationId, finYear,
    })
    : await nextSeriesNumber(StoreSalesInvoice, 'invoiceNo', 'ISSI/', {
      scope: { businessId, locationId, finYear },
      pad: 4,
    });

  const dcId = new Types.ObjectId();
  const invoiceId = new Types.ObjectId();
  let purchaseInvoiceNo = '';
  let purchaseInvoiceId = '';
  let finalNetValue = dcTotals.netValue;

  try {
    await withTransaction(async (dbSession) => {
      if (!dbSession) {
        throw new Error('WSP Billing requires MongoDB transactions.');
      }
      if (await StoreInvoiceReversal.exists(keyScope).session(dbSession)) {
        throw new Error('This WSP bill was reversed. Start a new bill.');
      }

      // 1. Create linked Delivery Challan — marked INVOICED & billedQty=qty so it
      //    cannot be manually invoiced again, and PENDING receipt so destination
      //    branch sees & accepts it under Delivery Challan Received.
      const dcDoc = {
        _id: dcId,
        module: MODULE,
        dcType: 'transfer',
        billingType: 'wsp',
        businessId,
        fromBusinessId: businessId,
        locationId,
        finYear,
        toBusinessId: destination.businessId,
        toLocationId: destination._id,
        toStockPointId: data.toStockPointId,
        toLocationName: destination.name || '',
        customerGstn: destination.gstin || dstGstin || '',
        customerAddress: addressOf(destination),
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
        receivingStatus: RECEIVING_STATUS.PENDING,
        salesInvoiceId: invoiceId,
        items: dcTotals.items,
        createdBy: actor,
      };
      await StoreDeliveryChallan.create([dcDoc], { session: dbSession });

      // 2. Move source stock -> IN_TRANSIT destination allocations (NOT POS-sellable until accepted!)
      const customer = await storeCustomerPricing(
        { toBusinessId: destination.businessId, gstin: dcDoc.customerGstn },
        dbSession
      );
      const sharePct = customer?.sharePct ?? null;
      const priceStock = sharePct === null ? undefined : (row) => priceStoreStock(row, {
        businessId, sharePct,
      });

      const invLinesDraft = dcTotals.items.map((item) => ({
        ...item,
        challanId: String(dcId),
        challanLineId: String(item.lineId),
        dcNo,
        stockPointId: data.stockPointId,
        toStockPointId: data.toStockPointId,
        locationId,
        toLocationId: destination._id,
        billedQty: 0,
        returnedQty: 0,
        debitedQty: 0,
      }));

      const billedItems = [];
      const baseInvoiceForStock = {
        _id: invoiceId,
        invoiceNo,
        invoiceDate: billDate,
        businessId,
        locationId,
        toBusinessId: destination.businessId,
        toLocationId: destination._id,
        finYear,
      };
      for (const line of invLinesDraft) {
        const moves = await postStoreInvoiceLine({
          invoice: baseInvoiceForStock,
          challan: dcDoc,
          line,
          user: session,
          session: dbSession,
          priceStock,
        });
        if (!priceStock) {
          billedItems.push({ ...line, stockMoves: moves });
        } else {
          for (const move of moves) {
            billedItems.push(sharedStoreInvoiceLine(line, move));
          }
        }
      }

      // 3. Build & persist StoreSalesInvoice (billingType: 'wsp')
      const posted = {
        _id: invoiceId,
        module: MODULE,
        billingType: 'wsp',
        wspBillNo: invoiceNo,
        businessId,
        locationId,
        finYear,
        toBusinessId: destination.businessId,
        toLocationId: destination._id,
        toLocationName: destination.name || '',
        customerGstn: dcDoc.customerGstn,
        customerAddress: dcDoc.customerAddress,
        invoiceNo,
        postingKey,
        stockReceiptDeferred: true,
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
        receivingStatus: RECEIVING_STATUS.PENDING,
        items: billedItems,
        createdBy: actor,
      };

      if (customer) {
        Object.assign(posted, { customerId: customer.customerId, customerName: customer.customerName });
      }
      if (priceStock) {
        const { calc, headDiscount, ...sharedTotals } = applyStoreTotals(billedItems, { mode, roundInvoice: false });
        Object.assign(posted, sharedTotals, {
          profitSharingPercent: sharePct,
          profitShareAmount: r2(billedItems.reduce((sum, l) => sum + (l.lineProfitShare || 0), 0)),
          profitShareAdjustedAmount: 0,
        });
      }
      Object.assign(posted, salesInvoiceRounding(posted, { allocateLineRoundOff: true })?.fields);
      const payable = finalPayableRounding(posted.netValue);
      posted.payableRounding = payable.adjustment;
      posted.netValue = payable.payableAmount;
      finalNetValue = posted.netValue;

      if (priceStock) {
        posted.journalId = await postStoreSharingJournal({
          invoice: posted,
          reference: posted.invoiceNo,
          date: posted.invoiceDate,
          user: session,
          session: dbSession,
        });
      }

      const queueFields = gstzenQueueFields({ auto: false });
      if (validatedTransport && queueFields.gstzen) {
        queueFields.gstzen.transport = validatedTransport;
      }

      await StoreSalesInvoice.create([{ ...posted, ...queueFields }], { session: dbSession });

      // 4. Create pending receiver Purchase Invoice (becomes accepted when DC is accepted!)
      const pendingPurchase = await createPurchaseInvoiceFromInvoice({
        dc: dcDoc,
        invoice: posted,
        linkedDcs: [dcDoc],
        user: session,
        session: dbSession,
        pending: true,
      });
      purchaseInvoiceId = String(pendingPurchase._id);
      purchaseInvoiceNo = pendingPurchase.purchaseInvoiceNo || '';

      await StoreSalesInvoice.updateOne(
        { _id: invoiceId },
        { $set: { purchaseInvoiceId: pendingPurchase._id } },
        { session: dbSession }
      );
      await StoreDeliveryChallan.updateOne(
        { _id: dcId },
        { $set: { purchaseInvoiceId: pendingPurchase._id } },
        { session: dbSession }
      );

      // 5. Remove saved draft if resuming one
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
        purchaseInvoiceId: retried.purchaseInvoiceId ? String(retried.purchaseInvoiceId) : '',
        netValue: retried.netValue,
        duplicatePrevented: true,
      });
    }
    return json({ error: err.message || 'Could not generate WSP Bill.' }, 409);
  }

  return json({
    ok: true,
    id: String(invoiceId),
    invoiceNo,
    wspBillNo: invoiceNo,
    dcId: String(dcId),
    dcNo,
    purchaseInvoiceId,
    purchaseInvoiceNo,
    netValue: finalNetValue,
  });
}

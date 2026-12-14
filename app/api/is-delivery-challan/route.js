import { isValidObjectId } from 'mongoose';
import { randomUUID } from 'crypto';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import StoreDeliveryChallan, { DC_STATUS, MODULE } from '@/models/StoreDeliveryChallan';
import StockPoint from '@/models/StockPoint';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import CompanyLocation from '@/models/CompanyLocation';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { nextSeriesNumber } from '@/lib/docnumber';
import { gstModeForLocations } from '@/lib/storeGst';
import { barcodeRate, gstSlabLabel, storeLineMetadata } from '@/lib/storeDocumentView';
import { applyStoreTotals, GST_MODE } from '@/lib/storeSell';
import { destinationStores, isDestinationStore, businessOfLocation } from '@/lib/storeLocations';
import { listStoreDocs } from '@/lib/storeDocList';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';

/* New Inter Store DCs are non-posting until invoiced. */
const SCREEN = { screen: SCREENS.IS_DELIVERY_CHALLAN, label: 'inter store delivery challans' };
const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req) {
  const query = new URL(req.url).searchParams;
  const invoiceImport = query.get('invoiceImport') === '1';
  if (invoiceImport || query.get('destinations') === '1') {
    const session = await requireSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    await dbConnect();
    const scope = await resolveAuthorizedScope(session, { businessId: query.get('business'), locationId: query.get('location') });
    if (!scope.ok) return scopeErrorResponse(scope);
    const denied = await screenDenial({ session, ...SCREEN, screen: invoiceImport ? SCREENS.IS_SALES_INVOICE : SCREEN.screen, action: PERM.CREATE, businessId: scope.businessId });
    if (denied) return json({ error: denied.message }, 403);
    if (invoiceImport) {
      if (!scope.businessId || !scope.locationId) return json({ error: 'Select a source business and location.' }, 422);
      const filter = { businessId: scope.businessId, locationId: scope.locationId, module: MODULE,
        status: { $nin: [DC_STATUS.INVOICED, DC_STATUS.CANCELLED] },
        $or: [{ postingStage: 'invoice' }, { receivedAt: { $ne: null } }] };
      if (query.get('finYear')) filter.finYear = query.get('finYear');
      const rows = await StoreDeliveryChallan.find(filter).sort({ dcDate: -1, _id: -1 }).lean();
      const source = await CompanyLocation.findById(scope.locationId).select('name').lean();
      return json({ rows: rows
        .filter(row => (row.items || []).some(line => line.qty > (line.billedQty || 0)))
        .map(row => ({ ...row, sourceLocationName: source?.name || '' })) });
    }
    return json(await destinationStores(scope.businessId, { excludeLocationId: scope.locationId }));
  }
  return listStoreDocs(req, {
    Model: StoreDeliveryChallan,
    ...SCREEN,
    dateField: 'dcDate',
    searchFields: ['dcNo', 'toLocationName', 'remarks'],
    sortKeys: ['dcNo', 'dcDate', 'totalQty', 'netValue', 'status', 'receivedAt'],
    refs: ['locationId', 'toLocationId', 'stockPointId'],
    /* raised BY the source store, addressed TO the destination store - the
       list shows it to whichever of the two the top bar is on */
    fromField: 'locationId',
    toField: 'toLocationId',
  });
}

const addressOf = (loc) => [
  loc?.addressLine1, loc?.addressLine2, loc?.city, loc?.state, loc?.zipCode,
].filter(Boolean).join(', ');

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json();
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session, ...SCREEN, action: PERM.CREATE, businessId: scope.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const data = body.data || {};
  const errors = {};

  if (!isValidObjectId(body.business)) return json({ error: 'Select a business in the top bar first.' }, 422);
  if (!isValidObjectId(body.location)) return json({ error: 'Select the source store.' }, 422);
  if (!isValidObjectId(data.toLocationId)) errors.toLocationId = 'Destination Store is required';
  if (!data.dcDate) errors.dcDate = 'DC Date is required';
  if (isValidObjectId(data.toLocationId) && String(data.toLocationId) === String(body.location)) {
    errors.toLocationId = 'The destination store must be different from the source store';
  }

  const items = Array.isArray(data.items) ? data.items : [];
  if (!items.length) errors.items = 'Add at least one barcode item';

  if (Object.keys(errors).length) return json({ errors }, 422);

  const [source, destination] = await Promise.all([
    CompanyLocation.findById(body.location).lean(),
    CompanyLocation.findById(data.toLocationId).lean(),
  ]);

  if (!source) return json({ error: 'The source store was not found.' }, 422);
  if (!destination) return json({ error: 'The destination store was not found.' }, 422);

  /* The source store must be a store of the business named in the top bar.
     Nothing used to check this, so a document could be filed under one branch
     while naming another branch's shop - its businessId/locationId pair then
     disagreed, and every report grouping by business was off for it. */
  const sourceBranch = await businessOfLocation(body.location);
  if (sourceBranch && String(sourceBranch) !== String(body.business)) {
    return json(
      { error: 'That store belongs to another business - select the business that owns it in the top bar.' },
      422
    );
  }

  /* Same rule the picker offers: a store of this company - the branch itself,
     a sibling branch, or a master row whose branch was deleted. A store of an
     unrelated company is refused here as well, because this check is what an
     honest dropdown cannot be relied on to enforce. */
  if (!(await isDestinationStore(body.business, data.toLocationId))) {
    return json({ error: 'The destination store belongs to another business.' }, 422);
  }

  /* Same rule the picker offers: a destination registered under the source's
     own GSTIN is the same legal entity, so the document would bill itself.
     Two blank GSTINs are not a match. */
  const normGstin = (v) => String(v || '').trim().toUpperCase();
  const srcGstin = normGstin(source.gstin);
  const dstGstin = normGstin(destination.gstin);
  if (srcGstin && dstGstin && srcGstin === dstGstin) {
    return json({ error: 'The destination store has the same GSTIN as the source store.' }, 422);
  }

  /* intra-state (CGST + SGST) unless the two stores record different states */
  if (!isValidObjectId(data.stockPointId) || !isValidObjectId(data.toStockPointId)) {
    return json({ error: 'Select both source and destination stock points.' }, 422);
  }
  const [fromPoint, toPoint] = await Promise.all([
    StockPoint.exists({ _id: data.stockPointId, businessId: body.business, locationId: body.location }),
    StockPoint.exists({ _id: data.toStockPointId, businessId: destination.businessId, locationId: destination._id }),
  ]);
  if (!fromPoint || !toPoint) return json({ error: 'Check the source and destination stock points.' }, 422);
  const sourceFilter = challanSourceFilter({ businessId: body.business, locationId: body.location, stockPoint: data.stockPointId });
  const seen = new Set();
  const mode = gstModeForLocations(source, destination);

  const built = [];

  for (const [i, raw] of items.entries()) {
    const barcodeNo = String(raw.barcodeNo || '').trim();
    const qty = Math.round((Number(raw.qty) || 0) * 100) / 100;

    if (!barcodeNo) { errors['items.' + i] = 'Barcode is required on every line'; continue; }
    if (!(qty > 0)) { errors['items.' + i] = 'Quantity must be greater than zero'; continue; }

    const rows = await BarcodeLabel.find({
      ...sourceFilter, $or: [{ barcodeNo }, { barcodeGenerated: barcodeNo }], status: BARCODE_STATUS.IN_STOCK, qtyNum: { $gt: 0 },
    }).sort({ createdAt: 1, _id: 1 }).lean();
    const row = rows[0];
    const available = rows.reduce((sum, r) => sum + r.qtyNum, 0);
    if (!Number.isFinite(qty) || !row || qty > Math.round(available * 100) / 100 || seen.has(row.barcodeNo || barcodeNo)) {
      errors['items.' + i] = 'Duplicate barcode or insufficient source stock: ' + barcodeNo;
      continue;
    }
    seen.add(row.barcodeNo || barcodeNo);
    const hsn = String(row.hsn || row.hsnCode || raw.hsn || '').trim();
    /* RSP is locked on the form, so the rate is recomputed from the barcode
       here - a tampered unitRate in the request is ignored, not trusted. */
    const unitRate = barcodeRate(row);

    /* A despatch at zero value produces a document - and an invoice - worth
       nothing, which is what the Inter Store challans raised before the
       barcode lookup read the right price field were. */
    if (!Number.isFinite(unitRate) || unitRate <= 0) {
      errors['items.' + i] = 'Barcode ' + barcodeNo
        + ' needs an Inter Store billing rate.';
      continue;
    }
    const line = {
      ...await storeLineMetadata(row),
      lineId: randomUUID(),
      barcodeNo: row.barcodeNo || barcodeNo,
      barcodeId: String(row._id),
      hsn,
      uom: row.uom || row.uomType || raw.uom || '',
      qty,
      unitRate,
      discountPct: Number(raw.discountPct) || 0,
      roffDiscount: Number(raw.roffDiscount) || 0,
      gstPct: 0,
      remarks: String(raw.remarks || '').trim(),
      /* running adjustments, read by the invoice, debit note and return */
      billedQty: 0,
      returnedQty: 0,
      debitedQty: 0,
      stockMoves: [],
    };
    built.push({ ...line, gstSlab: await gstSlabLabel(body.business, line) });
  }

  if (Object.keys(errors).length) return json({ errors }, 422);

  const totals = applyStoreTotals(built, {
    discountPercent: data.discountPercent,
    roundOffDiscountAmt: data.roundOffDiscountAmt,
    mode,
  });

  const doc = {
    module: MODULE,
    businessId: body.business,
    locationId: body.location,
    finYear: body.finYear || '',
    toLocationId: data.toLocationId,
    toStockPointId: data.toStockPointId,
    toLocationName: destination.name || '',
    customerGstn: destination.gstin || '',
    customerAddress: addressOf(destination),
    dcDate: new Date(data.dcDate),
    stockPointId: isValidObjectId(data.stockPointId) ? data.stockPointId : null,
    remarks: String(data.remarks || ''),
    gstMode: mode || GST_MODE.CGST_SGST,
    discountPercent: Number(data.discountPercent) || 0,
    roundOffDiscountAmt: Number(data.roundOffDiscountAmt) || 0,
    totalQty: totals.totalQty,
    taxableValue: totals.taxableValue,
    igstTotal: totals.igstTotal,
    cgstTotal: totals.cgstTotal,
    sgstTotal: totals.sgstTotal,
    roundOff: totals.roundOff,
    netValue: totals.netValue,
    items: totals.items,
    postingStage: 'invoice',
    status: DC_STATUS.PENDING,
    createdBy: session.name || session.email || '',
  };

  /* ISDC/0001 - atomic, one series per store per financial year */
  doc.dcNo = await nextSeriesNumber(StoreDeliveryChallan, 'dcNo', 'ISDC/', {
    scope: { businessId: body.business, locationId: body.location, finYear: body.finYear || '' },
    pad: 4,
  });

  const created = await StoreDeliveryChallan.create(doc);

  return json({ ok: true, id: String(created._id), dcNo: created.dcNo });
}

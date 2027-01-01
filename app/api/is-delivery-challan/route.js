import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import StoreDeliveryChallan, { DC_STATUS, MODULE, RECEIVING_STATUS } from '@/models/StoreDeliveryChallan';
import Business from '@/models/Business';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import StockPoint from '@/models/StockPoint';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import CompanyLocation from '@/models/CompanyLocation';
import { buildChallanLines } from '@/lib/isDeliveryChallan';
import { nextSeriesNumber } from '@/lib/docnumber';
import { gstModeForLocations } from '@/lib/storeGst';
import { applyStoreTotals, GST_MODE, r2 } from '@/lib/storeSell';
import { destinationStores, isDestinationStore, businessOfLocation, effectiveGstinOf } from '@/lib/storeLocations';
import { eligibleReturnableItems, InterStoreWorkflowError } from '@/lib/interStoreWorkflow';
import { cashierChallanDocument } from '@/lib/cashierData';
import { listStoreDocs } from '@/lib/storeDocList';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { uomBucketOf } from '@/lib/barcodeUnits';
import { withTransaction } from '@/lib/inventory';
import { ChallanStockError, challanStockResponse, requireReservationTransaction, syncChallanReservations } from '@/lib/deliveryChallanReservations';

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
    const allowedScreen = invoiceImport ? SCREENS.IS_SALES_INVOICE : SCREEN.screen;
    let denied = await screenDenial({ session, ...SCREEN, screen: allowedScreen, action: PERM.CREATE, businessId: scope.businessId });
    if (denied && !invoiceImport && query.get('destinations') === '1') {
      denied = await screenDenial({ session, screen: SCREENS.IS_WSP_BILLING, label: 'inter store WSP billing', action: PERM.CREATE, businessId: scope.businessId });
    }
    if (denied) return json({ error: denied.message }, 403);
    if (invoiceImport) {
      if (!scope.businessId || !scope.locationId) return json({ error: 'Select a source business and location.' }, 422);
      const filter = { businessId: scope.businessId, locationId: scope.locationId, module: MODULE,
        dcType: { $ne: 'return' }, receivingStatus: { $ne: RECEIVING_STATUS.REJECTED },
        status: { $nin: [DC_STATUS.INVOICED, DC_STATUS.CANCELLED] },
        $or: [{ postingStage: 'invoice' }, { receivedAt: { $ne: null } }] };
      if (query.get('finYear')) filter.finYear = query.get('finYear');
      const rows = await StoreDeliveryChallan.find(filter).sort({ dcDate: -1, _id: -1 }).lean();
      const source = await CompanyLocation.findById(scope.locationId).select('name').lean();
      const destIds = [...new Set(rows.map((r) => r.toLocationId).filter(Boolean).map(String))];
      const destLocs = destIds.length
        ? await CompanyLocation.find({ _id: { $in: destIds } }).select('businessId').lean()
        : [];
      const destBizByLoc = new Map(destLocs.map((d) => [String(d._id), String(d.businessId || '')]));
      return json({ rows: rows
        .filter(row => (row.items || []).some(line => line.qty > (line.billedQty || 0)))
        .map(row => ({
          ...row,
          sourceLocationName: source?.name || '',
          toBusinessId: row.toBusinessId ? String(row.toBusinessId) : (destBizByLoc.get(String(row.toLocationId || '')) || ''),
        })) });
    }
    return json(await destinationStores(scope.businessId, { excludeLocationId: scope.locationId }));
  }
  return listStoreDocs(req, {
    Model: StoreDeliveryChallan,
    cashierMapRow: ({ items, ...doc }) => cashierChallanDocument(doc),
    ...SCREEN,
    dateField: 'dcDate',
    searchFields: ['dcNo', 'toLocationName', 'remarks'],
    sortKeys: ['dcNo', 'dcDate', 'totalQty', 'netValue', 'status', 'receivedAt'],
    refs: ['locationId', 'toLocationId', 'stockPointId'],
    /* raised BY the source store, addressed TO the destination store - the
       list shows it to whichever of the two the top bar is on */
    fromField: 'locationId',
    toField: 'toLocationId',
    /* Pending DC = not fully invoiced (pending, partially invoiced, legacy
       dispatched/received, and cancelled - which stays visible under Pending
       rather than disappearing). Completed DC = status 'invoiced', which the
       Sales Invoice route only sets after every line is billed AND its stock
       moves posted. The tab clause is ANDed with any explicit ?status= filter,
       so a contradictory pair simply returns nothing. Counts and UOM totals
       are computed on the UNTABBED filter so the cards describe the whole
       filtered set, not just the tab on screen. */
    hooks: async ({ filter, sp }) => {
      /* tab=all is the summary-cards request: no section clause, but the same
         untabbed counts/UOM totals come back. */
      const tabParam = sp.get('tab');
      const completed = tabParam === 'completed';
      const query = tabParam === 'all' ? filter : {
        ...filter,
        $and: [...(filter.$and || []),
          completed ? { status: DC_STATUS.INVOICED } : { status: { $ne: DC_STATUS.INVOICED } }],
      };
      const [counts, uomRows, untabbed] = await Promise.all([
        StoreDeliveryChallan.aggregate([
          { $match: filter },
          { $group: { _id: null,
            pending: { $sum: { $cond: [{ $ne: ['$status', DC_STATUS.INVOICED] }, 1, 0] } },
            completed: { $sum: { $cond: [{ $eq: ['$status', DC_STATUS.INVOICED] }, 1, 0] } } } },
        ]),
        StoreDeliveryChallan.aggregate([
          { $match: filter },
          { $unwind: '$items' },
          { $group: { _id: { uom: '$items.uom', uomType: '$items.uomType' },
            qty: { $sum: { $convert: { input: '$items.qty', to: 'double', onError: 0, onNull: 0 } } } } },
        ]),
        StoreDeliveryChallan.countDocuments(filter),
      ]);
      const uomTotals = { PCS: 0, MTR: 0, other: 0 };
      for (const row of uomRows) {
        const bucket = uomBucketOf({ uom: row._id?.uom, uomType: row._id?.uomType });
        if (bucket === 'PCS') uomTotals.PCS += row.qty;
        else if (bucket === 'MTR') uomTotals.MTR += row.qty;
        else uomTotals.other += row.qty;
      }
      const r2q = (v) => Math.round(v * 100) / 100;
      return {
        filter: query,
        summary: {
          totalCount: untabbed,
          pendingCount: counts[0]?.pending || 0,
          completedCount: counts[0]?.completed || 0,
          pcsQty: r2q(uomTotals.PCS),
          mtrQty: r2q(uomTotals.MTR),
          otherQty: r2q(uomTotals.other),
        },
      };
    },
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

  const [sourceBiz, destBiz] = await Promise.all([
    Business.findById(source.businessId || body.business).select('gstin').lean(),
    Business.findById(destination.businessId).select('gstin').lean(),
  ]);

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
  const srcGstin = effectiveGstinOf(source, sourceBiz);
  const dstGstin = effectiveGstinOf(destination, destBiz);
  if (srcGstin && dstGstin && srcGstin === dstGstin) {
    return json({ error: 'The destination store has the same GSTIN as the source store.' }, 422);
  }

  const isReturnDc = data.dcType === 'return';
  let sourcePurchaseInvoice = null;
  let sourceSalesInvoice = null;
  if (isReturnDc) {
    if (!String(data.returnReason || '').trim()) {
      return json({ errors: { returnReason: 'Return reason is required for a return Delivery Challan.' } }, 422);
    }
    if (isValidObjectId(data.sourcePurchaseInvoiceId)) {
      const { purchaseInvoice, items: eligible } = await eligibleReturnableItems({
        businessId: body.business,
        locationId: body.location,
        purchaseInvoiceId: data.sourcePurchaseInvoiceId,
      });
      if (!purchaseInvoice) {
        return json({ error: 'Selected Purchase Invoice was not found for this store.' }, 404);
      }
      sourcePurchaseInvoice = purchaseInvoice;
      if (isValidObjectId(purchaseInvoice.salesInvoiceId)) {
        sourceSalesInvoice = await StoreSalesInvoice.findById(purchaseInvoice.salesInvoiceId).select('_id').lean();
      }
      const eligibleByBarcode = new Map(eligible.map((e) => [String(e.barcodeNo || '').trim(), e]));
      for (const reqItem of items) {
        const code = String(reqItem.barcodeNo || '').trim();
        const q = r2(reqItem.qty);
        const elig = eligibleByBarcode.get(code);
        if (!elig) {
          return json({ error: `Barcode ${code} was not part of Purchase Invoice ${purchaseInvoice.purchaseInvoiceNo}.` }, 422);
        }
        if (q <= 0 || q > elig.returnableQty) {
          return json({ error: `Return quantity (${q}) for ${code} exceeds remaining returnable qty (${elig.returnableQty}).` }, 422);
        }
      }
    }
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
  const mode = gstModeForLocations(source, destination);

  /* Same builder the edit route uses - one validation/pricing path for
     lines whether the challan is being created or updated. */
  let builtLines;
  try {
    builtLines = await buildChallanLines({ items, sourceFilter, businessId: body.business });
  } catch (err) {
    if (err instanceof ChallanStockError) return challanStockResponse(err);
    throw err;
  }
  const { built, errors: lineErrors } = builtLines;
  if (Object.keys(lineErrors).length) return json({ errors: lineErrors }, 422);

  const totals = applyStoreTotals(built, {
    discountPercent: data.discountPercent,
    roundOffDiscountAmt: data.roundOffDiscountAmt,
    mode,
  });

  const doc = {
    module: MODULE,
    dcType: isReturnDc ? 'return' : 'transfer',
    businessId: body.business,
    fromBusinessId: body.business,
    locationId: body.location,
    finYear: body.finYear || '',
    toBusinessId: destination.businessId || null,
    toLocationId: data.toLocationId,
    toStockPointId: data.toStockPointId,
    toLocationName: destination.name || '',
    customerGstn: destination.gstin || dstGstin || '',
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
    status: isReturnDc ? DC_STATUS.DISPATCHED : DC_STATUS.PENDING,
    receivingStatus: RECEIVING_STATUS.PENDING,
    ...(isReturnDc ? {
      returnReason: String(data.returnReason || '').trim(),
      sourcePurchaseInvoiceId: sourcePurchaseInvoice?._id || null,
      sourceSalesInvoiceId: sourceSalesInvoice?._id || sourcePurchaseInvoice?.salesInvoiceId || null,
      sourceDeliveryChallanId: sourcePurchaseInvoice?.deliveryChallanId || null,
    } : {}),
    createdBy: session.name || session.email || '',
  };

  /* ISDC/0001 - atomic, one series per store per financial year.
     Allocated inside the transaction for transfer DCs so a failed create or
     reservation rollback never burns a DC number. */
  let created;
  try {
    if (isReturnDc) {
      doc.dcNo = await nextSeriesNumber(StoreDeliveryChallan, 'dcNo', 'ISDC/', {
        scope: { businessId: body.business, locationId: body.location, finYear: body.finYear || '' },
        pad: 4,
      });
      created = await StoreDeliveryChallan.create(doc);
    } else created = await withTransaction(async (dbSession) => {
      requireReservationTransaction(dbSession);
      doc.dcNo = await nextSeriesNumber(StoreDeliveryChallan, 'dcNo', 'ISDC/', {
        scope: { businessId: body.business, locationId: body.location, finYear: body.finYear || '' },
        pad: 4,
      }, dbSession);
      const [saved] = await StoreDeliveryChallan.create([doc], { session: dbSession });
      await syncChallanReservations(saved, { session: dbSession, user: session });
      return saved;
    });
  } catch (err) {
    if (err instanceof ChallanStockError) return challanStockResponse(err);
    throw err;
  }

  return json({ ok: true, id: String(created._id), dcNo: created.dcNo });
}

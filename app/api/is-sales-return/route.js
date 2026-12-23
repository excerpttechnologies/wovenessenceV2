import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import StoreSalesReturn, { MODULE } from '@/models/StoreSalesReturn';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import { groupBusinessIds, businessOfLocation } from '@/lib/storeLocations';
import { nextSeriesNumber } from '@/lib/docnumber';
import { applyStoreTotals, GST_MODE, r2 } from '@/lib/storeSell';
import { returnStoreStock, StoreStockError } from '@/lib/storeStock';
import { postStoreShareAdjustment } from '@/lib/storeProfitSharing';
import { listStoreDocs } from '@/lib/storeDocList';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { withTransaction } from '@/lib/inventory';
import { createSalesReturnFromRdc, previewSalesReturnForRdc } from '@/lib/interStoreRdc';
import { InterStoreWorkflowError } from '@/lib/interStoreWorkflow';
import StoreDeliveryChallan from '@/models/StoreDeliveryChallan';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';

/* /api/is-sales-return - Inter Store Sell Sales Returns.

   THE ONE DOCUMENT IN THIS MODULE THAT MOVES STOCK AFTER THE CHALLAN. The
   buying store sends goods back; the quantity leaves its stock and goes back
   into the selling store's (lib/storeStock.js returnStoreStock), with a
   movement row for each side.

   Capping is per invoice line: quantity - already returned - already debited.
   The invoice's `returnedQty` is incremented with a compare-and-set BEFORE the
   stock moves, so two simultaneous returns of the same unit cannot both pass.
   If the movement then fails (the goods are no longer physically at the buying
   store, say), the increment is undone and the document removed - a return is
   never left saved for stock that did not move. */

const SCREEN = { screen: SCREENS.IS_SALES_RETURN, label: 'inter store sales returns' };
const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  const mode = sp.get('mode');
  const previewRdc = sp.get('previewRdc');

  if (mode === 'acceptedRdcs' || previewRdc) {
    const session = await requireSession();
    if (!session) return json({ error: 'Unauthorized' }, 401);
    await dbConnect();
    const scope = await resolveAuthorizedScope(session, {
      businessId: sp.get('business'),
      locationId: sp.get('location'),
    });
    if (!scope.ok) return scopeErrorResponse(scope);
    const denied = await screenDenial({
      session, ...SCREEN, action: PERM.READ, businessId: scope.businessId || sp.get('business'),
    });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);

    if (previewRdc) {
      try {
        const preview = await previewSalesReturnForRdc({
          rdcId: previewRdc,
          businessId: scope.businessId,
          locationId: scope.locationId,
        });
        return json(preview);
      } catch (err) {
        if (err instanceof InterStoreWorkflowError || err.status) {
          return json({ error: err.message, code: err.code }, err.status || 422);
        }
        throw err;
      }
    }

    // List accepted RDCs awaiting Warehouse Sales Return
    const filter = {
      module: MODULE,
      dcType: 'return',
      returnDispatchMode: 'rdc',
      receivingStatus: 'accepted',
      status: { $ne: 'cancelled' },
    };
    if (scope.locationFilter) filter.toLocationId = scope.locationFilter;
    else if (scope.businessFilter) filter.toBusinessId = scope.businessFilter;

    if (sp.get('includeCompleted') !== '1') {
      filter.financialStatus = { $ne: 'completed' };
    }

    const rdcs = await StoreDeliveryChallan.find(filter)
      .sort({ acceptedAt: -1, _id: -1 })
      .limit(100)
      .lean();
    const bizIds = [...new Set(rdcs.map((d) => d.businessId).filter(Boolean).map(String))];
    const locIds = [...new Set(rdcs.map((d) => d.locationId).filter(Boolean).map(String))];
    const [bizs, locs] = await Promise.all([
      bizIds.length ? Business.find({ _id: { $in: bizIds } }).select('name businessPrintName').lean() : [],
      locIds.length ? CompanyLocation.find({ _id: { $in: locIds } }).select('name').lean() : [],
    ]);
    const bizMap = new Map(bizs.map((b) => [String(b._id), b.businessPrintName || b.name || '']));
    const locMap = new Map(locs.map((l) => [String(l._id), l.name || '']));

    return json({
      rows: rdcs.map((d) => ({
        _id: String(d._id),
        dcNo: d.dcNo,
        dcDate: d.dcDate,
        acceptedAt: d.acceptedAt,
        fromBusinessName: bizMap.get(String(d.businessId || '')) || '',
        fromLocationName: locMap.get(String(d.locationId || '')) || '',
        originalDcNos: d.originalDcNos || [],
        totalPcs: Number(d.totalPcs) || 0,
        totalMtr: Number(d.totalMtr) || 0,
        totalQty: Number(d.totalQty) || 0,
        returnReason: d.returnReason || '',
        financialStatus: d.financialStatus || 'sales_return_pending',
        salesReturnNo: d.salesReturnNo || '',
        purchaseReturnNo: d.purchaseReturnNo || '',
      })),
    });
  }

  return listStoreDocs(req, {
    Model: StoreSalesReturn,
    ...SCREEN,
    dateField: 'returnDate',
    searchFields: ['returnNo', 'salesInvoiceNo', 'returnDeliveryChallanNo', 'linkedPurchaseReturnNo', 'reason'],
    sortKeys: ['returnNo', 'returnDate', 'totalQty', 'netValue'],
    refs: ['locationId', 'fromLocationId'],
    /* raised BY the buying store (`locationId`), against the store that
       issued the invoice (`fromLocationId`) */
    fromField: 'fromLocationId',
    toField: 'locationId',
    hooks: async ({ filter }) => ({
      filter: {
        ...filter,
        $and: [...(filter.$and || []), { sourceType: { $ne: 'purchaseReturn' } }],
      },
    }),
  });
}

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
  if (data.rdcId) {
    if (!isValidObjectId(scope.businessId) || !isValidObjectId(scope.locationId)) {
      return json({ error: 'Select the receiving Warehouse business and location in the top bar.' }, 422);
    }
    try {
      const result = await withTransaction((dbSession) => createSalesReturnFromRdc({
        rdcId: data.rdcId,
        businessId: scope.businessId,
        locationId: scope.locationId,
        finYear: body.finYear || '',
        returnDate: data.returnDate || new Date(),
        user: session,
        session: dbSession,
      }));
      return json({
        ...result,
        id: result.salesReturns[0]?.id,
        returnNo: result.salesReturns[0]?.returnNo,
      });
    } catch (err) {
      if (err instanceof InterStoreWorkflowError || err.status) {
        return json({ error: err.message, code: err.code }, err.status || 422);
      }
      throw err;
    }
  }
  if (!isValidObjectId(body.business)) return json({ error: 'Select a business in the top bar first.' }, 422);
  if (!isValidObjectId(body.location)) return json({ error: 'Select the store returning the goods in the top bar.' }, 422);
  if (!isValidObjectId(data.salesInvoiceId)) return json({ error: 'Select the original Sales Invoice.' }, 422);
  if (!data.returnDate) return json({ error: 'Return Date is required.' }, 422);

  /* the returning store must belong to the business named in the top bar */
  const storeBranch = await businessOfLocation(body.location);
  if (storeBranch && String(storeBranch) !== String(body.business)) {
    return json(
      { error: 'That store belongs to another business - select the business that owns it in the top bar.' },
      422
    );
  }

  /* only the store the invoice was ADDRESSED TO can return its goods. The
     invoice belongs to the SELLING branch, which can be another branch of the
     same company, so the branch scope is the company group. */
  const groupIds = await groupBusinessIds(body.business);
  const invoice = await StoreSalesInvoice.findOne({
    _id: data.salesInvoiceId,
    module: 'interStoreSell',
    businessId: { $in: groupIds.length ? groupIds : [String(body.business)] },
    toLocationId: body.location,
  }).lean();

  if (!invoice) return json({ error: 'That Sales Invoice was not addressed to this store.' }, 422);

  const requested = new Map();
  (Array.isArray(data.lines) ? data.lines : []).forEach((l) => {
    if (l && l.lineId && Number(l.qty) > 0) requested.set(String(l.lineId), r2(l.qty));
  });
  if (!requested.size) return json({ error: 'Enter a return quantity on at least one line.' }, 422);

  const mode = invoice.gstMode || GST_MODE.CGST_SGST;
  const lines = [];
  const claims = [];

  for (const item of (invoice.items || [])) {
    const ask = requested.get(String(item.lineId));
    if (!ask) continue;

    const available = r2(
      (Number(item.qty) || 0) - r2(item.returnedQty) - r2(item.debitedQty)
    );

    if (ask > available) {
      return json(
        {
          error: 'Barcode ' + (item.barcodeNo || '') + ' can only be returned for '
            + available + ' more (already returned or debited).',
        },
        422
      );
    }

    lines.push({ ...item, qty: ask, stockMoves: undefined });
    claims.push({ lineId: String(item.lineId), qty: ask, before: r2(item.returnedQty) });
  }

  if (!lines.length) return json({ error: 'Those lines are not on the selected invoice.' }, 422);

  const totals = applyStoreTotals(lines, { mode });

  const doc = {
    module: MODULE,
    businessId: body.business,
    /* the buying store is sending the goods back */
    locationId: invoice.toLocationId,
    fromLocationId: invoice.locationId,
    finYear: body.finYear || invoice.finYear || '',
    returnDate: new Date(data.returnDate),
    salesInvoiceId: invoice._id,
    salesInvoiceNo: invoice.invoiceNo || '',
    deliveryChallanIds: invoice.deliveryChallanIds || [],
    reason: String(data.reason || ''),
    gstMode: mode,
    taxableValue: totals.taxableValue,
    igstTotal: totals.igstTotal,
    cgstTotal: totals.cgstTotal,
    sgstTotal: totals.sgstTotal,
    roundOff: totals.roundOff,
    totalQty: totals.totalQty,
    netValue: totals.netValue,
    items: totals.items,
    status: 'confirmed',
    createdBy: session.name || session.email || '',
  };

  doc.returnNo = await nextSeriesNumber(StoreSalesReturn, 'returnNo', 'ISRT/', {
    scope: { businessId: body.business, locationId: invoice.toLocationId, finYear: doc.finYear },
    pad: 4,
  });

  if (invoice.profitSharingPercent != null) {
    try {
      const created = await postStoreShareAdjustment({ Model: StoreSalesReturn, doc, lines, user: session, isReturn: true });
      return json({ ok: true, id: String(created._id), returnNo: created.returnNo });
    } catch (err) {
      return json({ error: err.message || 'Could not post the return.' }, err.status || 409);
    }
  }

  const created = await StoreSalesReturn.create(doc);

  /* claim the quantity first, so a retry cannot pass the cap */
  const applied = [];

  try {
    for (const claim of claims) {
      const res = await StoreSalesInvoice.collection.updateOne(
        {
          _id: new Types.ObjectId(String(invoice._id)),
          items: { $elemMatch: { lineId: claim.lineId, returnedQty: claim.before } },
        },
        { $inc: { 'items.$[l].returnedQty': claim.qty } },
        { arrayFilters: [{ 'l.lineId': claim.lineId }] }
      );
      if (!res.modifiedCount) {
        throw new Error('The invoice changed while this return was being saved. Reload and retry.');
      }
      applied.push(claim);
    }
  } catch (err) {
    /* release only what was actually claimed - a failed second line must not
       roll back a first line that never changed */
    for (const claim of applied) {
      await StoreSalesInvoice.collection.updateOne(
        { _id: new Types.ObjectId(String(invoice._id)) },
        { $inc: { 'items.$[l].returnedQty': -claim.qty } },
        { arrayFilters: [{ 'l.lineId': claim.lineId }] }
      );
    }
    await StoreSalesReturn.findByIdAndDelete(created._id);
    return json({ error: err.message || 'Could not save the return.' }, 409);
  }

  /* then move the goods. A failure undoes the claim and the document. */
  try {
    await returnStoreStock({
      invoice,
      lines: lines.map((l) => ({ barcodeNo: l.barcodeNo, qty: l.qty })),
      user: session,
      /* the movements this writes belong to the return, not to the invoice */
      returnDoc: created,
    });
  } catch (err) {
    for (const claim of applied) {
      await StoreSalesInvoice.collection.updateOne(
        { _id: new Types.ObjectId(String(invoice._id)) },
        { $inc: { 'items.$[l].returnedQty': -claim.qty } },
        { arrayFilters: [{ 'l.lineId': claim.lineId }] }
      );
    }
    await StoreSalesReturn.findByIdAndDelete(created._id);
    if (err instanceof StoreStockError) return json({ error: err.message }, err.status);
    throw err;
  }

  return json({ ok: true, id: String(created._id), returnNo: created.returnNo });
}

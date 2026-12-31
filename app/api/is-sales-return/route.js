import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import StoreSalesReturn, { MODULE } from '@/models/StoreSalesReturn';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import { groupBusinessIds, businessOfLocation, storeMenuProfile } from '@/lib/storeLocations';
import { nextSeriesNumber } from '@/lib/docnumber';
import { applyStoreTotals, GST_MODE, r2 } from '@/lib/storeSell';
import { returnStoreStock, StoreStockError } from '@/lib/storeStock';
import { ChallanStockError, challanStockResponse } from '@/lib/deliveryChallanReservations';
import { postStoreShareAdjustment } from '@/lib/storeProfitSharing';
import { listStoreDocs } from '@/lib/storeDocList';
import { resolveAuthorizedScope, scopeErrorResponse, getSessionLocationAccess } from '@/lib/locationAccess';
import { withTransaction } from '@/lib/inventory';
import { createSalesReturnsFromRdcs, previewSalesReturnForRdcs, rdcDispatchModeQuery } from '@/lib/interStoreRdc';
import { InterStoreWorkflowError } from '@/lib/interStoreWorkflow';
import { uomBucketOf } from '@/lib/barcodeUnits';
import { escapeRegex } from '@/lib/validate';
import StoreDeliveryChallan from '@/models/StoreDeliveryChallan';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';

const idMatch = (val) => {
  const s = String(val || '').trim();
  if (!s) return null;
  const list = [s];
  if (isValidObjectId(s)) list.push(new Types.ObjectId(s));
  return list.length === 1 ? s : { $in: list };
};

function computeRdcQtySummary(items = []) {
  let totalPcs = 0;
  let totalMtr = 0;
  let pendingPcs = 0;
  let pendingMtr = 0;
  let missingInvoiceLink = false;
  for (const l of items) {
    const qty = Number(l?.qty) || 0;
    const returned = Number(l?.returnedQty) || 0;
    const rem = Math.max(0, r2(qty - returned));
    const bucket = uomBucketOf({ uomType: l?.uomType, uom: l?.uom });
    if (bucket === 'MTR') {
      totalMtr += qty;
      pendingMtr += rem;
    } else {
      totalPcs += qty;
      pendingPcs += rem;
    }
    if (!l?.salesInvoiceId || !l?.purchaseInvoiceId) {
      missingInvoiceLink = true;
    }
  }
  return {
    totalPcs: r2(totalPcs),
    totalMtr: r2(totalMtr),
    totalQty: r2(totalPcs + totalMtr),
    pendingPcs: r2(pendingPcs),
    pendingMtr: r2(pendingMtr),
    pendingQty: r2(pendingPcs + pendingMtr),
    missingInvoiceLink,
  };
}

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
  const previewRdcs = sp.get('previewRdcs');

  if (mode === 'acceptedRdcs' || previewRdc || previewRdcs) {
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

    if (previewRdc || previewRdcs) {
      try {
        const ids = previewRdcs
          ? previewRdcs.split(',').map((s) => s.trim()).filter(Boolean)
          : [previewRdc];
        const preview = await previewSalesReturnForRdcs({
          rdcIds: ids,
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

    // Independent modal filters (never restrict source RDCs to the receiving warehouse's own businessId)
    const access = await getSessionLocationAccess(session);
    const hasExplicitDestBiz = sp.has('destinationBusinessId');
    const hasExplicitDestLoc = sp.has('destinationLocationId');
    const destBizParam = (sp.get('destinationBusinessId') || '').trim();
    const destLocParam = (sp.get('destinationLocationId') || '').trim();
    const srcBizParam = (sp.get('sourceBusinessId') || '').trim();
    const srcLocParam = (sp.get('sourceLocationId') || '').trim();
    const searchParam = (sp.get('search') || '').trim();
    const fromParam = (sp.get('from') || '').trim();
    const toParam = (sp.get('to') || '').trim();
    const statusParam = (sp.get('status') || '').trim();

    if (destBizParam && !isValidObjectId(destBizParam)) return json({ error: 'Invalid destination company filter.' }, 400);
    if (destLocParam && !isValidObjectId(destLocParam)) return json({ error: 'Invalid destination location filter.' }, 400);
    if (srcBizParam && !isValidObjectId(srcBizParam)) return json({ error: 'Invalid source company filter.' }, 400);
    if (srcLocParam && !isValidObjectId(srcLocParam)) return json({ error: 'Invalid source location filter.' }, 400);

    // Authorize destination scope strictly
    if (!access.unrestricted) {
      if (destBizParam && !access.allowedBusinessIdSet.has(destBizParam)) {
        return json({ error: 'You are not authorized for that destination company.', code: 'FORBIDDEN_COMPANY' }, 403);
      }
      if (destLocParam && !access.allowedLocationIdSet.has(destLocParam)) {
        return json({ error: 'You are not authorized for that destination location.', code: 'FORBIDDEN_LOCATION' }, 403);
      }
    }

    const effectiveDestBiz = hasExplicitDestBiz ? destBizParam : (scope.businessId || '');
    const effectiveDestLoc = hasExplicitDestLoc ? destLocParam : (scope.locationId || '');

    const andFilters = [rdcDispatchModeQuery];
    if (effectiveDestLoc) {
      andFilters.push({ toLocationId: idMatch(effectiveDestLoc) });
    } else if (!access.unrestricted && access.allowedLocationIds?.length) {
      andFilters.push({ toLocationId: { $in: access.allowedLocationIds.flatMap((id) => [id, new Types.ObjectId(id)]) } });
    }
    if (effectiveDestBiz) {
      andFilters.push({ toBusinessId: idMatch(effectiveDestBiz) });
    } else if (!access.unrestricted && access.allowedBusinessIds?.length) {
      andFilters.push({ toBusinessId: { $in: access.allowedBusinessIds.flatMap((id) => [id, new Types.ObjectId(id)]) } });
    }

    // Source branch filters (NEVER restricted to destination businessId)
    if (srcBizParam) andFilters.push({ businessId: idMatch(srcBizParam) });
    if (srcLocParam) andFilters.push({ locationId: idMatch(srcLocParam) });

    if (fromParam || toParam) {
      const dateBounds = {};
      if (fromParam) {
        const start = new Date(`${fromParam}T00:00:00.000Z`);
        if (Number.isNaN(start.getTime())) return json({ error: 'Invalid From date.' }, 400);
        dateBounds.$gte = start;
      }
      if (toParam) {
        const end = new Date(`${toParam}T23:59:59.999Z`);
        if (Number.isNaN(end.getTime())) return json({ error: 'Invalid To date.' }, 400);
        dateBounds.$lte = end;
      }
      andFilters.push({ dcDate: dateBounds });
    }

    if (searchParam) {
      const rx = { $regex: escapeRegex(searchParam), $options: 'i' };
      andFilters.push({
        $or: [
          { dcNo: rx },
          { originalDcNos: rx },
          { 'items.barcodeNo': rx },
          { 'items.itemCode': rx },
          { 'items.originalDcNo': rx },
        ],
      });
    }

    // Eligible accepted RDCs awaiting Warehouse Sales Return (never normal forward DCs, cancelled, rejected, or completed)
    const filter = {
      module: MODULE,
      dcType: 'return',
      receivingStatus: 'accepted',
      status: { $ne: 'cancelled' },
      $and: andFilters,
    };

    if (sp.get('includeCompleted') !== '1') {
      filter.financialStatus = { $nin: ['completed', 'cancelled'] };
    }
    if (statusParam === 'pending') {
      filter.$and.push({
        $or: [
          { financialStatus: 'sales_return_pending' },
          { financialStatus: { $exists: false } },
          { financialStatus: null },
          { financialStatus: '' },
        ],
      });
    } else if (statusParam === 'partial') {
      filter.financialStatus = { $in: ['sales_return_generated', 'purchase_return_generated'] };
    }

    // Pending-acceptance diagnostic filter (same source/destination scope, purely informational — never bypasses acceptance)
    const pendingAnd = [
      {
        $or: [
          { receivingStatus: 'pending' },
          { receivingStatus: { $exists: false } },
          { receivingStatus: null },
        ],
      },
      { status: { $nin: ['cancelled', 'received'] } },
    ];
    if (effectiveDestLoc) {
      pendingAnd.push({ toLocationId: idMatch(effectiveDestLoc) });
    } else if (!access.unrestricted && access.allowedLocationIds?.length) {
      pendingAnd.push({ toLocationId: { $in: access.allowedLocationIds.flatMap((id) => [id, new Types.ObjectId(id)]) } });
    }
    if (effectiveDestBiz) {
      pendingAnd.push({ toBusinessId: idMatch(effectiveDestBiz) });
    } else if (!access.unrestricted && access.allowedBusinessIds?.length) {
      pendingAnd.push({ toBusinessId: { $in: access.allowedBusinessIds.flatMap((id) => [id, new Types.ObjectId(id)]) } });
    }
    if (srcBizParam) pendingAnd.push({ businessId: idMatch(srcBizParam) });
    if (srcLocParam) pendingAnd.push({ locationId: idMatch(srcLocParam) });

    const [rdcs, pendingAcceptanceDocs, allBizs, allLocs] = await Promise.all([
      StoreDeliveryChallan.find(filter)
        .sort({ acceptedAt: -1, dcDate: -1, _id: -1 })
        .limit(500)
        .lean(),
      StoreDeliveryChallan.find({
        module: MODULE,
        dcType: 'return',
        $and: pendingAnd,
      }).select('locationId dcNo').lean(),
      Business.find({}).select('name businessPrintName gstin').sort({ name: 1 }).lean(),
      CompanyLocation.find({}).select('name businessId gstin').sort({ name: 1 }).lean(),
    ]);

    const bizMap = new Map(allBizs.map((b) => [String(b._id), b]));
    const locMap = new Map(allLocs.map((l) => [String(l._id), l]));
    const bizLabel = (b) => b ? (b.businessPrintName || b.name || '') : '';

    // Build dynamic option lists from actual DB records (zero hardcoded IDs)
    const locBizIds = new Set(allLocs.map((l) => String(l.businessId || '')).filter(Boolean));
    const sourceCompanies = allBizs
      .filter((b) => locBizIds.has(String(b._id)))
      .map((b) => ({ _id: String(b._id), name: bizLabel(b), gstin: b.gstin || '' }));
    const sourceLocations = allLocs.map((l) => ({
      _id: String(l._id),
      name: l.name || '',
      businessId: l.businessId ? String(l.businessId) : '',
      gstin: l.gstin || bizMap.get(String(l.businessId || ''))?.gstin || '',
    }));
    const destinationLocations = access.unrestricted
      ? sourceLocations
      : sourceLocations.filter((l) => access.allowedLocationIdSet.has(l._id));
    const destBizSet = access.unrestricted
      ? new Set(sourceCompanies.map((b) => b._id))
      : access.allowedBusinessIdSet;
    const destinationCompanies = sourceCompanies.filter((b) => destBizSet.has(b._id));

    // Pending-acceptance summary by source location
    const pendingByLocMap = new Map();
    for (const p of pendingAcceptanceDocs) {
      const lid = String(p.locationId || '');
      const existing = pendingByLocMap.get(lid) || {
        locationId: lid,
        locationName: locMap.get(lid)?.name || 'Unknown Branch',
        count: 0,
      };
      existing.count += 1;
      pendingByLocMap.set(lid, existing);
    }

    const mappedRows = [];
    for (const d of rdcs) {
      const items = Array.isArray(d.items) ? d.items : [];
      const qtyInfo = computeRdcQtySummary(items);
      if (qtyInfo.pendingQty <= 0 && sp.get('includeCompleted') !== '1') continue;

      const srcBiz = bizMap.get(String(d.businessId || ''));
      const srcLoc = locMap.get(String(d.locationId || ''));
      const dstBiz = bizMap.get(String(d.toBusinessId || ''));
      const dstLoc = locMap.get(String(d.toLocationId || ''));
      const finStatus = d.financialStatus || 'sales_return_pending';

      mappedRows.push({
        _id: String(d._id),
        dcNo: d.dcNo,
        dcDate: d.dcDate,
        acceptedAt: d.acceptedAt,
        finYear: d.finYear || '',
        gstMode: d.gstMode || 'cgst_sgst',
        returnDispatchMode: d.returnDispatchMode || 'legacy',
        businessId: d.businessId ? String(d.businessId) : '',
        locationId: d.locationId ? String(d.locationId) : '',
        toBusinessId: d.toBusinessId ? String(d.toBusinessId) : '',
        toLocationId: d.toLocationId ? String(d.toLocationId) : '',
        fromBusinessName: bizLabel(srcBiz),
        fromBusinessGstin: srcLoc?.gstin || srcBiz?.gstin || '',
        fromLocationName: srcLoc?.name || '',
        toBusinessName: bizLabel(dstBiz),
        toLocationName: d.toLocationName || dstLoc?.name || '',
        customerGstn: d.customerGstn || dstLoc?.gstin || dstBiz?.gstin || '',
        originalDcNos: d.originalDcNos || [],
        itemCount: items.length,
        totalPcs: Number(d.totalPcs) || qtyInfo.totalPcs,
        totalMtr: Number(d.totalMtr) || qtyInfo.totalMtr,
        totalQty: Number(d.totalQty) || qtyInfo.totalQty,
        pendingPcs: qtyInfo.pendingPcs,
        pendingMtr: qtyInfo.pendingMtr,
        pendingQty: qtyInfo.pendingQty,
        returnReason: d.returnReason || '',
        financialStatus: finStatus,
        salesReturnNo: d.salesReturnNo || '',
        purchaseReturnNo: d.purchaseReturnNo || '',
        legacyMissingInvoiceLink: qtyInfo.missingInvoiceLink,
        legacyNote: qtyInfo.missingInvoiceLink
          ? 'Legacy RDC is missing original Sales/Purchase Invoice references on line items and cannot be imported until linked.'
          : '',
        items: items.map((l) => ({
          barcodeNo: l.barcodeNo || '',
          itemCode: l.itemCode || '',
          uom: l.uom || '',
          uomType: l.uomType || '',
          qty: Number(l.qty) || 0,
          returnedQty: Number(l.returnedQty) || 0,
          pendingQty: Math.max(0, r2((Number(l.qty) || 0) - (Number(l.returnedQty) || 0))),
          originalDcNo: l.originalDcNo || '',
          salesInvoiceId: l.salesInvoiceId ? String(l.salesInvoiceId) : '',
          purchaseInvoiceId: l.purchaseInvoiceId ? String(l.purchaseInvoiceId) : '',
        })),
      });
    }

    return json({
      rows: mappedRows,
      pendingAcceptanceCount: pendingAcceptanceDocs.length,
      pendingAcceptanceByLocation: [...pendingByLocMap.values()].sort((a, b) => b.count - a.count),
      options: {
        sourceCompanies,
        sourceLocations,
        destinationCompanies,
        destinationLocations,
      },
    });
  }

  return listStoreDocs(req, {
    Model: StoreSalesReturn,
    ...SCREEN,
    dateField: 'returnDate',
    searchFields: ['returnNo', 'salesInvoiceNo', 'salesInvoiceNos', 'returnDeliveryChallanNo', 'returnDeliveryChallanNos', 'linkedPurchaseReturnNo', 'reason'],
    sortKeys: ['returnNo', 'returnDate', 'totalQty', 'netValue'],
    refs: ['locationId', 'fromLocationId'],
    /* raised BY the buying store (`locationId`), against the store that
       issued the invoice (`fromLocationId`) */
    fromField: 'fromLocationId',
    toField: 'locationId',
    mapRow: (row) => ({
      ...row,
      einvoiceSummary: {
        status: row.einvoice?.status || '',
        irn: row.einvoice?.irn || '',
        ackNo: row.einvoice?.ackNo || '',
        ackDate: row.einvoice?.ackDate || null,
        errorMessage: row.einvoice?.errorMessage || '',
        environment: row.gstzen?.environment || '',
        processing: Boolean(row.gstzen?.lock),
      },
      ewayBillSummary: {
        status: row.ewayBill?.status || '',
        ewbNo: row.ewayBill?.ewbNo || '',
        generatedAt: row.ewayBill?.generatedAt || null,
        validTill: row.ewayBill?.validTill || null,
        reusedFromRdcNo: row.ewayBill?.reusedFromRdcNo || '',
        errorMessage: row.ewayBill?.errorMessage || '',
        environment: row.gstzen?.environment || '',
        processing: Boolean(row.gstzen?.lock),
      },
    }),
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
  const requestedRdcIds = Array.isArray(data.rdcIds) && data.rdcIds.length
    ? data.rdcIds
    : (data.rdcId ? [data.rdcId] : []);
  if (requestedRdcIds.length) {
    if (!isValidObjectId(scope.businessId) || !isValidObjectId(scope.locationId)) {
      return json({ error: 'Select the receiving Warehouse business and location in the top bar.' }, 422);
    }
    const profile = await storeMenuProfile({ businessId: scope.businessId, locationId: scope.locationId });
    if (profile.interStoreMenuMode !== 'warehouse_group') {
      return json({ error: 'Warehouse Sales Return creation is available only for authorized Warehouse locations.' }, 403);
    }
    try {
      const result = await withTransaction((dbSession) => createSalesReturnsFromRdcs({
        rdcIds: requestedRdcIds,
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
    if (err instanceof ChallanStockError) return challanStockResponse(err);
    if (err instanceof StoreStockError) return json({ error: err.message }, err.status);
    throw err;
  }

  return json({ ok: true, id: String(created._id), returnNo: created.returnNo });
}

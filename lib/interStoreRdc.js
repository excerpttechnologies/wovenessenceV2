import { createHash } from 'node:crypto';
import { isValidObjectId, Types } from 'mongoose';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import StoreDeliveryChallan, { DC_STATUS, MODULE, RECEIVING_STATUS } from '@/models/StoreDeliveryChallan';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import DocSetup from '@/models/DocSetup';
import { nextDocNumber, nextSeriesNumber } from '@/lib/docnumber';
import { loadReturnAllocations } from '@/lib/interStoreReturnAllocations';
import { InterStoreWorkflowError } from '@/lib/interStoreWorkflow';
import { returnQuantityError } from '@/lib/purchaseReturnItems';
import { returnReasonError, returnReasonFields, returnReasonLabel, returnText } from '@/lib/purchaseReturnReasons';
import { nextRdcNumber, finYearShortCode } from '@/lib/rdcNumbering';
import { applyStoreTotals, GST_MODE, r2 } from '@/lib/storeSell';
import { salesInvoiceRounding } from '@/lib/gstzen/salesInvoiceRounding';
import { dispatchBarcodePurchaseReturn } from '@/lib/storeStock';
import { postStoreSharingJournal, reverseStoreSharingJournal } from '@/lib/storeProfitSharing';
import { addStoreShareAdjustment, storeShareAdjustment, storeShareAdjustmentTotals } from '@/lib/storeSharingAmounts';
import { uomBucketOf } from '@/lib/barcodeUnits';
import { normalizeGstin } from '@/lib/gstin';

const id = (v) => String(v || '');
const hash = (v) => createHash('sha256').update(v).digest('hex');
const fail = (message, status = 422, code = 'RDC_ERROR') => {
  throw new InterStoreWorkflowError(message, status, code);
};

export function splitUomTotals(lines = []) {
  let totalPcs = 0;
  let totalMtr = 0;
  for (const line of lines) {
    const qty = Number(line?.qty) || 0;
    const bucket = uomBucketOf({ uomType: line?.uomType, uom: line?.uom });
    if (bucket === 'MTR') totalMtr += qty;
    else totalPcs += qty;
  }
  return { totalPcs: r2(totalPcs), totalMtr: r2(totalMtr) };
}

/**
 * Plan and validate RDC lines from loadReturnAllocations output.
 * Groups by destination (toBusinessId, toLocationId) so all returns to the
 * same supplying Warehouse stay on ONE RDC even if they originated across
 * multiple forward DCs / Sales Invoices.
 */
export function planRdcDispatch(choices, rows) {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const seen = new Set();
  const usedStock = new Map();
  const groups = new Map();

  for (const choice of choices) {
    const row = byKey.get(choice.key);
    if (!row || row.barcodeNo !== choice.barcodeNo) {
      fail('A selected barcode or purchase allocation is no longer eligible for return.');
    }
    if (seen.has(row.key)) {
      fail(`Duplicate allocation detected for barcode ${row.barcodeNo}.`);
    }
    seen.add(row.key);

    const reasonErr = returnReasonError(choice);
    const qtyErr = returnQuantityError(row, choice.qty);
    if (reasonErr || qtyErr) {
      fail(`${row.barcodeNo}: ${reasonErr || qtyErr}`);
    }

    const toStockPointId = id(choice.toStockPointId || row.defaultToStockPointId);
    if (!row.toStockPoints.some((p) => p.id === toStockPointId)) {
      fail(`Select a valid destination stock point for ${row.barcodeNo}.`);
    }

    const destKey = JSON.stringify([row.toBusinessId, row.toLocationId]);
    const group = groups.get(destKey) || {
      toBusinessId: row.toBusinessId,
      toLocationId: row.toLocationId,
      toStockPointId,
      lines: [],
      sourceInvoiceIds: new Set(),
      sourcePurchaseIds: new Set(),
      originalDcIds: new Set(),
      originalDcNos: new Set(),
    };
    if (choice.toStockPointId && id(choice.toStockPointId) !== group.toStockPointId) {
      fail('Use one destination Warehouse stock point per RDC.');
    }

    let remaining = r2(choice.qty);
    const moves = [];
    for (const allocation of row.allocations) {
      const avail = r2(allocation.maxQty - (usedStock.get(allocation.stockId) || 0));
      const take = r2(Math.min(remaining, avail));
      if (take <= 0) continue;
      usedStock.set(allocation.stockId, r2((usedStock.get(allocation.stockId) || 0) + take));
      moves.push({ stockId: allocation.stockId, originStockId: allocation.originStockId, qty: take });
      remaining = r2(remaining - take);
      if (!remaining) break;
    }
    if (remaining > 0) {
      fail(`Selected allocations share stock. Reduce return quantity for ${row.barcodeNo}.`);
    }

    const { stockMoves, profitSharing, lineProfitShare, sharedAmountsAdjusted, ...salesLine } = row.salesLine;
    group.lines.push({
      ...salesLine,
      qty: r2(choice.qty),
      unitRate: row.unitRate ?? salesLine.unitRate,
      gstPct: row.gstPct ?? salesLine.gstPct,
      uom: row.uom,
      uomType: row.uomType,
      image: row.image || salesLine.image || '',
      printDescription: row.description,
      supplierRef: row.supplierRef || '',
      purchaseInvoiceId: row.purchaseInvoiceId,
      purchaseInvoiceNo: row.purchaseInvoiceNo,
      purchaseInvoiceLineId: row.purchaseInvoiceLineId,
      salesInvoiceId: row.salesInvoiceId,
      salesInvoiceNo: row.salesInvoiceNo,
      originalDcId: row.originalDcId,
      originalDcNo: row.originalDcNo,
      receivingBusinessId: id(row.pi.businessId),
      receivingLocationId: id(row.pi.locationId),
      supplyingBusinessId: row.toBusinessId,
      supplyingLocationId: row.toLocationId,
      toStockPointId: group.toStockPointId,
      purchasedQty: row.purchasedQty,
      alreadyReturnedQty: row.alreadyReturnedQty,
      availableStockQty: row.availableStockQty,
      returnableQty: row.returnableQty,
      ...returnReasonFields(choice),
      remarks: returnText(choice.remarks),
      returnStockMoves: moves,
    });
    group.sourceInvoiceIds.add(row.salesInvoiceId);
    group.sourcePurchaseIds.add(row.purchaseInvoiceId);
    group.originalDcIds.add(row.originalDcId);
    if (row.originalDcNo) group.originalDcNos.add(row.originalDcNo);
    groups.set(destKey, group);
  }
  return [...groups.values()];
}

const rdcSummary = (dc) => ({
  id: id(dc._id),
  dcNo: dc.dcNo,
  toLocationName: dc.toLocationName || '',
  totalQty: dc.totalQty || 0,
  totalPcs: dc.totalPcs || 0,
  totalMtr: dc.totalMtr || 0,
});

/**
 * Create & dispatch one or more Return Delivery Challans (RDCs) from a
 * non-Warehouse branch to the original supplying Warehouse(s).
 * Moves physical stock ONCE out of the branch into RETURN_IN_TRANSIT.
 */
export async function dispatchInterStoreRdc({ businessId, locationId, finYear, data, user, session }) {
  if (!session) fail('A database transaction is required to dispatch a Return Delivery Challan.', 503);

  const { requestId, stockPointId, items, narration = '' } = data || {};
  if (
    typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestId)
    || !isValidObjectId(stockPointId)
    || !Array.isArray(items) || items.length === 0 || items.length > 200
    || items.some((item) => typeof item?.key !== 'string' || typeof item.barcodeNo !== 'string' || item.barcodeNo.length > 150)
  ) {
    fail('Select a valid source stock point and one or more barcode items.');
  }
  const dcDate = new Date(data.dcDate || data.returnDate);
  if (!(data.dcDate || data.returnDate) || Number.isNaN(dcDate.getTime())) {
    fail('Select a valid RDC date.');
  }

  const scope = { businessId, locationId };
  const requestHash = hash(JSON.stringify({ finYear, stockPointId, dcDate: dcDate.toISOString(), narration, items }));

  // Idempotency guard against double submit
  const existing = await StoreDeliveryChallan.find({
    ...scope,
    dcType: 'return',
    returnDispatchMode: 'rdc',
    'items.rdcRequestId': requestId,
  }).session(session).lean();
  if (existing.length) {
    return existing.map(rdcSummary);
  }

  const alloc = await loadReturnAllocations({
    ...scope,
    stockPointId,
    codes: [...new Set(items.map((i) => i.barcodeNo))],
    includeDisplay: false,
    session,
  });
  const groups = planRdcDispatch(items, alloc.rows);
  if (!groups.length) fail('No valid return lines were provided.');

  const actor = String(user?.name || user?.email || '');
  const dispatched = [];

  for (const [index, group] of groups.entries()) {
    const target = await CompanyLocation.findOne({
      _id: group.toLocationId,
      businessId: group.toBusinessId,
    }).session(session).lean();
    if (!target) fail('The original supplying Warehouse location is unavailable.');

    const targetBiz = await Business.findById(group.toBusinessId).select('name businessPrintName gstin').session(session).lean();
    const { dcNo, prefix } = await nextRdcNumber({
      businessId,
      locationId,
      finYear,
      dcDate,
    }, session);

    // Bump reservation version on every involved PurchaseInvoice to serialize concurrent returns
    for (const piId of group.sourcePurchaseIds) {
      await PurchaseInvoice.updateOne(
        { _id: piId },
        { $inc: { returnReservationVersion: 1 } },
        { session }
      );
    }

    const dcId = new Types.ObjectId(hash(JSON.stringify([id(businessId), id(locationId), requestId, index])).slice(0, 24));
    const linesWithMeta = group.lines.map((line) => ({ ...line, rdcRequestId: requestId, rdcRequestHash: requestHash }));
    const { totalPcs, totalMtr } = splitUomTotals(linesWithMeta);
    const totalQty = r2(totalPcs + totalMtr);
    const reason = [...new Set(linesWithMeta.map(returnReasonLabel).filter(Boolean))].join(', ');
    const originalDcIds = [...group.originalDcIds];
    const originalDcNos = [...group.originalDcNos];
    const sourcePurchaseIds = [...group.sourcePurchaseIds];
    const sourceInvoiceIds = [...group.sourceInvoiceIds];

    const dcDoc = {
      _id: dcId,
      module: MODULE,
      dcType: 'return',
      returnDispatchMode: 'rdc',
      postingStage: 'invoice',
      businessId,
      fromBusinessId: businessId,
      locationId,
      finYear: finYear || '',
      toBusinessId: group.toBusinessId,
      toLocationId: group.toLocationId,
      toStockPointId: group.toStockPointId,
      toLocationName: target.name || '',
      customerGstn: target.gstin || targetBiz?.gstin || '',
      customerAddress: [target.addressLine1, target.addressLine2, target.city, target.state, target.zipCode].filter(Boolean).join(', '),
      stockPointId,
      dcNo,
      rdcPrefix: prefix,
      dcDate,
      dispatchedAt: new Date(),
      sourcePurchaseInvoiceId: sourcePurchaseIds.length === 1 ? sourcePurchaseIds[0] : null,
      sourceSalesInvoiceId: sourceInvoiceIds.length === 1 ? sourceInvoiceIds[0] : null,
      sourceDeliveryChallanId: originalDcIds.length === 1 ? originalDcIds[0] : null,
      originalDcNos,
      returnReason: reason,
      remarks: returnText(narration),
      narration: returnText(narration),
      gstMode: GST_MODE.CGST_SGST,
      taxableValue: 0,
      igstTotal: 0,
      cgstTotal: 0,
      sgstTotal: 0,
      roundOff: 0,
      totalQty,
      totalPcs,
      totalMtr,
      netValue: 0,
      status: DC_STATUS.DISPATCHED,
      receivingStatus: RECEIVING_STATUS.PENDING,
      financialStatus: 'sales_return_pending',
      returnStockMoved: false,
      items: linesWithMeta,
      createdBy: actor,
    };

    const [created] = await StoreDeliveryChallan.create([dcDoc], { session });

    // Authoritative physical stock deduction ONCE (branch -> RETURN_IN_TRANSIT)
    await dispatchBarcodePurchaseReturn(
      {
        ...created.toObject(),
        toLocationId: target._id,
        toStockPointId: new Types.ObjectId(group.toStockPointId),
      },
      session,
      user
    );

    dispatched.push(rdcSummary(created));
  }

  return dispatched;
}

/**
 * Preview one or more accepted RDCs grouped by original Sales Invoice /
 * Purchase Invoice, using the ORIGINAL Sales Invoice rates, discounts, HSN,
 * GST%, return reasons, remarks, and images. Preserves each line's source
 * RDC reference (`rdcId`, `rdcNo`).
 */
/**
 * Validate that selected accepted RDCs (and optionally their referenced
 * original Sales Invoices) are legally and technically compatible to be
 * consolidated into ONE Warehouse Sales Return document.
 */
export const rdcDispatchModeQuery = {
  $or: [
    { returnDispatchMode: 'rdc' },
    { returnDispatchMode: { $exists: false } },
    { returnDispatchMode: null },
    { returnDispatchMode: '' },
  ],
};

export function rdcCompatibilityError(selectedRows = [], invoices = []) {
  if (!Array.isArray(selectedRows) || selectedRows.length === 0) return '';
  if (selectedRows.length > 1) {
    const first = selectedRows[0];
    const fy = String(first.finYear || '');
    const mode = String(first.gstMode || '');
    const firstGstin = normalizeGstin(first.customerGstn);
    const firstSourceGstin = normalizeGstin(first.fromBusinessGstin);
    for (const row of selectedRows.slice(1)) {
      if (String(row.businessId || '') !== String(first.businessId || '')
        || String(row.locationId || '') !== String(first.locationId || '')) {
        return 'Selected Return DCs must belong to the same returning business and branch location.';
      }
      if (String(row.toBusinessId || '') !== String(first.toBusinessId || '')
        || String(row.toLocationId || '') !== String(first.toLocationId || '')) {
        return 'Selected Return DCs must be addressed to the same receiving Warehouse.';
      }
      if (fy && row.finYear && String(row.finYear) !== fy) {
        return 'Selected Return DCs must belong to the same financial year.';
      }
      if (mode && row.gstMode && String(row.gstMode) !== mode) {
        return 'Selected Return DCs have incompatible GST modes.';
      }
      const rowGstin = normalizeGstin(row.customerGstn);
      if (firstGstin && rowGstin && rowGstin !== firstGstin) {
        return 'Selected Return DCs carry incompatible GSTINs.';
      }
      const rowSourceGstin = normalizeGstin(row.fromBusinessGstin);
      if (firstSourceGstin && rowSourceGstin && rowSourceGstin !== firstSourceGstin) {
        return 'Selected Return DCs belong to different returning GST registrations.';
      }
    }
  }
  if (Array.isArray(invoices) && invoices.length > 1) {
    const distinctSellerBiz = new Set();
    const distinctBuyerBiz = new Set();
    const distinctGstModes = new Set();
    const distinctBuyerGstins = new Set();
    for (const inv of invoices) {
      if (inv?.businessId) distinctSellerBiz.add(String(inv.businessId));
      if (inv?.toBusinessId) distinctBuyerBiz.add(String(inv.toBusinessId));
      if (inv?.gstMode) distinctGstModes.add(String(inv.gstMode));
      const buyerGstin = normalizeGstin(inv?.customerGstn);
      if (buyerGstin) distinctBuyerGstins.add(buyerGstin);
    }
    if (distinctSellerBiz.size > 1) {
      return 'Selected RDCs reference original Sales Invoices from different supplying businesses and cannot be consolidated into one Sales Return.';
    }
    if (distinctBuyerBiz.size > 1) {
      return 'Selected RDCs reference original Sales Invoices from different returning businesses and cannot be consolidated into one Sales Return.';
    }
    if (distinctBuyerGstins.size > 1) {
      return 'Selected RDCs reference original Sales Invoices with different buyer GSTINs and cannot be consolidated into one Sales Return.';
    }
    if (distinctGstModes.size > 1) {
      return 'Selected RDCs reference original Sales Invoices with conflicting GST modes (IGST vs CGST+SGST) and cannot be consolidated into one Sales Return.';
    }
  }
  return '';
}

function applyEqualGstTotals(lines, mode) {
  const totals = applyStoreTotals(lines, { mode });
  if (mode === GST_MODE.CGST_SGST) {
    const rounded = salesInvoiceRounding({ ...totals, items: totals.items }, { allocateLineRoundOff: true });
    if (rounded?.fields) Object.assign(totals, rounded.fields);
  }
  return totals;
}

function collectReturnLineKey(invId, line) {
  return JSON.stringify([id(invId), id(line?.lineId || line?.barcodeNo)]);
}

function validateAndMergeRdcLines({ dcs, invMap, piMap, includeExisting = false, existingReturns = [] }) {
  const mergedLines = [];
  const invIdSet = new Set();
  const invNoSet = new Set();
  const piIdSet = new Set();
  const piNoSet = new Set();
  const dcIdSet = new Set();
  const dcNoSet = new Set();
  const supplierInvNoSet = new Set();
  const seenRdcLine = new Set();
  const requestedByInvLine = new Map();
  const requestedByPiLine = new Map();
  const warnings = [];

  for (const dc of dcs) {
    for (const rdcLine of dc.items || []) {
      const rdcLineKey = JSON.stringify([id(dc._id), id(rdcLine.lineId || rdcLine.barcodeNo)]);
      if (seenRdcLine.has(rdcLineKey)) {
        warnings.push(`Duplicate line skipped for barcode ${rdcLine.barcodeNo} (${dc.dcNo}).`);
        continue;
      }
      seenRdcLine.add(rdcLineKey);

      const invId = id(rdcLine.salesInvoiceId);
      const piId = id(rdcLine.purchaseInvoiceId);
      const inv = invMap.get(invId);
      const pi = piMap.get(piId);
      if (!inv || !pi) fail(`Original Sales/Purchase Invoice missing for barcode ${rdcLine.barcodeNo} (${dc.dcNo}).`, 422);

      const invLine = (inv.items || []).find((l) => (
        rdcLine.lineId ? id(l.lineId) === id(rdcLine.lineId) : l.barcodeNo === rdcLine.barcodeNo
      ));
      if (!invLine) fail(`Original Sales Invoice line not found for barcode ${rdcLine.barcodeNo} (${dc.dcNo}).`, 422);

      const piLine = (pi.items || []).find((l) => (
        rdcLine.purchaseInvoiceLineId
          ? id(l.lineId) === id(rdcLine.purchaseInvoiceLineId)
          : (rdcLine.lineId ? id(l.lineId) === id(rdcLine.lineId) : l.barcodeNo === rdcLine.barcodeNo)
      ));
      if (!piLine) fail(`Original Purchase Invoice line not found for barcode ${rdcLine.barcodeNo} (${dc.dcNo}).`, 422);

      const qty = r2(rdcLine.qty);
      if (!(qty > 0)) fail(`Invalid return quantity for barcode ${rdcLine.barcodeNo} (${dc.dcNo}).`, 422);

      const invKey = collectReturnLineKey(invId, invLine);
      const invReq = r2((requestedByInvLine.get(invKey) || 0) + qty);
      const invRemaining = r2((Number(invLine.qty) || 0) - r2(invLine.returnedQty) - r2(invLine.debitedQty));
      if (invReq > invRemaining && !includeExisting) {
        fail(`Barcode ${rdcLine.barcodeNo} (${inv.invoiceNo}) has only ${invRemaining} remaining eligible return qty (requested ${invReq}).`, 409, 'QTY_EXCEEDED');
      }
      if (invReq > invRemaining && includeExisting) {
        warnings.push(`Barcode ${rdcLine.barcodeNo} (${inv.invoiceNo}) exceeds remaining returnable qty (${invRemaining}).`);
      }
      requestedByInvLine.set(invKey, invReq);

      const piKey = collectReturnLineKey(piId, piLine);
      const piReq = r2((requestedByPiLine.get(piKey) || 0) + qty);
      const piRemaining = r2((Number(piLine.qty) || 0) - r2(piLine.returnedQty));
      if (piReq > piRemaining && !includeExisting) {
        fail(`Barcode ${rdcLine.barcodeNo} (${pi.purchaseInvoiceNo}) has only ${piRemaining} remaining eligible purchase return qty (requested ${piReq}).`, 409, 'QTY_EXCEEDED');
      }
      requestedByPiLine.set(piKey, piReq);

      const { stockMoves, profitSharing, lineProfitShare, sharedAmountsAdjusted, ...cleanInvLine } = invLine;
      mergedLines.push({
        ...cleanInvLine,
        qty,
        uom: rdcLine.uom || invLine.uom,
        uomType: rdcLine.uomType || invLine.uomType,
        image: rdcLine.image || invLine.image || '',
        printDescription: rdcLine.printDescription || invLine.printDescription || invLine.itemName,
        rdcId: id(dc._id),
        rdcNo: dc.dcNo,
        salesInvoiceId: invId,
        salesInvoiceNo: inv.invoiceNo || '',
        salesInvoiceDate: inv.invoiceDate || null,
        originalDcId: rdcLine.originalDcId || '',
        originalDcNo: rdcLine.originalDcNo || '',
        purchaseInvoiceId: piId,
        purchaseInvoiceNo: pi.purchaseInvoiceNo || '',
        purchaseInvoiceLineId: id(piLine.lineId || rdcLine.purchaseInvoiceLineId || invLine.lineId),
        ...returnReasonFields(rdcLine),
        remarks: returnText(rdcLine.remarks),
      });

      invIdSet.add(invId);
      if (inv.invoiceNo) invNoSet.add(inv.invoiceNo);
      piIdSet.add(piId);
      if (pi.purchaseInvoiceNo) piNoSet.add(pi.purchaseInvoiceNo);
      if (pi.vendorDocNo) supplierInvNoSet.add(pi.vendorDocNo);
      else if (inv.invoiceNo) supplierInvNoSet.add(inv.invoiceNo);
      if (rdcLine.originalDcNo) dcNoSet.add(rdcLine.originalDcNo);
      if (isValidObjectId(rdcLine.originalDcId)) dcIdSet.add(id(rdcLine.originalDcId));
    }
  }

  const existingSr = includeExisting
    ? existingReturns.find((r) => r.sourceType === 'warehouseSalesReturn')
    : null;
  const existingPr = includeExisting
    ? existingReturns.find((r) => r.sourceType === 'purchaseReturn')
    : null;

  return {
    lines: mergedLines,
    invIds: [...invIdSet],
    invNos: [...invNoSet],
    piIds: [...piIdSet],
    piNos: [...piNoSet],
    dcIds: [...dcIdSet],
    dcNos: [...dcNoSet],
    supplierInvNos: [...supplierInvNoSet],
    warnings,
    existingSalesReturn: existingSr ? { _id: id(existingSr._id), returnNo: existingSr.returnNo } : null,
    existingPurchaseReturn: existingPr ? { _id: id(existingPr._id), returnNo: existingPr.returnNo } : null,
  };
}

export async function previewSalesReturnForRdcs({ rdcIds = [], businessId, locationId }) {
  const uniqueRdcIds = [...new Set((Array.isArray(rdcIds) ? rdcIds : [rdcIds]).map(id).filter(isValidObjectId))];
  if (!uniqueRdcIds.length) fail('Select at least one accepted Return Delivery Challan.');

  const dcs = await StoreDeliveryChallan.find({
    _id: { $in: uniqueRdcIds },
    module: MODULE,
    dcType: 'return',
    ...rdcDispatchModeQuery,
  }).sort({ dcDate: 1, _id: 1 }).lean();

  if (dcs.length !== uniqueRdcIds.length) {
    fail('One or more selected Return Delivery Challans were not found.', 404);
  }
  for (const dc of dcs) {
    if (
      String(dc.toLocationId || '') !== String(locationId || '')
      || (businessId && dc.toBusinessId && String(dc.toBusinessId) !== String(businessId))
    ) {
      fail(`Switch to the receiving Warehouse location for ${dc.dcNo}.`, 403, 'FORBIDDEN_LOCATION');
    }
    if (dc.status === DC_STATUS.CANCELLED || dc.receivingStatus !== RECEIVING_STATUS.ACCEPTED) {
      fail(`${dc.dcNo} must be physically accepted before generating a Sales Return.`, 409);
    }
    if (dc.financialStatus === 'completed') {
      fail(`${dc.dcNo} has already been fully processed.`, 409, 'ALREADY_PROCESSED');
    }
  }

  const invoiceIds = [...new Set(dcs.flatMap((dc) => (dc.items || []).map((l) => id(l.salesInvoiceId))).filter(isValidObjectId))];
  const piIds = [...new Set(dcs.flatMap((dc) => (dc.items || []).map((l) => id(l.purchaseInvoiceId))).filter(isValidObjectId))];
  const dcObjectIds = dcs.map((d) => d._id);

  const first = dcs[0];
  const [retBiz, retLoc, whBiz, whLoc, invoices, purchases, existingReturns] = await Promise.all([
    Business.findById(first.businessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
    CompanyLocation.findById(first.locationId).select('name gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
    Business.findById(first.toBusinessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
    CompanyLocation.findById(first.toLocationId).select('name gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
    StoreSalesInvoice.find({ _id: { $in: invoiceIds } }).lean(),
    PurchaseInvoice.find({ _id: { $in: piIds } }).lean(),
    StoreSalesReturn.find({
      $or: [
        { returnDeliveryChallanId: { $in: dcObjectIds } },
        { returnDeliveryChallanIds: { $in: dcObjectIds } },
      ],
      status: { $ne: 'cancelled' },
    }).lean(),
  ]);

  const compatErr = rdcCompatibilityError(dcs, invoices);
  if (compatErr) fail(compatErr, 422, 'INCOMPATIBLE_RDCS');

  const invMap = new Map(invoices.map((i) => [id(i._id), i]));
  const piMap = new Map(purchases.map((p) => [id(p._id), p]));

  const merged = validateAndMergeRdcLines({
    dcs,
    invMap,
    piMap,
    includeExisting: true,
    existingReturns,
  });
  if (!merged.lines.length) fail('No eligible return items found on the selected Return Delivery Challans.', 422);

  const gstMode = invoices[0]?.gstMode || first.gstMode || GST_MODE.CGST_SGST;
  const totals = applyEqualGstTotals(merged.lines, gstMode);
  const rdcIdList = dcs.map((d) => id(d._id));
  const rdcNoList = dcs.map((d) => d.dcNo);

  const consolidatedGroup = {
    salesInvoiceId: merged.invIds[0] || '',
    salesInvoiceIds: merged.invIds,
    salesInvoiceNo: merged.invNos.join(', '),
    salesInvoiceNos: merged.invNos,
    purchaseInvoiceId: merged.piIds[0] || '',
    purchaseInvoiceIds: merged.piIds,
    purchaseInvoiceNo: merged.piNos.join(', '),
    purchaseInvoiceNos: merged.piNos,
    supplierInvoiceNo: merged.supplierInvNos.join(', '),
    gstMode,
    existingSalesReturn: merged.existingSalesReturn,
    existingPurchaseReturn: merged.existingPurchaseReturn,
    rdcIds: rdcIdList,
    rdcNos: rdcNoList,
    warnings: merged.warnings,
    taxableValue: totals.taxableValue,
    igstTotal: totals.igstTotal,
    cgstTotal: totals.cgstTotal,
    sgstTotal: totals.sgstTotal,
    roundOff: totals.roundOff,
    totalQty: totals.totalQty,
    netValue: totals.netValue,
    lines: totals.items,
  };

  const rdcs = dcs.map((dc) => ({
    _id: id(dc._id),
    dcNo: dc.dcNo,
    dcDate: dc.dcDate,
    finYear: dc.finYear,
    receivingStatus: dc.receivingStatus,
    financialStatus: dc.financialStatus || 'sales_return_pending',
    returnReason: dc.returnReason || '',
    remarks: dc.remarks || '',
    originalDcNos: dc.originalDcNos || [],
    totalPcs: Number(dc.totalPcs) || 0,
    totalMtr: Number(dc.totalMtr) || 0,
    totalQty: Number(dc.totalQty) || 0,
    salesReturnNo: dc.salesReturnNo || '',
    purchaseReturnNo: dc.purchaseReturnNo || '',
  }));

  return {
    rdc: rdcs[0],
    rdcs,
    parties: {
      returningBusiness: retBiz,
      returningLocation: retLoc,
      warehouseBusiness: whBiz,
      warehouseLocation: whLoc,
    },
    groups: [consolidatedGroup],
  };
}

export async function previewSalesReturnForRdc({ rdcId, businessId, locationId }) {
  return previewSalesReturnForRdcs({ rdcIds: [rdcId], businessId, locationId });
}

function sameIdSet(a = [], b = []) {
  const sa = [...new Set(a.map(id).filter(Boolean))].sort();
  const sb = [...new Set(b.map(id).filter(Boolean))].sort();
  return sa.length === sb.length && sa.every((v, i) => v === sb[i]);
}

/**
 * Create ONE consolidated Warehouse Sales Return for one or more compatible
 * accepted RDCs (even when items span multiple original Sales Invoices) AND
 * automatically generate ONE corresponding consolidated Branch Purchase Return
 * at the original returning branch.
 *
 * CRITICAL: Does NOT post any physical stock movement — stock already moved
 * out at RDC dispatch and settled into Warehouse on RDC acceptance!
 */
export async function createSalesReturnsFromRdcs({
  rdcIds = [],
  businessId,
  locationId,
  finYear,
  returnDate = new Date(),
  user,
  session,
}) {
  if (!session) fail('A database transaction is required to generate a Sales Return.', 503);
  const uniqueRdcIds = [...new Set((Array.isArray(rdcIds) ? rdcIds : [rdcIds]).map(id).filter(isValidObjectId))];
  if (!uniqueRdcIds.length) fail('Select at least one accepted Return Delivery Challan.');

  const dcs = await StoreDeliveryChallan.find({
    _id: { $in: uniqueRdcIds },
    module: MODULE,
    dcType: 'return',
    ...rdcDispatchModeQuery,
  }).sort({ dcDate: 1, _id: 1 }).session(session).lean();

  if (dcs.length !== uniqueRdcIds.length) {
    fail('One or more selected Return Delivery Challans were not found.', 404);
  }
  for (const dc of dcs) {
    if (
      String(dc.toLocationId || '') !== String(locationId || '')
      || (businessId && dc.toBusinessId && String(dc.toBusinessId) !== String(businessId))
    ) {
      fail(`Switch to the receiving Warehouse location to process ${dc.dcNo}.`, 403, 'FORBIDDEN_LOCATION');
    }
    if (dc.status === DC_STATUS.CANCELLED || dc.receivingStatus !== RECEIVING_STATUS.ACCEPTED || !dc.returnStockMoved) {
      fail(`Accept physical Return Delivery Challan ${dc.dcNo} before generating a Sales Return.`, 409);
    }
  }

  const parsedDate = new Date(returnDate);
  if (Number.isNaN(parsedDate.getTime())) fail('Enter a valid Sales Return date.');

  const dcObjectIds = dcs.map((d) => d._id);
  const dcIdStrings = dcs.map((d) => id(d._id));
  const dcNoList = dcs.map((d) => d.dcNo);

  // Check if any active Sales Return already claims ANY of these RDCs
  const existingSrs = await StoreSalesReturn.find({
    $or: [
      { returnDeliveryChallanId: { $in: dcObjectIds } },
      { returnDeliveryChallanIds: { $in: dcObjectIds } },
    ],
    sourceType: 'warehouseSalesReturn',
    status: { $ne: 'cancelled' },
  }).session(session).lean();

  if (existingSrs.length) {
    const exactMatch = existingSrs.length === 1 && sameIdSet(
      existingSrs[0].returnDeliveryChallanIds?.length
        ? existingSrs[0].returnDeliveryChallanIds
        : [existingSrs[0].returnDeliveryChallanId],
      dcIdStrings
    );
    if (exactMatch) {
      const srDoc = existingSrs[0];
      const prDoc = srDoc.linkedPurchaseReturnId
        ? await StoreSalesReturn.findById(srDoc.linkedPurchaseReturnId).session(session).lean()
        : null;
      return {
        ok: true,
        alreadyCreated: true,
        rdcNo: dcNoList.join(', '),
        rdcNos: dcNoList,
        salesReturns: [{
          id: id(srDoc._id),
          returnNo: srDoc.returnNo,
          salesInvoiceNo: srDoc.salesInvoiceNo || '',
          salesInvoiceNos: srDoc.salesInvoiceNos || (srDoc.salesInvoiceNo ? [srDoc.salesInvoiceNo] : []),
          rdcNos: dcNoList,
          linkedPurchaseReturnId: prDoc ? id(prDoc._id) : '',
          linkedPurchaseReturnNo: prDoc?.returnNo || srDoc.linkedPurchaseReturnNo || '',
          netValue: srDoc.netValue,
        }],
        purchaseReturns: prDoc ? [{
          id: id(prDoc._id),
          returnNo: prDoc.returnNo,
          purchaseInvoiceNo: prDoc.purchaseInvoiceNo || '',
          purchaseInvoiceNos: prDoc.purchaseInvoiceNos || (prDoc.purchaseInvoiceNo ? [prDoc.purchaseInvoiceNo] : []),
          rdcNos: dcNoList,
          linkedSalesReturnId: id(srDoc._id),
          linkedSalesReturnNo: srDoc.returnNo,
          netValue: prDoc.netValue,
        }] : [],
      };
    }
    const conflictNos = existingSrs.map((r) => r.returnNo).join(', ');
    fail(`One or more selected Return DCs are already included in an active Sales Return (${conflictNos}). Cancel that Sales Return first if you need to reconsolidate.`, 409, 'ALREADY_PROCESSED');
  }

  for (const dc of dcs) {
    if (dc.financialStatus === 'completed') {
      fail(`${dc.dcNo} has already been marked completed. Refresh and try again.`, 409, 'ALREADY_PROCESSED');
    }
  }

  const invoiceIds = [...new Set(dcs.flatMap((dc) => (dc.items || []).map((l) => id(l.salesInvoiceId))).filter(isValidObjectId))];
  const piIds = [...new Set(dcs.flatMap((dc) => (dc.items || []).map((l) => id(l.purchaseInvoiceId))).filter(isValidObjectId))];
  const [invoices, purchases] = await Promise.all([
    StoreSalesInvoice.find({ _id: { $in: invoiceIds } }).session(session).lean(),
    PurchaseInvoice.find({ _id: { $in: piIds } }).session(session).lean(),
  ]);

  const compatErr = rdcCompatibilityError(dcs, invoices);
  if (compatErr) fail(compatErr, 422, 'INCOMPATIBLE_RDCS');

  const invMap = new Map(invoices.map((i) => [id(i._id), i]));
  const piMap = new Map(purchases.map((p) => [id(p._id), p]));

  const merged = validateAndMergeRdcLines({ dcs, invMap, piMap, includeExisting: false });
  if (!merged.lines.length) fail('No eligible return items found on the selected Return Delivery Challans.', 422);

  const primaryRdc = dcs[0];
  const actor = String(user?.name || user?.email || '');
  const srFinYear = finYear || primaryRdc.finYear || '';
  const yy = finYearShortCode(srFinYear, parsedDate);
  const mode = invoices[0]?.gstMode || primaryRdc.gstMode || GST_MODE.CGST_SGST;

  // Document-level totals & round-off computed ONCE for all consolidated lines (equal CGST/SGST for GSTZen)
  const totals = applyEqualGstTotals(merged.lines, mode);
  const reason = [...new Set(totals.items.map(returnReasonLabel).filter(Boolean))].join(', ')
    || [...new Set(dcs.map((d) => d.returnReason).filter(Boolean))].join(', ');
  const initiatedBy = [...new Set(dcs.map((d) => d.createdBy).filter(Boolean))].join(', ');

  // 1. Generate ONE Warehouse Sales Return number atomically
  const hasSrDocSetup = await DocSetup.exists({
    documentType: 'Inter Company Sales Return',
    $or: [{ businessId: primaryRdc.toBusinessId }, { companyId: primaryRdc.toBusinessId }],
    ...(srFinYear ? { finYear: srFinYear } : {}),
    status: { $ne: false },
  }).session(session ?? undefined);
  const srNo = hasSrDocSetup
    ? await nextDocNumber(StoreSalesReturn, 'returnNo', 'Inter Company Sales Return', {
      businessId: primaryRdc.toBusinessId,
      finYear: srFinYear,
    }, session)
    : await nextSeriesNumber(StoreSalesReturn, 'returnNo', `ISSR/${yy}/`, {
      scope: { businessId: primaryRdc.toBusinessId, locationId: primaryRdc.toLocationId, finYear: srFinYear },
      pad: 4,
    }, session);

  const [createdSr] = await StoreSalesReturn.create([{
    module: MODULE,
    sourceType: 'warehouseSalesReturn',
    businessId: primaryRdc.toBusinessId,
    locationId: primaryRdc.toLocationId,
    fromLocationId: primaryRdc.locationId,
    returningBusinessId: primaryRdc.businessId,
    returningLocationId: primaryRdc.locationId,
    finYear: srFinYear,
    returnNo: srNo,
    returnDate: parsedDate,
    salesInvoiceId: merged.invIds[0] || null,
    salesInvoiceNo: merged.invNos.join(', '),
    salesInvoiceIds: merged.invIds.map((x) => new Types.ObjectId(x)),
    salesInvoiceNos: merged.invNos,
    purchaseInvoiceId: merged.piIds[0] || null,
    purchaseInvoiceNo: merged.piNos.join(', '),
    purchaseInvoiceIds: merged.piIds.map((x) => new Types.ObjectId(x)),
    purchaseInvoiceNos: merged.piNos,
    supplierInvoiceNo: merged.supplierInvNos.join(', '),
    returnDeliveryChallanId: primaryRdc._id,
    returnDeliveryChallanNo: dcNoList.join(', '),
    returnDeliveryChallanIds: dcObjectIds,
    returnDeliveryChallanNos: dcNoList,
    deliveryChallanIds: merged.dcIds.map((x) => new Types.ObjectId(x)),
    deliveryChallanNos: merged.dcNos,
    reason,
    gstMode: mode,
    taxableValue: totals.taxableValue,
    igstTotal: totals.igstTotal,
    cgstTotal: totals.cgstTotal,
    sgstTotal: totals.sgstTotal,
    roundOff: totals.roundOff,
    totalQty: totals.totalQty,
    netValue: totals.netValue,
    // Physical stock was ALREADY settled into Warehouse on RDC Accept!
    stockMoved: false,
    physicalStockViaRdc: true,
    status: 'confirmed',
    items: totals.items,
    createdBy: actor,
    initiatedBy,
  }], { session });
  const srDoc = createdSr.toObject();

  // 2. Generate ONE consolidated auto-linked Branch Purchase Return
  const prNo = await nextSeriesNumber(StoreSalesReturn, 'returnNo', 'ISPR/', {
    scope: { businessId: primaryRdc.businessId, locationId: primaryRdc.locationId, finYear: primaryRdc.finYear || finYear || '' },
    pad: 4,
  }, session);

  const [createdPr] = await StoreSalesReturn.create([{
    module: MODULE,
    sourceType: 'purchaseReturn',
    autoGeneratedFromSalesReturn: true,
    businessId: primaryRdc.businessId,
    locationId: primaryRdc.locationId,
    fromLocationId: primaryRdc.toLocationId,
    finYear: primaryRdc.finYear || finYear || '',
    returnNo: prNo,
    returnDate: parsedDate,
    salesInvoiceId: merged.invIds[0] || null,
    salesInvoiceNo: merged.invNos.join(', '),
    salesInvoiceIds: merged.invIds.map((x) => new Types.ObjectId(x)),
    salesInvoiceNos: merged.invNos,
    purchaseInvoiceId: merged.piIds[0] || null,
    purchaseInvoiceNo: merged.piNos.join(', '),
    purchaseInvoiceIds: merged.piIds.map((x) => new Types.ObjectId(x)),
    purchaseInvoiceNos: merged.piNos,
    supplierInvoiceNo: merged.supplierInvNos.join(', '),
    returnDeliveryChallanId: primaryRdc._id,
    returnDeliveryChallanNo: dcNoList.join(', '),
    returnDeliveryChallanIds: dcObjectIds,
    returnDeliveryChallanNos: dcNoList,
    linkedSalesReturnId: srDoc._id,
    linkedSalesReturnNo: srDoc.returnNo,
    deliveryChallanIds: merged.dcIds.map((x) => new Types.ObjectId(x)),
    deliveryChallanNos: merged.dcNos,
    reason,
    gstMode: mode,
    taxableValue: totals.taxableValue,
    igstTotal: totals.igstTotal,
    cgstTotal: totals.cgstTotal,
    sgstTotal: totals.sgstTotal,
    roundOff: totals.roundOff,
    totalQty: totals.totalQty,
    netValue: totals.netValue,
    // Marks financial return confirmed; NO duplicate physical stock movement written!
    stockMoved: true,
    physicalStockViaRdc: true,
    status: 'confirmed',
    items: totals.items,
    createdBy: actor,
    initiatedBy,
  }], { session });
  const prDoc = createdPr.toObject();

  // Cross-link Sales Return <-> Purchase Return bidirectionally
  await StoreSalesReturn.updateOne(
    { _id: srDoc._id },
    { $set: { linkedPurchaseReturnId: prDoc._id, linkedPurchaseReturnNo: prDoc.returnNo } },
    { session }
  );

  // 3. Increment returnedQty on EACH referenced original Sales Invoice & Purchase Invoice line
  for (const b of totals.items) {
    const lineFilter = b.lineId ? { 'elem.lineId': String(b.lineId) } : { 'elem.barcodeNo': b.barcodeNo };
    const piLineFilter = b.purchaseInvoiceLineId
      ? { 'elem.lineId': String(b.purchaseInvoiceLineId) }
      : lineFilter;
    const qty = r2(b.qty);
    const piRes = await PurchaseInvoice.updateOne(
      { _id: new Types.ObjectId(b.purchaseInvoiceId) },
      { $inc: { 'items.$[elem].returnedQty': qty } },
      { arrayFilters: [piLineFilter], session }
    );
    if (!piRes.matchedCount) {
      fail(`Could not update returned quantity on Purchase Invoice ${b.purchaseInvoiceNo || ''}.`, 409);
    }
    const invRes = await StoreSalesInvoice.updateOne(
      { _id: new Types.ObjectId(b.salesInvoiceId) },
      { $inc: { 'items.$[elem].returnedQty': qty } },
      { arrayFilters: [lineFilter], session }
    );
    if (!invRes.matchedCount) {
      fail(`Could not update returned quantity on Sales Invoice ${b.salesInvoiceNo || ''}.`, 409);
    }
  }

  // 4. Post profit-sharing adjustment journals per referenced original invoice that has sharing enabled
  const itemsByInv = new Map();
  for (const item of totals.items) {
    const list = itemsByInv.get(item.salesInvoiceId) || [];
    list.push(item);
    itemsByInv.set(item.salesInvoiceId, list);
  }
  const journalIds = [];
  const journalAdjustments = [];
  let totalProfitShareAdj = 0;
  let seq = 1;
  for (const [invIdStr, invLines] of itemsByInv.entries()) {
    const inv = invMap.get(invIdStr);
    if (!inv || inv.profitSharingPercent == null) continue;
    const adjustedItems = [];
    const invItemsCopy = (inv.items || []).map((l) => ({ ...l }));
    const perLineAdj = [];
    for (const item of invLines) {
      const orig = invItemsCopy.find((line) => (
        item.lineId ? String(line.lineId) === String(item.lineId) : String(line.barcodeNo) === String(item.barcodeNo)
      ));
      if (!orig) continue;
      const figures = storeShareAdjustment(orig, item.qty);
      adjustedItems.push({ ...item, ...figures });
      orig.sharedAmountsAdjusted = addStoreShareAdjustment(orig.sharedAmountsAdjusted, figures);
      perLineAdj.push({ lineId: String(orig.lineId || ''), barcodeNo: String(orig.barcodeNo || ''), figures });
    }
    if (!adjustedItems.length) continue;
    const shareTotals = storeShareAdjustmentTotals(adjustedItems);
    const invTotals = applyEqualGstTotals(invLines, mode);
    const journalId = await postStoreSharingJournal({
      invoice: inv,
      doc: {
        ...srDoc,
        taxableValue: invTotals.taxableValue,
        igstTotal: invTotals.igstTotal,
        cgstTotal: invTotals.cgstTotal,
        sgstTotal: invTotals.sgstTotal,
        roundOff: invTotals.roundOff,
        netValue: invTotals.netValue,
        profitShareAmount: shareTotals.profitShareAmount || 0,
        items: adjustedItems,
      },
      reference: srDoc.returnNo,
      date: parsedDate,
      user,
      session,
      adjustment: true,
      postingSeq: seq++,
    });
    if (journalId) {
      journalIds.push(journalId);
      totalProfitShareAdj = r2(totalProfitShareAdj + (shareTotals.profitShareAmount || 0));
      journalAdjustments.push({
        salesInvoiceId: invIdStr,
        journalId: id(journalId),
        profitShareAmount: shareTotals.profitShareAmount || 0,
        lines: perLineAdj,
      });
      await StoreSalesInvoice.updateOne(
        { _id: inv._id },
        {
          $set: {
            profitShareAdjustedAmount: r2((inv.profitShareAdjustedAmount || 0) + (shareTotals.profitShareAmount || 0)),
          },
        },
        { session }
      );
      for (const adjLine of perLineAdj) {
        const adjFilter = adjLine.lineId
          ? { 'elem.lineId': adjLine.lineId }
          : { 'elem.barcodeNo': adjLine.barcodeNo };
        const updatedLine = invItemsCopy.find((l) => (
          adjLine.lineId ? String(l.lineId) === adjLine.lineId : String(l.barcodeNo) === adjLine.barcodeNo
        ));
        if (!updatedLine) continue;
        await StoreSalesInvoice.updateOne(
          { _id: inv._id },
          { $set: { 'items.$[elem].sharedAmountsAdjusted': updatedLine.sharedAmountsAdjusted } },
          { arrayFilters: [adjFilter], session }
        );
      }
    }
  }
  if (journalIds.length) {
    await StoreSalesReturn.updateOne(
      { _id: srDoc._id },
      {
        $set: {
          journalId: journalIds[0],
          journalIds,
          journalAdjustments,
          profitShareAmount: totalProfitShareAdj,
        },
      },
      { session }
    );
  }

  // 5. Atomically mark ALL selected RDCs completed and pointing at the ONE SR & ONE PR
  const rdcUpdateRes = await StoreDeliveryChallan.updateMany(
    { _id: { $in: dcObjectIds }, financialStatus: { $ne: 'completed' } },
    {
      $set: {
        salesReturnId: srDoc._id,
        salesReturnNo: srDoc.returnNo,
        salesReturnIds: [srDoc._id],
        salesReturnNos: [srDoc.returnNo],
        purchaseReturnId: prDoc._id,
        purchaseReturnNo: prDoc.returnNo,
        purchaseReturnIds: [prDoc._id],
        purchaseReturnNos: [prDoc.returnNo],
        financialStatus: 'completed',
      },
    },
    { session }
  );
  if (rdcUpdateRes.modifiedCount !== dcObjectIds.length) {
    fail('One or more selected Return DCs were modified by another request. Reload and retry.', 409, 'CONCURRENT_MODIFICATION');
  }

  return {
    ok: true,
    alreadyCreated: false,
    rdcNo: dcNoList.join(', '),
    rdcNos: dcNoList,
    salesReturns: [{
      id: id(srDoc._id),
      returnNo: srDoc.returnNo,
      salesInvoiceNo: merged.invNos.join(', '),
      salesInvoiceNos: merged.invNos,
      rdcNos: dcNoList,
      linkedPurchaseReturnId: id(prDoc._id),
      linkedPurchaseReturnNo: prDoc.returnNo,
      netValue: srDoc.netValue,
    }],
    purchaseReturns: [{
      id: id(prDoc._id),
      returnNo: prDoc.returnNo,
      purchaseInvoiceNo: merged.piNos.join(', '),
      purchaseInvoiceNos: merged.piNos,
      rdcNos: dcNoList,
      linkedSalesReturnId: id(srDoc._id),
      linkedSalesReturnNo: srDoc.returnNo,
      netValue: prDoc.netValue,
    }],
  };
}

/**
 * Safely cancel a Warehouse Sales Return created from RDCs (never hard-deletes
 * numbers or reuses sequences, never touches physical barcode stock because
 * stock moved on RDC Accept, and strictly blocks IRN-issued documents).
 *
 * Releases all linked RDC allocations back to `sales_return_pending` so they
 * can be re-selected and consolidated again, cancels the linked auto-generated
 * branch Purchase Return, reverses `returnedQty` on every referenced original
 * Sales/Purchase Invoice line, and reverses any profit-sharing journals.
 */
export async function cancelSalesReturnById({ id: srId, user, reason = '', session }) {
  if (!session) fail('A database transaction is required to cancel a Sales Return.', 503);
  if (!isValidObjectId(srId)) fail('Sales Return ID is invalid.', 404);

  const sr = await StoreSalesReturn.findById(srId).session(session).lean();
  if (!sr) fail('Sales Return not found.', 404);
  if (sr.sourceType === 'purchaseReturn') {
    fail('Auto-generated Purchase Returns cannot be deleted directly. Cancel the linked Warehouse Sales Return instead.', 409);
  }
  if (sr.status === 'cancelled') {
    fail('This Sales Return is already cancelled.', 409, 'ALREADY_CANCELLED');
  }
  if (!sr.physicalStockViaRdc && sr.stockMoved) {
    fail('A legacy Sales Return that moved physical stock directly cannot be cancelled here. Raise the opposite transaction instead.', 409);
  }
  if (sr.gstzen?.lock) {
    fail('An E-Invoice request is currently in progress for this Sales Return. Wait and refresh before cancelling.', 409, 'EINVOICE_LOCKED');
  }
  if (sr.einvoice?.irn || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(sr.einvoice?.status)) {
    fail(
      sr.einvoice?.status === 'CANCELLED'
        ? 'An E-Invoice IRN was issued and cancelled for this Sales Return. Direct deletion is blocked to preserve GST cancellation and audit history.'
        : 'Cannot cancel/delete: an E-Invoice IRN exists (or requires reconciliation) for this Sales Return. Cancel the IRN within the permitted 24-hour window via the GSTZen E-Invoice panel first.',
      409,
      'EINVOICE_BLOCKS_DELETE'
    );
  }
  if (sr.ewayBill?.ewbNo || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(sr.ewayBill?.status)) {
    fail(
      sr.ewayBill?.status === 'CANCELLED'
        ? 'An E-Way Bill was issued and cancelled for this Sales Return. Direct deletion is blocked to preserve GST audit history.'
        : 'Cannot cancel/delete: an E-Way Bill exists (or requires reconciliation) for this Sales Return. Cancel the E-Way Bill within the permitted 24-hour window first.',
      409,
      'EWAYBILL_BLOCKS_DELETE'
    );
  }

  const now = new Date();
  const actor = String(user?.name || user?.email || '');
  const cancelReason = returnText(reason) || 'Cancelled for RDC reconsolidation';

  // Atomically mark the Sales Return cancelled
  const locked = await StoreSalesReturn.findOneAndUpdate(
    { _id: sr._id, status: { $ne: 'cancelled' }, 'gstzen.lock': { $exists: false } },
    { $set: { status: 'cancelled', cancelledAt: now, cancelledBy: actor, cancelReason } },
    { new: true, session }
  ).lean();
  if (!locked) fail('This Sales Return changed while cancelling. Refresh and try again.', 409);

  // Cancel linked auto-generated Branch Purchase Return
  const prFilter = sr.linkedPurchaseReturnId
    ? { _id: sr.linkedPurchaseReturnId, sourceType: 'purchaseReturn', status: { $ne: 'cancelled' } }
    : { linkedSalesReturnId: sr._id, sourceType: 'purchaseReturn', status: { $ne: 'cancelled' } };
  const linkedPr = await StoreSalesReturn.findOneAndUpdate(
    prFilter,
    { $set: { status: 'cancelled', cancelledAt: now, cancelledBy: actor, cancelReason } },
    { new: true, session }
  ).lean();

  // Reverse returnedQty on each referenced original Sales Invoice & Purchase Invoice line
  for (const b of sr.items || []) {
    const qty = r2(b.qty);
    if (!(qty > 0)) continue;
    const invId = b.salesInvoiceId || sr.salesInvoiceId;
    const piId = b.purchaseInvoiceId || sr.purchaseInvoiceId;
    if (isValidObjectId(piId)) {
      const piLineFilter = b.purchaseInvoiceLineId
        ? { 'elem.lineId': String(b.purchaseInvoiceLineId), 'elem.returnedQty': { $gte: qty } }
        : (b.lineId
          ? { 'elem.lineId': String(b.lineId), 'elem.returnedQty': { $gte: qty } }
          : { 'elem.barcodeNo': b.barcodeNo, 'elem.returnedQty': { $gte: qty } });
      await PurchaseInvoice.updateOne(
        { _id: new Types.ObjectId(id(piId)) },
        { $inc: { 'items.$[elem].returnedQty': -qty } },
        { arrayFilters: [piLineFilter], session }
      );
    }
    if (isValidObjectId(invId)) {
      const invLineFilter = b.lineId
        ? { 'elem.lineId': String(b.lineId), 'elem.returnedQty': { $gte: qty } }
        : { 'elem.barcodeNo': b.barcodeNo, 'elem.returnedQty': { $gte: qty } };
      await StoreSalesInvoice.updateOne(
        { _id: new Types.ObjectId(id(invId)) },
        { $inc: { 'items.$[elem].returnedQty': -qty } },
        { arrayFilters: [invLineFilter], session }
      );
    }
  }

  // Reverse profit-sharing journals & sharedAmountsAdjusted
  const allJournalIds = [...new Set([
    ...(sr.journalId ? [id(sr.journalId)] : []),
    ...((sr.journalIds || []).map(id)),
  ].filter(isValidObjectId))];
  for (const jId of allJournalIds) {
    await reverseStoreSharingJournal(jId, session);
  }
  for (const adj of sr.journalAdjustments || []) {
    if (!isValidObjectId(adj?.salesInvoiceId)) continue;
    const inv = await StoreSalesInvoice.findById(adj.salesInvoiceId).session(session).lean();
    if (!inv) continue;
    const invItemsCopy = (inv.items || []).map((l) => ({ ...l }));
    for (const entry of adj.lines || []) {
      const target = invItemsCopy.find((line) => (
        entry.lineId ? String(line.lineId) === String(entry.lineId) : String(line.barcodeNo) === String(entry.barcodeNo)
      ));
      if (target && entry.figures) {
        target.sharedAmountsAdjusted = addStoreShareAdjustment(target.sharedAmountsAdjusted, entry.figures, -1);
      }
    }
    await StoreSalesInvoice.updateOne(
      { _id: inv._id },
      {
        $set: {
          profitShareAdjustedAmount: Math.max(0, r2((inv.profitShareAdjustedAmount || 0) - Number(adj.profitShareAmount || 0))),
        },
      },
      { session }
    );
    for (const entry of adj.lines || []) {
      const target = invItemsCopy.find((line) => (
        entry.lineId ? String(line.lineId) === String(entry.lineId) : String(line.barcodeNo) === String(entry.barcodeNo)
      ));
      if (!target || !entry.figures) continue;
      const adjFilter = entry.lineId
        ? { 'elem.lineId': String(entry.lineId) }
        : { 'elem.barcodeNo': String(entry.barcodeNo) };
      await StoreSalesInvoice.updateOne(
        { _id: inv._id },
        { $set: { 'items.$[elem].sharedAmountsAdjusted': target.sharedAmountsAdjusted } },
        { arrayFilters: [adjFilter], session }
      );
    }
  }

  // Release all linked RDCs back to `sales_return_pending`
  const rdcIds = [...new Set([
    ...(sr.returnDeliveryChallanId ? [id(sr.returnDeliveryChallanId)] : []),
    ...((sr.returnDeliveryChallanIds || []).map(id)),
  ].filter(isValidObjectId))];
  const releasedRdcNos = [];
  for (const rdcIdStr of rdcIds) {
    const rdc = await StoreDeliveryChallan.findById(rdcIdStr).session(session).lean();
    if (!rdc) continue;
    const srIdStr = id(sr._id);
    const prIdStr = linkedPr ? id(linkedPr._id) : id(sr.linkedPurchaseReturnId);
    const nextSrIds = (rdc.salesReturnIds || (rdc.salesReturnId ? [rdc.salesReturnId] : []))
      .map(id).filter((x) => x && x !== srIdStr);
    const nextSrNos = (rdc.salesReturnNos || (rdc.salesReturnNo ? String(rdc.salesReturnNo).split(',').map((s) => s.trim()) : []))
      .filter((x) => x && x !== sr.returnNo);
    const nextPrIds = (rdc.purchaseReturnIds || (rdc.purchaseReturnId ? [rdc.purchaseReturnId] : []))
      .map(id).filter((x) => x && x !== prIdStr);
    const nextPrNos = (rdc.purchaseReturnNos || (rdc.purchaseReturnNo ? String(rdc.purchaseReturnNo).split(',').map((s) => s.trim()) : []))
      .filter((x) => x && x !== (linkedPr?.returnNo || sr.linkedPurchaseReturnNo));

    await StoreDeliveryChallan.updateOne(
      { _id: rdc._id },
      {
        $set: {
          salesReturnId: nextSrIds.length ? new Types.ObjectId(nextSrIds[0]) : null,
          salesReturnNo: nextSrNos.join(', '),
          salesReturnIds: nextSrIds.map((x) => new Types.ObjectId(x)),
          salesReturnNos: nextSrNos,
          purchaseReturnId: nextPrIds.length ? new Types.ObjectId(nextPrIds[0]) : null,
          purchaseReturnNo: nextPrNos.join(', '),
          purchaseReturnIds: nextPrIds.map((x) => new Types.ObjectId(x)),
          purchaseReturnNos: nextPrNos,
          financialStatus: nextSrIds.length ? 'completed' : 'sales_return_pending',
        },
      },
      { session }
    );
    releasedRdcNos.push(rdc.dcNo);
  }

  return {
    ok: true,
    returnNo: sr.returnNo,
    cancelledPurchaseReturnNo: linkedPr?.returnNo || sr.linkedPurchaseReturnNo || '',
    releasedRdcNos,
  };
}

export async function createSalesReturnFromRdc(args) {
  return createSalesReturnsFromRdcs({ ...args, rdcIds: [args.rdcId] });
}

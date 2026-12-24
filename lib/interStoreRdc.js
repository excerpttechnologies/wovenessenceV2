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
import { dispatchBarcodePurchaseReturn } from '@/lib/storeStock';
import { postStoreSharingJournal } from '@/lib/storeProfitSharing';
import { addStoreShareAdjustment, storeShareAdjustment, storeShareAdjustmentTotals } from '@/lib/storeSharingAmounts';
import { uomBucketOf } from '@/lib/barcodeUnits';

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
export function rdcCompatibilityError(selectedRows = []) {
  if (!Array.isArray(selectedRows) || selectedRows.length <= 1) return '';
  const first = selectedRows[0];
  const fy = String(first.finYear || '');
  const mode = String(first.gstMode || '');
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
  }
  return '';
}

export async function previewSalesReturnForRdcs({ rdcIds = [], businessId, locationId }) {
  const uniqueRdcIds = [...new Set((Array.isArray(rdcIds) ? rdcIds : [rdcIds]).map(id).filter(isValidObjectId))];
  if (!uniqueRdcIds.length) fail('Select at least one accepted Return Delivery Challan.');

  const dcs = await StoreDeliveryChallan.find({
    _id: { $in: uniqueRdcIds },
    module: MODULE,
    dcType: 'return',
    returnDispatchMode: 'rdc',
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

  const compatErr = rdcCompatibilityError(dcs);
  if (compatErr) fail(compatErr, 422, 'INCOMPATIBLE_RDCS');

  const first = dcs[0];
  const [retBiz, retLoc, whBiz, whLoc] = await Promise.all([
    Business.findById(first.businessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
    CompanyLocation.findById(first.locationId).select('name gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
    Business.findById(first.toBusinessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
    CompanyLocation.findById(first.toLocationId).select('name gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
  ]);

  const invoiceIds = [...new Set(dcs.flatMap((dc) => (dc.items || []).map((l) => id(l.salesInvoiceId))).filter(isValidObjectId))];
  const piIds = [...new Set(dcs.flatMap((dc) => (dc.items || []).map((l) => id(l.purchaseInvoiceId))).filter(isValidObjectId))];
  const dcObjectIds = dcs.map((d) => d._id);

  const [invoices, purchases, existingReturns] = await Promise.all([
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
  const invMap = new Map(invoices.map((i) => [id(i._id), i]));
  const piMap = new Map(purchases.map((p) => [id(p._id), p]));

  const groupMap = new Map();
  const seenKeys = new Set();

  for (const dc of dcs) {
    for (const rdcLine of dc.items || []) {
      const allocKey = JSON.stringify([id(dc._id), id(rdcLine.lineId || rdcLine.barcodeNo)]);
      if (seenKeys.has(allocKey)) continue;
      seenKeys.add(allocKey);

      const invId = id(rdcLine.salesInvoiceId);
      const piId = id(rdcLine.purchaseInvoiceId);
      const inv = invMap.get(invId);
      const pi = piMap.get(piId);
      if (!inv || !pi) fail(`Original Sales/Purchase Invoice missing for barcode ${rdcLine.barcodeNo} (${dc.dcNo}).`, 422);

      const invLine = (inv.items || []).find((l) => (
        rdcLine.lineId ? id(l.lineId) === id(rdcLine.lineId) : l.barcodeNo === rdcLine.barcodeNo
      ));
      if (!invLine) fail(`Original Sales Invoice line not found for barcode ${rdcLine.barcodeNo} (${dc.dcNo}).`, 422);

      const key = JSON.stringify([invId, piId]);
      const existingSr = existingReturns.find((r) => (
        r.sourceType === 'warehouseSalesReturn' && id(r.salesInvoiceId) === invId
        && (id(r.returnDeliveryChallanId) === id(dc._id) || (r.returnDeliveryChallanIds || []).map(id).includes(id(dc._id)))
      ));
      const existingPr = existingReturns.find((r) => (
        r.sourceType === 'purchaseReturn' && id(r.salesInvoiceId) === invId
        && (id(r.returnDeliveryChallanId) === id(dc._id) || (r.returnDeliveryChallanIds || []).map(id).includes(id(dc._id)))
      ));

      const entry = groupMap.get(key) || {
        salesInvoiceId: invId,
        salesInvoiceNo: inv.invoiceNo || '',
        salesInvoiceDate: inv.invoiceDate,
        purchaseInvoiceId: piId,
        purchaseInvoiceNo: pi.purchaseInvoiceNo || '',
        supplierInvoiceNo: pi.vendorDocNo || inv.invoiceNo || '',
        gstMode: inv.gstMode || GST_MODE.CGST_SGST,
        existingSalesReturn: existingSr ? { _id: id(existingSr._id), returnNo: existingSr.returnNo } : null,
        existingPurchaseReturn: existingPr ? { _id: id(existingPr._id), returnNo: existingPr.returnNo } : null,
        rdcIds: new Set(),
        rdcNos: new Set(),
        lines: [],
      };
      entry.rdcIds.add(id(dc._id));
      entry.rdcNos.add(dc.dcNo);
      const { stockMoves, profitSharing, lineProfitShare, sharedAmountsAdjusted, ...cleanInvLine } = invLine;
      entry.lines.push({
        ...cleanInvLine,
        qty: r2(rdcLine.qty),
        uom: rdcLine.uom || invLine.uom,
        uomType: rdcLine.uomType || invLine.uomType,
        image: rdcLine.image || invLine.image || '',
        printDescription: rdcLine.printDescription || invLine.printDescription || invLine.itemName,
        rdcId: id(dc._id),
        rdcNo: dc.dcNo,
        originalDcId: rdcLine.originalDcId || '',
        originalDcNo: rdcLine.originalDcNo || '',
        returnReason: rdcLine.returnReason || dc.returnReason || '',
        otherReturnReason: rdcLine.otherReturnReason || '',
        remarks: rdcLine.remarks || '',
      });
      groupMap.set(key, entry);
    }
  }

  const groups = [...groupMap.values()].map((g) => {
    const totals = applyStoreTotals(g.lines, { mode: g.gstMode });
    return {
      ...g,
      rdcIds: [...g.rdcIds],
      rdcNos: [...g.rdcNos],
      taxableValue: totals.taxableValue,
      igstTotal: totals.igstTotal,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      roundOff: totals.roundOff,
      totalQty: totals.totalQty,
      netValue: totals.netValue,
      lines: totals.items,
    };
  });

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
    groups,
  };
}

export async function previewSalesReturnForRdc({ rdcId, businessId, locationId }) {
  return previewSalesReturnForRdcs({ rdcIds: [rdcId], businessId, locationId });
}

/**
 * Create Warehouse Sales Return(s) against an accepted RDC AND automatically
 * generate the corresponding Branch Purchase Return(s) at the original
 * returning branch.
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
    returnDispatchMode: 'rdc',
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

  const compatErr = rdcCompatibilityError(dcs);
  if (compatErr) fail(compatErr, 422, 'INCOMPATIBLE_RDCS');

  const parsedDate = new Date(returnDate);
  if (Number.isNaN(parsedDate.getTime())) fail('Enter a valid Sales Return date.');

  const invoiceIds = [...new Set(dcs.flatMap((dc) => (dc.items || []).map((l) => id(l.salesInvoiceId))).filter(isValidObjectId))];
  const piIds = [...new Set(dcs.flatMap((dc) => (dc.items || []).map((l) => id(l.purchaseInvoiceId))).filter(isValidObjectId))];
  const [invoices, purchases] = await Promise.all([
    StoreSalesInvoice.find({ _id: { $in: invoiceIds } }).session(session).lean(),
    PurchaseInvoice.find({ _id: { $in: piIds } }).session(session).lean(),
  ]);
  const invMap = new Map(invoices.map((i) => [id(i._id), i]));
  const piMap = new Map(purchases.map((p) => [id(p._id), p]));

  const groups = new Map();
  const seenKeys = new Set();
  for (const dc of dcs) {
    for (const rdcLine of dc.items || []) {
      const allocKey = JSON.stringify([id(dc._id), id(rdcLine.lineId || rdcLine.barcodeNo)]);
      if (seenKeys.has(allocKey)) continue;
      seenKeys.add(allocKey);

      const invId = id(rdcLine.salesInvoiceId);
      const piId = id(rdcLine.purchaseInvoiceId);
      const inv = invMap.get(invId);
      const pi = piMap.get(piId);
      if (!inv || !pi) fail(`Original Sales/Purchase Invoice missing for barcode ${rdcLine.barcodeNo} (${dc.dcNo}).`, 422);
      const invLine = (inv.items || []).find((l) => (
        rdcLine.lineId ? id(l.lineId) === id(rdcLine.lineId) : l.barcodeNo === rdcLine.barcodeNo
      ));
      if (!invLine) fail(`Original Sales Invoice line missing for barcode ${rdcLine.barcodeNo} (${dc.dcNo}).`, 422);

      const key = JSON.stringify([invId, piId]);
      const g = groups.get(key) || {
        inv,
        pi,
        lines: [],
        dcNos: new Set(),
        dcIds: new Set(),
        rdcMap: new Map(),
      };
      const { stockMoves, profitSharing, lineProfitShare, sharedAmountsAdjusted, ...cleanInvLine } = invLine;
      g.lines.push({
        ...cleanInvLine,
        qty: r2(rdcLine.qty),
        uom: rdcLine.uom || invLine.uom,
        uomType: rdcLine.uomType || invLine.uomType,
        image: rdcLine.image || invLine.image || '',
        printDescription: rdcLine.printDescription || invLine.printDescription || invLine.itemName,
        rdcId: id(dc._id),
        rdcNo: dc.dcNo,
        originalDcId: rdcLine.originalDcId || '',
        originalDcNo: rdcLine.originalDcNo || '',
        purchaseInvoiceId: id(pi._id),
        purchaseInvoiceNo: pi.purchaseInvoiceNo || '',
        purchaseInvoiceLineId: rdcLine.purchaseInvoiceLineId || id(invLine.lineId),
        ...returnReasonFields(rdcLine),
        remarks: returnText(rdcLine.remarks),
      });
      if (rdcLine.originalDcNo) g.dcNos.add(rdcLine.originalDcNo);
      if (isValidObjectId(rdcLine.originalDcId)) g.dcIds.add(rdcLine.originalDcId);
      g.rdcMap.set(id(dc._id), dc);
      groups.set(key, g);
    }
  }

  const firstDc = dcs[0];
  const actor = String(user?.name || user?.email || '');
  const yy = finYearShortCode(finYear || firstDc.finYear || '', parsedDate);
  const createdSalesReturns = [];
  const createdPurchaseReturns = [];
  const rdcUpdates = new Map(dcs.map((d) => [id(d._id), { srIds: [], srNos: [], prIds: [], prNos: [] }]));
  let alreadyCreatedAll = true;

  for (const { inv, pi, lines, dcNos, dcIds, rdcMap } of groups.values()) {
    const groupRdcs = [...rdcMap.values()];
    const groupRdcIds = groupRdcs.map((d) => d._id);
    const groupRdcNos = groupRdcs.map((d) => d.dcNo);
    const primaryRdc = groupRdcs[0];
    const mode = inv.gstMode || GST_MODE.CGST_SGST;
    const totals = applyStoreTotals(lines, { mode });
    const reason = [...new Set(lines.map(returnReasonLabel).filter(Boolean))].join(', ') || primaryRdc.returnReason || '';

    // 1. Check / Create Warehouse Sales Return (idempotent across overlapping RDC sets)
    let srDoc = await StoreSalesReturn.findOne({
      $or: [
        { returnDeliveryChallanId: { $in: groupRdcIds } },
        { returnDeliveryChallanIds: { $in: groupRdcIds } },
      ],
      salesInvoiceId: inv._id,
      sourceType: 'warehouseSalesReturn',
      status: { $ne: 'cancelled' },
    }).session(session).lean();

    const createdNewSr = !srDoc;
    if (!srDoc) {
      alreadyCreatedAll = false;
      const srFinYear = finYear || primaryRdc.finYear || '';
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

      const [created] = await StoreSalesReturn.create([{
        module: MODULE,
        sourceType: 'warehouseSalesReturn',
        businessId: primaryRdc.toBusinessId,
        locationId: primaryRdc.toLocationId,
        fromLocationId: primaryRdc.locationId,
        returningBusinessId: primaryRdc.businessId,
        returningLocationId: primaryRdc.locationId,
        finYear: finYear || primaryRdc.finYear || '',
        returnNo: srNo,
        returnDate: parsedDate,
        salesInvoiceId: inv._id,
        salesInvoiceNo: inv.invoiceNo || '',
        purchaseInvoiceId: pi._id,
        purchaseInvoiceNo: pi.purchaseInvoiceNo || '',
        supplierInvoiceNo: pi.vendorDocNo || inv.invoiceNo || '',
        returnDeliveryChallanId: primaryRdc._id,
        returnDeliveryChallanNo: groupRdcNos.join(', '),
        returnDeliveryChallanIds: groupRdcIds,
        returnDeliveryChallanNos: groupRdcNos,
        deliveryChallanIds: [...dcIds],
        deliveryChallanNos: [...dcNos],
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
        initiatedBy: [...new Set(groupRdcs.map((d) => d.createdBy).filter(Boolean))].join(', '),
      }], { session });
      srDoc = created.toObject();
    }

    // 2. Check / Automatically Create Branch Purchase Return (idempotent)
    let prDoc = await StoreSalesReturn.findOne({
      $or: [
        { returnDeliveryChallanId: { $in: groupRdcIds } },
        { returnDeliveryChallanIds: { $in: groupRdcIds } },
      ],
      salesInvoiceId: inv._id,
      sourceType: 'purchaseReturn',
      status: { $ne: 'cancelled' },
    }).session(session).lean();

    const createdNewPr = !prDoc;
    if (!prDoc) {
      alreadyCreatedAll = false;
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
        salesInvoiceId: inv._id,
        salesInvoiceNo: inv.invoiceNo || '',
        purchaseInvoiceId: pi._id,
        purchaseInvoiceNo: pi.purchaseInvoiceNo || '',
        supplierInvoiceNo: pi.vendorDocNo || inv.invoiceNo || '',
        returnDeliveryChallanId: primaryRdc._id,
        returnDeliveryChallanNo: groupRdcNos.join(', '),
        returnDeliveryChallanIds: groupRdcIds,
        returnDeliveryChallanNos: groupRdcNos,
        linkedSalesReturnId: srDoc._id,
        linkedSalesReturnNo: srDoc.returnNo,
        deliveryChallanIds: [...dcIds],
        deliveryChallanNos: [...dcNos],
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
        initiatedBy: [...new Set(groupRdcs.map((d) => d.createdBy).filter(Boolean))].join(', '),
      }], { session });
      prDoc = createdPr.toObject();
    }

    // Cross-link Sales Return <-> Purchase Return bidirectionally
    await StoreSalesReturn.updateOne(
      { _id: srDoc._id },
      { $set: { linkedPurchaseReturnId: prDoc._id, linkedPurchaseReturnNo: prDoc.returnNo } },
      { session }
    );

    if (createdNewSr) {
      for (const b of totals.items) {
        const elemFilter = b.lineId ? { 'elem.lineId': String(b.lineId) } : { 'elem.barcodeNo': b.barcodeNo };
        await PurchaseInvoice.updateOne(
          { _id: pi._id },
          { $inc: { 'items.$[elem].returnedQty': r2(b.qty) } },
          { arrayFilters: [elemFilter], session }
        );
        await StoreSalesInvoice.updateOne(
          { _id: inv._id },
          { $inc: { 'items.$[elem].returnedQty': r2(b.qty) } },
          { arrayFilters: [elemFilter], session }
        );
      }

      if (inv.profitSharingPercent != null) {
        const adjustedItems = [];
        const invItemsCopy = (inv.items || []).map((l) => ({ ...l }));
        for (const item of totals.items) {
          const orig = invItemsCopy.find((line) => (
            item.lineId ? String(line.lineId) === String(item.lineId) : String(line.barcodeNo) === String(item.barcodeNo)
          ));
          if (!orig) continue;
          const figures = storeShareAdjustment(orig, item.qty);
          adjustedItems.push({ ...item, ...figures });
          orig.sharedAmountsAdjusted = addStoreShareAdjustment(orig.sharedAmountsAdjusted, figures);
        }
        const shareTotals = storeShareAdjustmentTotals(adjustedItems);
        const journalId = await postStoreSharingJournal({
          invoice: inv,
          doc: {
            ...srDoc,
            taxableValue: totals.taxableValue,
            igstTotal: totals.igstTotal,
            cgstTotal: totals.cgstTotal,
            sgstTotal: totals.sgstTotal,
            roundOff: totals.roundOff,
            netValue: totals.netValue,
            profitShareAmount: shareTotals.profitShareAmount || 0,
            items: adjustedItems,
          },
          reference: srDoc.returnNo,
          date: parsedDate,
          user,
          session,
          adjustment: true,
        });
        if (journalId) {
          await StoreSalesReturn.updateOne(
            { _id: srDoc._id },
            { $set: { journalId, profitShareAmount: shareTotals.profitShareAmount || 0 } },
            { session }
          );
          await StoreSalesInvoice.updateOne(
            { _id: inv._id },
            {
              $set: {
                items: invItemsCopy,
                profitShareAdjustedAmount: r2((inv.profitShareAdjustedAmount || 0) + (shareTotals.profitShareAmount || 0)),
              },
            },
            { session }
          );
        }
      }
    }

    for (const rdc of groupRdcs) {
      const bucket = rdcUpdates.get(id(rdc._id));
      if (bucket && !bucket.srNos.includes(srDoc.returnNo)) {
        bucket.srIds.push(new Types.ObjectId(id(srDoc._id)));
        bucket.srNos.push(srDoc.returnNo);
      }
      if (bucket && !bucket.prNos.includes(prDoc.returnNo)) {
        bucket.prIds.push(new Types.ObjectId(id(prDoc._id)));
        bucket.prNos.push(prDoc.returnNo);
      }
    }

    createdSalesReturns.push({
      id: id(srDoc._id),
      returnNo: srDoc.returnNo,
      salesInvoiceNo: inv.invoiceNo || '',
      rdcNos: groupRdcNos,
      linkedPurchaseReturnId: id(prDoc._id),
      linkedPurchaseReturnNo: prDoc.returnNo,
      netValue: srDoc.netValue,
    });
    createdPurchaseReturns.push({
      id: id(prDoc._id),
      returnNo: prDoc.returnNo,
      purchaseInvoiceNo: pi.purchaseInvoiceNo || '',
      rdcNos: groupRdcNos,
      linkedSalesReturnId: id(srDoc._id),
      linkedSalesReturnNo: srDoc.returnNo,
      netValue: prDoc.netValue,
    });
  }

  for (const [rdcIdStr, bucket] of rdcUpdates.entries()) {
    if (!bucket.srIds.length) continue;
    await StoreDeliveryChallan.updateOne(
      { _id: new Types.ObjectId(rdcIdStr) },
      {
        $set: {
          salesReturnId: bucket.srIds[0],
          salesReturnNo: bucket.srNos.join(', '),
          salesReturnIds: bucket.srIds,
          salesReturnNos: bucket.srNos,
          purchaseReturnId: bucket.prIds[0],
          purchaseReturnNo: bucket.prNos.join(', '),
          purchaseReturnIds: bucket.prIds,
          purchaseReturnNos: bucket.prNos,
          financialStatus: 'completed',
        },
      },
      { session }
    );
  }

  return {
    ok: true,
    alreadyCreated: alreadyCreatedAll,
    rdcNo: dcs.map((d) => d.dcNo).join(', '),
    rdcNos: dcs.map((d) => d.dcNo),
    salesReturns: createdSalesReturns,
    purchaseReturns: createdPurchaseReturns,
  };
}

export async function createSalesReturnFromRdc(args) {
  return createSalesReturnsFromRdcs({ ...args, rdcIds: [args.rdcId] });
}

import { createHash } from 'node:crypto';
import { isValidObjectId, Types } from 'mongoose';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import StoreDeliveryChallan, { DC_STATUS, MODULE, RECEIVING_STATUS } from '@/models/StoreDeliveryChallan';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import { nextSeriesNumber } from '@/lib/docnumber';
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
 * Preview an accepted RDC grouped by original Sales Invoice / Purchase Invoice,
 * using the ORIGINAL Sales Invoice rates, discounts, HSN, GST%, and return reasons.
 */
export async function previewSalesReturnForRdc({ rdcId, businessId, locationId }) {
  if (!isValidObjectId(rdcId)) fail('Invalid RDC ID.', 404);
  const dc = await StoreDeliveryChallan.findOne({
    _id: rdcId,
    module: MODULE,
    dcType: 'return',
    returnDispatchMode: 'rdc',
  }).lean();
  if (!dc) fail('Return Delivery Challan not found.', 404);

  if (
    String(dc.toLocationId || '') !== String(locationId || '')
    || (businessId && dc.toBusinessId && String(dc.toBusinessId) !== String(businessId))
  ) {
    fail('Switch to the receiving Warehouse location to view this RDC.', 403, 'FORBIDDEN_LOCATION');
  }
  if (dc.receivingStatus !== RECEIVING_STATUS.ACCEPTED) {
    fail('Accept the Return Delivery Challan physically before generating a Sales Return.', 409);
  }

  const [retBiz, retLoc, whBiz, whLoc] = await Promise.all([
    Business.findById(dc.businessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
    CompanyLocation.findById(dc.locationId).select('name gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
    Business.findById(dc.toBusinessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
    CompanyLocation.findById(dc.toLocationId).select('name gstin addressLine1 addressLine2 city state zipCode mobile').lean(),
  ]);

  const invoiceIds = [...new Set((dc.items || []).map((l) => id(l.salesInvoiceId)).filter(isValidObjectId))];
  const piIds = [...new Set((dc.items || []).map((l) => id(l.purchaseInvoiceId)).filter(isValidObjectId))];
  const [invoices, purchases, existingReturns] = await Promise.all([
    StoreSalesInvoice.find({ _id: { $in: invoiceIds } }).lean(),
    PurchaseInvoice.find({ _id: { $in: piIds } }).lean(),
    StoreSalesReturn.find({ returnDeliveryChallanId: dc._id, status: { $ne: 'cancelled' } }).lean(),
  ]);
  const invMap = new Map(invoices.map((i) => [id(i._id), i]));
  const piMap = new Map(purchases.map((p) => [id(p._id), p]));

  const groupMap = new Map();
  for (const rdcLine of dc.items || []) {
    const invId = id(rdcLine.salesInvoiceId);
    const piId = id(rdcLine.purchaseInvoiceId);
    const inv = invMap.get(invId);
    const pi = piMap.get(piId);
    if (!inv || !pi) fail(`Original Sales/Purchase Invoice missing for barcode ${rdcLine.barcodeNo}.`, 422);

    const invLine = (inv.items || []).find((l) => (
      rdcLine.lineId ? id(l.lineId) === id(rdcLine.lineId) : l.barcodeNo === rdcLine.barcodeNo
    ));
    if (!invLine) fail(`Original Sales Invoice line not found for barcode ${rdcLine.barcodeNo}.`, 422);

    const key = JSON.stringify([invId, piId]);
    const existingSr = existingReturns.find((r) => (
      r.sourceType === 'warehouseSalesReturn' && id(r.salesInvoiceId) === invId
    ));
    const existingPr = existingReturns.find((r) => (
      r.sourceType === 'purchaseReturn' && id(r.salesInvoiceId) === invId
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
      lines: [],
    };
    const { stockMoves, profitSharing, lineProfitShare, sharedAmountsAdjusted, ...cleanInvLine } = invLine;
    entry.lines.push({
      ...cleanInvLine,
      qty: r2(rdcLine.qty),
      uom: rdcLine.uom || invLine.uom,
      uomType: rdcLine.uomType || invLine.uomType,
      image: rdcLine.image || invLine.image || '',
      printDescription: rdcLine.printDescription || invLine.printDescription || invLine.itemName,
      originalDcNo: rdcLine.originalDcNo || '',
      returnReason: rdcLine.returnReason || '',
      otherReturnReason: rdcLine.otherReturnReason || '',
      remarks: rdcLine.remarks || '',
    });
    groupMap.set(key, entry);
  }

  const groups = [...groupMap.values()].map((g) => {
    const totals = applyStoreTotals(g.lines, { mode: g.gstMode });
    return {
      ...g,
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

  return {
    rdc: {
      _id: id(dc._id),
      dcNo: dc.dcNo,
      dcDate: dc.dcDate,
      finYear: dc.finYear,
      receivingStatus: dc.receivingStatus,
      financialStatus: dc.financialStatus || 'sales_return_pending',
      returnReason: dc.returnReason || '',
      remarks: dc.remarks || '',
      originalDcNos: dc.originalDcNos || [],
      totalPcs: dc.totalPcs || 0,
      totalMtr: dc.totalMtr || 0,
      totalQty: dc.totalQty || 0,
      salesReturnNo: dc.salesReturnNo || '',
      purchaseReturnNo: dc.purchaseReturnNo || '',
    },
    parties: {
      returningBusiness: retBiz,
      returningLocation: retLoc,
      warehouseBusiness: whBiz,
      warehouseLocation: whLoc,
    },
    groups,
  };
}

/**
 * Create Warehouse Sales Return(s) against an accepted RDC AND automatically
 * generate the corresponding Branch Purchase Return(s) at the original
 * returning branch.
 *
 * CRITICAL: Does NOT post any physical stock movement — stock already moved
 * out at RDC dispatch and settled into Warehouse on RDC acceptance!
 */
export async function createSalesReturnFromRdc({
  rdcId,
  businessId,
  locationId,
  finYear,
  returnDate = new Date(),
  user,
  session,
}) {
  if (!session) fail('A database transaction is required to generate a Sales Return.', 503);
  if (!isValidObjectId(rdcId)) fail('Select a valid accepted Return Delivery Challan.');

  const dc = await StoreDeliveryChallan.findOne({
    _id: rdcId,
    module: MODULE,
    dcType: 'return',
    returnDispatchMode: 'rdc',
  }).session(session).lean();
  if (!dc) fail('Return Delivery Challan not found.', 404);
  if (
    String(dc.toLocationId || '') !== String(locationId || '')
    || (businessId && dc.toBusinessId && String(dc.toBusinessId) !== String(businessId))
  ) {
    fail('Switch to the receiving Warehouse location to generate the Sales Return.', 403, 'FORBIDDEN_LOCATION');
  }
  if (dc.receivingStatus !== RECEIVING_STATUS.ACCEPTED || !dc.returnStockMoved) {
    fail('Accept the physical Return Delivery Challan before generating a Sales Return.', 409);
  }

  const parsedDate = new Date(returnDate);
  if (Number.isNaN(parsedDate.getTime())) fail('Enter a valid Sales Return date.');

  const invoiceIds = [...new Set((dc.items || []).map((l) => id(l.salesInvoiceId)).filter(isValidObjectId))];
  const piIds = [...new Set((dc.items || []).map((l) => id(l.purchaseInvoiceId)).filter(isValidObjectId))];
  const [invoices, purchases] = await Promise.all([
    StoreSalesInvoice.find({ _id: { $in: invoiceIds } }).session(session).lean(),
    PurchaseInvoice.find({ _id: { $in: piIds } }).session(session).lean(),
  ]);
  const invMap = new Map(invoices.map((i) => [id(i._id), i]));
  const piMap = new Map(purchases.map((p) => [id(p._id), p]));

  const groups = new Map();
  for (const rdcLine of dc.items || []) {
    const invId = id(rdcLine.salesInvoiceId);
    const piId = id(rdcLine.purchaseInvoiceId);
    const inv = invMap.get(invId);
    const pi = piMap.get(piId);
    if (!inv || !pi) fail(`Original Sales/Purchase Invoice missing for barcode ${rdcLine.barcodeNo}.`, 422);
    const invLine = (inv.items || []).find((l) => (
      rdcLine.lineId ? id(l.lineId) === id(rdcLine.lineId) : l.barcodeNo === rdcLine.barcodeNo
    ));
    if (!invLine) fail(`Original Sales Invoice line missing for barcode ${rdcLine.barcodeNo}.`, 422);

    const key = JSON.stringify([invId, piId]);
    const g = groups.get(key) || { inv, pi, lines: [], dcNos: new Set(), dcIds: new Set() };
    const { stockMoves, profitSharing, lineProfitShare, sharedAmountsAdjusted, ...cleanInvLine } = invLine;
    g.lines.push({
      ...cleanInvLine,
      qty: r2(rdcLine.qty),
      uom: rdcLine.uom || invLine.uom,
      uomType: rdcLine.uomType || invLine.uomType,
      image: rdcLine.image || invLine.image || '',
      printDescription: rdcLine.printDescription || invLine.printDescription || invLine.itemName,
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
    groups.set(key, g);
  }

  const actor = String(user?.name || user?.email || '');
  const yy = finYearShortCode(finYear || dc.finYear || '', parsedDate);
  const createdSalesReturns = [];
  const createdPurchaseReturns = [];
  let alreadyCreatedAll = true;

  for (const { inv, pi, lines, dcNos, dcIds } of groups.values()) {
    const mode = inv.gstMode || GST_MODE.CGST_SGST;
    const totals = applyStoreTotals(lines, { mode });
    const reason = [...new Set(lines.map(returnReasonLabel).filter(Boolean))].join(', ') || dc.returnReason || '';

    // 1. Check / Create Warehouse Sales Return (idempotent)
    let srDoc = await StoreSalesReturn.findOne({
      returnDeliveryChallanId: dc._id,
      salesInvoiceId: inv._id,
      sourceType: 'warehouseSalesReturn',
      status: { $ne: 'cancelled' },
    }).session(session).lean();

    const createdNewSr = !srDoc;
    if (!srDoc) {
      alreadyCreatedAll = false;
      const srNo = await nextSeriesNumber(StoreSalesReturn, 'returnNo', `ISSR/${yy}/`, {
        scope: { businessId: dc.toBusinessId, locationId: dc.toLocationId, finYear: finYear || dc.finYear || '' },
        pad: 4,
      }, session);

      const [created] = await StoreSalesReturn.create([{
        module: MODULE,
        sourceType: 'warehouseSalesReturn',
        businessId: dc.toBusinessId,
        locationId: dc.toLocationId,
        fromLocationId: dc.locationId,
        returningBusinessId: dc.businessId,
        returningLocationId: dc.locationId,
        finYear: finYear || dc.finYear || '',
        returnNo: srNo,
        returnDate: parsedDate,
        salesInvoiceId: inv._id,
        salesInvoiceNo: inv.invoiceNo || '',
        purchaseInvoiceId: pi._id,
        purchaseInvoiceNo: pi.purchaseInvoiceNo || '',
        supplierInvoiceNo: pi.vendorDocNo || inv.invoiceNo || '',
        returnDeliveryChallanId: dc._id,
        returnDeliveryChallanNo: dc.dcNo,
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
        initiatedBy: dc.createdBy || '',
      }], { session });
      srDoc = created.toObject();
    }

    // 2. Check / Automatically Create Branch Purchase Return (idempotent)
    let prDoc = await StoreSalesReturn.findOne({
      returnDeliveryChallanId: dc._id,
      salesInvoiceId: inv._id,
      sourceType: 'purchaseReturn',
      status: { $ne: 'cancelled' },
    }).session(session).lean();

    const createdNewPr = !prDoc;
    if (!prDoc) {
      alreadyCreatedAll = false;
      const prNo = await nextSeriesNumber(StoreSalesReturn, 'returnNo', 'ISPR/', {
        scope: { businessId: dc.businessId, locationId: dc.locationId, finYear: dc.finYear || finYear || '' },
        pad: 4,
      }, session);

      const [createdPr] = await StoreSalesReturn.create([{
        module: MODULE,
        sourceType: 'purchaseReturn',
        autoGeneratedFromSalesReturn: true,
        businessId: dc.businessId,
        locationId: dc.locationId,
        fromLocationId: dc.toLocationId,
        finYear: dc.finYear || finYear || '',
        returnNo: prNo,
        returnDate: parsedDate,
        salesInvoiceId: inv._id,
        salesInvoiceNo: inv.invoiceNo || '',
        purchaseInvoiceId: pi._id,
        purchaseInvoiceNo: pi.purchaseInvoiceNo || '',
        supplierInvoiceNo: pi.vendorDocNo || inv.invoiceNo || '',
        returnDeliveryChallanId: dc._id,
        returnDeliveryChallanNo: dc.dcNo,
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
        initiatedBy: dc.createdBy || '',
      }], { session });
      prDoc = createdPr.toObject();
    }

    // Cross-link Sales Return <-> Purchase Return bidirectionally
    await StoreSalesReturn.updateOne(
      { _id: srDoc._id },
      { $set: { linkedPurchaseReturnId: prDoc._id, linkedPurchaseReturnNo: prDoc.returnNo } },
      { session }
    );

    // Increment returnedQty on PurchaseInvoice and StoreSalesInvoice ONCE (only when newly created)
    if (createdNewSr || createdNewPr) {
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

        // Handle profit-sharing reversal journal if original invoice used profit sharing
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
    }

    createdSalesReturns.push({
      id: id(srDoc._id),
      returnNo: srDoc.returnNo,
      salesInvoiceNo: inv.invoiceNo || '',
      linkedPurchaseReturnId: id(prDoc._id),
      linkedPurchaseReturnNo: prDoc.returnNo,
      netValue: srDoc.netValue,
    });
    createdPurchaseReturns.push({
      id: id(prDoc._id),
      returnNo: prDoc.returnNo,
      purchaseInvoiceNo: pi.purchaseInvoiceNo || '',
      linkedSalesReturnId: id(srDoc._id),
      linkedSalesReturnNo: srDoc.returnNo,
      netValue: prDoc.netValue,
    });
  }

  // Update RDC bidirectional links and mark financialStatus = completed
  await StoreDeliveryChallan.updateOne(
    { _id: dc._id },
    {
      $set: {
        salesReturnId: new Types.ObjectId(createdSalesReturns[0].id),
        salesReturnNo: createdSalesReturns.map((s) => s.returnNo).join(', '),
        salesReturnIds: createdSalesReturns.map((s) => new Types.ObjectId(s.id)),
        salesReturnNos: createdSalesReturns.map((s) => s.returnNo),
        purchaseReturnId: new Types.ObjectId(createdPurchaseReturns[0].id),
        purchaseReturnNo: createdPurchaseReturns.map((p) => p.returnNo).join(', '),
        purchaseReturnIds: createdPurchaseReturns.map((p) => new Types.ObjectId(p.id)),
        purchaseReturnNos: createdPurchaseReturns.map((p) => p.returnNo),
        financialStatus: 'completed',
      },
    },
    { session }
  );

  return {
    ok: true,
    alreadyCreated: alreadyCreatedAll,
    rdcNo: dc.dcNo,
    salesReturns: createdSalesReturns,
    purchaseReturns: createdPurchaseReturns,
  };
}

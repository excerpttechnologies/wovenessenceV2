import { createHash } from 'node:crypto';
import { isValidObjectId, Types } from 'mongoose';
import { nextSeriesNumber } from '@/lib/docnumber';
import { loadReturnAllocations } from '@/lib/interStoreReturnAllocations';
import { purchaseReturnGroupKey, returnQuantityError } from '@/lib/purchaseReturnItems';
import { InterStoreWorkflowError } from '@/lib/interStoreWorkflow';
import { returnReasonError, returnReasonFields, returnReasonLabel, returnText } from '@/lib/purchaseReturnReasons';
import { applyStoreTotals, GST_MODE, r2 } from '@/lib/storeSell';
import { dispatchBarcodePurchaseReturn } from '@/lib/storeStock';
import CompanyLocation from '@/models/CompanyLocation';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import StoreDeliveryChallan, { DC_STATUS, MODULE, RECEIVING_STATUS } from '@/models/StoreDeliveryChallan';
import StoreSalesReturn from '@/models/StoreSalesReturn';

const id = (value) => String(value || '');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const fail = (message, status = 422) => { throw new InterStoreWorkflowError(message, status); };

export function planPurchaseReturn(choices, rows) {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const seen = new Set();
  const usedStock = new Map();
  const groups = new Map();
  for (const choice of choices) {
    const row = byKey.get(choice.key);
    if (!row || row.barcodeNo !== choice.barcodeNo) fail('A selected barcode or purchase allocation is no longer returnable.');
    if (seen.has(row.key)) fail('Select each barcode allocation once.');
    seen.add(row.key);
    const reasonError = returnReasonError(choice);
    const qtyError = returnQuantityError(row, choice.qty);
    if (reasonError || qtyError) fail(row.barcodeNo + ': ' + (reasonError || qtyError));
    if (!row.toStockPoints.some((point) => point.id === choice.toStockPointId)) {
      fail('Select a valid destination stock point for ' + row.barcodeNo + '.');
    }
    const key = purchaseReturnGroupKey(row);
    const group = groups.get(key) || { row, toStockPointId: choice.toStockPointId, lines: [] };
    if (group.toStockPointId !== choice.toStockPointId) fail('Use one destination stock point per Purchase Invoice and original DC.');
    let remaining = r2(choice.qty);
    const moves = [];
    for (const allocation of row.allocations) {
      const available = r2(allocation.maxQty - (usedStock.get(allocation.stockId) || 0));
      const qty = r2(Math.min(remaining, available));
      if (qty <= 0) continue;
      usedStock.set(allocation.stockId, r2((usedStock.get(allocation.stockId) || 0) + qty));
      moves.push({ stockId: allocation.stockId, originStockId: allocation.originStockId, qty });
      remaining = r2(remaining - qty);
      if (!remaining) break;
    }
    if (remaining) fail('The selected allocations share stock. Reduce the return quantity for ' + row.barcodeNo + '.');
    const { stockMoves, profitSharing, lineProfitShare, sharedAmountsAdjusted, ...line } = row.salesLine;
    group.lines.push({
      ...line,
      qty: r2(choice.qty),
      unitRate: row.unitRate ?? line.unitRate,
      gstPct: row.gstPct ?? line.gstPct,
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
      toStockPointId: choice.toStockPointId,
      purchasedQty: row.purchasedQty,
      alreadyReturnedQty: row.alreadyReturnedQty,
      availableStockQty: row.availableStockQty,
      returnableQty: row.returnableQty,
      printDescription: row.description,
      ...returnReasonFields(choice),
      remarks: returnText(choice.remarks),
      returnStockMoves: moves,
    });
    groups.set(key, group);
  }
  return [...groups.values()];
}

const summaries = (rows) => rows.map((row) => ({
  id: id(row._id), returnNo: row.returnNo, dcId: id(row.returnDeliveryChallanId), dcNo: row.returnDeliveryChallanNo,
}));

export async function dispatchInterStoreBarcodeReturns({ businessId, locationId, finYear, data, user, session }) {
  if (!session) fail('A database transaction is required to dispatch a Purchase Return.', 503);
  const { requestId, stockPointId, returnDeliveryChallanId, items } = data;
  if (typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestId)
    || !isValidObjectId(stockPointId) || !Array.isArray(items) || items.length === 0 || items.length > 200
    || items.some((item) => typeof item?.key !== 'string' || typeof item.barcodeNo !== 'string' || item.barcodeNo.length > 150)) {
    fail('Select a stock point and one or more valid barcode items.');
  }
  const returnDate = new Date(data.returnDate);
  if (!data.returnDate || Number.isNaN(+returnDate)) fail('Select a valid return date.');
  if (returnDeliveryChallanId && !isValidObjectId(returnDeliveryChallanId)) fail('Select a valid Return Delivery Challan.');
  const scope = { businessId, locationId };
  const requestHash = hash(JSON.stringify({ finYear, stockPointId, returnDeliveryChallanId, returnDate, items }));
  const existing = await StoreSalesReturn.find({ ...scope, dispatchRequestId: requestId }).sort({ returnNo: 1 }).session(session).lean();
  if (existing.length) {
    if (existing.some((row) => row.dispatchRequestHash !== requestHash)) fail('This return submission has already been used.', 409);
    return summaries(existing);
  }
  const dataStock = await loadReturnAllocations({
    ...scope, stockPointId, codes: [...new Set(items.map((item) => item.barcodeNo))],
    returnDcId: returnDeliveryChallanId, session,
  });
  const groups = planPurchaseReturn(items, dataStock.rows);
  if (returnDeliveryChallanId && groups.length !== 1) fail('An existing Return DC can be linked to one matching invoice and original DC.');
  const documents = [];
  for (const [index, group] of groups.entries()) {
    const { row, lines, toStockPointId } = group;
    const groupScope = { ...scope, finYear: finYear || row.pi.finYear || '' };
    const target = await CompanyLocation.findOne({ _id: row.toLocationId, businessId: row.toBusinessId }).session(session).lean();
    if (!target) fail('The original supplying location is unavailable.');
    // Serialize reservations sharing an invoice, including allocations on different stock rows.
    await PurchaseInvoice.updateOne({ _id: row.pi._id }, { $inc: { returnReservationVersion: 1 } }, { session });
    const totals = applyStoreTotals(lines, { mode: row.invoice.gstMode || GST_MODE.CGST_SGST });
    const reason = [...new Set(lines.map(returnReasonLabel))].join(', ');
    const [returnNo, dcId] = [
      await nextSeriesNumber(StoreSalesReturn, 'returnNo', 'ISPR/', { scope: groupScope, pad: 4 }, session),
      returnDeliveryChallanId ? new Types.ObjectId(returnDeliveryChallanId) : new Types.ObjectId(),
    ];
    const dcNo = returnDeliveryChallanId ? '' : await nextSeriesNumber(StoreDeliveryChallan, 'dcNo', 'ISDC/', { scope: groupScope, pad: 4 }, session);
    const returnId = new Types.ObjectId(hash(JSON.stringify([id(businessId), id(locationId), requestId, index])).slice(0, 24));
    const actor = user?.name || user?.email || '';
    const dc = {
      ...groupScope, _id: dcId, module: MODULE, dcNo, dcDate: returnDate, dispatchedAt: new Date(),
      dcType: 'return', postingStage: 'invoice', returnDispatchMode: 'purchaseReturn',
      fromBusinessId: businessId, toBusinessId: row.toBusinessId, toLocationId: row.toLocationId,
      toStockPointId, toLocationName: target.name, customerGstn: target.gstin || '',
      stockPointId, sourcePurchaseInvoiceId: row.purchaseInvoiceId, sourceSalesInvoiceId: row.salesInvoiceId,
      sourceDeliveryChallanId: row.originalDcId, purchaseReturnId: returnId, returnReason: reason,
      status: DC_STATUS.DISPATCHED, receivingStatus: RECEIVING_STATUS.PENDING, createdBy: actor,
      items: totals.items, totalQty: totals.totalQty, gstMode: row.invoice.gstMode || GST_MODE.CGST_SGST,
    };
    if (returnDeliveryChallanId) {
      const linked = await StoreDeliveryChallan.findOne({
        ...scope, _id: dcId, dcType: 'return', status: DC_STATUS.DISPATCHED, receivingStatus: RECEIVING_STATUS.PENDING,
        purchaseReturnId: null, returnStockMoved: { $ne: true }, returnDispatchMode: { $exists: false },
        stockPointId, toLocationId: row.toLocationId, toBusinessId: row.toBusinessId, toStockPointId,
        sourcePurchaseInvoiceId: row.purchaseInvoiceId, sourceSalesInvoiceId: row.salesInvoiceId,
      }).session(session).lean();
      const contents = (values) => (values || []).map((line) => JSON.stringify([line.barcodeNo, r2(line.qty)])).sort().join('|');
      if (!linked || contents(linked.items) !== contents(lines)
        || (linked.sourceDeliveryChallanId && id(linked.sourceDeliveryChallanId) !== row.originalDcId)) {
        fail('The existing Return DC must match the selected barcodes, quantities and stock points.');
      }
      const { _id, dcNo: unused, dcDate, createdBy, ...patch } = dc;
      await StoreDeliveryChallan.updateOne({ _id }, { $set: { ...patch, updatedBy: actor } }, { session });
      dc.dcNo = linked.dcNo;
    } else {
      await StoreDeliveryChallan.create([dc], { session });
    }
    await dispatchBarcodePurchaseReturn({ ...dc, toLocationId: target._id, toStockPointId: new Types.ObjectId(toStockPointId) }, session, user);
    const [created] = await StoreSalesReturn.create([{
      ...groupScope, _id: returnId, module: MODULE, sourceType: 'purchaseReturn', status: 'pending_receipt', stockMoved: false,
      fromLocationId: row.toLocationId, returnNo, returnDate, reason, dispatchRequestId: requestId, dispatchRequestHash: requestHash,
      salesInvoiceId: row.salesInvoiceId, salesInvoiceNo: row.salesInvoiceNo,
      purchaseInvoiceId: row.purchaseInvoiceId, purchaseInvoiceNo: row.purchaseInvoiceNo,
      deliveryChallanIds: [row.originalDcId], returnDeliveryChallanId: dcId, returnDeliveryChallanNo: dc.dcNo,
      gstMode: dc.gstMode, createdBy: actor,
      ...totals,
    }], { session });
    documents.push(created);
  }
  return summaries(documents);
}

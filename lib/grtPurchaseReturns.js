import { isValidObjectId } from 'mongoose';
import Grt from '@/models/Grt';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import StoreDeliveryChallan from '@/models/StoreDeliveryChallan';
import { barcodeKey } from '@/lib/barcodeValue';
import { returnText, savedReturnReason } from '@/lib/purchaseReturnReasons';
import { round2 } from '@/lib/barcodePricing';

const idOf = (value) => String(value ?? '');
const same = (a, b) => Boolean(a && b && idOf(a) === idOf(b));
const lineKey = (line) => idOf(line?.lineId) || barcodeKey(line?.barcodeNo);
export const grtLinkKey = (id, lineId) => JSON.stringify([idOf(id), idOf(lineId)]);
export const warehouseGrtLinkKey = (id, lineId, barcodeId) => JSON.stringify([idOf(id), idOf(lineId), idOf(barcodeId)]);

export async function loadGrtPurchaseReturns({ businessId, locationId, supplierId, excludeGrtId }) {
  if (![businessId, locationId, supplierId].every((id) => isValidObjectId(idOf(id)))) return new Map();
  const byBarcode = await loadWarehouseGrtReturns({ businessId, locationId, supplierId, excludeGrtId });

  const returns = await StoreSalesReturn.find({ businessId, locationId, sourceType: 'purchaseReturn',
    status: 'confirmed', stockMoved: true, purchaseInvoiceId: { $ne: null },
  }).select('returnNo purchaseInvoiceId salesInvoiceId reason items').lean();
  if (!returns.length) return byBarcode;
  const invoices = await PurchaseInvoice.find({ businessId, locationId, supplierId,
    _id: { $in: returns.map((doc) => doc.purchaseInvoiceId) },
    status: { $nin: ['pending', 'rejected', 'cancelled'] },
  }).select('vendorDocNo purchaseInvoiceNo grcNumber salesInvoiceId items').lean();
  if (!invoices.length) return byBarcode;
  const invoiceById = new Map(invoices.map((invoice) => [idOf(invoice._id), invoice]));

  const allowedReturns = returns.filter((doc) => invoiceById.has(idOf(doc.purchaseInvoiceId)));
  const notes = await Grt.find({ businessId, locationId, supplierId,
    ...(isValidObjectId(idOf(excludeGrtId)) ? { _id: { $ne: excludeGrtId } } : {}),
    'items.purchaseReturnId': { $in: allowedReturns.map((doc) => idOf(doc._id)) },
  }).select('items').lean();
  const used = new Map();
  for (const note of notes) {
    for (const item of note.items || []) {
      if (!item.purchaseReturnId || !item.purchaseReturnLineId) continue;
      const key = grtLinkKey(item.purchaseReturnId, item.purchaseReturnLineId);
      used.set(key, (used.get(key) || 0) + (Number(item.qty) || 0));
    }
  }

  for (const doc of allowedReturns) {
    const invoice = invoiceById.get(idOf(doc.purchaseInvoiceId));
    if (!invoice || (invoice.salesInvoiceId && !same(invoice.salesInvoiceId, doc.salesInvoiceId))) continue;
    for (const line of doc.items || []) {
      const barcode = barcodeKey(line.barcodeNo);
      if (!barcode) continue;
      const matches = (invoice.items || []).filter((item) => barcodeKey(item.barcodeNo) === barcode
        && lineKey(item) === lineKey(line));
      if (matches.length !== 1) continue;
      const invoiceLine = matches[0];
      if (line.barcodeId && invoiceLine.barcodeId && !same(line.barcodeId, invoiceLine.barcodeId)) continue;
      const lineId = lineKey(invoiceLine);
      const remaining = Number((Number(line.qty) - (used.get(grtLinkKey(doc._id, lineId)) || 0)).toFixed(6));
      if (!Number.isFinite(remaining) || remaining <= 0) continue;
      const supplierInvoiceNo = returnText(invoice.vendorDocNo);
      const purchaseRate = invoiceLine.unitRate == null || invoiceLine.unitRate === '' ? NaN : Number(invoiceLine.unitRate);
      const purchasedQty = Number(invoiceLine.qty);
      const netLine = invoiceLine.beforeTax == null || invoiceLine.beforeTax === '' ? NaN : Number(invoiceLine.beforeTax);
      const netRate = purchasedQty > 0 && Number.isFinite(netLine) ? round2(netLine / purchasedQty) : null;
      const entry = {
        id: idOf(doc._id), lineId, returnNo: doc.returnNo, barcodeNo: line.barcodeNo, remaining,
        ...savedReturnReason(line, doc.reason), remarks: returnText(line.remarks),
        sourceBarcodeId: idOf(invoiceLine.barcodeId || line.barcodeId),
        salesInvoiceId: idOf(invoice.salesInvoiceId),
        challanId: idOf(invoiceLine.challanId),
        metadata: {
          purchaseInvoiceId: idOf(invoice._id),
          supplierInvoiceNo: [invoice.purchaseInvoiceNo, invoice.grcNumber].includes(supplierInvoiceNo) ? '' : supplierInvoiceNo,
          supplierInvoiceLineNo: String(invoiceLine.billSlNo ?? ''),
          supplierDescription: returnText(invoiceLine.supplierDescription),
          originalPurchaseRate: Number.isFinite(purchaseRate) ? purchaseRate : null,
          originalPurchaseDiscount: Number.isFinite(purchaseRate) && netRate !== null
            ? round2(Math.max(0, purchaseRate - netRate)) : null,
          originalNetRate: netRate,
        },
      };
      byBarcode.set(barcode, [...(byBarcode.get(barcode) || []), entry]);
    }
  }
  return byBarcode;
}

async function loadWarehouseGrtReturns({ businessId, locationId, supplierId, excludeGrtId }) {
  const byBarcode = new Map();
  const challans = await StoreDeliveryChallan.find({
    toBusinessId: businessId, toLocationId: locationId, dcType: 'return',
    returnDispatchMode: { $in: ['purchaseReturn', 'rdc'] }, receivingStatus: 'accepted', status: 'received', returnStockMoved: true,
    purchaseReturnId: { $ne: null },
  }).select('purchaseReturnId dcNo items').lean();
  if (!challans.length) return byBarcode;
  const returns = await StoreSalesReturn.find({
    _id: { $in: challans.map((dc) => dc.purchaseReturnId) }, sourceType: 'purchaseReturn',
    status: 'confirmed', stockMoved: true,
  }).select('returnNo returnDeliveryChallanId reason').lean();
  const byId = new Map(returns.map((doc) => [idOf(doc._id), doc]));
  const notes = await Grt.find({
    businessId, locationId, supplierId, 'items.purchaseReturnId': { $in: returns.map((doc) => idOf(doc._id)) },
    ...(isValidObjectId(idOf(excludeGrtId)) ? { _id: { $ne: excludeGrtId } } : {}),
  }).select('items').lean();
  const used = new Map();
  for (const note of notes) {
    for (const item of note.items || []) {
      if (!item.warehouseReturnReceipt) continue;
      const key = warehouseGrtLinkKey(item.purchaseReturnId, item.purchaseReturnLineId, item._id);
      used.set(key, (used.get(key) || 0) + (Number(item.qty) || 0));
    }
  }
  for (const dc of challans) {
    const doc = byId.get(idOf(dc.purchaseReturnId));
    if (!doc || !same(doc.returnDeliveryChallanId, dc._id)) continue;
    for (const line of dc.items || []) {
      const barcode = barcodeKey(line.barcodeNo);
      const lineId = idOf(line.purchaseInvoiceLineId || lineKey(line));
      if (!barcode || !lineId) continue;
      const quantities = new Map();
      for (const move of line.returnStockMoves || []) {
        if (!isValidObjectId(move.receivedBarcodeId)) continue;
        quantities.set(move.receivedBarcodeId, (quantities.get(move.receivedBarcodeId) || 0) + Number(move.qty || 0));
      }
      for (const [barcodeId, qty] of quantities) {
        const key = warehouseGrtLinkKey(doc._id, lineId, barcodeId);
        const remaining = Number((qty - (used.get(key) || 0)).toFixed(6));
        if (remaining <= 0) continue;
        const entry = {
          id: idOf(doc._id), lineId, returnNo: doc.returnNo, barcodeNo: line.barcodeNo, remaining,
          warehouseReturnReceipt: true, receivedBarcodeId: barcodeId,
          ...savedReturnReason(line, doc.reason), remarks: returnText(line.remarks),
        };
        byBarcode.set(barcode, [...(byBarcode.get(barcode) || []), entry]);
      }
    }
  }
  return byBarcode;
}

export function grtPurchaseReturnCandidates(label, metadata, returns) {
  const entries = returns.get(barcodeKey(label.barcodeNo)) || [];
  return entries.filter((entry) => entry.warehouseReturnReceipt ? same(entry.receivedBarcodeId, label._id) : (
    same(entry.sourceBarcodeId, label._id)
    || (same(entry.sourceBarcodeId, label.sourceBarcodeId)
      && (same(entry.salesInvoiceId, label.storeInvoiceId) || same(entry.challanId, label.storeChallanId)))
    || same(entry.metadata.purchaseInvoiceId, metadata?.purchaseInvoiceId)
  ));
}

export function grtSourceMetadata(metadata, source) {
  if (!source || source.warehouseReturnReceipt || same(source.metadata.purchaseInvoiceId, metadata?.purchaseInvoiceId)) return metadata;
  return { ...source.metadata, supplierDescription: source.metadata.supplierDescription || metadata?.supplierDescription || '' };
}

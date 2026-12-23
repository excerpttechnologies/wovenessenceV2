import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchReturnStock } from '../lib/interStoreReturnAllocations.js';
import { planPurchaseReturn } from '../lib/interStoreBarcodeReturns.js';
import { returnQuantityError } from '../lib/purchaseReturnItems.js';

const id = (value) => value.toString(16).padStart(24, '0');
const invoice = { _id: id(1), stockReceiptDeferred: true };
const dc = { _id: id(2), toStockPointId: id(3) };
const stock = {
  _id: id(4), storeInvoiceId: invoice._id, storeChallanId: dc._id, sourceBarcodeId: id(5),
  currentStockPointId: dc.toStockPointId, barcodeNo: '12A2258', qtyNum: 7,
};
const salesLine = {
  barcodeNo: stock.barcodeNo, lineId: 'line-1', unitRate: 1250, gstPct: 5,
  stockMoves: [{ destinationId: stock._id, barcodeId: stock.sourceBarcodeId, qty: 11.15 }],
};
const receipt = {
  key: 'receipt-1', barcodeNo: stock.barcodeNo, purchasedQty: 11.15, alreadyReturnedQty: 2, availableStockQty: 7,
  returnableQty: 7, uomType: 'MTR', uniquePc: false, purchaseInvoiceId: id(6), purchaseInvoiceNo: 'PI/1',
  salesInvoiceId: invoice._id, originalDcId: dc._id, purchaseInvoiceLineId: 'line-1', toStockPoints: [{ id: id(7) }],
  pi: { businessId: id(8), locationId: id(9) }, salesLine,
  allocations: [{ stockId: stock._id, originStockId: stock.sourceBarcodeId, maxQty: 7 }],
};
const choice = { key: receipt.key, barcodeNo: stock.barcodeNo, qty: 2.35, toStockPointId: id(7),
  returnReason: 'Weaving defect', remarks: 'Loose weave near the border' };

test('a receipt must match the invoice allocation and original DC, even if barcodes are identical', () => {
  assert.equal(matchReturnStock(stock, invoice, salesLine, dc, dc.toStockPointId)?.maxQty, 7);
  assert.equal(matchReturnStock({ ...stock, _id: id(10) }, invoice, salesLine, dc, dc.toStockPointId), null);
  assert.equal(matchReturnStock({ ...stock, _id: id(10), storeReturnRestoredFromId: stock._id },
    invoice, salesLine, dc, dc.toStockPointId)?.maxQty, 7);
  assert.equal(matchReturnStock({ ...stock, storeInvoiceId: id(10) }, invoice, salesLine, dc, dc.toStockPointId), null);
  assert.equal(matchReturnStock({ ...stock, currentStockPointId: id(10) }, invoice, salesLine, dc, dc.toStockPointId), null);
});

test('supports legacy received stock by original DC allocation and source barcode ID', () => {
  const legacy = { ...stock, storeInvoiceId: '' };
  const original = { ...dc, items: [{ lineId: salesLine.lineId, stockMoves: [{ barcodeId: stock.sourceBarcodeId, qty: 6 }] }] };
  const olderInvoice = { ...invoice, stockReceiptDeferred: false };
  assert.equal(matchReturnStock(legacy, olderInvoice, { ...salesLine, stockMoves: [] }, original, dc.toStockPointId)?.maxQty, 6);
  assert.equal(matchReturnStock({ ...legacy, sourceBarcodeId: id(13) }, olderInvoice, { ...salesLine, stockMoves: [] },
    original, dc.toStockPointId), null);
});

test('validates unique pieces, batch piece quantities, and partial metres', () => {
  assert.equal(returnQuantityError(receipt, 5.25), '');
  assert.match(returnQuantityError(receipt, 7.01), /exceeds/);
  assert.match(returnQuantityError(receipt, 1.234), /two decimal places/);
  assert.match(returnQuantityError({ ...receipt, uomType: 'PCS', uniquePc: true }, 2), /quantity 1/);
  assert.match(returnQuantityError({ ...receipt, uomType: 'PCS' }, 1.5), /whole number/);
});

test('groups separate purchase invoices with prices, reasons, remarks and fulfilled stock allocations', () => {
  const another = { ...receipt, key: 'receipt-2', purchaseInvoiceId: id(10),
    allocations: [{ ...receipt.allocations[0], stockId: id(11) }] };
  const groups = planPurchaseReturn([choice, { ...choice, key: another.key, qty: 3 }], [receipt, another]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].lines[0].returnStockMoves, [{ stockId: stock._id, originStockId: stock.sourceBarcodeId, qty: 2.35 }]);
  assert.equal(groups[0].lines[0].unitRate, 1250);
  assert.equal(groups[0].lines[0].gstPct, 5);
  assert.equal(groups[0].lines[0].remarks, choice.remarks);
});

test('rejects forged destination points, duplicate allocations, missing Other explanations and shared over-allocation', () => {
  assert.throws(() => planPurchaseReturn([{ ...choice, toStockPointId: id(11) }], [receipt]), /valid destination/);
  assert.throws(() => planPurchaseReturn([choice, choice], [receipt]), /once/);
  assert.throws(() => planPurchaseReturn([{ ...choice, returnReason: 'Other' }], [receipt]), /reason for Other/);
  const another = { ...receipt, key: 'receipt-2', purchaseInvoiceId: id(10) };
  assert.throws(() => planPurchaseReturn([choice, { ...choice, key: another.key, qty: 5 }], [receipt, another]), /share stock/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import Grc from '../models/Grc.js';
import Grt from '../models/Grt.js';
import PurchaseInvoice from '../models/PurchaseInvoice.js';
import StoreSalesReturn from '../models/StoreSalesReturn.js';
import StoreDeliveryChallan from '../models/StoreDeliveryChallan.js';
import { BarcodeLabel } from '../lib/barcodeLabel.js';
import { validateGrtReturnItems } from '../lib/grtReturnable.js';

const id = (n) => n.toString(16).padStart(24, '0');
const scope = { businessId: id(1), locationId: id(2), supplierId: id(3) };
const unit = {
  _id: id(4), ...scope, currentBusinessId: scope.businessId, currentLocationId: scope.locationId,
  grcId: id(5), barcodeNo: '11A2993', barcodeGenerated: 'G153 * 05150 * 6 * 1',
  status: 'IN_STOCK', qtyNum: 2, purRate: '1275', finalNet: '1211.25', supplierDescription: 'Assam Silk',
};
const invoice = {
  _id: id(6), ...scope, vendorDocNo: 'SC/000687/26-27', purchaseInvoiceNo: 'PI/12',
  items: [{ lineId: 'sale-line-1', barcodeNo: unit.barcodeNo, barcodeId: unit._id, billSlNo: '6',
    qty: 2, unitRate: 1275, beforeTax: 2422.5 }],
};
const receipt = { _id: unit.grcId, ...scope, grcNumber: 'GRC 05150', purchaseInvoiceId: invoice._id };
const picked = { _id: unit._id, barcodeNo: unit.barcodeNo, qty: 1, finalNet: '1211.25' };
const source = (n, lineFields = {}) => ({
  _id: id(n), purchaseInvoiceId: invoice._id, returnNo: `ISPR/${n}`,
  items: [{ ...invoice.items[0], qty: 1, returnReason: 'Weaving defect', remarks: 'Loose at the border', ...lineFields }],
});

const query = (rows) => ({ select() { return this; }, lean: async () => rows });

function mockPurchaseData(t, { labels = [unit], returns = [], notes = [] } = {}) {
  t.mock.method(StoreDeliveryChallan, 'find', () => query([]));
  t.mock.method(BarcodeLabel, 'find', () => query(labels));
  t.mock.method(Grc, 'find', () => query([receipt]));
  t.mock.method(PurchaseInvoice, 'find', (filter) => {
    assert.equal(filter.supplierId, scope.supplierId);
    return query([invoice]);
  });
  t.mock.method(StoreSalesReturn, 'find', (filter) => {
    assert.equal(filter.businessId, scope.businessId);
    assert.equal(filter.locationId, scope.locationId);
    assert.equal(filter.stockMoved, true);
    return query(returns);
  });
  t.mock.method(Grt, 'find', () => query(notes));
}

test('a direct GRT validates its barcode, current location, quantity and item reason', async (t) => {
  mockPurchaseData(t);
  const validate = (item) => validateGrtReturnItems({ ...scope, items: [item] });
  assert.match((await validate(picked)).error, /Select a return reason/);
  assert.match((await validate({ ...picked, returnReason: 'Other' })).error, /reason for Other/);
  assert.match((await validate({ ...picked, qty: 3, returnReason: 'Damaged item' })).error, /available quantity \(2\)/);
  assert.match((await validate({ ...picked, barcodeNo: 'forged' })).error, /could not be verified/);
  const result = await validate({ ...picked, returnReason: 'Other', otherReturnReason: 'Wrong weave count',
    supplierInvoiceNo: 'FAKE', originalPurchaseRate: 1, remarks: '  Check weave count  ' });
  assert.ok(result.ok);
  const [line] = result.items;
  assert.equal(line.supplierInvoiceNo, invoice.vendorDocNo);
  assert.equal(line.supplierInvoiceLineNo, '6');
  assert.equal(line.supplierDescription, unit.supplierDescription);
  assert.equal(line.originalPurchaseRate, 1275);
  assert.equal(line.originalPurchaseDiscount, 63.75);
  assert.equal(line.originalNetRate, 1211.25);
  assert.equal(line.otherReturnReason, 'Wrong weave count');
  assert.equal(line.remarks, 'Check weave count');
  assert.equal(line.finalNet, picked.finalNet);
  assert.equal(line.barcodeGenerated, unit.barcodeGenerated);
});

test('a return at the original location does not authorize direct GRT stock at an old location', async (t) => {
  mockPurchaseData(t, { labels: [{ ...unit, currentLocationId: id(20) }], returns: [source(7, { barcodeId: id(21) })] });
  const result = await validateGrtReturnItems({ ...scope, items: [{ ...picked, returnReason: 'Damaged item' }] });
  assert.match(result.error, /supplier and stock location/);
});

test('a verified Purchase Return supplies its reason and remarks after stock has moved', async (t) => {
  mockPurchaseData(t, { labels: [{ ...unit, qtyNum: 0, currentLocationId: id(20) }], returns: [source(7)] });
  const result = await validateGrtReturnItems({ ...scope, items: [picked] });
  assert.equal(result.ok, true);
  assert.equal(result.items[0].purchaseReturnId, id(7));
  assert.equal(result.items[0].purchaseReturnLineId, 'sale-line-1');
  assert.equal(result.items[0].returnReason, 'Weaving defect');
  assert.equal(result.items[0].remarks, 'Loose at the border');
});

test('multiple matching returns need a specific source and preserve its independent remarks', async (t) => {
  mockPurchaseData(t, { returns: [source(7), source(8, { returnReason: 'Wrong colour', remarks: 'Invoice says blue' })] });
  const validate = (item) => validateGrtReturnItems({ ...scope, items: [item] });
  assert.match((await validate(picked)).error, /Select the original Purchase Return/);
  assert.match((await validate({ ...picked, purchaseReturnId: id(8), purchaseReturnLineId: 'wrong-line' })).error, /no longer available/);
  const result = await validate({ ...picked, purchaseReturnId: id(8), purchaseReturnLineId: 'sale-line-1', returnReason: 'Wrong design' });
  assert.equal(result.items[0].returnReason, 'Wrong design');
  assert.equal(result.items[0].remarks, 'Invoice says blue');
});

test('historical note edits can keep a blank reason and may not erase existing remarks', async (t) => {
  mockPurchaseData(t);
  const result = await validateGrtReturnItems({ ...scope, items: [{ ...picked, remarks: '' }],
    existingItems: [{ ...picked, remarks: 'Already recorded' }], excludeGrtId: id(9) });
  assert.equal(result.items[0].returnReason, '');
  assert.equal(result.items[0].remarks, 'Already recorded');
});

test('linked quantity excludes the portion already documented by another GRT', async (t) => {
  const sourceFields = { purchaseReturnId: id(7), purchaseReturnLineId: 'sale-line-1' };
  mockPurchaseData(t, { returns: [source(7)], notes: [{ items: [{ ...picked, ...sourceFields, qty: 0.995 }] }] });
  const result = await validateGrtReturnItems({ ...scope, items: [{ ...picked, ...sourceFields, qty: 0.01 }] });
  assert.match(result.error, /available quantity \(0.005\)/);
});

test('warehouse GRT keeps the external supplier invoice and inherits the accepted reverse DC reason by stock ID', async (t) => {
  mockPurchaseData(t);
  const returnId = id(7);
  const dcId = id(8);
  StoreDeliveryChallan.find.mock.mockImplementation((filter) => {
    assert.equal(filter.toLocationId, scope.locationId);
    assert.equal(filter.receivingStatus, 'accepted');
    return query([{ _id: dcId, purchaseReturnId: returnId, items: [{
      barcodeNo: unit.barcodeNo, purchaseInvoiceLineId: 'interstore-line', returnReason: 'Weaving defect',
      remarks: 'Loose weave at the border', returnStockMoves: [{ receivedBarcodeId: unit._id, qty: 1 }],
    }] }]);
  });
  StoreSalesReturn.find.mock.mockImplementation((filter) => query(filter._id
    ? [{ _id: returnId, returnDeliveryChallanId: dcId, returnNo: 'ISPR/41' }]
    : []));
  const result = await validateGrtReturnItems({ ...scope, items: [picked] });
  assert.equal(result.ok, true);
  assert.equal(result.items[0].purchaseInvoiceId, invoice._id);
  assert.equal(result.items[0].supplierInvoiceNo, invoice.vendorDocNo);
  assert.equal(result.items[0].purchaseReturnId, returnId);
  assert.equal(result.items[0].returnReason, 'Weaving defect');
  assert.equal(result.items[0].remarks, 'Loose weave at the border');
  assert.match((await validateGrtReturnItems({ ...scope, items: [{ ...picked, qty: 1.5 }] })).error, /available quantity \(1\)/);
  BarcodeLabel.find.mock.mockImplementation(() => query([{ ...unit, qtyNum: 0 }]));
  assert.match((await validateGrtReturnItems({ ...scope, items: [picked] })).error, /available quantity \(0\)/);
});

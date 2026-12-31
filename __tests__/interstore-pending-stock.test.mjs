import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Types } from 'mongoose';
import { BarcodeLabel } from '../lib/barcodeLabel.js';
import { loadUnits, scanBarcode, sellUnits } from '../lib/inventory.js';
import { PENDING_DC_MESSAGE } from '../lib/interStoreStockAvailability.js';
import { postStoreInvoiceLine, reverseStoreInvoiceLine, settleStoreReceipt } from '../lib/storeStock.js';
import StockMovement from '../models/StockMovement.js';
import StoreDeliveryChallan from '../models/StoreDeliveryChallan.js';
import StoreSalesInvoice from '../models/StoreSalesInvoice.js';

const oid = () => new Types.ObjectId();
const query = value => {
  const chain = { lean: async () => value };
  for (const method of ['select', 'session', 'sort', 'limit']) chain[method] = () => chain;
  return chain;
};

test('posting moves metres out of warehouse, acceptance credits the destination exactly once', async (t) => {
  const source = { _id: oid(), barcodeNo: 'TEST1', status: 'IN_STOCK', qtyNum: 4.75 };
  const invoice = { _id: oid(), businessId: oid(), locationId: oid(), toBusinessId: oid(), toLocationId: oid(), stockReceiptDeferred: true };
  const challan = { _id: oid(), locationId: invoice.locationId, toLocationId: invoice.toLocationId, stockPointId: oid(), toStockPointId: oid() };
  Object.assign(source, { dcReservation: { dcId: challan._id, barcodeKey: 'TEST1', qty: 2.25 } });
  const line = { barcodeNo: 'TEST1', uom: 'MTR', qty: 2.25, challanId: challan._id };
  const session = {};
  const ledger = [];
  let destination;
  t.mock.method(BarcodeLabel, 'find', () => query([source]));
  t.mock.method(BarcodeLabel.collection, 'insertOne', async row => { destination = row; });
  t.mock.method(BarcodeLabel.collection, 'updateMany', async () => {
    delete source.dcReservation;
    return { modifiedCount: 1 };
  });
  t.mock.method(StoreDeliveryChallan, 'updateOne', async () => ({ matchedCount: 1 }));
  t.mock.method(BarcodeLabel.collection, 'updateOne', async (filter, change, options) => {
    assert.equal(options.session, session);
    const row = String(filter._id) === String(source._id) ? source : destination;
    if (row.status !== filter.status || row.qtyNum !== filter.qtyNum) return { modifiedCount: 0 };
    Object.assign(row, change.$set);
    return { modifiedCount: 1 };
  });
  t.mock.method(BarcodeLabel.collection, 'findOne', async filter => destination.storeReceiptState === filter.storeReceiptState ? destination : null);
  t.mock.method(StockMovement, 'insertMany', async entries => ledger.push(...entries));
  const moves = await postStoreInvoiceLine({ invoice, challan, line, session });
  invoice.items = [{ ...line, stockMoves: moves }];
  assert.equal(source.qtyNum, 2.5);
  assert.equal(destination.qtyNum, 2.25);
  assert.equal(destination.status, 'IN_TRANSIT');
  assert.equal(destination.currentLocationId, null);
  assert.equal(destination.dcReservation, undefined);
  assert.deepEqual(ledger.map(move => move.qty), [-2.25]);

  await settleStoreReceipt({ invoice, challan, session });
  await settleStoreReceipt({ invoice, challan, session });
  assert.equal(destination.status, 'IN_STOCK');
  assert.equal(destination.currentLocationId, challan.toLocationId);
  assert.equal(destination.currentStockPointId, challan.toStockPointId);
  assert.deepEqual(ledger.map(move => move.qty), [-2.25, 2.25]);
});

test('returning an unaccepted piece credits the warehouse only on confirmation', async (t) => {
  const session = {};
  const invoice = { _id: oid(), businessId: oid(), locationId: oid(), toBusinessId: oid(), toLocationId: oid(), stockReceiptDeferred: true };
  const challan = { _id: oid(), toLocationId: invoice.toLocationId, locationId: invoice.locationId };
  const returnChallan = { _id: oid(), dcNo: 'RETURN-1' };
  const allocation = { barcodeId: oid(), destinationId: oid(), qty: 1 };
  const line = { challanId: challan._id, barcodeNo: 'PC-1', qty: 1, stockMoves: [allocation] };
  invoice.items = [line];
  let state = 'pending';
  const ledger = [];
  t.mock.method(BarcodeLabel.collection, 'updateOne', async (filter, change) => {
    if (String(filter._id) === String(allocation.barcodeId)) return { modifiedCount: 1 };
    if (filter.storeReceiptState !== state) return { modifiedCount: 0 };
    state = Array.isArray(change) ? change[0].$set.storeReceiptState : change.$set.storeReceiptState;
    return { modifiedCount: 1 };
  });
  t.mock.method(BarcodeLabel.collection, 'findOne', async filter => filter.storeReceiptState === state ? {} : null);
  t.mock.method(StockMovement, 'create', async entries => ledger.push(...entries));
  t.mock.method(StockMovement, 'insertMany', async entries => ledger.push(...entries));
  await settleStoreReceipt({ invoice, challan, session, returning: true });
  await settleStoreReceipt({ invoice, challan, session, returning: true });
  assert.equal(state, 'returning');
  assert.deepEqual(ledger.map(move => move.qty), [0]);
  await assert.rejects(settleStoreReceipt({ invoice, challan, session }), /allocation changed/);
  await assert.rejects(reverseStoreInvoiceLine(invoice, line, session, {}), /unavailable for reversal/);
  await reverseStoreInvoiceLine(invoice, line, session, {}, null, returnChallan);
  await reverseStoreInvoiceLine(invoice, line, session, {});
  assert.equal(state, 'returned');
  assert.deepEqual(ledger.map(move => move.qty), [0, 1]);
  assert.equal(ledger[1].refId, returnChallan._id);
});

test('cashier scan, final POS lookup and negative override block unaccepted stock', async (t) => {
  const businessId = String(oid());
  const locationId = String(oid());
  const accepted = { _id: oid(), barcodeNo: 'TEST1', qtyNum: 1, businessId, currentLocationId: locationId, status: 'IN_STOCK' };
  const pending = { ...accepted, _id: oid(), status: 'IN_TRANSIT', currentLocationId: null,
    storeReceiptState: 'pending', storeDestinationLocationId: locationId };
  const legacy = { ...accepted, _id: oid(), storeInvoiceId: String(oid()), storeChallanId: String(oid()) };
  let rows = [pending, legacy];
  let challans = [];
  const params = { businessId, locationId };
  t.mock.method(BarcodeLabel, 'find', () => query(rows));
  t.mock.method(StoreDeliveryChallan, 'find', () => query(challans));
  t.mock.method(StoreSalesInvoice, 'find', () => query([]));
  const error = { code: 'PENDING_DC_STOCK', message: PENDING_DC_MESSAGE };
  await assert.rejects(scanBarcode({ ...params, code: 'TEST1', intent: 'SELL' }), error);
  await assert.rejects(loadUnits(['TEST1'], { ...params, posSale: true }), error);
  await assert.rejects(sellUnits({ units: [accepted], invoice: { businessId }, locationId,
    qtyByUnit: new Map([[String(accepted._id), 2]]), allowNegativeStock: true }), error);
  assert.deepEqual(await loadUnits(['TEST1'], { ...params, locationId: String(oid()), posSale: true }), []);

  rows = [accepted, pending, legacy];
  assert.equal((await scanBarcode({ ...params, code: 'TEST1', intent: 'SELL' })).availableQty, 1);
  assert.deepEqual(await loadUnits(['TEST1'], { ...params, posSale: true }), [accepted]);
  challans = [{ _id: legacy.storeChallanId, receivingStatus: 'accepted' }];
  assert.equal((await scanBarcode({ ...params, code: 'TEST1', intent: 'SELL' })).availableQty, 2);
});

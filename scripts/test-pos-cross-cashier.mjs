import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MongoClient, ObjectId } from 'mongodb';
import { signSession } from '../lib/auth.js';

// Run against the Next app and MongoDB replica set started specifically for this test.
const origin = 'http://127.0.0.1:31287';
const uri = 'mongodb://127.0.0.1:27187/pos_return_regression?replicaSet=posRegression';
const client = new MongoClient(uri);
const db = client.db();
const id = () => new ObjectId();
const businessId = id();
const locationId = id();
const otherLocation = id();
const finYear = '2026-2027';
const counter1 = id();
const counter2 = id();
const cashier1 = new ObjectId('6b0b9a92e2a8a1228dcf9398');
const cashier2 = new ObjectId('6b0b9b2ce2a8a1228dcf9406');
const saleCollection = db.collection('posinvoice');
const returnCollection = db.collection('posreturn');
const stockCollection = db.collection('barcodeLabel');
const run = randomUUID().slice(0, 8);
let sequence = 0;

async function call(path, user, data, method = data ? 'POST' : 'GET') {
  const response = await fetch(origin + '/api/' + path, {
    method,
    headers: {
      Cookie: 'orbit_session=' + signSession({ id: String(user), role: 'Cashier' }),
      'Content-Type': 'application/json',
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  const body = await response.json();
  return { status: response.status, body };
}

const scope = { business: String(businessId), location: String(locationId), finYear };
const query = new URLSearchParams(scope);

async function createSale({ owner = cashier2, loc = locationId, day = '2026-12-02', qty = 1 } = {}) {
  const _id = id();
  const invoiceNo = 'POS-REG-' + run + '-' + (++sequence);
  const barcodeNo = 'TEST' + run.toUpperCase() + sequence;
  const uom = qty > 1 ? 'MTR' : 'Pc(s)';
  const uomType = qty > 1 ? 'MTR' : 'PC';
  const unit = {
    _id: id(), barcodeNo, businessId: String(businessId), currentBusinessId: businessId,
    locationId: String(loc), currentLocationId: loc, itemCode: 'ITEM', uom, uomType,
    qty: '0', qtyNum: 0, status: 'SOLD', gst: '5', retailPrice: '200', offerPrice: '200',
    billingId: _id, sales: [{ invoiceId: _id, qty, returnedQty: 0 }],
  };
  const line = {
    barcodeNo, qty, uom, uomType, itemCode: 'ITEM', rsp: 125, gst: 5, discountPct: 20,
    netAmount: 100 * qty, taxAmount: Math.round(100 * qty * 5 / 105 * 100) / 100,
  };
  await saleCollection.insertOne({
    _id, invoiceNo, businessId, locationId: loc, finYear, date: new Date(day),
    counterId: owner.equals(cashier1) ? counter1 : counter2, createdByUserId: owner,
    createdByName: owner.equals(cashier1) ? 'Cashier 1' : 'Cashier 2',
    totalAmount: 100 * qty, paid: 100 * qty, items: [line],
    customerSnapshot: { firstName: 'Test Customer', billingMobile: '5551234567' },
    customerContact: '5551234567',
  });
  await stockCollection.insertOne(unit);
  return { _id, invoiceNo, barcodeNo, line, unit };
}

function refund(sale, user, qty = 1, returnRequestId = randomUUID()) {
  return call('sell-pos-return', user, {
    ...scope,
    data: {
      parentInvoiceId: sale._id, items: [{ barcodeNo: sale.barcodeNo, qty }],
      reason: 'Regression', refundMode: 'Cash', returnRequestId,
    },
  });
}

const lookup = (sale, user) => call('sell-pos-return/lookup?' + query + '&invoice=' + sale._id, user);

try {
  await client.connect();
  await db.collection('companylocation').insertMany([
    { _id: locationId, businessId, name: 'HSR fixture' },
    { _id: otherLocation, businessId, name: 'Other branch fixture' },
  ]);
  for (const [cashier, counterId, name] of [[cashier1, counter1, 'Cashier 1'], [cashier2, counter2, 'Cashier 2']]) {
    await db.collection('user').replaceOne({ _id: cashier }, {
      _id: cashier, businessId, locationIds: [locationId], name, role: 'Cashier', isActive: true, counterId,
    }, { upsert: true });
    await db.collection('poscounter').insertOne({ _id: counterId, businessId, locationId, counterName: name });
  }

  const first = await createSale();
  const last = await createSale({ day: '2026-12-17' });
  const reverse = await createSale({ owner: cashier1 });
  for (const [sale, user] of [[first, cashier1], [last, cashier1], [reverse, cashier2]]) {
    const detail = await lookup(sale, user);
    assert.equal(detail.status, 200, JSON.stringify(detail));
    assert.equal(detail.body.lines[0].refundValue, 100);
    assert.equal(detail.body.lines[0].discountPct, 20);
    const recent = await call('sell-pos/recent?' + query + '&code=' + sale.barcodeNo, user);
    assert.equal(recent.body.rows[0].invoiceNo, sale.invoiceNo);
    const scan = await call('barcode/scan', user, { ...scope, code: sale.barcodeNo, intent: 'POS_RETURN', invoiceId: sale._id });
    assert.equal(scan.status, 200, JSON.stringify(scan));
    assert.equal(scan.body.unit.returnableQty, 1);
  }
  for (const search of ['customerSearch=Test+Customer', 'customerSearch=5551234567', 'invoiceDate=2026-12-17']) {
    const result = await call('sell-pos-return/lookup?' + query + '&' + search, cashier1);
    assert.ok(result.body.bills.some(bill => bill.invoiceNo === last.invoiceNo), JSON.stringify(result));
    const recent = await call('sell-pos/recent?' + query + '&' + search, cashier1);
    assert.ok(recent.body.rows.some(row => row.invoiceNo === last.invoiceNo), JSON.stringify(recent));
  }

  const normalList = await call('sell-pos?' + query, cashier1);
  assert.equal(normalList.status, 200, JSON.stringify(normalList));
  assert.ok(normalList.body.rows.some(row => row.invoiceNo === reverse.invoiceNo));
  assert.ok(normalList.body.rows.every(row => row.invoiceNo !== first.invoiceNo));
  const other = await createSale({ loc: otherLocation });
  assert.equal((await lookup(other, cashier1)).status, 404);
  assert.equal((await refund(other, cashier1)).status, 422);

  const requestId = randomUUID();
  const result = await refund(first, cashier1, 1, requestId);
  assert.equal(result.status, 201, JSON.stringify(result));
  assert.equal((await refund(first, cashier1, 1, requestId)).body.id, result.body.id);
  assert.equal((await refund(first, cashier2)).body.code, 'ALREADY_RETURNED');
  assert.equal((await refund(reverse, cashier2)).status, 201);
  const credit = await returnCollection.findOne({ _id: new ObjectId(result.body.id) });
  assert.equal(String(credit.parentCashierId), String(cashier2));
  assert.equal(String(credit.processedByUserId), String(cashier1));
  assert.equal(String(credit.processedCounterId), String(counter1));
  assert.equal(credit.refundAmount, 100);
  assert.equal((await stockCollection.findOne({ _id: first.unit._id })).qtyNum, 1);

  const metres = await createSale({ qty: 10 });
  assert.equal((await refund(metres, cashier2, 4)).status, 201);
  assert.equal((await lookup(metres, cashier1)).body.lines[0].availableQty, 6);
  assert.equal((await refund(metres, cashier1, 7)).body.code, 'EXCEEDS_SOLD_QTY');
  assert.equal((await refund(metres, cashier1, 6)).status, 201);
  assert.equal((await stockCollection.findOne({ _id: metres.unit._id })).qtyNum, 10);

  const race = await createSale();
  const concurrent = await Promise.all([refund(race, cashier1), refund(race, cashier2)]);
  assert.deepEqual(concurrent.map(row => row.status).sort(), [201, 409], JSON.stringify(concurrent));
  assert.equal(await returnCollection.countDocuments({ parentInvoiceId: race._id }), 1);
  assert.equal((await stockCollection.findOne({ _id: race.unit._id })).qtyNum, 1);

  async function exchange(sale, replacementPrice, stockedQty = 1) {
    const replacement = { ...sale.unit, _id: id(), barcodeNo: sale.barcodeNo + 'NEW',
      qty: String(stockedQty), qtyNum: stockedQty, status: stockedQty > 0 ? 'IN_STOCK' : 'SOLD', billingId: null, sales: [],
      retailPrice: String(replacementPrice), offerPrice: String(replacementPrice) };
    await stockCollection.insertOne(replacement);
    const difference = replacementPrice - 100;
    const response = await call('sell-pos', cashier1, {
      ...scope,
      data: {
        items: [
          { ...sale.line, isReturn: true },
          { barcodeNo: replacement.barcodeNo, qty: 1, rsp: replacementPrice, gst: 5, uom: 'Pc(s)' },
        ],
        paid: Math.max(0, difference), payments: difference > 0 ? [{ method: 'Cash', amount: difference }] : [],
        exchangeInvoiceId: sale._id, exchangeRefundMode: 'Cash', exchangeRequestId: randomUUID(),
      },
    });
    return { ...response, replacement };
  }

  for (const [price, sale] of [[140, last], [70, await createSale()], [100, await createSale()]]) {
    const exchanged = await exchange(sale, price);
    assert.equal(exchanged.status, 200, JSON.stringify(exchanged));
    const bill = await saleCollection.findOne({ _id: new ObjectId(exchanged.body.id) });
    const credit = await returnCollection.findOne({ parentInvoiceId: sale._id });
    assert.equal(bill.exchangeSettlementAmount, price - 100);
    assert.equal(credit.refundAmount, Math.max(0, 100 - price));
    assert.equal(String(credit.processedByUserId), String(cashier1));
    assert.equal((await stockCollection.findOne({ _id: sale.unit._id })).qtyNum, 1);
    const sold = await stockCollection.findOne({ _id: exchanged.replacement._id });
    assert.equal(sold.status, 'SOLD');
    assert.equal(sold.sales[0].qty, 1);
  }
  const receipt = await call('sell-pos-return/' + result.body.id, cashier1);
  assert.equal(receipt.status, 200, JSON.stringify(receipt));
  assert.equal(receipt.body.doc.parentInvoice, first.invoiceNo);

  const reportQuery = new URLSearchParams({ ...scope, fromDate: '2026-12-02', toDate: '2099-12-31' });
  for (const [cashier, counter] of [[cashier1, counter1], [cashier2, counter2]]) {
    const report = await call('reports/pos-summary?' + reportQuery + '&counterId=' + counter, cashier);
    assert.equal(report.status, 200, JSON.stringify(report));
    const payments = await returnCollection.find({ businessId, processedCounterId: counter }).toArray();
    const paid = cashier.equals(cashier1) ? 40 : 0;
    const cash = payments.reduce((sum, row) => sum + row.refundAmount, 0);
    assert.equal(report.body.sections[0].rows[0].payment_Cash, paid - cash);
  }

  const registers = db.collection('cashregister');
  const reg1 = id();
  const reg2 = id();
  const register = { businessId, locationId, finYear, openedAt: new Date(), openingBalance: 500, status: 'Open' };
  await registers.insertMany([
    { ...register, _id: reg1, posCounterId: counter1 },
    { ...register, _id: reg2, posCounterId: counter2 },
  ]);
  assert.equal((await refund(await createSale(), cashier1)).status, 201);
  assert.equal((await call('cash-register/' + reg1, cashier1, { closingBalance: 400 }, 'PUT')).status, 200);
  assert.equal((await call('cash-register/' + reg2, cashier2, { closingBalance: 500 }, 'PUT')).status, 200);
  assert.equal((await registers.findOne({ _id: reg1 })).cashReturns, 100);
  assert.equal((await registers.findOne({ _id: reg2 })).cashReturns, 0);

  const rollback = await createSale();
  const failed = await exchange(rollback, 140, 0);
  assert.ok(failed.status >= 400, JSON.stringify(failed));
  assert.equal(await returnCollection.countDocuments({ parentInvoiceId: rollback._id }), 0);
  assert.equal((await stockCollection.findOne({ _id: rollback.unit._id })).qtyNum, 0);
  assert.equal(await db.collection('stockmovement').countDocuments({ barcodeNo: rollback.barcodeNo }), 0);
  console.log('Cross-cashier return and exchange HTTP regressions passed.');
} finally {
  await client.close();
}

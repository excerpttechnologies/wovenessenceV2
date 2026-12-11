import assert from 'node:assert/strict';
import { randomUUID, randomBytes, scryptSync } from 'node:crypto';
import mongoose from 'mongoose';
import { contactCollection } from '../lib/contactStorage.js';
import { getLabelPrintCount } from '../lib/barcodeLabelPrint.js';
import { toGridRow } from '../lib/barcodeRowSync.js';

const base = process.env.E2E_BASE || 'http://127.0.0.1:3000';
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
const db = mongoose.connection.db;
const oid = () => new mongoose.Types.ObjectId();
const business = oid();
const location = oid();
const otherBusiness = oid();
const otherLocation = oid();
const supplier = oid();
const firstGrc = oid();
const secondGrc = oid();
const finYear = '2026-2027';
const userIds = [];

async function signIn(role, businessId, locationId) {
  const password = randomUUID();
  const salt = randomBytes(16).toString('hex');
  const email = randomUUID() + '@example.invalid';
  const { insertedId } = await db.collection('user').insertOne({
    email, name: 'GRC Entry Test', role, businessId, locationIds: [locationId], isActive: true,
    password: salt + ':' + scryptSync(password, salt, 64).toString('hex'),
  });
  userIds.push(insertedId);
  const response = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  assert.equal(response.status, 200);
  const cookie = response.headers.get('set-cookie').split(';')[0];
  return async (path, body) => {
    const response = await fetch(base + path, {
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  };
}

const makeRow = (billSlNo, options = {}) => ({
  id: randomUUID(), itemCode: 'GRC-TEST', itemName: 'GRC Test Fabric',
  p_m_f: 'P-M-F', hsn: '520811', gst: '5', billSlNo: String(billSlNo), qty: '1', uom: 'PC',
  purchaseRate: '95', finalPrice: '95', retailPrice: '150', uniqueBarcode: 'Yes', mode: 'unique',
  ...options,
});

try {
  await db.collection('business').insertMany([
    { _id: business, name: 'GRC Entry Test' }, { _id: otherBusiness, name: 'GRC Entry Test Other Company' },
  ]);
  await db.collection('companylocation').insertMany([
    { _id: location, businessId: business, name: 'GRC Entry Test Location' },
    { _id: otherLocation, businessId: otherBusiness, name: 'GRC Entry Test Other Location' },
  ]);
  await db.collection(contactCollection('Supplier')).insertOne({
    _id: supplier, contactId: 'GTEST', businessName: 'GRC Entry Test Supplier', contactKind: 'Supplier', businessId: business,
  });
  await db.collection('grc').insertMany([firstGrc, secondGrc].map((id, index) => ({
    _id: id, businessId: business, locationId: location, supplierId: supplier,
    grcDate: new Date(), finYear, grcNumber: String(90511 + index),
  })));
  const api = await signIn('Super Admin', business, location);
  const outsider = await signIn('Manager', otherBusiness, otherLocation);
  const submit = (rows, grcId = firstGrc) => api('/api/barcode-generation', {
    rows, grcId, business, location, finYear, supplierId: supplier,
  });
  const readEntry = (entryId = 'latest', grcId = firstGrc) => api(`/api/grc/${grcId}?barcodeEntry=${entryId}`);
  const readGrid = () => api(`/api/grc/${firstGrc}?includeLatestBarcodeEntry=1`);
  const savedEntry = ({ status, body }, count, type) => {
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.entry.status, 'committed');
    assert.equal(body.entry.count, count);
    assert.equal(body.entry.barcodeType, type);
    assert.deepEqual(body.entry.barcodeIds, body.createdRows.map((row) => row._id));
    return body.entry;
  };
  const entryRows = async (entry, grcId = firstGrc) => {
    const result = await readEntry(entry.id, grcId);
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.deepEqual(result.body.rows.map((row) => row._id), entry.barcodeIds);
    return result.body.rows;
  };

  assert.equal((await readEntry()).body.entry, null);
  const tenRows = Array.from({ length: 10 }, () => makeRow(1));
  const ten = savedEntry(await submit(tenRows), 10, 'UNIQUE');
  assert.ok((await entryRows(ten)).every((row) => getLabelPrintCount(row) === 1));
  const unchanged = await submit(tenRows);
  assert.equal(unchanged.status, 200);
  assert.equal(unchanged.body.entry, null);
  assert.equal((await readEntry()).body.entry.id, ten.id);
  const six = savedEntry(await submit([
    ...(await readGrid()).body.rows.map(toGridRow), ...Array.from({ length: 6 }, () => makeRow(2)),
  ]), 6, 'UNIQUE');
  assert.equal((await entryRows(six)).length, 6);
  assert.ok(six.barcodeIds.every((id) => !ten.barcodeIds.includes(id)));
  assert.equal((await readGrid()).body.latestBarcodeEntry.id, six.id);
  assert.equal((await readGrid()).body.rows.length, 16);

  const batch = savedEntry(await submit([makeRow(3, { qty: '10', uniqueBarcode: 'No', mode: 'batch' })]), 1, 'BATCH');
  const [batchRow] = await entryRows(batch);
  assert.equal(batch.quantities[0].qtyNum, 10);
  assert.equal(batchRow.qtyNum, 10);
  assert.equal(getLabelPrintCount(batchRow, 4), 4);
  const metres = [1.25, 2.1, 3.5, 4, 5.75, 6];
  const meter = savedEntry(await submit(metres.map((qty) => makeRow(4, { qty: String(qty), uom: 'MTR' }))), 6, 'MTR');
  const meterRows = await entryRows(meter);
  assert.deepEqual(meterRows.map((row) => row.qtyNum), metres);
  assert.ok(meterRows.every((row) => getLabelPrintCount(row) === 2 && row.barcodeGenerated.startsWith('GTEST * 90511 * 4 * ')));
  console.log('Unique 10 then 6, batch record with quantity 10 and selectable copies, and six MTR records passed.');

  assert.equal((await submit([makeRow(5, { purchaseRate: '0' })])).status, 400);
  assert.equal((await readEntry()).body.entry.id, meter.id);
  const other = savedEntry(await submit([makeRow(1)], secondGrc), 1, 'UNIQUE');
  assert.equal((await readEntry('latest', secondGrc)).body.entry.id, other.id);
  assert.equal((await readEntry(meter.id, secondGrc)).status, 404);
  assert.equal((await outsider(`/api/grc/${firstGrc}?barcodeEntry=${meter.id}`)).status, 403);

  const repeated = makeRow(5);
  const retries = await Promise.all([submit([repeated]), submit([repeated])]);
  assert.ok(retries.every((result) => result.status === 200), JSON.stringify(retries));
  assert.equal(retries.filter(({ body }) => body.entry?.count === 1).length, 1);
  const [left, right] = (await Promise.all([submit([makeRow(6)]), submit([makeRow(7), makeRow(7)])]))
    .map((result, index) => savedEntry(result, index + 1, 'UNIQUE'));
  const [leftRows, rightRows] = await Promise.all([entryRows(left), entryRows(right)]);
  const latest = Number(leftRows.at(-1).seq) > Number(rightRows.at(-1).seq) ? left : right;
  assert.equal((await readEntry()).body.entry.id, latest.id);
  assert.equal((await readGrid()).body.latestBarcodeEntry.id, latest.id);
  console.log('Refresh, failed save, GRC and location isolation, duplicate submits, and concurrent entry pinning passed.');
} finally {
  const grcs = [firstGrc, secondGrc];
  await Promise.all([
    db.collection('grcBarcodeEntry').deleteMany({ grcId: { $in: grcs } }),
    db.collection('grc').deleteMany({ _id: { $in: grcs } }),
    db.collection('barcodeLabel').deleteMany({ grcId: { $in: grcs.map(String) } }),
    db.collection('stockmovement').deleteMany({ refId: { $in: grcs } }),
    db.collection('counter').deleteMany({ key: { $regex: String(business) } }),
    db.collection(contactCollection('Supplier')).deleteOne({ _id: supplier }),
    db.collection('companylocation').deleteMany({ _id: { $in: [location, otherLocation] } }),
    db.collection('business').deleteMany({ _id: { $in: [business, otherBusiness] } }),
    db.collection('user').deleteMany({ _id: { $in: userIds } }),
  ]);
  await mongoose.disconnect();
}

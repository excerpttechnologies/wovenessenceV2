import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import mongoose, { Types } from 'mongoose';
import { COOKIE, signSession } from '../lib/auth.js';
import { cashierApiAllowed } from '../lib/cashierApi.js';
import { STOCK_TRANSFER_SCREEN } from '../lib/roles.js';
import { summarise } from '../lib/challan.js';
import CompanyLocation from '../models/CompanyLocation.js';
import RolePermission from '../models/RolePermission.js';
import StockTransfer from '../models/StockTransfer.js';
import User from '../models/User.js';

// Exercise the route with authenticated requests and a read-only database fixture.
globalThis._orbitMongoose = { conn: mongoose, promise: null };
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'next/headers') return {
      url: 'data:text/javascript,export const cookies = () => globalThis.challanCookies',
      shortCircuit: true,
    };
    return next(specifier, context);
  },
});
const { GET } = await import('../app/api/stock-transfer/[id]/challan/route.js');
const { BarcodeLabel } = await import('../lib/barcodeLabel.js');
hook.deregister();

const query = value => {
  const chain = { lean: async () => value };
  for (const method of ['select', 'sort']) chain[method] = () => chain;
  return chain;
};
const id = () => new Types.ObjectId();

test('challan reads the exact historical transfer, checks both ends and exposes RSP only', async t => {
  const userId = id();
  const fromId = id();
  const toId = id();
  const otherId = id();
  const businessId = id();
  const transferId = id();
  const barcodeId = id();
  const transfer = {
    _id: transferId, businessId, transferNo: 'ST/26/0044', status: 'RECEIVED',
    fromLocationId: fromId, toLocationId: toId, fromLocationName: 'Temple Fabrics Warehouse',
    toLocationName: 'Temple Fabric JNR', fromAddress: 'Saved warehouse address', fromGstn: 'SAVED-GSTIN',
    transferDate: new Date('2025-07-03T10:00:00Z'), receivedBy: 'Receiver', waybill: 'WB-44',
    lines: [
      { barcodeId, barcodeNo: 'MTR-1', description: 'Silk', qty: 24.8, uomType: 'MTR', rsp: 250, rate: 80 },
      { barcodeNo: 'PC-1', description: 'Saree', qty: 2, uom: 'PCS', rate: 80, supplierId: 'private' },
    ],
  };
  const branches = [fromId, toId, otherId].map((_id, index) => ({ _id, businessId, name: 'Branch ' + index }));
  let user = { _id: userId, role: 'Cashier', businessId, locationIds: [toId] };
  let granted = true;
  const oldDb = mongoose.connection.db;
  mongoose.connection.db = {
    collection: name => ({
      findOne: async ({ _id }) => name === 'companylocation'
        ? { ...branches.find(branch => String(branch._id) === String(_id)), addressLine1: 'New address' }
        : { _id: businessId, name: 'Company', businessPrintName: 'Temple Fabrics' },
    }),
  };
  t.after(() => { mongoose.connection.db = oldDb; delete globalThis.challanCookies; });
  t.mock.method(User, 'findById', () => query(user));
  t.mock.method(CompanyLocation, 'find', ({ _id }) => query(branches.filter(branch => _id.$in.map(String).includes(String(branch._id)))));
  t.mock.method(RolePermission, 'findOne', () => query({ permissions: { [STOCK_TRANSFER_SCREEN]: granted ? ['read'] : [] } }));
  t.mock.method(StockTransfer, 'findById', transferKey => query(String(transferKey) === String(transferId) ? transfer : null));
  t.mock.method(StockTransfer, 'updateOne', () => assert.fail('Printing must never update the transfer.'));
  t.mock.method(BarcodeLabel, 'find', () => query([{ _id: id(), barcodeNo: 'PC-1', retailPrice: 675, hsn: '5407' }]));
  t.mock.method(BarcodeLabel, 'updateOne', () => assert.fail('Printing must never update stock.'));
  const path = '/api/stock-transfer/' + transferId + '/challan';
  assert.ok(cashierApiAllowed(path, 'GET'));
  assert.equal(cashierApiAllowed(path, 'POST'), false);
  assert.equal(cashierApiAllowed('/api/stock-transfer', 'GET'), false);
  async function get(key = transferId, methodUser = user) {
    globalThis.challanCookies = { get: name => name === COOKIE && methodUser
      ? { value: signSession({ id: String(userId), role: methodUser.role }) } : undefined };
    return GET(new Request('http://localhost' + path), { params: { id: String(key) } });
  }
  const first = await get();
  assert.equal(first.status, 200);
  assert.match(first.headers.get('cache-control'), /no-store/);
  const { doc } = await first.json();
  assert.equal(doc.transferNo, 'ST/26/0044');
  assert.equal(doc.from.address, 'Saved warehouse address');
  assert.equal(doc.from.addressLine1, 'New address');
  assert.equal(doc.from.businessName, 'Temple Fabrics');
  assert.equal(doc.receivedBy, 'Receiver');
  assert.equal(doc.waybill, 'WB-44');
  assert.equal(doc.referenceNo, 'WB-44');
  assert.deepEqual(doc.lines.map(line => line.rsp), [250, 675]);
  assert.deepEqual(doc.lines.map(line => line.hsn), ['-', '5407']);
  assert.equal(doc.lines[0].description, 'Silk');
  assert.equal(doc.lines[1].description, 'Saree');
  assert.equal(doc.lines[0].remarks, '');
  assert.ok(doc.lines.every(line => line.received));
  assert.equal(summarise(doc.lines).totalMtr, 24.8);
  assert.equal(summarise(doc.lines).totalPc, 2);
  assert.doesNotMatch(JSON.stringify(doc), /"rate"|supplierId|taxableValue/);
  assert.deepEqual((await (await get()).json()).doc, doc);

  user.locationIds = [otherId];
  assert.equal((await get()).status, 403);
  user.locationIds = [fromId];
  granted = false;
  assert.equal((await get()).status, 403);
  granted = true;
  user.role = 'Admin';
  transfer.status = 'COMPLETED';
  assert.equal((await get()).status, 200);
  user.role = 'Super Admin';
  user.locationIds = [];
  assert.equal((await get()).status, 200);
  assert.equal((await get(id())).status, 404);
  assert.equal((await get('invalid')).status, 404);
  assert.equal((await get(transferId, null)).status, 401);
});

import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { COOKIE, hashPassword } from '../lib/auth.js';
import { cashierApiAllowed } from '../lib/cashierApi.js';
import PosEditAuthorization, { PosEditAttemptWindow } from '../models/PosEditAuthorization.js';
import PosInvoice from '../models/PosInvoice.js';
import RolePermission from '../models/RolePermission.js';
import User from '../models/User.js';

// Supply a request cookie jar without booting Next or opening a database connection.
const headers = 'data:text/javascript,export const cookies = () => globalThis.testPosEditCookies';
const hook = registerHooks({
  resolve(specifier, context, next) {
    return specifier === 'next/headers' ? { url: headers, shortCircuit: true } : next(specifier, context);
  },
});
const { authorizeCashierEdit, cashierEditApproval, cashierMayOpenInvoiceEditor, recordCashierEdit } =
  await import('../lib/posEditAuthorization.js');
hook.deregister();

const id = value => value.toString(16).padStart(24, '0');
const query = value => {
  const chain = { lean: async () => value, select: () => chain };
  return chain;
};

test('cashier edit requires scoped approval, expires and is consumed once', async (t) => {
  const businessId = id(1);
  const locationId = id(2);
  const cashier = { id: id(3), role: 'Cashier', name: 'Cashier', _locationAccess: {
    isRestricted: true, allowedLocationIdSet: new Set([locationId]), allowedBusinessIdSet: new Set([businessId]),
    allowedLocations: [{ locationId, businessId }],
  } };
  const invoice = { _id: id(4), invoiceNo: 'POS-1', createdByUserId: cashier.id, businessId, locationId,
    updatedAt: new Date(), items: [{ rsp: 500, qty: 1, costPrice: 300 }] };
  const password = 'test-only-admin-password';
  const admin = { _id: id(5), role: 'Admin', name: 'Admin', password: hashPassword(password), _locationAccess: {
    isRestricted: true, allowedBusinessIdSet: new Set([businessId]), allowedLocationIdSet: new Set([locationId]),
  } };
  const data = new Map([[COOKIE, 'cashier-session']]);
  globalThis.testPosEditCookies = {
    get: name => data.has(name) ? { value: data.get(name) } : undefined,
    set: (name, value, options) => { assert.equal(options.httpOnly, true); data.set(name, value); },
  };
  t.after(() => delete globalThis.testPosEditCookies);
  let attempts = 0;
  const audit = [];
  const matches = (row, filter) => Object.entries(filter).every(([field, expected]) => {
    if (expected?.$gt) return row[field] > expected.$gt;
    return String(row[field]) === String(expected);
  });
  t.mock.method(PosEditAttemptWindow, 'updateOne', async () => ({}));
  t.mock.method(PosEditAttemptWindow, 'findOneAndUpdate', async () => ++attempts <= 5 ? {} : null);
  t.mock.method(PosEditAuthorization, 'create', async row => audit.push({ _id: id(30 + audit.length), ...row }));
  t.mock.method(PosEditAuthorization, 'findOne', filter => query(audit.find(row => matches(row, filter)) || null));
  t.mock.method(PosEditAuthorization, 'updateOne', async (filter, update) => {
    const row = audit.find(record => matches(record, filter));
    if (!row) return { modifiedCount: 0 };
    Object.assign(row, update.$set);
    return { modifiedCount: 1 };
  });
  t.mock.method(User, 'findOne', () => query(admin));
  t.mock.method(PosInvoice, 'findById', () => query(invoice));
  t.mock.method(RolePermission, 'findOne', () => query({
    permissions: { '/admin/transaction/sell/pos': ['read', 'update'] },
  }));

  assert.equal(await cashierMayOpenInvoiceEditor(cashier, invoice._id), false);
  assert.equal(await cashierMayOpenInvoiceEditor(admin, invoice._id), true);
  assert.ok(cashierApiAllowed('/api/sell-pos/' + invoice._id, 'POST'));
  const request = { session: cashier, invoice, email: 'admin@example.com', password };
  assert.equal((await authorizeCashierEdit({ ...request, password: 'wrong' })).status, 403);
  assert.equal((await authorizeCashierEdit({ ...request, invoice: { ...invoice, locationId: id(10) } })).status, 403);
  assert.equal((await authorizeCashierEdit(request)).status, 200);
  assert.equal(data.get(COOKIE), 'cashier-session');
  assert.equal(await cashierMayOpenInvoiceEditor(cashier, invoice._id), true);
  assert.equal(await cashierEditApproval(cashier, { ...invoice, _id: id(11) }), null);
  assert.equal(await cashierEditApproval(cashier, { ...invoice, updatedAt: new Date(0) }), null);
  assert.equal(await cashierEditApproval({ ...cashier, id: id(12) }, invoice), null);
  data.set(COOKIE, 'other-session');
  assert.equal(await cashierEditApproval(cashier, invoice), null);
  data.set(COOKIE, 'cashier-session');
  const approval = await cashierEditApproval(cashier, invoice);
  const expiresAt = approval.expiresAt;
  approval.expiresAt = new Date(0);
  assert.equal(await cashierEditApproval(cashier, invoice), null);
  approval.expiresAt = expiresAt;
  await recordCashierEdit(approval, { ...invoice, items: [{ rsp: 500, qty: 2 }] }, {});
  assert.equal(await cashierEditApproval(cashier, invoice), null);
  await assert.rejects(recordCashierEdit(approval, invoice, {}), { code: 'POS_EDIT_AUTHORIZATION_REQUIRED' });
  assert.deepEqual(audit.map(entry => entry.status), ['denied', 'denied', 'saved']);
  assert.equal(audit[2].originalValues.items[0].qty, 1);
  assert.equal(audit[2].modifiedValues.items[0].qty, 2);
  assert.doesNotMatch(JSON.stringify(audit), /costPrice|test-only-admin-password/);
  await authorizeCashierEdit(request);
  await authorizeCashierEdit(request);
  assert.equal((await authorizeCashierEdit(request)).status, 429);
});

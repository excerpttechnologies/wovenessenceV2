import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Types } from 'mongoose';
import {
  cashierOwnerId,
  cashierOwnershipFilter,
  assertCashierDocumentAccess,
} from '../lib/posOwnership.js';
import { cashierPosDocument } from '../lib/cashierData.js';
import { ROLES, roleScreenDenial, POS_BILLS_SCREEN } from '../lib/roles.js';

const HSR1_ID = '6a1111111111111111111111';
const HSR2_ID = '6a2222222222222222222222';
const ADMIN_ID = '6a3333333333333333333333';
const COUNTER_1 = '6b0000000000000000000001';

test('cashierOwnershipFilter isolates HSR1, HSR2, and unassigned Cashiers regardless of counter or location', () => {
  const hsr1Session = { id: HSR1_ID, role: ROLES.CASHIER, counterId: COUNTER_1 };
  const hsr2Session = { id: HSR2_ID, role: ROLES.CASHIER, counterId: COUNTER_1 };

  const f1 = cashierOwnershipFilter(hsr1Session);
  const f2 = cashierOwnershipFilter(hsr2Session);

  assert.ok(f1.createdByUserId instanceof Types.ObjectId);
  assert.ok(f2.createdByUserId instanceof Types.ObjectId);
  assert.equal(String(f1.createdByUserId), HSR1_ID);
  assert.equal(String(f2.createdByUserId), HSR2_ID);
  assert.notEqual(String(f1.createdByUserId), String(f2.createdByUserId));

  // Fails closed if a Cashier session somehow lacks a valid user ObjectId
  const badCashier = { id: '', role: ROLES.CASHIER };
  assert.deepEqual(cashierOwnershipFilter(badCashier), { createdByUserId: { $in: [] } });
  assert.equal(cashierOwnerId(badCashier), null);
});

test('Admin and Super Admin receive empty ownership filter and retain branch-wide visibility', () => {
  const admin = { id: ADMIN_ID, role: ROLES.ADMIN };
  const superAdmin = { id: ADMIN_ID, role: ROLES.SUPER_ADMIN };
  const manager = { id: ADMIN_ID, role: ROLES.LOCATION_MANAGER };

  assert.deepEqual(cashierOwnershipFilter(admin), {});
  assert.deepEqual(cashierOwnershipFilter(superAdmin), {});
  assert.deepEqual(cashierOwnershipFilter(manager), {});
});

test('assertCashierDocumentAccess blocks cross-cashier direct ID access and allows owner/Admin', async () => {
  const hsr1Session = { id: HSR1_ID, role: ROLES.CASHIER };
  const hsr2Session = { id: HSR2_ID, role: ROLES.CASHIER };
  const adminSession = { id: ADMIN_ID, role: ROLES.ADMIN };
  const superSession = { id: ADMIN_ID, role: ROLES.SUPER_ADMIN };

  const invOwnedByHsr1 = {
    _id: '6c0000000000000000000001',
    counterId: COUNTER_1,
    createdByUserId: new Types.ObjectId(HSR1_ID),
  };
  const legacyUnresolved = {
    _id: '6c0000000000000000000002',
    counterId: COUNTER_1,
    createdByUserId: null,
  };

  // Same Cashier owner passes
  assert.equal(assertCashierDocumentAccess(hsr1Session, invOwnedByHsr1), null);

  // Other Cashier sharing the SAME counter is denied with 403
  const resOther = assertCashierDocumentAccess(hsr2Session, invOwnedByHsr1);
  assert.equal(resOther.status, 403);
  const payloadOther = await resOther.json();
  assert.equal(payloadOther.code, 'CASHIER_INVOICE_FORBIDDEN');

  // Unresolved historical invoice is denied to Cashiers
  const resLegacy = assertCashierDocumentAccess(hsr1Session, legacyUnresolved);
  assert.equal(resLegacy.status, 403);

  // Admin & Super Admin can access both Cashier invoices and historical bills
  assert.equal(assertCashierDocumentAccess(adminSession, invOwnedByHsr1), null);
  assert.equal(assertCashierDocumentAccess(superSession, legacyUnresolved), null);
});

test('cashierPosDocument preserves creator IDs while keeping supplier/cost fields stripped', () => {
  const shaped = cashierPosDocument({
    _id: new Types.ObjectId('6c0000000000000000000001'),
    createdByUserId: new Types.ObjectId(HSR1_ID),
    createdByName: 'CASHIER HSR1',
    totalAmount: 2500,
    supplierName: 'Hidden Supplier',
    purRate: 999,
  });

  assert.equal(shaped.createdByUserId, HSR1_ID);
  assert.equal(shaped.createdByName, 'CASHIER HSR1');
  assert.equal(shaped.totalAmount, 2500);
  assert.equal(shaped.supplierName, undefined);
  assert.equal(shaped.purRate, undefined);

  // Existing Cashier POS edit/delete mutation lock remains intact
  assert.equal(roleScreenDenial(ROLES.CASHIER, POS_BILLS_SCREEN, 'update')?.code, 'CASHIER_POS_READ_ONLY');
  assert.equal(roleScreenDenial(ROLES.CASHIER, POS_BILLS_SCREEN, 'delete')?.code, 'CASHIER_POS_READ_ONLY');
});

test('Cashier POS invoice history uses branch and screen access while other ownership rules still apply', () => {
  const invoiceReaders = [
    ['app/api/sell-pos/route.js', /resolveAuthorizedScope/],
    ['app/api/sell-pos/[id]/route.js', /assertDocumentLocationAccess/],
    ['app/api/sell-pos/last/route.js', /resolveAuthorizedScope/],
    ['app/api/reports/pos-summary/route.js', /requireReportScope/],
    ['app/api/reports/pos-report/route.js', /requireReportScope/],
  ];
  for (const [file, scopeCheck] of invoiceReaders) {
    const src = fs.readFileSync(file, 'utf8');
    const reader = src.split(/\nexport async function GET\(/)[1]?.split(/\nexport /)[0] || '';
    assert.match(reader, scopeCheck, file);
    assert.match(reader, /screenDenial/, file);
    assert.doesNotMatch(reader, /cashierOwnershipFilter|assertCashierDocumentAccess/, file);
  }
  for (const file of ['invoice-share', 'invoice-email', 'invoice-whatsapp']) {
    const src = fs.readFileSync(`app/api/${file}/route.js`, 'utf8');
    assert.match(src, /assertDocumentLocationAccess\(session, invoice\)/, file);
    assert.match(src, /screenDenial\(\{ session, screen: SCREENS\.POS, action: ACTIONS\.READ/, file);
    assert.doesNotMatch(src, /assertCashierDocumentAccess/, file);
  }

  const routeChecks = [
    ['app/api/sell-pos/route.js', /createdByUserId/, /cashierOwnerId/],
    ['app/api/sell-pos/[id]/route.js', /assertCashierDocumentAccess/, /delete doc\.createdByUserId/, /updatedByUserId/],
    ['app/api/sell-pos/[id]/archive/route.js', /assertCashierDocumentAccess/],
    ['app/api/pos-archive/route.js', /cashierOwnerId/, /createdByUserId/],
    ['app/api/pos-archive/[id]/route.js', /assertCashierDocumentAccess/],
    ['app/api/pos-hold/route.js', /cashierOwnershipFilter/, /cashierOwnerId/],
    ['app/api/pos-hold/[id]/route.js', /assertCashierDocumentAccess/],
    ['app/api/reports/pos-credit-note/route.js', /cashierOwnershipFilter/],
    ['app/api/sell-pos-return/route.js', /cashierOwnershipFilter/],
    ['app/api/sell-pos-return/[id]/route.js', /assertCashierDocumentAccess/],
  ];

  for (const [file, ...patterns] of routeChecks) {
    const src = fs.readFileSync(file, 'utf8');
    for (const pat of patterns) {
      assert.match(src, pat, `${file} must match ${pat}`);
    }
  }

  // Export delegates directly to /api/sell-pos (cookie-forwarded)
  const fullExportSrc = fs.readFileSync('app/api/export/full/route.js', 'utf8');
  assert.match(fullExportSrc, /collectListRows/);
  assert.match(fullExportSrc, /collectSelectedRows/);

  // Customer return/exchange lookup stays functional without leaking supplier/cost
  const recentSrc = fs.readFileSync('app/api/sell-pos/recent/route.js', 'utf8');
  assert.match(recentSrc, /cashierBarcode/);
  const lookupSrc = fs.readFileSync('app/api/sell-pos-return/lookup/route.js', 'utf8');
  assert.match(lookupSrc, /cashierBarcode/);
});

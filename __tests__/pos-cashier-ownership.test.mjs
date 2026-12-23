import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Types } from 'mongoose';
import {
  cashierOwnerId,
  cashierOwnershipFilter,
  assertCashierDocumentAccess,
} from '../lib/posOwnership.js';
import {
  assertCashierHistoryAccess,
  cashierHasBranchHistory,
  cashierHistoryOwnershipFilter,
  posHistoryDateBounds,
  posHistoryInvoiceSearch,
} from '../lib/posHistory.js';
import { cashierPosDocument, cashierRegisterDocument } from '../lib/cashierData.js';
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

  // Cashier updates defer to the saved permission matrix and invoice guards.
  assert.equal(roleScreenDenial(ROLES.CASHIER, POS_BILLS_SCREEN, 'update'), null);
  assert.equal(roleScreenDenial(ROLES.CASHIER, POS_BILLS_SCREEN, 'delete')?.code, 'CASHIER_POS_READ_ONLY');
});

test('POS invoice reads use both branch scope and authenticated creator ownership', () => {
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
    assert.match(reader, /cashier(?:History)?OwnershipFilter|assertCashierHistoryAccess/, file);
    assert.doesNotMatch(reader, /filter\[unconverted\]/, file);
  }
  for (const file of ['invoice-share', 'invoice-email', 'invoice-whatsapp']) {
    const src = fs.readFileSync(`app/api/${file}/route.js`, 'utf8');
    assert.match(src, /assertDocumentLocationAccess\(session, invoice\)/, file);
    const screen = file === 'invoice-email' ? /screen: isReturn \? SCREENS\.POS_RETURN : SCREENS\.POS, action: ACTIONS\.READ/ : /screen: SCREENS\.POS, action: ACTIONS\.READ/;
    assert.match(src, screen, file);
    assert.match(src, /assertCashierDocumentAccess\(session, invoice\)/, file);
  }

  const routeChecks = [
    ['app/api/sell-pos/route.js', /createdByUserId/, /cashierOwnerId/],
    ['app/api/sell-pos/[id]/route.js', /assertCashierDocumentAccess/, /delete doc\.createdByUserId/, /updatedByUserId/],
    ['app/api/sell-pos/[id]/archive/route.js', /assertCashierDocumentAccess/],
    ['app/api/pos-archive/route.js', /cashierOwnerId/, /createdByUserId/],
    ['app/api/pos-archive/[id]/route.js', /assertCashierDocumentAccess/],
    ['app/api/pos-hold/route.js', /cashierOwnershipFilter/, /cashierOwnerId/],
    ['app/api/pos-hold/[id]/route.js', /assertCashierDocumentAccess/],
    ['app/api/reports/pos-credit-note/route.js', /cashierHistoryOwnershipFilter/],
    ['app/api/sell-pos-return/route.js', /cashierHistoryOwnershipFilter/, /assertCashierDocumentAccess/],
    ['app/api/barcode/scan/route.js', /cashierHistoryOwnershipFilter/, /locationId: scope.locationId/],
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
  assert.match(recentSrc, /cashierHistoryOwnershipFilter\(session\)/);
  assert.match(recentSrc, /findInvoices\(\{ \.\.\.historyScope, invoiceNo: exact \}\)/);
  const lookupSrc = fs.readFileSync('app/api/sell-pos-return/lookup/route.js', 'utf8');
  assert.match(lookupSrc, /cashierBarcode/);
  assert.match(lookupSrc, /const scopeFilter = \{\s*\.\.\.cashierOwnershipFilter\(session\)/);
});


test('the same branch and counter produce separate cashier totals and a consolidated admin total', () => {
  const fixtures = [
    { createdByUserId: HSR1_ID, totalAmount: 2500 },
    { createdByUserId: HSR2_ID, totalAmount: 1800 },
    { createdByUserId: HSR1_ID, totalAmount: 3000 },
    { createdByUserId: HSR2_ID, totalAmount: 2200 },
  ].map(invoice => ({ ...invoice, businessId: 'same-business', locationId: 'same-location', counterId: 'same-counter' }));
  const legacy = { ...fixtures[0], createdByUserId: null, totalAmount: 100 };

  for (const [id, role, expectedCount, expectedAmount] of [
    [HSR1_ID, ROLES.CASHIER, 2, 5500],
    [HSR2_ID, ROLES.CASHIER, 2, 4000],
    [HSR1_ID, ROLES.ADMIN, 4, 9500],
    [HSR2_ID, ROLES.SUPER_ADMIN, 4, 9500],
  ]) {
    const filter = cashierOwnershipFilter({ id, role });
    const visible = fixtures.filter(invoice => !filter.createdByUserId || String(filter.createdByUserId) === invoice.createdByUserId);
    assert.equal(visible.length, expectedCount);
    assert.equal(visible.reduce((sum, invoice) => sum + invoice.totalAmount, 0), expectedAmount);
    for (const invoice of visible) assert.equal(assertCashierDocumentAccess({ id, role }, invoice), null);
    if (role === ROLES.CASHIER) {
      assert.equal(assertCashierDocumentAccess({ id, role }, legacy).status, 403);
    } else {
      assert.equal(assertCashierDocumentAccess({ id, role }, legacy), null);
    }
  }
});

test('Cashier register responses omit consolidated sales and derived branch balances', () => {
  assert.deepEqual(cashierRegisterDocument({
    closingBalance: 1600,
    openingBalance: 500,
    expectedBalance: 1200,
    differenceBalance: 400,
    cashSales: 900,
    cashReturns: 200,
  }), { closingBalance: 1600, openingBalance: 500 });
});

test('regular cashier history includes legacy records within both assignments, while HSR history stays owner-only', async () => {
  const businessId = '6b1111111111111111111111';
  const locationId = '6b2222222222222222222222';
  const hsr1 = { id: '6b0b9a92e2a8a1228dcf9398', role: ROLES.CASHIER, name: 'Renamed account' };
  const hsr2 = { id: '6b0b9b2ce2a8a1228dcf9406', role: ROLES.CASHIER };
  const regular = {
    id: HSR1_ID,
    role: ROLES.CASHIER,
    _locationAccess: {
      isRestricted: true,
      allowedBusinessIdSet: new Set([businessId]),
      allowedLocationIdSet: new Set([locationId]),
      locationById: new Map([[locationId, { businessId }]]),
    },
  };
  const invoice = { businessId, locationId, createdByUserId: null };
  assert.deepEqual(cashierHistoryOwnershipFilter(regular), {});
  assert.equal(await assertCashierHistoryAccess(regular, invoice), null);
  assert.equal((await assertCashierHistoryAccess(regular, { ...invoice, locationId: COUNTER_1 })).status, 403);
  assert.equal((await assertCashierHistoryAccess(regular, { ...invoice, businessId: ADMIN_ID })).status, 403);
  assert.equal((await assertCashierHistoryAccess(regular, { ...invoice, locationId: null })).status, 403);
  assert.equal(assertCashierDocumentAccess(regular, invoice).status, 403);
  for (const [owner, other] of [[hsr1, hsr2], [hsr2, hsr1]]) {
    assert.equal(cashierHasBranchHistory(owner), false);
    assert.equal(String(cashierHistoryOwnershipFilter(owner).createdByUserId), owner.id);
    assert.equal(String(cashierHistoryOwnershipFilter(owner, 'processedByUserId').processedByUserId), owner.id);
    assert.equal(await assertCashierHistoryAccess(owner, { ...invoice, createdByUserId: owner.id }), null);
    assert.equal((await assertCashierHistoryAccess(owner, { ...invoice, createdByUserId: other.id })).status, 403);
    assert.equal((await assertCashierHistoryAccess(owner, invoice)).status, 403);
  }
  assert.deepEqual(cashierHistoryOwnershipFilter({ role: ROLES.CASHIER }), { createdByUserId: { $in: [] } });
  assert.equal(await assertCashierHistoryAccess({ role: ROLES.SUPER_ADMIN }, invoice), null);
});

test('regular history follows IST midnight and reports keep existing HSR and admin date bounds', () => {
  const regular = { id: HSR1_ID, role: ROLES.CASHIER };
  const from = '2026-12-17';
  const to = '2026-12-18';
  const bounds = posHistoryDateBounds(regular, from, to);
  assert.equal(bounds.$gte.toISOString(), '2026-12-16T18:30:00.000Z');
  assert.equal(bounds.$lte.toISOString(), '2026-12-18T18:29:59.999Z');
  assert.equal(new Date('2026-12-18T18:29:59.999Z') <= bounds.$lte, true);
  assert.equal(new Date('2026-12-18T18:30:00.000Z') <= bounds.$lte, false);
  for (const session of [{ id: '6b0b9b2ce2a8a1228dcf9406', role: ROLES.CASHIER }, { role: ROLES.ADMIN }]) {
    assert.deepEqual(posHistoryDateBounds(session, from, to, '23:59:59.999'), {
      $gte: new Date(from),
      $lte: new Date(`${to}T23:59:59.999`),
    });
  }
  assert.deepEqual(posHistoryInvoiceSearch(new URLSearchParams({ invoiceNo: 'A.2', search: 'A+' })), [
    { invoiceNo: { $regex: 'A\\+', $options: 'i' } },
    { invoiceNo: { $regex: 'A\\.2', $options: 'i' } },
  ]);
});

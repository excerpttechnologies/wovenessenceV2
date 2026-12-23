import test from 'node:test';
import assert from 'node:assert/strict';
import RolePermission from '../models/RolePermission.js';
import { addCashierSearch, posReturnListFilter, returnDateFilter } from '../lib/posCombinedListing.js';
import { SCREENS } from '../lib/screenPermission.js';
import { returnInvoiceTax } from '../lib/posReturnInvoice.js';
import { schemeToRules } from '../lib/loyalty.js';
import {
  originalSaleLoyalty, returnProgress, returnLoyaltyFor, buildReturnLoyaltyRows,
} from '../lib/posReturnLoyalty.js';

test('return tax summary splits stored GST to paise and keeps explicit IGST separate', () => {
  const report = returnInvoiceTax({ taxableAmount: 4482, taxAmount: 237.11, items: [
    { hsn: '540710', gst: 5, taxableAmount: 4382, taxAmount: 219.11 },
    { hsn: '5208', gst: 18, taxableAmount: 100, taxAmount: 18, igst: 18 },
  ] });
  assert.equal(report.hasIgst, true);
  assert.deepEqual(report.totals, { taxable: 4482, cgst: 109.56, sgst: 109.55, igst: 18, tax: 237.11 });
  assert.equal(report.rows[1].cgst, null);
  assert.equal(report.rows[1].igst, 18);
});

test('return date fallback and cashier search preserve the authorized owner filter', () => {
  const from = new Date('2026-12-01');
  const bounds = returnDateFilter({ $gte: from });
  const filter = { ...bounds, processedByUserId: 'owner' };
  addCashierSearch(filter, 'Someone (HSR)', 'processedByUserId', 'processedBy');
  assert.equal(filter.processedByUserId, 'owner');
  assert.equal(filter.$and[0].processedBy.$regex, 'Someone \\(HSR\\)');
  assert.deepEqual(bounds.$or[1], { date: null, createdAt: { $gte: from } });
});

const BIZ = '600000000000000000000001';
const CUST = '600000000000000000000002';
const INVOICE_ID = '600000000000000000000003';
const RETURN_ID = '600000000000000000000004';
const SCHEME_ID = '600000000000000000000005';
const LOCATION_ID = '600000000000000000000006';

const loyaltyRules = () => schemeToRules({
  _id: SCHEME_ID,
  loyaltyPointName: 'One point per 100',
  purchaseAmountForOnePoint: 100,
  pointsToInr: 1,
  active: 'Yes',
  loyaltyPointsApplicable: 'Yes',
});

const originalInvoice = (extra = {}) => ({
  _id: INVOICE_ID,
  invoiceNo: 'POS-0001',
  businessId: BIZ,
  locationId: LOCATION_ID,
  customerId: CUST,
  items: [{ barcodeNo: 'A1', qty: 1, netAmount: 3885, gst: 5 }],
  loyaltyPointsEarned: 37,
  loyaltySchemeId: SCHEME_ID,
  loyaltySchemeName: 'One point per 100',
  ...extra,
});

test('full return reverses every earned point and restores every redeemed point', () => {
  const invoice = originalInvoice({ loyaltyPointsRedeemed: 50, loyaltyAmount: 50 });
  const original = originalSaleLoyalty(invoice);
  assert.equal(original.taxableBase, 3700);
  assert.equal(original.payableBase, 3650);
  assert.equal(original.earned, 37);
  assert.equal(original.redeemed, 50);

  const progress = returnProgress({
    invoice,
    currentReturn: { items: [{ barcodeNo: 'a1', qty: 1 }], taxableAmount: 3700 },
  });
  assert.equal(progress.fullReturn, true);
  assert.equal(progress.cumReturnTaxable, 3700);

  const rules = loyaltyRules();
  const plan = returnLoyaltyFor({
    original, rules, cumReturnTaxable: progress.cumReturnTaxable, fullReturn: progress.fullReturn,
  });
  assert.equal(plan.pointsReturned, 37);
  assert.equal(plan.pointsRestored, 50);
  assert.equal(plan.restoredAmount, 50);

  // a repeat on the same full return never reverses more than the original
  const again = returnLoyaltyFor({
    original, rules, cumReturnTaxable: progress.cumReturnTaxable, fullReturn: true, priorReversed: 37, priorRestored: 50,
  });
  assert.equal(again.pointsReturned, 0);
  assert.equal(again.pointsRestored, 0);
});

test('partial returns attribute points proportionally and close the gap exactly', () => {
  const invoice = originalInvoice({ loyaltyPointsRedeemed: 50, loyaltyAmount: 50 });
  const original = originalSaleLoyalty(invoice);
  const rules = loyaltyRules();

  const firstProgress = returnProgress({
    invoice,
    currentReturn: { items: [{ barcodeNo: 'A1', qty: 0.5 }], taxableAmount: 1850 },
  });
  assert.equal(firstProgress.fullReturn, false);
  const first = returnLoyaltyFor({
    original, rules, cumReturnTaxable: firstProgress.cumReturnTaxable, fullReturn: firstProgress.fullReturn,
  });
  /* earned base is the paid amount (3700 - 50 redeemed = 3650); half of it
     is 1825, i.e. round(18.25) = 18 points, and the final return closes the
     gap with the remaining 19 */
  assert.equal(first.pointsReturned, 18);
  assert.equal(first.pointsRestored, 25);

  const priorReturns = [{
    items: [{ barcodeNo: 'A1', qty: 0.5 }], taxableAmount: 1850,
    loyaltyPointsReturned: first.pointsReturned, loyaltyPointsRestored: first.pointsRestored,
  }];
  const secondProgress = returnProgress({
    invoice,
    priorReturns,
    currentReturn: { items: [{ barcodeNo: 'A1', qty: 0.5 }], taxableAmount: 1850 },
  });
  assert.equal(secondProgress.fullReturn, true);
  assert.equal(secondProgress.cumReturnTaxable, 3700);
  assert.equal(secondProgress.priorReturnedPoints, 18);
  assert.equal(secondProgress.priorRestoredPoints, 25);

  const second = returnLoyaltyFor({
    original, rules, cumReturnTaxable: secondProgress.cumReturnTaxable, fullReturn: secondProgress.fullReturn,
    priorReversed: secondProgress.priorReturnedPoints, priorRestored: secondProgress.priorRestoredPoints,
  });
  assert.equal(second.pointsReturned, 19);
  assert.equal(second.pointsRestored, 25);
  assert.equal(first.pointsReturned + second.pointsReturned, 37);
  assert.equal(first.pointsRestored + second.pointsRestored, 50);
});

test('loyalty ledger rows carry the return reference and never duplicate a reversal', () => {
  const invoice = originalInvoice({ _id: INVOICE_ID, invoiceNo: 'POS-0001' });
  const credit = { _id: RETURN_ID, invoiceNo: 'PR-0001', businessId: BIZ, locationId: LOCATION_ID };
  const rows = buildReturnLoyaltyRows({
    invoice, credit, pointsReturned: 37, pointsRestored: 50,
    reversedAmount: 3700, restoredAmount: 50,
    schemeId: SCHEME_ID, schemeName: 'One point per 100', createdBy: 'Cashier 1',
  });
  assert.equal(rows.length, 2);
  const reversal = rows.find((row) => row.kind === 'REVERSAL');
  const restore = rows.find((row) => row.kind === 'RESTORE');
  assert.equal(reversal.points, -37);
  assert.equal(reversal.amount, 3700);
  assert.equal(String(reversal.returnId), RETURN_ID);
  assert.equal(reversal.returnNo, 'PR-0001');
  assert.equal(String(reversal.parentInvoiceId), INVOICE_ID);
  assert.equal(reversal.parentInvoiceNo, 'POS-0001');
  assert.equal(restore.points, 50);
  assert.equal(restore.amount, 50);
  assert.equal(restore.expiresAt, null);
  assert.equal(String(restore.returnId), RETURN_ID);

  // nothing moves when neither figure applies, or when there is no customer
  assert.deepEqual(buildReturnLoyaltyRows({ invoice, credit, pointsReturned: 0, pointsRestored: 0 }), []);
  assert.deepEqual(buildReturnLoyaltyRows({ invoice: originalInvoice({ customerId: null }), credit, pointsReturned: 37 }), []);
  // only the restore row when no points were earned on the sale
  const restoreOnly = buildReturnLoyaltyRows({ invoice, credit, pointsReturned: 0, pointsRestored: 5, restoredAmount: 5 });
  assert.equal(restoreOnly.length, 1);
  assert.equal(restoreOnly[0].kind, 'RESTORE');
});

test('combined returns retain separate HSR ownership and require download permission for export', async (t) => {
  const business = '600000000000000000000001';
  const location = '600000000000000000000002';
  const scope = { businessIds: [business], locationFilter: location };
  const locationAccess = { isRestricted: true, allowedBusinessIdSet: new Set([business]) };
  t.mock.method(RolePermission, 'findOne', () => ({
    select: () => ({ lean: async () => ({ permissions: { [SCREENS.POS_RETURN]: ['read'] } }) }),
  }));
  for (const id of ['6b0b9a92e2a8a1228dcf9398', '6b0b9b2ce2a8a1228dcf9406']) {
    const session = { id, role: 'Cashier', _locationAccess: locationAccess };
    const args = { session, scope, invoiceSearch: [] };
    const match = await posReturnListFilter({ ...args, params: new URLSearchParams() });
    assert.equal(String(match.processedByUserId), id);
    assert.equal(String(match.businessId), business);
    assert.equal(String(match.locationId), location);
    assert.equal(await posReturnListFilter({ ...args, params: new URLSearchParams('export=1') }), null);
  }
});

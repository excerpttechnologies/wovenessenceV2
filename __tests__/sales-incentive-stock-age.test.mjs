import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import { BarcodeLabel } from '../lib/barcodeLabel.js';
import { barcodeKey } from '../lib/barcodeValue.js';
import Grc from '../models/Grc.js';
import PosInvoice from '../models/PosInvoice.js';
import PosReturn from '../models/PosReturn.js';
import SalesIncentive from '../models/SalesIncentive.js';
import SalesIncentiveScheme from '../models/SalesIncentiveScheme.js';
import StockMovement from '../models/StockMovement.js';
import { buildReceiverBarcodeDoc } from '../lib/icStock.js';
import { calendarAgeDays, resolveAgeDays } from '../lib/stockAge.js';
import { matchingStockAgeSlab, schemeLookupTime, stockAgeAtSale, validateStockAgeSlabs } from '../lib/salesIncentiveAge.js';
import { loadIncentiveStockDates } from '../lib/salesIncentiveStock.js';
import { loadSaleIncentiveScheme, originalIncentiveSnapshots, snapshotIncentiveSale } from '../lib/salesIncentiveBilling.js';
import { legacyIncentiveForSale, originalIncentiveQty, reverseIncentiveSnapshots, saleIncentiveSnapshot } from '../lib/salesIncentiveCalculation.js';

const rawSlabs = [
  { minAge: 0, maxAge: 30, incentivePercentage: 1 },
  { minAge: 31, maxAge: 90, incentivePercentage: 2 },
  { minAge: 91, maxAge: 180, incentivePercentage: 3 },
  { minAge: 181, maxAge: 365, incentivePercentage: 5 },
  { minAge: 366, noMaximumStockAge: true, incentivePercentage: 8 },
];
const stockAgeSlabs = validateStockAgeSlabs(rawSlabs);
const saleDate = '2027-01-02';
const issuedAt = new Date('2027-01-02T09:00:00Z');
const company = String(new Types.ObjectId());
const branch = String(new Types.ObjectId());
const otherBranch = String(new Types.ObjectId());
const otherCompany = String(new Types.ObjectId());
const bill = { businessId: company, locationId: branch, date: saleDate, salesPersonId: 'default-person', createdAt: issuedAt };
const scheme = { _id: 'scheme-v1', stockAgeSlabs, businessId: company, locationId: branch, revision: 1, publishedAt: new Date('2026-12-01') };

function query(result) {
  return { select() { return this; }, session() { return this; }, sort() { return this; }, async lean() { return result; } };
}

function mockSchemes(t, versions) {
  t.mock.method(SalesIncentiveScheme, 'findOne', (filter) => query(versions
    .filter((row) => row.businessId === filter.businessId && row.locationId === filter.locationId && row.publishedAt <= filter.publishedAt.$lte)
    .sort((a, b) => b.revision - a.revision)[0]));
}

test('IST calendar ages and inclusive slab boundaries, including today, 365 and 366', () => {
  const boundaries = [
    ['2027-01-02', 0, 1], ['2026-12-03', 30, 1], ['2026-12-02', 31, 2], ['2026-10-04', 90, 2],
    ['2026-10-03', 91, 3], ['2026-01-02', 365, 5], ['2026-01-01', 366, 8], ['2025-12-01', 397, 8],
  ];
  for (const [date, age, percent] of boundaries) {
    assert.equal(stockAgeAtSale(date, saleDate).stockAge, age);
    assert.equal(calendarAgeDays(date, saleDate), age);
    assert.equal(matchingStockAgeSlab(stockAgeSlabs, age).incentivePercentage, percent);
  }
  assert.equal(matchingStockAgeSlab(stockAgeSlabs.slice(0, 1), 31), null);
  assert.equal(stockAgeAtSale('2026-12-31T20:30:00Z', '2027-01-01T18:29:59Z').stockAge, 0);
  assert.equal(stockAgeAtSale('2026-12-31T20:30:00Z', '2027-01-01T18:30:00Z').stockAge, 1);
  assert.equal(stockAgeAtSale('2024-02-28', '2024-03-01').stockAge, 2);
  assert.equal(stockAgeAtSale('2024-02-29', '2025-02-28').stockAge, 365);
});

test('invalid, missing, future and impossible ageing dates are flagged and do not match a slab', () => {
  const samples = [[null, 'missing-stock-date'], ['invalid', 'invalid-stock-date'], ['2027-02-29', 'invalid-stock-date'],
    ['2027-01-03', 'stock-date-after-sale']];
  for (const [stockDate, issue] of samples) {
    assert.deepEqual(stockAgeAtSale(stockDate, saleDate), { stockAge: null, issue });
    const saved = saleIncentiveSnapshot({ bill, line: { barcodeNo: 'A', qty: 1, netAmount: 100 }, stockDate, scheme });
    assert.equal(saved.slab, null);
    assert.equal(saved.percentage, 0);
    assert.equal(saved.amount, 0);
    assert.equal(saved.issue, issue);
  }
});

test('slab validation accepts gaps and rejects overlap, duplicate open bounds and invalid inputs', () => {
  assert.deepEqual(validateStockAgeSlabs([rawSlabs[4], rawSlabs[0]]).map((row) => row.maxAge), [30, null]);
  for (const row of [{ minAge: -1 }, { minAge: 0.5 }, { maxAge: -1 }, { maxAge: null }, { maxAge: 4.5 },
    { incentivePercentage: 0 }, { incentivePercentage: 100.01 }, { incentivePercentage: 0.001 }]) {
    assert.throws(() => validateStockAgeSlabs([{ ...rawSlabs[0], ...row }]));
  }
  assert.throws(() => validateStockAgeSlabs([rawSlabs[0], { ...rawSlabs[1], minAge: 30 }]), /overlap/);
  assert.throws(() => validateStockAgeSlabs([rawSlabs[4], { ...rawSlabs[4], minAge: 400 }]), /overlap/);
  assert.throws(() => validateStockAgeSlabs([{ ...rawSlabs[3], maxAge: 180 }]), /at least/);
});

test('resolved stock date follows a transfer and uses the corrected date or original GRC', async (t) => {
  const root = { _id: new Types.ObjectId(), businessId: company, stockDate: new Date('2026-01-02'),
    createdAt: new Date('2026-03-04'), grcNo: 'GR-1' };
  const moved = { ...buildReceiverBarcodeDoc({ src: root, challan: { _id: new Types.ObjectId(), toBusinessId: otherCompany,
    toLocationId: otherBranch }, qty: 1, now: issuedAt }), _id: new Types.ObjectId(), stockDate: null };
  const receiptStock = { _id: new Types.ObjectId(), stockDate: null, createdAt: new Date('2026-12-03'), businessId: company };
  const receiptId = new Types.ObjectId();
  const broken = { ...moved, _id: new Types.ObjectId(), grcNo: '', sourceBarcodeId: String(new Types.ObjectId()) };
  t.mock.method(BarcodeLabel, 'find', (filter) => query(filter._id.$in.includes(String(root._id)) ? [root] : []));
  t.mock.method(StockMovement, 'find', () => query([{ barcodeId: receiptStock._id, refId: receiptId }]));
  t.mock.method(Grc, 'find', () => query([{ _id: receiptId, businessId: company, grcDate: new Date('2026-12-02') }]));

  const dates = await loadIncentiveStockDates([moved, receiptStock, broken]);
  assert.equal(dates.get(String(moved._id)), root.stockDate);
  assert.equal(stockAgeAtSale(dates.get(String(moved._id)), saleDate).stockAge, 365);
  assert.equal(resolveAgeDays(root, saleDate), 365);
  assert.equal(stockAgeAtSale(dates.get(String(receiptStock._id)), saleDate).stockAge, 31);
  assert.equal(dates.get(String(broken._id)), null);
  assert.equal(moved.createdAt, issuedAt);
});

test('scheme lookup honors the sale day, location, company and validity boundaries', async (t) => {
  const changed = { ...scheme, _id: 'v2', revision: 2, publishedAt: new Date('2027-01-02T03:00:00Z'), validTo: saleDate };
  const companyWide = { ...scheme, _id: 'company-wide', locationId: '' };
  mockSchemes(t, [scheme, changed, companyWide]);
  assert.equal((await loadSaleIncentiveScheme(bill, issuedAt))._id, 'v2');
  assert.equal((await loadSaleIncentiveScheme({ ...bill, date: '2027-01-01' }, issuedAt))._id, 'scheme-v1');
  assert.equal((await loadSaleIncentiveScheme({ ...bill, date: '2027-01-03' }, issuedAt))._id, 'company-wide');
  assert.equal((await loadSaleIncentiveScheme({ ...bill, locationId: otherBranch }, issuedAt))._id, 'company-wide');
  assert.equal(await loadSaleIncentiveScheme({ ...bill, businessId: otherCompany }, issuedAt), null);
  assert.equal(await loadSaleIncentiveScheme({ ...bill, date: '2026-11-30' }, issuedAt), null);
  assert.equal(schemeLookupTime('2027-01-01', issuedAt).toISOString(), '2027-01-01T18:29:59.999Z');
});

test('checkout applies line-specific slabs and only reverses original incentives for an exchange', async (t) => {
  mockSchemes(t, [scheme]);
  t.mock.method(SalesIncentive, 'find', () => query([]));
  const input = [
    ['11A1001', '2026-12-08', 1, 5250, 50, 'salesperson-a'],
    ['11A1002', '2026-09-04', 1.25, 3150, 90, 'salesperson-b'],
    ['11A1003', '2025-11-28', 1, 10500, 800, ''],
  ];
  const lines = input.map(([barcodeNo, , qty, netAmount, , salesPerson]) => ({ barcodeNo, qty, netAmount, salesPerson, gst: 5, incentive: 100000 }));
  const units = new Map(input.map(([barcode, stockDate]) => [barcodeKey(barcode), { _id: new Types.ObjectId(), stockDate }]));
  const saved = await snapshotIncentiveSale(bill, lines, units, new Map(), issuedAt);
  assert.deepEqual(saved.map((line) => line.amount), [50, 90, 800]);
  assert.deepEqual(saved.map((line) => line.stockAge), [25, 120, 400]);
  assert.deepEqual(saved.map((line) => line.salesPersonId), ['salesperson-a', 'salesperson-b', 'default-person']);
  assert.equal(saved.reduce((total, line) => total + line.amount, 0), 940);
  assert.equal(saved[1].eligibleAmount, 3000);
  const original = { ...bill, items: lines, incentiveSnapshots: saved };
  assert.equal(originalIncentiveSnapshots(original, new Map()), saved);
  const credit = reverseIncentiveSnapshots(saved, lines[1].barcodeNo, 1.25, 0.5, 0)[0];
  assert.equal(credit.amount, 36);
  assert.equal(credit.salesPersonId, lines[1].salesPerson);
  assert.equal(credit.percentage, 3);
  assert.equal(reverseIncentiveSnapshots(saved, lines[1].barcodeNo, 1.25, 0.75, 0.5)[0].amount, 54);
  assert.deepEqual(reverseIncentiveSnapshots(saved, lines[1].barcodeNo, 1.25, 0.75, 1.25), []);
  assert.equal(originalIncentiveQty(original, saved, lines[1].barcodeNo, 2), 1.25);
  const replacement = await snapshotIncentiveSale({ ...bill, date: '2027-02-01' }, [lines[0]], units, new Map(), new Date('2027-02-01T08:00:00Z'));
  assert.equal(replacement[0].percentage, 2);
  assert.equal(saved[0].percentage, 1);
});

test('batch stock taken from two ageing rows keeps separate rates and rounds a split at the original line rate', async (t) => {
  mockSchemes(t, [scheme]);
  t.mock.method(SalesIncentive, 'find', () => query([]));
  const first = { _id: new Types.ObjectId(), stockDate: '2027-01-02' };
  const second = { _id: new Types.ObjectId(), stockDate: '2026-12-02' };
  const line = { barcodeNo: '10A0001', netAmount: 100, qty: 2 };
  const units = new Map([[barcodeKey(line.barcodeNo), first]]);
  const allocations = () => new Map([[String(first._id), [{ unit: first, qty: 1 }, { unit: second, qty: 1 }]]]);
  const different = await snapshotIncentiveSale(bill, [line], units, allocations(), issuedAt);
  assert.deepEqual(different.map((row) => [row.percentage, row.amount, row.qty]), [[1, 0.5, 1], [2, 1, 1]]);
  second.stockDate = first.stockDate;
  const same = await snapshotIncentiveSale(bill, [{ ...line, netAmount: 0.5 }], units, allocations(), issuedAt);
  assert.equal(same.reduce((total, row) => total + row.amount, 0), 0.01);
});

test('legacy report verifies unchanged rules and marks edited or ambiguous incentive evidence', () => {
  const line = { barcodeNo: '12A1234', qty: 1.5, gst: 5, netAmount: 105, incentive: 2 };
  const rule = { _id: 'legacy', type: 'percent', amount: 2, createdAt: new Date('2026-12-01'), updatedAt: new Date('2026-12-01') };
  const rules = (items) => new Map([[`${company}|${barcodeKey(line.barcodeNo)}`, items]]);
  assert.equal(legacyIncentiveForSale(bill, line, rules([rule])).amount, 2);
  const edited = { ...rule, amount: 3, updatedAt: new Date('2027-01-03') };
  for (const records of [[edited], [rule, edited], []]) {
    const row = legacyIncentiveForSale(bill, line, rules(records));
    assert.equal(row.amount, null);
    assert.equal(row.issue, 'unresolved-legacy-incentive');
  }
  const fixed = { ...rule, type: 'amount' };
  assert.equal(legacyIncentiveForSale(bill, line, rules([fixed])).amount, 3);
  assert.equal(new PosInvoice().incentiveSnapshots, undefined);
  assert.equal(new PosReturn().incentiveSnapshots, undefined);
});

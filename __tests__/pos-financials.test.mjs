import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import PosInvoice from '../models/PosInvoice.js';
import PosReturn from '../models/PosReturn.js';
import { activePosTransaction, createPosFinancialSummary, exchangeAmounts, proratedReturnValue, refundableCredit, settlePosRefund } from '../lib/posFinancials.js';
import { combinedPosPage, returnDateFilter, summarizePosTransactions } from '../lib/posCombinedListing.js';
import { openSaleQtyForBarcode, soldReturnLines } from '../lib/posReturn.js';
import { istDateRange } from '../lib/stockAge.js';
import { printTable, toXlsHtml } from '../lib/format.js';

const pc = qty => ({ qty, uom: 'PCS' });
const mtr = qty => ({ qty, uom: 'MTR' });
const original = { transactionType: 'SALE', totalAmount: 5000, paid: 5000, billingType: 'UPI', items: [pc(2), mtr(4)] };

test('cash refund reduces the cash bucket without reversing the original UPI tender', () => {
  const summary = createPosFinancialSummary();
  summary.sale(original);
  summary.returnNote({ totalAmount: 2000, refundAmount: 2000, refundMode: 'Cash', items: [pc(1), mtr(0.125)] });
  const result = summary.result();
  assert.equal(result.grossSales, 5000);
  assert.equal(result.totalReturns, 2000);
  assert.equal(result.netSales, 3000);
  assert.equal(result.grossCollected, 5000);
  assert.equal(result.netCollected, 3000);
  assert.equal(result.cashCollection, -2000);
  assert.equal(result.upiCollection, 5000);
  assert.equal(result.netPcsSold, 1);
  assert.equal(result.netMtrSold, 3.875);
});

test('split receipts and partial refunds reconcile in paise across several return notes', () => {
  const summary = createPosFinancialSummary();
  summary.sale({ totalAmount: 58.7, payments: [
    { method: 'UPI/Card', amount: '30.10' },
    { method: 'Bank Deposit', amount: 20.25 },
    { method: 'Cash', amount: 9.35 },
  ], items: [mtr(3)] });
  const refund = settlePosRefund(19.57, { mode: 'Split', payments: [{ method: 'Cash', amount: 4.02 }, { method: 'UPI', amount: 6.03 }] });
  summary.returnNote({ ...refund, totalAmount: 19.57, items: [mtr(1)] });
  summary.returnNote({ totalAmount: 19.56, refundMode: 'UPI', refundAmount: 19.56, items: [mtr(1)] });
  const result = summary.result();
  assert.equal(result.totalReturnTransactions, 2);
  assert.equal(result.netSales, 19.57);
  assert.equal(result.netCollected, 29.09);
  assert.deepEqual(result.paidBy, [
    { label: 'Cash', amount: 4.33 }, { label: 'UPI', amount: 4.51 }, { label: 'Bank', amount: 20.25 },
  ]);
  assert.equal(result.netMtrSold, 1);
  assert.throws(() => settlePosRefund(19.57, { amount: '19.58' }), /cannot exceed/);
  assert.throws(() => settlePosRefund(19.57, { amount: '-1' }), /valid refund/);
});

for (const [replacement, credit, cash, expected] of [
  [3000, 2000, true, 1000],
  [2000, 2000, true, 0],
  [2000, 3000, true, -1000],
  [2000, 3000, false, -1000],
]) {
  test(`exchange replacement ${replacement}, returned ${credit}, ${cash ? 'cash' : 'customer credit'} settlement`, () => {
    const settle = exchangeAmounts(replacement, credit);
    assert.equal(settle.difference, expected);
    const refund = settlePosRefund(settle.refundDue, { mode: cash ? 'Cash' : 'Customer Credit' });
    const summary = createPosFinancialSummary();
    summary.sale(original);
    summary.sale({
      transactionType: 'EXCHANGE', grossAmount: settle.replacementAmount, settlementAmount: settle.settlementDue,
      totalAmount: settle.difference, items: [{ ...pc(1), isReturn: true }, mtr(2.5)],
      payments: [{ method: 'Cash', amount: Math.max(0, settle.settlementDue) }, { method: 'Exchange Credit', amount: credit }],
    });
    summary.returnNote({ ...refund, totalAmount: credit, items: [pc(1)] });
    const result = summary.result();
    assert.equal(result.totalSalesInvoices, 2);
    assert.equal(result.totalExchangeTransactions, 1);
    assert.equal(result.totalReturnTransactions, 1);
    assert.equal(result.netSales, original.totalAmount + expected);
    assert.equal(result.netCollected, original.paid + (cash ? expected : 0));
    assert.equal(result.netPcsSold, 1);
    assert.equal(result.netMtrSold, 6.5);
    if (!cash) assert.equal(refundableCredit(refund), 1000);
  });
}

test('historical exchange credit is not cash and signed legacy refund rows are counted once', () => {
  const date = new Date('2026-12-21T05:00Z');
  const negativePayment = { transactionType: 'EXCHANGE', grossAmount: 2000, settlementAmount: -1000, date,
    payments: [{ method: 'Cash', amount: '-1000' }] };
  for (const refundMode of ['Exchange Credit', 'Cash']) {
    const summary = createPosFinancialSummary();
    const note = { totalAmount: 3000, refundAmount: 1000, refundMode, date };
    summary.sale({ ...negativePayment, linkedReturn: note });
    summary.returnNote(note);
    assert.equal(summary.result().actualRefundedAmount, 1000);
    assert.equal(summary.result().netSales, -1000);
  }
  assert.equal(refundableCredit({ totalAmount: 3000, refundAmount: 3000, refundMode: 'Cash' }), 0);
  assert.equal(exchangeAmounts(4000, 3000, 1000).settlementDue, 3000);
});

test('full return and repeated partial metres use saved pricing and reconcile the original round-off', () => {
  const sale = { roundOff: 0.30, items: [
    { barcodeNo: 'MTR1', qty: 1, netAmount: 3.5, rsp: 4, gst: 5 },
    { barcodeNo: 'MTR1', qty: 2, netAmount: 6.2, rsp: 4, gst: 5 },
  ] };
  const [line] = soldReturnLines(sale);
  assert.equal(line.qty, 3);
  assert.equal(line.netAmount, 9.7);
  assert.equal(line.creditValue, 10);
  assert.deepEqual([0, 1, 2].map(prior => proratedReturnValue(line.creditValue, 3, 1, prior)), [3.33, 3.34, 3.33]);
  const notes = [{ items: [{ barcodeNo: 'MTR1', qty: 2 }] }];
  assert.equal(openSaleQtyForBarcode(sale, 'MTR1', [], notes).availableQty, 1);
  const summary = createPosFinancialSummary();
  summary.sale({ totalAmount: 10, paid: 10, billingType: 'Cash', items: [mtr(3)] });
  summary.returnNote({ totalAmount: 10, refundMode: 'Cash', refundAmount: 10, items: [mtr(3)] });
  assert.equal(summary.result().netSales, 0);
  assert.equal(summary.result().netCollected, 0);
  assert.equal(summary.result().netMtrSold, 0);
});

test('all matching sales and returns are streamed in scope with IST dates and finalized status', async t => {
  const locationId = new Types.ObjectId();
  const { start, end } = istDateRange('2026-04-01', '2026-04-01');
  assert.equal(start.toISOString(), '2026-03-31T18:30:00.000Z');
  assert.equal(end.toISOString(), '2026-04-01T18:29:59.999Z');
  const bounds = returnDateFilter({ $gte: start, $lte: end });
  const scope = { locationId, finYear: '2026-2027', ...bounds, ...activePosTransaction };
  assert.match('Cancelled', scope.paymentStatus.$not);
  assert.match('DRAFT', scope.status.$not);
  t.mock.method(PosInvoice, 'aggregate', ([{ $match }]) => {
    assert.deepEqual($match, scope);
    return { cursor: () => [] };
  });
  t.mock.method(PosReturn, 'find', filter => {
    assert.deepEqual(filter, scope);
    return { select: () => ({ lean: () => ({ cursor: () => [
      { parentInvoice: 'prior-day-and-year', totalAmount: 2000, refundAmount: 2000, refundMode: 'UPI', items: [pc(1)] },
    ] }) }) };
  });
  const result = await summarizePosTransactions(scope, scope);
  assert.equal(result.totalSalesInvoices, 0);
  assert.equal(result.netSales, -2000);
  assert.equal(result.upiCollection, -2000);
  assert.equal(result.netPcsSold, -1);
});

test('paging suppresses linked returns only inside the same filtered list, and exports signed period amounts', () => {
  const selected = new Types.ObjectId();
  const filter = { locationId: new Types.ObjectId(), finYear: '2026-2027', ...activePosTransaction };
  const params = new URLSearchParams({ export: '1', selectedTransaction: String(selected) });
  const pipeline = combinedPosPage(filter, filter, params, 1, 50);
  const union = pipeline.find(stage => stage.$unionWith).$unionWith.pipeline;
  const lookup = union.find(stage => stage.$lookup).$lookup;
  assert.equal(lookup.localField, 'exchangeInvoiceId');
  assert.deepEqual(lookup.pipeline[0].$match, filter);
  assert.ok(pipeline.findIndex(stage => stage.$unionWith) < pipeline.findIndex(stage => stage.$match?._id));
  assert.equal(String(pipeline.find(stage => stage.$match?._id).$match._id), String(selected));
  const header = ['Transaction Type', 'Amount', 'Net in Period'];
  const rows = [['RETURN', '-2000.00', '-2000.00'], ['EXCHANGE', '1000.00', '3000.00']];
  const html = toXlsHtml('POS', header, rows, [1, 2]);
  assert.match(html, /<td>-2000\.00<\/td>/);
  let pdfHtml;
  let printed = false;
  printTable('POS', header, rows, { document: { write: value => { pdfHtml = value; }, close() {} }, print() { printed = true; } });
  assert.ok(printed);
  assert.match(pdfHtml, /<td>3000\.00<\/td>/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  lineTaxSplit, invoiceBarcodeStats, returnedQtyForBarcode, computeMovementProfits,
} from '../lib/barcodeProfitMath.js';

const near = (actual, expected, eps = 0.005) =>
  assert.ok(Math.abs(actual - expected) < eps, `expected ${expected}, got ${actual}`);

const invoice = (id, items) => ({ _id: id, invoiceNo: 'T/' + id, items });

test('GST is backed out of the stored GST-inclusive line netAmount', () => {
  const stored = lineTaxSplit({ barcodeNo: 'X1', qty: 1, netAmount: 1575, taxableAmount: 1500, taxAmount: 75, gst: 5 });
  assert.deepEqual(stored, { qty: 1, net: 1575, tax: 75, taxable: 1500 });

  const backedOut = lineTaxSplit({ barcodeNo: 'X1', qty: 1, netAmount: 1050, gst: 5 });
  assert.equal(backedOut.taxable, 1000);
  near(backedOut.tax, 50);

  const partial = lineTaxSplit({ barcodeNo: 'PA8756', qty: 0.85, rsp: 290, rate: 290, gst: 5, netAmount: 246.5, isReturn: false });
  near(partial.taxable, 234.76);
});

test('invoiceBarcodeStats aggregates only matching non-return lines', () => {
  const stats = invoiceBarcodeStats([
    { barcodeNo: 'X1', qty: 1, netAmount: 1575, taxableAmount: 1500, taxAmount: 75 },
    { barcodeNo: 'X1', qty: 0.5, netAmount: 525, taxableAmount: 500, taxAmount: 25 },
    { barcodeNo: 'Y2', qty: 1, netAmount: 1050, taxableAmount: 1000, taxAmount: 50 },
    { barcodeNo: 'X1', qty: 1, isReturn: true, netAmount: 1575 },
  ], 'X1');
  assert.deepEqual(stats, { qty: 1.5, net: 2100, tax: 100, taxable: 2000 });
  assert.equal(returnedQtyForBarcode([{ barcodeNo: 'x1', qty: -0.4 }, { barcodeNo: 'X1', qty: 0.2 }], 'X1'), 0.6);
});

test('purchase cost 1056, net selling excluding GST 1500 -> profit 444', () => {
  const inv = invoice('inv1', [{ barcodeNo: 'EX1', qty: 1, netAmount: 1575, taxableAmount: 1500, taxAmount: 75 }]);
  const res = computeMovementProfits({
    movements: [
      { type: 'GRC_IN', qty: 1, barcodeId: 'b1', barcodeNo: 'EX1' },
      { type: 'TRANSFER_OUT', qty: -1, barcodeId: 'b1', barcodeNo: 'EX1' },
      { type: 'POS_OUT', qty: -1, barcodeId: 'b1', barcodeNo: 'EX1', refModel: 'posInvoice', refId: 'inv1' },
    ],
    code: 'EX1',
    costByBarcodeId: new Map([['b1', 1056]]),
    invoicesById: new Map([['inv1', inv]]),
  });
  assert.equal(res.rows[0].status, 'not_sale');
  assert.equal(res.rows[1].status, 'not_sale');
  assert.equal(res.rows[2].status, 'ok');
  assert.equal(res.rows[2].profit, 444);
  assert.equal(res.summary.totalProfit, 444);
  assert.equal(res.summary.incomplete, false);
});

test('loss, zero profit, missing cost, excluded and duplicate movements', () => {
  const base = { type: 'POS_OUT', qty: -1, barcodeId: 'b1', barcodeNo: 'Z1', refModel: 'posInvoice', refId: 'i' };
  const run = (opts = {}) => computeMovementProfits({
    movements: opts.movements || [base],
    code: 'Z1',
    costByBarcodeId: opts.cost ?? new Map([['b1', 1000]]),
    invoicesById: opts.invoices ?? new Map([['i', invoice('i', [{ barcodeNo: 'Z1', qty: 1, netAmount: 1050, taxableAmount: 1000, taxAmount: 50 }])]]),
  });

  assert.equal(run({ cost: new Map([['b1', 1200]]) }).rows[0].profit, -200);

  const zero = run();
  assert.equal(zero.rows[0].profit, 0);
  assert.equal(zero.rows[0].status, 'ok');

  const missing = run({ cost: new Map() });
  assert.equal(missing.rows[0].status, 'missing_cost');
  assert.equal(missing.summary.incomplete, true);
  assert.equal(missing.summary.missingCostCount, 1);

  const excluded = run({ invoices: new Map() });
  assert.equal(excluded.rows[0].status, 'excluded');
  assert.equal(excluded.summary.incomplete, false);

  const dup = run({ movements: [base, { ...base }] });
  assert.equal(dup.rows[0].profit, 0);
  assert.equal(dup.rows[1].status, 'duplicate');
  assert.equal(dup.summary.includedCount, 1);
  assert.equal(dup.summary.totalProfit, 0);
});

test('partial MTR sale at a discount uses the stored discounted netAmount and proportional cost', () => {
  const discounted = invoice('d', [{
    barcodeNo: 'D1', qty: 0.4, rate: 1880, discountPct: 2.5266, discountAmt: 19, netAmount: 733, gst: 5,
  }]);
  const res = computeMovementProfits({
    movements: [{ type: 'POS_OUT', qty: -0.4, barcodeId: 'b9', barcodeNo: 'D1', refModel: 'posInvoice', refId: 'd' }],
    code: 'D1',
    costByBarcodeId: new Map([['b9', 1150]]),
    invoicesById: new Map([['d', discounted]]),
  });
  // taxable 733 - 733 / 1.05 = 698.10 ; cogs 1150 * 0.4 = 460 -> 238.10
  near(res.rows[0].profit, 238.1);
});

test('POS returns reverse the original invoice profit (full, partial and edit reversal)', () => {
  const inv = invoice('invR', [{ barcodeNo: 'R1', qty: 1, netAmount: 1575, taxableAmount: 1500, taxAmount: 75 }]);
  const posRet = {
    _id: 'pr1', invoiceNo: 'PR/1', parentInvoiceId: 'invR', parentInvoice: 'P/1',
    items: [{ barcodeNo: 'R1', qty: 1, netAmount: 1575, taxableAmount: 1500, taxAmount: 75 }],
  };
  const sale = { type: 'POS_OUT', qty: -1, barcodeId: 'b1', barcodeNo: 'R1', refModel: 'posInvoice', refId: 'invR' };

  const full = computeMovementProfits({
    movements: [sale, { type: 'POS_RETURN_IN', qty: 1, barcodeId: 'b1', barcodeNo: 'R1', refModel: 'posReturn', refId: 'pr1' }],
    code: 'R1', costByBarcodeId: new Map([['b1', 1056]]),
    invoicesById: new Map([['invR', inv]]), returnsById: new Map([['pr1', posRet]]),
  });
  assert.equal(full.rows[0].profit, 444);
  assert.equal(full.rows[1].profit, -444);
  assert.equal(full.summary.salesProfit, 444);
  assert.equal(full.summary.returnProfit, -444);
  assert.equal(full.summary.totalProfit, 0);

  const partialRet = { ...posRet, items: [{ barcodeNo: 'R1', qty: 0.4, netAmount: 630, taxableAmount: 600, taxAmount: 30 }] };
  const partial = computeMovementProfits({
    movements: [sale, { type: 'POS_RETURN_IN', qty: 0.4, barcodeId: 'b1', barcodeNo: 'R1', refModel: 'posReturn', refId: 'pr1' }],
    code: 'R1', costByBarcodeId: new Map([['b1', 1056]]),
    invoicesById: new Map([['invR', inv]]), returnsById: new Map([['pr1', partialRet]]),
  });
  near(partial.rows[1].profit, -177.6);
  near(partial.summary.totalProfit, 266.4);

  /* POS edit / delete reversals post POS_RETURN_IN against the invoice id */
  const editReversal = computeMovementProfits({
    movements: [sale, { type: 'POS_RETURN_IN', qty: 0.5, barcodeId: 'b1', barcodeNo: 'R1', refModel: 'posInvoice', refId: 'invR' }],
    code: 'R1', costByBarcodeId: new Map([['b1', 1056]]),
    invoicesById: new Map([['invR', inv]]),
  });
  near(editReversal.rows[1].profit, -222);
  near(editReversal.summary.totalProfit, 222);
});

test('inter-store billing shows the selling store profit share on Stock Sent only', () => {
  const inv = {
    _id: 'si1', invoiceNo: 'TFW/26/0210', profitSharingPercent: 25,
    items: [{
      barcodeNo: '12A1019', barcodeId: 'src1', qty: 1, unitRate: 1056, lineProfitShare: 156,
      profitSharing: { netCost: 900, sharePct: 25, profitShare: 155.95, transferRate: 1056 },
    }],
  };
  const res = computeMovementProfits({
    movements: [
      { type: 'GRC_IN', qty: 1, barcodeId: 'src1', barcodeNo: '12A1019' },
      { type: 'TRANSFER_OUT', qty: -1, barcodeId: 'src1', barcodeNo: '12A1019', refModel: 'storeSalesInvoice', refId: 'si1' },
      { type: 'TRANSFER_IN', qty: 1, barcodeId: 'dest1', barcodeNo: '12A1019', refModel: 'storeSalesInvoice', refId: 'si1' },
    ],
    code: '12A1019',
    storeInvoicesById: new Map([['si1', inv]]),
  });
  assert.equal(res.rows[0].status, 'not_sale');
  assert.equal(res.rows[1].status, 'ok');
  assert.equal(res.rows[1].profit, 156);
  assert.equal(res.rows[2].status, 'not_sale');
  assert.equal(res.summary.totalProfit, 156);
  assert.equal(res.summary.salesProfit, 156);
  assert.equal(res.summary.incomplete, false);

  /* A split movement takes the line's share proportionally. */
  const split = computeMovementProfits({
    movements: [
      { type: 'TRANSFER_OUT', qty: -5.7, barcodeId: 'src2', barcodeNo: 'M1', refModel: 'storeSalesInvoice', refId: 'si2' },
    ],
    code: 'M1',
    storeInvoicesById: new Map([['si2', {
      _id: 'si2', profitSharingPercent: 40,
      items: [{ barcodeNo: 'M1', barcodeId: 'src2', qty: 11.4, lineProfitShare: 900.6 }],
    }]]),
  });
  near(split.rows[0].profit, 450.3);
});

test('inter-store plain transfer, cancelled invoice and missing share line', () => {
  const movement = { type: 'TRANSFER_OUT', qty: -1, barcodeId: 'src1', barcodeNo: 'P1' };
  const res = computeMovementProfits({
    movements: [
      { ...movement, refModel: 'icDeliveryChallan', refId: 'd1' },
      { ...movement, refModel: 'stockTransfer', refId: 't1' },
      { ...movement, refModel: 'storeSalesInvoice', refId: 'cancelled' },
      { ...movement, refModel: 'storeSalesInvoice', refId: 'plain' },
      { ...movement, refModel: 'storeSalesInvoice', refId: 'sharedNoLine' },
    ],
    code: 'P1',
    storeInvoicesById: new Map([
      ['plain', { _id: 'plain', profitSharingPercent: null, items: [{ barcodeNo: 'P1', barcodeId: 'src1', qty: 1 }] }],
      ['sharedNoLine', { _id: 'sharedNoLine', profitSharingPercent: 25, items: [{ barcodeNo: 'OTHER', barcodeId: 'src9', qty: 1, lineProfitShare: 10 }] }],
    ]),
  });
  assert.equal(res.rows[0].status, 'not_sale');
  assert.equal(res.rows[1].status, 'not_sale');
  assert.equal(res.rows[2].status, 'excluded');
  assert.equal(res.rows[3].status, 'not_sale');
  assert.equal(res.rows[4].status, 'missing_data');
  assert.equal(res.summary.totalProfit, 0);
  assert.equal(res.summary.incomplete, true);
});

test('inter-store sales return reverses the profit share at the selling store', () => {
  const inv = {
    _id: 'si3', profitSharingPercent: 25,
    items: [{ barcodeNo: '12A1019', barcodeId: 'src1', qty: 1, lineProfitShare: 156 }],
  };
  const sale = { type: 'TRANSFER_OUT', qty: -1, barcodeId: 'src1', barcodeNo: '12A1019', refModel: 'storeSalesInvoice', refId: 'si3' };
  const ret = { _id: 'sr1', salesInvoiceId: 'si3', items: [{ barcodeNo: '12A1019', qty: 1 }] };

  const full = computeMovementProfits({
    movements: [sale, { type: 'TRANSFER_RETURN_IN', qty: 1, barcodeId: 'src1', barcodeNo: '12A1019', refModel: 'storeSalesReturn', refId: 'sr1' }],
    code: '12A1019',
    storeInvoicesById: new Map([['si3', inv]]),
    storeReturnsById: new Map([['sr1', ret]]),
  });
  assert.equal(full.rows[0].profit, 156);
  assert.equal(full.rows[1].profit, -156);
  assert.equal(full.summary.salesProfit, 156);
  assert.equal(full.summary.returnProfit, -156);
  assert.equal(full.summary.totalProfit, 0);

  /* partial return without persisted share lines uses the invoice line ratio */
  const partial = computeMovementProfits({
    movements: [sale, {
      type: 'TRANSFER_RETURN_IN', qty: 0.4, barcodeId: 'src1', barcodeNo: '12A1019',
      refModel: 'storeSalesReturn', refId: 'sr2',
    }],
    code: '12A1019',
    storeInvoicesById: new Map([['si3', { ...inv, items: [{ barcodeNo: '12A1019', barcodeId: 'src1', qty: 1, lineProfitShare: 156 }] }]]),
    storeReturnsById: new Map([['sr2', { _id: 'sr2', salesInvoiceId: 'si3', items: [{ barcodeNo: '12A1019', qty: 0.4 }] }]]),
  });
  near(partial.rows[1].profit, -62.4);
  near(partial.summary.totalProfit, 93.6);

  /* persisted adjusted share on a return line is used directly */
  const persisted = computeMovementProfits({
    movements: [{
      type: 'TRANSFER_RETURN_IN', qty: 0.4, barcodeId: 'src1', barcodeNo: '12A1019',
      refModel: 'storeSalesReturn', refId: 'sr3',
    }],
    code: '12A1019',
    storeInvoicesById: new Map([['si3', inv]]),
    storeReturnsById: new Map([['sr3', {
      _id: 'sr3', salesInvoiceId: 'si3',
      items: [{ barcodeNo: '12A1019', qty: 0.4, lineProfitShare: 62.4 }],
    }]]),
  });
  near(persisted.rows[0].profit, -62.4);

  /* return DC pointing back at the return and invoice */
  const viaDc = computeMovementProfits({
    movements: [{
      type: 'TRANSFER_RETURN_IN', qty: 1, barcodeId: 'src1', barcodeNo: '12A1019',
      refModel: 'storeDeliveryChallan', refId: 'dc1',
    }],
    code: '12A1019',
    storeInvoicesById: new Map([['si3', inv]]),
    storeReturnsById: new Map([['sr1', ret]]),
    returnDcsById: new Map([['dc1', {
      _id: 'dc1', purchaseReturnId: 'sr1', sourceSalesInvoiceId: 'si3', items: [{ barcodeNo: '12A1019', qty: 1 }],
    }]]),
  });
  assert.equal(viaDc.rows[0].profit, -156);
});

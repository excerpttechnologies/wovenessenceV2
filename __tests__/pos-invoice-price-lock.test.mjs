import assert from 'node:assert/strict';
import test from 'node:test';
import { matchCashierInvoiceLines, restoreSavedPriceFields } from '../lib/posInvoiceEdit.js';

const saved = { itemId: 'item-1', itemCode: 'SKU-1', barcodeNo: 'A100', qty: 2, rsp: 125.75, rate: 125.75, discountPct: 10, discountAmt: 25.15 };

test('cashier edits preserve saved prices and discounts when fields are omitted or echoed', () => {
  const [match] = matchCashierInvoiceLines([{
    originalLineIndex: 0, itemId: saved.itemId, itemCode: saved.itemCode, barcodeNo: saved.barcodeNo,
    qty: 3, rsp: '125.75', discountAmt: '25.150',
  }], [saved]);
  assert.equal(match.input.qty, 3);
  assert.equal(match.input.rsp, 125.75);
  assert.equal(match.input.discountPct, 10);
  assert.equal(match.input.discountAmt, 25.15);
  assert.equal(Object.hasOwn(match.input, 'originalLineIndex'), false);
  const normalized = { ...match.input, discountPct: 6.666, discountAmt: 0, netAmount: 352.10 };
  assert.deepEqual(restoreSavedPriceFields(normalized, match.original), { ...match.input, netAmount: 352.10 });
});

test('cashier edits reject changes through price and discount aliases, malformed inputs and item substitution', () => {
  for (const changes of [
    { rsp: 0 }, { rsp: null }, { rate: 999 }, { price: 999 }, { unitRate: 999 },
    { discountPct: 0 }, { discountPct: '' }, { discountAmt: null }, { discountAmt: 0 },
    { discountAmount: 5 }, { discountPctDisplay: '1' }, { discountPct: true },
    { barcodeNo: 'B200' }, { itemId: 'item-2' }, { isReturn: true }, { originalLineIndex: 1 },
  ]) assert.equal(matchCashierInvoiceLines([{ ...saved, ...changes }], [saved]), null, JSON.stringify(changes));

  assert.equal(matchCashierInvoiceLines([{ ...saved }, { ...saved }], [saved]), null);
  assert.equal(matchCashierInvoiceLines([null], [saved]), null);
  assert.equal(matchCashierInvoiceLines(null, [saved]), null);
});

test('historical lines retain absent pricing fields, percent-only discounts and hidden legacy barcodes', () => {
  const historic = { itemCode: 'OLD1', barcodeNo: 'GR1 * 001 * 1 * 1', rate: 200.25, discountPct: 2.5, discountAmt: '' };
  const [match] = matchCashierInvoiceLines([{ itemCode: 'OLD1', barcodeNo: '', rsp: '200.25', qty: 1 }], [historic]);
  assert.equal(match.input.barcodeNo, historic.barcodeNo);
  assert.equal(Object.hasOwn(match.input, 'rsp'), false);
  assert.equal(match.input.rate, 200.25);
  assert.equal(match.input.discountPct, 2.5);
  assert.equal(match.input.discountAmt, '');
});

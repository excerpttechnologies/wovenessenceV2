import assert from 'node:assert/strict';
import test from 'node:test';
import { cashierPosDocument, cashierScanUnit } from '../lib/cashierData.js';
import { BarcodeLabel } from '../lib/barcodeLabel.js';
import { BARCODE_STATUS } from '../lib/inventory.js';
import { exchangeAmounts } from '../lib/posFinancials.js';
import { matchCashierInvoiceLines } from '../lib/posInvoiceEdit.js';
import { cashierSalePriceMatches, posLinePricing, posOfferPrice } from '../lib/posPricing.js';
import { priceCashierSaleLines } from '../lib/posPricingServer.js';
import { computeReturnLineAmounts } from '../lib/posReturn.js';
import { round2 } from '../lib/posRounding.js';

const example = { itemId: 'unit-1', barcodeNo: '11A3164', itemCode: '15-S-SFTSLK', rsp: 13580, offerPrice: 12200, gst: 5, qty: 1 };

test('11A3164 keeps RSP and uses exact offer price with inclusive GST', () => {
  const line = posLinePricing(example);
  assert.equal(line.rate, 13580);
  assert.equal(line.gross, 13580);
  assert.equal(round2(line.discountPct), 10.16);
  assert.equal(line.discountAmt, 1380);
  assert.equal(line.netAmount, 12200);
  const taxable = round2(line.netAmount / (1 + example.gst / 100));
  assert.equal(taxable, 11619.05);
  assert.equal(round2(line.netAmount - taxable), 580.95);
});

test('invalid and absent offers leave RSP intact with zero discount', () => {
  for (const offerPrice of [undefined, null, '', 0, -4, 13580, 15000, 'invalid']) {
    assert.equal(posOfferPrice(example.rsp, offerPrice), undefined);
    const priced = posLinePricing({ ...example, offerPrice });
    assert.equal(priced.discountAmount, 0);
    assert.equal(priced.discountPct, 0);
    assert.equal(priced.netAmount, 13580);
  }
});

test('offer amounts scale for pieces and fractional metres with a stable percentage', () => {
  const pieces = posLinePricing({ rsp: 1500, offerPrice: 1350, qty: 3 });
  assert.equal(pieces.discountPct, 10);
  assert.equal(pieces.discountAmt, 450);
  assert.equal(pieces.netAmount, 4050);

  const metres = { rsp: 565.3, offerPrice: 497.33 };
  const one = posLinePricing({ ...metres, qty: 1 });
  const partial = posLinePricing({ ...metres, qty: 2.75, discountPct: round2(one.discountPct), discountAmt: one.discountAmt });
  assert.equal(partial.gross, 1554.58);
  assert.equal(partial.discountPct, one.discountPct);
  assert.equal(partial.discountAmt, 186.92);
  assert.equal(partial.netAmount, 1367.66);
});

test('cashier inputs match the master offer and admin manual pricing still works', () => {
  const priced = posLinePricing(example);
  assert.equal(cashierSalePriceMatches(example, example), true);
  assert.equal(cashierSalePriceMatches({ ...example, ...priced }, example), true);
  for (const change of [
    { rsp: 12200 }, { unitRate: 12000 }, { offerPrice: 9999 }, { offerPrice: 0 },
    { discountPct: 0 }, { discountPct: 90 }, { discountAmt: 0 }, { discountAmount: 2000 },
    { gst: 0 }, { rsp: true },
  ]) {
    assert.equal(cashierSalePriceMatches({ ...example, ...change }, example), false);
  }
  assert.equal(posLinePricing({ ...example, offerPrice: undefined, discountPct: 15 }).netAmount, 11543);
  assert.equal(posLinePricing({ ...example, offerPrice: undefined, discountAmt: 500 }).netAmount, 13080);
});

test('cashier holds and invoice edits retain the offer without exposing supplier or cost details', () => {
  const saved = { ...example, ...posLinePricing(example), purRate: 5000, supplierId: 'supplier' };
  const scan = cashierScanUnit({ ...example, rate: 5000, purRate: 4000, supplierId: 'supplier' });
  assert.equal(scan.rsp, 13580);
  assert.equal(scan.offerPrice, 12200);
  for (const key of ['rate', 'purRate', 'supplierId']) assert.equal(key in scan, false);
  const [held] = cashierPosDocument({ items: [saved] }).items;
  assert.equal('purRate' in held, false);
  assert.equal('supplierId' in held, false);
  const [match] = matchCashierInvoiceLines([{ ...held, originalLineIndex: 0, qty: 2 }], [saved]);
  assert.equal(match.input.offerPrice, 12200);
  const edited = posLinePricing(match.input);
  assert.equal(edited.discountAmt, 2760);
  assert.equal(edited.netAmount, 24400);
  assert.equal(matchCashierInvoiceLines([{ ...held, offerPrice: 9000 }], [saved]), null);
});

test('cashier checkout resolves the same barcode against the selected business and location', async (t) => {
  const unit = {
    barcodeNo: example.barcodeNo, itemCode: example.itemCode, businessId: 'hsr',
    retailPrice: '13580', gst: '5%', status: BARCODE_STATUS.IN_STOCK, qtyNum: 5,
  };
  const fixtures = [
    { ...unit, _id: 'hsr-2', locationId: 'hsr-2', offerPrice: '11000' },
    { ...unit, _id: 'hsr-1', locationId: 'hsr-1', offerPrice: '12200' },
    { ...unit, _id: 'jnr-1', businessId: 'jnr', locationId: 'jnr-1', offerPrice: '12000' },
  ];
  t.mock.method(BarcodeLabel, 'find', filter => ({
    async lean() { return fixtures.filter(row => row.businessId === filter.businessId); },
  }));
  const input = { barcodeNo: example.barcodeNo, qty: 1 };
  for (const fixture of fixtures) {
    const { businessId, locationId } = fixture;
    const scope = { businessId, locationId, access: { unrestricted: false, allowedBusinessIds: [businessId] } };
    const [line] = await priceCashierSaleLines([input], scope);
    assert.equal(line.itemId, fixture._id);
    assert.equal(posLinePricing(line).netAmount, Number(fixture.offerPrice));
    await assert.rejects(priceCashierSaleLines([{ ...input, offerPrice: 1 }], scope), { code: 'CASHIER_PRICE_LOCKED' });
  }
  await assert.rejects(priceCashierSaleLines([input], {
    businessId: 'hsr', locationId: 'another-location', access: { unrestricted: false },
  }), { code: 'BARCODE_WRONG_LOCATION' });
});

test('returns use saved discounted net and exchange settles against the replacement offer', () => {
  const sold = { ...example, qty: 2 };
  const saved = { ...sold, ...posLinePricing(sold) };
  const returned = computeReturnLineAmounts(saved, 1);
  assert.equal(returned.netAmount, 12200);
  assert.equal(returned.discountAmt, 1380);
  assert.equal(returned.taxAmount, 580.95);
  const replacement = posLinePricing({ rsp: 15000, offerPrice: 13200, qty: 1 });
  assert.equal(exchangeAmounts(replacement.netAmount, returned.netAmount).settlementDue, 1000);
});

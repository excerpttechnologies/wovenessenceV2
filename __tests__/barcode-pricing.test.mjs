import test from 'node:test';
import assert from 'node:assert/strict';

import { computeFinalRate, derivePricing, normalizeDiscountType } from '@/lib/barcodePricing';

test('computeFinalRate applies flat and percentage purchase discounts', () => {
  assert.equal(computeFinalRate(1000, 10, '%'), 900);
  assert.equal(computeFinalRate(1000, 50, 'Flat'), 950);
  assert.equal(computeFinalRate(1000, 2000, 'Flat'), 0);
  assert.equal(computeFinalRate(0, 10, '%'), 0);
  assert.equal(normalizeDiscountType('flat'), 'Flat');
  assert.equal(normalizeDiscountType(''), '%');
});

test('derivePricing computes offer discount amount from RSP and offer price and never replaces RSP', () => {
  const out = derivePricing({
    purchaseRate: 1000,
    discount: 10,
    discountType: '%',
    rsp: 1500,
    offerPrice: 1200,
  });
  assert.equal(out.finalRate, 900);
  assert.equal(out.rsp, 1500);
  assert.equal(out.offerPrice, 1200);
  assert.equal(out.offerDiscountPct, 20);
  assert.equal(out.offerDiscountAmount, 300);
});

test('derivePricing fills a blank offer price from the offer percentage without touching RSP', () => {
  const out = derivePricing({
    purchaseRate: 1000,
    discount: 0,
    discountType: '%',
    rsp: 2000,
    offerDiscountPct: 25,
  });
  assert.equal(out.rsp, 2000);
  assert.equal(out.offerPrice, 1500);
  assert.equal(out.offerDiscountAmount, 500);
});

test('derivePricing fills RSP/WSP/DP from markups only when they were left blank', () => {
  const filled = derivePricing({
    purchaseRate: 1000,
    discount: 0,
    markupRSP: 50,
    markupWSP: 30,
    markupDP: 20,
  });
  assert.equal(filled.finalRate, 1000);
  assert.equal(filled.rsp, 1500);
  assert.equal(filled.wsp, 1300);
  assert.equal(filled.dp, 1200);

  const kept = derivePricing({
    purchaseRate: 1000,
    discount: 0,
    markupRSP: 50,
    markupWSP: 30,
    markupDP: 20,
    rsp: 1800,
    wsp: 1400,
    dp: 1250,
  });
  assert.equal(kept.rsp, 1800);
  assert.equal(kept.wsp, 1400);
  assert.equal(kept.dp, 1250);
});

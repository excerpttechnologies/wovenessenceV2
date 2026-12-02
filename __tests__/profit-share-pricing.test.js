/* Unit tests for lib/profitSharePricing.js
   Run with: node --test __tests__/profit-share-pricing.test.js */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  PROFIT_SHARE_RATE_ROUNDING,
  PROFIT_SHARING_PRICE_LIST,
  ProfitSharePricingError,
  isProfitSharingPriceList,
  validateProfitShareConfig,
  computeProfitShareRate,
} from '../lib/profitSharePricing.js';

describe('profitSharePricing configuration & helpers', () => {
  it('defaults PROFIT_SHARE_RATE_ROUNDING to paise', () => {
    assert.equal(PROFIT_SHARE_RATE_ROUNDING, 'paise');
    assert.equal(PROFIT_SHARING_PRICE_LIST, 'ON Profit Sharing');
  });

  it('recognizes ON Profit Sharing priceList values safely', () => {
    assert.equal(isProfitSharingPriceList('ON Profit Sharing'), true);
    assert.equal(isProfitSharingPriceList(' on  profit_sharing '), true);
    assert.equal(isProfitSharingPriceList('ON RSP'), false);
    assert.equal(isProfitSharingPriceList('ON WSP'), false);
    assert.equal(isProfitSharingPriceList(''), false);
  });

  it('validates receiving customer config and blocks blank/invalid percentages', () => {
    const nonPs = validateProfitShareConfig({
      customerName: 'Retail Store',
      priceList: 'ON RSP',
      profitSharingPercent: null,
    });
    assert.equal(nonPs.enabled, false);
    assert.equal(nonPs.ok, true);

    const blankPct = validateProfitShareConfig({
      customerName: 'HSR Store',
      priceList: 'ON Profit Sharing',
      profitSharingPercent: '',
    });
    assert.equal(blankPct.enabled, true);
    assert.equal(blankPct.ok, false);
    assert.match(blankPct.error, /HSR Store/);

    const over100 = validateProfitShareConfig({
      customerName: 'JNR Store',
      priceList: 'ON Profit Sharing',
      profitSharingPercent: 120,
    });
    assert.equal(over100.ok, false);
    assert.match(over100.error, /JNR Store/);

    const negative = validateProfitShareConfig({
      customerName: 'JNR Store',
      priceList: 'ON Profit Sharing',
      profitSharingPercent: -5,
    });
    assert.equal(negative.ok, false);

    const valid = validateProfitShareConfig({
      customerName: 'HSR Store',
      priceList: 'ON Profit Sharing',
      profitSharingPercent: 25,
    });
    assert.equal(valid.ok, true);
    assert.equal(valid.sharePct, 25);
  });
});

describe('computeProfitShareRate worked Excel cases', () => {
  it('computes 25% profit sharing accurately', () => {
    const res = computeProfitShareRate({
      netCost: 930,
      offerPrice: 1620,
      gstRate: 5,
      sharePct: 25,
    });

    assert.equal(res.outputGst, 77.14);
    assert.equal(res.assessableValue, 1542.86);
    assert.equal(res.margin, 612.86);
    assert.equal(res.profitShare, 153.21);
    assert.equal(res.transferRate, 1083.21);
    assert.equal(res.challanGst, 54.16);
    assert.equal(res.lineTotal, 1137.37);
    assert.equal(res.receiverMargin, 459.64);
    assert.equal(res.warning, '');
  });

  it('computes 35% profit sharing accurately', () => {
    const res = computeProfitShareRate({
      netCost: 930,
      offerPrice: 1620,
      gstRate: 5,
      sharePct: 35,
    });

    assert.equal(res.outputGst, 77.14);
    assert.equal(res.assessableValue, 1542.86);
    assert.equal(res.margin, 612.86);
    assert.equal(res.profitShare, 214.5);
    assert.equal(res.transferRate, 1144.5);
    assert.equal(res.challanGst, 57.23);
    assert.equal(res.lineTotal, 1201.73);
    assert.equal(res.receiverMargin, 398.36);
    assert.equal(res.warning, '');
  });

  it('handles 0% sharing (transfer rate equals net cost)', () => {
    const res = computeProfitShareRate({
      netCost: 930,
      offerPrice: 1620,
      gstRate: 5,
      sharePct: 0,
    });
    assert.equal(res.profitShare, 0);
    assert.equal(res.transferRate, 930);
  });

  it('handles 100% sharing (transfer rate equals assessable value)', () => {
    const res = computeProfitShareRate({
      netCost: 930,
      offerPrice: 1620,
      gstRate: 5,
      sharePct: 100,
    });
    assert.equal(res.transferRate, res.assessableValue);
    assert.equal(res.transferRate, 1542.86);
  });

  it('handles zero margin with warning and zero profit share', () => {
    // assessableValue = 1050 - (1050 * 5 / 105) = 1000
    const res = computeProfitShareRate({
      netCost: 1000,
      offerPrice: 1050,
      gstRate: 5,
      sharePct: 25,
    });
    assert.equal(res.margin, 0);
    assert.equal(res.profitShare, 0);
    assert.equal(res.transferRate, 1000);
    assert.equal(res.warning, 'No margin to share');
  });

  it('handles negative margin with warning and zero profit share', () => {
    const res = computeProfitShareRate({
      netCost: 1100,
      offerPrice: 1050,
      gstRate: 5,
      sharePct: 25,
    });
    assert.equal(res.margin, -100);
    assert.equal(res.profitShare, 0);
    assert.equal(res.transferRate, 1100);
    assert.equal(res.warning, 'No margin to share');
  });

  it('supports decimal quantities (fabric metres)', () => {
    const res = computeProfitShareRate({
      netCost: 930,
      offerPrice: 1620,
      gstRate: 5,
      sharePct: 25,
      qty: 2.5,
    });
    assert.equal(res.transferRate, 1083.21);
    assert.equal(res.taxableAmount, 2708.03);
    assert.equal(res.challanGst, 135.4);
    assert.equal(res.lineTotal, 2843.43);
  });

  it('supports whole-rupee rounding mode when configured', () => {
    const res = computeProfitShareRate({
      netCost: 930,
      offerPrice: 1620,
      gstRate: 5,
      sharePct: 25,
      rounding: 'rupee',
    });
    assert.equal(res.transferRate, 1083);
  });

  it('throws clear errors on missing or invalid inputs', () => {
    assert.throws(
      () => computeProfitShareRate({ netCost: null, offerPrice: 1620, gstRate: 5, sharePct: 25 }),
      (e) => e instanceof ProfitSharePricingError && e.code === 'MISSING_NET_COST',
    );
    assert.throws(
      () => computeProfitShareRate({ netCost: 930, offerPrice: '', gstRate: 5, sharePct: 25 }),
      (e) => e instanceof ProfitSharePricingError && e.code === 'MISSING_OFFER_PRICE',
    );
    assert.throws(
      () => computeProfitShareRate({ netCost: 930, offerPrice: 1620, gstRate: null, sharePct: 25 }),
      (e) => e instanceof ProfitSharePricingError && e.code === 'MISSING_GST',
    );
    assert.throws(
      () => computeProfitShareRate({ netCost: 930, offerPrice: 1620, gstRate: 5, sharePct: 105 }),
      (e) => e instanceof ProfitSharePricingError && e.code === 'INVALID_SHARE_PCT',
    );
  });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SHIPMENT_PROVIDERS,
  SHIPMENT_GST_RATES,
  DEFAULT_SHIPMENT_DETAILS,
  computeShipmentTotals,
  validateShipmentInput,
  isInterstatePosSupply,
  isShipmentEnabled,
  providerDisplayLabel,
  resolveInvoiceShipping,
} from '../lib/posShipping.js';
import { resolveServerPosShipment } from '../lib/posShippingServer.js';
import { round2, roundRupee } from '../lib/posRounding.js';

test('POS shipment defaults and disabled state keep charges zero', () => {
  assert.equal(DEFAULT_SHIPMENT_DETAILS.enabled, false);
  assert.equal(DEFAULT_SHIPMENT_DETAILS.provider, '');
  assert.deepEqual(SHIPMENT_PROVIDERS, ['Porter', 'Rapido', 'Other']);
  assert.ok(SHIPMENT_GST_RATES.includes(18));

  assert.equal(isShipmentEnabled(false), false);
  assert.equal(isShipmentEnabled('false'), false);
  assert.equal(isShipmentEnabled('FALSE'), false);
  assert.equal(isShipmentEnabled(null), false);
  assert.equal(isShipmentEnabled(true), true);
  assert.equal(isShipmentEnabled('true'), true);

  for (const disabledVal of [false, 'false', null, undefined]) {
    const off = computeShipmentTotals({ enabled: disabledVal, provider: 'Porter', amount: 150, gstRate: 18 });
    assert.equal(off.enabled, false);
    assert.equal(off.provider, '');
    assert.equal(off.taxableAmount, 0);
    assert.equal(off.totalGst, 0);
    assert.equal(off.totalAmount, 0);
  }
});

test('Tax-exclusive shipment ₹150 @ 18% intrastate yields ₹13.50 CGST + ₹13.50 SGST = ₹177.00', () => {
  const res = computeShipmentTotals({
    enabled: true,
    provider: 'Porter',
    amount: 150,
    taxInclusive: false,
    gstRate: 18,
  });
  assert.equal(res.enabled, true);
  assert.equal(res.provider, 'Porter');
  assert.equal(res.taxableAmount, 150);
  assert.equal(res.cgst, 13.5);
  assert.equal(res.sgst, 13.5);
  assert.equal(res.igst, 0);
  assert.equal(res.totalGst, 27);
  assert.equal(res.totalAmount, 177);

  // Bill payable check: product subtotal 2500 + 177 = 2677
  const finalPayable = roundRupee(round2(2500 + res.totalAmount));
  assert.equal(finalPayable, 2677);
});

test('Tax-inclusive shipment ₹177 @ 18% backs out ₹150.00 base + ₹27.00 GST without double-taxing', () => {
  const res = computeShipmentTotals({
    enabled: true,
    provider: 'Rapido',
    amount: 177,
    taxInclusive: true,
    gstRate: 18,
  });
  assert.equal(res.taxableAmount, 150);
  assert.equal(res.cgst, 13.5);
  assert.equal(res.sgst, 13.5);
  assert.equal(res.igst, 0);
  assert.equal(res.totalGst, 27);
  assert.equal(res.totalAmount, 177);
});

test('Interstate customer uses IGST instead of CGST/SGST', () => {
  const interstate = isInterstatePosSupply({
    sellerState: 'Karnataka',
    sellerGstin: '29AANFT6295P1ZW',
    customerState: 'Maharashtra',
    customerGstin: '',
  });
  assert.equal(interstate, true);

  const intrastate = isInterstatePosSupply({
    sellerState: 'Karnataka',
    sellerGstin: '29AANFT6295P1ZW',
    customerState: 'Karnataka',
    customerGstin: '',
  });
  assert.equal(intrastate, false);

  const res = computeShipmentTotals(
    { enabled: true, provider: 'Porter', amount: 150, taxInclusive: false, gstRate: 18 },
    { isInterstate: interstate },
  );
  assert.equal(res.cgst, 0);
  assert.equal(res.sgst, 0);
  assert.equal(res.igst, 27);
  assert.equal(res.totalAmount, 177);
});

test('Other delivery provider displays custom service name cleanly', () => {
  const res = computeShipmentTotals({
    enabled: true,
    provider: 'Other',
    customProvider: 'Dunzo Local',
    amount: 100,
    gstRate: 5,
  });
  assert.equal(providerDisplayLabel(res), 'Dunzo Local');
  assert.equal(res.taxableAmount, 100);
  assert.equal(res.totalGst, 5);
  assert.equal(res.totalAmount, 105);
});

test('Validation rejects negative, missing/zero checked amount, and blank Other provider', () => {
  assert.equal(validateShipmentInput({ enabled: true, provider: 'Porter', amount: 0 }).ok, false);
  assert.equal(validateShipmentInput({ enabled: true, provider: 'Porter', amount: -50 }).ok, false);
  assert.equal(validateShipmentInput({ enabled: false, provider: 'Porter', amount: -10 }).ok, false);
  assert.equal(validateShipmentInput({ enabled: true, provider: 'Other', customProvider: '   ', amount: 100 }).ok, false);
  assert.equal(validateShipmentInput({ enabled: true, provider: 'Porter', amount: 150, gstRate: 40 }).ok, false);
  assert.equal(validateShipmentInput({ enabled: true, provider: 'Other', customProvider: 'Shadowfax', amount: 150, gstRate: 18 }).ok, true);
});

test('resolveInvoiceShipping preserves backward compatibility with legacy numeric shipping', () => {
  const legacy = resolveInvoiceShipping({ shipping: 85 });
  assert.equal(legacy.enabled, false);
  assert.equal(legacy.legacy, true);
  assert.equal(legacy.totalAmount, 85);

  const structured = resolveInvoiceShipping({
    shipping: 177,
    shippingDetails: computeShipmentTotals({ enabled: true, provider: 'Porter', amount: 150, gstRate: 18 }),
  });
  assert.equal(structured.enabled, true);
  assert.equal(structured.legacy, false);
  assert.equal(structured.providerLabel, 'Porter');
  assert.equal(structured.taxableAmount, 150);
  assert.equal(structured.totalGst, 27);
  assert.equal(structured.totalAmount, 177);
});

test('POS API, MultiplePayDialog, PosTill, Print, View, and GST reports wire shipment GST properly', () => {
  const sellPosSrc = fs.readFileSync('app/api/sell-pos/route.js', 'utf8');
  const sellPosIdSrc = fs.readFileSync('app/api/sell-pos/[id]/route.js', 'utf8');
  const dialogSrc = fs.readFileSync('components/MultiplePayDialog.jsx', 'utf8');
  const tillSrc = fs.readFileSync('components/PosTill.jsx', 'utf8');
  const printSrc = fs.readFileSync('app/admin/transaction/sell/pos/print/[id]/page.jsx', 'utf8');
  const viewSrc = fs.readFileSync('components/PosInvoiceView.jsx', 'utf8');

  assert.match(sellPosSrc, /resolveServerPosShipment/);
  assert.match(sellPosSrc, /INVALID_PAYMENT/);
  assert.match(sellPosSrc, /itemsSubTotal - itemsTax/); // loyalty excludes shipment
  assert.match(sellPosIdSrc, /resolveServerPosShipment/);
  assert.match(dialogSrc, /PosShipmentControls/);
  assert.match(dialogSrc, /shipmentEditedAfterPay/);
  assert.match(tillSrc, /showShipmentControls/);
  assert.match(tillSrc, /shippingDetails/);
  assert.equal(printSrc, /resolveInvoiceShipping/.test(printSrc) ? printSrc : ''); // sanity
  assert.match(printSrc, /resolveInvoiceShipping/);
  assert.match(printSrc, /SHIPMENT_SAC_CODE/);
  assert.match(viewSrc, /resolveInvoiceShipping/);

  const paymentsViewSrc = fs.readFileSync('components/PosPaymentsView.jsx', 'utf8');
  const posHoldSrc = fs.readFileSync('app/api/pos-hold/route.js', 'utf8');
  const controlsSrc = fs.readFileSync('components/PosShipmentControls.jsx', 'utf8');
  assert.match(paymentsViewSrc, /resolveInvoiceShipping/);
  assert.match(posHoldSrc, /resolveServerPosShipment/);
  assert.match(controlsSrc, /isShipmentEnabled/);
});

test('Disabled shipment ignores stale numeric shipping and string "false" on server and invoice view', async () => {
  const res1 = await resolveServerPosShipment({
    shipping: 177,
    shippingDetails: { enabled: false, amount: 150, totalAmount: 177, provider: 'Porter' },
    allowLegacyFallback: false,
  });
  assert.equal(res1.ok, true);
  assert.equal(res1.shipping, 0);
  assert.equal(res1.shippingDetails.enabled, false);
  assert.equal(res1.shippingDetails.totalAmount, 0);

  const res2 = await resolveServerPosShipment({
    shipping: 150,
    shippingDetails: { enabled: 'false', amount: 150 },
    allowLegacyFallback: false,
  });
  assert.equal(res2.ok, true);
  assert.equal(res2.shipping, 0);
  assert.equal(res2.shippingDetails.enabled, false);

  const viewDisabled = resolveInvoiceShipping({
    shipping: 0,
    shippingDetails: { enabled: 'false', amount: 150, totalAmount: 177 },
  });
  assert.equal(viewDisabled.enabled, false);
  assert.equal(viewDisabled.totalAmount, 0);

  const onlineLegacyShipping = resolveInvoiceShipping({
    shipping: 173.72,
    shippingDetails: { enabled: false, provider: 'Porter', amount: 0, totalAmount: 0 },
  });
  assert.equal(onlineLegacyShipping.enabled, false);
  assert.equal(onlineLegacyShipping.legacy, true);
  assert.equal(onlineLegacyShipping.totalAmount, 173.72);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SHIPMENT_PROVIDERS,
  SHIPMENT_GST_RATES,
  DEFAULT_SHIPMENT_DETAILS,
  computeShipmentTotals,
  posPayableWithShipment,
  shipmentDetailsForCheckout,
  validateShipmentInput,
  isInterstatePosSupply,
  isShipmentEnabled,
  providerDisplayLabel,
  resolveInvoiceShipping,
} from '../lib/posShipping.js';
import { resolveServerPosShipment } from '../lib/posShippingServer.js';
import { round2 } from '../lib/posRounding.js';
import { exchangeAmounts } from '../lib/posFinancials.js';

test('POS shipment defaults and disabled state keep charges zero', () => {
  assert.equal(DEFAULT_SHIPMENT_DETAILS.enabled, false);
  assert.equal(DEFAULT_SHIPMENT_DETAILS.provider, '');
  assert.equal(DEFAULT_SHIPMENT_DETAILS.taxInclusive, true);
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

test('Shipment stays inclusive and reconciles in paise even when the payload requests exclusive pricing', () => {
  for (const [amount, gstRate, taxable, gst] of [
    [100, 18, 84.75, 15.25], [118, 18, 100, 18], [200, 18, 169.49, 30.51],
    [500, 18, 423.73, 76.27], [100, 0, 100, 0],
  ]) {
    const shipment = computeShipmentTotals({ enabled: true, provider: 'Porter', amount, gstRate, taxInclusive: false });
    assert.equal(shipment.taxInclusive, true);
    assert.equal(shipment.totalAmount, amount);
    assert.equal(shipment.taxableAmount, taxable);
    assert.equal(shipment.totalGst, gst);
    assert.equal(round2(shipment.cgst + shipment.sgst), gst);
    assert.equal(round2(taxable + gst), amount);
  }

  const shipment = computeShipmentTotals({ enabled: true, provider: 'Porter', amount: 100 });
  assert.deepEqual([shipment.cgst, shipment.sgst], [7.63, 7.62]);
  assert.equal(posPayableWithShipment(11860, shipment.totalAmount, shipment), 11960);
  assert.equal(posPayableWithShipment(11860.2, 100.45, shipment), 11960.45);
  assert.equal(exchangeAmounts(11960.45, 10000, 10000, { roundReplacement: false }).settlementDue, 1960.45);
  assert.equal(posPayableWithShipment(11860.2, 0, DEFAULT_SHIPMENT_DETAILS), 11860);
  assert.equal(posPayableWithShipment(11860.2, 100.45, shipment,
    { shipping: 100.45, totalAmount: 11961, roundOff: 0.35 }), 11961);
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
    { enabled: true, provider: 'Porter', amount: 100, taxInclusive: false, gstRate: 18 },
    { isInterstate: interstate },
  );
  assert.equal(res.cgst, 0);
  assert.equal(res.sgst, 0);
  assert.equal(res.igst, 15.25);
  assert.equal(res.totalAmount, 100);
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
  assert.equal(res.taxableAmount, 95.24);
  assert.equal(res.totalGst, 4.76);
  assert.equal(res.totalAmount, 100);
});

test('Validation rejects negative, missing/zero checked amount, and blank Other provider', () => {
  assert.equal(validateShipmentInput({ enabled: true, provider: 'Porter', amount: 0 }).ok, false);
  assert.equal(validateShipmentInput({ enabled: true, provider: 'Porter', amount: -50 }).ok, false);
  assert.equal(validateShipmentInput({ enabled: false, provider: 'Porter', amount: -10 }).ok, true);
  assert.equal(validateShipmentInput({ enabled: true, provider: 'Other', customProvider: '   ', amount: 100 }).ok, false);
  assert.equal(validateShipmentInput({ enabled: true, provider: 'Porter', amount: 150, gstRate: 40 }).ok, false);
  assert.equal(validateShipmentInput({ enabled: true, provider: 'Other', customProvider: 'Shadowfax', amount: 150, gstRate: 18 }).ok, true);
});

test('resolveInvoiceShipping preserves backward compatibility with legacy numeric shipping', () => {
  const legacy = resolveInvoiceShipping({ shipping: 85 });
  assert.equal(legacy.enabled, false);
  assert.equal(legacy.legacy, true);
  assert.equal(legacy.totalAmount, 85);

  const shippingDetails = { enabled: true, provider: 'Porter', amount: 150, taxInclusive: false,
    gstRate: 18, taxableAmount: 150, cgst: 13.5, sgst: 13.5, totalGst: 27, totalAmount: 177 };
  const structured = resolveInvoiceShipping({ shipping: 177, shippingDetails });
  assert.equal(structured.enabled, true);
  assert.equal(structured.legacy, false);
  assert.equal(structured.providerLabel, 'Porter');
  assert.equal(structured.taxableAmount, 150);
  assert.equal(structured.totalGst, 27);
  assert.equal(structured.totalAmount, 177);
  assert.equal(structured.taxInclusive, false);
  assert.equal(shipmentDetailsForCheckout(shippingDetails).amountInput, '177');
  assert.equal(computeShipmentTotals(shipmentDetailsForCheckout(shippingDetails)).totalAmount, 177);
});

test('Server recalculates the saved inclusive breakdown and ignores client GST totals', async () => {
  const result = await resolveServerPosShipment({
    shipping: 118,
    shippingDetails: { enabled: true, provider: 'Porter', amount: 100, taxInclusive: false,
      taxableAmount: 100, gstRate: 18, cgst: 9, sgst: 9, totalGst: 18, totalAmount: 118 },
  });
  assert.equal(result.shipping, 100);
  assert.deepEqual(result.shippingDetails, {
    enabled: true, provider: 'Porter', customProvider: '', amount: 100, taxInclusive: true,
    gstRate: 18, taxableAmount: 84.75, cgst: 7.63, sgst: 7.62, igst: 0, totalGst: 15.25, totalAmount: 100,
  });
  const historical = { ...result.shippingDetails, taxInclusive: false, amount: 84.75 };
  const edit = await resolveServerPosShipment({ shippingDetails: shipmentDetailsForCheckout(historical),
    savedDetails: historical });
  assert.deepEqual(edit.shippingDetails, historical);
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

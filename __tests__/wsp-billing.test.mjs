import assert from 'node:assert/strict';
import { test } from 'node:test';
import { barcodeWspRate } from '../lib/storeDocumentView.js';
import { computeStoreLine, computeStoreTotals, finalPayableRounding, GST_MODE } from '../lib/storeSell.js';

test('barcodeWspRate returns explicit WSP only and never falls back to RSP or Cost', () => {
  assert.equal(barcodeWspRate({ wspPrice: '1250', retailPrice: '2480', purRate: '800' }), 1250);
  assert.equal(barcodeWspRate({ wsp: '1,499.50', retailPrice: '2480', finalNet: '900' }), 1499.5);
  assert.equal(barcodeWspRate({ wspPrice: '', wsp: '', retailPrice: '2480', offerPrice: '2200', dpPrice: '1500', purRate: '800', finalNet: '800' }), null);
  assert.equal(barcodeWspRate({ wspPrice: '0', wsp: 0, retailPrice: '2480' }), null);
  assert.equal(barcodeWspRate(null), null);
});

test('WSP billing line and GST calculations match Inter Store Sell engine', () => {
  // Intra-state CGST + SGST (5% total = 2.5% + 2.5%)
  const intra = computeStoreLine({ qty: 2, unitRate: 1000, discountPct: 10, gstPct: 5 }, { mode: GST_MODE.CGST_SGST });
  assert.equal(intra.discount, 100);
  assert.equal(intra.finalRate, 900);
  assert.equal(intra.beforeTax, 1800);
  assert.equal(intra.cgst, 45);
  assert.equal(intra.sgst, 45);
  assert.equal(intra.igst, 0);
  assert.equal(intra.netAmount, 1890);

  // Inter-state IGST (5%) + MTR decimal quantity
  const inter = computeStoreLine({ qty: 2.5, unitRate: 400, discountPct: 0, gstPct: 5 }, { mode: GST_MODE.IGST });
  assert.equal(inter.beforeTax, 1000);
  assert.equal(inter.igst, 50);
  assert.equal(inter.cgst, 0);
  assert.equal(inter.sgst, 0);
  assert.equal(inter.netAmount, 1050);

  // Document totals & whole-rupee payable rounding
  const totals = computeStoreTotals([
    { qty: 1, unitRate: 1001.25, discountPct: 0, gstPct: 5 },
  ], { mode: GST_MODE.CGST_SGST });
  const payable = finalPayableRounding(totals.netValue);
  assert.equal(totals.taxableValue, 1001.25);
  assert.equal(totals.cgstTotal + totals.sgstTotal, 50.06);
  assert.equal(payable.payableAmount, 1051);
});

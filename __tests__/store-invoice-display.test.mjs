import assert from 'node:assert/strict';
import test from 'node:test';
import { amountInWords } from '../lib/amountWords.js';
import { isConsolidatedCompatibleWithSigned, storeInvoicePresentation } from '../lib/storeInvoiceDisplay.js';
import { applyStoreTotals, finalPayableRounding, GST_MODE, r2 } from '../lib/storeSell.js';

const item = { itemCode: 'CRB', hsn: '50072090', qty: 1, uom: 'PCS', unitRate: 1200, gstPct: 5 };
const posted = (items, mode = GST_MODE.CGST_SGST) => ({ ...applyStoreTotals(items, { mode }), gstMode: mode });

test('invoice combines PCS barcodes by item code and preserves original barcode lines', () => {
  const codes = ['CRB', 'CRB', '15-S-PCRP', 'CRB', '15-S-PCRP'];
  const doc = posted(codes.map((itemCode, i) => ({ ...item, itemCode, barcodeNo: '10A' + i })));
  const view = storeInvoicePresentation(doc);
  assert.deepEqual(view.rows.map(row => [row.itemName, row.qty]), [['CRB', 3], ['15-S-PCRP', 2]]);
  assert.deepEqual(view.rows[0].barcodes.map(row => row.barcodeNo), ['10A0','10A1','10A3']);
  assert.equal(view.taxRows.length, 1);
  assert.equal(doc.items.length, 5);
});

test('real MTR and batch quantities sum without combining units in the quantity total', () => {
  const mtr = [10, 5, 2.5].map(qty => ({ ...item, qty, uom: 'MTR' }));
  const doc = posted([{ ...item, qty: 46 }, ...mtr]);
  const view = storeInvoicePresentation(doc);
  assert.deepEqual(view.quantities, [{ qty: 46, uom: 'PCS' }, { qty: 17.5, uom: 'MTR' }]);
  assert.equal(view.rows.length, 2);
});

test('keeps HSN, tax, UOM and tax treatment separate and groups differences in rates and discounts', () => {
  const items = [item, { ...item, hsn: '500720' }, { ...item, gstPct: 12 }, { ...item, uom: 'MTR' },
    { ...item, gstTreatment: 'sez' }, { ...item, unitRate: 1500 }, { ...item, discountPct: 10 },
    { ...item, gstMode: GST_MODE.IGST }];
  const doc = posted(items);
  assert.equal(storeInvoicePresentation(doc).rows.length, 6);
  assert.equal(storeInvoicePresentation(doc, { consolidate: false }).rows.length, 8);
  const unmapped = [{...item, itemCode: '', itemName: 'Fabric'}, {...item, itemCode: '', itemName: 'Fabric'}];
  assert.equal(storeInvoicePresentation(posted(unmapped)).rows.length, 2);
});

test('weights the taxable rate across delivery challans and preserves discounts and source details', () => {
  const doc = posted([
    { ...item, itemId: 'fabric-master', qty: 1, unitRate: 250, barcodeNo: 'A', challanNo: 'DC/1' },
    { ...item, itemId: 'fabric-master', qty: 2, unitRate: 100, discountPct: 10, barcodeNo: 'B', challanNo: 'DC/2' },
  ]);
  const original = structuredClone(doc);
  const view = storeInvoicePresentation(doc);
  assert.equal(view.rows.length, 1);
  const [row] = view.rows;
  assert.equal(row.qty, 3);
  assert.equal(row.beforeTax, 430);
  assert.equal(row.averageRate, 430 / 3);
  assert.equal(row.discount, 20);
  assert.equal(r2(r2(row.averageRate) * row.qty), 429.99);
  assert.deepEqual(row.barcodes.map(line => [line.barcodeNo, line.challanNo, line.unitRate]), [['A', 'DC/1', 250], ['B', 'DC/2', 100]]);
  assert.deepEqual(view.discrepancies, []);
  assert.deepEqual(doc, original);
});

test('uses item IDs ahead of code and keeps ambiguous legacy lines and matching names separate', () => {
  const view = storeInvoicePresentation(posted([
    { ...item, itemId: 'first', itemName: 'Fabric' },
    { ...item, itemId: 'second', itemName: 'Fabric' },
    { ...item, itemId: 'first', itemCode: 'OLD-CODE', itemName: 'Fabric' },
    { ...item, itemCode: 'OLD-CODE', itemName: 'Fabric' },
    { ...item, itemName: 'Fabric' },
    { ...item, itemCode: 'different', itemName: 'Fabric' },
  ]));
  assert.deepEqual(view.rows.map(row => row.qty), [3, 1, 1, 1]);
});

test('reports a header discrepancy without changing the saved amount', () => {
  const doc = { ...posted([item]), netValue: 1261 };
  assert.deepEqual(storeInvoicePresentation(doc).discrepancies, [
    { label: 'Net amount', saved: 1261, subtotal: 1260 },
  ]);
  assert.equal(doc.netValue, 1261);
});

test('payable rounding reconciles the saved net amount in the display model', () => {
  const doc = { ...applyStoreTotals([{ ...item, unitRate: 1200.4 }], { roundInvoice: false }), gstMode: GST_MODE.CGST_SGST };
  const payable = finalPayableRounding(doc.netValue);
  const stored = { ...doc, payableRounding: payable.adjustment, netValue: payable.payableAmount };
  assert.equal(stored.payableRounding, -0.42);
  assert.equal(stored.netValue, 1260);
  assert.deepEqual(storeInvoicePresentation(stored).discrepancies, []);
});

test('saved taxable, split GST and net amounts reconcile after grouping, including paisa and final rounding', () => {
  const items = [
    { ...item, qty: 0.35, unitRate: 12.37, discountPct: 2.3, uom: 'MTR' },
    { ...item, qty: 0.14, unitRate: 12.37, discountPct: 2.3, uom: 'MTR' },
    { ...item, qty: 2, unitRate: 0.33 },
    { ...item, qty: 1, unitRate: 0.33 },
  ];
  for (const mode of [GST_MODE.IGST, GST_MODE.CGST_SGST]) {
    const doc = posted(items, mode);
    const view = storeInvoicePresentation(doc);
    for (const rows of [view.rows, view.taxRows]) {
      const sum = name => r2(rows.reduce((total, row) => total + row[name], 0));
      assert.equal(sum('beforeTax'), doc.taxableValue);
      assert.equal(sum('cgst'), doc.cgstTotal);
      assert.equal(sum('sgst'), doc.sgstTotal);
      assert.equal(sum('igst'), doc.igstTotal);
      assert.equal(r2(sum('netAmount') + doc.roundOff), doc.netValue);
    }
    assert.equal(view.showIgst, mode === GST_MODE.IGST);
    assert.equal(view.showLocal, mode === GST_MODE.CGST_SGST);
  }
  assert.equal(amountInWords(481267), 'Four Lakh Eighty One Thousand Two Hundred and Sixty Seven Rupees only.');
});

test('isConsolidatedCompatibleWithSigned validates exact match and detects totals mismatch', () => {
  const doc = {
    invoiceNo: 'TFW/26/0211',
    taxableValue: 881357.05,
    cgstTotal: 22034.26,
    sgstTotal: 22034.26,
    igstTotal: 0,
    netValue: 925425,
    payableRounding: -0.15,
    roundOff: -0.42,
    items: [
      { itemCode: '10.CTNSLK-SL', hsn: '500790', uom: 'MTR', qty: 10, unitRate: 349, gstPct: 5, beforeTax: 3490, cgst: 87.25, sgst: 87.25, igst: 0, netAmount: 3664.5 },
    ],
  };
  const mismatchedModel = storeInvoicePresentation(doc, { consolidate: true });
  assert.equal(isConsolidatedCompatibleWithSigned(doc, mismatchedModel, null), false);

  const exactDoc = posted([
    { ...item, itemCode: '10.CTNSLK-SL', qty: 1, unitRate: 349 },
    { ...item, itemCode: '10.CTNSLK-SL', qty: 2, unitRate: 399 },
  ]);
  const model = storeInvoicePresentation(exactDoc, { consolidate: true });
  const signedInvoice = {
    taxableValue: exactDoc.taxableValue,
    cgstTotal: exactDoc.cgstTotal,
    sgstTotal: exactDoc.sgstTotal,
    igstTotal: exactDoc.igstTotal,
    netValue: exactDoc.netValue,
  };
  assert.equal(isConsolidatedCompatibleWithSigned(exactDoc, model, signedInvoice), true);
  assert.equal(isConsolidatedCompatibleWithSigned(exactDoc, model, { ...signedInvoice, netValue: exactDoc.netValue + 1 }), false);
});

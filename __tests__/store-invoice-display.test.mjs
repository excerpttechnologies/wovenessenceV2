import assert from 'node:assert/strict';
import test from 'node:test';
import { amountInWords } from '../lib/amountWords.js';
import { storeInvoicePresentation } from '../lib/storeInvoiceDisplay.js';
import { applyStoreTotals, GST_MODE, r2 } from '../lib/storeSell.js';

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

test('HSN, tax, UOM, tax treatment and billing differences produce separate invoice rows', () => {
  const items = [item, { ...item, hsn: '500720' }, { ...item, gstPct: 12 }, { ...item, uom: 'MTR' },
    { ...item, gstTreatment: 'sez' }, { ...item, unitRate: 1500 }, { ...item, discountPct: 10 },
    { ...item, gstMode: GST_MODE.IGST }];
  assert.equal(storeInvoicePresentation(posted(items)).rows.length, items.length);
  const unmapped = [{...item, itemCode: '', itemName: 'Fabric'}, {...item, itemCode: '', itemName: 'Fabric'}];
  assert.equal(storeInvoicePresentation(posted(unmapped)).rows.length, 2);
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

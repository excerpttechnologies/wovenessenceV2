/* Tests for DC Excel Import row analysis (lib/dcExcelImportAnalyze.js).

   Run: node scripts/testDcExcelImport.mjs */

import assert from 'node:assert/strict';
import { analyseDcRows, detectBarcodePattern } from '../lib/dcExcelImportAnalyze.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok ${passed} - ${name}`);
  } catch (error) {
    console.error(`FAIL - ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
}

function makeExcel(rows) {
  return {
    rows: rows.map((r, i) => ({
      rowNumber: i + 2,
      barcode: r.barcode,
      qty: r.qty,
      itemCode: r.itemCode || '',
      itemName: r.itemName || '',
      uom: r.uom || '',
    })),
    columnMapping: { barcode: 1, qty: 2, item: 3, itemCode: -1, itemName: -1, uom: -1 },
    sheetName: 'Item Wise Summary',
    totalRows: rows.length,
  };
}

test('detectBarcodePattern classifies simple, star, dash, and unknown patterns', () => {
  assert.equal(detectBarcodePattern('50004').pattern, 'simple');
  assert.equal(detectBarcodePattern('G1*B2*1*1').pattern, 'star-4-segment');
  assert.equal(detectBarcodePattern('OH-15-01').pattern, 'dash-3-segment');
  assert.equal(detectBarcodePattern('OH15204-01').pattern, 'unknown');
});

test('missing from source but already at destination with same qty is marked already_in_dest, not invalid', () => {
  const excelData = makeExcel([{ barcode: '50004', qty: 6 }]);
  const barcodeMap = new Map();
  const destBarcodeMap = new Map([
    ['50004', [{
      barcodeNo: '50004',
      itemCode: 'DU-BATCH',
      printDescription: 'SCARF',
      uom: 'Mtr',
      qtyNum: 6,
      currentLocationId: 'destLoc1',
    }]],
  ]);

  const { analysis } = analyseDcRows({
    excelData,
    barcodeMap,
    destBarcodeMap,
    destLocation: 'destLoc1',
  });

  assert.equal(analysis.totalRows, 1);
  assert.equal(analysis.validRows, 0);
  assert.equal(analysis.alreadyInDestRows, 1);
  assert.equal(analysis.invalidRows, 0);
  assert.equal(analysis.rows[0].status, 'already_in_dest');
  assert.equal(analysis.rows[0].transferQty, 0);
  assert.equal(analysis.rows[0].destAvailableQty, 6);
  assert.equal(analysis.rows[0].itemCode, 'DU-BATCH');
  assert.equal(analysis.patterns.simple.status, 'already_in_dest');
});

test('destination stock with different qty remains invalid', () => {
  const excelData = makeExcel([{ barcode: '50004', qty: 6 }]);
  const barcodeMap = new Map();
  const destBarcodeMap = new Map([
    ['50004', [{ barcodeNo: '50004', qtyNum: 1, currentLocationId: 'destLoc1' }]],
  ]);

  const { analysis } = analyseDcRows({
    excelData,
    barcodeMap,
    destBarcodeMap,
    destLocation: 'destLoc1',
  });

  assert.equal(analysis.alreadyInDestRows, 0);
  assert.equal(analysis.invalidRows, 1);
  assert.equal(analysis.rows[0].status, 'error');
  assert.match(analysis.rows[0].error, /destination has 1/i);
  assert.equal(analysis.patterns.simple.status, 'invalid');
});

test('duplicate Excel rows summing to destination qty are all marked already_in_dest', () => {
  const excelData = makeExcel([
    { barcode: '7A3333', qty: 1 },
    { barcode: '7A3333', qty: 1 },
  ]);
  const barcodeMap = new Map();
  const destBarcodeMap = new Map([
    ['7a3333', [{ barcodeNo: '7A3333', qtyNum: 2, currentLocationId: 'destLoc1' }]],
  ]);

  const { analysis } = analyseDcRows({
    excelData,
    barcodeMap,
    destBarcodeMap,
    destLocation: 'destLoc1',
  });

  assert.equal(analysis.alreadyInDestRows, 2);
  assert.equal(analysis.invalidRows, 0);
  assert.equal(analysis.duplicateRows, 1);
  assert.equal(analysis.rows[0].status, 'already_in_dest');
  assert.equal(analysis.rows[1].status, 'already_in_dest');
});

test('destination stock at another location is not treated as already_in_dest for destLocation', () => {
  const excelData = makeExcel([{ barcode: '50135', qty: 3 }]);
  const barcodeMap = new Map();
  const destBarcodeMap = new Map([
    ['50135', [{ barcodeNo: '50135', qtyNum: 3, currentLocationId: 'otherLoc' }]],
  ]);

  const { analysis } = analyseDcRows({
    excelData,
    barcodeMap,
    destBarcodeMap,
    destLocation: 'destLoc1',
  });

  assert.equal(analysis.alreadyInDestRows, 0);
  assert.equal(analysis.invalidRows, 1);
  assert.equal(analysis.rows[0].status, 'error');
});

test('available source stock still validates normally while mixed missing+dest rows report partial/already_in_dest cleanly', () => {
  const excelData = makeExcel([
    { barcode: 'SRC1', qty: 2 },
    { barcode: 'DEST1', qty: 4 },
    { barcode: 'MISS1', qty: 1 },
  ]);
  const barcodeMap = new Map([
    ['src1', [{ barcodeNo: 'SRC1', qtyNum: 5, itemCode: 'ITM1', uom: 'PC' }]],
  ]);
  const destBarcodeMap = new Map([
    ['dest1', [{ barcodeNo: 'DEST1', qtyNum: 4, itemCode: 'ITM2', uom: 'MTR', currentLocationId: 'destLoc1' }]],
  ]);

  const { analysis } = analyseDcRows({
    excelData,
    barcodeMap,
    destBarcodeMap,
    destLocation: 'destLoc1',
  });

  assert.equal(analysis.validRows, 1);
  assert.equal(analysis.alreadyInDestRows, 1);
  assert.equal(analysis.invalidRows, 1);
  assert.equal(analysis.rows[0].status, 'valid');
  assert.equal(analysis.rows[1].status, 'already_in_dest');
  assert.equal(analysis.rows[2].status, 'error');
  assert.equal(analysis.patterns.simple.status, 'partial');
});

console.log(`\n${passed} tests passed${process.exitCode ? ' (with failures above)' : ''}.`);

/* Pure row-analysis helpers for DC Excel Import. */

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const round2 = (v) => Math.round(num(v) * 100) / 100;

/**
 * Classify a barcode string into a pattern key and type for Step 4 reporting.
 */
export function detectBarcodePattern(barcode) {
  const str = String(barcode || '').trim();
  if (!str) return { pattern: 'empty', type: 'unknown', segments: [] };

  const starPattern = str.match(/^([A-Z0-9]+)\*([A-Z0-9]+)\*([A-Z0-9]+)\*([A-Z0-9]+)$/i);
  if (starPattern) {
    return {
      pattern: 'star-4-segment',
      type: 'generated',
      segments: starPattern.slice(1),
      supplier: starPattern[1],
      bill: starPattern[2],
      sl: starPattern[3],
      serial: starPattern[4],
    };
  }

  const simplePattern = str.match(/^([A-Z0-9]+)$/i);
  if (simplePattern) {
    return {
      pattern: 'simple',
      type: 'simple',
      segments: [str],
    };
  }

  const dashPattern = str.match(/^([A-Z0-9]+)[-_]([A-Z0-9]+)[-_]([A-Z0-9]+)$/i);
  if (dashPattern) {
    return {
      pattern: 'dash-3-segment',
      type: 'generated',
      segments: dashPattern.slice(1),
    };
  }

  return { pattern: 'unknown', type: 'unknown', segments: [str] };
}

function filterDestRows(rows, destLocation) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  if (!destLocation) return rows;
  const target = String(destLocation);
  const atLoc = rows.filter((r) => {
    const loc = String(r?.currentLocationId || r?.locationId || '');
    return loc && loc === target;
  });
  if (atLoc.length > 0) return atLoc;
  const anyHaveLoc = rows.some((r) => Boolean(r?.currentLocationId || r?.locationId));
  return anyHaveLoc ? [] : rows;
}

function applyRowMetadata(target, source) {
  if (!source) return;
  target.dbBarcode = source.barcodeNo || source.barcodeGenerated || source.oldBarcode || '';
  target.itemCode = source.itemCode || target.itemCode;
  target.itemName = source.printDescription || source.supplierDescription || target.itemName;
  target.uom = source.uom || source.uomType || target.uom;
  target.batchType = source.batchType || '';
  target.uomType = source.uomType || '';
}

function resolvePatternStatus({ validCount, errorCount, alreadyInDestCount }) {
  if (errorCount === 0 && validCount > 0) return 'valid';
  if (errorCount === 0 && alreadyInDestCount > 0 && validCount === 0) return 'already_in_dest';
  if (validCount > 0 || alreadyInDestCount > 0) return 'partial';
  return 'invalid';
}

/**
 * Validate parsed DC Excel rows against Source IN_STOCK balances and check
 * Destination IN_STOCK balances so rows already present at Destination with
 * the same quantity are reported as `already_in_dest` instead of `error`.
 */
export function analyseDcRows({
  excelData,
  barcodeMap,
  destBarcodeMap = new Map(),
  destLocation = '',
}) {
  const analysis = {
    totalRows: excelData.rows.length,
    validRows: 0,
    invalidRows: 0,
    alreadyInDestRows: 0,
    duplicateRows: 0,
    totalQty: 0,
    patterns: {},
    rows: [],
    warnings: [],
    columnMapping: excelData.columnMapping,
    sheetName: excelData.sheetName,
  };

  const barcodeSet = new Set();
  const duplicateBarcodes = new Set();
  const patternStats = {};
  const excelQtyByBarcode = new Map();

  for (const row of excelData.rows) {
    const pattern = detectBarcodePattern(row.barcode);
    const patternKey = pattern.pattern;

    if (!analysis.patterns[patternKey]) {
      analysis.patterns[patternKey] = {
        type: pattern.type,
        count: 0,
        status: 'pending',
      };
      patternStats[patternKey] = { validCount: 0, errorCount: 0, alreadyInDestCount: 0 };
    }
    analysis.patterns[patternKey].count++;

    const lower = row.barcode.toLowerCase();
    if (barcodeSet.has(lower)) {
      duplicateBarcodes.add(lower);
      analysis.duplicateRows++;
    } else {
      barcodeSet.add(lower);
    }

    if (num(row.qty) > 0) {
      excelQtyByBarcode.set(lower, round2((excelQtyByBarcode.get(lower) || 0) + num(row.qty)));
    }

    analysis.rows.push({
      ...row,
      pattern: pattern.pattern,
      barcodeType: pattern.type,
      status: 'pending',
      error: '',
      note: '',
    });
  }

  const uniqueBarcodes = new Set();
  const usedQtyByBarcode = new Map();
  const usedDestQtyByBarcode = new Map();
  let duplicateExceedCount = 0;
  let batchCount = 0;

  for (const row of analysis.rows) {
    const barcodeKey = row.barcode.toLowerCase();
    const dbRows = barcodeMap.get(barcodeKey) || [];
    const destRows = filterDestRows(destBarcodeMap.get(barcodeKey), destLocation);

    const availableQty = round2(dbRows.reduce((sum, r) => sum + num(r.qtyNum ?? r.qty), 0));
    const destAvailableQty = round2(destRows.reduce((sum, r) => sum + num(r.qtyNum ?? r.qty), 0));
    const prevUsed = usedQtyByBarcode.get(barcodeKey) || 0;
    const remainingAvailable = Math.max(0, round2(availableQty - prevUsed));

    row.availableQty = availableQty;
    row.destAvailableQty = destAvailableQty;
    applyRowMetadata(row, dbRows[0] || destRows[0]);

    if (row.qty <= 0) {
      row.status = 'error';
      row.error = 'Quantity must be greater than zero';
      analysis.invalidRows++;
      patternStats[row.pattern].errorCount++;
      continue;
    }

    if (dbRows.length === 0 || row.qty > remainingAvailable) {
      const usedDest = usedDestQtyByBarcode.get(barcodeKey) || 0;
      const remainingDest = Math.max(0, round2(destAvailableQty - usedDest));
      const totalExcelForBarcode = round2(excelQtyByBarcode.get(barcodeKey) || 0);
      const matchesSameQtyAtDest = destAvailableQty > 0 && (
        Math.abs(destAvailableQty - row.qty) <= 0.001 ||
        Math.abs(destAvailableQty - totalExcelForBarcode) <= 0.001
      );

      if (matchesSameQtyAtDest && row.qty <= remainingDest + 0.001) {
        usedDestQtyByBarcode.set(barcodeKey, round2(usedDest + row.qty));
        row.status = 'already_in_dest';
        row.transferQty = 0;
        row.balanceQty = 0;
        row.note = `Already in destination (same qty: ${destAvailableQty})`;
        analysis.alreadyInDestRows++;
        patternStats[row.pattern].alreadyInDestCount++;
        continue;
      }

      row.status = 'error';
      if (dbRows.length === 0) {
        row.error = destAvailableQty > 0
          ? `Barcode not found in source stock (destination has ${destAvailableQty}, Excel requests ${row.qty})`
          : 'Barcode not found in stock';
      } else if (prevUsed > 0) {
        row.error = `Insufficient stock across duplicate Excel rows: available ${availableQty}, already allocated ${prevUsed}, requested ${row.qty}`;
        duplicateExceedCount++;
      } else {
        row.error = `Insufficient stock: available ${availableQty}, requested ${row.qty}`;
      }
      analysis.invalidRows++;
      patternStats[row.pattern].errorCount++;
      continue;
    }

    const nextUsed = round2(prevUsed + row.qty);
    usedQtyByBarcode.set(barcodeKey, nextUsed);

    if (duplicateBarcodes.has(barcodeKey)) {
      row.status = 'warning';
      row.error = 'Duplicate barcode in Excel';
    } else {
      row.status = 'valid';
      analysis.validRows++;
      patternStats[row.pattern].validCount++;
    }

    row.transferQty = row.qty;
    row.balanceQty = Math.max(0, round2(availableQty - nextUsed));
    analysis.totalQty = round2(analysis.totalQty + row.qty);
    uniqueBarcodes.add(barcodeKey);
    if (String(row.batchType || '').toLowerCase() === 'batch') batchCount++;
  }

  if (duplicateExceedCount > 0) {
    analysis.warnings.push(
      `${duplicateExceedCount} duplicate Excel row(s) exceeded available stock after counting earlier rows and were marked invalid.`
    );
  }

  for (const patternKey of Object.keys(analysis.patterns)) {
    analysis.patterns[patternKey].status = resolvePatternStatus(patternStats[patternKey]);
  }

  return {
    analysis,
    barcodeSet,
    uniqueBarcodes,
    batchCount,
  };
}

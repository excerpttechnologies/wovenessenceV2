import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { batchFindInStockBarcodes } from '@/lib/icBarcodeLookup';
import * as XLSX from 'xlsx';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

/* /api/dc-excel-import/analyze - Parse Excel and analyse barcode patterns */

const json = (d, s = 200) => Response.json(d, { status: s });

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

const BARCODE_ANALYZE_PROJECTION = {
  _id: 1,
  barcodeNo: 1,
  barcodeGenerated: 1,
  oldBarcode: 1,
  qtyNum: 1,
  qty: 1,
  itemCode: 1,
  printDescription: 1,
  supplierDescription: 1,
  uom: 1,
  uomType: 1,
  batchType: 1,
  createdAt: 1,
};

/* Detect barcode pattern from barcode string */
function detectBarcodePattern(barcode) {
  const str = String(barcode || '').trim();
  if (!str) return { pattern: 'empty', type: 'unknown', segments: [] };

  // Pattern: G1305*05402*1*1 (supplier*bill*sl*serial)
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

  // Pattern: 11A2972 (simple alphanumeric)
  const simplePattern = str.match(/^([A-Z0-9]+)$/i);
  if (simplePattern) {
    return {
      pattern: 'simple',
      type: 'simple',
      segments: [str],
    };
  }

  // Pattern with dashes or other separators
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

/* Parse Excel file and extract barcode/qty data (SheetJS parses 20k rows in ~250ms) */
function parseExcelFile(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames?.[0];
  const worksheet = sheetName ? workbook.Sheets[sheetName] : null;
  if (!worksheet) {
    throw new Error('Excel file has no worksheets.');
  }

  const aoa = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '', raw: true });
  const headerCells = Array.isArray(aoa[0]) ? aoa[0] : [];

  let barcodeCol = -1;
  let qtyCol = -1;
  let itemCol = -1;
  let itemCodeCol = -1;
  let itemNameCol = -1;
  let uomCol = -1;

  const BARCODE_HEADERS = ['barcode', 'barcode no', 'barcode number', 'barcode no.', 'generated barcode', 'item barcode'];
  const QTY_HEADERS = ['qty', 'quantity', 'qty.', 'quantity.', 'qty '];

  for (let c = 0; c < headerCells.length; c++) {
    const value = String(headerCells[c] ?? '').toLowerCase().trim();
    if (!value) continue;
    if (BARCODE_HEADERS.includes(value)) {
      barcodeCol = c;
    } else if (QTY_HEADERS.includes(value)) {
      qtyCol = c;
    } else if (value === 'item') {
      itemCol = c;
    } else if (['item code', 'itemcode', 'code'].includes(value)) {
      if (itemCol === -1) itemCodeCol = c;
    } else if (['item name', 'itemname', 'name', 'description', 'particulars'].includes(value)) {
      if (itemCol === -1 && itemNameCol === -1) itemNameCol = c;
    } else if (value === 'uom') {
      uomCol = c;
    }
  }

  if (barcodeCol === -1) {
    throw new Error('Could not find barcode column in Excel file. Expected columns: Barcode, Qty, Item');
  }
  if (qtyCol === -1) {
    throw new Error('Could not find quantity column in Excel file. Expected columns: Barcode, Qty, Item');
  }

  const rows = [];
  for (let i = 1; i < aoa.length; i++) {
    const row = aoa[i];
    if (!Array.isArray(row)) continue;
    const rawBarcode = row[barcodeCol];
    const barcode = rawBarcode !== null && rawBarcode !== undefined ? String(rawBarcode).trim() : '';
    if (!barcode) continue;

    const itemVal = itemCol >= 0
      ? row[itemCol]
      : (itemCodeCol >= 0 ? row[itemCodeCol] : (itemNameCol >= 0 ? row[itemNameCol] : ''));
    const uomVal = uomCol >= 0 ? row[uomCol] : '';
    const itemStr = itemVal !== null && itemVal !== undefined ? String(itemVal).trim() : '';

    rows.push({
      rowNumber: i + 1,
      barcode,
      qty: num(row[qtyCol]),
      /* one item value serves as both code and name - the database
         resolves the real item fields from the barcode row anyway */
      itemCode: itemStr,
      itemName: itemStr,
      uom: uomVal !== null && uomVal !== undefined ? String(uomVal).trim() : '',
    });
  }

  const toOneBased = (idx) => (idx >= 0 ? idx + 1 : -1);

  return {
    rows,
    columnMapping: {
      barcode: toOneBased(barcodeCol),
      qty: toOneBased(qtyCol),
      item: toOneBased(itemCol >= 0 ? itemCol : (itemCodeCol >= 0 ? itemCodeCol : itemNameCol)),
      itemCode: toOneBased(itemCodeCol),
      itemName: toOneBased(itemNameCol),
      uom: toOneBased(uomCol),
    },
    sheetName,
    totalRows: rows.length,
  };
}

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const formData = await req.formData();
  const file = formData.get('file');
  const sourceBusiness = formData.get('sourceBusiness');
  const sourceLocation = formData.get('sourceLocation');
  const sourceStockPoint = formData.get('sourceStockPoint');
  const destBusiness = formData.get('destBusiness');
  const destLocation = formData.get('destLocation');
  const finYear = formData.get('finYear') || '';

  if (!file) return json({ error: 'No file uploaded' }, 400);
  if (!sourceBusiness || !sourceLocation) return json({ error: 'Source business and location are required' }, 400);
  if (!destBusiness || !destLocation) return json({ error: 'Destination business and location are required' }, 400);

  await dbConnect();

  // Check permissions
  const denied = await screenDenial({
    session,
    screen: SCREENS.IC_DELIVERY_CHALLAN,
    label: 'inter company delivery challans',
    action: PERM.CREATE,
    businessId: sourceBusiness,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const scope = await resolveAuthorizedScope(session, {
    businessId: sourceBusiness,
    locationId: sourceLocation,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  try {
    // Parse Excel file
    const buffer = Buffer.from(await file.arrayBuffer());
    const excelData = parseExcelFile(buffer);

    // Analyse barcodes
    const analysis = {
      totalRows: excelData.rows.length,
      validRows: 0,
      invalidRows: 0,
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

    // First pass: detect patterns and duplicates
    for (const row of excelData.rows) {
      const pattern = detectBarcodePattern(row.barcode);
      const patternKey = pattern.pattern;

      if (!analysis.patterns[patternKey]) {
        analysis.patterns[patternKey] = {
          type: pattern.type,
          count: 0,
          status: 'pending',
        };
        patternStats[patternKey] = { validCount: 0, errorCount: 0 };
      }
      analysis.patterns[patternKey].count++;

      const lower = row.barcode.toLowerCase();
      if (barcodeSet.has(lower)) {
        duplicateBarcodes.add(lower);
        analysis.duplicateRows++;
      } else {
        barcodeSet.add(lower);
      }

      analysis.rows.push({
        ...row,
        pattern: pattern.pattern,
        barcodeType: pattern.type,
        status: 'pending',
        error: '',
      });
    }

    // Second pass: validate against database using batched indexed lookups
    const barcodeMap = await batchFindInStockBarcodes({
      codes: [...barcodeSet],
      businessId: sourceBusiness,
      fields: ['barcodeNo', 'barcodeGenerated', 'oldBarcode'],
      projection: BARCODE_ANALYZE_PROJECTION,
    });

    const uniqueBarcodes = new Set();
    const usedQtyByBarcode = new Map();
    let duplicateExceedCount = 0;
    let batchCount = 0;

    // Validate each row in one pass
    for (const row of analysis.rows) {
      const barcodeKey = row.barcode.toLowerCase();
      const dbRows = barcodeMap.get(barcodeKey) || [];

      if (dbRows.length === 0) {
        row.status = 'error';
        row.error = 'Barcode not found in stock';
        analysis.invalidRows++;
        patternStats[row.pattern].errorCount++;
        continue;
      }

      // Calculate available quantity
      const availableQty = Math.round(dbRows.reduce((sum, r) => sum + num(r.qtyNum ?? r.qty), 0) * 100) / 100;
      const prevUsed = usedQtyByBarcode.get(barcodeKey) || 0;
      const remainingAvailable = Math.max(0, Math.round((availableQty - prevUsed) * 100) / 100);
      row.availableQty = availableQty;
      row.dbBarcode = dbRows[0].barcodeNo || dbRows[0].barcodeGenerated || dbRows[0].oldBarcode || '';
      row.itemCode = dbRows[0].itemCode || row.itemCode;
      row.itemName = dbRows[0].printDescription || dbRows[0].supplierDescription || row.itemName;
      row.uom = dbRows[0].uom || dbRows[0].uomType || row.uom;
      row.batchType = dbRows[0].batchType || '';
      row.uomType = dbRows[0].uomType || '';

      // Validate quantity
      if (row.qty <= 0) {
        row.status = 'error';
        row.error = 'Quantity must be greater than zero';
        analysis.invalidRows++;
        patternStats[row.pattern].errorCount++;
        continue;
      }

      if (row.qty > remainingAvailable) {
        row.status = 'error';
        if (prevUsed > 0) {
          row.error = `Insufficient stock across duplicate Excel rows: available ${availableQty}, already allocated ${prevUsed}, requested ${row.qty}`;
          duplicateExceedCount++;
        } else {
          row.error = `Insufficient stock: available ${availableQty}, requested ${row.qty}`;
        }
        analysis.invalidRows++;
        patternStats[row.pattern].errorCount++;
        continue;
      }

      const nextUsed = Math.round((prevUsed + row.qty) * 100) / 100;
      usedQtyByBarcode.set(barcodeKey, nextUsed);

      // Check for duplicate barcode in Excel
      if (duplicateBarcodes.has(barcodeKey)) {
        row.status = 'warning';
        row.error = 'Duplicate barcode in Excel';
      } else {
        row.status = 'valid';
        analysis.validRows++;
        patternStats[row.pattern].validCount++;
      }

      row.transferQty = row.qty;
      row.balanceQty = Math.max(0, Math.round((availableQty - nextUsed) * 100) / 100);
      analysis.totalQty = Math.round((analysis.totalQty + row.qty) * 100) / 100;
      uniqueBarcodes.add(barcodeKey);
      if (String(row.batchType || '').toLowerCase() === 'batch') batchCount++;
    }

    if (duplicateExceedCount > 0) {
      analysis.warnings.push(
        `${duplicateExceedCount} duplicate Excel row(s) exceeded available stock after counting earlier rows and were marked invalid.`
      );
    }

    // Update pattern status
    for (const patternKey of Object.keys(analysis.patterns)) {
      const { validCount, errorCount } = patternStats[patternKey];
      if (errorCount === 0 && validCount > 0) {
        analysis.patterns[patternKey].status = 'valid';
      } else if (validCount > 0) {
        analysis.patterns[patternKey].status = 'partial';
      } else {
        analysis.patterns[patternKey].status = 'invalid';
      }
    }

    // Generate token for session
    const token = crypto.randomBytes(32).toString('hex');
    const sessionData = {
      token,
      sourceBusiness,
      sourceLocation,
      sourceStockPoint,
      destBusiness,
      destLocation,
      finYear,
      analysis,
      createdAt: new Date(),
    };

    // Store in temporary file (in production, use Redis or similar)
    const tempDir = path.join(process.cwd(), '.tmp-dc-import');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
    fs.writeFileSync(
      path.join(tempDir, `${token}.json`),
      JSON.stringify(sessionData)
    );

    return json({
      token,
      summary: {
        totalRows: analysis.totalRows,
        validRows: analysis.validRows,
        invalidRows: analysis.invalidRows,
        duplicateRows: analysis.duplicateRows,
        totalQty: analysis.totalQty,
        uniqueCount: uniqueBarcodes.size,
        batchCount,
      },
      patternSummary: analysis.patterns,
      warnings: analysis.warnings,
      columnMapping: excelData.columnMapping,
      sheetName: excelData.sheetName,
    });
  } catch (error) {
    console.error('DC Excel Import analysis error:', error);
    return json({ error: error.message || 'Analysis failed' }, 500);
  }
}

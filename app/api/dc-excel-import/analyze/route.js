import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import ExcelJS from 'exceljs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

/* /api/dc-excel-import/analyze - Parse Excel and analyse barcode patterns */

const json = (d, s = 200) => Response.json(d, { status: s });

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

const codeMatch = (code) => ({
  $regex: '^\\s*' + String(code).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$',
  $options: 'i',
});

const scopeOf = (businessId) => (businessId
  ? {
    $or: [
      { businessId: String(businessId) },
      { businessId: '' },
      { businessId: { $exists: false } },
    ],
  }
  : {});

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

/* Parse Excel file and extract barcode/qty data */
async function parseExcelFile(buffer, fileName) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('Excel file has no worksheets.');
  }

  const rows = [];
  let headerRow = null;
  let barcodeCol = -1;
  let qtyCol = -1;
  let itemCol = -1;
  let itemCodeCol = -1;
  let itemNameCol = -1;
  let uomCol = -1;

  const BARCODE_HEADERS = ['barcode', 'barcode no', 'barcode number', 'barcode no.', 'generated barcode', 'item barcode'];
  const QTY_HEADERS = ['qty', 'quantity', 'qty.', 'quantity.', 'qty '];
  /* one ITEM column is the current template; the legacy pair
     (ITEM CODE / ITEM NAME) is still recognised for files saved earlier */
  const ITEM_HEADERS = ['item', 'item code', 'itemcode', 'code', 'item name', 'itemname', 'name', 'description', 'particulars'];

  // Find header row (first row with data)
  worksheet.eachRow((row, rowNumber) => {
    if (!headerRow && rowNumber === 1) {
      headerRow = row;
      // Detect columns
      row.eachCell((cell, colNumber) => {
        const value = String(cell.value || '').toLowerCase().trim();
        if (BARCODE_HEADERS.includes(value)) {
          barcodeCol = colNumber;
        } else if (QTY_HEADERS.includes(value)) {
          qtyCol = colNumber;
        } else if (value === 'item') {
          /* the single template column wins outright */
          itemCol = colNumber;
        } else if (['item code', 'itemcode', 'code'].includes(value)) {
          if (itemCol === -1) itemCodeCol = colNumber;
        } else if (['item name', 'itemname', 'name', 'description', 'particulars'].includes(value)) {
          if (itemCol === -1 && itemNameCol === -1) itemNameCol = colNumber;
        } else if (value === 'uom') {
          uomCol = colNumber;
        }
      });
    }
  });

  if (barcodeCol === -1) {
    throw new Error('Could not find barcode column in Excel file. Expected columns: Barcode, Qty, Item');
  }
  if (qtyCol === -1) {
    throw new Error('Could not find quantity column in Excel file. Expected columns: Barcode, Qty, Item');
  }

  // Extract data rows
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // Skip header

    const barcode = row.getCell(barcodeCol).value;
    const qty = row.getCell(qtyCol).value;
    const itemValue = itemCol > 0
      ? row.getCell(itemCol).value
      : (itemCodeCol > 0 ? row.getCell(itemCodeCol).value : (itemNameCol > 0 ? row.getCell(itemNameCol).value : ''));
    const uom = uomCol > 0 ? row.getCell(uomCol).value : '';

    if (barcode && String(barcode).trim()) {
      rows.push({
        rowNumber,
        barcode: String(barcode).trim(),
        qty: num(qty),
        /* one item value serves as both code and name - the database
           resolves the real item fields from the barcode row anyway */
        itemCode: itemValue ? String(itemValue).trim() : '',
        itemName: itemValue ? String(itemValue).trim() : '',
        uom: uom ? String(uom).trim() : '',
      });
    }
  });

  return {
    rows,
    columnMapping: {
      barcode: barcodeCol,
      qty: qtyCol,
      item: itemCol > 0 ? itemCol : (itemCodeCol > 0 ? itemCodeCol : itemNameCol),
      itemCode: itemCodeCol,
      itemName: itemNameCol,
      uom: uomCol,
    },
    sheetName: worksheet.name,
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
    const excelData = await parseExcelFile(buffer, file.name);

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
      }
      analysis.patterns[patternKey].count++;

      if (barcodeSet.has(row.barcode.toLowerCase())) {
        duplicateBarcodes.add(row.barcode.toLowerCase());
        analysis.duplicateRows++;
      } else {
        barcodeSet.add(row.barcode.toLowerCase());
      }

      analysis.rows.push({
        ...row,
        pattern: pattern.pattern,
        barcodeType: pattern.type,
        status: 'pending',
        error: '',
      });
    }

    // Second pass: validate against database
    const barcodes = [...barcodeSet];
    /* Real RegExp objects, NOT { $regex, $options } query operators.

       codeMatch() returns a query-operator object, and dropping those inside
       `$in` makes Mongoose try to cast each one to a String for fields like
       oldBarcode - "Cast to string failed for value { $regex: ... }". The
       raw collection driver applies no schema casting, so the regexes go in
       as real RegExp values, which MongoDB's $in accepts natively. Same
       anchored, case-insensitive, whitespace-tolerant match the normal DC
       item-lookup uses. */
    const barcodeRegexes = barcodes.map((b) =>
      new RegExp('^\\s*' + String(b).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i')
    );

    const barcodeRows = await BarcodeLabel.collection.find({
      $and: [
        {
          $or: [
            { barcodeNo: { $in: barcodeRegexes } },
            { barcodeGenerated: { $in: barcodeRegexes } },
            { oldBarcode: { $in: barcodeRegexes } },
          ],
        },
        { status: BARCODE_STATUS.IN_STOCK },
        scopeOf(sourceBusiness),
      ],
    }).toArray();

    // Group barcode rows by barcode number
    const barcodeMap = new Map();
    for (const row of barcodeRows) {
      const barcodeNo = row.barcodeNo || row.barcodeGenerated || row.oldBarcode;
      if (!barcodeNo) continue;
      const key = String(barcodeNo).trim().toLowerCase();
      if (!barcodeMap.has(key)) {
        barcodeMap.set(key, []);
      }
      barcodeMap.get(key).push(row);
    }

    // Validate each row
    for (const row of analysis.rows) {
      const barcodeKey = row.barcode.toLowerCase();
      const dbRows = barcodeMap.get(barcodeKey) || [];

      if (dbRows.length === 0) {
        row.status = 'error';
        row.error = 'Barcode not found in stock';
        analysis.invalidRows++;
        continue;
      }

      // Calculate available quantity
      const availableQty = dbRows.reduce((sum, r) => sum + num(r.qtyNum ?? r.qty), 0);
      row.availableQty = availableQty;
      row.dbBarcode = dbRows[0].barcodeNo || dbRows[0].barcodeGenerated || '';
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
        continue;
      }

      if (row.qty > availableQty) {
        row.status = 'error';
        row.error = `Insufficient stock: available ${availableQty}, requested ${row.qty}`;
        analysis.invalidRows++;
        continue;
      }

      // Check for duplicate barcode with different qty
      if (duplicateBarcodes.has(barcodeKey)) {
        row.status = 'warning';
        row.error = 'Duplicate barcode in Excel';
      } else {
        row.status = 'valid';
        analysis.validRows++;
      }

      row.transferQty = row.qty;
      row.balanceQty = availableQty - row.qty;
      analysis.totalQty += row.qty;
    }

    // Update pattern status
    for (const patternKey of Object.keys(analysis.patterns)) {
      const patternRows = analysis.rows.filter(r => r.pattern === patternKey);
      const validCount = patternRows.filter(r => r.status === 'valid').length;
      const errorCount = patternRows.filter(r => r.status === 'error').length;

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
      rows: analysis.rows.filter(r => r.status === 'valid' || r.status === 'warning'),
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

    /* distinct barcodes among usable rows, and how many of those rows are
       batch barcodes - the Confirm step reports these, not pattern names */
    const usableRows = analysis.rows.filter((r) => r.status === 'valid' || r.status === 'warning');
    const uniqueBarcodes = new Set(usableRows.map((r) => String(r.barcode).toLowerCase()));
    const batchRows = usableRows.filter((r) => String(r.batchType || '').toLowerCase() === 'batch');

    return json({
      token,
      summary: {
        totalRows: analysis.totalRows,
        validRows: analysis.validRows,
        invalidRows: analysis.invalidRows,
        duplicateRows: analysis.duplicateRows,
        totalQty: analysis.totalQty,
        uniqueCount: uniqueBarcodes.size,
        batchCount: batchRows.length,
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

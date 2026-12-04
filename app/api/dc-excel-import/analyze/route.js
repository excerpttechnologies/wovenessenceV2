import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { batchFindInStockBarcodes, batchFindNonStockBarcodes } from '@/lib/icBarcodeLookup';
import { analyseDcRows } from '@/lib/dcExcelImportAnalyze';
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
  status: 1,
  icChallanNo: 1,
  qtyNum: 1,
  qty: 1,
  itemCode: 1,
  printDescription: 1,
  supplierDescription: 1,
  uom: 1,
  uomType: 1,
  batchType: 1,
  locationId: 1,
  currentLocationId: 1,
  createdAt: 1,
};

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

    const codes = [...new Set(excelData.rows.map((row) => row.barcode.toLowerCase()))];

    // Fetch Source and Destination IN_STOCK barcodes in parallel using batched indexed lookups
    const [barcodeMap, destBarcodeMap] = await Promise.all([
      batchFindInStockBarcodes({
        codes,
        businessId: sourceBusiness,
        fields: ['barcodeNo', 'barcodeGenerated', 'oldBarcode'],
        projection: BARCODE_ANALYZE_PROJECTION,
      }),
      batchFindInStockBarcodes({
        codes,
        businessId: destBusiness,
        fields: ['barcodeNo', 'barcodeGenerated', 'oldBarcode'],
        projection: BARCODE_ANALYZE_PROJECTION,
      }),
    ]);

    const missingFromInStock = codes.filter((c) => !barcodeMap.has(c));
    const sourceNonStockMap = missingFromInStock.length
      ? await batchFindNonStockBarcodes({
          codes: missingFromInStock,
          businessId: sourceBusiness,
          fields: ['barcodeNo', 'barcodeGenerated', 'oldBarcode'],
          projection: BARCODE_ANALYZE_PROJECTION,
        })
      : new Map();

    const { analysis, uniqueBarcodes, batchCount } = analyseDcRows({
      excelData,
      barcodeMap,
      destBarcodeMap,
      sourceNonStockMap,
      destLocation,
    });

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
        alreadyInDestRows: analysis.alreadyInDestRows,
        duplicateRows: analysis.duplicateRows,
        totalQty: analysis.totalQty,
        uniqueCount: uniqueBarcodes.size,
        batchCount,
      },
      invalidBreakdown: Object.values(analysis.invalidBreakdown || {}),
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

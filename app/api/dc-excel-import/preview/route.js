import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import fs from 'fs';
import path from 'path';

/* /api/dc-excel-import/preview - Preview analysed rows */

const json = (d, s = 200) => Response.json(d, { status: s });
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json();
  const { token, page = 1, pageSize = 50 } = body;

  if (!token) return json({ error: 'Token is required' }, 400);

  await dbConnect();

  // Load session data
  const tempDir = path.join(process.cwd(), '.tmp-dc-import');
  const sessionFile = path.join(tempDir, `${token}.json`);

  if (!fs.existsSync(sessionFile)) {
    return json({ error: 'Session expired or not found' }, 404);
  }

  const sessionData = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));

  // Check permissions
  const denied = await screenDenial({
    session,
    screen: SCREENS.IC_DELIVERY_CHALLAN,
    label: 'inter company delivery challans',
    action: PERM.CREATE,
    businessId: sessionData.sourceBusiness,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const scope = await resolveAuthorizedScope(session, {
    businessId: sessionData.sourceBusiness,
    locationId: sessionData.sourceLocation,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const rows = sessionData.analysis.rows || [];
  const validRows = rows.filter(
    (r) => r.status === 'valid' || r.status === 'warning' || r.status === 'already_in_dest'
  );
  const total = validRows.length;
  const pages = Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  const end = start + pageSize;

  const previewRows = validRows.slice(start, end).map(row => ({
    rowNumber: row.rowNumber,
    barcode: row.barcode,
    pattern: row.pattern,
    barcodeType: row.barcodeType,
    dbBarcode: row.dbBarcode || '',
    itemCode: row.itemCode || '',
    itemName: row.itemName || '',
    uom: row.uom || '',
    availableQty: num(row.availableQty),
    destAvailableQty: num(row.destAvailableQty),
    excelQty: num(row.qty),
    transferQty: row.status === 'already_in_dest' ? 0 : num(row.transferQty || row.qty),
    balanceQty: row.status === 'already_in_dest' ? 0 : num(row.balanceQty || (row.availableQty - row.qty)),
    status: row.status,
    error: row.error || '',
    note: row.note || '',
  }));

  return json({
    rows: previewRows,
    page,
    pages,
    total,
    pageSize,
  });
}

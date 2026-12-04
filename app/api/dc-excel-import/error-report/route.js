import fs from 'fs';
import path from 'path';
import * as XLSX from 'xlsx';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';

/* GET /api/dc-excel-import/error-report?token=...&filter=invalid - Download validation report */

export async function GET(req) {
  const session = await requireSession();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const token = String(searchParams.get('token') || '').replace(/[^a-f0-9]/gi, '');
  const filter = String(searchParams.get('filter') || 'all');

  if (!token) return Response.json({ error: 'Token is required' }, { status: 400 });

  await dbConnect();

  const tempDir = path.join(process.cwd(), '.tmp-dc-import');
  const sessionFile = path.join(tempDir, `${token}.json`);
  if (!fs.existsSync(sessionFile)) {
    return Response.json({ error: 'Session expired or not found' }, { status: 404 });
  }

  const sessionData = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));

  const denied = await screenDenial({
    session,
    screen: SCREENS.IC_DELIVERY_CHALLAN,
    label: 'inter company delivery challans',
    action: PERM.CREATE,
    businessId: sessionData.sourceBusiness,
  });
  if (denied) return Response.json({ error: denied.message, code: denied.code }, { status: 403 });

  const scope = await resolveAuthorizedScope(session, {
    businessId: sessionData.sourceBusiness,
    locationId: sessionData.sourceLocation,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const rows = sessionData.analysis?.rows || [];
  const selected = rows.filter((r) => {
    if (filter === 'invalid') return r.status === 'error';
    if (filter === 'already_in_dest') return r.status === 'already_in_dest';
    if (filter === 'valid') return r.status === 'valid' || r.status === 'warning';
    return true;
  });

  const aoa = [
    [
      'Excel Row',
      'Status',
      'Barcode',
      'Item Code',
      'Item Name',
      'UOM',
      'Source Status',
      'Source Available Qty',
      'Dest Qty',
      'Excel Qty',
      'Transfer Qty',
      'Exact Reason / Note',
    ],
    ...selected.map((row) => [
      row.rowNumber,
      row.status === 'already_in_dest' ? 'Already in destination' : row.status === 'error' ? 'Not Importing (Invalid)' : row.status,
      row.barcode || '',
      row.itemCode || '',
      row.itemName || '',
      row.uom || '',
      row.sourceStatus || '',
      Number(row.availableQty || 0),
      Number(row.destAvailableQty || 0),
      Number(row.qty || 0),
      row.status === 'valid' || row.status === 'warning' ? Number(row.transferQty || row.qty || 0) : 0,
      row.error || row.note || 'Ready for DC',
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  XLSX.utils.book_append_sheet(wb, ws, 'DC Validation Report');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  return new Response(buf, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="dc-import-validation-${filter}.xlsx"`,
    },
  });
}

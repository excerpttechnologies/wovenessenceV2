import { Types } from 'mongoose';
import { POST as dispatchConsignment } from '@/app/api/ic-delivery-challan/route';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import StockPoint from '@/models/StockPoint';
import fs from 'fs';
import path from 'path';

/* /api/dc-excel-import/execute - Create DC from validated Excel data */

const json = (d, s = 200) => Response.json(d, { status: s });
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json();
  const { token, confirm } = body;

  if (!token) return json({ error: 'Token is required' }, 400);
  if (!confirm) return json({ error: 'Confirmation required' }, 400);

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

  try {
    // Get valid rows
    const validRows = (sessionData.analysis.rows || []).filter(r => r.status === 'valid' || r.status === 'warning');

    if (validRows.length === 0) {
      return json({ error: 'No valid rows to import' }, 400);
    }

    // Build DC items from valid rows
    const items = validRows.map(row => ({
      itemId: row.itemId || null,
      itemCode: row.itemCode || '',
      itemName: row.itemName || '',
      barcodeNo: row.dbBarcode || row.barcode,
      hsn: row.hsn || '',
      slabName: row.slabName || '',
      uom: row.uom || '',
      qty: num(row.transferQty || row.qty),
    }));

    /* stockPointId is a required DC field and must be inside the data handed
       to validate() - setting it on `doc` afterwards is too late, the
       required check has already failed. Resolve it BEFORE validation:
       the wizard's pick when present, otherwise the location's first active
       stock point (the same single-point branch most challans run on). */
    let stockPointId = String(sessionData.sourceStockPoint || '').trim();
    if (!stockPointId && scope.locationId) {
      const sp = await StockPoint.findOne({
        locationId: new Types.ObjectId(String(scope.locationId)),
        status: 'Active',
      }).sort({ createdAt: 1 }).lean();
      if (sp) stockPointId = String(sp._id);
    }

    const response = await dispatchConsignment(new Request(req.url, {
      method: 'POST', headers: req.headers, body: JSON.stringify({
        business: scope.businessId, location: scope.locationId, finYear: sessionData.finYear,
        data: { toBusinessId: sessionData.destBusiness, toLocationId: sessionData.destLocation,
          stockPointId, toStockPointId: body.toStockPointId, items, dcDate: new Date().toISOString().slice(0,10) },
      }),
    }));
    if (!response.ok) return response;
    const created = await response.json();

    // Clean up session file
    try {
      fs.unlinkSync(sessionFile);
    } catch (e) {
      console.error('Failed to clean up session file:', e);
    }

    return json({
      ok: true,
      dcId: created.id,
      dcNo: created.dcNo,
      totalItems: items.length,
      totalQty: items.reduce((sum, row) => sum + row.qty, 0),
      status: 'Pending',
      received: false,
    });
  } catch (error) {
    console.error('DC Excel Import execution error:', error);
    return json({ error: error.message || 'Failed to create DC' }, 500);
  }
}

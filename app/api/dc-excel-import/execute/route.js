import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import IcDeliveryChallan from '@/models/IcDeliveryChallan';
import StockPoint from '@/models/StockPoint';
import { validate } from '@/lib/validate';
import { checkRoute } from '@/lib/icRouting';
import { shipChallanStock, IcStockError } from '@/lib/icStock';
import { FIELDS, computeTotals } from '@/app/admin/transaction/intercompanysell/deliverychallan/fields';
import { reserveSequence } from '@/models/Counter';
import Business from '@/models/Business';
import { ProfitSharePricingError } from '@/lib/profitSharePricing';
import { prepareIcChallanLines } from '@/lib/icProfitSharing';
import fs from 'fs';
import path from 'path';

/* /api/dc-excel-import/execute - Create DC from validated Excel data */

const json = (d, s = 200) => Response.json(d, { status: s });
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

const FY_SHORT = (finYear) => {
  const [a, b] = String(finYear || '').split('-');
  return a && b ? a.slice(2) + '-' + b.slice(2) : String(finYear || '');
};

const BRANCH_CODE = (name) => {
  const words = String(name || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^A-Za-z ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const code = words.slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return code || 'XX';
};

async function nextDcNo({ businessId, finYear }) {
  const business = businessId
    ? await Business.findById(businessId).select('name').lean()
    : null;
  const branch = BRANCH_CODE(business && business.name);
  const fy = FY_SHORT(finYear);
  const seq = await reserveSequence('icDcNo|' + branch, { businessId, finYear }, 1);
  return ['DC', fy, branch, 999 + seq].join('/');
}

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
      availableQty: num(row.availableQty),
      unitRate: num(row.unitRate || 0),
      discountPct: 0,
      discount: 0,
      roffDiscount: 0,
      finalRate: num(row.unitRate || 0),
      beforeTax: num(row.unitRate || 0) * num(row.transferQty || row.qty),
      igstPct: 0,
      cgstPct: 0,
      sgstPct: 0,
      igstAmount: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      netAmount: num(row.unitRate || 0) * num(row.transferQty || row.qty),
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

    // Validate DC data - stockPointId included so the required check sees it
    const { errors, doc, ok } = validate(FIELDS, {
      toBusinessId: sessionData.destBusiness,
      toLocationId: sessionData.destLocation,
      dcDate: new Date().toISOString().slice(0, 10),
      stockPointId,
      items,
    });

    if (!ok) {
      const detail = Object.entries(errors || {})
        .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
        .join('; ');
      return json({ error: 'Delivery Challan validation failed - ' + (detail || 'check the header fields'), errors }, 422);
    }

    // Set scope
    if (scope.businessId) doc.businessId = scope.businessId;
    if (scope.locationId) doc.locationId = scope.locationId;
    if (sessionData.finYear) doc.finYear = sessionData.finYear;
    doc.stockPointId = stockPointId;

    // Check route
    const badRoute = await checkRoute(doc.businessId, doc.toBusinessId);
    if (badRoute) return json({ error: badRoute.error, code: badRoute.code }, 422);

    let preparedItems;
    try {
      preparedItems = await prepareIcChallanLines({
        doc,
        bodyItems: items,
        fromBusinessId: doc.businessId,
        toBusinessId: doc.toBusinessId,
        customerId: sessionData.customerId || null,
      });
    } catch (err) {
      if (err instanceof ProfitSharePricingError) {
        return json({ error: err.message, code: err.code }, err.status);
      }
      throw err;
    }

    // Compute totals
    const totals = computeTotals(preparedItems, {
      discountPercent: 0,
      roundOffDiscountAmt: 0,
    });

    doc.items = preparedItems;
    doc.discountPercent = 0;
    doc.roundOffDiscountAmt = 0;
    doc.taxableValue = totals.taxableValue;
    doc.igstTotal = totals.igstTotal;
    doc.cgstTotal = totals.cgstTotal;
    doc.sgstTotal = totals.sgstTotal;
    doc.roundOff = totals.roundOff;
    doc.totalQty = totals.totalQty;
    doc.netValue = totals.netValue;

    // Generate DC number
    if (!doc.dcNo) {
      doc.dcNo = await nextDcNo({ businessId: doc.businessId, finYear: doc.finYear });
    }

    // Create DC shell first (avoids writing large 20k-item arrays twice)
    const created = await IcDeliveryChallan.create({ ...doc, items: [] });

    // Ship stock and write items snapshot + stockMoves once
    let shipped = [];
    try {
      shipped = await shipChallanStock({
        challan: created,
        lines: Array.isArray(doc.items) ? doc.items : [],
        user: session,
      });
      await IcDeliveryChallan.collection.updateOne(
        { _id: created._id },
        { $set: { items: shipped } }
      );
    } catch (err) {
      await IcDeliveryChallan.deleteOne({ _id: created._id });
      if (err instanceof IcStockError) return json({ error: err.message }, err.status);
      throw err;
    }

    // Clean up session file
    try {
      fs.unlinkSync(sessionFile);
    } catch (e) {
      console.error('Failed to clean up session file:', e);
    }

    return json({
      ok: true,
      dcId: String(created._id),
      dcNo: created.dcNo,
      totalItems: items.length,
      totalQty: totals.totalQty,
      status: 'Pending',
      received: false,
    });
  } catch (error) {
    console.error('DC Excel Import execution error:', error);
    return json({ error: error.message || 'Failed to create DC' }, 500);
  }
}

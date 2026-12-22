import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import StockAdjustment from '@/models/StockAdjustment';
import { escapeRegex } from '@/lib/validate';
import { barcodeImageOf, currentStockOf } from '@/lib/stockCorrectionApply';
import { uomBucket } from '@/lib/stockCorrection';

const json = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'private, no-store' } });
const toId = (v) => (v && isValidObjectId(String(v)) ? new Types.ObjectId(String(v)) : null);

/* GET /api/stock-adjustment/barcode-lookup?q=...&business=...&location=...
   Fast barcode scan / manual search scoped to the active business & location. */
export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  const q = String(sp.get('q') || sp.get('barcode') || '').trim();
  if (!q) return json({ rows: [] });

  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session,
    screen: SCREENS.STOCK_ADJUSTMENT,
    action: PERM.READ,
    businessId: scope.businessId || sp.get('business'),
    label: 'stock corrections',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const rx = { $regex: escapeRegex(q), $options: 'i' };
  const filter = {
    $or: [{ barcodeNo: rx }, { itemCode: rx }, { itemName: rx }],
  };
  if (scope.businessId) filter.businessId = String(scope.businessId);
  if (scope.locationId) {
    const locObj = toId(scope.locationId);
    filter.$and = [{
      $or: [
        { currentLocationId: locObj || scope.locationId },
        { currentLocationId: String(scope.locationId) },
      ],
    }];
  }

  const units = await BarcodeLabel.find(filter)
    .sort({ qtyNum: -1, updatedAt: -1 })
    .limit(20)
    .lean();

  const barcodes = units.map((u) => String(u.barcodeNo || '')).filter(Boolean);
  const recentCounts = new Map();
  if (barcodes.length) {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recent = await StockAdjustment.aggregate([
      {
        $match: {
          ...(scope.businessId ? { businessId: toId(scope.businessId) } : {}),
          createdAt: { $gte: since },
          'items.barcodeNo': { $in: barcodes },
          status: { $in: ['Completed', 'Pending Approval'] },
        },
      },
      { $unwind: '$items' },
      { $match: { 'items.barcodeNo': { $in: barcodes } } },
      { $group: { _id: '$items.barcodeNo', count: { $sum: 1 } } },
    ]);
    for (const r of recent) recentCounts.set(String(r._id), r.count);
  }

  const rows = units.map((u) => ({
    barcodeId: String(u._id),
    barcodeNo: String(u.barcodeNo || ''),
    itemId: u.itemId ? String(u.itemId) : '',
    itemCode: String(u.itemCode || ''),
    itemName: String(u.itemName || ''),
    printDescription: String(u.printDescription || u.supplierDescription || u.itemName || ''),
    imageUrl: barcodeImageOf(u),
    hsn: String(u.hsn || ''),
    gst: Number(u.gst || 0) || 0,
    uom: String(u.uom || ''),
    uomType: uomBucket(u.uom),
    currentStock: currentStockOf(u),
    status: String(u.status || ''),
    stockPointId: u.stockPointId ? String(u.stockPointId) : '',
    rate: Number(u.rsp || u.offerPrice || u.retailPrice || 0) || 0,
    purRate: Number(u.purRate || u.purchaseRate || 0) || 0,
    recentCorrections24h: recentCounts.get(String(u.barcodeNo || '')) || 0,
  }));

  return json({ rows });
}

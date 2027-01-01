import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { escapeRegex } from '@/lib/validate';
import { ACTIONS as PERM } from '@/lib/screenPermission';
import { incentiveScope } from '@/lib/salesIncentiveScope';

/* /api/sales-incentive/suggest?q=<typed>&business=<id|all>&location=<id>
   (user, 01-01-2027) Barcode suggestions for the Barcode / Item box on
   Masters -> Sales Person Incentive. Same permission and the same IN_STOCK /
   company / location filter as GET /api/sales-incentive, so it only offers
   barcodes the Search can find. Read-only. Max 20. */

export const runtime = 'nodejs';

const json = (d, st = 200) => Response.json(d, { status: st, headers: { 'Cache-Control': 'no-store' } });
const s = (v) => String(v ?? '').trim();
const LIMIT = 20;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  const sp = new URL(req.url).searchParams;
  const q = s(sp.get('q'));
  if (!q) return json({ options: [] });
  await dbConnect();

  const location = s(sp.get('location'));
  const scoped = await incentiveScope(session, sp.get('business'), location, PERM.READ);
  if (scoped.response) return scoped.response;
  const { scope, bizMatch } = scoped;

  const base = { status: BARCODE_STATUS.IN_STOCK, ...(bizMatch ? { businessId: bizMatch } : {}) };
  const locAnds = [];
  const locList = scope.locationId ? [String(scope.locationId)] : (scope.locationIds || []).map(String);
  if ((location || scope.access?.isRestricted) && locList.length) {
    const ids = locList.filter((id) => isValidObjectId(id));
    locAnds.push({
      $or: [
        { currentLocationId: { $in: ids } },
        { currentLocationId: null, locationId: { $in: locList } },
        { currentLocationId: { $exists: false }, locationId: { $in: locList } },
      ],
    });
  }

  /* fast path: uppercase prefix on barcodeNo (index) */
  const rows = await BarcodeLabel.find({
    ...base,
    barcodeNo: { $regex: '^' + escapeRegex(q.toUpperCase()) },
    ...(locAnds.length ? { $and: locAnds } : {}),
  }).select('barcodeNo barcodeGenerated itemCode itemName').sort({ barcodeNo: 1 }).limit(LIMIT).lean();

  if (rows.length < LIMIT) {
    const rx = { $regex: escapeRegex(q), $options: 'i' };
    const seenIds = new Set(rows.map((r) => String(r._id)));
    const extra = await BarcodeLabel.find({
      ...base,
      $and: [{ $or: [{ barcodeNo: rx }, { barcodeGenerated: rx }] }, ...locAnds],
    }).select('barcodeNo barcodeGenerated itemCode itemName').limit(LIMIT).lean();
    for (const r of extra) {
      if (rows.length >= LIMIT) break;
      if (!seenIds.has(String(r._id))) rows.push(r);
    }
  }

  const seen = new Set();
  const options = [];
  for (const row of rows) {
    const value = s(row.barcodeNo || row.barcodeGenerated);
    if (!value || seen.has(value)) continue;
    seen.add(value);
    const name = s(row.itemName || row.itemCode);
    options.push({ value, label: name ? `${value}  -  ${name}` : value });
  }
  return json({ options });
}

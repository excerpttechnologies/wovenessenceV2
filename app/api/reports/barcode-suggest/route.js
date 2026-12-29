import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { requireSession } from '@/lib/session';
import { escapeRegex } from '@/lib/validate';
import { screenDenial, effectivePermissions, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { hasMasterStockPerm } from '@/lib/masterStockPermissions';
import { resolveAuthorizedScope } from '@/lib/locationAccess';
import { barcodeLocationFilter } from '@/lib/reports';

/* /api/reports/barcode-suggest?q=<part>&business=<id>

   Barcode numbers that start with, or contain, what has been typed - for the
   Barcode Number filter on the Master Stock Report, which lets the operator
   name several barcodes and needs to offer them rather than expect the whole
   number to be typed from memory.

   ITS OWN ROUTE, not /api/inventory-barcode-list. That one answers to the
   Barcode Item and POS screens (BARCODE_LIST_SCREENS in lib/screenPermission),
   so a role that may run this report but works neither of those screens would
   have its suggestions refused while the report itself still loaded. This
   returns nothing but barcode numbers, scoped to the business in the top bar.

   Capped at 20: a suggestion list is for recognising a number, not for
   browsing seven thousand of them. */

const json = (d, s = 200) => Response.json(d, {
  status: s,
  headers: { 'Cache-Control': 'no-store' },
});

const LIMIT = 20;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  const q = String(sp.get('q') || '').trim();

  /* Nothing typed, nothing offered - the alternative is the first twenty
     barcodes in the warehouse, which tell the operator nothing. */
  if (!q) return json({ options: [] });

  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business') || '',
    locationId: sp.get('location') || '',
  });
  if (!scope.ok) return json({ error: scope.error, code: scope.code }, scope.status || 403);
  const business = scope.businessId;

  /* Roles & Permissions (17-10-2026): the Master Stock Report's Barcode
     filter - that report's Read + field-level barcodeNumber filter permission */
  const denied = await screenDenial({ session, screen: SCREENS.MASTER_STOCK_REPORT, label: 'the master stock report', action: PERM.READ, businessId: business });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);
  const eff = await effectivePermissions({ session, businessId: business });
  if (!hasMasterStockPerm(eff.masterStock, 'masterStock.filters.barcodeNumber')) {
    return json({ error: 'Your role cannot use the Barcode Number filter.', code: 'FIELD_FORBIDDEN' }, 403);
  }
  const showItemName = hasMasterStockPerm(eff.masterStock, 'masterStock.columns.itemName')
    || hasMasterStockPerm(eff.masterStock, 'masterStock.filters.itemCode');

  const bizScope = scope.businessFilter
    ? { businessId: scope.businessFilter }
    : (business && isValidObjectId(business) ? { businessId: business } : {});
  const locAnds = [];
  if (scope.access.isRestricted && scope.locationIds.length) {
    const locClause = barcodeLocationFilter(scope.locationId ? [scope.locationId] : scope.locationIds);
    if (locClause) locAnds.push(locClause);
  } else if (scope.locationId) {
    const locClause = barcodeLocationFilter([scope.locationId], { allowUnassigned: true });
    if (locClause) locAnds.push(locClause);
  }

  /* Fast path: case-sensitive uppercase prefix uses barcodeNo_1 directly (~0-2ms)
     instead of scanning 3 x 174k keys on every keystroke. Fall back to full
     contains/oldBarcode/barcodeGenerated search only if fewer than LIMIT matches. */
  const prefixRx = { $regex: '^' + escapeRegex(q.toUpperCase()) };
  let rows = await BarcodeLabel.find({
    ...bizScope,
    barcodeNo: prefixRx,
    ...(locAnds.length ? { $and: locAnds } : {}),
  })
    .select('barcodeNo itemCode itemName')
    .limit(LIMIT)
    .lean();

  if (rows.length < LIMIT) {
    const rx = { $regex: escapeRegex(q), $options: 'i' };
    const seenIds = new Set(rows.map((r) => String(r._id)));
    const extra = await BarcodeLabel.find({
      ...bizScope,
      $and: [
        { $or: [{ barcodeNo: rx }, { oldBarcode: rx }, { barcodeGenerated: rx }] },
        ...locAnds,
      ],
    })
      .select('barcodeNo itemCode itemName')
      .limit(LIMIT)
      .lean();
    for (const r of extra) {
      if (rows.length >= LIMIT) break;
      if (!seenIds.has(String(r._id))) rows.push(r);
    }
  }

  /* One entry per NUMBER. Legacy barcode numbers are not unique - several
     rows can share one - and offering the same number three times would look
     like a fault. */
  const seen = new Set();
  const options = [];
  for (const row of rows) {
    const value = String(row.barcodeNo || '').trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    const name = showItemName ? String(row.itemName || row.itemCode || '').trim() : '';
    options.push({ value, label: name ? value + '  -  ' + name : value });
  }

  return json({ options });
}

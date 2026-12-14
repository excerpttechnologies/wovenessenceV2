import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requirePermission, PERMISSIONS } from '@/lib/rbac';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import StockMovement from '@/models/StockMovement';
import Item from '@/models/Item';
import ProductGroup from '@/models/ProductGroup';
import { Supplier } from '@/lib/contacts';

export const dynamic = 'force-dynamic';

const HEADERS = { 'Cache-Control': 'private, no-store, max-age-0', Vary: 'Cookie' };
const json = (d, s = 200) => Response.json(d, { status: s, headers: HEADERS });
const r2 = (v) => Math.round(((Number(v) || 0) + Number.EPSILON) * 100) / 100;
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/* Per-unit cost, same rule every valuation reader uses: finalNet when it
   carries a figure, else purRate (lib/grcMoney.js rowRate). */
const costOf = (row) => {
  const fn = num(row.finalNet);
  return fn > 0 ? fn : num(row.purRate);
};

/* GET /api/dashboard/closing-stock
   ?business=&location=&supplierId=&groupId=&subGroupId=&asOf=YYYY-MM-DD&detail=1

   Closing stock = barcodeLabel rows currently IN_STOCK (a barcode row IS one
   stock unit). When `asOf` is given, each row's quantity is reconstructed as
       qtyNow - net movements AFTER asOf
   so a past date answers "what was on the shelf then", not today's figure.
   Value is always COST (finalNet || purRate) - selling price never enters. */
export async function GET(req) {
  const session = await requirePermission(PERMISSIONS.REPORTS_VIEW);
  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session, screen: SCREENS.DASHBOARD, action: PERM.READ,
    businessId: scope.businessId || sp.get('business'), label: 'closing stock',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const businessId = scope.businessId || sp.get('business') || '';
  const locationId = sp.get('location') || '';
  const supplierId = (sp.get('supplierId') || '').trim();
  const groupId = (sp.get('groupId') || '').trim();
  const subGroupId = (sp.get('subGroupId') || '').trim();
  const asOfRaw = (sp.get('asOf') || '').trim();
  const wantDetail = sp.get('detail') === '1';

  const filter = { status: BARCODE_STATUS.IN_STOCK };
  if (businessId) filter.businessId = String(businessId);
  if (locationId && isValidObjectId(locationId)) {
    /* stock sits at currentLocationId; locationId string is the legacy twin -
       match either so pre-migration rows still answer */
    filter.$or = [
      { currentLocationId: locationId },
      { locationId: String(locationId) },
    ];
  } else if (locationId) {
    filter.locationId = String(locationId);
  }
  if (supplierId) filter.supplierId = String(supplierId);

  /* Historical as-of: movements AFTER the date are undone per barcodeId.
     Only computed when a date is actually supplied. */
  let afterDate = null;
  if (asOfRaw) {
    const d = new Date(asOfRaw + 'T23:59:59.999');
    if (!Number.isNaN(d.getTime())) afterDate = d;
  }

  const rows = await BarcodeLabel.find(filter)
    .select('barcodeNo barcodeGenerated itemId itemCode itemName itemId supplierId businessId locationId currentLocationId qtyNum qty uom uomType batchType finalNet purRate retailPrice rsp offerPrice wspPrice hsn gst printDescription imageUrl createdAt')
    .lean();

  /* qty as of `afterDate`: current qty minus the net qty that moved after it.
     Movements are signed (in + / out -) against the row's own location. */
  let movedAfter = new Map();
  if (afterDate && rows.length) {
    const ids = rows.map((r) => r._id).filter(Boolean);
    const mv = await StockMovement.aggregate([
      { $match: { barcodeId: { $in: ids }, at: { $gt: afterDate } } },
      { $group: { _id: '$barcodeId', net: { $sum: '$qty' } } },
    ]);
    mv.forEach((m) => movedAfter.set(String(m._id), num(m.net)));
  }

  const qtyOf = (row) => {
    const now = num(row.qtyNum) > 0 ? num(row.qtyNum) : 1;
    if (!afterDate) return now;
    return Math.max(0, r2(now - (movedAfter.get(String(row._id)) || 0)));
  };

  /* Resolve item -> subgroup -> group names in two batched lookups. */
  const itemIds = [...new Set(rows.map((r) => r.itemId).filter(Boolean).map(String))];
  const items = itemIds.length
    ? await Item.find({ _id: { $in: itemIds } }).select('subGroupId name itemCode').lean()
    : [];
  const itemById = new Map(items.map((i) => [String(i._id), i]));

  const subIds = [...new Set(items.map((i) => i.subGroupId).filter(Boolean).map(String))];
  const subs = subIds.length
    ? await ProductGroup.find({ _id: { $in: subIds } }).select('name parentId').lean()
    : [];
  const subById = new Map(subs.map((g) => [String(g._id), g]));
  const parentIds = [...new Set(subs.map((g) => g.parentId).filter(Boolean).map(String))];
  const parents = parentIds.length
    ? await ProductGroup.find({ _id: { $in: parentIds } }).select('name').lean()
    : [];
  const parentById = new Map(parents.map((g) => [String(g._id), g]));

  /* Group label = the GROUP (top-level) name when the subgroup has a parent,
     else the subgroup's own name - matching the workbook's group rows
     (SAREES, FABRICS, ...) without hardcoding any of them.

     The bucket KEY is the canonical group id, not the display name, so two
     groups that happen to share a name never merge and every row reconciles
     with its individual filter.

     A barcode whose item, subgroup or parent group cannot be resolved is
     UNASSIGNED stock - real stock with a broken master link - and is NEVER
     folded into 'General'. General is a real product group; only barcodes
     genuinely mapped to it may land there. */
  const UNASSIGNED = { key: 'unassigned', label: 'Unassigned' };
  const groupOf = (row) => {
    const item = itemById.get(String(row.itemId || ''));
    const sub = item ? subById.get(String(item.subGroupId || '')) : null;
    if (!sub) return UNASSIGNED;
    if (sub.parentId) {
      const parent = parentById.get(String(sub.parentId));
      if (!parent) return UNASSIGNED;
      return { key: 'group:' + String(sub.parentId), label: parent.name || 'Unassigned' };
    }
    return { key: 'group:' + String(item.subGroupId), label: sub.name || 'Unassigned' };
  };
  const subGroupOf = (row) => {
    const item = itemById.get(String(row.itemId || ''));
    const sub = item ? subById.get(String(item.subGroupId || '')) : null;
    return sub?.name || '';
  };

  /* subgroup filter: keep rows whose resolved subgroup id is the chosen one
     (or whose parent group is, when groupId is given) */
  const subIdSet = subGroupId ? new Set([subGroupId]) : null;
  const grpIdSet = groupId ? new Set([groupId]) : null;
  const groupMatches = (row) => {
    const item = itemById.get(String(row.itemId || ''));
    const sub = item ? subById.get(String(item.subGroupId || '')) : null;
    if (subIdSet && String(item?.subGroupId || '') !== subGroupId) return false;
    if (grpIdSet) {
      const gid = sub?.parentId ? String(sub.parentId) : String(item?.subGroupId || '');
      if (gid !== groupId) return false;
    }
    return true;
  };

  const buckets = new Map();
  const detail = [];
  for (const row of rows) {
    if (!groupMatches(row)) continue;
    const qty = qtyOf(row);
    if (qty <= 0.0005) continue;
    const unitCost = costOf(row);
    const value = r2(qty * unitCost);
    const g = groupOf(row);
    const b = buckets.get(g.key) || { group: g.label, qty: 0, value: 0 };
    b.qty = r2(b.qty + qty);
    b.value = r2(b.value + value);
    buckets.set(g.key, b);

    if (wantDetail) {
      detail.push({
        barcodeNo: row.barcodeNo || row.barcodeGenerated || '',
        itemCode: row.itemCode || '',
        itemName: row.itemName || '',
        group: g.label,
        subGroup: subGroupOf(row),
        supplierId: row.supplierId ? String(row.supplierId) : '',
        locationId: row.currentLocationId ? String(row.currentLocationId) : (row.locationId ? String(row.locationId) : ''),
        qty,
        unitCost: r2(unitCost),
        value,
        price: num(row.retailPrice) || num(row.rsp) || num(row.offerPrice) || '',
        uom: row.uom || '',
        hsn: row.hsn || '',
      });
    }
  }

  /* supplier names for detail rows (batched) */
  if (wantDetail && detail.length) {
    const supIds = [...new Set(detail.map((d) => d.supplierId).filter(isValidObjectId))];
    const sups = supIds.length
      ? await Supplier.find({ _id: { $in: supIds } }).select('name businessName').lean()
      : [];
    const supName = new Map(sups.map((s) => [String(s._id), s.businessName || s.name || '']));
    detail.forEach((d) => { d.supplierName = supName.get(d.supplierId) || ''; });
  }

  const groups = [...buckets.values()]
    .map((b) => ({ ...b, avgValue: b.qty > 0 ? r2(b.value / b.qty) : 0 }))
    .sort((a, b2) => b2.value - a.value);

  const totalQty = r2(groups.reduce((s, g) => s + g.qty, 0));
  const totalValue = r2(groups.reduce((s, g) => s + g.value, 0));

  /* Filter option lists for the panel's dropdowns. */
  const [allSubs, allGroups, allSuppliers] = await Promise.all([
    ProductGroup.find({ parentId: { $ne: null } }).select('name parentId').lean(),
    ProductGroup.find({ parentId: null }).select('name').lean(),
    Supplier.find({}).select('name businessName').limit(2000).lean(),
  ]);
  const parentName = new Map(allGroups.map((g) => [String(g._id), g.name || '']));
  const subOptions = allSubs.map((g) => ({
    value: String(g._id),
    label: (parentName.get(String(g.parentId)) ? parentName.get(String(g.parentId)) + ' / ' : '') + (g.name || ''),
  }));
  const groupOptions = allGroups.map((g) => ({ value: String(g._id), label: g.name || '' }));
  const supplierOptions = allSuppliers.map((s) => ({
    value: String(s._id), label: s.businessName || s.name || '',
  }));

  return json({
    ok: true,
    asOf: asOfRaw || null,
    groups,
    grandTotal: { qty: totalQty, value: totalValue, avgValue: totalQty > 0 ? r2(totalValue / totalQty) : 0 },
    detail: wantDetail ? detail : undefined,
    options: { groups: groupOptions, subGroups: subOptions, suppliers: supplierOptions },
  });
}

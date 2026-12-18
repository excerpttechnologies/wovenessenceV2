import { cashierImage } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import Item from '@/models/Item';
import EcommerceProduct from '@/models/EcommerceProduct';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { requireSession } from '@/lib/session';
import { resolveRefLabels } from '@/lib/refLabels';
import { validate, escapeRegex } from '@/lib/validate';
import { barcodeSearchPattern } from '@/lib/barcodeValue';
import {
  screenDenial, screenDenialAny, SCREENS, ACTIONS as PERM, ITEM_LOOKUP_SCREENS,
} from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { globalContactBusinessFilter } from '@/lib/contacts';
import { applyMasterScope, resolveRecordScope } from '@/lib/masterDataScope';
import { getImageUrl } from '@/lib/imageUrl';

/* Permission gate for this screen.

   READING THE ITEM LIST answers to Item read OR to any screen that resolves
   item codes - Print Label, Barcode Generation (reached from a GRC), GRT
   scanning and the till. See ITEM_LOOKUP_SCREENS in lib/screenPermission.js.

   Without that, gating Item read would stop a GRC operator scanning a code,
   which has nothing to do with administering the Item master. Writing still
   needs Item's own permission. */
const ITEM = { screen: SCREENS.ITEM, label: 'items' };

import { FIELDS } from '@/app/admin/inventory/item/fields';
import { sortedPage } from '@/lib/listSort';

/* /api/item - list + create. */

const json = (d, s = 200) => Response.json(d, { status: s });
const PER_PAGE = 10;
const LEGACY_ECOMMERCE_FIELDS = new Set([
  'ecommItemCode', 'productType', 'byWeave', 'byFabric', 'byCraft', 'byOccasion', 'byColour',
  'weaveDescription', 'fabricDescription', 'craftDescription', 'occasionDescription', 'colourDescription',
  'printDescriptionOverride', 'slug', 'seoTitle', 'seoDescription', 'ecommOffPercent',
  'barcodePriceOverride', 'barcodeQtyOverride', 'barcodeStatusOverride', 'isFeatured',
  'salesCount', 'displayName', 'additionalImages', 'isPublished', 'status',
]);
const itemFieldsOnly = (item) => Object.fromEntries(
  Object.entries(item).filter(([field]) => !LEGACY_ECOMMERCE_FIELDS.has(field))
);
const POS_SAFE_ITEM_FIELDS = new Set(['_id', 'businessId', 'itemCode', 'name', 'description', 'rsp', 'image', 'hsnId', 'uomId']);
const posSafeItemFieldsOnly = (item) => Object.fromEntries(
  Object.entries(item).filter(([field]) => POS_SAFE_ITEM_FIELDS.has(field))
);
const ITEM_MASTER_VIEW_SCREENS = [
  SCREENS.ITEM,
  SCREENS.GRC,
  SCREENS.GRT,
  SCREENS.BARCODE_ITEM,
  SCREENS.PRINT_LABEL,
  SCREENS.MASTER_STOCK_REPORT,
];

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(500, Number(sp.get('perPage') || PER_PAGE));
  const search = (sp.get('search') || '').trim();

  const scope = await resolveAuthorizedScope(session, { businessId: sp.get('business') });
  if (!scope.ok) return scopeErrorResponse(scope);

  /* Item read, or any screen that legitimately resolves item codes. */
  const denied = await screenDenialAny({
    session, screens: ITEM_LOOKUP_SCREENS, action: PERM.READ,
    businessId: scope.businessId || sp.get('business'), label: 'items',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const cashier = isCashierRole(session.role);
  const canSeeFullItem = !cashier && !(await screenDenialAny({
    session,
    screens: ITEM_MASTER_VIEW_SCREENS,
    action: PERM.READ,
    businessId: scope.businessId || sp.get('business'),
    label: 'items',
  }));

  const filter = {};
  const barcodeImageByCode = {};
  /* items and groups are shared master data across branches - list every
     business the account may access, not only the selected one */
  const itemBiz = globalContactBusinessFilter(scope.access);
  if (itemBiz) filter.businessId = itemBiz;

  /* Master data scope: when Items is configured Location Based, only the items
     assigned to this account's locations are listed. Universal (the default)
     leaves the list exactly as it was. */
  await applyMasterScope(filter, {
    businessId: scope.businessId || sp.get('business'),
    moduleKey: 'item',
    locationIds: scope.access?.unrestricted ? null : scope.locationIds,
  });

  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    /* a barcode may be typed with or without the spaces around '*' */
    const barcodeRx = { $regex: barcodeSearchPattern(search), $options: 'i' };
    const barcodeRows = await BarcodeLabel.find(cashier
      ? { barcodeNo: barcodeRx, businessId: scope.businessId || { $in: scope.businessIds }, locationId: scope.locationFilter }
      : { $or: [{ barcodeGenerated: barcodeRx }, { oldBarcode: barcodeRx }] }
    ).select('itemCode imageUrl').limit(100).lean();
    const barcodeCodes = barcodeRows.map((row) => row.itemCode).filter(Boolean);
    barcodeRows.forEach((row) => { if (row.itemCode && row.imageUrl) barcodeImageByCode[String(row.itemCode)] = row.imageUrl; });
    const ecommerceMatches = await EcommerceProduct.find({
      /* ecommerce products stay business-scoped - match only the selected
         business's catalog, not every branch's */
      ...(scope.businessFilter ? { businessId: scope.businessFilter } : {}),
      ecommItemCode: rx,
    }).select('itemId').lean();
    filter.$or = [
      { name: rx }, { prefix: rx }, { itemCode: rx }, { description: rx },
      { _id: { $in: ecommerceMatches.map((product) => product.itemId) } },
    ];
    if (barcodeCodes.length) filter.$or.push({ itemCode: { $in: barcodeCodes } });
  }

  const total = await Item.countDocuments(filter);
  /* column-header sort (lib/listSort.js); without ?sortBy= the query
     below runs exactly as before */
  const rows = (await sortedPage(Item, filter, sp, {
    page,
    perPage,
    keys: ['name', 'itemType', 'prefix', 'itemCode'],
    refs: ['hsnId', 'uomId', 'subGroupId'],
  })) ?? await Item.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)
    .lean();

  const shapeRow = canSeeFullItem ? itemFieldsOnly : posSafeItemFieldsOnly;
  const shapedRows = rows.map((r) => ({
    ...shapeRow(r),
    _id: String(r._id),
    image: cashier ? cashierImage(getImageUrl(r.image || barcodeImageByCode[String(r.itemCode)] || ''))
      : getImageUrl(r.image || barcodeImageByCode[String(r.itemCode)] || ''),
  }));
  return json({
    rows: shapedRows,
    labels: await resolveRefLabels(shapedRows),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    perPage,
  });
}

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json();
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, { businessId: body.business });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session, ...ITEM, action: PERM.CREATE, businessId: scope.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);
  if (scope.businessId) doc.businessId = scope.businessId;
  else if (body.business && isValidObjectId(body.business)) doc.businessId = body.business;

  /* Availability scope, defaulted from the Items module's setting. */
  const recordScope = await resolveRecordScope({
    businessId: scope.businessId || body.business,
    moduleKey: 'item',
    requestedScope: doc.scope,
    requestedLocationIds: doc.locationIds,
    allowedLocationIds: scope.access?.unrestricted ? null : scope.locationIds,
    defaultLocationId: body.location || scope.locationId || '',
    role: session.role,
  });
  if (recordScope.error) return json({ errors: { scope: recordScope.error } }, 422);
  doc.scope = recordScope.scope;
  doc.locationIds = recordScope.locationIds;

  const created = await Item.create(doc);
  return json({ ok: true, id: String(created._id) });
}

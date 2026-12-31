import { cashierBarcode, cashierImage } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import Grc from '@/models/Grc';
import Grt from '@/models/Grt';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM, BARCODE_LIST_SCREENS } from '@/lib/screenPermission';
import { escapeRegex } from '@/lib/validate';
import { imageUrl } from '@/lib/inventory';
import { barcodeSearchPattern } from '@/lib/barcodeValue';
import { sortedPage } from '@/lib/listSort';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { blockedInterStoreStock } from '@/lib/interStoreStockAvailability';

/* /api/inventory-barcode-list - read-only list for Inventory > Barcode Item.
   Separate from /api/barcodeitem on purpose (that route/model is left
   untouched). Sourced from BarcodeLabel, the collection barcode-generation
   actually writes rows into, joined back to Grc for the GRC number. */

const json = (d, s = 200) => Response.json(d, { status: s });
const PER_PAGE = 10;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const cashier = isCashierRole(session.role);
  await dbConnect();
  const sp = new URL(req.url).searchParams;

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(500, Number(sp.get('perPage') || PER_PAGE));

  const business = sp.get('business');
  const location = sp.get('location');

  const scope = await resolveAuthorizedScope(session, { businessId: business, locationId: location, requireLocation: cashier });
  if (!scope.ok) return scopeErrorResponse(scope);

  /* Barcode Item read, or POS read - see BARCODE_LIST_SCREENS. Only
     refuses when the role has a saved matrix withholding both.
     lib/screenPermission.js. */
  const denied = await screenDenialAny({
    session, screens: BARCODE_LIST_SCREENS, action: PERM.READ,
    businessId: scope.businessId || sp.get('business'), label: 'barcode items',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (cashier && sp.get('groupBy') !== 'barcode') return json({ error: 'Use POS barcode search.' }, 403);
  const filter = {};
  if (scope.businessFilter) filter.businessId = scope.businessFilter;
  if (scope.locationFilter) filter.locationId = scope.locationFilter;

  const returnedFilter = {};
  if (scope.businessFilter) returnedFilter.businessId = scope.businessFilter;
  if (scope.locationFilter) returnedFilter.locationId = scope.locationFilter;
  const returnedGrts = await Grt.find(returnedFilter).select('items').lean();
  const returnedItems = returnedGrts.flatMap((grt) => Array.isArray(grt.items) ? grt.items : []);
  const returnedIds = returnedItems.map((item) => String(item._id || '')).filter(Boolean);
  const returnedBarcodes = returnedItems.map((item) => item.barcodeGenerated || item.barcodeNo).filter(Boolean);
  if (returnedIds.length) filter._id = { $nin: returnedIds };
  if (returnedBarcodes.length) filter.barcodeGenerated = { $nin: returnedBarcodes };

  /* groupId / subGroupId both point at the same product-group collection on
     the filter panel, but BarcodeLabel only carries one groupId field today.
     subGroupId, if given, is treated as the more specific selection. */
  const groupId = sp.get('groupId');
  const subGroupId = sp.get('subGroupId');
  if (subGroupId) filter.groupId = subGroupId;
  else if (groupId) filter.groupId = groupId;

  /* No real itemId ref stored on BarcodeLabel - itemCode is free text from
     the barcode-generation screen, so match against that. */
  const itemId = sp.get('itemId');
  if (itemId) filter.itemCode = itemId;

  const rspStart = sp.get('rspStart');
  const rspEnd = sp.get('rspEnd');
  if (rspStart || rspEnd) {
    filter.retailPrice = {};
    if (rspStart) filter.retailPrice.$gte = Number(rspStart);
    if (rspEnd) filter.retailPrice.$lte = Number(rspEnd);
  }

  const cpStart = sp.get('cpStart');
  const cpEnd = sp.get('cpEnd');
  if (cpStart || cpEnd) {
    filter.finalNet = {};
    if (cpStart) filter.finalNet.$gte = Number(cpStart);
    if (cpEnd) filter.finalNet.$lte = Number(cpEnd);
  }

  const barcodeStart = sp.get('barcodeStart');
  const barcodeEnd = sp.get('barcodeEnd');
  /* the "Barcode No" Start / End filter - on the stored barcodeNo */
  if (barcodeStart || barcodeEnd) {
    filter.barcodeNo = {};
    if (barcodeStart) filter.barcodeNo.$gte = barcodeStart;
    if (barcodeEnd) filter.barcodeNo.$lte = barcodeEnd;
  }

  const search = (sp.get('search') || '').trim();
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    /* a barcode may be typed with or without the spaces around '*' */
    const barcodeRx = { $regex: barcodeSearchPattern(search), $options: 'i' };
    filter.$or = [
      { barcodeNo: barcodeRx },
      ...(!cashier ? [{ barcodeGenerated: barcodeRx }, { oldBarcode: barcodeRx }] : []),
      { itemCode: rx },
      { printDescription: rx },
      { retailPrice: rx },
      ...(!cashier ? [{ supplierDescription: rx }, { finalNet: rx }, { offerPrice: rx }, { wspPrice: rx }] : []),
    ];
  }

  /* supplierId and grcNo both live on the parent Grc doc - resolve matching
     grc ids first, then constrain BarcodeLabel.grcId to that set. */
  const supplierId = sp.get('supplierId');
  const grcNo = (sp.get('grcNo') || '').trim();
  const canSeeCostAndSupplier = !cashier && !(await screenDenialAny({
    session,
    screens: [
      SCREENS.BARCODE_ITEM,
      SCREENS.MASTER_STOCK_REPORT,
      SCREENS.GRC,
      SCREENS.GRT,
      SCREENS.PRINT_LABEL,
    ],
    action: PERM.READ,
    businessId: scope.businessId || sp.get('business'),
    label: 'inventory cost details',
  }));
  if (!canSeeCostAndSupplier && (supplierId || grcNo || sp.get('cpStart') || sp.get('cpEnd'))) {
    return json({
      error: 'Your role is not allowed to filter inventory by supplier, GRC, or cost price.',
      code: 'FORBIDDEN',
    }, 403);
  }
  if (supplierId || grcNo) {
    const grcFilter = {};
    if (supplierId && isValidObjectId(supplierId)) grcFilter.supplierId = supplierId;
    if (grcNo) grcFilter.grcNumber = { $regex: escapeRegex(grcNo), $options: 'i' };
    if (scope.businessFilter) grcFilter.businessId = scope.businessFilter;
    if (scope.locationFilter) grcFilter.locationId = scope.locationFilter;

    const matches = await Grc.find(grcFilter).select('_id').lean();
    filter.grcId = { $in: matches.map((g) => String(g._id)) };
  }

  /* groupBy=barcode (POS search only): ONE row per barcode NUMBER. Splits
     and partial transfers leave several barcodeLabel records answering to
     the same number, so the plain list shows the same barcode once per
     record. Here they are folded into a single result whose quantity is the
     sum of every IN_STOCK record at the selected business/location - the
     same rows scanBarcode would sell from. The Inventory > Barcode Item
     list does not pass this and keeps its per-record rows. */
  if (sp.get('groupBy') === 'barcode') {
    const wantLoc = String(scope.locationId || location || '');
    const wantBiz = String(scope.businessFilter || business || '');
    const cand = await BarcodeLabel.find(filter)
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean();
    const blocked = await blockedInterStoreStock(cand);

    const groups = new Map();
    for (const r of cand) {
      if (blocked.has(String(r._id))) continue;
      const key = cashier ? cashierBarcode(r.barcodeNo) : String(r.barcodeNo || r.barcodeGenerated || '').trim();
      if (!key) continue;
      const at = String(r.currentLocationId || r.locationId || '');
      if (wantBiz && String(r.businessId || '') !== wantBiz) continue;
      if (wantLoc && at && at !== wantLoc) continue;
      const qty = r.status === BARCODE_STATUS.IN_STOCK && !r.dcReservation?.dcId
        ? (Number(r.qtyNum ?? r.qty ?? 1) || 1)
        : 0;
      let g = groups.get(key);
      if (!g) { g = { rep: null, avail: 0 }; groups.set(key, g); }
      if (r.dcReservation?.dcId) g.dcNo = r.dcReservation.dcNo;
      g.avail += qty;
      /* the representative row carries the item's display fields; prefer a
         row that actually holds stock so the picture/price come from live
         stock rather than a sold twin */
      if (!g.rep || (qty > 0 && !(Number(g.rep._qty) > 0))) { g.rep = r; g.rep._qty = qty; }
    }

    const all = [...groups.values()].filter((g) => g.rep && (g.avail > 0 || g.dcNo));
    const total = all.length;
    const slice = all.slice((page - 1) * perPage, page * perPage);

    const grcIds = canSeeCostAndSupplier ? [...new Set(slice.map((g) => g.rep.grcId).filter(Boolean))] : [];
    const grcs = grcIds.length
      ? await Grc.find({ _id: { $in: grcIds } }).select('_id grcNumber').lean()
      : [];
    const grcNumberById = Object.fromEntries(grcs.map((g) => [String(g._id), g.grcNumber]));

    return json({
      rows: slice.map((g) => {
        const r = g.rep;
        return {
          _id: String(r._id),
          barcodeNo: r.barcodeNo || '',
          ...(!cashier ? { barcodeGenerated: r.barcodeGenerated || '' } : {}),
          itemCode: r.itemCode || '',
          itemId: r.printDescription || (!cashier ? r.supplierDescription : '') || r.itemCode || '',
          description: r.printDescription || (!cashier ? r.supplierDescription : '') || '',
          uom: r.uom || '',
          hsn: r.hsn || '',
          gst: Number(String(r.gst || '').match(/[\d.]+/)?.[0] || 0),
          quantity: g.dcNo ? 0 : g.avail,
          availableQty: g.dcNo ? 0 : g.avail,
          ...(g.dcNo ? { reservationStatus: 'Locked', reservedAgainst: g.dcNo } : {}),
          rsp: Number(r.retailPrice) || 0,
          ...(canSeeCostAndSupplier ? {
            cp: Number(r.finalNet || r.purRate) || 0,
            grcNo: grcNumberById[r.grcId] || '',
          } : {}),
          productImageUrl: cashier ? cashierImage(imageUrl(r.imageUrl || r.filePath, r.barcodeNo))
            : imageUrl(r.imageUrl || r.filePath || '', r.barcodeGenerated || r.barcodeNo, r.oldBarcode),
        };
      }),
      labels: {},
      total,
      page,
      pages: Math.max(1, Math.ceil(total / perPage)),
      perPage,
    });
  }

  const total = await BarcodeLabel.countDocuments(filter);
  /* column-header sort (lib/listSort.js); without ?sortBy= the query
     below runs exactly as before */
  const rows = (await sortedPage(BarcodeLabel, filter, sp, {
    page,
    perPage,
    keys: ['barcodeNo'],
    computed: {
      /* what the list shows, worked out exactly as the response below does */
      itemId: {
        select: 'printDescription supplierDescription itemCode',
        value: (d) => d.printDescription || d.supplierDescription || d.itemCode || '',
      },
      rsp: { select: 'retailPrice', value: (d) => Number(d.retailPrice) || 0 },
      cp: { select: 'finalNet purRate', value: (d) => Number(d.finalNet || d.purRate) || 0 },
      grcNo: {
        select: 'grcId',
        prepare: async (docs) => {
          const ids = [...new Set(docs.map((d) => d.grcId).filter(Boolean))];
          const grcs = ids.length ? await Grc.find({ _id: { $in: ids } }).select('_id grcNumber').lean() : [];
          return Object.fromEntries(grcs.map((g) => [String(g._id), g.grcNumber]));
        },
        value: (d, byId) => byId[d.grcId] || '',
      },
    },
  })) ?? await BarcodeLabel.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)
    .lean();

  /* join grcNumber back in for display */
  const grcIds = [...new Set(rows.map((r) => r.grcId).filter(Boolean))];
  const grcs = grcIds.length
    ? await Grc.find({ _id: { $in: grcIds } }).select('_id grcNumber').lean()
    : [];
  const grcNumberById = Object.fromEntries(grcs.map((g) => [String(g._id), g.grcNumber]));

  return json({
    rows: rows.map((r) => ({
      _id: String(r._id),
      /* Barcode No is the stored barcodeNo ("9A1163"); the composed
         barcodeGenerated ("G1319 * 05183 * 1 * 1") comes back as itself */
      barcodeNo: r.barcodeNo || '',
      barcodeGenerated: r.barcodeGenerated || '',
      itemCode: r.itemCode || '',
      itemId: r.printDescription || r.supplierDescription || r.itemCode || '',
      description: r.printDescription || r.supplierDescription || '',
      hsn: r.hsn || '',
      gst: Number(String(r.gst || '').match(/[\d.]+/)?.[0] || 0),
      quantity: Number(r.qty) || 0,
      rsp: Number(r.retailPrice) || 0,
      ...(canSeeCostAndSupplier ? {
        cp: Number(r.finalNet || r.purRate) || 0,
        grcNo: grcNumberById[r.grcId] || '',
      } : {}),
      /* The mobile app writes the staff-uploaded photo straight onto the
         barcode row, so it arrives with the row - no join, no second
         collection. Units that never got one fall back to the photo shipped
         under public/ for that barcode. */
      productImageUrl: imageUrl(r.imageUrl || r.filePath || '', r.barcodeGenerated || r.barcodeNo, r.oldBarcode),
    })),
    labels: {},
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    perPage,
  });

  
}

/* was a byte-for-byte copy of lib/inventory's imageUrl() - it has since grown
   the public/ barcode-photo fallback, and a second copy would not have it */

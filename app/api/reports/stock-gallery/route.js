import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import Item from '@/models/Item';
import ProductImage from '@/models/ProductImage';
import ProductGroup from '@/models/ProductGroup';
import CompanyLocation from '@/models/CompanyLocation';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { imageUrl } from '@/lib/inventory';
import { requireSession } from '@/lib/session';
import { json, num, r2, requireReportScope, pageOf, barcodeLocationFilter } from '@/lib/reports';
import { supplierKeysForFilters, loadSupplierMap, idVariants, resolveGroupHierarchy } from '@/lib/stockPosition';
import { resolveAgeDays } from '@/lib/stockAge';
import { Supplier } from '@/lib/contacts';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { escapeRegex } from '@/lib/validate';
import { galleryBarcodeLookups, stockGalleryImageResolver } from './images';

/* /api/reports/stock-gallery

   The Stock Gallery's data: one card per barcode, company, location and
   unit. Duplicate IN_STOCK rows for that barcode/location are combined.
   Stock Image Report retains its existing item-level grouping.

   Each Stock Gallery card is the aggregate of its barcode's stock rows:
     QOH           = SUM(qtyNum, falling back to qty)
     Stock Value   = SUM(unit qty x unit cost)   - cost per UNIT, not an average
                     of the item, so a mixed-rate item is valued correctly
     Purchase Rate = Stock Value / QOH
     RSP           = the highest retail price among the units
     Age           = the oldest unit (stockAge when the import supplied it,
                     else counted from stockDate)

   The gallery keeps each photo and its barcode/item identifiers on the
   same source row. Fallbacks come from the exact mobile barcode record and
   then the matching Item Master record.

   `?units=1&barcodeNo=...` answers the Stock Gallery detail drawer with the
   individual stock rows behind that barcode card.

   PAGINATION IS SERVER-SIDE, like Master Stock Report: count, then read the
   page. The aggregation runs once, with the sort and window inside it. */

const s = (v) => String(v ?? '').trim();

const many = (sp, key) => String(sp.get(key) || '')
  .split(',')
  .map((v) => v.trim())
  .filter(Boolean);

/* String-typed prices and quantities - see lib/stockPosition.js for why
   $convert with onError is used instead of $toDouble. */
const toNum = (input) => ({
  $convert: { input, to: 'double', onError: 0, onNull: 0 },
});

const UNIT_QTY = { $cond: [{ $gt: [toNum('$qtyNum'), 0] }, toNum('$qtyNum'), toNum('$qty')] };
const UNIT_COST = {
  $let: {
    vars: { fn: toNum('$finalNet'), pr: toNum('$purRate') },
    in: { $cond: [{ $gt: ['$$fn', 0] }, '$$fn', '$$pr'] },
  },
};
/* Always derive elapsed IST calendar days from stockDate/createdAt when present
   so age advances dynamically every day rather than freezing on stale stockAge.
   Fall back to stored stockAge only when no date exists. */
const IST_DAY_UTC = (expr) => ({
  $dateFromString: {
    dateString: { $dateToString: { format: '%Y-%m-%d', date: expr, timezone: 'Asia/Kolkata', onNull: null } },
    onError: null,
    onNull: null,
  },
});

const UNIT_AGE = {
  $let: {
    vars: { d: { $ifNull: ['$stockDate', '$createdAt'] } },
    in: {
      $cond: [
        { $ne: ['$$d', null] },
        {
          $max: [
            0,
            {
              $round: [
                { $divide: [{ $subtract: [IST_DAY_UTC('$$NOW'), IST_DAY_UTC('$$d')] }, 86400000] },
                0,
              ],
            },
          ],
        },
        '$stockAge',
      ],
    },
  },
};

const CURRENT_LOCATION = {
  $convert: { input: '$currentLocationId', to: 'string', onError: '', onNull: '' },
};
const EFFECTIVE_LOCATION = {
  $cond: [
    { $ne: [CURRENT_LOCATION, ''] },
    CURRENT_LOCATION,
    {
      $convert: {
        input: { $ifNull: ['$locationId', ''] },
        to: 'string',
        onError: '',
        onNull: '',
      },
    },
  ],
};
const BARCODE_KEY = {
  $let: {
    vars: {
      barcode: {
        $trim: {
          input: {
            $convert: { input: { $ifNull: ['$barcodeNo', ''] }, to: 'string', onError: '', onNull: '' },
          },
        },
      },
    },
    in: {
      $cond: [
        { $gt: [{ $strLenCP: '$$barcode' }, 0] },
        { $toUpper: '$$barcode' },
        { $concat: ['ROW:', { $toString: '$_id' }] },
      ],
    },
  },
};
const UNIT_KEY = {
  $let: {
    vars: {
      uom: {
        $trim: {
          input: {
            $convert: { input: { $ifNull: ['$uom', ''] }, to: 'string', onError: '', onNull: '' },
          },
        },
      },
    },
    in: {
      $toUpper: {
        $cond: [
          { $gt: [{ $strLenCP: '$$uom' }, 0] },
          '$$uom',
          { $ifNull: ['$uomType', 'PC'] },
        ],
      },
    },
  },
};
const BUSINESS_KEY = {
  $convert: {
    input: { $ifNull: ['$businessId', ''] },
    to: 'string',
    onError: '',
    onNull: '',
  },
};

const CODE_EXPR = {
  $cond: [
    { $gt: [{ $strLenCP: { $ifNull: ['$itemCode', ''] } }, 0] },
    '$itemCode',
    { $ifNull: ['$itemName', ''] },
  ],
};

/* the sorts the screen offers, resolved to aggregation sorts. A name outside
   this map is ignored, never passed through to $sort. */
const SORTS = {
  value: { value: -1, _id: 1 },
  qoh: { qoh: -1, _id: 1 },
  name: { itemName: 1, _id: 1 },
  rsp: { rsp: -1, _id: 1 },
  rate: { avgRate: -1, _id: 1 },
  age: { age: -1, _id: 1 },
};

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  const stockImageReport = sp.get('screen') === 'stock-image';
  await dbConnect();

  const scope = await requireReportScope(session, sp, { allowAllLocations: true });
  if (!scope.ok) return scope.response;
  const { page, perPage } = pageOf(sp);
  const reportScreen = stockImageReport
    ? SCREENS.STOCK_IMAGE_REPORT
    : SCREENS.STOCK_GALLERY_VIEW;

  const denied = await screenDenial({
    session,
    screen: reportScreen,
    label: stockImageReport ? 'the stock image report' : 'the stock gallery',
    action: PERM.READ,
    businessId: scope.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  /* ------------------------------------------------------------- scope --- */
  const filter = { status: BARCODE_STATUS.IN_STOCK };
  /* barcodeLabel keeps its scope as plain strings; location-aware stock views
     use the current location, falling back to the origin for legacy rows. */
  if (scope.businessId) filter.businessId = String(scope.businessId);
  if (scope.finYear) filter.finYear = { $in: [scope.finYear, '', null] };
  const and = [];
  if (stockImageReport && scope.access.isRestricted) {
    const locList = scope.locationId ? [String(scope.locationId)] : scope.locationIds.map(String);
    if (locList.length) {
      and.push({
        $or: [
          { currentLocationId: { $in: locList } },
          { currentLocationId: null, locationId: { $in: locList } },
          { currentLocationId: { $exists: false }, locationId: { $in: locList } },
        ],
      });
    }
  } else if (stockImageReport && scope.locationId) {
    filter.locationId = { $in: [String(scope.locationId), '', null] };
  } else if (!stockImageReport) {
    const locList = scope.access.isRestricted
      ? (scope.locationId ? [String(scope.locationId)] : scope.locationIds.map(String))
      : (scope.locationId ? [String(scope.locationId)] : []);
    const locationClause = locList.length ? barcodeLocationFilter(locList) : null;
    if (locationClause) and.push(locationClause);
  }

  /* SUPPLIER: the row carries only the vendor key, in either spelling. */
  const supplierKeys = await supplierKeysForFilters({
    businessId: scope.businessId,
    supplierPicks: many(sp, 'supplierId'),
    city: s(sp.get('city')),
    cityGroupIds: many(sp, 'cityGroupId'),
    agentPicks: many(sp, 'agentId'),
  });
  if (supplierKeys) and.push({ supplierId: { $in: supplierKeys } });

  /* ITEM picks: id, code or name, because which one a row carries depends on
     which import wrote it. */
  const itemPicks = many(sp, 'itemId').filter((v) => isValidObjectId(v));
  if (itemPicks.length) {
    const pickedVars = idVariants(itemPicks);
    const items = await Item.collection.find(
      { _id: { $in: pickedVars } },
      { projection: { _id: 1, itemCode: 1, name: 1 } },
    ).toArray();
    const itemIdVars = idVariants([...itemPicks, ...items.map((i) => i._id)]);
    const keys = [...new Set(items.flatMap((i) => [s(i.itemCode), s(i.name)]).filter(Boolean))];
    and.push({
      $or: [
        { itemId: { $in: itemIdVars } },
        ...(keys.length ? [{ itemCode: { $in: keys } }, { itemName: { $in: keys } }] : []),
      ],
    });
  }

  /* GROUP / SUBGROUP: expand duplicate same-named groups across companies
     (e.g. 'DUPATTA' vs 'dupatta') + child subgroups + String/ObjectId refs. */
  const groupPicks = many(sp, 'groupId').filter((v) => isValidObjectId(v));
  if (groupPicks.length) {
    const { groupVars, itemIdVars, itemKeys } = await resolveGroupHierarchy(groupPicks);
    and.push({
      $or: [
        { itemId: { $in: itemIdVars } },
        { groupId: { $in: groupVars } },
        ...(itemKeys.length ? [{ itemCode: { $in: itemKeys } }, { itemName: { $in: itemKeys } }] : []),
      ],
    });
  }

  const subGroupPicks = many(sp, 'subGroupId').filter((v) => isValidObjectId(v));
  if (subGroupPicks.length) {
    const { groupVars, itemIdVars, itemKeys } = await resolveGroupHierarchy(subGroupPicks);
    and.push({
      $or: [
        { itemId: { $in: itemIdVars } },
        { groupId: { $in: groupVars } },
        ...(itemKeys.length ? [{ itemCode: { $in: itemKeys } }, { itemName: { $in: itemKeys } }] : []),
      ],
    });
  }

  const search = s(sp.get('search'));
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    const supplierMatches = await Supplier.find({
      ...(scope.businessId ? { businessId: scope.businessId } : {}),
      $or: [
        { businessName: rx },
        { firstName: rx },
        { middleName: rx },
        { lastName: rx },
        { contactId: rx },
      ],
    }).select('_id contactId').lean();
    const supplierSearchKeys = supplierMatches.flatMap((supplier) => [
      String(supplier._id),
      s(supplier.contactId),
    ]).filter(Boolean);
    and.push({
      $or: [
        { itemCode: rx },
        { itemName: rx },
        { barcodeNo: rx },
        { barcodeGenerated: rx },
        { supplierId: rx },
        ...(supplierSearchKeys.length ? [{ supplierId: { $in: supplierSearchKeys } }] : []),
      ],
    });
  }

  if (and.length) filter.$and = and;

  /* --------------------------------------------------- unit detail mode --- */
  if (sp.get('units') === '1') {
    const code = s(sp.get('itemCode'));
    const itemId = s(sp.get('itemId'));
    const barcodeNo = s(sp.get('barcodeNo'));
    const stockRowId = s(sp.get('stockRowId'));
    const stockUom = s(sp.get('stockUom'));
    if (!stockImageReport
      && ((!barcodeNo && !isValidObjectId(stockRowId)) || !sp.has('stockLocationId') || !stockUom)) {
      return json({ error: 'Barcode, location, and unit are required.' }, 422);
    }
    if (stockImageReport && !code && !isValidObjectId(itemId)) {
      return json({ error: 'Item Code is required.' }, 422);
    }
    const uFilter = { ...filter };
    const unitClauses = [...(filter.$and || [])];
    if (!stockImageReport && barcodeNo) {
      unitClauses.push({
        $expr: {
          $eq: [
            {
              $toUpper: {
                $trim: {
                  input: {
                    $convert: {
                      input: { $ifNull: ['$barcodeNo', ''] },
                      to: 'string',
                      onError: '',
                      onNull: '',
                    },
                  },
                },
              },
            },
            barcodeNo.toUpperCase(),
          ],
        },
      });
    } else if (!stockImageReport && isValidObjectId(stockRowId)) {
      unitClauses.push({ _id: new Types.ObjectId(stockRowId) });
    } else if (isValidObjectId(itemId)) {
      unitClauses.push({ $or: [{ itemId }, { itemCode: code }] });
    } else {
      unitClauses.push({ itemCode: code });
    }
    if (!stockImageReport && stockUom) {
      unitClauses.push({ $expr: { $eq: [UNIT_KEY, stockUom.toUpperCase()] } });
    }
    if (!stockImageReport && sp.has('stockLocationId')) {
      const locationId = s(sp.get('stockLocationId'));
      if (locationId) {
        const locationClause = barcodeLocationFilter([locationId]);
        if (locationClause) unitClauses.push(locationClause);
      } else {
        unitClauses.push({
          $and: [
            { $or: [{ currentLocationId: null }, { currentLocationId: { $exists: false } }, { currentLocationId: '' }] },
            { $or: [{ locationId: null }, { locationId: { $exists: false } }, { locationId: '' }] },
          ],
        });
      }
    }
    if (unitClauses.length) uFilter.$and = unitClauses;
    const unitQuery = BarcodeLabel.find(uFilter)
      .sort({ stockDate: -1, _id: -1 });
    if (stockImageReport) unitQuery.limit(200);
    const units = await unitQuery
      .select('_id barcodeNo itemCode itemName qty qtyNum purRate finalNet retailPrice stockAge stockDate imageUrl filePath locationId currentLocationId supplierId batchNo uom uomType')
      .lean();
    const unitLocationIds = stockImageReport
      ? []
      : [...new Set(units
        .map((u) => s(u.currentLocationId || u.locationId))
        .filter(isValidObjectId))];
    const unitLocations = unitLocationIds.length
      ? await CompanyLocation.find({ _id: { $in: unitLocationIds } }).select('name').lean()
      : [];
    const unitLocationNames = new Map(unitLocations.map((location) => [String(location._id), s(location.name)]));
    return json({
      units: units.map((u) => {
        const qtyNum = num(u.qtyNum);
        const qty = stockImageReport
          ? (qtyNum || num(u.qty))
          : (qtyNum > 0 ? qtyNum : num(u.qty));
        const cost = stockImageReport
          ? (num(u.finalNet) || num(u.purRate))
          : (num(u.finalNet) > 0 ? num(u.finalNet) : num(u.purRate));
        const stockDate = u.stockDate || null;
        const age = resolveAgeDays({ stockDate: u.stockDate, createdAt: u.createdAt, stockAge: u.stockAge });
        const locationId = s(u.currentLocationId || u.locationId);
        return {
          id: String(u._id),
          barcodeNo: s(u.barcodeNo),
          itemCode: s(u.itemCode),
          itemName: s(u.itemName),
          qty,
          cost,
          value: qty * cost,
          rsp: num(u.retailPrice),
          age: age === null || age === undefined
            ? null
            : (stockImageReport ? age : Math.max(0, Math.round(num(age)))),
          stockDate,
          batchNo: s(u.batchNo),
          uom: s(u.uom) || s(u.uomType) || 'PC',
          locationId,
          locationName: unitLocationNames.get(locationId) || '',
          imageUrl: imageUrl(u.imageUrl || u.filePath || '', u.barcodeNo),
        };
      }),
      note: stockImageReport && units.length === 200 ? 'Showing the first 200 units.' : '',
    });
  }

  /* --------------------------------------------------------- the cards --- */
  const exprs = [];
  /* ranges are inclusive and compare the CONVERTED number; a blank bound is
     no bound. The non-null guard keeps an unpriced unit out of a "Max" filter
     - null sorts below every number in BSON. */
  const range = (field, minKey, maxKey) => {
    const lo = Number(s(sp.get(minKey)));
    const hi = Number(s(sp.get(maxKey)));
    const hasLo = s(sp.get(minKey)) !== '' && Number.isFinite(lo);
    const hasHi = s(sp.get(maxKey)) !== '' && Number.isFinite(hi);
    if (!hasLo && !hasHi) return;
    exprs.push({ $ne: [field, null] });
    if (hasLo) exprs.push({ $gte: [field, lo] });
    if (hasHi) exprs.push({ $lte: [field, hi] });
  };
  range('$qoh', 'qohMin', 'qohMax');
  range('$rsp', 'rspMin', 'rspMax');
  range('$avgRate', 'rateMin', 'rateMax');
  range('$age', 'ageMin', 'ageMax');

  const isExport = sp.get('export') === '1';
  const galleryPhotos = !stockImageReport && !isExport;
  const EXPORT_CAP = 20000;
  const EXPORT_PAGE_MAX = 20000;
  const allowed = perPage;
  const sort = SORTS[s(sp.get('sort'))] || SORTS.value;

  /* Exports are read in windows too. Returning every matching card inside one
     $facet builds a single BSON document, and MongoDB caps a document at 16 MB
     (and a $facet result at 100 MB). A large location - Temple Fabrics alone
     holds more than 40,000 in-stock barcodes - crosses both limits, so its
     export failed while the paginated report loaded normally. The client walks
     these windows with ?export=1&exportPerPage=... until it has all `total`
     rows, so the export is complete and each response stays small. */
  const exportPerPage = isExport
    ? Math.min(EXPORT_PAGE_MAX, Math.max(1, Math.floor(Number(sp.get('exportPerPage')) || EXPORT_PAGE_MAX)))
    : 0;
  const exportOffset = isExport ? (page - 1) * exportPerPage : 0;
  /* The Stock Image Report has always capped its export at 20,000 rows; keep
     that cap while still reading it in windows. The Stock Gallery is uncapped. */
  const exportRemaining = stockImageReport ? Math.max(0, EXPORT_CAP - exportOffset) : Infinity;
  const exportLimit = isExport ? Math.min(exportPerPage, exportRemaining) : 0;
  const rowsStage = isExport
    ? (exportLimit > 0
      ? [{ $sort: sort }, { $skip: exportOffset }, { $limit: exportLimit }]
      /* An empty $facet sub-pipeline passes EVERY input document through.
         A window past the Stock Image Report's cap must yield no rows, so
         match a deliberately impossible expression instead of using []. */
      : [{ $match: { $expr: { $eq: [1, 0] } } }])
    : [{ $sort: sort }, { $skip: (page - 1) * allowed }, { $limit: allowed }];

  const pipeline = [
    { $match: filter },
    ...(galleryPhotos ? [{ $set: {
      _hasGalleryPhoto: { $or: [
        { $ne: [{ $ifNull: ['$imageUrl', ''] }, ''] },
        { $ne: [{ $ifNull: ['$filePath', ''] }, ''] },
      ] },
    } }] : []),
    {
      $group: {
        _id: stockImageReport
          ? {
            item: { $ifNull: ['$itemId', CODE_EXPR] },
            uom: { $ifNull: ['$uomType', 'PC'] },
          }
          : {
              business: BUSINESS_KEY,
            location: EFFECTIVE_LOCATION,
            barcode: BARCODE_KEY,
            unit: UNIT_KEY,
          },
        itemCode: { $first: '$itemCode' },
        itemName: { $first: '$itemName' },
        uomType: { $first: '$uomType' },
        uom: { $max: '$uom' },
        unit: { $first: stockImageReport ? { $ifNull: ['$uomType', 'PC'] } : UNIT_KEY },
        qoh: { $sum: UNIT_QTY },
        value: { $sum: { $multiply: [UNIT_QTY, UNIT_COST] } },
        rate: { $max: UNIT_COST },
        rsp: { $max: toNum('$retailPrice') },
        age: { $max: UNIT_AGE },
        supplierKeys: { $addToSet: '$supplierId' },
        ...(stockImageReport && !isExport ? {
          image: { $max: '$imageUrl' },
          filePath: { $max: '$filePath' },
        } : {}),
        ...(galleryPhotos ? {
          galleryPhoto: { $top: {
            sortBy: { _hasGalleryPhoto: -1, updatedAt: -1, _id: 1 },
            output: {
              imageUrl: '$imageUrl', filePath: '$filePath', itemId: '$itemId', itemCode: '$itemCode',
              barcodeNo: '$barcodeNo', barcodeGenerated: '$barcodeGenerated',
            },
          } },
          galleryItemIds: { $addToSet: '$itemId' },
          galleryItemCodes: { $addToSet: '$itemCode' },
          galleryBarcodes: { $addToSet: '$barcodeGenerated' },
        } : {}),
        barcodeNo: { $first: '$barcodeNo' },
        barcodeGenerated: { $first: '$barcodeGenerated' },
        itemId: { $max: '$itemId' },
        locationId: { $first: EFFECTIVE_LOCATION },
        stockRowId: { $first: { $toString: '$_id' } },
      },
    },
    {
      $addFields: {
        avgRate: { $cond: [{ $gt: ['$qoh', 0] }, { $divide: ['$value', '$qoh'] }, 0] },
      },
    },
    ...(exprs.length ? [{ $match: { $expr: exprs.length === 1 ? exprs[0] : { $and: exprs } } }] : []),
    {
      $facet: {
        rows: rowsStage,
        total: [{ $count: 'n' }],
        summary: [{
          $group: {
            _id: { $ifNull: ['$unit', 'PC'] },
            qoh: { $sum: '$qoh' },
            value: { $sum: '$value' },
          },
        }],
      },
    },
  ];

  let facet;
  try {
    [facet] = await BarcodeLabel.aggregate(pipeline).allowDiskUse(true);
  } catch (err) {
    /* Do not hide the database's reason behind a generic "could not export":
       a timeout, an oversized document and a bad filter all look the same to
       the screen otherwise. */
    console.error('[stock-gallery] report query failed', {
      business: scope.businessId,
      location: scope.locationId,
      export: isExport,
      page,
      message: err?.message,
    });
    return json({
      error: `${isExport ? 'Could not export Stock Gallery' : 'Could not run that report'}: ${err?.message || 'database error'}`,
      code: 'STOCK_GALLERY_QUERY_FAILED',
    }, 500);
  }
  const total = facet?.total?.[0]?.n || 0;
  const summaryByUom = (facet?.summary || []).map((row) => ({
    uom: s(row._id) || 'PC',
    quantity: r2(row.qoh),
  }));
  const totalStockValue = r2((facet?.summary || []).reduce((total, row) => total + num(row.value), 0));
  const raw = facet?.rows || [];

  /* ---- one batched pass for the names, groups, suppliers and images ---- */
  const ids = raw.flatMap(r => [r.itemId, ...(r.galleryItemIds || [])]).map(s).filter(isValidObjectId);
  const codes = [...new Set(raw.flatMap((r) => [s(r.itemCode), s(r.itemName), ...(r.galleryItemCodes || []).map(s)]).filter(Boolean))];

  const itemOr = [];
  if (ids.length) itemOr.push({ _id: { $in: [...new Set(ids)] } });
  if (codes.length) itemOr.push({ itemCode: { $in: codes } }, { name: { $in: codes } });
  const itemDocs = itemOr.length
    ? await Item.find({ $or: itemOr }).select('itemCode name image subGroupId businessId').lean()
    : [];

  const itemById = new Map();
  const itemByCode = new Map();
  itemDocs.forEach((i) => {
    itemById.set(String(i._id), i);
    if (s(i.itemCode)) itemByCode.set(s(i.itemCode), i);
    if (s(i.name)) itemByCode.set(s(i.name), i);
  });

  const subGroupIds = [...new Set(itemDocs.map((i) => i.subGroupId).filter(Boolean).map(String))];
  const subGroups = subGroupIds.length
    ? await ProductGroup.find({ _id: { $in: subGroupIds } }).select('name parentId').lean()
    : [];
  const parentIds = [...new Set(subGroups.map((g) => g.parentId).filter(Boolean).map(String))];
  const parents = parentIds.length
    ? await ProductGroup.find({ _id: { $in: parentIds } }).select('name').lean()
    : [];
  const parentName = new Map(parents.map((p) => [String(p._id), s(p.name)]));
  const groupById = new Map(subGroups.map((g) => [
    String(g._id),
    { group: g.parentId ? (parentName.get(String(g.parentId)) || '') : '', subGroup: s(g.name) },
  ]));

  const cardSupplierKeys = [...new Set(raw.flatMap((row) => row.supplierKeys || []).map(s).filter(Boolean))];
  const vendors = await loadSupplierMap(cardSupplierKeys, scope.businessId);

  const imageBarcodeKeys = galleryPhotos ? galleryBarcodeLookups(raw)
    : isExport ? [] : [...new Set(raw.map((row) => s(row.barcodeGenerated)).filter(Boolean))];
  const imageItemCodes = stockImageReport && !isExport
    ? [...new Set(raw.map((row) => s(row.itemCode)).filter(Boolean))] : [];
  const imageLookups = [];
  if (imageBarcodeKeys.length) imageLookups.push({ barcodeGenerated: { $in: imageBarcodeKeys } });
  if (imageItemCodes.length) imageLookups.push({ itemCode: { $in: imageItemCodes } });
  const productImages = imageLookups.length
    ? await ProductImage.find({ $or: imageLookups })
      .sort({ updatedAt: -1, _id: -1 })
      .select('barcodeGenerated itemCode imageUrl filePath businessId locationId')
      .lean()
    : [];
  const productImageByBarcode = new Map();
  const productImageByItemCode = new Map();
  if (stockImageReport) productImages.forEach((photo) => {
    const url = imageUrl(s(photo.imageUrl) || s(photo.filePath));
    if (!url) return;
    const barcode = s(photo.barcodeGenerated).toLowerCase();
    const itemCode = s(photo.itemCode).toLowerCase();
    if (barcode && !productImageByBarcode.has(barcode)) productImageByBarcode.set(barcode, url);
    if (itemCode && !productImageByItemCode.has(itemCode)) productImageByItemCode.set(itemCode, url);
  });
  const galleryImages = galleryPhotos ? stockGalleryImageResolver(itemDocs, productImages) : null;

  const cardLocationIds = stockImageReport
    ? []
    : [...new Set(raw
      .map((row) => s(row.locationId))
      .filter(isValidObjectId))];
  const cardLocations = cardLocationIds.length
    ? await CompanyLocation.find({ _id: { $in: cardLocationIds } }).select('name').lean()
    : [];
  const cardLocationNames = new Map(cardLocations.map((location) => [String(location._id), s(location.name)]));

  const cards = raw.map((r) => {
    const item = (r.itemId && itemById.get(String(r.itemId)))
      || (s(r.itemCode) && itemByCode.get(s(r.itemCode)))
      || (s(r.itemName) && itemByCode.get(s(r.itemName)))
      || null;
    const groups = item?.subGroupId ? groupById.get(String(item.subGroupId)) : null;
    const supplierList = [...new Set((r.supplierKeys || []).map(s).filter(Boolean))]
      .map((key) => vendors.get(key))
      .filter(Boolean);
    const qoh = r2(r.qoh);
    const value = r2(r.value);
    const rowBarcodeImage = stockImageReport && !isExport ? imageUrl(s(r.image) || s(r.filePath), s(r.barcodeNo)) : '';
    const imageCandidates = galleryImages?.(r) || [];
    return {
      cardKey: stockImageReport
        ? ''
        : [s(r._id?.business), s(r._id?.location), s(r._id?.barcode), s(r._id?.unit)].join('|'),
      itemId: item ? String(item._id) : '',
      itemCode: s(item?.itemCode) || s(r.itemCode) || '',
      /* Item Master name wins: barcodeLabel.itemName is unreliable on legacy
         rows and can hold the barcode itself, which is what put "11A1078" in
         the name slot. Only fall back to the row's own fields after that. */
      itemName: s(item?.name) || s(r.itemName) || s(r.itemCode) || '',
      groupName: groups?.group || '',
      subGroupName: groups?.subGroup || '',
      suppliers: supplierList,
      supplier: supplierList.map((supplier) => supplier.name).filter(Boolean).join(', '),
      supplierCode: supplierList.map((supplier) => supplier.code).filter(Boolean).join(', '),
      qoh,
      uom: stockImageReport ? (s(r.uomType) || 'PC') : (s(r.uom) || s(r.uomType) || 'PC'),
      purchaseRate: qoh > 0 ? r2(value / qoh) : r2(r.rate),
      rsp: r2(r.rsp),
      stockValue: value,
      age: r.age === null || r.age === undefined ? null : Math.max(0, Math.round(r.age)),
      barcodeNo: s(r.barcodeNo),
      barcodeValue: s(r.barcodeGenerated) || s(r.barcodeNo),
      stockRowId: s(r.stockRowId),
      locationId: stockImageReport ? '' : s(r.locationId),
      locationName: stockImageReport
        ? ''
        : (cardLocationNames.get(s(r.locationId)) || (s(r.locationId) ? s(r.locationId) : 'Unassigned')),
      ...(galleryPhotos ? { imageCandidates } : {}),
      imageUrl: !stockImageReport ? (imageCandidates[0] || '')
        : productImageByBarcode.get(s(r.barcodeGenerated).toLowerCase())
        || productImageByItemCode.get(s(item?.itemCode || r.itemCode).toLowerCase())
        || rowBarcodeImage
        || imageUrl(s(item?.image)),
    };
  });
  const responseCards = isExport
    ? cards.map((card) => ({
      itemCode: card.itemCode,
      itemName: card.itemName,
      groupName: card.groupName,
      subGroupName: card.subGroupName,
      supplier: card.supplier,
      supplierCode: card.supplierCode,
      qoh: card.qoh,
      uom: card.uom,
      purchaseRate: card.purchaseRate,
      rsp: card.rsp,
      stockValue: card.stockValue,
      age: card.age,
      barcodeNo: card.barcodeNo,
      locationName: card.locationName,
    }))
    : cards;

  return json({
    tiles: {
      totalProducts: total,
      totalQtyByUom: summaryByUom,
      totalValue: totalStockValue,
    },
    sections: [{ key: 'items', rows: responseCards, count: total }],
    total,
    pages: Math.max(1, Math.ceil(total / allowed)),
    page,
    perPage: allowed,
    ...(isExport ? { exportPerPage, exportOffset } : {}),
  });
}

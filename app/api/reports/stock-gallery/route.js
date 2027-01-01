// import { isValidObjectId, Types } from 'mongoose';
// import dbConnect from '@/lib/db';
// import Item from '@/models/Item';
// import Business from '@/models/Business';
// import ProductImage from '@/models/ProductImage';
// import ProductGroup from '@/models/ProductGroup';
// import CompanyLocation from '@/models/CompanyLocation';
// import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
// import { imageUrl } from '@/lib/inventory';
// import { requireSession } from '@/lib/session';
// import { getSessionLocationAccess } from '@/lib/locationAccess';
// import { isCashierRole, ROLES } from '@/lib/roles';
// import { json, num, r2, requireReportScope, pageOf, barcodeLocationFilter } from '@/lib/reports';
// import { supplierKeysForFilters, loadSupplierMap, idVariants, resolveGroupHierarchy } from '@/lib/stockPosition';
// import { resolveAgeDays } from '@/lib/stockAge';
// import { Supplier } from '@/lib/contacts';
// import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import { escapeRegex } from '@/lib/validate';
// import Grc from '@/models/Grc';
// import { barcodeSearchPattern } from '@/lib/barcodeValue';
// import { cashierImage } from '@/lib/cashierData';
// import { galleryBarcodeLookups, stockGalleryImageResolver } from './images';

// /* /api/reports/stock-gallery

//    The Stock Gallery's data: one card per barcode, company, location and
//    unit. Duplicate IN_STOCK rows for that barcode/location are combined.
//    Stock Image Report retains its existing item-level grouping.

//    Each Stock Gallery card is the aggregate of its barcode's stock rows:
//      QOH           = SUM(qtyNum, falling back to qty)
//      Stock Value   = SUM(unit qty x unit cost)   - cost per UNIT, not an average
//                      of the item, so a mixed-rate item is valued correctly
//      Purchase Rate = Stock Value / QOH
//      RSP           = the highest retail price among the units
//      Age           = the oldest unit (stockAge when the import supplied it,
//                      else counted from stockDate)

//    The gallery keeps each photo and its barcode/item identifiers on the
//    same source row. Fallbacks come from the exact mobile barcode record and
//    then the matching Item Master record.

//    `?units=1&barcodeNo=...` answers the Stock Gallery detail drawer with the
//    individual stock rows behind that barcode card.

//    PAGINATION IS SERVER-SIDE, like Master Stock Report: count, then read the
//    page. The aggregation runs once, with the sort and window inside it. */

// const s = (v) => String(v ?? '').trim();

// const many = (sp, key) => String(sp.get(key) || '')
//   .split(',')
//   .map((v) => v.trim())
//   .filter(Boolean);

// /* String-typed prices and quantities - see lib/stockPosition.js for why
//    $convert with onError is used instead of $toDouble. */
// const toNum = (input) => ({
//   $convert: { input, to: 'double', onError: 0, onNull: 0 },
// });

// const UNIT_QTY = { $cond: [{ $gt: [toNum('$qtyNum'), 0] }, toNum('$qtyNum'), toNum('$qty')] };
// const UNIT_QTY_WITH_ZERO = {
//   $cond: [
//     { $eq: ['$status', BARCODE_STATUS.SOLD] },
//     0,
//     {
//       $cond: [
//         { $eq: ['$qtyNum', 0] },
//         0,
//         UNIT_QTY,
//       ],
//     },
//   ],
// };
// const UNIT_COST = {
//   $let: {
//     vars: { fn: toNum('$finalNet'), pr: toNum('$purRate') },
//     in: { $cond: [{ $gt: ['$$fn', 0] }, '$$fn', '$$pr'] },
//   },
// };
// /* Always derive elapsed IST calendar days from stockDate/createdAt when present
//    so age advances dynamically every day rather than freezing on stale stockAge.
//    Fall back to stored stockAge only when no date exists. */
// const IST_DAY_UTC = (expr) => ({
//   $dateFromString: {
//     dateString: { $dateToString: { format: '%Y-%m-%d', date: expr, timezone: 'Asia/Kolkata', onNull: null } },
//     onError: null,
//     onNull: null,
//   },
// });

// const UNIT_AGE = {
//   $let: {
//     vars: { d: { $ifNull: ['$stockDate', '$createdAt'] } },
//     in: {
//       $cond: [
//         { $ne: ['$$d', null] },
//         {
//           $max: [
//             0,
//             {
//               $round: [
//                 { $divide: [{ $subtract: [IST_DAY_UTC('$$NOW'), IST_DAY_UTC('$$d')] }, 86400000] },
//                 0,
//               ],
//             },
//           ],
//         },
//         '$stockAge',
//       ],
//     },
//   },
// };

// const CURRENT_LOCATION = {
//   $convert: { input: '$currentLocationId', to: 'string', onError: '', onNull: '' },
// };
// const EFFECTIVE_LOCATION = {
//   $cond: [
//     { $ne: [CURRENT_LOCATION, ''] },
//     CURRENT_LOCATION,
//     {
//       $convert: {
//         input: { $ifNull: ['$locationId', ''] },
//         to: 'string',
//         onError: '',
//         onNull: '',
//       },
//     },
//   ],
// };
// const BARCODE_KEY = {
//   $let: {
//     vars: {
//       barcode: {
//         $trim: {
//           input: {
//             $convert: { input: { $ifNull: ['$barcodeNo', ''] }, to: 'string', onError: '', onNull: '' },
//           },
//         },
//       },
//     },
//     in: {
//       $cond: [
//         { $gt: [{ $strLenCP: '$$barcode' }, 0] },
//         { $toUpper: '$$barcode' },
//         { $concat: ['ROW:', { $toString: '$_id' }] },
//       ],
//     },
//   },
// };
// const UNIT_KEY = {
//   $let: {
//     vars: {
//       uom: {
//         $trim: {
//           input: {
//             $convert: { input: { $ifNull: ['$uom', ''] }, to: 'string', onError: '', onNull: '' },
//           },
//         },
//       },
//     },
//     in: {
//       $toUpper: {
//         $cond: [
//           { $gt: [{ $strLenCP: '$$uom' }, 0] },
//           '$$uom',
//           { $ifNull: ['$uomType', 'PC'] },
//         ],
//       },
//     },
//   },
// };
// const BUSINESS_KEY = {
//   $convert: {
//     input: { $ifNull: ['$businessId', ''] },
//     to: 'string',
//     onError: '',
//     onNull: '',
//   },
// };

// const CODE_EXPR = {
//   $cond: [
//     { $gt: [{ $strLenCP: { $ifNull: ['$itemCode', ''] } }, 0] },
//     '$itemCode',
//     { $ifNull: ['$itemName', ''] },
//   ],
// };

// /* the sorts the screen offers, resolved to aggregation sorts. A name outside
//    this map is ignored, never passed through to $sort. */
// const SORTS = {
//   value: { value: -1, _id: 1 },
//   qoh: { qoh: -1, _id: 1 },
//   name: { itemName: 1, _id: 1 },
//   rsp: { rsp: -1, _id: 1 },
//   rate: { avgRate: -1, _id: 1 },
//   age: { age: -1, _id: 1 },
// };

// const AGE_CATEGORIES = {
//   fast: { label: 'Fast', min: 0, max: 30 },
//   med: { label: 'Med', min: 31, max: 90 },
//   slow: { label: 'Slow', min: 91, max: 180 },
//   old: { label: 'Old', min: 181, max: 365 },
//   older: { label: 'Older', min: 366, max: null },
// };

// function ageCategoryOf(days) {
//   if (days === null || days === undefined || !Number.isFinite(Number(days))) return '';
//   const d = Math.max(0, Math.round(Number(days)));
//   if (d <= 30) return 'Fast';
//   if (d <= 90) return 'Med';
//   if (d <= 180) return 'Slow';
//   if (d <= 365) return 'Old';
//   return 'Older';
// }

// const isAdminPricingRole = (role) => {
//   const r = s(role);
//   return r === ROLES.SUPER_ADMIN || r === ROLES.ADMIN;
// };

// const PRICE_FILTER_PARAMS = ['rateMin', 'rateMax'];
// const hasPhotoReference = (field) => ({
//   $ne: [{ $trim: { input: { $convert: { input: field, to: 'string', onError: '', onNull: '' } } } }, ''],
// });

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const sp = new URL(req.url).searchParams;
//   const stockImageReport = sp.get('screen') === 'stock-image';
//   const cashier = isCashierRole(session.role);
//   const canViewPurchasePricing = isAdminPricingRole(session.role);
//   const canViewSupplierDescription = !stockImageReport && canViewPurchasePricing;
//   const visibleBarcode = (value) => {
//     const barcode = s(value);
//     return cashier && barcode.includes('*') ? '' : barcode;
//   };
//   await dbConnect();

//   /* Local Business Company & Location metadata for the Library filters.
//      Strictly scoped to the user's authorized companies & locations so the
//      page never needs to mutate the global top-bar selection. */
//   if (!stockImageReport && sp.get('meta') === '1') {
//     const access = await getSessionLocationAccess(session);
//     const metaBizId = access.isRestricted ? (access.allowedBusinessIds?.[0] || '') : '';
//     const denied = await screenDenial({
//       session,
//       screen: SCREENS.STOCK_GALLERY_VIEW,
//       label: 'the library',
//       action: PERM.READ,
//       businessId: metaBizId,
//     });
//     if (denied) return json({ error: denied.message, code: denied.code }, 403);

//     const bizFilter = access.isRestricted ? { _id: { $in: access.allowedBusinessIds } } : {};
//     const locFilter = access.isRestricted ? { _id: { $in: access.allowedLocationIds } } : {};
//     const [bizRows, locRows] = await Promise.all([
//       Business.find(bizFilter).select('_id name businessPrintName isMainBranch').sort({ isMainBranch: -1, name: 1 }).lean(),
//       CompanyLocation.find(locFilter).select('_id name businessId').sort({ name: 1 }).lean(),
//     ]);
//     return json({
//       businesses: bizRows.map((b) => ({
//         value: String(b._id),
//         label: s(b.name) || s(b.businessPrintName) || '(untitled)',
//         isDefault: Boolean(b.isMainBranch),
//       })),
//       locations: locRows.map((l) => ({
//         value: String(l._id),
//         label: s(l.name) || '(untitled)',
//         businessId: l.businessId ? String(l.businessId) : '',
//       })),
//       canViewPurchasePricing,
//       canViewSupplierDescription,
//     });
//   }

//   let scope;
//   let effectiveBizIds = [];
//   let effectiveLocIds = [];
//   if (stockImageReport) {
//     scope = await requireReportScope(session, sp, { allowAllLocations: true });
//     if (!scope.ok) return scope.response;
//     effectiveBizIds = scope.businessId ? [String(scope.businessId)] : [];
//     effectiveLocIds = scope.locationId ? [String(scope.locationId)] : [];
//   } else {
//     const access = await getSessionLocationAccess(session);
//     const rawBizList = sp.has('businessIds') ? many(sp, 'businessIds') : many(sp, 'business');
//     const bizAll = sp.get('allCompanies') === '1'
//       || (rawBizList.length === 1 && rawBizList[0].toLowerCase() === 'all');
//     const requestedBizIds = bizAll ? [] : rawBizList.filter((v) => v.toLowerCase() !== 'all');
//     if (requestedBizIds.some((id) => !isValidObjectId(id))) {
//       return json({ error: 'Invalid or unauthorized company selection.', code: 'FORBIDDEN_BUSINESS' }, 403);
//     }
//     if (access.isRestricted && requestedBizIds.some((id) => !access.allowedBusinessIdSet.has(id))) {
//       return json({ error: 'Your account is not authorized to access one or more selected companies.', code: 'FORBIDDEN_BUSINESS' }, 403);
//     }

//     const rawLocList = many(sp, 'location');
//     const locAll = sp.get('allLocations') === '1'
//       || (rawLocList.length === 1 && rawLocList[0].toLowerCase() === 'all');
//     const requestedLocIds = locAll ? [] : rawLocList.filter((v) => v.toLowerCase() !== 'all');
//     if (requestedLocIds.some((id) => !isValidObjectId(id))) {
//       return json({ error: 'Invalid or unauthorized location selection.', code: 'WRONG_LOCATION' }, 403);
//     }
//     if (access.isRestricted && requestedLocIds.some((id) => !access.allowedLocationIdSet.has(id))) {
//       return json({ error: 'Your account is not assigned to one or more selected locations.', code: 'WRONG_LOCATION' }, 403);
//     }

//     effectiveBizIds = requestedBizIds.length
//       ? requestedBizIds
//       : (access.isRestricted ? access.allowedBusinessIds : []);

//     if (requestedLocIds.length && effectiveBizIds.length && access.isRestricted) {
//       const allowedBizSet = new Set(effectiveBizIds);
//       const mismatch = requestedLocIds.some((id) => {
//         const meta = access.locationById.get(id);
//         return meta?.businessId && !allowedBizSet.has(meta.businessId);
//       });
//       if (mismatch) {
//         return json({ error: 'Selected location does not belong to the selected company.', code: 'LOCATION_COMPANY_MISMATCH' }, 403);
//       }
//     }

//     effectiveLocIds = requestedLocIds.length
//       ? requestedLocIds
//       : (access.isRestricted
//         ? access.allowedLocations
//           .filter((l) => !effectiveBizIds.length || effectiveBizIds.includes(l.businessId))
//           .map((l) => l.locationId)
//         : []);

//     if (access.isRestricted && !effectiveLocIds.length) {
//       return json({ error: 'Your account has no authorized locations in the selected company.', code: 'WRONG_LOCATION' }, 403);
//     }

//     scope = {
//       ok: true,
//       access,
//       businessId: effectiveBizIds.length === 1 ? effectiveBizIds[0] : null,
//       locationId: effectiveLocIds.length === 1 ? effectiveLocIds[0] : null,
//       finYear: sp.get('finYear') || '',
//     };
//   }

//   const { page, perPage } = pageOf(sp);
//   const reportScreen = stockImageReport
//     ? SCREENS.STOCK_IMAGE_REPORT
//     : SCREENS.STOCK_GALLERY_VIEW;

//   const denied = await screenDenial({
//     session,
//     screen: reportScreen,
//     label: stockImageReport ? 'the stock image report' : 'the library',
//     action: PERM.READ,
//     businessId: scope.businessId || (scope.access?.allowedBusinessIds?.[0] || ''),
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   /* Purchase-rate filters are restricted. RSP is a selling price. */
//   if (!stockImageReport && !canViewPurchasePricing) {
//     const hasRestrictedFilter = PRICE_FILTER_PARAMS.some((k) => s(sp.get(k)) !== '');
//     if (hasRestrictedFilter) {
//       return json({
//         error: 'Available for Admin users only.',
//         code: 'PRICE_FILTER_FORBIDDEN',
//       }, 403);
//     }
//   }

//   /* ------------------------------------------------------------- scope --- */
//   const noImageOnly = !stockImageReport && sp.get('noImage') === '1';
//   const includeZeroStock = !stockImageReport && sp.get('zeroStock') === '1';
//   const barcodeQuery = !stockImageReport && sp.get('units') !== '1' ? s(sp.get('barcodeNo')) : '';
//   const grcNoQuery = !stockImageReport ? s(sp.get('grcNo')) : '';
//   const unitQtyExpr = includeZeroStock ? UNIT_QTY_WITH_ZERO : UNIT_QTY;

//   const filter = {
//     status: includeZeroStock
//       ? { $in: [BARCODE_STATUS.IN_STOCK, BARCODE_STATUS.SOLD] }
//       : BARCODE_STATUS.IN_STOCK,
//   };
//   /* barcodeLabel keeps its scope as plain strings; location-aware stock views
//      use the current location, falling back to the origin for legacy rows. */
//   if (stockImageReport) {
//     if (scope.businessId) filter.businessId = String(scope.businessId);
//   } else if (effectiveBizIds.length === 1) {
//     filter.businessId = String(effectiveBizIds[0]);
//   } else if (effectiveBizIds.length > 1) {
//     filter.businessId = { $in: effectiveBizIds.map(String) };
//   }
//   if (scope.finYear) filter.finYear = { $in: [scope.finYear, '', null] };
//   const and = [];
//   if (stockImageReport && scope.access.isRestricted) {
//     const locList = scope.locationId ? [String(scope.locationId)] : scope.locationIds.map(String);
//     if (locList.length) {
//       and.push({
//         $or: [
//           { currentLocationId: { $in: locList } },
//           { currentLocationId: null, locationId: { $in: locList } },
//           { currentLocationId: { $exists: false }, locationId: { $in: locList } },
//         ],
//       });
//     }
//   } else if (stockImageReport && scope.locationId) {
//     filter.locationId = { $in: [String(scope.locationId), '', null] };
//   } else if (!stockImageReport) {
//     const locationClause = effectiveLocIds.length ? barcodeLocationFilter(effectiveLocIds.map(String)) : null;
//     if (locationClause) and.push(locationClause);
//   }

//   /* SUPPLIER: the row carries only the vendor key, in either spelling. */
//   const supplierKeys = await supplierKeysForFilters({
//     businessId: scope.businessId,
//     supplierPicks: many(sp, 'supplierId'),
//     ...(!cashier ? {
//       city: s(sp.get('city')),
//       cityGroupIds: many(sp, 'cityGroupId'),
//       agentPicks: many(sp, 'agentId'),
//     } : {}),
//   });
//   if (supplierKeys) and.push({ supplierId: { $in: supplierKeys } });

//   /* ITEM picks: id, code or name, because which one a row carries depends on
//      which import wrote it. */
//   const itemPicks = many(sp, 'itemId').filter((v) => isValidObjectId(v));
//   if (itemPicks.length) {
//     const pickedVars = idVariants(itemPicks);
//     const items = await Item.collection.find(
//       { _id: { $in: pickedVars } },
//       { projection: { _id: 1, itemCode: 1, name: 1 } },
//     ).toArray();
//     const itemIdVars = idVariants([...itemPicks, ...items.map((i) => i._id)]);
//     const keys = [...new Set(items.flatMap((i) => [s(i.itemCode), s(i.name)]).filter(Boolean))];
//     and.push({
//       $or: [
//         { itemId: { $in: itemIdVars } },
//         ...(keys.length ? [{ itemCode: { $in: keys } }, { itemName: { $in: keys } }] : []),
//       ],
//     });
//   }

//   /* GROUP / SUBGROUP: expand duplicate same-named groups across companies
//      (e.g. 'DUPATTA' vs 'dupatta') + child subgroups + String/ObjectId refs. */
//   const groupPicks = many(sp, 'groupId').filter((v) => isValidObjectId(v));
//   if (groupPicks.length) {
//     const { groupVars, itemIdVars, itemKeys } = await resolveGroupHierarchy(groupPicks);
//     and.push({
//       $or: [
//         { itemId: { $in: itemIdVars } },
//         { groupId: { $in: groupVars } },
//         ...(itemKeys.length ? [{ itemCode: { $in: itemKeys } }, { itemName: { $in: itemKeys } }] : []),
//       ],
//     });
//   }

//   const subGroupPicks = many(sp, 'subGroupId').filter((v) => isValidObjectId(v));
//   if (subGroupPicks.length) {
//     const { groupVars, itemIdVars, itemKeys } = await resolveGroupHierarchy(subGroupPicks);
//     and.push({
//       $or: [
//         { itemId: { $in: itemIdVars } },
//         { groupId: { $in: groupVars } },
//         ...(itemKeys.length ? [{ itemCode: { $in: itemKeys } }, { itemName: { $in: itemKeys } }] : []),
//       ],
//     });
//   }

//   const supplierDescQuery = canViewSupplierDescription ? s(sp.get('supplierDescription')) : '';
//   if (supplierDescQuery) {
//     and.push({ supplierDescription: { $regex: escapeRegex(supplierDescQuery), $options: 'i' } });
//   }

//   const designNoQuery = !stockImageReport ? s(sp.get('designNo')) : '';
//   if (designNoQuery) {
//     and.push({ designNo: { $regex: escapeRegex(designNoQuery), $options: 'i' } });
//   }

//   if (barcodeQuery) {
//     const barcodeRx = {
//       $regex: barcodeSearchPattern(barcodeQuery),
//       $options: 'i',
//       ...(cashier ? { $not: /\*/ } : {}),
//     };
//     and.push({
//       $or: [
//         { barcodeNo: barcodeRx },
//         { barcodeGenerated: barcodeRx },
//         { oldBarcode: barcodeRx },
//       ],
//     });
//   }

//   if (grcNoQuery) {
//     const strippedGrc = grcNoQuery.replace(/^GRC\s*/i, '').trim();
//     const grcRx = { $regex: escapeRegex(grcNoQuery), $options: 'i' };
//     const strippedRx = strippedGrc && strippedGrc.toLowerCase() !== grcNoQuery.toLowerCase()
//       ? { $regex: escapeRegex(strippedGrc), $options: 'i' }
//       : null;
//     const grcFilter = {
//       ...(effectiveBizIds.length ? { businessId: { $in: idVariants(effectiveBizIds) } } : {}),
//       $or: [
//         { grcNumber: grcRx },
//         ...(strippedRx ? [{ grcNumber: strippedRx }] : []),
//       ],
//     };
//     const matchedGrcs = await Grc.find(grcFilter).select('_id').lean();
//     const matchedGrcVars = matchedGrcs.length ? idVariants(matchedGrcs.map((g) => g._id)) : [];
//     and.push({
//       $or: [
//         { grcNo: grcRx },
//         ...(strippedRx ? [{ grcNo: strippedRx }] : []),
//         ...(matchedGrcVars.length ? [{ grcId: { $in: matchedGrcVars } }] : []),
//       ],
//     });
//   }

//   const search = s(sp.get('search'));
//   if (search) {
//     const rx = { $regex: escapeRegex(search), $options: 'i' };
//     const barcodeRx = cashier ? { ...rx, $not: /\*/ } : rx;
//     const supplierMatches = canViewPurchasePricing ? await Supplier.find({
//       ...(scope.businessId ? { businessId: scope.businessId } : {}),
//       $or: [
//         { businessName: rx },
//         { firstName: rx },
//         { middleName: rx },
//         { lastName: rx },
//         { contactId: rx },
//       ],
//     }).select('_id contactId').lean() : [];
//     const supplierSearchKeys = supplierMatches.flatMap((supplier) => [
//       String(supplier._id),
//       s(supplier.contactId),
//     ]).filter(Boolean);
//     and.push({
//       $or: [
//         { itemCode: rx },
//         { itemName: rx },
//         { barcodeNo: barcodeRx },
//         { barcodeGenerated: barcodeRx },
//         ...(canViewPurchasePricing ? [{ supplierId: rx }] : []),
//         ...(supplierSearchKeys.length ? [{ supplierId: { $in: supplierSearchKeys } }] : []),
//       ],
//     });
//   }

//   if (and.length) filter.$and = and;

//   /* --------------------------------------------------- unit detail mode --- */
//   if (sp.get('units') === '1') {
//     const code = s(sp.get('itemCode'));
//     const itemId = s(sp.get('itemId'));
//     const barcodeNo = s(sp.get('barcodeNo'));
//     const stockRowId = s(sp.get('stockRowId'));
//     const stockUom = s(sp.get('stockUom'));
//     if (!stockImageReport
//       && ((!barcodeNo && !isValidObjectId(stockRowId)) || !sp.has('stockLocationId') || !stockUom)) {
//       return json({ error: 'Barcode, location, and unit are required.' }, 422);
//     }
//     if (stockImageReport && !code && !isValidObjectId(itemId)) {
//       return json({ error: 'Item Code is required.' }, 422);
//     }
//     const uFilter = { ...filter };
//     const unitClauses = [...(filter.$and || [])];
//     if (!stockImageReport && barcodeNo) {
//       if (!visibleBarcode(barcodeNo)) {
//         return json({ error: 'Use the unit barcode number.', code: 'INVALID_BARCODE' }, 422);
//       }
//       unitClauses.push({
//         $expr: {
//           $eq: [
//             {
//               $toUpper: {
//                 $trim: {
//                   input: {
//                     $convert: {
//                       input: { $ifNull: ['$barcodeNo', ''] },
//                       to: 'string',
//                       onError: '',
//                       onNull: '',
//                     },
//                   },
//                 },
//               },
//             },
//             barcodeNo.toUpperCase(),
//           ],
//         },
//       });
//     } else if (!stockImageReport && isValidObjectId(stockRowId)) {
//       unitClauses.push({ _id: new Types.ObjectId(stockRowId) });
//     } else if (isValidObjectId(itemId)) {
//       unitClauses.push({ $or: [{ itemId }, { itemCode: code }] });
//     } else {
//       unitClauses.push({ itemCode: code });
//     }
//     if (!stockImageReport && stockUom) {
//       unitClauses.push({ $expr: { $eq: [UNIT_KEY, stockUom.toUpperCase()] } });
//     }
//     if (!stockImageReport && sp.has('stockLocationId')) {
//       const locationId = s(sp.get('stockLocationId'));
//       if (locationId) {
//         const locationClause = barcodeLocationFilter([locationId]);
//         if (locationClause) unitClauses.push(locationClause);
//       } else {
//         unitClauses.push({
//           $and: [
//             { $or: [{ currentLocationId: null }, { currentLocationId: { $exists: false } }, { currentLocationId: '' }] },
//             { $or: [{ locationId: null }, { locationId: { $exists: false } }, { locationId: '' }] },
//           ],
//         });
//       }
//     }
//     if (unitClauses.length) uFilter.$and = unitClauses;
//     const unitQuery = BarcodeLabel.find(uFilter)
//       .sort({ stockDate: -1, _id: -1 });
//     if (stockImageReport) unitQuery.limit(200);
//     const units = await unitQuery
//       .select('_id barcodeNo itemCode itemName qty qtyNum purRate finalNet retailPrice stockAge stockDate imageUrl filePath locationId currentLocationId supplierId batchNo uom uomType status grcId grcNo')
//       .lean();
//     const unitLocationIds = stockImageReport
//       ? []
//       : [...new Set(units
//         .map((u) => s(u.currentLocationId || u.locationId))
//         .filter(isValidObjectId))];
//     const unitLocations = unitLocationIds.length
//       ? await CompanyLocation.find({ _id: { $in: unitLocationIds } }).select('name').lean()
//       : [];
//     const unitLocationNames = new Map(unitLocations.map((location) => [String(location._id), s(location.name)]));
//     const unitGrcIds = stockImageReport
//       ? []
//       : [...new Set(units.map((u) => s(u.grcId)).filter(isValidObjectId))];
//     const unitGrcs = unitGrcIds.length
//       ? await Grc.find({ _id: { $in: unitGrcIds } }).select('grcNumber').lean()
//       : [];
//     const unitGrcNumbers = new Map(unitGrcs.map((g) => [String(g._id), s(g.grcNumber)]));
//     return json({
//       units: units.map((u) => {
//         const qtyNum = num(u.qtyNum);
//         const qty = !stockImageReport && (u.status === BARCODE_STATUS.SOLD || u.qtyNum === 0)
//           ? 0
//           : stockImageReport
//             ? (qtyNum || num(u.qty))
//             : (qtyNum > 0 ? qtyNum : num(u.qty));
//         const cost = stockImageReport
//           ? (num(u.finalNet) || num(u.purRate))
//           : (num(u.finalNet) > 0 ? num(u.finalNet) : num(u.purRate));
//         const stockDate = u.stockDate || null;
//         const age = resolveAgeDays({ stockDate: u.stockDate, createdAt: u.createdAt, stockAge: u.stockAge });
//         const locationId = s(u.currentLocationId || u.locationId);
//         return {
//           id: String(u._id),
//           barcodeNo: visibleBarcode(u.barcodeNo),
//           itemCode: s(u.itemCode),
//           itemName: s(u.itemName),
//           qty,
//           ...(stockImageReport || canViewPurchasePricing ? { cost, value: qty * cost } : {}),
//           rsp: num(u.retailPrice),
//           age: age === null || age === undefined
//             ? null
//             : (stockImageReport ? age : Math.max(0, Math.round(num(age)))),
//           stockDate,
//           batchNo: s(u.batchNo),
//           uom: s(u.uom) || s(u.uomType) || 'PC',
//           status: s(u.status),
//           grcNo: stockImageReport ? '' : (s(u.grcNo) || unitGrcNumbers.get(s(u.grcId)) || ''),
//           locationId,
//           locationName: unitLocationNames.get(locationId) || '',
//           imageUrl: cashier
//             ? cashierImage(imageUrl(u.imageUrl || u.filePath || '', visibleBarcode(u.barcodeNo)))
//             : imageUrl(u.imageUrl || u.filePath || '', u.barcodeNo),
//         };
//       }),
//       note: stockImageReport && units.length === 200 ? 'Showing the first 200 units.' : '',
//       permissions: { canViewPurchasePricing, canViewSupplierDescription },
//     });
//   }

//   /* --------------------------------------------------------- the cards --- */
//   const exprs = [];
//   /* ranges are inclusive and compare the CONVERTED number; a blank bound is
//      no bound. The non-null guard keeps an unpriced unit out of a "Max" filter
//      - null sorts below every number in BSON. */
//   const range = (field, minKey, maxKey) => {
//     const lo = Number(s(sp.get(minKey)));
//     const hi = Number(s(sp.get(maxKey)));
//     const hasLo = s(sp.get(minKey)) !== '' && Number.isFinite(lo);
//     const hasHi = s(sp.get(maxKey)) !== '' && Number.isFinite(hi);
//     if (!hasLo && !hasHi) return;
//     exprs.push({ $ne: [field, null] });
//     if (hasLo) exprs.push({ $gte: [field, lo] });
//     if (hasHi) exprs.push({ $lte: [field, hi] });
//   };
//   range('$qoh', 'qohMin', 'qohMax');
//   range('$rsp', 'rspMin', 'rspMax');
//   if (stockImageReport || canViewPurchasePricing) {
//     range('$avgRate', 'rateMin', 'rateMax');
//   }
//   const ageCat = !stockImageReport ? AGE_CATEGORIES[s(sp.get('ageCategory') || sp.get('age')).toLowerCase()] : null;
//   if (ageCat) {
//     exprs.push({ $ne: ['$age', null] });
//     exprs.push({ $gte: ['$age', ageCat.min] });
//     if (ageCat.max !== null) exprs.push({ $lte: ['$age', ageCat.max] });
//   } else {
//     range('$age', 'ageMin', 'ageMax');
//   }

//   const isExport = sp.get('export') === '1';
//   const galleryPhotos = !stockImageReport && !isExport;
//   const needPhotoCheck = galleryPhotos || noImageOnly;
//   const EXPORT_CAP = 20000;
//   const EXPORT_PAGE_MAX = 20000;
//   const allowed = perPage;
//   const requestedSort = s(sp.get('sort'));
//   const safeSortKey = (!stockImageReport && !canViewPurchasePricing && ['value', 'rate'].includes(requestedSort))
//     ? 'qoh'
//     : requestedSort;
//   const sort = SORTS[safeSortKey] || (!stockImageReport && !canViewPurchasePricing ? SORTS.qoh : SORTS.value);

//   /* Exports are read in windows too. Returning every matching card inside one
//      $facet builds a single BSON document, and MongoDB caps a document at 16 MB
//      (and a $facet result at 100 MB). A large location - Temple Fabrics alone
//      holds more than 40,000 in-stock barcodes - crosses both limits, so its
//      export failed while the paginated report loaded normally. The client walks
//      these windows with ?export=1&exportPerPage=... until it has all `total`
//      rows, so the export is complete and each response stays small. */
//   const exportPerPage = isExport
//     ? Math.min(EXPORT_PAGE_MAX, Math.max(1, Math.floor(Number(sp.get('exportPerPage')) || EXPORT_PAGE_MAX)))
//     : 0;
//   const exportOffset = isExport ? (page - 1) * exportPerPage : 0;
//   /* The Stock Image Report has always capped its export at 20,000 rows; keep
//      that cap while still reading it in windows. The Stock Gallery is uncapped. */
//   const exportRemaining = stockImageReport ? Math.max(0, EXPORT_CAP - exportOffset) : Infinity;
//   const exportLimit = isExport ? Math.min(exportPerPage, exportRemaining) : 0;
//   const rowsStage = isExport
//     ? (exportLimit > 0
//       ? [{ $sort: sort }, { $skip: exportOffset }, { $limit: exportLimit }]
//       /* An empty $facet sub-pipeline passes EVERY input document through.
//          A window past the Stock Image Report's cap must yield no rows, so
//          match a deliberately impossible expression instead of using []. */
//       : [{ $match: { $expr: { $eq: [1, 0] } } }])
//     : [{ $sort: sort }, { $skip: (page - 1) * allowed }, { $limit: allowed }];

//   const pipeline = [
//     { $match: filter },
//     ...(needPhotoCheck ? [{ $set: {
//       _hasGalleryPhoto: { $or: [
//         hasPhotoReference('$imageUrl'),
//         hasPhotoReference('$filePath'),
//       ] },
//     } }] : []),
//     {
//       $group: {
//         _id: stockImageReport
//           ? {
//             item: { $ifNull: ['$itemId', CODE_EXPR] },
//             uom: { $ifNull: ['$uomType', 'PC'] },
//           }
//           : {
//               business: BUSINESS_KEY,
//             location: EFFECTIVE_LOCATION,
//             barcode: BARCODE_KEY,
//             unit: UNIT_KEY,
//           },
//         itemCode: { $first: '$itemCode' },
//         itemName: { $first: '$itemName' },
//         uomType: { $first: '$uomType' },
//         uom: { $max: '$uom' },
//         unit: { $first: stockImageReport ? { $ifNull: ['$uomType', 'PC'] } : UNIT_KEY },
//         qoh: { $sum: unitQtyExpr },
//         value: { $sum: { $multiply: [unitQtyExpr, UNIT_COST] } },
//         rate: { $max: UNIT_COST },
//         rsp: { $max: toNum('$retailPrice') },
//         age: { $max: UNIT_AGE },
//         supplierKeys: { $addToSet: '$supplierId' },
//         ...(!stockImageReport ? {
//           offerPrice: { $max: toNum('$offerPrice') },
//           designNo: { $max: '$designNo' },
//           printDescription: { $max: '$printDescription' },
//           grcId: { $max: '$grcId' },
//           grcNo: { $max: '$grcNo' },
//           ...(canViewSupplierDescription ? { supplierDescription: { $max: '$supplierDescription' } } : {}),
//           ...(canViewPurchasePricing ? { encodedPurRate: { $max: '$encodedPurRate' } } : {}),
//         } : {}),
//         ...(stockImageReport && !isExport ? {
//           image: { $max: '$imageUrl' },
//           filePath: { $max: '$filePath' },
//         } : {}),
//         ...(needPhotoCheck ? {
//           hasLabelPhoto: { $max: '$_hasGalleryPhoto' },
//           galleryBarcodes: { $addToSet: '$barcodeGenerated' },
//         } : {}),
//         ...(noImageOnly ? { galleryUnitNumbers: { $addToSet: '$barcodeNo' } } : {}),
//         ...(galleryPhotos ? {
//           galleryPhoto: { $top: {
//             sortBy: { _hasGalleryPhoto: -1, updatedAt: -1, _id: 1 },
//             output: {
//               imageUrl: '$imageUrl', filePath: '$filePath', itemId: '$itemId', itemCode: '$itemCode',
//               barcodeNo: '$barcodeNo', barcodeGenerated: '$barcodeGenerated',
//             },
//           } },
//           galleryItemIds: { $addToSet: '$itemId' },
//           galleryItemCodes: { $addToSet: '$itemCode' },
//         } : {}),
//         barcodeNo: { $first: '$barcodeNo' },
//         barcodeGenerated: { $first: '$barcodeGenerated' },
//         itemId: { $max: '$itemId' },
//         locationId: { $first: EFFECTIVE_LOCATION },
//         stockRowId: { $first: { $toString: '$_id' } },
//       },
//     },
//     {
//       $addFields: {
//         avgRate: { $cond: [{ $gt: ['$qoh', 0] }, { $divide: ['$value', '$qoh'] }, 0] },
//       },
//     },
//     ...(exprs.length ? [{ $match: { $expr: exprs.length === 1 ? exprs[0] : { $and: exprs } } }] : []),
//     ...(noImageOnly ? [
//       { $match: { hasLabelPhoto: { $ne: true } } },
//       {
//         $set: {
//           _piLookupKeys: {
//             $reduce: {
//               input: { $setUnion: ['$galleryBarcodes', '$galleryUnitNumbers'] },
//               initialValue: [],
//               in: {
//                 $let: {
//                   vars: {
//                     raw: { $trim: { input: { $convert: { input: { $ifNull: ['$$this', ''] }, to: 'string', onError: '', onNull: '' } } } },
//                   },
//                   in: {
//                     $cond: [
//                       { $eq: ['$$raw', ''] },
//                       '$$value',
//                       {
//                         $setUnion: [
//                           '$$value',
//                           ['$$raw', { $replaceAll: { input: '$$raw', find: ' ', replacement: '' } }],
//                         ],
//                       },
//                     ],
//                   },
//                 },
//               },
//             },
//           },
//         },
//       },
//       {
//         $lookup: {
//           from: 'productImage',
//           localField: '_piLookupKeys',
//           foreignField: 'barcodeGenerated',
//           let: { cardBiz: '$_id.business', cardLoc: '$_id.location' },
//           pipeline: [
//             {
//               $match: {
//                 $and: [
//                   {
//                     $expr: { $or: [hasPhotoReference('$imageUrl'), hasPhotoReference('$filePath')] },
//                   },
//                   {
//                     $expr: {
//                       $and: [
//                         { $or: [
//                           { $eq: [{ $convert: { input: { $ifNull: ['$businessId', ''] }, to: 'string', onError: '', onNull: '' } }, ''] },
//                           { $eq: [{ $convert: { input: { $ifNull: ['$businessId', ''] }, to: 'string', onError: '', onNull: '' } }, '$$cardBiz'] },
//                         ] },
//                         { $or: [
//                           { $eq: [{ $convert: { input: { $ifNull: ['$locationId', ''] }, to: 'string', onError: '', onNull: '' } }, ''] },
//                           { $eq: [{ $convert: { input: { $ifNull: ['$locationId', ''] }, to: 'string', onError: '', onNull: '' } }, '$$cardLoc'] },
//                         ] },
//                       ],
//                     },
//                   },
//                 ],
//               },
//             },
//             { $limit: 1 },
//             { $project: { _id: 1 } },
//           ],
//           as: '_piMatch',
//         },
//       },
//       { $match: { '_piMatch.0': { $exists: false } } },
//     ] : []),
//     {
//       $facet: {
//         rows: rowsStage,
//         total: [{ $count: 'n' }],
//         summary: [{
//           $group: {
//             _id: { $ifNull: ['$unit', 'PC'] },
//             qoh: { $sum: '$qoh' },
//             value: { $sum: '$value' },
//           },
//         }],
//       },
//     },
//   ];

//   let facet;
//   try {
//     [facet] = await BarcodeLabel.aggregate(pipeline).allowDiskUse(true);
//   } catch (err) {
//     /* Do not hide the database's reason behind a generic "could not export":
//        a timeout, an oversized document and a bad filter all look the same to
//        the screen otherwise. */
//     console.error('[stock-gallery] report query failed', {
//       business: scope.businessId,
//       location: scope.locationId,
//       export: isExport,
//       page,
//       message: err?.message,
//     });
//     return json({
//       error: `${isExport ? 'Could not export Stock Gallery' : 'Could not run that report'}: ${err?.message || 'database error'}`,
//       code: 'STOCK_GALLERY_QUERY_FAILED',
//     }, 500);
//   }
//   const total = facet?.total?.[0]?.n || 0;
//   const summaryByUom = (facet?.summary || []).map((row) => ({
//     uom: s(row._id) || 'PC',
//     quantity: r2(row.qoh),
//   }));
//   const totalStockValue = r2((facet?.summary || []).reduce((total, row) => total + num(row.value), 0));
//   const raw = facet?.rows || [];

//   /* ---- one batched pass for the names, groups, suppliers and images ---- */
//   const ids = raw.flatMap(r => [r.itemId, ...(r.galleryItemIds || [])]).map(s).filter(isValidObjectId);
//   const codes = [...new Set(raw.flatMap((r) => [s(r.itemCode), s(r.itemName), ...(r.galleryItemCodes || []).map(s)]).filter(Boolean))];

//   const itemOr = [];
//   if (ids.length) itemOr.push({ _id: { $in: [...new Set(ids)] } });
//   if (codes.length) itemOr.push({ itemCode: { $in: codes } }, { name: { $in: codes } });
//   const itemDocs = itemOr.length
//     ? await Item.find({ $or: itemOr }).select('itemCode name image subGroupId businessId').lean()
//     : [];

//   const itemById = new Map();
//   const itemByCode = new Map();
//   itemDocs.forEach((i) => {
//     itemById.set(String(i._id), i);
//     if (s(i.itemCode)) itemByCode.set(s(i.itemCode), i);
//     if (s(i.name)) itemByCode.set(s(i.name), i);
//   });

//   const subGroupIds = [...new Set(itemDocs.map((i) => i.subGroupId).filter(Boolean).map(String))];
//   const subGroups = subGroupIds.length
//     ? await ProductGroup.find({ _id: { $in: subGroupIds } }).select('name parentId').lean()
//     : [];
//   const parentIds = [...new Set(subGroups.map((g) => g.parentId).filter(Boolean).map(String))];
//   const parents = parentIds.length
//     ? await ProductGroup.find({ _id: { $in: parentIds } }).select('name').lean()
//     : [];
//   const parentName = new Map(parents.map((p) => [String(p._id), s(p.name)]));
//   const groupById = new Map(subGroups.map((g) => [
//     String(g._id),
//     { group: g.parentId ? (parentName.get(String(g.parentId)) || '') : '', subGroup: s(g.name) },
//   ]));

//   const cardSupplierKeys = (stockImageReport || canViewPurchasePricing)
//     ? [...new Set(raw.flatMap((row) => row.supplierKeys || []).map(s).filter(Boolean))]
//     : [];
//   const vendors = cardSupplierKeys.length ? await loadSupplierMap(cardSupplierKeys, scope.businessId) : new Map();

//   const imageBarcodeKeys = galleryPhotos ? galleryBarcodeLookups(raw)
//     : isExport ? [] : [...new Set(raw.map((row) => s(row.barcodeGenerated)).filter(Boolean))];
//   const imageItemCodes = stockImageReport && !isExport
//     ? [...new Set(raw.map((row) => s(row.itemCode)).filter(Boolean))] : [];
//   const imageLookups = [];
//   if (imageBarcodeKeys.length) imageLookups.push({ barcodeGenerated: { $in: imageBarcodeKeys } });
//   if (imageItemCodes.length) imageLookups.push({ itemCode: { $in: imageItemCodes } });
//   const productImages = imageLookups.length
//     ? await ProductImage.find({ $or: imageLookups })
//       .sort({ updatedAt: -1, _id: -1 })
//       .select('barcodeGenerated itemCode imageUrl filePath businessId locationId')
//       .lean()
//     : [];
//   const productImageByBarcode = new Map();
//   const productImageByItemCode = new Map();
//   if (stockImageReport) productImages.forEach((photo) => {
//     const url = imageUrl(s(photo.imageUrl) || s(photo.filePath));
//     if (!url) return;
//     const barcode = s(photo.barcodeGenerated).toLowerCase();
//     const itemCode = s(photo.itemCode).toLowerCase();
//     if (barcode && !productImageByBarcode.has(barcode)) productImageByBarcode.set(barcode, url);
//     if (itemCode && !productImageByItemCode.has(itemCode)) productImageByItemCode.set(itemCode, url);
//   });
//   const galleryImages = galleryPhotos ? stockGalleryImageResolver(itemDocs, productImages) : null;

//   const cardLocationIds = stockImageReport
//     ? []
//     : [...new Set(raw
//       .map((row) => s(row.locationId))
//       .filter(isValidObjectId))];
//   const cardLocations = cardLocationIds.length
//     ? await CompanyLocation.find({ _id: { $in: cardLocationIds } }).select('name').lean()
//     : [];
//   const cardLocationNames = new Map(cardLocations.map((location) => [String(location._id), s(location.name)]));

//   const cardGrcIds = stockImageReport
//     ? []
//     : [...new Set(raw.map((row) => s(row.grcId)).filter(isValidObjectId))];
//   const cardGrcs = cardGrcIds.length
//     ? await Grc.find({ _id: { $in: cardGrcIds } }).select('grcNumber').lean()
//     : [];
//   const cardGrcNumbers = new Map(cardGrcs.map((g) => [String(g._id), s(g.grcNumber)]));

//   const cards = raw.map((r) => {
//     const item = (r.itemId && itemById.get(String(r.itemId)))
//       || (s(r.itemCode) && itemByCode.get(s(r.itemCode)))
//       || (s(r.itemName) && itemByCode.get(s(r.itemName)))
//       || null;
//     const groups = item?.subGroupId ? groupById.get(String(item.subGroupId)) : null;
//     const supplierList = [...new Set((r.supplierKeys || []).map(s).filter(Boolean))]
//       .map((key) => vendors.get(key))
//       .filter(Boolean);
//     const qoh = r2(r.qoh);
//     const value = r2(r.value);
//     const rowBarcodeImage = stockImageReport && !isExport ? imageUrl(s(r.image) || s(r.filePath), s(r.barcodeNo)) : '';
//     const rawImageCandidates = galleryImages?.(r) || [];
//     const imageCandidates = cashier ? rawImageCandidates.map(cashierImage).filter(Boolean) : rawImageCandidates;
//     const age = r.age === null || r.age === undefined ? null : Math.max(0, Math.round(r.age));
//     const showPricing = stockImageReport || canViewPurchasePricing;
//     const rawOffer = num(r.offerPrice);
//     return {
//       cardKey: stockImageReport
//         ? ''
//         : [s(r._id?.business), s(r._id?.location), cashier ? s(r.stockRowId) : s(r._id?.barcode), s(r._id?.unit)].join('|'),
//       itemId: item ? String(item._id) : '',
//       itemCode: s(item?.itemCode) || s(r.itemCode) || '',
//       /* Item Master name wins: barcodeLabel.itemName is unreliable on legacy
//          rows and can hold the barcode itself, which is what put "11A1078" in
//          the name slot. Only fall back to the row's own fields after that. */
//       itemName: s(item?.name) || s(r.itemName) || s(r.itemCode) || '',
//       groupName: groups?.group || '',
//       subGroupName: groups?.subGroup || '',
//       ...(showPricing ? {
//         suppliers: supplierList,
//         supplier: supplierList.map((supplier) => supplier.name).filter(Boolean).join(', '),
//         supplierCode: supplierList.map((supplier) => supplier.code).filter(Boolean).join(', '),
//         purchaseRate: qoh > 0 ? r2(value / qoh) : r2(r.rate),
//         stockValue: value,
//       } : {}),
//       qoh,
//       uom: stockImageReport ? (s(r.uomType) || 'PC') : (s(r.uom) || s(r.uomType) || 'PC'),
//       rsp: r2(r.rsp),
//       ...(!stockImageReport ? {
//         offerPrice: rawOffer > 0 ? r2(rawOffer) : 0,
//         designNo: s(r.designNo),
//         printDescription: s(r.printDescription),
//         ageCategory: ageCategoryOf(age),
//         grcNo: s(r.grcNo) || cardGrcNumbers.get(s(r.grcId)) || '',
//         ...(canViewSupplierDescription ? { supplierDescription: s(r.supplierDescription) } : {}),
//         ...(canViewPurchasePricing ? { costPriceCode: s(r.encodedPurRate) } : {}),
//       } : {}),
//       age,
//       barcodeNo: visibleBarcode(r.barcodeNo),
//       barcodeValue: cashier ? visibleBarcode(r.barcodeNo) : (s(r.barcodeGenerated) || s(r.barcodeNo)),
//       stockRowId: s(r.stockRowId),
//       businessId: stockImageReport ? '' : s(r._id?.business),
//       locationId: stockImageReport ? '' : s(r.locationId),
//       locationName: stockImageReport
//         ? ''
//         : (cardLocationNames.get(s(r.locationId)) || (s(r.locationId) ? s(r.locationId) : 'Unassigned')),
//       ...(galleryPhotos ? { imageCandidates } : {}),
//       imageUrl: !stockImageReport ? (imageCandidates[0] || '')
//         : productImageByBarcode.get(s(r.barcodeGenerated).toLowerCase())
//         || productImageByItemCode.get(s(item?.itemCode || r.itemCode).toLowerCase())
//         || rowBarcodeImage
//         || imageUrl(s(item?.image)),
//     };
//   });
//   const responseCards = isExport
//     ? cards.map((card) => ({
//       itemCode: card.itemCode,
//       itemName: card.itemName,
//       groupName: card.groupName,
//       subGroupName: card.subGroupName,
//       ...(stockImageReport || canViewPurchasePricing ? {
//         supplier: card.supplier,
//         supplierCode: card.supplierCode,
//         purchaseRate: card.purchaseRate,
//         stockValue: card.stockValue,
//       } : {}),
//       ...(!stockImageReport ? {
//         offerPrice: card.offerPrice,
//         designNo: card.designNo,
//         printDescription: card.printDescription,
//         ageCategory: card.ageCategory,
//         grcNo: card.grcNo,
//         ...(canViewSupplierDescription ? { supplierDescription: card.supplierDescription } : {}),
//         ...(canViewPurchasePricing ? { costPriceCode: card.costPriceCode } : {}),
//       } : {}),
//       qoh: card.qoh,
//       uom: card.uom,
//       rsp: card.rsp,
//       age: card.age,
//       barcodeNo: card.barcodeNo,
//       locationName: card.locationName,
//     }))
//     : cards;

//   return json({
//     tiles: {
//       totalProducts: total,
//       totalQtyByUom: summaryByUom,
//       ...(stockImageReport || canViewPurchasePricing ? { totalValue: totalStockValue } : {}),
//     },
//     sections: [{ key: 'items', rows: responseCards, count: total }],
//     total,
//     pages: Math.max(1, Math.ceil(total / allowed)),
//     page,
//     perPage: allowed,
//     permissions: { canViewPurchasePricing, canViewSupplierDescription },
//     ...(isExport ? { exportPerPage, exportOffset } : {}),
//   });
// }








import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import Item from '@/models/Item';
import Business from '@/models/Business';
import ProductImage from '@/models/ProductImage';
import ProductGroup from '@/models/ProductGroup';
import CompanyLocation from '@/models/CompanyLocation';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { imageUrl } from '@/lib/inventory';
import { requireSession } from '@/lib/session';
import { getSessionLocationAccess } from '@/lib/locationAccess';
import { isCashierRole, ROLES } from '@/lib/roles';
import { json, num, r2, requireReportScope, pageOf, barcodeLocationFilter } from '@/lib/reports';
import { supplierKeysForFilters, loadSupplierMap, idVariants, resolveGroupHierarchy } from '@/lib/stockPosition';
import { resolveAgeDays } from '@/lib/stockAge';
import { Supplier } from '@/lib/contacts';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { escapeRegex } from '@/lib/validate';
import Grc from '@/models/Grc';
import { barcodeSearchPattern } from '@/lib/barcodeValue';
import { cashierImage } from '@/lib/cashierData';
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
const UNIT_QTY_WITH_ZERO = {
  $cond: [
    { $eq: ['$status', BARCODE_STATUS.SOLD] },
    0,
    {
      $cond: [
        { $eq: ['$qtyNum', 0] },
        0,
        UNIT_QTY,
      ],
    },
  ],
};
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

const AGE_CATEGORIES = {
  fast: { label: 'Fast', min: 0, max: 30 },
  med: { label: 'Med', min: 31, max: 90 },
  slow: { label: 'Slow', min: 91, max: 180 },
  old: { label: 'Old', min: 181, max: 365 },
  older: { label: 'Older', min: 366, max: null },
};

function ageCategoryOf(days) {
  if (days === null || days === undefined || !Number.isFinite(Number(days))) return '';
  const d = Math.max(0, Math.round(Number(days)));
  if (d <= 30) return 'Fast';
  if (d <= 90) return 'Med';
  if (d <= 180) return 'Slow';
  if (d <= 365) return 'Old';
  return 'Older';
}

const isAdminPricingRole = (role) => {
  const r = s(role);
  return r === ROLES.SUPER_ADMIN || r === ROLES.ADMIN;
};

const PRICE_FILTER_PARAMS = ['rateMin', 'rateMax'];
const hasPhotoReference = (field) => ({
  $ne: [{ $trim: { input: { $convert: { input: field, to: 'string', onError: '', onNull: '' } } } }, ''],
});

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  const stockImageReport = sp.get('screen') === 'stock-image';
  const cashier = isCashierRole(session.role);
  const canViewPurchasePricing = isAdminPricingRole(session.role);
  const canViewSupplierDescription = !stockImageReport && s(session.role) === ROLES.SUPER_ADMIN;
  const visibleBarcode = (value) => {
    const barcode = s(value);
    return cashier && barcode.includes('*') ? '' : barcode;
  };
  await dbConnect();

  /* Local Business Company & Location metadata for the Library filters.
     Strictly scoped to the user's authorized companies & locations so the
     page never needs to mutate the global top-bar selection. */
  if (!stockImageReport && sp.get('meta') === '1') {
    const access = await getSessionLocationAccess(session);
    const metaBizId = access.isRestricted ? (access.allowedBusinessIds?.[0] || '') : '';
    const denied = await screenDenial({
      session,
      screen: SCREENS.STOCK_GALLERY_VIEW,
      label: 'the library',
      action: PERM.READ,
      businessId: metaBizId,
    });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);

    const bizFilter = access.isRestricted ? { _id: { $in: access.allowedBusinessIds } } : {};
    const locFilter = access.isRestricted ? { _id: { $in: access.allowedLocationIds } } : {};
    const [bizRows, locRows] = await Promise.all([
      Business.find(bizFilter).select('_id name businessPrintName isMainBranch').sort({ isMainBranch: -1, name: 1 }).lean(),
      CompanyLocation.find(locFilter).select('_id name businessId').sort({ name: 1 }).lean(),
    ]);
    return json({
      businesses: bizRows.map((b) => ({
        value: String(b._id),
        label: s(b.name) || s(b.businessPrintName) || '(untitled)',
        isDefault: Boolean(b.isMainBranch),
      })),
      locations: locRows.map((l) => ({
        value: String(l._id),
        label: s(l.name) || '(untitled)',
        businessId: l.businessId ? String(l.businessId) : '',
      })),
      canViewPurchasePricing,
      canViewSupplierDescription,
    });
  }

  let scope;
  let effectiveBizIds = [];
  let effectiveLocIds = [];
  let combineBranches = false;
  if (stockImageReport) {
    scope = await requireReportScope(session, sp, { allowAllLocations: true });
    if (!scope.ok) return scope.response;
    effectiveBizIds = scope.businessId ? [String(scope.businessId)] : [];
    effectiveLocIds = scope.locationId ? [String(scope.locationId)] : [];
  } else {
    const access = await getSessionLocationAccess(session);
    const rawBizList = sp.has('businessIds') ? many(sp, 'businessIds') : many(sp, 'business');
    const bizAll = sp.get('allCompanies') === '1'
      || (rawBizList.length === 1 && rawBizList[0].toLowerCase() === 'all');
    const requestedBizIds = bizAll ? [] : rawBizList.filter((v) => v.toLowerCase() !== 'all');
    if (requestedBizIds.some((id) => !isValidObjectId(id))) {
      return json({ error: 'Invalid or unauthorized company selection.', code: 'FORBIDDEN_BUSINESS' }, 403);
    }
    if (access.isRestricted && requestedBizIds.some((id) => !access.allowedBusinessIdSet.has(id))) {
      return json({ error: 'Your account is not authorized to access one or more selected companies.', code: 'FORBIDDEN_BUSINESS' }, 403);
    }

    const rawLocList = many(sp, 'location');
    const locAll = sp.get('allLocations') === '1'
      || (rawLocList.length === 1 && rawLocList[0].toLowerCase() === 'all');
    const requestedLocIds = locAll ? [] : rawLocList.filter((v) => v.toLowerCase() !== 'all');
    if (requestedLocIds.some((id) => !isValidObjectId(id))) {
      return json({ error: 'Invalid or unauthorized location selection.', code: 'WRONG_LOCATION' }, 403);
    }
    if (access.isRestricted && requestedLocIds.some((id) => !access.allowedLocationIdSet.has(id))) {
      return json({ error: 'Your account is not assigned to one or more selected locations.', code: 'WRONG_LOCATION' }, 403);
    }

    effectiveBizIds = requestedBizIds.length
      ? requestedBizIds
      : (access.isRestricted ? access.allowedBusinessIds : []);

    if (requestedLocIds.length && effectiveBizIds.length && access.isRestricted) {
      const allowedBizSet = new Set(effectiveBizIds);
      const mismatch = requestedLocIds.some((id) => {
        const meta = access.locationById.get(id);
        return meta?.businessId && !allowedBizSet.has(meta.businessId);
      });
      if (mismatch) {
        return json({ error: 'Selected location does not belong to the selected company.', code: 'LOCATION_COMPANY_MISMATCH' }, 403);
      }
    }

    effectiveLocIds = requestedLocIds.length
      ? requestedLocIds
      : (access.isRestricted
        ? access.allowedLocations
          .filter((l) => !effectiveBizIds.length || effectiveBizIds.includes(l.businessId))
          .map((l) => l.locationId)
        : []);

    if (access.isRestricted && !effectiveLocIds.length) {
      return json({ error: 'Your account has no authorized locations in the selected company.', code: 'WRONG_LOCATION' }, 403);
    }

    combineBranches = !requestedBizIds.length
      && (!access.isRestricted || effectiveBizIds.length > 1 || effectiveLocIds.length > 1);

    scope = {
      ok: true,
      access,
      businessId: effectiveBizIds.length === 1 ? effectiveBizIds[0] : null,
      locationId: effectiveLocIds.length === 1 ? effectiveLocIds[0] : null,
      finYear: sp.get('finYear') || '',
    };
  }

  const { page, perPage } = pageOf(sp);
  const reportScreen = stockImageReport
    ? SCREENS.STOCK_IMAGE_REPORT
    : SCREENS.STOCK_GALLERY_VIEW;

  const denied = await screenDenial({
    session,
    screen: reportScreen,
    label: stockImageReport ? 'the stock image report' : 'the library',
    action: PERM.READ,
    businessId: scope.businessId || (scope.access?.allowedBusinessIds?.[0] || ''),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  /* Purchase-rate filters are restricted. RSP is a selling price. */
  if (!stockImageReport && !canViewPurchasePricing) {
    const hasRestrictedFilter = PRICE_FILTER_PARAMS.some((k) => s(sp.get(k)) !== '');
    if (hasRestrictedFilter) {
      return json({
        error: 'Available for Admin users only.',
        code: 'PRICE_FILTER_FORBIDDEN',
      }, 403);
    }
  }

  /* ------------------------------------------------------------- scope --- */
  const noImageOnly = !stockImageReport && sp.get('noImage') === '1';
  const hasImageOnly = !stockImageReport && !noImageOnly;
  const includeZeroStock = !stockImageReport && sp.get('zeroStock') === '1';
  const barcodeQuery = !stockImageReport && sp.get('units') !== '1' ? s(sp.get('barcodeNo')) : '';
  const grcNoQuery = !stockImageReport ? s(sp.get('grcNo')) : '';
  const unitQtyExpr = includeZeroStock ? UNIT_QTY_WITH_ZERO : UNIT_QTY;

  const filter = {
    status: includeZeroStock
      ? { $in: [BARCODE_STATUS.IN_STOCK, BARCODE_STATUS.SOLD] }
      : BARCODE_STATUS.IN_STOCK,
  };
  /* barcodeLabel keeps its scope as plain strings; location-aware stock views
     use the current location, falling back to the origin for legacy rows. */
  if (stockImageReport) {
    if (scope.businessId) filter.businessId = String(scope.businessId);
  } else if (effectiveBizIds.length === 1) {
    filter.businessId = String(effectiveBizIds[0]);
  } else if (effectiveBizIds.length > 1) {
    filter.businessId = { $in: effectiveBizIds.map(String) };
  }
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
    const locationClause = effectiveLocIds.length ? barcodeLocationFilter(effectiveLocIds.map(String)) : null;
    if (locationClause) and.push(locationClause);
  }

  /* SUPPLIER: the row carries only the vendor key, in either spelling. */
  const supplierKeys = await supplierKeysForFilters({
    businessId: scope.businessId,
    supplierPicks: many(sp, 'supplierId'),
    ...(!cashier ? {
      city: s(sp.get('city')),
      cityGroupIds: many(sp, 'cityGroupId'),
      agentPicks: many(sp, 'agentId'),
    } : {}),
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

  const supplierDescQuery = canViewSupplierDescription ? s(sp.get('supplierDescription')) : '';
  if (supplierDescQuery) {
    and.push({ supplierDescription: { $regex: escapeRegex(supplierDescQuery), $options: 'i' } });
  }

  if (barcodeQuery) {
    const barcodeRx = {
      $regex: barcodeSearchPattern(barcodeQuery),
      $options: 'i',
      ...(cashier ? { $not: /\*/ } : {}),
    };
    and.push({
      $or: [
        { barcodeNo: barcodeRx },
        { barcodeGenerated: barcodeRx },
        { oldBarcode: barcodeRx },
      ],
    });
  }

  if (grcNoQuery) {
    const strippedGrc = grcNoQuery.replace(/^GRC\s*/i, '').trim();
    const grcRx = { $regex: escapeRegex(grcNoQuery), $options: 'i' };
    const strippedRx = strippedGrc && strippedGrc.toLowerCase() !== grcNoQuery.toLowerCase()
      ? { $regex: escapeRegex(strippedGrc), $options: 'i' }
      : null;
    const grcFilter = {
      ...(effectiveBizIds.length ? { businessId: { $in: idVariants(effectiveBizIds) } } : {}),
      $or: [
        { grcNumber: grcRx },
        ...(strippedRx ? [{ grcNumber: strippedRx }] : []),
      ],
    };
    const matchedGrcs = await Grc.find(grcFilter).select('_id').lean();
    const matchedGrcVars = matchedGrcs.length ? idVariants(matchedGrcs.map((g) => g._id)) : [];
    and.push({
      $or: [
        { grcNo: grcRx },
        ...(strippedRx ? [{ grcNo: strippedRx }] : []),
        ...(matchedGrcVars.length ? [{ grcId: { $in: matchedGrcVars } }] : []),
      ],
    });
  }

  const search = s(sp.get('search'));
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    const barcodeRx = cashier ? { ...rx, $not: /\*/ } : rx;
    const supplierMatches = canViewPurchasePricing ? await Supplier.find({
      ...(scope.businessId ? { businessId: scope.businessId } : {}),
      $or: [
        { businessName: rx },
        { firstName: rx },
        { middleName: rx },
        { lastName: rx },
        { contactId: rx },
      ],
    }).select('_id contactId').lean() : [];
    const supplierSearchKeys = supplierMatches.flatMap((supplier) => [
      String(supplier._id),
      s(supplier.contactId),
    ]).filter(Boolean);
    and.push({
      $or: [
        { itemCode: rx },
        { itemName: rx },
        { barcodeNo: barcodeRx },
        { barcodeGenerated: barcodeRx },
        ...(canViewPurchasePricing ? [{ supplierId: rx }] : []),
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
    const combinedUnits = !stockImageReport && sp.get('combined') === '1';
    if (!stockImageReport
      && ((!barcodeNo && !isValidObjectId(stockRowId)) || (!combinedUnits && !sp.has('stockLocationId')) || !stockUom)) {
      return json({ error: 'Barcode, location, and unit are required.' }, 422);
    }
    if (stockImageReport && !code && !isValidObjectId(itemId)) {
      return json({ error: 'Item Code is required.' }, 422);
    }
    const uFilter = { ...filter };
    const unitClauses = [...(filter.$and || [])];
    if (!stockImageReport && barcodeNo) {
      if (!visibleBarcode(barcodeNo)) {
        return json({ error: 'Use the unit barcode number.', code: 'INVALID_BARCODE' }, 422);
      }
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
    if (!stockImageReport && !combinedUnits && sp.has('stockLocationId')) {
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
      .select('_id barcodeNo itemCode itemName qty qtyNum purRate finalNet retailPrice stockAge stockDate imageUrl filePath locationId currentLocationId supplierId batchNo uom uomType status grcId grcNo')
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
    const unitGrcIds = stockImageReport
      ? []
      : [...new Set(units.map((u) => s(u.grcId)).filter(isValidObjectId))];
    const unitGrcs = unitGrcIds.length
      ? await Grc.find({ _id: { $in: unitGrcIds } }).select('grcNumber').lean()
      : [];
    const unitGrcNumbers = new Map(unitGrcs.map((g) => [String(g._id), s(g.grcNumber)]));
    return json({
      units: units.map((u) => {
        const qtyNum = num(u.qtyNum);
        const qty = !stockImageReport && (u.status === BARCODE_STATUS.SOLD || u.qtyNum === 0)
          ? 0
          : stockImageReport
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
          barcodeNo: visibleBarcode(u.barcodeNo),
          itemCode: s(u.itemCode),
          itemName: s(u.itemName),
          qty,
          ...(stockImageReport || canViewPurchasePricing ? { cost, value: qty * cost, rsp: num(u.retailPrice) } : {}),
          age: age === null || age === undefined
            ? null
            : (stockImageReport ? age : Math.max(0, Math.round(num(age)))),
          stockDate,
          batchNo: s(u.batchNo),
          uom: s(u.uom) || s(u.uomType) || 'PC',
          status: s(u.status),
          grcNo: stockImageReport ? '' : (s(u.grcNo) || unitGrcNumbers.get(s(u.grcId)) || ''),
          locationId,
          locationName: unitLocationNames.get(locationId) || '',
          imageUrl: cashier
            ? cashierImage(imageUrl(u.imageUrl || u.filePath || '', visibleBarcode(u.barcodeNo)))
            : imageUrl(u.imageUrl || u.filePath || '', u.barcodeNo),
        };
      }),
      note: stockImageReport && units.length === 200 ? 'Showing the first 200 units.' : '',
      permissions: { canViewPurchasePricing, canViewSupplierDescription },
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
  if (stockImageReport || canViewPurchasePricing) {
    range('$avgRate', 'rateMin', 'rateMax');
  }
  const ageCat = !stockImageReport ? AGE_CATEGORIES[s(sp.get('ageCategory') || sp.get('age')).toLowerCase()] : null;
  if (ageCat) {
    exprs.push({ $ne: ['$age', null] });
    exprs.push({ $gte: ['$age', ageCat.min] });
    if (ageCat.max !== null) exprs.push({ $lte: ['$age', ageCat.max] });
  } else {
    range('$age', 'ageMin', 'ageMax');
  }

  const isExport = sp.get('export') === '1';
  const galleryPhotos = !stockImageReport && !isExport;
  const needPhotoCheck = galleryPhotos || noImageOnly || hasImageOnly;
  const EXPORT_CAP = 20000;
  const EXPORT_PAGE_MAX = 20000;
  const allowed = perPage;
  const requestedSort = s(sp.get('sort'));
  const safeSortKey = (!stockImageReport && !canViewPurchasePricing && ['value', 'rate'].includes(requestedSort))
    ? 'qoh'
    : requestedSort;
  const sort = SORTS[safeSortKey] || (!stockImageReport && !canViewPurchasePricing ? SORTS.qoh : SORTS.value);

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
    ...(needPhotoCheck ? [{ $set: {
      _hasGalleryPhoto: { $or: [
        hasPhotoReference('$imageUrl'),
        hasPhotoReference('$filePath'),
      ] },
    } }] : []),
    {
      $group: {
        _id: stockImageReport
          ? {
            item: { $ifNull: ['$itemId', CODE_EXPR] },
            uom: { $ifNull: ['$uomType', 'PC'] },
          }
          : (combineBranches
            ? {
              barcode: BARCODE_KEY,
              unit: UNIT_KEY,
            }
            : {
              business: BUSINESS_KEY,
              location: EFFECTIVE_LOCATION,
              barcode: BARCODE_KEY,
              unit: UNIT_KEY,
            }),
        itemCode: { $first: '$itemCode' },
        itemName: { $first: '$itemName' },
        uomType: { $first: '$uomType' },
        uom: { $max: '$uom' },
        unit: { $first: stockImageReport ? { $ifNull: ['$uomType', 'PC'] } : UNIT_KEY },
        qoh: { $sum: unitQtyExpr },
        value: { $sum: { $multiply: [unitQtyExpr, UNIT_COST] } },
        rate: { $max: UNIT_COST },
        rsp: { $max: toNum('$retailPrice') },
        age: { $max: UNIT_AGE },
        supplierKeys: { $addToSet: '$supplierId' },
        ...(!stockImageReport ? {
          offerPrice: { $max: toNum('$offerPrice') },
          printDescription: { $max: '$printDescription' },
          grcId: { $max: '$grcId' },
          grcNo: { $max: '$grcNo' },
          ...(canViewSupplierDescription ? { supplierDescription: { $max: '$supplierDescription' } } : {}),
          ...(canViewPurchasePricing ? { encodedPurRate: { $max: '$encodedPurRate' } } : {}),
        } : {}),
        ...(stockImageReport && !isExport ? {
          image: { $max: '$imageUrl' },
          filePath: { $max: '$filePath' },
        } : {}),
        ...(needPhotoCheck ? {
          hasLabelPhoto: { $max: '$_hasGalleryPhoto' },
          galleryBarcodes: { $addToSet: '$barcodeGenerated' },
        } : {}),
        ...(noImageOnly || hasImageOnly ? { galleryUnitNumbers: { $addToSet: '$barcodeNo' } } : {}),
        ...(!stockImageReport || noImageOnly ? {
          businessIds: { $addToSet: BUSINESS_KEY },
          locationIds: { $addToSet: EFFECTIVE_LOCATION },
        } : {}),
        ...(galleryPhotos ? {
          galleryPhoto: { $top: {
            sortBy: { _hasGalleryPhoto: -1, updatedAt: -1, _id: 1 },
            output: {
              imageUrl: '$imageUrl', filePath: '$filePath', itemId: '$itemId', itemCode: '$itemCode',
              barcodeNo: '$barcodeNo', barcodeGenerated: '$barcodeGenerated',
              businessId: BUSINESS_KEY, locationId: EFFECTIVE_LOCATION,
            },
          } },
          galleryItemIds: { $addToSet: '$itemId' },
          galleryItemCodes: { $addToSet: '$itemCode' },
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
    ...(noImageOnly || hasImageOnly ? [
      ...(noImageOnly ? [{ $match: { hasLabelPhoto: { $ne: true } } }] : []),
      {
        $set: {
          _piLookupKeys: {
            $cond: [
              { $eq: ['$hasLabelPhoto', true] },
              [],
              {
                $reduce: {
                  input: { $setUnion: ['$galleryBarcodes', '$galleryUnitNumbers'] },
                  initialValue: [],
                  in: {
                    $let: {
                      vars: {
                        raw: { $trim: { input: { $convert: { input: { $ifNull: ['$$this', ''] }, to: 'string', onError: '', onNull: '' } } } },
                      },
                      in: {
                        $cond: [
                          { $eq: ['$$raw', ''] },
                          '$$value',
                          {
                            $setUnion: [
                              '$$value',
                              ['$$raw', { $replaceAll: { input: '$$raw', find: ' ', replacement: '' } }],
                            ],
                          },
                        ],
                      },
                    },
                  },
                },
              },
            ],
          },
        },
      },
      {
        $lookup: {
          from: 'productImage',
          localField: '_piLookupKeys',
          foreignField: 'barcodeGenerated',
          let: { hasLbl: '$hasLabelPhoto', cardBizIds: '$businessIds', cardLocIds: '$locationIds' },
          pipeline: [
            {
              $match: {
                $and: [
                  { $expr: { $ne: ['$$hasLbl', true] } },
                  {
                    $expr: { $or: [hasPhotoReference('$imageUrl'), hasPhotoReference('$filePath')] },
                  },
                  {
                    $expr: {
                      $and: [
                        { $or: [
                          { $eq: [{ $convert: { input: { $ifNull: ['$businessId', ''] }, to: 'string', onError: '', onNull: '' } }, ''] },
                          { $in: [{ $convert: { input: { $ifNull: ['$businessId', ''] }, to: 'string', onError: '', onNull: '' } }, { $ifNull: ['$$cardBizIds', []] }] },
                        ] },
                        { $or: [
                          { $eq: [{ $convert: { input: { $ifNull: ['$locationId', ''] }, to: 'string', onError: '', onNull: '' } }, ''] },
                          { $in: [{ $convert: { input: { $ifNull: ['$locationId', ''] }, to: 'string', onError: '', onNull: '' } }, { $ifNull: ['$$cardLocIds', []] }] },
                        ] },
                      ],
                    },
                  },
                ],
              },
            },
            { $limit: 1 },
            { $project: { _id: 1 } },
          ],
          as: '_piMatch',
        },
      },
      { $match: noImageOnly
        ? { '_piMatch.0': { $exists: false } }
        : { $or: [{ hasLabelPhoto: true }, { '_piMatch.0': { $exists: true } }] } },
    ] : []),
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

  const cardSupplierKeys = (stockImageReport || canViewPurchasePricing)
    ? [...new Set(raw.flatMap((row) => row.supplierKeys || []).map(s).filter(Boolean))]
    : [];
  const vendors = cardSupplierKeys.length ? await loadSupplierMap(cardSupplierKeys, scope.businessId) : new Map();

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
      .flatMap((row) => (combineBranches ? (row.locationIds || []) : [row.locationId]))
      .map((id) => s(id))
      .filter(isValidObjectId))];
  const cardLocations = cardLocationIds.length
    ? await CompanyLocation.find({ _id: { $in: cardLocationIds } }).select('name').lean()
    : [];
  const cardLocationNames = new Map(cardLocations.map((location) => [String(location._id), s(location.name)]));

  const cardGrcIds = stockImageReport
    ? []
    : [...new Set(raw.map((row) => s(row.grcId)).filter(isValidObjectId))];
  const cardGrcs = cardGrcIds.length
    ? await Grc.find({ _id: { $in: cardGrcIds } }).select('grcNumber').lean()
    : [];
  const cardGrcNumbers = new Map(cardGrcs.map((g) => [String(g._id), s(g.grcNumber)]));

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
    const imageRow = combineBranches ? { ...r, combined: true } : r;
    const rawImageCandidates = galleryImages?.(imageRow) || [];
    const imageCandidates = cashier ? rawImageCandidates.map(cashierImage).filter(Boolean) : rawImageCandidates;
    const age = r.age === null || r.age === undefined ? null : Math.max(0, Math.round(r.age));
    const showPricing = stockImageReport || canViewPurchasePricing;
    const rawOffer = num(r.offerPrice);
    const rowBizIds = [...new Set((r.businessIds || []).map(s).filter(Boolean))];
    const rowLocIds = [...new Set((combineBranches ? (r.locationIds || []) : [r.locationId]).map(s))];
    const resolvedLocationNames = rowLocIds
      .map((id) => (id ? (cardLocationNames.get(id) || id) : 'Unassigned'))
      .filter(Boolean);
    return {
      cardKey: stockImageReport
        ? ''
        : (combineBranches
          ? [s(r._id?.barcode), s(r._id?.unit)].join('|')
          : [s(r._id?.business), s(r._id?.location), cashier ? s(r.stockRowId) : s(r._id?.barcode), s(r._id?.unit)].join('|')),
      itemId: item ? String(item._id) : '',
      itemCode: s(item?.itemCode) || s(r.itemCode) || '',
      /* Item Master name wins: barcodeLabel.itemName is unreliable on legacy
         rows and can hold the barcode itself, which is what put "11A1078" in
         the name slot. Only fall back to the row's own fields after that. */
      itemName: s(item?.name) || s(r.itemName) || s(r.itemCode) || '',
      groupName: groups?.group || '',
      subGroupName: groups?.subGroup || '',
      ...(showPricing ? {
        suppliers: supplierList,
        supplier: supplierList.map((supplier) => supplier.name).filter(Boolean).join(', '),
        supplierCode: supplierList.map((supplier) => supplier.code).filter(Boolean).join(', '),
        purchaseRate: qoh > 0 ? r2(value / qoh) : r2(r.rate),
        stockValue: value,
        rsp: r2(r.rsp),
      } : {}),
      qoh,
      uom: stockImageReport ? (s(r.uomType) || 'PC') : (s(r.uom) || s(r.uomType) || 'PC'),
      ...(!stockImageReport ? {
        ...(showPricing ? { offerPrice: rawOffer > 0 ? r2(rawOffer) : 0 } : {}),
        printDescription: s(r.printDescription),
        ageCategory: ageCategoryOf(age),
        grcNo: s(r.grcNo) || cardGrcNumbers.get(s(r.grcId)) || '',
        ...(canViewSupplierDescription ? { supplierDescription: s(r.supplierDescription) } : {}),
        ...(canViewPurchasePricing ? { costPriceCode: s(r.encodedPurRate) } : {}),
      } : {}),
      age,
      barcodeNo: visibleBarcode(r.barcodeNo),
      barcodeValue: cashier ? visibleBarcode(r.barcodeNo) : (s(r.barcodeGenerated) || s(r.barcodeNo)),
      stockRowId: s(r.stockRowId),
      combined: combineBranches,
      businessId: stockImageReport
        ? ''
        : (combineBranches ? (rowBizIds.length === 1 ? rowBizIds[0] : '') : s(r._id?.business)),
      locationId: stockImageReport
        ? ''
        : (combineBranches
          ? (rowLocIds.filter(Boolean).length === 1 ? rowLocIds.filter(Boolean)[0] : '')
          : s(r.locationId)),
      locationName: stockImageReport
        ? ''
        : (combineBranches
          ? (resolvedLocationNames.join(', ') || 'Unassigned')
          : (cardLocationNames.get(s(r.locationId)) || (s(r.locationId) ? s(r.locationId) : 'Unassigned'))),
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
      ...(stockImageReport || canViewPurchasePricing ? {
        supplier: card.supplier,
        supplierCode: card.supplierCode,
        purchaseRate: card.purchaseRate,
        stockValue: card.stockValue,
        rsp: card.rsp,
      } : {}),
      ...(!stockImageReport ? {
        ...(canViewPurchasePricing ? { offerPrice: card.offerPrice } : {}),
        printDescription: card.printDescription,
        ageCategory: card.ageCategory,
        grcNo: card.grcNo,
        ...(canViewSupplierDescription ? { supplierDescription: card.supplierDescription } : {}),
        ...(canViewPurchasePricing ? { costPriceCode: card.costPriceCode } : {}),
      } : {}),
      qoh: card.qoh,
      uom: card.uom,
      age: card.age,
      barcodeNo: card.barcodeNo,
      locationName: card.locationName,
    }))
    : cards;

  return json({
    tiles: {
      totalProducts: total,
      totalQtyByUom: summaryByUom,
      ...(stockImageReport || canViewPurchasePricing ? { totalValue: totalStockValue } : {}),
    },
    sections: [{ key: 'items', rows: responseCards, count: total }],
    total,
    pages: Math.max(1, Math.ceil(total / allowed)),
    page,
    perPage: allowed,
    permissions: { canViewPurchasePricing, canViewSupplierDescription },
    ...(isExport ? { exportPerPage, exportOffset } : {}),
  });
}


// // import { isValidObjectId } from 'mongoose';
// // import dbConnect from '@/lib/db';
// // import { requireSession } from '@/lib/session';
// // import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
// // import Business from '@/models/Business';
// // import CompanyLocation from '@/models/CompanyLocation';
// // import SalesIncentive from '@/models/SalesIncentive';
// // import { escapeRegex } from '@/lib/validate';
// // import { ACTIONS as PERM } from '@/lib/screenPermission';
// // import { incentiveScope } from '@/lib/salesIncentiveScope';

// // /* /api/sales-incentive - Masters -> Sales Person Incentive (26-12-2026).
// //    GET    list IN_STOCK barcodes, filtered by stockAge from/to, with the
// //           incentive set on each one.
// //    POST   { business, labelIds[], amount, type: 'amount'|'percent' }
// //           set / change the incentive (Rs. or %).
// //    DELETE { business, labelIds[] }  remove the incentive.
// //    business = one company id, or 'all' = every company the user may see
// //    (26-12-2026). Incentives live in their own collection
// //    (models/SalesIncentive.js); barcodeLabel rows are only read, never written. */

// // export const runtime = 'nodejs';

// // const json = (d, st = 200) => Response.json(d, { status: st });
// // const s = (v) => String(v ?? '').trim();
// // const MAX_IDS = 500;

// // function ageNumber(value) {
// //   const raw = s(value);
// //   if (raw === '') return null;
// //   const n = Number(raw);
// //   return Number.isFinite(n) && n >= 0 ? n : NaN;
// // }

// // export async function GET(req) {
// //   const session = await requireSession();
// //   if (!session) return json({ error: 'Unauthorized' }, 401);
// //   await dbConnect();
// //   const sp = new URL(req.url).searchParams;

// //   const location = s(sp.get('location'));
// //   const scoped = await incentiveScope(session, sp.get('business'), location, PERM.READ);
// //   if (scoped.response) return scoped.response;
// //   const { scope, bizMatch, isAll } = scoped;

// //   const ageFrom = ageNumber(sp.get('ageFrom'));
// //   const ageTo = ageNumber(sp.get('ageTo'));
// //   if (Number.isNaN(ageFrom) || Number.isNaN(ageTo)) return json({ error: 'Stock age must be 0 or more days.' }, 400);
// //   if (ageFrom !== null && ageTo !== null && ageFrom > ageTo) {
// //     return json({ error: 'Stock Age From must be less than or equal to Stock Age To.' }, 400);
// //   }

// //   const page = Math.max(1, Number(sp.get('page') || 1) || 1);
// //   const perPage = Math.min(500, Math.max(1, Number(sp.get('perPage') || 100) || 100));

// //   const filter = { status: BARCODE_STATUS.IN_STOCK, ...(bizMatch ? { businessId: bizMatch } : {}) };
// //   const and = [];
// //   if (ageFrom !== null || ageTo !== null) {
// //     filter.stockAge = {
// //       ...(ageFrom !== null ? { $gte: ageFrom } : {}),
// //       ...(ageTo !== null ? { $lte: ageTo } : {}),
// //     };
// //   }
// //   /* location: where the unit is now, falling back to its origin for old
// //      rows - the same rule the stock reports use. */
// //   const locList = scope.locationId ? [String(scope.locationId)] : (scope.locationIds || []).map(String);
// //   if ((location || scope.access?.isRestricted) && locList.length) {
// //     const ids = locList.filter((id) => isValidObjectId(id));
// //     and.push({
// //       $or: [
// //         { currentLocationId: { $in: ids } },
// //         { currentLocationId: null, locationId: { $in: locList } },
// //         { currentLocationId: { $exists: false }, locationId: { $in: locList } },
// //       ],
// //     });
// //   }
// //   const q = s(sp.get('q'));
// //   if (q) {
// //     const rx = new RegExp(escapeRegex(q), 'i');
// //     and.push({ $or: [{ barcodeNo: rx }, { barcodeGenerated: rx }, { itemCode: rx }, { itemName: rx }, { printDescription: rx }] });
// //   }
// //   if (sp.get('onlyIncentive') === '1') {
// //     const withIncentive = await SalesIncentive.find(bizMatch ? { businessId: bizMatch } : {}).select('barcodeLabelId').lean();
// //     and.push({ _id: { $in: withIncentive.map((row) => row.barcodeLabelId) } });
// //   }
// //   if (and.length) filter.$and = and;

// //   const [total, labels] = await Promise.all([
// //     BarcodeLabel.countDocuments(filter),
// //     BarcodeLabel.find(filter)
// //       .select('_id businessId barcodeNo barcodeGenerated itemCode itemName printDescription retailPrice stockAge currentLocationId locationId')
// //       .sort({ stockAge: -1, _id: 1 })
// //       .skip((page - 1) * perPage)
// //       .limit(perPage)
// //       .lean(),
// //   ]);

// //   const labelIds = labels.map((label) => label._id);
// //   const locIds = [...new Set(labels.map((l) => s(l.currentLocationId || l.locationId)).filter(isValidObjectId))];
// //   const bizIds = isAll ? [...new Set(labels.map((l) => s(l.businessId)).filter(isValidObjectId))] : [];
// //   const [incentives, locations, companies] = await Promise.all([
// //     labelIds.length ? SalesIncentive.find({ barcodeLabelId: { $in: labelIds } }).select('barcodeLabelId amount type').lean() : [],
// //     locIds.length ? CompanyLocation.find({ _id: { $in: locIds } }).select('_id name').lean() : [],
// //     bizIds.length ? Business.find({ _id: { $in: bizIds } }).select('_id name').lean() : [],
// //   ]);
// //   const amountById = new Map(incentives.map((row) => [String(row.barcodeLabelId), Number(row.amount) || 0]));
// //   const typeById = new Map(incentives.map((row) => [String(row.barcodeLabelId), row.type === 'percent' ? 'percent' : 'amount']));
// //   const locName = new Map(locations.map((loc) => [String(loc._id), s(loc.name)]));
// //   const bizName = new Map(companies.map((biz) => [String(biz._id), s(biz.name)]));

// //   return json({
// //     rows: labels.map((label) => ({
// //       _id: String(label._id),
// //       company: isAll ? (bizName.get(s(label.businessId)) || '') : undefined,
// //       barcodeNo: s(label.barcodeNo || label.barcodeGenerated),
// //       itemCode: s(label.itemCode),
// //       description: s(label.printDescription || label.itemName),
// //       location: locName.get(s(label.currentLocationId || label.locationId)) || '',
// //       rsp: label.retailPrice === undefined || label.retailPrice === null || s(label.retailPrice) === '' ? null : Number(label.retailPrice),
// //       stockAge: typeof label.stockAge === 'number' ? label.stockAge : null,
// //       incentive: amountById.get(String(label._id)) || 0,
// //       incentiveType: typeById.get(String(label._id)) || '',
// //     })),
// //     total,
// //     page,
// //     perPage,
// //     pages: Math.max(1, Math.ceil(total / perPage)),
// //   });
// // }

// // /* shared checks for POST / DELETE: session, company, permission, ids */
// // async function readWrite(req, action) {
// //   const session = await requireSession();
// //   if (!session) return { response: json({ error: 'Unauthorized' }, 401) };
// //   await dbConnect();
// //   const body = await req.json().catch(() => ({}));
// //   const scoped = await incentiveScope(session, body.business, '', action);
// //   if (scoped.response) return { response: scoped.response };
// //   const ids = [...new Set((Array.isArray(body.labelIds) ? body.labelIds : []).map(s))].filter(isValidObjectId);
// //   if (!ids.length) return { response: json({ error: 'Select at least one barcode.' }, 400) };
// //   if (ids.length > MAX_IDS) return { response: json({ error: `Select at most ${MAX_IDS} barcodes at a time.` }, 400) };
// //   return { session, body, bizMatch: scoped.bizMatch, ids };
// // }

// // const actor = (session) => ({ id: s(session.id), name: s(session.name) });

// // export async function POST(req) {
// //   const ctx = await readWrite(req, PERM.UPDATE);
// //   if (ctx.response) return ctx.response;
// //   const { session, body, bizMatch, ids } = ctx;

// //   const type = body.type === 'percent' ? 'percent' : 'amount';
// //   const amount = Math.round(Number(body.amount) * 100) / 100;
// //   if (type === 'percent' && (!Number.isFinite(amount) || amount <= 0 || amount > 100)) {
// //     return json({ error: 'Enter an incentive % between 0.01 and 100.' }, 400);
// //   }
// //   if (type === 'amount' && (!Number.isFinite(amount) || amount <= 0 || amount > 100000)) {
// //     return json({ error: 'Enter an incentive amount between 0.01 and 100000.' }, 400);
// //   }

// //   const labels = await BarcodeLabel.find({
// //     _id: { $in: ids },
// //     status: BARCODE_STATUS.IN_STOCK,
// //     ...(bizMatch ? { businessId: bizMatch } : {}),
// //   })
// //     .select('_id businessId barcodeNo barcodeGenerated itemCode itemName printDescription stockAge')
// //     .lean();
// //   if (!labels.length) return json({ error: 'None of the selected barcodes are in stock for this company.' }, 400);

// //   const who = actor(session);
// //   await SalesIncentive.bulkWrite(labels.map((label) => ({
// //     updateOne: {
// //       filter: { barcodeLabelId: label._id },
// //       update: {
// //         $set: {
// //           /* each barcode keeps its own company (matters for All Companies) */
// //           businessId: s(label.businessId),
// //           barcodeNo: s(label.barcodeNo || label.barcodeGenerated),
// //           itemCode: s(label.itemCode),
// //           itemName: s(label.printDescription || label.itemName),
// //           stockAge: typeof label.stockAge === 'number' ? label.stockAge : null,
// //           amount,
// //           type,
// //           updatedBy: who,
// //         },
// //         $setOnInsert: { createdBy: who },
// //       },
// //       upsert: true,
// //     },
// //   })));

// //   const skipped = ids.length - labels.length;
// //   return json({
// //     ok: true,
// //     updated: labels.length,
// //     skipped,
// //     message: `Incentive ${type === 'percent' ? `${amount}%` : `Rs. ${amount}`} set on ${labels.length} barcode(s).${skipped ? ` ${skipped} skipped (not in stock).` : ''}`,
// //   });
// // }

// // export async function DELETE(req) {
// //   const ctx = await readWrite(req, PERM.DELETE);
// //   if (ctx.response) return ctx.response;
// //   const { bizMatch, ids } = ctx;
// //   const result = await SalesIncentive.deleteMany({ barcodeLabelId: { $in: ids }, ...(bizMatch ? { businessId: bizMatch } : {}) });
// //   return json({ ok: true, removed: result.deletedCount || 0, message: `Incentive removed from ${result.deletedCount || 0} barcode(s).` });
// // }





// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
// import Business from '@/models/Business';
// import CompanyLocation from '@/models/CompanyLocation';
// import SalesIncentive from '@/models/SalesIncentive';
// import { escapeRegex } from '@/lib/validate';
// import { ACTIONS as PERM } from '@/lib/screenPermission';
// import { incentiveScope } from '@/lib/salesIncentiveScope';

// /* /api/sales-incentive - Masters -> Sales Person Incentive (26-12-2026).
//    GET    list IN_STOCK barcodes, filtered by stockAge from/to, with the
//           incentive set on each one.
//    POST   { business, labelIds[], amount, type: 'amount'|'percent' }
//           set / change the incentive (Rs. or %).
//    DELETE { business, labelIds[] }  remove the incentive.
//    business = one company id, or 'all' = every company the user may see
//    (26-12-2026). Incentives live in their own collection
//    (models/SalesIncentive.js); barcodeLabel rows are only read, never written. */

// export const runtime = 'nodejs';

// const json = (d, st = 200) => Response.json(d, { status: st });
// const s = (v) => String(v ?? '').trim();
// const MAX_IDS = 500;

// function ageNumber(value) {
//   const raw = s(value);
//   if (raw === '') return null;
//   const n = Number(raw);
//   return Number.isFinite(n) && n >= 0 ? n : NaN;
// }

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);
//   await dbConnect();
//   const sp = new URL(req.url).searchParams;

//   const location = s(sp.get('location'));
//   const scoped = await incentiveScope(session, sp.get('business'), location, PERM.READ);
//   if (scoped.response) return scoped.response;
//   const { scope, bizMatch, isAll } = scoped;

//   // const ageFrom = ageNumber(sp.get('ageFrom'));
//   // const ageTo = ageNumber(sp.get('ageTo'));
//   // if (Number.isNaN(ageFrom) || Number.isNaN(ageTo)) return json({ error: 'Stock age must be 0 or more days.' }, 400);
//   // if (ageFrom !== null && ageTo !== null && ageFrom > ageTo) {
//   //   return json({ error: 'Stock Age From must be less than or equal to Stock Age To.' }, 400);
//   // }
//   /* Stock Date From / To (yyyy-mm-dd) replace Stock Age (user, 31-12-2026).
//      barcodeLabel.stockDate is stored as UTC midnight of the stock day. */
//   const stockFrom = s(sp.get('stockFrom'));
//   const stockTo = s(sp.get('stockTo'));
//   const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00:00.000Z`).getTime());
//   if ((stockFrom && !isDay(stockFrom)) || (stockTo && !isDay(stockTo))) {
//     return json({ error: 'Stock Date must be a valid date.' }, 400);
//   }
//   if (stockFrom && stockTo && stockFrom > stockTo) {
//     return json({ error: 'Stock Date From must not be after Stock Date To.' }, 400);
//   }

//   const page = Math.max(1, Number(sp.get('page') || 1) || 1);
//   const perPage = Math.min(500, Math.max(1, Number(sp.get('perPage') || 100) || 100));

//   const filter = { status: BARCODE_STATUS.IN_STOCK, ...(bizMatch ? { businessId: bizMatch } : {}) };
//   const and = [];
//   // if (ageFrom !== null || ageTo !== null) {
//   //   filter.stockAge = {
//   //     ...(ageFrom !== null ? { $gte: ageFrom } : {}),
//   //     ...(ageTo !== null ? { $lte: ageTo } : {}),
//   //   };
//   // }
//   if (stockFrom || stockTo) {
//     filter.stockDate = {
//       ...(stockFrom ? { $gte: new Date(`${stockFrom}T00:00:00.000Z`) } : {}),
//       ...(stockTo ? { $lte: new Date(`${stockTo}T23:59:59.999Z`) } : {}),
//     };
//   }
//   /* location: where the unit is now, falling back to its origin for old
//      rows - the same rule the stock reports use. */
//   const locList = scope.locationId ? [String(scope.locationId)] : (scope.locationIds || []).map(String);
//   if ((location || scope.access?.isRestricted) && locList.length) {
//     const ids = locList.filter((id) => isValidObjectId(id));
//     and.push({
//       $or: [
//         { currentLocationId: { $in: ids } },
//         { currentLocationId: null, locationId: { $in: locList } },
//         { currentLocationId: { $exists: false }, locationId: { $in: locList } },
//       ],
//     });
//   }
//   const q = s(sp.get('q'));
//   if (q) {
//     const rx = new RegExp(escapeRegex(q), 'i');
//     and.push({ $or: [{ barcodeNo: rx }, { barcodeGenerated: rx }, { itemCode: rx }, { itemName: rx }, { printDescription: rx }] });
//   }
//   if (sp.get('onlyIncentive') === '1') {
//     const withIncentive = await SalesIncentive.find(bizMatch ? { businessId: bizMatch } : {}).select('barcodeLabelId').lean();
//     and.push({ _id: { $in: withIncentive.map((row) => row.barcodeLabelId) } });
//   }
//   if (and.length) filter.$and = and;

//   const [total, labels] = await Promise.all([
//     BarcodeLabel.countDocuments(filter),
//     BarcodeLabel.find(filter)
//       // .select('_id businessId barcodeNo barcodeGenerated itemCode itemName printDescription retailPrice stockAge currentLocationId locationId')
//       // .sort({ stockAge: -1, _id: 1 })
//       /* oldest stock first by Stock Date (31-12-2026) */
//       .select('_id businessId barcodeNo barcodeGenerated itemCode itemName printDescription retailPrice stockAge stockDate currentLocationId locationId')
//       .sort({ stockDate: 1, _id: 1 })
//       .skip((page - 1) * perPage)
//       .limit(perPage)
//       .lean(),
//   ]);

//   const labelIds = labels.map((label) => label._id);
//   const locIds = [...new Set(labels.map((l) => s(l.currentLocationId || l.locationId)).filter(isValidObjectId))];
//   const bizIds = isAll ? [...new Set(labels.map((l) => s(l.businessId)).filter(isValidObjectId))] : [];
//   const [incentives, locations, companies] = await Promise.all([
//     labelIds.length ? SalesIncentive.find({ barcodeLabelId: { $in: labelIds } }).select('barcodeLabelId amount type').lean() : [],
//     locIds.length ? CompanyLocation.find({ _id: { $in: locIds } }).select('_id name').lean() : [],
//     bizIds.length ? Business.find({ _id: { $in: bizIds } }).select('_id name').lean() : [],
//   ]);
//   const amountById = new Map(incentives.map((row) => [String(row.barcodeLabelId), Number(row.amount) || 0]));
//   const typeById = new Map(incentives.map((row) => [String(row.barcodeLabelId), row.type === 'percent' ? 'percent' : 'amount']));
//   const locName = new Map(locations.map((loc) => [String(loc._id), s(loc.name)]));
//   const bizName = new Map(companies.map((biz) => [String(biz._id), s(biz.name)]));

//   return json({
//     rows: labels.map((label) => ({
//       _id: String(label._id),
//       company: isAll ? (bizName.get(s(label.businessId)) || '') : undefined,
//       barcodeNo: s(label.barcodeNo || label.barcodeGenerated),
//       itemCode: s(label.itemCode),
//       description: s(label.printDescription || label.itemName),
//       location: locName.get(s(label.currentLocationId || label.locationId)) || '',
//       rsp: label.retailPrice === undefined || label.retailPrice === null || s(label.retailPrice) === '' ? null : Number(label.retailPrice),
//       stockAge: typeof label.stockAge === 'number' ? label.stockAge : null,
//       stockDate: label.stockDate && !Number.isNaN(new Date(label.stockDate).getTime()) ? new Date(label.stockDate).toISOString().slice(0, 10) : '',
//       incentive: amountById.get(String(label._id)) || 0,
//       incentiveType: typeById.get(String(label._id)) || '',
//     })),
//     total,
//     page,
//     perPage,
//     pages: Math.max(1, Math.ceil(total / perPage)),
//   });
// }

// /* shared checks for POST / DELETE: session, company, permission, ids */
// async function readWrite(req, action) {
//   const session = await requireSession();
//   if (!session) return { response: json({ error: 'Unauthorized' }, 401) };
//   await dbConnect();
//   const body = await req.json().catch(() => ({}));
//   const scoped = await incentiveScope(session, body.business, '', action);
//   if (scoped.response) return { response: scoped.response };
//   const ids = [...new Set((Array.isArray(body.labelIds) ? body.labelIds : []).map(s))].filter(isValidObjectId);
//   if (!ids.length) return { response: json({ error: 'Select at least one barcode.' }, 400) };
//   if (ids.length > MAX_IDS) return { response: json({ error: `Select at most ${MAX_IDS} barcodes at a time.` }, 400) };
//   return { session, body, bizMatch: scoped.bizMatch, ids };
// }

// const actor = (session) => ({ id: s(session.id), name: s(session.name) });

// export async function POST(req) {
//   const ctx = await readWrite(req, PERM.UPDATE);
//   if (ctx.response) return ctx.response;
//   const { session, body, bizMatch, ids } = ctx;

//   const type = body.type === 'percent' ? 'percent' : 'amount';
//   const amount = Math.round(Number(body.amount) * 100) / 100;
//   if (type === 'percent' && (!Number.isFinite(amount) || amount <= 0 || amount > 100)) {
//     return json({ error: 'Enter an incentive % between 0.01 and 100.' }, 400);
//   }
//   if (type === 'amount' && (!Number.isFinite(amount) || amount <= 0 || amount > 100000)) {
//     return json({ error: 'Enter an incentive amount between 0.01 and 100000.' }, 400);
//   }

//   const labels = await BarcodeLabel.find({
//     _id: { $in: ids },
//     status: BARCODE_STATUS.IN_STOCK,
//     ...(bizMatch ? { businessId: bizMatch } : {}),
//   })
//     .select('_id businessId barcodeNo barcodeGenerated itemCode itemName printDescription stockAge')
//     .lean();
//   if (!labels.length) return json({ error: 'None of the selected barcodes are in stock for this company.' }, 400);

//   const who = actor(session);
//   await SalesIncentive.bulkWrite(labels.map((label) => ({
//     updateOne: {
//       filter: { barcodeLabelId: label._id },
//       update: {
//         $set: {
//           /* each barcode keeps its own company (matters for All Companies) */
//           businessId: s(label.businessId),
//           barcodeNo: s(label.barcodeNo || label.barcodeGenerated),
//           itemCode: s(label.itemCode),
//           itemName: s(label.printDescription || label.itemName),
//           stockAge: typeof label.stockAge === 'number' ? label.stockAge : null,
//           amount,
//           type,
//           updatedBy: who,
//         },
//         $setOnInsert: { createdBy: who },
//       },
//       upsert: true,
//     },
//   })));

//   const skipped = ids.length - labels.length;
//   return json({
//     ok: true,
//     updated: labels.length,
//     skipped,
//     message: `Incentive ${type === 'percent' ? `${amount}%` : `Rs. ${amount}`} set on ${labels.length} barcode(s).${skipped ? ` ${skipped} skipped (not in stock).` : ''}`,
//   });
// }

// export async function DELETE(req) {
//   const ctx = await readWrite(req, PERM.DELETE);
//   if (ctx.response) return ctx.response;
//   const { bizMatch, ids } = ctx;
//   const result = await SalesIncentive.deleteMany({ barcodeLabelId: { $in: ids }, ...(bizMatch ? { businessId: bizMatch } : {}) });
//   return json({ ok: true, removed: result.deletedCount || 0, message: `Incentive removed from ${result.deletedCount || 0} barcode(s).` });
// }




import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import SalesIncentive from '@/models/SalesIncentive';
import { escapeRegex } from '@/lib/validate';
import { ACTIONS as PERM } from '@/lib/screenPermission';
import { incentiveScope } from '@/lib/salesIncentiveScope';
import { ageBound, stockAgeAtSale } from '@/lib/salesIncentiveAge';
import { AGE_STOCK_FIELDS, loadIncentiveStockDates } from '@/lib/salesIncentiveStock';
import { istDateRange, istDateString } from '@/lib/stockAge';

/* /api/sales-incentive - Masters -> Sales Person Incentive (26-12-2026).
   GET    list IN_STOCK barcodes, filtered by stockAge from/to, with the
          incentive set on each one.
   POST   { business, labelIds[], amount, type: 'amount'|'percent' }
          set / change the incentive (Rs. or %).
   DELETE { business, labelIds[] }  remove the incentive.
   business = one company id, or 'all' = every company the user may see
   (26-12-2026). Incentives live in their own collection
   (models/SalesIncentive.js); barcodeLabel rows are only read, never written. */

export const runtime = 'nodejs';

const json = (d, st = 200) => Response.json(d, { status: st });
const s = (v) => String(v ?? '').trim();
const MAX_IDS = 500;

function stockLocationFilter(scope) {
  if (!scope.locationId && !scope.access?.isRestricted) return {};
  const locations = (scope.locationId ? [scope.locationId] : scope.locationIds || []).map(String);
  return { $or: [
    { currentLocationId: { $in: locations.filter(isValidObjectId) } },
    { currentLocationId: null, locationId: { $in: locations } },
  ] };
}

async function listByAge(query, today, ageFrom, ageTo, skip, limit) {
  const labels = [];
  let count = 0;
  let batch = [];
  async function includeBatch() {
    const dates = await loadIncentiveStockDates(batch);
    for (const label of batch) {
      const date = dates.get(String(label._id));
      const { stockAge } = stockAgeAtSale(date, today);
      if (stockAge === null || stockAge < (ageFrom ?? 0) || stockAge > (ageTo ?? Infinity)) continue;
      if (count >= skip && labels.length < limit) labels.push({ ...label, incentiveStockDate: date });
      count++;
    }
    batch = [];
  }
  for await (const row of query.cursor({ batchSize: 500 })) {
    batch.push(row);
    if (batch.length === 500) await includeBatch();
  }
  if (batch.length) await includeBatch();
  return [count, labels];
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  await dbConnect();
  const sp = new URL(req.url).searchParams;

  const location = s(sp.get('location'));
  const scoped = await incentiveScope(session, sp.get('business'), location, PERM.READ);
  if (scoped.response) return scoped.response;
  const { scope, bizMatch, isAll } = scoped;

  const ageFrom = ageBound(sp.get('ageFrom'));
  const ageTo = ageBound(sp.get('ageTo'));
  if (Number.isNaN(ageFrom) || Number.isNaN(ageTo)) return json({ error: 'Stock ages must be whole numbers of zero or more.' }, 400);
  if (ageTo !== null && ageTo < (ageFrom ?? 0)) return json({ error: 'Stock Age To must be at least Stock Age From.' }, 400);
  const filterByAge = ageFrom !== null || ageTo !== null;
  const today = istDateString(new Date());

  const page = Math.max(1, ageBound(sp.get('page')) || 1);
  const perPage = Math.min(500, Math.max(1, ageBound(sp.get('perPage')) || 100));

  const filter = { status: BARCODE_STATUS.IN_STOCK, ...(bizMatch ? { businessId: bizMatch } : {}) };
  const and = [stockLocationFilter(scope)];
  if (filterByAge) {
    const range = istDateRange(today, today);
    const latest = new Date(range.end.getTime() - (ageFrom ?? 0) * 86400000);
    if (!Number.isFinite(latest.getTime())) return json({ rows: [], total: 0, page, perPage, pages: 1 });
    const earliest = ageTo === null ? null : new Date(range.start.getTime() - ageTo * 86400000);
    const bounds = { $lte: latest, ...(earliest && Number.isFinite(earliest.getTime()) ? { $gte: earliest } : {}) };
    and.push({ $or: [{ stockDate: bounds }, { stockDate: null }] });
  }
  const q = s(sp.get('q'));
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    and.push({ $or: [{ barcodeNo: rx }, { barcodeGenerated: rx }, { itemCode: rx }, { itemName: rx }, { printDescription: rx }] });
  }
  if (sp.get('onlyIncentive') === '1') {
    const withIncentive = await SalesIncentive.find(bizMatch ? { businessId: bizMatch } : {}).select('barcodeLabelId').lean();
    and.push({ _id: { $in: withIncentive.map((row) => row.barcodeLabelId) } });
  }
  if (and.length) filter.$and = and;

  const skip = (page - 1) * perPage;
  const query = BarcodeLabel.find(filter)
    .select(`_id barcodeNo barcodeGenerated itemCode itemName printDescription retailPrice currentLocationId locationId ${AGE_STOCK_FIELDS}`)
    .sort({ stockDate: 1, _id: 1 }).lean();
  const [total, labels] = filterByAge ? await listByAge(query, today, ageFrom, ageTo, skip, perPage)
    : await Promise.all([BarcodeLabel.countDocuments(filter), query.skip(skip).limit(perPage)]);
  const dates = filterByAge ? null : await loadIncentiveStockDates(labels);

  const labelIds = labels.map((label) => label._id);
  const locIds = [...new Set(labels.map((l) => s(l.currentLocationId || l.locationId)).filter(isValidObjectId))];
  const bizIds = isAll ? [...new Set(labels.map((l) => s(l.businessId)).filter(isValidObjectId))] : [];
  const [incentives, locations, companies] = await Promise.all([
    labelIds.length ? SalesIncentive.find({ barcodeLabelId: { $in: labelIds } }).select('barcodeLabelId amount type').lean() : [],
    locIds.length ? CompanyLocation.find({ _id: { $in: locIds } }).select('_id name').lean() : [],
    bizIds.length ? Business.find({ _id: { $in: bizIds } }).select('_id name').lean() : [],
  ]);
  const amountById = new Map(incentives.map((row) => [String(row.barcodeLabelId), Number(row.amount) || 0]));
  const typeById = new Map(incentives.map((row) => [String(row.barcodeLabelId), row.type === 'percent' ? 'percent' : 'amount']));
  const locName = new Map(locations.map((loc) => [String(loc._id), s(loc.name)]));
  const bizName = new Map(companies.map((biz) => [String(biz._id), s(biz.name)]));

  return json({
    rows: labels.map((label) => {
      const date = filterByAge ? label.incentiveStockDate : dates.get(String(label._id));
      const { stockAge, issue } = stockAgeAtSale(date, today);
      return {
      _id: String(label._id),
      company: isAll ? (bizName.get(s(label.businessId)) || '') : undefined,
      barcodeNo: s(label.barcodeNo || label.barcodeGenerated),
      itemCode: s(label.itemCode),
      description: s(label.printDescription || label.itemName),
      location: locName.get(s(label.currentLocationId || label.locationId)) || '',
      rsp: label.retailPrice === undefined || label.retailPrice === null || s(label.retailPrice) === '' ? null : Number(label.retailPrice),
      stockAge,
      stockDate: istDateString(date),
      ageIssue: issue,
      incentive: amountById.get(String(label._id)) || 0,
      incentiveType: typeById.get(String(label._id)) || '',
      };
    }),
    total,
    page,
    perPage,
    pages: Math.max(1, Math.ceil(total / perPage)),
  });
}

/* shared checks for POST / DELETE: session, company, permission, ids */
async function readWrite(req, action) {
  const session = await requireSession();
  if (!session) return { response: json({ error: 'Unauthorized' }, 401) };
  await dbConnect();
  const body = await req.json().catch(() => ({}));
  const scoped = await incentiveScope(session, body.business, body.location, action);
  if (scoped.response) return { response: scoped.response };
  const ids = [...new Set((Array.isArray(body.labelIds) ? body.labelIds : []).map(s))].filter(isValidObjectId);
  if (!ids.length) return { response: json({ error: 'Select at least one barcode.' }, 400) };
  if (ids.length > MAX_IDS) return { response: json({ error: `Select at most ${MAX_IDS} barcodes at a time.` }, 400) };
  return { session, body, bizMatch: scoped.bizMatch, locationFilter: stockLocationFilter(scoped.scope), ids };
}

const actor = (session) => ({ id: s(session.id), name: s(session.name) });

export async function POST(req) {
  const ctx = await readWrite(req, PERM.UPDATE);
  if (ctx.response) return ctx.response;
  const { session, body, bizMatch, locationFilter, ids } = ctx;

  const type = body.type === 'percent' ? 'percent' : 'amount';
  const amount = Math.round(Number(body.amount) * 100) / 100;
  if (type === 'percent' && (!Number.isFinite(amount) || amount <= 0 || amount > 100)) {
    return json({ error: 'Enter an incentive % between 0.01 and 100.' }, 400);
  }
  if (type === 'amount' && (!Number.isFinite(amount) || amount <= 0 || amount > 100000)) {
    return json({ error: 'Enter an incentive amount between 0.01 and 100000.' }, 400);
  }

  const labels = await BarcodeLabel.find({
    _id: { $in: ids },
    status: BARCODE_STATUS.IN_STOCK,
    ...(bizMatch ? { businessId: bizMatch } : {}),
    ...locationFilter,
  })
    .select('_id businessId barcodeNo barcodeGenerated itemCode itemName printDescription')
    .lean();
  if (!labels.length) return json({ error: 'None of the selected barcodes are in stock for this company.' }, 400);

  const who = actor(session);
  await SalesIncentive.bulkWrite(labels.map((label) => ({
    updateOne: {
      filter: { barcodeLabelId: label._id },
      update: {
        $set: {
          /* each barcode keeps its own company (matters for All Companies) */
          businessId: s(label.businessId),
          barcodeNo: s(label.barcodeNo || label.barcodeGenerated),
          itemCode: s(label.itemCode),
          itemName: s(label.printDescription || label.itemName),
          amount,
          type,
          updatedBy: who,
        },
        $setOnInsert: { createdBy: who },
      },
      upsert: true,
    },
  })));

  const skipped = ids.length - labels.length;
  return json({
    ok: true,
    updated: labels.length,
    skipped,
    message: `Incentive ${type === 'percent' ? `${amount}%` : `Rs. ${amount}`} set on ${labels.length} barcode(s).${skipped ? ` ${skipped} skipped (not in stock).` : ''}`,
  });
}

export async function DELETE(req) {
  const ctx = await readWrite(req, PERM.DELETE);
  if (ctx.response) return ctx.response;
  const { bizMatch, locationFilter, ids } = ctx;
  const labels = await BarcodeLabel.find({ _id: { $in: ids }, ...locationFilter, ...(bizMatch ? { businessId: bizMatch } : {}) }).select('_id').lean();
  const result = await SalesIncentive.deleteMany({ barcodeLabelId: { $in: labels.map((label) => label._id) }, ...(bizMatch ? { businessId: bizMatch } : {}) });
  return json({ ok: true, removed: result.deletedCount || 0, message: `Incentive removed from ${result.deletedCount || 0} barcode(s).` });
}



// import { cashierPosDocument } from '@/lib/cashierData';
// import { isCashierRole } from '@/lib/roles';
// import { isValidObjectId, Types } from 'mongoose';
// import dbConnect from '@/lib/db';
// import PosInvoice from '@/models/PosInvoice';
// import PosReturn from '@/models/PosReturn';
// import { ROLES } from '@/models/User';
// import { normaliseSalesChannel } from '@/lib/salesChannel';
// import Business from '@/models/Business';
// import CompanyLocation from '@/models/CompanyLocation';
// import { Customer } from '@/lib/contacts';
// import PosCounter from '@/models/PosCounter';
// import SalesPerson from '@/models/SalesPerson';
// import StockAdjustment from '@/models/StockAdjustment';
// import { requireSession } from '@/lib/session';
// import { resolveRefLabels } from '@/lib/refLabels';
// import { validate, escapeRegex } from '@/lib/validate';
// import { nextDocNumber } from '@/lib/docnumber';
// import {
//   withTransaction, loadUnits, sellUnits, unitsByCode, InventoryError, BARCODE_STATUS, inHandQty,
// } from '@/lib/inventory';
// import { barcodeKey, sameBarcode } from '@/lib/barcodeValue';
// import { BarcodeLabel } from '@/lib/barcodeLabel';
// import { uomTypeOf } from '@/lib/barcodeUnits';
// import { handler } from '@/lib/apiError';
// import { requirePermission, PERMISSIONS } from '@/lib/rbac';
// import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import LoyaltyLedger from '@/models/LoyaltyLedger';
// import { sortedPage } from '@/lib/listSort';
// import {
//   resolveCustomerLoyalty, pointsBalance, allowedRedemption, redemptionValue, saleLedgerRows,
//   businessTimeZone,
// } from '@/lib/loyalty';
// import { resolveAuthorizedScope, scopeErrorResponse, assertDocumentLocationAccess } from '@/lib/locationAccess';
// import { cashierOwnerId } from '@/lib/posOwnership';
// import { executePosReturnInTransaction } from '@/lib/posReturn';
// import { round2, roundRupee } from '@/lib/posRounding';
// import { resolveServerPosShipment } from '@/lib/posShippingServer';

// /* Permission gate for this screen.

//    THE TILL ITSELF LIVES AT /admin/pos/add, not under this path, but it is
//    the ADD screen of this list - so it answers to this screen's create.

//    POS is also the fallback permission on three shared endpoints
//    (ITEM_LOOKUP_SCREENS and BARCODE_LIST_SCREENS in lib/screenPermission.js),
//    which answer to POS *read*. So a counter role needs read as well as
//    create: without read it could raise a sale but not look an item up to put
//    on it. Read is the ordinary grant for a till operator anyway - a cashier
//    who may not see the day's bills is not a configuration anyone asks for.

//    The older requirePermission(POS_SELL) check on POST stays exactly where it
//    was. This layer only ever narrows, never widens. */
// const POS = { screen: SCREENS.POS, label: 'POS bills' };
// const FIELDS = [];

// /* /api/sell-pos - list + create. */

// const json = (d, s = 200) => Response.json(d, { status: s });
// const PER_PAGE = 10;

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const sp = new URL(req.url).searchParams;
//   await dbConnect();

//   const scope = await resolveAuthorizedScope(session, {
//     businessId: sp.get('business'),
//     locationId: sp.get('location'),
//   });
//   if (!scope.ok) return scopeErrorResponse(scope);

//   const page = Math.max(1, Number(sp.get('page') || 1));
//   const perPage = Math.min(500, Number(sp.get('perPage') || PER_PAGE));

//   /* Only refuses when this role has a saved permission matrix that
//      withholds it - see lib/screenPermission.js. */
//   const denied = await screenDenial({
//     session, ...POS, action: PERM.READ, businessId: scope.businessId || sp.get('business'),
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   const filter = {};
//   if (scope.businessFilter) filter.businessId = scope.businessFilter;
//   if (scope.locationFilter) filter.locationId = scope.locationFilter;
//   const y = sp.get('finYear'); if (y) filter.finYear = y;


//   const from = sp.get('startDate');
//   const to = sp.get('endDate');
//   if (from) filter.date = { ...(filter.date || {}), $gte: new Date(from) };
//   if (to) filter.date = { ...(filter.date || {}), $lte: new Date(to + 'T23:59:59') };

//   /* "unconverted" upstream documents: a GRC with no purchase invoice yet, a
//      GRT with no debit note yet. $eq: null matches missing AND null - passing
//      '' here would be cast against an ObjectId path and throw. */
//   const unconverted = sp.get('unconverted');
//   if (unconverted) filter[unconverted] = { $eq: null };

//   const search = (sp.get('search') || '').trim();
//   if (search) {
//     const rx = { $regex: escapeRegex(search), $options: 'i' };
//     filter.$or = [{ invoiceNo: rx }];
//   }

//   const total = await PosInvoice.countDocuments(filter);

//   /* ------------------------------------------------------------------
//      THE BOXES ABOVE THE LIST, over the WHOLE filtered set rather than the
//      page on screen. Counting the ten rows in view would report a different
//      figure on every page, which is worse than no figure at all - so this is a
//      second round trip on purpose, rather than fetching every invoice just to
//      add up five columns.

//      It follows the filter, so picking a Start and End Date turns these into
//      that day's takings. That is the point of them.

//      THE IDS HAVE TO BE CAST BY HAND. find() and countDocuments() run the
//      filter through the schema, so the id strings off the query string become
//      ObjectIds on the way; aggregate() hands the pipeline straight to the
//      driver with no casting, and the same strings never match an ObjectId
//      field - the count would be right while every total came back 0. The same
//      trap is documented on /api/ic-delivery-challan.
//      ------------------------------------------------------------------ */
//   /* THE CARDS DEFAULT TO TODAY. With no Start/End Date chosen the LIST
//      shows every bill, but the boxes above it read as the day's takings
//      (user, 01-10-2026) - so the summary is narrowed to today's business
//      date unless the operator picked a range, in which case it follows the
//      range exactly as before. Built the same way the client's own date
//      filter builds it, so the two mean the same day. */
//   const hasRange = Boolean(from || to);
//   let summaryFilter = filter;
//   if (!hasRange) {
//     const now = new Date();
//     const p = (n) => String(n).padStart(2, '0');
//     const ymd = now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate());
//     summaryFilter = { ...filter, date: { $gte: new Date(ymd), $lte: new Date(ymd + 'T23:59:59') } };
//   }
//   const summaryCount = hasRange ? total : await PosInvoice.countDocuments(summaryFilter);

//   const idFields = ['businessId', 'locationId', 'customerId', 'counterId'];
//   const toOid = (v) => (typeof v === 'string' && isValidObjectId(v) ? new Types.ObjectId(v) : v);
//   const matchIds = Object.fromEntries(Object.entries(summaryFilter).map(([k, v]) => {
//     if (!idFields.includes(k)) return [k, v];
//     if (typeof v === 'string') return [k, toOid(v)];
//     if (v && typeof v === 'object' && Array.isArray(v.$in)) {
//       return [k, { ...v, $in: v.$in.map(toOid) }];
//     }
//     return [k, v];
//   }));

//   /* Quantity is summed out of the line items, which are Mixed - a qty may be
//      stored as a number or as a string depending on how the line reached the
//      till. $convert with onError/onNull keeps a stray value from failing the
//      whole pipeline and losing every other figure with it. */
//   const [sums] = await PosInvoice.aggregate([
//     { $match: matchIds },
//     {
//       $group: {
//         _id: null,
//         totalAmount: { $sum: { $ifNull: ['$totalAmount', 0] } },
//         paid: { $sum: { $ifNull: ['$paid', 0] } },
//         /* change handed back - `paid` is what the customer HANDED OVER
//            (500 tendered on a 260 bill is paid 500), so the excess over the
//            bill went back across the counter */
//         returned: {
//           $sum: {
//             $max: [0, { $subtract: [{ $ifNull: ['$paid', 0] }, { $ifNull: ['$totalAmount', 0] }] }],
//           },
//         },
//         sellDue: { $sum: { $ifNull: ['$sellDue', 0] } },
//         totalQty: {
//           $sum: {
//             $reduce: {
//               input: { $ifNull: ['$items', []] },
//               initialValue: 0,
//               in: {
//                 $add: [
//                   '$$value',
//                   { $convert: { input: '$$this.qty', to: 'double', onError: 0, onNull: 0 } },
//                 ],
//               },
//             },
//           },
//         },
//       },
//     },
//   ]);

//   const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

//   /* WHAT THE COLLECTED FIGURE WAS PAID WITH, over the same filtered set.

//      Read from the payments rows, the same way the list's own "paid with"
//      line does: only rows carrying an amount count, and a bill with no
//      payment rows at all (older bills, from before Multiple Pay) is counted
//      under its billingType for whatever it has paid. That keeps the
//      breakdown adding up to the Collected total. */
//   const amountOf = { $convert: { input: '$$p.amount', to: 'double', onError: 0, onNull: 0 } };
//   const byMethod = await PosInvoice.aggregate([
//     { $match: matchIds },
//     {
//       $project: {
//         rows: {
//           $let: {
//             vars: {
//               real: {
//                 $filter: {
//                   input: { $cond: [{ $isArray: '$payments' }, '$payments', []] },
//                   as: 'p',
//                   cond: { $gt: [amountOf, 0] },
//                 },
//               },
//             },
//             in: {
//               $cond: [
//                 { $gt: [{ $size: '$$real' }, 0] },
//                 {
//                   $map: {
//                     input: '$$real',
//                     as: 'p',
//                     in: { method: '$$p.method', loyalty: '$$p.loyalty', amount: amountOf },
//                   },
//                 },
//                 [{ method: '$billingType', loyalty: false, amount: { $ifNull: ['$paid', 0] } }],
//               ],
//             },
//           },
//         },
//         /* change given back on this bill - tendered over the bill */
//         change: {
//           $max: [0, { $subtract: [{ $ifNull: ['$paid', 0] }, { $ifNull: ['$totalAmount', 0] }] }],
//         },
//       },
//     },
//   ]);

//   /* Folded into the buckets the counter reads: Cash, UPI (UPI/Card and the
//      wallets added under it on the payment dialog), Loyalty Points, and any
//      other method under its own name - Bank Deposit, Credit and the like. */
//   const UPI_METHODS = ['upi/card', 'upi', 'paytm', 'phonepe', 'gpay'];
//   const paidBy = new Map();
//   const bucketOf = (row) => {
//     const method = String(row?.method || '').trim();
//     const key = method.toLowerCase();
//     return row?.loyalty === true ? 'Loyalty Points'
//       : key === 'cash' ? 'Cash'
//         : UPI_METHODS.includes(key) ? 'UPI'
//           /* Bank Deposit on the payment dialog (and any "bank ..." name) */
//           : key.includes('bank') || key.includes('deposit') ? 'Bank'
//             : method || 'Other';
//   };
//   /* CHANGE GIVEN BACK is taken off each bill (user, 22-10-2026): 200
//      tendered on a 195 bill counts as Cash 195 - the 5 went back across the
//      counter. It comes off that bill's Cash first, then Bank, then UPI, then
//      anything else, never below zero, so the card adds up to what the shop
//      kept. */
//   const CHANGE_ORDER = ['Cash', 'Bank', 'UPI'];
//   byMethod.forEach(({ rows, change }) => {
//     const bill = new Map();
//     (rows || []).forEach((row) => {
//       const bucket = bucketOf(row);
//       bill.set(bucket, (bill.get(bucket) || 0) + (Number(row.amount) || 0));
//     });
//     let left = Number(change) || 0;
//     const order = [...CHANGE_ORDER, ...[...bill.keys()].filter((k) => !CHANGE_ORDER.includes(k))];
//     for (const bucket of order) {
//       if (left <= 0) break;
//       const have = bill.get(bucket) || 0;
//       const off = Math.min(have, left);
//       if (off > 0) { bill.set(bucket, have - off); left -= off; }
//     }
//     bill.forEach((amount, bucket) => paidBy.set(bucket, (paidBy.get(bucket) || 0) + amount));
//   });
//   /* Cash, UPI and Bank are shown on the card (Bank added, user,
//      12-10-2026) - shown even at zero so the card reads the same every day.
//      Loyalty and the rest are still inside the Collected total, just not
//      itemised. */
//   const paidByList = ['Cash', 'UPI', 'Bank'].map((label) => ({ label, amount: round2(paidBy.get(label)) }));
//   /* then the change given back and what stays in hand (user, 13-10-2026):
//      Collected counts the money tendered, so without these the card read
//      more than the bills came to */
//   const returned = round2(sums && sums.returned);
//   /* Return and Net taken off the card (user, 21-10-2026); in their place one
//      Total row = Cash + UPI + Bank, the three rows above it */
//   paidByList.push(
//     { label: 'Total', amount: round2(paidByList.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)) }
//   );

//   /* QTY SOLD SPLIT INTO PIECES AND METRES, over the same filtered set - 15
//      sarees and 10 metres of cloth is not 25 of anything.

//      A line's kind is its own uomType when the till stored one (every
//      barcoded line carries it), otherwise it is read from the free-text UOM
//      by uomTypeOf(), the app's single definition of "is this metres". */
//   const byUom = await PosInvoice.aggregate([
//     { $match: matchIds },
//     { $unwind: '$items' },
//     {
//       $group: {
//         _id: { uomType: '$items.uomType', uom: '$items.uom' },
//         qty: { $sum: { $convert: { input: '$items.qty', to: 'double', onError: 0, onNull: 0 } } },
//       },
//     },
//   ]);
//   const qtyBy = { PC: 0, MTR: 0 };
//   byUom.forEach(({ _id, qty }) => {
//     const stored = String(_id?.uomType || '').trim().toUpperCase();
//     const kind = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(_id?.uom);
//     qtyBy[kind] += Number(qty) || 0;
//   });
//   const qtyByList = [
//     { label: 'Pcs', amount: round2(qtyBy.PC) },
//     { label: 'Mtrs', amount: round2(qtyBy.MTR) },
//   ];

//   /* column-header sort (lib/listSort.js); without ?sortBy= the query
//      below runs exactly as before */
//   const rows = (await sortedPage(PosInvoice, filter, sp, {
//     page,
//     perPage,
//     keys: ['invoiceNo', 'totalAmount'],
//     computed: {
//       /* what the list shows, worked out exactly as the response below does */
//       date: {
//         select: 'date createdAt',
//         value: (d) => (d.date ? new Date(d.date).toISOString() : '') + '|' + (d.createdAt ? new Date(d.createdAt).toISOString() : ''),
//       },
//       counterName: {
//         select: 'counterId',
//         prepare: async (docs) => {
//           const ids = [...new Set(docs.map((d) => d.counterId).filter(Boolean).map(String))];
//           const list = ids.length ? await PosCounter.find({ _id: { $in: ids } }).select('_id counterName').lean() : [];
//           return new Map(list.map((c) => [String(c._id), c.counterName || '']));
//         },
//         value: (d, byId) => byId.get(String(d.counterId)) || '',
//       },
//       customerName: {
//         select: 'customerId customerSnapshot',
//         prepare: async (docs) => {
//           const ids = [...new Set(docs.map((d) => d.customerId).filter(Boolean).map(String))];
//           const list = ids.length ? await Customer.find({ _id: { $in: ids } }).select('_id businessName firstName middleName lastName').lean() : [];
//           return new Map(list.map((c) => [String(c._id), c]));
//         },
//         value: (d, byId) => {
//           const c = byId.get(String(d.customerId));
//           const s = d.customerSnapshot;
//           return c
//             ? c.businessName || [c.firstName, c.middleName, c.lastName].filter(Boolean).join(' ')
//             : s?.businessName || [s?.firstName, s?.middleName, s?.lastName].filter(Boolean).join(' ') || 'Walk-in Customer';
//         },
//       },
//       customerContact: {
//         select: 'customerId customerContact customerSnapshot',
//         prepare: async (docs) => {
//           const ids = [...new Set(docs.map((d) => d.customerId).filter(Boolean).map(String))];
//           const list = ids.length ? await Customer.find({ _id: { $in: ids } }).select('_id billingMobile').lean() : [];
//           return new Map(list.map((c) => [String(c._id), c.billingMobile || '']));
//         },
//         value: (d, byId) => d.customerContact || byId.get(String(d.customerId)) || d.customerSnapshot?.billingMobile || '',
//       },
//       salesPersonName: {
//         select: 'items.salesPerson',
//         prepare: async (docs) => {
//           const ids = [...new Set(docs.flatMap((d) => (d.items || []).map((l) => String(l.salesPerson || ''))).filter((v) => isValidObjectId(v)))];
//           const list = ids.length ? await SalesPerson.find({ _id: { $in: ids } }).select('_id name').lean() : [];
//           return new Map(list.map((p) => [String(p._id), p.name || '']));
//         },
//         value: (d, byId) => [...new Set((d.items || []).map((l) => byId.get(String(l.salesPerson || ''))).filter(Boolean))].join(', '),
//       },
//       totalItems: { select: 'items._id', value: (d) => (d.items || []).length },
//     },
//   })) ?? await PosInvoice.find(filter)
//     .sort({ _id: -1 })
//     .skip((page - 1) * perPage)
//     .limit(perPage)
//     .lean();

//   /* The sales person sits on each LINE (the till's Sales Person column), as
//      a Staff Management -> Sales Persons id - one lookup for the whole page. */
//   const spIds = [...new Set(rows.flatMap((r) => (r.items || []).map((l) => String(l.salesPerson || ''))).filter((v) => isValidObjectId(v)))];

//   const [businesses, locations, customers, counters, salesPeople] = await Promise.all([
//     Business.find({ _id: { $in: rows.map((r) => r.businessId).filter(Boolean) } }).select('_id name businessPrintName').lean(),
//     CompanyLocation.find({ _id: { $in: rows.map((r) => r.locationId).filter(Boolean) } }).select('_id name businessPrintName').lean(),
//     Customer.find({ _id: { $in: rows.map((r) => r.customerId).filter(Boolean) } }).select('_id businessName firstName middleName lastName billingMobile').lean(),
//     PosCounter.find({ _id: { $in: rows.map((r) => r.counterId).filter(Boolean) } }).select('_id counterName').lean(),
//     spIds.length ? SalesPerson.find({ _id: { $in: spIds } }).select('_id name').lean() : [],
//   ]);
//   const spName = new Map(salesPeople.map((p) => [String(p._id), p.name || '']));
//   const byId = (list) => new Map(list.map((item) => [String(item._id), item]));
//   const businessById = byId(businesses);
//   const locationById = byId(locations);
//   const customerById = byId(customers);
//   const counterById = byId(counters);

//   return json({
//     rows: rows.map((r) => {
//       const customer = customerById.get(String(r.customerId));
//       return {
//         ...(isCashierRole(session.role) ? cashierPosDocument(r) : r),
//         _id: String(r._id),
//         businessName: businessById.get(String(r.businessId))?.name || businessById.get(String(r.businessId))?.businessPrintName || '',
//         locationName: locationById.get(String(r.locationId))?.name || locationById.get(String(r.locationId))?.businessPrintName || '',
//         counterName: counterById.get(String(r.counterId))?.counterName || '',
//         customerName: customer ? customer.businessName || [customer.firstName, customer.middleName, customer.lastName].filter(Boolean).join(' ') : r.customerSnapshot?.businessName || [r.customerSnapshot?.firstName, r.customerSnapshot?.middleName, r.customerSnapshot?.lastName].filter(Boolean).join(' ') || 'Walk-in Customer',
//         customerContact: r.customerContact || customer?.billingMobile || r.customerSnapshot?.billingMobile || '',
//         /* every sales person on the bill, once each */
//         salesPersonName: [...new Set((r.items || []).map((l) => spName.get(String(l.salesPerson || ''))).filter(Boolean))].join(', '),
//         /* the number of lines on the bill */
//         totalItems: (r.items || []).length,
//       };
//     }),
//     labels: await resolveRefLabels(rows),
//     summary: {
//       count: summaryCount,
//       totalAmount: round2(sums && sums.totalAmount),
//       /* Collected = what the shop kept: tendered less the change given back
//          (user, 22-10-2026), so it matches Total Amount when bills are paid */
//       paid: round2((sums && sums.paid) - returned),
//       paidBy: paidByList,
//       sellDue: round2(sums && sums.sellDue),
//       totalQty: round2(sums && sums.totalQty),
//       qtyBy: qtyByList,
//     },
//     total,
//     page,
//     pages: Math.max(1, Math.ceil(total / perPage)),
//     perPage,
//   });
// }

// /* handler() so a typed engine failure - an already-sold barcode, a lost race
//    with another till - reaches the operator as its own message and status
//    rather than an unhandled rejection. */
// export const POST = handler(async (req) => {
//   const session = await requirePermission(PERMISSIONS.POS_SELL);

//   const body = await req.json();
//   await dbConnect();

//   const scope = await resolveAuthorizedScope(session, {
//     businessId: body.business,
//     locationId: body.location,
//   });
//   if (!scope.ok) return scopeErrorResponse(scope);
//   if (!scope.access.unrestricted && !scope.locationId) {
//     return json({ error: 'Please select an authorized location.', code: 'LOCATION_REQUIRED' }, 422);
//   }

//   /* Ahead of validate(), so a refused sale comes back as 403 "not allowed"
//      rather than 422 "your cart is wrong". */
//   const denied = await screenDenial({
//     session, ...POS, action: PERM.CREATE, businessId: scope.businessId || body.business,
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   const { errors, doc, ok } = validate(FIELDS, body.data || {});
//   if (!ok) return json({ errors }, 422);
//   if (scope.businessId) doc.businessId = scope.businessId;
//   if (scope.locationId) doc.locationId = scope.locationId;
//   if (body.finYear) doc.finYear = body.finYear;

//   if (String(session.role || '').trim() === ROLES.CASHIER) {
//     /* Cashiers can only bill on today's IST date — never allow backdating/future-dating. */
//     const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
//     doc.date = new Date(todayIst);
//   } else {
//     doc.date = body.data?.date ? new Date(body.data.date) : new Date();
//   }
//   doc.customerId = body.data?.customerId && isValidObjectId(body.data.customerId) ? body.data.customerId : null;
//   doc.customerContact = String(body.data?.customerContact || '');
//   doc.counterId = body.data?.counterId && isValidObjectId(body.data.counterId) ? body.data.counterId : null;
//   doc.createdByUserId = cashierOwnerId(session);
//   doc.createdByName = String(session.name || session.email || '').trim();
//   delete doc.updatedByUserId;
//   delete doc.updatedByName;
//   doc.billingType = String(body.data?.billingType || '');
//   doc.exempted = String(body.data?.exempted || 'NO');
//   /* Recorded at billing. Anything that is not explicitly Instagram - and
//      every older bill with no field at all - is an offline store sale. */
//   doc.salesChannel = normaliseSalesChannel(body.data?.salesChannel);

//   /* Line items are normalised before they are stored. The till was writing
//      `code` while every report reads `itemCode` (lib/reports.js lineItemCode),
//      so no POS sale ever matched an item: outward stock came out as zero and
//      the item-stock report showed closing stock equal to everything ever
//      received. normaliseLines() writes both keys, so old screens that read
//      `code` keep working and the reports start matching. */
//   if (Array.isArray(body.data?.items)) {
//     doc.items = normaliseLines(body.data.items);
//     const invalidLine = doc.items.find((l) => !Number.isFinite(l.qty) || l.qty <= 0);
//     if (invalidLine) {
//       return json({ error: 'All bill items must have a quantity greater than zero.', code: 'INVALID_QTY' }, 422);
//     }
//   }

//   /* Cashiers cannot discount: the till hides the discount fields for the
//      role, and a hand-edited request must not slip one past them either.
//      Checked on the normalised lines so qty/rate spelling tricks cannot
//      smuggle a discount through a differently-named field. */
//   if (String(session.role || '').trim() === ROLES.CASHIER
//       && (doc.items || []).some((l) => Number(l.discountPct || 0) !== 0 || Number(l.discountAmt || 0) !== 0)) {
//     return json({ error: 'Cashier accounts cannot apply discounts.', code: 'CASHIER_NO_DISCOUNT' }, 403);
//   }
//   const rawPayments = Array.isArray(body.data?.payments) ? body.data.payments : [];
//   const hasManualLoyaltyPayment = rawPayments.some((p) => p && p.loyalty === true);
//   /* Client requests must never forge loyalty payment rows; the server adds
//      the loyalty payment row below only after validating eligibility and balance. */
//   if (Array.isArray(body.data?.payments)) {
//     doc.payments = rawPayments.filter((p) => !p || p.loyalty !== true);
//   }
//   if (body.data?.customerSnapshot) doc.customerSnapshot = body.data.customerSnapshot;
//   if (body.data?.sellNote !== undefined) doc.sellNote = body.data.sellNote;
//   if (body.data?.staffNote !== undefined) doc.staffNote = body.data.staffNote;
//   if (rawPayments.some((p) => Number(p?.amount || 0) < 0)) {
//     return json({ error: 'Payment amounts cannot be negative.', code: 'INVALID_PAYMENT' }, 422);
//   }
//   const shipResolved = await resolveServerPosShipment({
//     shipping: body.data?.shipping,
//     shippingDetails: body.data?.shippingDetails,
//     businessId: doc.businessId || scope.businessId || body.business,
//     locationId: doc.locationId || scope.locationId || body.location,
//     customerId: doc.customerId,
//     customerSnapshot: body.data?.customerSnapshot,
//     allowLegacyFallback: false,
//   });
//   if (!shipResolved.ok) {
//     return json({ error: shipResolved.error, code: shipResolved.code }, 422);
//   }
//   doc.shipping = shipResolved.shipping;
//   doc.shippingDetails = shipResolved.shippingDetails;
//   const itemsSubTotal = round2((doc.items || []).reduce(
//     (sum, l) => sum + (l.isReturn ? -1 : 1) * Number(l.netAmount || 0),
//     0,
//   ));
//   const rawNetTotal = (doc.items?.length && (itemsSubTotal !== 0 || body.data?.totalAmount === undefined))
//     ? round2(itemsSubTotal + doc.shipping)
//     : round2(body.data?.totalAmount || 0);
//   doc.totalAmount = roundRupee(rawNetTotal);
//   doc.roundOff = round2(doc.totalAmount - rawNetTotal);
//   const forgedLoyaltyPaid = rawPayments
//     .filter((p) => p && p.loyalty === true)
//     .reduce((sum, p) => sum + Number(p?.amount || 0), 0);
//   const submittedNonLoyaltyPaid = rawPayments
//     .filter((p) => !p || p.loyalty !== true)
//     .reduce((sum, p) => sum + (Number(p?.amount || 0) || 0), 0);
//   doc.paid = round2(Math.max(0, rawPayments.length ? submittedNonLoyaltyPaid : (Number(body.data?.paid || 0) - forgedLoyaltyPaid)));

//   const hasCustomerInput = Boolean(
//     doc.customerId
//     || String(doc.customerContact || '').trim()
//     || doc.customerSnapshot
//     || Number(body.data?.loyaltyRedeemPoints || 0) > 0
//     || String(body.data?.loyaltySchemeId || '').trim()
//     || Number(body.data?.loyaltyPointsEarned || 0) > 0,
//   );
//   if (hasCustomerInput) {
//     const custDenied = await screenDenial({
//       session,
//       screen: SCREENS.CUSTOMER,
//       label: 'Customer',
//       action: PERM.READ,
//       businessId: doc.businessId || scope.businessId || body.business,
//     });
//     if (custDenied) return json({ error: custDenied.message, code: custDenied.code }, 403);
//     if (doc.customerId) {
//       /* Global customer visibility: a customer created by any company/branch
//          in this ERP is billable at all 4 branches while preserving original
//          customer ownership on the Customer record and selling branch on the invoice. */
//       const validCustomer = await Customer.findOne({
//         _id: doc.customerId,
//         contactKind: 'Customer',
//       }).select('_id status').lean();
//       if (!validCustomer) {
//         return json({ error: 'Selected customer does not exist.', code: 'INVALID_CUSTOMER' }, 422);
//       }
//       if (String(validCustomer.status || '').toLowerCase() === 'inactive') {
//         return json({ error: 'Selected customer is inactive.', code: 'CUSTOMER_INACTIVE' }, 422);
//       }
//     }
//   }

//   const spIds = [...new Set(
//     [body.data?.salesPerson, ...(doc.items || []).map((l) => l?.salesPerson)]
//       .map((v) => String(v || '').trim())
//       .filter(Boolean),
//   )];
//   if (spIds.length) {
//     const spDenied = await screenDenial({
//       session,
//       screen: SCREENS.SALES_PERSON,
//       label: 'Sales Person',
//       action: PERM.READ,
//       businessId: doc.businessId || scope.businessId || body.business,
//     });
//     if (spDenied) return json({ error: spDenied.message, code: spDenied.code }, 403);
//     if (spIds.some((id) => !isValidObjectId(id))) {
//       return json({ error: 'Invalid sales person selection.', code: 'INVALID_SALES_PERSON' }, 422);
//     }
//     const matchedSpCount = await SalesPerson.countDocuments({
//       _id: { $in: spIds },
//       ...(doc.businessId ? { businessId: doc.businessId } : {}),
//     });
//     if (matchedSpCount !== spIds.length) {
//       return json({ error: 'Selected sales person does not belong to this business.', code: 'INVALID_SALES_PERSON' }, 422);
//     }
//   }

//   /* ------------------------------------------------------------------
//      LOYALTY POINTS.

//      The till sends how many points the customer wants to spend; the SERVER
//      decides how many they may. Everything below is recomputed here from the
//      ledger and the master - the request's own figure is only ever used as a
//      ceiling, never as an answer. A till with a stale balance, or a second
//      counter that spent the same points a moment ago, is refused rather than
//      allowed to overdraw.

//      Off unless the business has an active Loyalty Point master, and never
//      for a walk-in: points belong to a named customer. Both of those leave
//      every line below at zero, which is the sale exactly as it behaved before
//      any of this existed.
//      ------------------------------------------------------------------ */
//   const requestedSchemeId = String(body.data?.loyaltySchemeId || '').trim();
//   const resolution = doc.customerId
//     ? await resolveCustomerLoyalty({
//         businessId: doc.businessId,
//         customerId: doc.customerId,
//         date: doc.date,
//       })
//     : { eligible: false, rules: null, reason: 'Loyalty points are not applicable for walk-in customers.' };
//   const rules = resolution.rules;
//   const wantsPoints = Math.max(0, Math.floor(Number(body.data?.loyaltyRedeemPoints || 0)));
//   const wantsManualEarn = Math.max(0, Math.floor(Number(body.data?.loyaltyPointsEarned || 0))) > 0;
//   const wantsManualLoyaltyAmount = Number(body.data?.loyaltyAmount || 0) > 0;
//   const hasManualLoyaltyRequest = wantsPoints > 0
//     || wantsManualEarn
//     || wantsManualLoyaltyAmount
//     || hasManualLoyaltyPayment
//     || Boolean(requestedSchemeId);

//   const schemeMismatch = Boolean(requestedSchemeId && (!rules || requestedSchemeId !== rules.schemeId));
//   const loyaltyEligible = Boolean(resolution.eligible && rules && doc.customerId && !schemeMismatch);

//   /* Reject any attempt to redeem, earn, override scheme, or inject loyalty
//      values when the customer's Contact Type scheme is Not Applicable, inactive,
//      outside its validity dates, or mismatched. */
//   if (hasManualLoyaltyRequest && !loyaltyEligible) {
//     return json({
//       error: schemeMismatch
//         ? 'Requested loyalty scheme does not match the eligible loyalty scheme for this customer.'
//         : (resolution.reason || 'Loyalty Points Not Applicable for This Customer Type'),
//       code: 'LOYALTY_NOT_ELIGIBLE',
//     }, 403);
//   }

//   let redeemPoints = 0;
//   let redeemAmount = 0;

//   /* The scheme's REDEEM POINTS setting: 'nextDay' (the default, and every
//      scheme saved before the field existed) leaves points earned since
//      business-midnight out of the ceiling; 'instant' counts them. */
//   const redeemNextDay = rules?.redeemTiming !== 'instant';
//   const loyaltyTimeZone = loyaltyEligible ? await businessTimeZone(doc.businessId) : '';

//   if (loyaltyEligible && wantsPoints > 0) {
//     const balance = await pointsBalance({
//       businessId: doc.businessId, customerId: doc.customerId,
//       excludeEarnedToday: redeemNextDay, timeZone: loyaltyTimeZone,
//     });
//     const allowed = allowedRedemption({ rules, balance, billAmount: doc.totalAmount });

//     /* Asked for more than the rules or the balance permit. Refused outright
//        rather than quietly trimmed: the customer has been told a price, and a
//        till that silently takes fewer points than it showed sends them away
//        having paid more than the screen said. */
//     if (wantsPoints > allowed.points) {
//       return json({
//         error: allowed.reason
//           || `Only ${allowed.points} of the ${wantsPoints} points asked for can be redeemed on this bill.`,
//         code: 'LOYALTY_NOT_AVAILABLE',
//         allowedPoints: allowed.points,
//         balance,
//       }, 409);
//     }

//     redeemPoints = wantsPoints;
//     redeemAmount = redemptionValue(rules, redeemPoints);
//   }

//   /* Points are a PAYMENT, not a discount. totalAmount stays the value of the
//      goods - which is what the tax on the bill was worked out from, and what
//      a return has to credit - and the points settle part of it, exactly as
//      cash would. So a 1000 bill met with 300 points leaves 700 to collect. */
//   doc.loyaltyPointsRedeemed = redeemPoints;
//   doc.loyaltyAmount = redeemAmount;
//   doc.loyaltySchemeId = loyaltyEligible && rules?.schemeId ? rules.schemeId : null;
//   doc.loyaltySchemeName = loyaltyEligible ? String(rules?.name || '') : '';

//   if (redeemAmount > 0) {
//     doc.paid = round2(Number(doc.paid || 0) + redeemAmount);
//     doc.payments = [
//       ...(Array.isArray(doc.payments) ? doc.payments : []),
//       {
//         method: rules.name || 'Loyalty Points',
//         amount: redeemAmount,
//         note: `${redeemPoints} points`,
//         loyalty: true,
//       },
//     ];
//   }

//   doc.sellDue = Math.max(0, round2(doc.totalAmount - doc.paid));
//   doc.paymentStatus = doc.sellDue === 0 ? 'Paid' : doc.paid > 0 ? 'Part Paid' : 'Unpaid';

//   /* Split sale vs exchange-return legs. Return lines do NOT decrement stock as
//      outbound sales; they must trace back to an original invoice (or pre-saved
//      PosReturn credit) and restore stock via executePosReturnInTransaction. */
//   const saleLines = (doc.items || []).filter((l) => !l.isReturn);
//   const returnLines = (doc.items || []).filter((l) => l.isReturn);
//   const exchangeInvoiceId = isValidObjectId(body.data?.exchangeInvoiceId) ? body.data.exchangeInvoiceId : null;
//   const exchangeReturnId = isValidObjectId(body.data?.exchangeReturnId) ? body.data.exchangeReturnId : null;

//   let parentInv = null;
//   let existingCredit = null;
//   if (returnLines.length > 0 || exchangeInvoiceId || exchangeReturnId) {
//     await requirePermission(PERMISSIONS.POS_RETURN, { locationId: scope.locationId });
//     const retDenied = await screenDenial({
//       session,
//       screen: SCREENS.POS_RETURN,
//       label: 'POS returns',
//       action: PERM.CREATE,
//       businessId: doc.businessId || scope.businessId || body.business,
//     });
//     if (retDenied) return json({ error: retDenied.message, code: retDenied.code }, 403);

//     if (exchangeReturnId) {
//       existingCredit = await PosReturn.findById(exchangeReturnId).lean();
//       if (!existingCredit) {
//         return json({ error: 'Selected return credit note was not found.', code: 'RETURN_NOT_FOUND' }, 422);
//       }
//       const credLocDenied = await assertDocumentLocationAccess(session, existingCredit);
//       if (credLocDenied) return credLocDenied;
//       if (doc.businessId && String(existingCredit.businessId) !== String(doc.businessId)) {
//         return json({ error: 'Return credit note belongs to a different business.', code: 'BUSINESS_MISMATCH' }, 422);
//       }
//       if (existingCredit.exchangeInvoiceId) {
//         return json({
//           error: `Return credit ${existingCredit.invoiceNo || ''} was already applied to exchange invoice ${existingCredit.exchangeInvoiceNo || ''}.`,
//           code: 'CREDIT_ALREADY_USED',
//         }, 409);
//       }
//       if (existingCredit.parentInvoiceId) {
//         parentInv = await PosInvoice.findById(existingCredit.parentInvoiceId).lean();
//       }
//       doc.exchangeReturnId = existingCredit._id;
//       doc.exchangeReturnNo = existingCredit.invoiceNo || '';
//       doc.exchangeCreditAmount = round2(existingCredit.totalAmount || 0);
//     } else if (returnLines.length > 0) {
//       if (!exchangeInvoiceId) {
//         return json({
//           error: 'Select the original POS invoice for the returned exchange item before billing.',
//           code: 'PARENT_INVOICE_REQUIRED',
//         }, 422);
//       }
//       if (returnLines.some((l) => !l.barcodeNo)) {
//         return json({
//           error: 'Returned exchange items must reference a sold barcode.',
//           code: 'BARCODE_REQUIRED',
//         }, 422);
//       }
//       parentInv = await PosInvoice.findById(exchangeInvoiceId).lean();
//       if (!parentInv) {
//         return json({ error: 'Original POS invoice was not found for this exchange.', code: 'NOT_FOUND' }, 422);
//       }
//       const parentLocDenied = await assertDocumentLocationAccess(session, parentInv);
//       if (parentLocDenied) return parentLocDenied;
//       if (doc.businessId && String(parentInv.businessId) !== String(doc.businessId)) {
//         return json({ error: 'Original invoice belongs to a different business.', code: 'BUSINESS_MISMATCH' }, 422);
//       }
//     } else if (exchangeInvoiceId) {
//       parentInv = await PosInvoice.findById(exchangeInvoiceId).lean();
//     }

//     if (parentInv) {
//       doc.exchangeParentInvoiceId = parentInv._id;
//       doc.exchangeParentInvoiceNo = parentInv.invoiceNo || '';
//     }
//   }

//   /* Barcoded sale lines are the ones that move stock outward. A line entered from the item
//      master without a barcode still bills, but cannot decrement a specific
//      unit - there is nothing physical to decrement. */
//   const codes = [...new Set(saleLines.map((l) => String(l.barcodeNo || '').trim()).filter(Boolean))];

//   const created = await withTransaction(async (dbSession) => {
//     if (!doc.invoiceNo) {
//       doc.invoiceNo = await nextDocNumber(PosInvoice, 'invoiceNo', 'POS', {
//         businessId: doc.businessId, locationId: doc.locationId, finYear: doc.finYear,
//       });
//       /* POS INVOICE NUMBERS READ "POS0070". With no prefix set for POS on the
//          Doc Setup master the series is bare digits, so "POS" goes in front -
//          the running number is the same counter as before, so numbering
//          carries on (0069 -> POS0070) rather than restarting. A prefix set on
//          Doc Setup still wins: a number that already starts with letters is
//          left exactly as issued. */
//       if (/^\d/.test(doc.invoiceNo)) doc.invoiceNo = 'POS' + doc.invoiceNo;
//     }

//     const [invoice] = await PosInvoice.create([doc], dbSession ? { session: dbSession } : {});

//     /* Exchange return leg runs BEFORE outbound sale deduction so that an
//        exchange returning and re-billing the same barcode (or restoring a
//        sold piece before re-allocating stock) sees the restored IN_STOCK row
//        within this same transaction. */
//     if (exchangeReturnId) {
//       const claimed = await PosReturn.findOneAndUpdate(
//         { _id: exchangeReturnId, exchangeInvoiceId: null },
//         { $set: { exchangeInvoiceId: invoice._id, exchangeInvoiceNo: invoice.invoiceNo } },
//         { session: dbSession || undefined, new: true }
//       );
//       if (!claimed) {
//         throw new InventoryError(
//           'CREDIT_ALREADY_USED',
//           'This return credit note was already applied to another exchange invoice.',
//           { status: 409 }
//         );
//       }
//     } else if (returnLines.length > 0 && parentInv) {
//       const credit = await executePosReturnInTransaction({
//         dbSession,
//         invoice: parentInv,
//         requestedItems: returnLines.map((r) => ({ barcodeNo: r.barcodeNo, qty: r.qty })),
//         businessId: doc.businessId,
//         locationId: doc.locationId,
//         stockPointId: doc.stockPointId || parentInv.stockPointId || null,
//         finYear: doc.finYear || parentInv.finYear || '',
//         date: doc.date,
//         reason: String(body.data?.exchangeReason || 'Exchange'),
//         notes: `Exchanged against POS invoice ${invoice.invoiceNo}`,
//         refundMode: 'Exchange Credit',
//         refundAmount: undefined,
//         customerName: '',
//         processedBy: session.name || session.email || '',
//         user: session,
//         exchangeInvoiceId: invoice._id,
//         exchangeInvoiceNo: invoice.invoiceNo,
//       });
//       await PosInvoice.updateOne(
//         { _id: invoice._id },
//         {
//           $set: {
//             exchangeReturnId: credit._id,
//             exchangeReturnNo: credit.invoiceNo,
//             exchangeParentInvoiceId: parentInv._id,
//             exchangeParentInvoiceNo: parentInv.invoiceNo,
//             exchangeCreditAmount: credit.totalAmount,
//           },
//         },
//         dbSession ? { session: dbSession } : {}
//       );
//       invoice.exchangeReturnId = credit._id;
//       invoice.exchangeReturnNo = credit.invoiceNo;
//       invoice.exchangeParentInvoiceId = parentInv._id;
//       invoice.exchangeParentInvoiceNo = parentInv.invoiceNo;
//       invoice.exchangeCreditAmount = credit.totalAmount;
//     }

//     /* Re-read and re-check every outbound sale barcode INSIDE the transaction,
//        after any exchange return leg above has restored returned pieces to stock. */
//     const units = codes.length
//       ? await loadUnits(codes, { businessId: doc.businessId, locationId: doc.locationId, session: dbSession })
//       : [];

//     /* a code may be any spelling the unit answers to - its own number, its
//        composed value, its old barcode. Each code needs a unit of its own: a
//        second code for a unit already on the bill (another spelling of it,
//        its old barcode) has none left, and is refused rather than billed twice. */
//     const unitOf = unitsByCode(codes, units);
//     const missing = codes.filter((c, i) =>
//       !unitOf.has(barcodeKey(c)) || codes.findIndex((d) => sameBarcode(d, c)) < i);
//     if (missing.length) {
//       throw new InventoryError('BARCODE_NOT_FOUND',
//         'These barcodes are no longer in the system: ' + missing.slice(0, 8).join(', '),
//         { status: 422, skipped: missing });
//     }

//     /* The line keeps the unit's own number, whatever spelling reached the
//        till - returns and exchanges look the sale up by it. */
//     let itemsCanonChanged = false;
//     (doc.items || []).forEach((l) => {
//       if (l.isReturn) return;
//       const unit = l.barcodeNo ? unitOf.get(barcodeKey(l.barcodeNo)) : null;
//       if (unit) {
//         const canonical = unit.barcodeNo || unit.barcodeGenerated || l.barcodeNo;
//         if (canonical !== l.barcodeNo) {
//           l.barcodeNo = canonical;
//           itemsCanonChanged = true;
//         }
//       }
//     });
//     if (itemsCanonChanged) {
//       await PosInvoice.updateOne(
//         { _id: invoice._id },
//         { $set: { items: doc.items } },
//         dbSession ? { session: dbSession } : {}
//       );
//     }

//     const unavailable = units.filter((u) => u.status && u.status !== BARCODE_STATUS.IN_STOCK);
//     if (unavailable.length) {
//       throw new InventoryError('BARCODE_UNAVAILABLE',
//         unavailable.map((u) =>
//           (u.barcodeNo || u.barcodeGenerated) +
//           (u.status === BARCODE_STATUS.SOLD
//             ? ' was already sold' + (u.billingNo ? ' on ' + u.billingNo : '')
//             : ' is ' + String(u.status).toLowerCase().replace(/_/g, ' '))
//         ).join('; ') + '.',
//         { status: 409, skipped: unavailable.map((u) => u.barcodeNo || u.barcodeGenerated) });
//     }

//     /* POINTS MOVE WITH THE BILL, in this same transaction. A sale that rolls
//        back must not leave a customer's balance spent or credited, and points
//        earned against an invoice that does not exist can never be explained.

//        saleLedgerRows works the earning out on what was actually PAID - the
//        bill less whatever the points just took off it - so spending points
//        cannot itself earn more of them.

//        Written straight to the collection rather than through a helper that
//        re-reads: everything was decided above, under the same rules, and the
//        rows are the record of that decision. */
//     if (loyaltyEligible) {
//       /* Re-verify redeemable balance inside the transaction to prevent
//          concurrent duplicate redemptions across tills. */
//       if (redeemPoints > 0) {
//         const liveBalance = await pointsBalance({
//           businessId: doc.businessId,
//           customerId: doc.customerId,
//           excludeEarnedToday: redeemNextDay,
//           timeZone: loyaltyTimeZone,
//           session: dbSession,
//         });
//         const liveAllowed = allowedRedemption({ rules, balance: liveBalance, billAmount: doc.totalAmount });
//         if (redeemPoints > liveAllowed.points) {
//           throw new InventoryError(
//             'LOYALTY_NOT_AVAILABLE',
//             liveAllowed.reason || 'Loyalty point balance changed before billing completed.',
//             { status: 409 }
//           );
//         }
//       }

//       const itemsTax = round2((doc.items || []).reduce((sum, l) => {
//         const signedLine = (l.isReturn ? -1 : 1) * Number(l.netAmount || 0);
//         const rate = Number(l.gst || 0);
//         return sum + (signedLine - signedLine / (1 + rate / 100));
//       }, 0));
//       const loyaltyTaxableAmount = (doc.items || []).length
//         ? round2(itemsSubTotal - itemsTax)
//         : rawNetTotal;

//       const ledgerRows = saleLedgerRows({
//         rules,
//         businessId: doc.businessId,
//         locationId: doc.locationId,
//         customerId: doc.customerId,
//         invoiceId: invoice._id,
//         invoiceNo: invoice.invoiceNo,
//         billAmount: doc.totalAmount,
//         taxableAmount: loyaltyTaxableAmount,
//         redeemPoints,
//         schemeId: rules.schemeId,
//         schemeName: rules.name,
//         createdBy: session?.name || session?.email || '',
//       });

//       if (ledgerRows.length) {
//         await LoyaltyLedger.create(ledgerRows, dbSession ? { session: dbSession } : {});
//         const earnedRow = ledgerRows.find((r) => r.points > 0);
//         /* stamped on the invoice too, so the bill can say what it gave
//            without the ledger having to be joined to read it */
//         if (earnedRow) {
//           await PosInvoice.updateOne(
//             { _id: invoice._id },
//             { $set: { loyaltyPointsEarned: earnedRow.points } },
//             dbSession ? { session: dbSession } : {}
//           );
//           invoice.loyaltyPointsEarned = earnedRow.points;
//         }
//       }
//     }

//     /* The write that was missing entirely: without it a barcode stayed in
//        stock after being billed and could be sold again from another till. */
//     /* HOW MUCH EACH ROW GIVES UP. The bill's line quantity, not the whole
//        row: a batch row holding 3 pieces sells 1 and keeps 2 (see sellUnits).
//        A line asking for more than its row holds draws the rest from other
//        in-stock rows of the same barcode at this business (an IC challan can
//        land one barcode as several rows); short even then, the bill is
//        refused rather than selling stock that is not there. */
//     const toSell = [...units];
//     const qtyByUnit = new Map();
//     if (units.length) {
//       const asked = new Map();
//       saleLines.forEach((l) => {
//         const unit = l.barcodeNo ? unitOf.get(barcodeKey(l.barcodeNo)) : null;
//         const q = Number(l.qty);
//         if (unit && q > 0) asked.set(String(unit._id), (asked.get(String(unit._id)) || 0) + q);
//       });
//       const taken = new Set(units.map((u) => String(u._id)));
//       for (const unit of units) {
//         let need = asked.get(String(unit._id));
//         if (!(need > 0)) continue;
//         const have = inHandQty(unit);
//         qtyByUnit.set(String(unit._id), Math.min(need, have));
//         need = Math.round((need - have) * 1000) / 1000;
//         if (need <= 0.0005) continue;

//         const more = await BarcodeLabel.find({
//           businessId: String(doc.businessId),
//           barcodeNo: unit.barcodeNo,
//           status: BARCODE_STATUS.IN_STOCK,
//           _id: { $nin: [...taken] },
//         }).session(dbSession || null).lean();
//         for (const row of more) {
//           if (need <= 0.0005) break;
//           const take = Math.min(need, inHandQty(row));
//           if (take <= 0) continue;
//           taken.add(String(row._id));
//           toSell.push(row);
//           qtyByUnit.set(String(row._id), take);
//           need = Math.round((need - take) * 1000) / 1000;
//         }
//         if (need > 0.0005) {
//           /* Physical stock verified at POS may exceed ERP closing stock. After
//              exhausting all in-stock rows for this barcode, post the remaining
//              sold quantity onto the scanned unit without creating fake stock or
//              mutating opening stock, keeping StockMovement & sales[] exact. */
//           const currentTake = Number(qtyByUnit.get(String(unit._id)) || 0);
//           qtyByUnit.set(String(unit._id), Math.round((currentTake + need) * 1000) / 1000);
//         }
//       }

//       await sellUnits({
//         units: toSell, invoice, locationId: doc.locationId, user: session, session: dbSession, qtyByUnit, allowNegativeStock: true,
//       });
//     }

//     /* Lines the operator ticked STOCK ISSUE on are also recorded as a Stock
//        Adjustment, so they show on Inventory -> Stock Adjustment. One document
//        per bill carrying only the ticked lines; an untouched line stays a
//        plain sale and is not repeated here.

//        DELIBERATELY NOT calling adjustStock(). That is what the manual
//        adjustment screen does, and it is right there because nothing else has
//        moved the stock yet. Here sellUnits() above has ALREADY taken these
//        units out (IN_STOCK -> SOLD) and written their POS_OUT ledger rows, so
//        adjusting again would remove the same stock twice and leave the
//        movement ledger disagreeing with the barcode rows. This record is the
//        register entry, not a second movement.

//        Inside the same transaction as the invoice: a bill that rolls back must
//        not leave an adjustment behind pointing at a sale that never happened. */
//     /* ONE VOCABULARY ACROSS BOTH SCREENS. The manual adjustment screen's scan
//        tabs are "Stock Addition" and "Stock Subtraction", and the rows it
//        writes carry type "Addition" - so the till files "Subtraction" and
//        "Addition" rather than the "ISSUE" it used to write, which was the same
//        idea under a third name. Rows already stored as "ISSUE" keep that value;
//        nothing rewrites history. */
//     const registerEntry = async (lines, type, reason) => {
//       if (!lines.length) return;

//       const adjustmentNo = await nextDocNumber(
//         StockAdjustment, 'adjustmentNo', 'Stock Adjustment',
//         { businessId: doc.businessId, locationId: doc.locationId, finYear: doc.finYear },
//         dbSession
//       );

//       await StockAdjustment.create([{
//         businessId: doc.businessId,
//         locationId: doc.locationId,
//         finYear: doc.finYear,
//         adjustmentNo,
//         type,
//         adjustmentReason: reason,
//         adjustmentDate: doc.date,
//         remarks: 'Auto-created from POS invoice ' + (invoice.invoiceNo || ''),
//         createdBy: session?.name || session?.email || '',
//         items: lines,
//       }], dbSession ? { session: dbSession } : {});
//     };

//     /* Check adjustStock permission if any line has stock adjustment flags */
//     const hasStockAdjustment = (doc.items || []).some((l) => l.stockIssue === true || l.stockAddition === true);
//     if (hasStockAdjustment) {
//       const stockDenied = await screenDenial({
//         session,
//         screen: SCREENS.POS,
//         label: 'POS bills',
//         action: PERM.ADJUST_STOCK,
//         businessId: doc.businessId || scope.businessId || body.business,
//       });
//       if (stockDenied) return json({ error: stockDenied.message, code: stockDenied.code }, 403);
//     }

//     /* Each tick files its own document, so a bill carrying both produces one
//        of each rather than a mixed one that neither screen could read. */
//     await registerEntry(
//       (doc.items || []).filter((l) => l.stockIssue === true),
//       'Subtraction', 'POS Stock Issue'
//     );
//     await registerEntry(
//       (doc.items || []).filter((l) => l.stockAddition === true),
//       'Addition', 'POS Stock Addition'
//     );

//     return invoice;
//   });

//   return json({
//     ok: true,
//     id: String(created._id),
//     invoiceNo: created.invoiceNo,
//     exchangeReturnId: created.exchangeReturnId ? String(created.exchangeReturnId) : '',
//     exchangeReturnNo: created.exchangeReturnNo || '',
//   });
// });

// /* Writes both key spellings, and carries the barcode through so the sale can
//    be traced back to the physical unit and returned against it later. */
// function normaliseLines(items) {
//   return (items || []).map((l) => {
//     const itemCode = String(l.itemCode ?? l.code ?? l['Item Code'] ?? '').trim();
//     const rawQty = l.qty ?? l.Qty ?? l.QTY;
//     const parsedQty = (rawQty === undefined || rawQty === null || rawQty === '') ? 0 : Number(rawQty);
//     const qty = Number.isFinite(parsedQty) ? Math.round(parsedQty * 1000) / 1000 : NaN;
//     const rate = Number(l.rsp ?? l.rate ?? l.price ?? 0) || 0;
//     const discountPct = Math.min(100, Math.max(0, Number(l.discountPct ?? 0) || 0));
//     const gross = rate * (Number.isFinite(qty) ? qty : 0);
//     /* Disc Amt is an alternative entry to Disc %: when the till sends one it
//        is the figure the operator typed, so the line nets off it exactly and
//        the percentage is kept only as the display/fallback equivalent. Both
//        are clamped - a discount can never exceed the line's gross. */
//     const amtNum = l.discountAmt === '' || l.discountAmt == null ? NaN : Number(l.discountAmt);
//     const hasAmt = Number.isFinite(amtNum);
//     const amt = hasAmt ? round2(Math.min(Math.max(amtNum, 0), gross)) : 0;
//     /* net = gross - discount (the discount rounded first), so the stored
//        line total always equals gross minus the stored discount - the same
//        arithmetic the till's rows map applies. */
//     const discountLine = hasAmt ? amt : round2((gross * discountPct) / 100);
//     const netAmount = Math.round((gross - discountLine) * 100) / 100;

//     return {
//       ...l,
//       itemCode,
//       code: itemCode || l.code || '',
//       itemName: l.itemName || l.name || '',
//       barcodeNo: String(l.barcodeNo || l.barcode || '').trim(),
//       qty,
//       rate,
//       discountPct: hasAmt && gross > 0 ? (amt / gross) * 100 : discountPct,
//       discountAmt: hasAmt ? amt : '',
//       netAmount,
//     };
//   });
// }




import { cashierPosDocument } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import { normaliseSalesChannel } from '@/lib/salesChannel';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { Customer } from '@/lib/contacts';
import PosCounter from '@/models/PosCounter';
import SalesPerson from '@/models/SalesPerson';
import StockAdjustment from '@/models/StockAdjustment';
import { requireSession } from '@/lib/session';
import { resolveRefLabels } from '@/lib/refLabels';
import { validate } from '@/lib/validate';
import { nextDocNumber } from '@/lib/docnumber';
import {
  withTransaction, loadUnits, sellUnits, unitsByCode, InventoryError, BARCODE_STATUS, inHandQty,
} from '@/lib/inventory';
import { barcodeKey, sameBarcode } from '@/lib/barcodeValue';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { uomTypeOf } from '@/lib/barcodeUnits';
import { handler } from '@/lib/apiError';
import { requirePermission, PERMISSIONS } from '@/lib/rbac';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import LoyaltyLedger from '@/models/LoyaltyLedger';
import { sortedPage } from '@/lib/listSort';
import {
  resolveCustomerLoyalty, pointsBalance, allowedRedemption, redemptionValue, saleLedgerRows,
  businessTimeZone,
} from '@/lib/loyalty';
import { checkLoyaltyOtpToken, markLoyaltyOtpUsed } from '@/lib/loyaltyOtp';
import { resolveAuthorizedScope, scopeErrorResponse, assertDocumentLocationAccess } from '@/lib/locationAccess';
import { assertCashierDocumentAccess, cashierOwnerId } from '@/lib/posOwnership';
import { originalPosInvoiceFilter } from '@/lib/posReturnScope';
import { cashierHasBranchHistory, cashierHistoryOwnershipFilter, posHistoryDateBounds, posHistoryInvoiceSearch } from '@/lib/posHistory';
import { istDateRange, istDateString } from '@/lib/stockAge';
import { executePosReturnInTransaction } from '@/lib/posReturn';
import { snapshotIncentiveSale } from '@/lib/salesIncentiveBilling';
import { round2, roundRupee } from '@/lib/posRounding';
import { posLinePricing } from '@/lib/posPricing';
import { assertCashierSalePrice, cashierBarcodeSalePricing, priceCashierSaleLines } from '@/lib/posPricingServer';
import { resolveServerPosShipment } from '@/lib/posShippingServer';
import { posPayableWithShipment } from '@/lib/posShipping';
import { activePosTransaction, addCashierSearch, combinedPosPage, posReturnListFilter, returnDateFilter, summarizePosTransactions } from '@/lib/posCombinedListing';
import { exchangeAmounts, isPosCreditMode, refundableCredit, settlePosRefund, validPosRequestId } from '@/lib/posFinancials';

/* Permission gate for this screen.

   THE TILL ITSELF LIVES AT /admin/pos/add, not under this path, but it is
   the ADD screen of this list - so it answers to this screen's create.

   POS is also the fallback permission on three shared endpoints
   (ITEM_LOOKUP_SCREENS and BARCODE_LIST_SCREENS in lib/screenPermission.js),
   which answer to POS *read*. So a counter role needs read as well as
   create: without read it could raise a sale but not look an item up to put
   on it. Read is the ordinary grant for a till operator anyway - a cashier
   who may not see the day's bills is not a configuration anyone asks for.

   The older requirePermission(POS_SELL) check on POST stays exactly where it
   was. This layer only ever narrows, never widens. */
const POS = { screen: SCREENS.POS, label: 'POS bills' };
const FIELDS = [];

/* /api/sell-pos - list + create. */

const json = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'private, no-store' } });
const PER_PAGE = 10;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const page = Math.max(1, Math.trunc(Number(sp.get('page')) || 1));
  const perPage = Math.max(1, Math.min(500, Math.trunc(Number(sp.get('perPage')) || PER_PAGE)));
  const includeReturns = sp.get('includeReturns') === '1';
  if (includeReturns && sp.get('export') === '1' && sp.has('selectedTransaction')
    && !isValidObjectId(sp.get('selectedTransaction'))) {
    return json({ error: 'Invalid POS transaction ID.' }, 400);
  }

  /* Only refuses when this role has a saved permission matrix that
     withholds it - see lib/screenPermission.js. */
  const denied = await screenDenial({
    session, ...POS, action: PERM.READ, businessId: scope.businessId || sp.get('business'),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);
  if (includeReturns && sp.get('export') === '1') {
    const exportDenied = await screenDenial({ session, ...POS, action: PERM.DOWNLOAD, businessId: scope.businessId || sp.get('business') });
    if (exportDenied) return json({ error: exportDenied.message, code: exportDenied.code }, 403);
  }

  const filter = cashierHistoryOwnershipFilter(session);
  if (scope.businessFilter) filter.businessId = scope.businessFilter;
  if (scope.locationFilter) filter.locationId = scope.locationFilter;
  const y = sp.get('finYear'); if (y) filter.finYear = y;


  const from = sp.get('startDate');
  const to = sp.get('endDate');
  let dateBounds;
  if (from || to) {
    if (includeReturns) {
      const { start, end } = istDateRange(from, to);
      if (start || end) dateBounds = { ...(start ? { $gte: start } : {}), ...(end ? { $lte: end } : {}) };
    } else filter.date = posHistoryDateBounds(session, from, to);
  }

  const invoiceSearch = posHistoryInvoiceSearch(sp);
  if (invoiceSearch.length) filter.$and = includeReturns
    ? invoiceSearch.map(({ invoiceNo }) => ({ $or: [{ invoiceNo }, { exchangeParentInvoiceNo: invoiceNo }, { exchangeReturnNo: invoiceNo }] }))
    : invoiceSearch;
  let returnsFilter = null;
  if (includeReturns) {
    if (dateBounds) filter.$and = [...(filter.$and || []), returnDateFilter(dateBounds)];
    addCashierSearch(filter, sp.get('cashier'), 'createdByUserId', 'createdByName');
    returnsFilter = await posReturnListFilter({ session, scope, params: sp, invoiceSearch, dateBounds });
    Object.assign(filter, activePosTransaction);
    if (returnsFilter) Object.assign(returnsFilter, activePosTransaction);
  }

  const total = includeReturns
    ? (await PosInvoice.aggregate(combinedPosPage(filter, returnsFilter, sp, page, perPage, true))
      .collation({ locale: 'en', strength: 2, numericOrdering: true }).allowDiskUse(true))[0]?.count || 0
    : await PosInvoice.countDocuments(filter);
  const summary = includeReturns
    ? (sp.get('export') === '1' ? undefined : await summarizePosTransactions(filter, returnsFilter))
    : await legacyPosSummary(filter, session, from, to, total);

  /* column-header sort (lib/listSort.js); without ?sortBy= the query
     below runs exactly as before */
  const rows = includeReturns
    ? await PosInvoice.aggregate(combinedPosPage(filter, returnsFilter, sp, page, perPage))
      .collation({ locale: 'en', strength: 2, numericOrdering: true }).allowDiskUse(true)
    : (await sortedPage(PosInvoice, filter, sp, {
    page,
    perPage,
    keys: ['invoiceNo', 'totalAmount'],
    computed: {
      /* what the list shows, worked out exactly as the response below does */
      date: {
        select: 'date createdAt',
        value: (d) => (d.date ? new Date(d.date).toISOString() : '') + '|' + (d.createdAt ? new Date(d.createdAt).toISOString() : ''),
      },
      counterName: {
        select: 'counterId',
        prepare: async (docs) => {
          const ids = [...new Set(docs.map((d) => d.counterId).filter(Boolean).map(String))];
          const list = ids.length ? await PosCounter.find({ _id: { $in: ids } }).select('_id counterName').lean() : [];
          return new Map(list.map((c) => [String(c._id), c.counterName || '']));
        },
        value: (d, byId) => byId.get(String(d.counterId)) || '',
      },
      customerName: {
        select: 'customerId customerSnapshot',
        prepare: async (docs) => {
          const ids = [...new Set(docs.map((d) => d.customerId).filter(Boolean).map(String))];
          const list = ids.length ? await Customer.find({ _id: { $in: ids } }).select('_id businessName firstName middleName lastName').lean() : [];
          return new Map(list.map((c) => [String(c._id), c]));
        },
        value: (d, byId) => {
          const c = byId.get(String(d.customerId));
          const s = d.customerSnapshot;
          return c
            ? c.businessName || [c.firstName, c.middleName, c.lastName].filter(Boolean).join(' ')
            : s?.businessName || [s?.firstName, s?.middleName, s?.lastName].filter(Boolean).join(' ') || 'Walk-in Customer';
        },
      },
      customerContact: {
        select: 'customerId customerContact customerSnapshot',
        prepare: async (docs) => {
          const ids = [...new Set(docs.map((d) => d.customerId).filter(Boolean).map(String))];
          const list = ids.length ? await Customer.find({ _id: { $in: ids } }).select('_id billingMobile').lean() : [];
          return new Map(list.map((c) => [String(c._id), c.billingMobile || '']));
        },
        value: (d, byId) => d.customerContact || byId.get(String(d.customerId)) || d.customerSnapshot?.billingMobile || '',
      },
      salesPersonName: {
        select: 'items.salesPerson',
        prepare: async (docs) => {
          const ids = [...new Set(docs.flatMap((d) => (d.items || []).map((l) => String(l.salesPerson || ''))).filter((v) => isValidObjectId(v)))];
          const list = ids.length ? await SalesPerson.find({ _id: { $in: ids } }).select('_id name').lean() : [];
          return new Map(list.map((p) => [String(p._id), p.name || '']));
        },
        value: (d, byId) => [...new Set((d.items || []).map((l) => byId.get(String(l.salesPerson || ''))).filter(Boolean))].join(', '),
      },
      totalItems: { select: 'items._id', value: (d) => (d.items || []).length },
    },
  })) ?? await PosInvoice.find(filter)
    .sort({ _id: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)
    .lean();

  /* The sales person sits on each LINE (the till's Sales Person column), as
     a Staff Management -> Sales Persons id - one lookup for the whole page. */
  const spIds = [...new Set(rows.flatMap((r) => (r.items || []).map((l) => String(l.salesPerson || ''))).filter((v) => isValidObjectId(v)))];

  const [businesses, locations, customers, counters, salesPeople] = await Promise.all([
    Business.find({ _id: { $in: rows.map((r) => r.businessId).filter(Boolean) } }).select('_id name businessPrintName').lean(),
    CompanyLocation.find({ _id: { $in: rows.map((r) => r.locationId).filter(Boolean) } }).select('_id name businessPrintName').lean(),
    Customer.find({ _id: { $in: rows.map((r) => r.customerId).filter(Boolean) } }).select('_id businessName firstName middleName lastName billingMobile').lean(),
    PosCounter.find({ _id: { $in: rows.map((r) => r.counterId).filter(Boolean) } }).select('_id counterName').lean(),
    spIds.length ? SalesPerson.find({ _id: { $in: spIds } }).select('_id name').lean() : [],
  ]);
  const spName = new Map(salesPeople.map((p) => [String(p._id), p.name || '']));
  const byId = (list) => new Map(list.map((item) => [String(item._id), item]));
  const businessById = byId(businesses);
  const locationById = byId(locations);
  const customerById = byId(customers);
  const counterById = byId(counters);

  return json({
    rows: rows.map((r) => {
      const customer = customerById.get(String(r.customerId));
      return {
        ...(isCashierRole(session.role) ? cashierPosDocument(r) : r),
        _id: String(r._id),
        businessName: businessById.get(String(r.businessId))?.name || businessById.get(String(r.businessId))?.businessPrintName || '',
        locationName: locationById.get(String(r.locationId))?.name || locationById.get(String(r.locationId))?.businessPrintName || '',
        counterName: counterById.get(String(r.counterId))?.counterName || '',
        customerName: r.transactionType === 'RETURN' && r.customerName ? r.customerName : customer ? customer.businessName || [customer.firstName, customer.middleName, customer.lastName].filter(Boolean).join(' ') : r.customerSnapshot?.businessName || [r.customerSnapshot?.firstName, r.customerSnapshot?.middleName, r.customerSnapshot?.lastName].filter(Boolean).join(' ') || 'Walk-in Customer',
        customerContact: r.customerContact || customer?.billingMobile || r.customerSnapshot?.billingMobile || '',
        /* every sales person on the bill, once each */
        salesPersonName: [...new Set((r.items || []).map((l) => spName.get(String(l.salesPerson || ''))).filter(Boolean))].join(', '),
        /* the number of lines on the bill */
        totalItems: includeReturns ? r.totalItems : (r.items || []).length,
        ...(includeReturns ? { transactionType: r.transactionType, cashierName: r.cashierName, periodNet: r.periodNet } : {}),
      };
    }),
    labels: await resolveRefLabels(rows),
    summary,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    perPage,
  });
}

async function legacyPosSummary(filter, session, from, to, total) {
  /* THE CARDS DEFAULT TO TODAY. With no Start/End Date chosen the LIST
     shows every bill, but the boxes above it read as the day's takings
     (user, 01-10-2026) - so the summary is narrowed to today's business
     date unless the operator picked a range, in which case it follows the
     range exactly as before. Built the same way the client's own date
     filter builds it, so the two mean the same day. */
  const hasRange = Boolean(from || to);
  let summaryFilter = filter;
  if (!hasRange) {
    const now = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const ymd = cashierHasBranchHistory(session) ? istDateString(now)
      : now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate());
    summaryFilter = { ...filter, date: posHistoryDateBounds(session, ymd, ymd) };
  }
  const summaryCount = hasRange ? total : await PosInvoice.countDocuments(summaryFilter);

  const idFields = ['businessId', 'locationId', 'customerId', 'counterId'];
  const toOid = (v) => (typeof v === 'string' && isValidObjectId(v) ? new Types.ObjectId(v) : v);
  const matchIds = Object.fromEntries(Object.entries(summaryFilter).map(([k, v]) => {
    if (!idFields.includes(k)) return [k, v];
    if (typeof v === 'string') return [k, toOid(v)];
    if (v && typeof v === 'object' && Array.isArray(v.$in)) {
      return [k, { ...v, $in: v.$in.map(toOid) }];
    }
    return [k, v];
  }));

  /* Quantity is summed out of the line items, which are Mixed - a qty may be
     stored as a number or as a string depending on how the line reached the
     till. $convert with onError/onNull keeps a stray value from failing the
     whole pipeline and losing every other figure with it. */
  const [sums] = await PosInvoice.aggregate([
    { $match: matchIds },
    {
      $group: {
        _id: null,
        totalAmount: { $sum: { $ifNull: ['$totalAmount', 0] } },
        paid: { $sum: { $ifNull: ['$paid', 0] } },
        /* change handed back - `paid` is what the customer HANDED OVER
           (500 tendered on a 260 bill is paid 500), so the excess over the
           bill went back across the counter */
        returned: {
          $sum: {
            $max: [0, { $subtract: [{ $ifNull: ['$paid', 0] }, { $ifNull: ['$totalAmount', 0] }] }],
          },
        },
        sellDue: { $sum: { $ifNull: ['$sellDue', 0] } },
        totalQty: {
          $sum: {
            $reduce: {
              input: { $ifNull: ['$items', []] },
              initialValue: 0,
              in: {
                $add: [
                  '$$value',
                  { $convert: { input: '$$this.qty', to: 'double', onError: 0, onNull: 0 } },
                ],
              },
            },
          },
        },
      },
    },
  ]);

  const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

  /* WHAT THE COLLECTED FIGURE WAS PAID WITH, over the same filtered set.

     Read from the payments rows, the same way the list's own "paid with"
     line does: only rows carrying an amount count, and a bill with no
     payment rows at all (older bills, from before Multiple Pay) is counted
     under its billingType for whatever it has paid. That keeps the
     breakdown adding up to the Collected total. */
  const amountOf = { $convert: { input: '$$p.amount', to: 'double', onError: 0, onNull: 0 } };
  const byMethod = await PosInvoice.aggregate([
    { $match: matchIds },
    {
      $project: {
        rows: {
          $let: {
            vars: {
              real: {
                $filter: {
                  input: { $cond: [{ $isArray: '$payments' }, '$payments', []] },
                  as: 'p',
                  cond: { $gt: [amountOf, 0] },
                },
              },
            },
            in: {
              $cond: [
                { $gt: [{ $size: '$$real' }, 0] },
                {
                  $map: {
                    input: '$$real',
                    as: 'p',
                    in: { method: '$$p.method', loyalty: '$$p.loyalty', amount: amountOf },
                  },
                },
                [{ method: '$billingType', loyalty: false, amount: { $ifNull: ['$paid', 0] } }],
              ],
            },
          },
        },
        /* change given back on this bill - tendered over the bill */
        change: {
          $max: [0, { $subtract: [{ $ifNull: ['$paid', 0] }, { $ifNull: ['$totalAmount', 0] }] }],
        },
      },
    },
  ]);

  /* Folded into the buckets the counter reads: Cash, UPI (UPI/Card and the
     wallets added under it on the payment dialog), Loyalty Points, and any
     other method under its own name - Bank Deposit, Credit and the like. */
  const UPI_METHODS = ['upi/card', 'upi', 'paytm', 'phonepe', 'gpay'];
  const paidBy = new Map();
  const bucketOf = (row) => {
    const method = String(row?.method || '').trim();
    const key = method.toLowerCase();
    return row?.loyalty === true ? 'Loyalty Points'
      : key === 'cash' ? 'Cash'
        : UPI_METHODS.includes(key) ? 'UPI'
          /* Bank Deposit on the payment dialog (and any "bank ..." name) */
          : key.includes('bank') || key.includes('deposit') ? 'Bank'
            : method || 'Other';
  };
  /* CHANGE GIVEN BACK is taken off each bill (user, 22-10-2026): 200
     tendered on a 195 bill counts as Cash 195 - the 5 went back across the
     counter. It comes off that bill's Cash first, then Bank, then UPI, then
     anything else, never below zero, so the card adds up to what the shop
     kept. */
  const CHANGE_ORDER = ['Cash', 'Bank', 'UPI'];
  byMethod.forEach(({ rows, change }) => {
    const bill = new Map();
    (rows || []).forEach((row) => {
      const bucket = bucketOf(row);
      bill.set(bucket, (bill.get(bucket) || 0) + (Number(row.amount) || 0));
    });
    let left = Number(change) || 0;
    const order = [...CHANGE_ORDER, ...[...bill.keys()].filter((k) => !CHANGE_ORDER.includes(k))];
    for (const bucket of order) {
      if (left <= 0) break;
      const have = bill.get(bucket) || 0;
      const off = Math.min(have, left);
      if (off > 0) { bill.set(bucket, have - off); left -= off; }
    }
    bill.forEach((amount, bucket) => paidBy.set(bucket, (paidBy.get(bucket) || 0) + amount));
  });
  /* Cash, UPI and Bank are shown on the card (Bank added, user,
     12-10-2026) - shown even at zero so the card reads the same every day.
     Loyalty and the rest are still inside the Collected total, just not
     itemised. */
  const paidByList = ['Cash', 'UPI', 'Bank'].map((label) => ({ label, amount: round2(paidBy.get(label)) }));
  /* then the change given back and what stays in hand (user, 13-10-2026):
     Collected counts the money tendered, so without these the card read
     more than the bills came to */
  const returned = round2(sums && sums.returned);
  /* Return and Net taken off the card (user, 21-10-2026); in their place one
     Total row = Cash + UPI + Bank, the three rows above it */
  paidByList.push(
    { label: 'Total', amount: round2(paidByList.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)) }
  );

  /* QTY SOLD SPLIT INTO PIECES AND METRES, over the same filtered set - 15
     sarees and 10 metres of cloth is not 25 of anything.

     A line's kind is its own uomType when the till stored one (every
     barcoded line carries it), otherwise it is read from the free-text UOM
     by uomTypeOf(), the app's single definition of "is this metres". */
  const byUom = await PosInvoice.aggregate([
    { $match: matchIds },
    { $unwind: '$items' },
    {
      $group: {
        _id: { uomType: '$items.uomType', uom: '$items.uom' },
        qty: { $sum: { $convert: { input: '$items.qty', to: 'double', onError: 0, onNull: 0 } } },
      },
    },
  ]);
  const qtyBy = { PC: 0, MTR: 0 };
  byUom.forEach(({ _id, qty }) => {
    const stored = String(_id?.uomType || '').trim().toUpperCase();
    const kind = stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(_id?.uom);
    qtyBy[kind] += Number(qty) || 0;
  });
  const qtyByList = [
    { label: 'Pcs', amount: round2(qtyBy.PC) },
    { label: 'Mtrs', amount: round2(qtyBy.MTR) },
  ];

  return {
      count: summaryCount,
      totalAmount: round2(sums && sums.totalAmount),
      /* Collected = what the shop kept: tendered less the change given back
         (user, 22-10-2026), so it matches Total Amount when bills are paid */
      paid: round2((sums && sums.paid) - returned),
      paidBy: paidByList,
      sellDue: round2(sums && sums.sellDue),
      totalQty: round2(sums && sums.totalQty),
      qtyBy: qtyByList,
  };
}

/* handler() so a typed engine failure - an already-sold barcode, a lost race
   with another till - reaches the operator as its own message and status
   rather than an unhandled rejection. */
export const POST = handler(async (req) => {
  const session = await requirePermission(PERMISSIONS.POS_SELL);
  const cashier = isCashierRole(session.role);

  const body = await req.json();
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location,
    requireLocation: cashier,
  });
  if (!scope.ok) return scopeErrorResponse(scope);
  if (!scope.access.unrestricted && !scope.locationId) {
    return json({ error: 'Please select an authorized location.', code: 'LOCATION_REQUIRED' }, 422);
  }

  /* Ahead of validate(), so a refused sale comes back as 403 "not allowed"
     rather than 422 "your cart is wrong". */
  const denied = await screenDenial({
    session, ...POS, action: PERM.CREATE, businessId: scope.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);
  if (scope.businessId) doc.businessId = scope.businessId;
  if (scope.locationId) doc.locationId = scope.locationId;
  if (body.finYear) doc.finYear = body.finYear;

  if (cashier) {
    /* Cashiers can only bill on today's IST date — never allow backdating/future-dating. */
    const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    doc.date = new Date(todayIst);
  } else {
    doc.date = body.data?.date ? new Date(body.data.date) : new Date();
  }
  doc.customerId = body.data?.customerId && isValidObjectId(body.data.customerId) ? body.data.customerId : null;
  doc.customerContact = String(body.data?.customerContact || '');
  doc.counterId = cashier && isValidObjectId(session.counterId) ? session.counterId : body.data?.counterId && isValidObjectId(body.data.counterId) ? body.data.counterId : null;
  doc.createdByUserId = cashierOwnerId(session);
  doc.createdByName = String(session.name || session.email || '').trim();
  delete doc.updatedByUserId;
  delete doc.updatedByName;
  doc.billingType = String(body.data?.billingType || '');
  doc.exempted = String(body.data?.exempted || 'NO');
  /* Recorded at billing. Anything that is not explicitly Instagram - and
     every older bill with no field at all - is an offline store sale. */
  doc.salesChannel = normaliseSalesChannel(body.data?.salesChannel);

  /* Line items are normalised before they are stored. The till was writing
     `code` while every report reads `itemCode` (lib/reports.js lineItemCode),
     so no POS sale ever matched an item: outward stock came out as zero and
     the item-stock report showed closing stock equal to everything ever
     received. normaliseLines() writes both keys, so old screens that read
     `code` keep working and the reports start matching. */
  const submittedItems = body.data?.items;
  if (cashier && (!Array.isArray(submittedItems) || !submittedItems.some(line => line && !line.isReturn))) {
    return json({ error: 'Add at least one item to the bill.', code: 'ITEMS_REQUIRED' }, 422);
  }
  const priceScope = { ...scope, businessId: doc.businessId, locationId: doc.locationId };
  if (Array.isArray(submittedItems)) {
    if (submittedItems.some(line => !line || typeof line !== 'object' || Array.isArray(line))) {
      return json({ error: 'Invalid bill item.', code: 'INVALID_ITEM' }, 422);
    }
    doc.items = normaliseLines(cashier ? await priceCashierSaleLines(submittedItems, priceScope) : submittedItems);
    const invalidLine = doc.items.find((l) => !Number.isFinite(l.qty) || l.qty <= 0);
    if (invalidLine) {
      return json({ error: 'All bill items must have a quantity greater than zero.', code: 'INVALID_QTY' }, 422);
    }
  }

  const rawPayments = Array.isArray(body.data?.payments) ? body.data.payments : [];
  const hasManualLoyaltyPayment = rawPayments.some((p) => p && p.loyalty === true);
  /* Client requests must never forge loyalty payment rows; the server adds
     the loyalty payment row below only after validating eligibility and balance. */
  if (Array.isArray(body.data?.payments)) {
    doc.payments = rawPayments.filter((p) => !p || p.loyalty !== true);
  }
  if (body.data?.customerSnapshot) doc.customerSnapshot = body.data.customerSnapshot;
  if (body.data?.sellNote !== undefined) doc.sellNote = body.data.sellNote;
  if (body.data?.staffNote !== undefined) doc.staffNote = body.data.staffNote;
  if (rawPayments.some((p) => Number(p?.amount || 0) < 0)) {
    return json({ error: 'Payment amounts cannot be negative.', code: 'INVALID_PAYMENT' }, 422);
  }
  const shipResolved = await resolveServerPosShipment({
    shipping: body.data?.shipping,
    shippingDetails: body.data?.shippingDetails,
    businessId: doc.businessId || scope.businessId || body.business,
    locationId: doc.locationId || scope.locationId || body.location,
    customerId: doc.customerId,
    customerSnapshot: body.data?.customerSnapshot,
    allowLegacyFallback: false,
  });
  if (!shipResolved.ok) {
    return json({ error: shipResolved.error, code: shipResolved.code }, 422);
  }
  doc.shipping = shipResolved.shipping;
  doc.shippingDetails = shipResolved.shippingDetails;
  const itemsSubTotal = round2((doc.items || []).reduce(
    (sum, l) => sum + (l.isReturn ? -1 : 1) * Number(l.netAmount || 0),
    0,
  ));
  const useItemTotals = doc.shippingDetails?.enabled
    || (doc.items?.length && (cashier || itemsSubTotal !== 0 || body.data?.totalAmount === undefined));
  const rawNetTotal = useItemTotals
    ? round2(itemsSubTotal + doc.shipping)
    : round2(body.data?.totalAmount || 0);
  doc.totalAmount = useItemTotals ? posPayableWithShipment(itemsSubTotal, doc.shipping, doc.shippingDetails)
    : roundRupee(rawNetTotal);
  doc.roundOff = round2(doc.totalAmount - rawNetTotal);
  const forgedLoyaltyPaid = rawPayments
    .filter((p) => p && p.loyalty === true)
    .reduce((sum, p) => sum + Number(p?.amount || 0), 0);
  const submittedNonLoyaltyPaid = rawPayments
    .filter((p) => !p || p.loyalty !== true)
    .reduce((sum, p) => sum + (Number(p?.amount || 0) || 0), 0);
  doc.paid = round2(Math.max(0, rawPayments.length ? submittedNonLoyaltyPaid : (Number(body.data?.paid || 0) - forgedLoyaltyPaid)));

  const hasCustomerInput = Boolean(
    doc.customerId
    || String(doc.customerContact || '').trim()
    || doc.customerSnapshot
    || Number(body.data?.loyaltyRedeemPoints || 0) > 0
    || String(body.data?.loyaltySchemeId || '').trim()
    || Number(body.data?.loyaltyPointsEarned || 0) > 0,
  );
  if (hasCustomerInput) {
    const custDenied = await screenDenial({
      session,
      screen: SCREENS.CUSTOMER,
      label: 'Customer',
      action: PERM.READ,
      businessId: doc.businessId || scope.businessId || body.business,
    });
    if (custDenied) return json({ error: custDenied.message, code: custDenied.code }, 403);
    if (doc.customerId) {
      /* Global customer visibility: a customer created by any company/branch
         in this ERP is billable at all 4 branches while preserving original
         customer ownership on the Customer record and selling branch on the invoice. */
      const validCustomer = await Customer.findOne({
        _id: doc.customerId,
        contactKind: 'Customer',
      }).select('_id status').lean();
      if (!validCustomer) {
        return json({ error: 'Selected customer does not exist.', code: 'INVALID_CUSTOMER' }, 422);
      }
      if (String(validCustomer.status || '').toLowerCase() === 'inactive') {
        return json({ error: 'Selected customer is inactive.', code: 'CUSTOMER_INACTIVE' }, 422);
      }
    }
  }

  const spIds = [...new Set(
    [body.data?.salesPerson, ...(doc.items || []).map((l) => l?.salesPerson)]
      .map((v) => String(v || '').trim())
      .filter(Boolean),
  )];
  if (spIds.length) {
    const spDenied = await screenDenial({
      session,
      screen: SCREENS.SALES_PERSON,
      label: 'Sales Person',
      action: PERM.READ,
      businessId: doc.businessId || scope.businessId || body.business,
    });
    if (spDenied) return json({ error: spDenied.message, code: spDenied.code }, 403);
    if (spIds.some((id) => !isValidObjectId(id))) {
      return json({ error: 'Invalid sales person selection.', code: 'INVALID_SALES_PERSON' }, 422);
    }
    const matchedSpCount = await SalesPerson.countDocuments({
      _id: { $in: spIds },
      ...(doc.businessId ? { businessId: doc.businessId } : {}),
    });
    if (matchedSpCount !== spIds.length) {
      return json({ error: 'Selected sales person does not belong to this business.', code: 'INVALID_SALES_PERSON' }, 422);
    }
  }

  /* ------------------------------------------------------------------
     LOYALTY POINTS.

     The till sends how many points the customer wants to spend; the SERVER
     decides how many they may. Everything below is recomputed here from the
     ledger and the master - the request's own figure is only ever used as a
     ceiling, never as an answer. A till with a stale balance, or a second
     counter that spent the same points a moment ago, is refused rather than
     allowed to overdraw.

     Off unless the business has an active Loyalty Point master, and never
     for a walk-in: points belong to a named customer. Both of those leave
     every line below at zero, which is the sale exactly as it behaved before
     any of this existed.
     ------------------------------------------------------------------ */
  const requestedSchemeId = String(body.data?.loyaltySchemeId || '').trim();
  const resolution = doc.customerId
    ? await resolveCustomerLoyalty({
        businessId: doc.businessId,
        locationId: doc.locationId,
        customerId: doc.customerId,
        date: doc.date,
      })
    : { eligible: false, rules: null, reason: 'Loyalty points are not applicable for walk-in customers.' };
  const rules = resolution.rules;
  const wantsPoints = Math.max(0, Math.floor(Number(body.data?.loyaltyRedeemPoints || 0)));
  const wantsManualEarn = Math.max(0, Math.floor(Number(body.data?.loyaltyPointsEarned || 0))) > 0;
  const wantsManualLoyaltyAmount = Number(body.data?.loyaltyAmount || 0) > 0;
  const hasManualLoyaltyRequest = wantsPoints > 0
    || wantsManualEarn
    || wantsManualLoyaltyAmount
    || hasManualLoyaltyPayment
    || Boolean(requestedSchemeId);

  const schemeMismatch = Boolean(requestedSchemeId && (!rules || requestedSchemeId !== rules.schemeId));
  const loyaltyEligible = Boolean(resolution.eligible && rules && doc.customerId && !schemeMismatch);

  /* Reject any attempt to redeem, earn, override scheme, or inject loyalty
     values when the customer's Contact Type scheme is Not Applicable, inactive,
     outside its validity dates, or mismatched. */
  if (hasManualLoyaltyRequest && !loyaltyEligible) {
    return json({
      error: schemeMismatch
        ? 'Requested loyalty scheme does not match the eligible loyalty scheme for this customer.'
        : (resolution.reason || 'Loyalty Points Not Applicable for This Customer Type'),
      code: 'LOYALTY_NOT_ELIGIBLE',
    }, 403);
  }

  let redeemPoints = 0;
  let redeemAmount = 0;

  /* The scheme's REDEEM POINTS setting: 'nextDay' (the default, and every
     scheme saved before the field existed) leaves points earned since
     business-midnight out of the ceiling; 'instant' counts them. */
  const redeemNextDay = rules?.redeemTiming !== 'instant';
  const loyaltyTimeZone = loyaltyEligible ? await businessTimeZone(doc.businessId) : '';

  /* WhatsApp OTP before redeeming (user, 11-12-2026): when the scheme says
     "OTP Required = YES" the bill must carry a verified, unused OTP token for
     this customer - see /api/loyalty/otp/send and /verify. */
  const loyaltyOtpToken = String(body.data?.loyaltyOtpToken || '').trim();
  if (loyaltyEligible && wantsPoints > 0 && rules?.otpRequired) {
    const otpCheck = await checkLoyaltyOtpToken({
      token: loyaltyOtpToken, businessId: doc.businessId, customerId: doc.customerId,
    });
    if (!otpCheck.ok) {
      return json({ error: otpCheck.error, code: 'LOYALTY_OTP_REQUIRED' }, 403);
    }
  }

  if (loyaltyEligible && wantsPoints > 0) {
    const balance = await pointsBalance({
      businessId: doc.businessId, customerId: doc.customerId,
      excludeEarnedToday: redeemNextDay, timeZone: loyaltyTimeZone,
    });
    const allowed = allowedRedemption({ rules, balance, billAmount: doc.totalAmount });

    /* Asked for more than the rules or the balance permit. Refused outright
       rather than quietly trimmed: the customer has been told a price, and a
       till that silently takes fewer points than it showed sends them away
       having paid more than the screen said. */
    if (wantsPoints > allowed.points) {
      return json({
        error: allowed.reason
          || `Only ${allowed.points} of the ${wantsPoints} points asked for can be redeemed on this bill.`,
        code: 'LOYALTY_NOT_AVAILABLE',
        allowedPoints: allowed.points,
        balance,
      }, 409);
    }

    redeemPoints = wantsPoints;
    redeemAmount = redemptionValue(rules, redeemPoints);
  }

  /* Points are a PAYMENT, not a discount. totalAmount stays the value of the
     goods - which is what the tax on the bill was worked out from, and what
     a return has to credit - and the points settle part of it, exactly as
     cash would. So a 1000 bill met with 300 points leaves 700 to collect. */
  doc.loyaltyPointsRedeemed = redeemPoints;
  doc.loyaltyAmount = redeemAmount;
  doc.loyaltySchemeId = loyaltyEligible && rules?.schemeId ? rules.schemeId : null;
  doc.loyaltySchemeName = loyaltyEligible ? String(rules?.name || '') : '';

  if (redeemAmount > 0) {
    doc.paid = round2(Number(doc.paid || 0) + redeemAmount);
    doc.payments = [
      ...(Array.isArray(doc.payments) ? doc.payments : []),
      {
        method: rules.name || 'Loyalty Points',
        amount: redeemAmount,
        note: `${redeemPoints} points`,
        loyalty: true,
      },
    ];
  }

  doc.sellDue = Math.max(0, round2(doc.totalAmount - doc.paid));
  doc.paymentStatus = doc.sellDue === 0 ? 'Paid' : doc.paid > 0 ? 'Part Paid' : 'Unpaid';

  /* Split sale vs exchange-return legs. Return lines do NOT decrement stock as
     outbound sales; they must trace back to an original invoice (or pre-saved
     PosReturn credit) and restore stock via executePosReturnInTransaction. */
  const saleLines = (doc.items || []).filter((l) => !l.isReturn);
  const returnLines = (doc.items || []).filter((l) => l.isReturn);
  const exchangeInvoiceId = isValidObjectId(body.data?.exchangeInvoiceId) ? body.data.exchangeInvoiceId : null;
  const exchangeReturnId = isValidObjectId(body.data?.exchangeReturnId) ? body.data.exchangeReturnId : null;
  const replacementProducts = saleLines.reduce((sum, line) => sum + line.netAmount, 0);
  const replacementSubtotal = round2(replacementProducts + doc.shipping);
  const replacementPayable = posPayableWithShipment(replacementProducts, doc.shipping, doc.shippingDetails);
  const refundMode = String(body.data?.exchangeRefundMode || 'Exchange Credit');

  let parentInv = null;
  let existingCredit = null;
  let exchangeRetryFilter = null;
  if (returnLines.length > 0 || exchangeInvoiceId || exchangeReturnId) {
    if (!saleLines.length || (!exchangeReturnId && !returnLines.length)) {
      return json({ error: 'An exchange needs a valid return and at least one replacement item.' }, 422);
    }
    if (rawPayments.some(row => Number(row?.amount) > 0 && isPosCreditMode(row?.method))) {
      return json({ error: 'Enter only additional payments. The system applies the return credit automatically.' }, 422);
    }
    await requirePermission(PERMISSIONS.POS_RETURN, { locationId: scope.locationId });
    const retDenied = await screenDenial({
      session,
      screen: SCREENS.POS_RETURN,
      label: 'POS returns',
      action: PERM.CREATE,
      businessId: doc.businessId || scope.businessId || body.business,
    });
    if (retDenied) return json({ error: retDenied.message, code: retDenied.code }, 403);
    if (validPosRequestId(body.data?.exchangeRequestId)) {
      doc.exchangeRequestId = body.data.exchangeRequestId;
      exchangeRetryFilter = {
        exchangeRequestId: doc.exchangeRequestId, businessId: doc.businessId, locationId: doc.locationId,
        createdByUserId: doc.createdByUserId, ...activePosTransaction,
      };
      const prior = await PosInvoice.findOne(exchangeRetryFilter)
        .select('invoiceNo exchangeReturnId exchangeReturnNo').lean();
      if (prior) return json(posSaveResult(prior));
    }

    if (exchangeReturnId) {
      existingCredit = await PosReturn.findOne({ _id: exchangeReturnId, ...activePosTransaction }).lean();
      if (!existingCredit) {
        return json({ error: 'Selected return credit note was not found.', code: 'RETURN_NOT_FOUND' }, 422);
      }
      const credLocDenied = await assertDocumentLocationAccess(session, existingCredit);
      if (credLocDenied) return credLocDenied;
      const creditOwnerDenied = assertCashierDocumentAccess(session, existingCredit, 'processedByUserId');
      if (creditOwnerDenied) return creditOwnerDenied;
      if (doc.businessId && String(existingCredit.businessId) !== String(doc.businessId)) {
        return json({ error: 'Return credit note belongs to a different business.', code: 'BUSINESS_MISMATCH' }, 422);
      }
      if (String(existingCredit.locationId) !== String(doc.locationId) || String(existingCredit.customerId || '') !== String(doc.customerId || '')) {
        return json({ error: 'Use this credit note at its location and for its original customer.' }, 422);
      }
      if (existingCredit.exchangeInvoiceId) {
        return json({
          error: `Return credit ${existingCredit.invoiceNo || ''} was already applied to exchange invoice ${existingCredit.exchangeInvoiceNo || ''}.`,
          code: 'CREDIT_ALREADY_USED',
        }, 409);
      }
      if (!refundableCredit(existingCredit)) {
        return json({ error: 'This return has no remaining credit to apply.' }, 422);
      }
      if (existingCredit.parentInvoiceId) {
        parentInv = await PosInvoice.findById(existingCredit.parentInvoiceId).lean();
      }
      doc.exchangeReturnId = existingCredit._id;
      doc.exchangeReturnNo = existingCredit.invoiceNo || '';
      doc.exchangeCreditAmount = round2(existingCredit.totalAmount || 0);
    } else if (returnLines.length > 0) {
      if (!exchangeInvoiceId) {
        return json({
          error: 'Select the original POS invoice for the returned exchange item before billing.',
          code: 'PARENT_INVOICE_REQUIRED',
        }, 422);
      }
      if (returnLines.some((l) => !l.barcodeNo)) {
        return json({
          error: 'Returned exchange items must reference a sold barcode.',
          code: 'BARCODE_REQUIRED',
        }, 422);
      }
      parentInv = await PosInvoice.findOne({
        _id: exchangeInvoiceId,
        ...(cashier ? originalPosInvoiceFilter(scope) : activePosTransaction),
      }).lean();
      if (!parentInv) {
        return json({ error: 'Original POS invoice is unavailable for exchange at the selected location.', code: 'NOT_FOUND' }, 422);
      }
      const parentLocDenied = await assertDocumentLocationAccess(session, parentInv);
      if (parentLocDenied) return parentLocDenied;
      if (doc.businessId && String(parentInv.businessId) !== String(doc.businessId)) {
        return json({ error: 'Original invoice belongs to a different business.', code: 'BUSINESS_MISMATCH' }, 422);
      }
    }

    if (parentInv) {
      // A cashier can reuse their own credit even when its original sale was
      // billed by a colleague. Credit ownership is checked above.
      if (existingCredit && cashier && (
        String(parentInv.businessId) !== String(doc.businessId)
        || String(parentInv.locationId) !== String(doc.locationId)
      )) {
        return json({ error: 'Original invoice is unavailable at the selected location.', code: 'WRONG_LOCATION' }, 403);
      }
      doc.exchangeParentInvoiceId = parentInv._id;
      doc.exchangeParentInvoiceNo = parentInv.invoiceNo || '';
    }
  }

  /* Barcoded sale lines are the ones that move stock outward. A line entered from the item
     master without a barcode still bills, but cannot decrement a specific
     unit - there is nothing physical to decrement. */
  const codes = [...new Set(saleLines.map((l) => String(l.barcodeNo || '').trim()).filter(Boolean))];
  const incentiveIssuedAt = new Date();

  const created = await withTransaction(async (dbSession) => {
    if ((existingCredit || returnLines.length) && !dbSession) {
      throw new InventoryError('TRANSACTION_REQUIRED', 'Exchange checkout is temporarily unavailable.', { status: 503 });
    }
    if (exchangeRetryFilter) {
      const prior = await PosInvoice.findOne(exchangeRetryFilter)
        .select('invoiceNo exchangeReturnId exchangeReturnNo').session(dbSession).lean();
      if (prior) return prior;
    }
    if (cashier) await priceCashierSaleLines(saleLines, { ...priceScope, session: dbSession });
    if (!doc.invoiceNo) {
      doc.invoiceNo = await nextDocNumber(PosInvoice, 'invoiceNo', 'POS', {
        businessId: doc.businessId, locationId: doc.locationId, finYear: doc.finYear,
      }, dbSession);
      /* POS INVOICE NUMBERS READ "POS0070". With no prefix set for POS on the
         Doc Setup master the series is bare digits, so "POS" goes in front -
         the running number is the same counter as before, so numbering
         carries on (0069 -> POS0070) rather than restarting. A prefix set on
         Doc Setup still wins: a number that already starts with letters is
         left exactly as issued. */
      if (/^\d/.test(doc.invoiceNo)) doc.invoiceNo = 'POS' + doc.invoiceNo;
    }

    const [invoice] = await PosInvoice.create([doc], dbSession ? { session: dbSession } : {});

    /* Exchange return leg runs BEFORE outbound sale deduction so that an
       exchange returning and re-billing the same barcode (or restoring a
       sold piece before re-allocating stock) sees the restored IN_STOCK row
       within this same transaction. */
    let credit;
    let exchangeRefund;
    if (exchangeReturnId) {
      credit = await PosReturn.findOneAndUpdate(
        { _id: exchangeReturnId, exchangeInvoiceId: null, updatedAt: existingCredit.updatedAt, ...activePosTransaction },
        { $set: { exchangeInvoiceId: invoice._id, exchangeInvoiceNo: invoice.invoiceNo } },
        { session: dbSession || undefined, new: true }
      );
      if (!credit) {
        throw new InventoryError(
          'CREDIT_ALREADY_USED',
          'This return credit note was already applied to another exchange invoice.',
          { status: 409 }
        );
      }
      const { refundDue } = exchangeAmounts(replacementPayable, credit.totalAmount, refundableCredit(credit), { roundReplacement: false });
      if (refundDue > 0) {
        if (refundMode === 'Exchange Credit') {
          throw new InventoryError('REFUND_MODE_REQUIRED', 'Choose how to settle the exchange refund.', { status: 422 });
        }
        try {
          exchangeRefund = settlePosRefund(refundDue, { mode: refundMode, payments: body.data?.exchangeRefundPayments });
        } catch (error) {
          throw new InventoryError('INVALID_REFUND', error.message, { status: 422 });
        }
        await PosReturn.updateOne({ _id: credit._id }, { $set: {
          customerCreditAmount: exchangeRefund.customerCreditAmount,
        } }, { session: dbSession });
      } else {
        await PosReturn.updateOne({ _id: credit._id }, { $set: { customerCreditAmount: 0 } }, { session: dbSession });
      }
    } else if (returnLines.length > 0 && parentInv) {
      credit = await executePosReturnInTransaction({
        dbSession,
        invoice: parentInv,
        requestedItems: returnLines.map((r) => ({ barcodeNo: r.barcodeNo, qty: r.qty })),
        businessId: doc.businessId,
        locationId: doc.locationId,
        stockPointId: doc.stockPointId
          || (String(doc.locationId) === String(parentInv.locationId) ? parentInv.stockPointId : null) || null,
        finYear: doc.finYear || parentInv.finYear || '',
        date: doc.date,
        reason: String(body.data?.exchangeReason || 'Exchange'),
        notes: `Exchanged against POS invoice ${invoice.invoiceNo}`,
        refundMode,
        refundPayments: body.data?.exchangeRefundPayments,
        replacementSubtotal: replacementPayable,
        roundReplacement: false,
        customerName: '',
        processedBy: session.name || session.email || '',
        user: session,
        processedCounterId: doc.counterId,
        exchangeInvoiceId: invoice._id,
        exchangeInvoiceNo: invoice.invoiceNo,
      });
    }
    if (credit) {
      const settle = exchangeAmounts(replacementPayable, credit.totalAmount, existingCredit ? refundableCredit(existingCredit) : credit.totalAmount,
        { roundReplacement: false });
      if (settle.settlementDue <= 0 && doc.paid > 0) {
        throw new InventoryError('INVALID_EXCHANGE_TENDER', 'This exchange has no additional payment due.', { status: 422 });
      }
      if (redeemAmount > Math.max(0, settle.settlementDue)) {
        throw new InventoryError('LOYALTY_NOT_AVAILABLE', 'Loyalty redemption exceeds the exchange amount due.', { status: 422 });
      }
      const sellDue = Math.max(0, round2(settle.settlementDue - doc.paid));
      const patch = {
        items: [...saleLines, ...credit.items.map(line => ({ ...line, isReturn: true }))],
        exchangeReturnId: credit._id, exchangeReturnNo: credit.invoiceNo,
        exchangeParentInvoiceId: credit.parentInvoiceId, exchangeParentInvoiceNo: credit.parentInvoice,
        exchangeCreditAmount: credit.totalAmount, exchangeReplacementAmount: settle.replacementAmount,
        exchangeSettlementAmount: settle.settlementDue, exchangeRefundPayments: exchangeRefund?.refundPayments || [],
        exchangeRefundAmount: Number((existingCredit ? exchangeRefund?.refundAmount : credit.refundAmount) || 0),
        totalAmount: settle.difference, roundOff: round2(settle.replacementAmount - replacementSubtotal),
        sellDue, paymentStatus: sellDue === 0 ? 'Paid' : doc.paid > 0 ? 'Part Paid' : 'Unpaid',
      };
      await PosInvoice.updateOne({ _id: invoice._id }, { $set: patch }, { session: dbSession });
      Object.assign(doc, patch);
      invoice.set(patch);
    }

    /* Re-read and re-check every outbound sale barcode INSIDE the transaction,
       after any exchange return leg above has restored returned pieces to stock. */
    const units = codes.length
      ? await loadUnits(codes, { businessId: doc.businessId, locationId: doc.locationId, session: dbSession, posSale: true })
      : [];

    /* a code may be any spelling the unit answers to - its own number, its
       composed value, its old barcode. Each code needs a unit of its own: a
       second code for a unit already on the bill (another spelling of it,
       its old barcode) has none left, and is refused rather than billed twice. */
    const unitOf = unitsByCode(codes, units);
    const incentiveUnits = new Map(unitOf);
    for (const unit of units) incentiveUnits.set(barcodeKey(unit.barcodeNo || unit.barcodeGenerated), unit);
    const missing = codes.filter((c, i) =>
      !unitOf.has(barcodeKey(c)) || codes.findIndex((d) => sameBarcode(d, c)) < i);
    if (missing.length) {
      throw new InventoryError('BARCODE_NOT_FOUND',
        'These barcodes are no longer in the system: ' + missing.slice(0, 8).join(', '),
        { status: 422, skipped: missing });
    }
    if (cashier && returnLines.length) {
      for (const line of saleLines.filter(line => line.barcodeNo)) {
        assertCashierSalePrice(line, cashierBarcodeSalePricing(line, unitOf, doc.locationId));
      }
    }

    /* The line keeps the unit's own number, whatever spelling reached the
       till - returns and exchanges look the sale up by it. */
    let itemsCanonChanged = false;
    (doc.items || []).forEach((l) => {
      if (l.isReturn) return;
      const unit = l.barcodeNo ? unitOf.get(barcodeKey(l.barcodeNo)) : null;
      if (unit) {
        const canonical = unit.barcodeNo || unit.barcodeGenerated || l.barcodeNo;
        if (canonical !== l.barcodeNo) {
          l.barcodeNo = canonical;
          itemsCanonChanged = true;
        }
      }
    });
    if (itemsCanonChanged) {
      await PosInvoice.updateOne(
        { _id: invoice._id },
        { $set: { items: doc.items } },
        dbSession ? { session: dbSession } : {}
      );
    }

    const unavailable = units.filter((u) => u.status && u.status !== BARCODE_STATUS.IN_STOCK);
    if (unavailable.length) {
      throw new InventoryError('BARCODE_UNAVAILABLE',
        unavailable.map((u) =>
          (u.barcodeNo || u.barcodeGenerated) +
          (u.status === BARCODE_STATUS.SOLD
            ? ' was already sold' + (u.billingNo ? ' on ' + u.billingNo : '')
            : ' is ' + String(u.status).toLowerCase().replace(/_/g, ' '))
        ).join('; ') + '.',
        { status: 409, skipped: unavailable.map((u) => u.barcodeNo || u.barcodeGenerated) });
    }

    /* POINTS MOVE WITH THE BILL, in this same transaction. A sale that rolls
       back must not leave a customer's balance spent or credited, and points
       earned against an invoice that does not exist can never be explained.

       saleLedgerRows works the earning out on what was actually PAID - the
       bill less whatever the points just took off it - so spending points
       cannot itself earn more of them.

       Written straight to the collection rather than through a helper that
       re-reads: everything was decided above, under the same rules, and the
       rows are the record of that decision. */
    if (loyaltyEligible) {
      /* Re-verify redeemable balance inside the transaction to prevent
         concurrent duplicate redemptions across tills. */
      if (redeemPoints > 0) {
        const liveBalance = await pointsBalance({
          businessId: doc.businessId,
          customerId: doc.customerId,
          excludeEarnedToday: redeemNextDay,
          timeZone: loyaltyTimeZone,
          session: dbSession,
        });
        const liveAllowed = allowedRedemption({ rules, balance: liveBalance, billAmount: doc.totalAmount });
        if (redeemPoints > liveAllowed.points) {
          throw new InventoryError(
            'LOYALTY_NOT_AVAILABLE',
            liveAllowed.reason || 'Loyalty point balance changed before billing completed.',
            { status: 409 }
          );
        }
      }

      const itemsTax = round2((doc.items || []).reduce((sum, l) => {
        const signedLine = (l.isReturn ? -1 : 1) * Number(l.netAmount || 0);
        const rate = Number(l.gst || 0);
        return sum + (signedLine - signedLine / (1 + rate / 100));
      }, 0));
      const finalItemsNet = credit
        ? round2(doc.items.reduce((sum, line) => sum + (line.isReturn ? -1 : 1) * Number(line.netAmount || 0), 0))
        : itemsSubTotal;
      const loyaltyTaxableAmount = (doc.items || []).length
        ? round2(finalItemsNet - itemsTax)
        : rawNetTotal;

      const ledgerRows = saleLedgerRows({
        rules,
        businessId: doc.businessId,
        locationId: doc.locationId,
        customerId: doc.customerId,
        invoiceId: invoice._id,
        invoiceNo: invoice.invoiceNo,
        billAmount: doc.totalAmount,
        taxableAmount: loyaltyTaxableAmount,
        redeemPoints,
        schemeId: rules.schemeId,
        schemeName: rules.name,
        createdBy: session?.name || session?.email || '',
      });

      if (ledgerRows.length) {
        await LoyaltyLedger.create(ledgerRows, dbSession ? { session: dbSession } : {});
        const earnedRow = ledgerRows.find((r) => r.points > 0);
        /* stamped on the invoice too, so the bill can say what it gave
           without the ledger having to be joined to read it */
        if (earnedRow) {
          await PosInvoice.updateOne(
            { _id: invoice._id },
            { $set: { loyaltyPointsEarned: earnedRow.points } },
            dbSession ? { session: dbSession } : {}
          );
          invoice.loyaltyPointsEarned = earnedRow.points;
        }
      }
    }

    /* The write that was missing entirely: without it a barcode stayed in
       stock after being billed and could be sold again from another till. */
    /* HOW MUCH EACH ROW GIVES UP. The bill's line quantity, not the whole
       row: a batch row holding 3 pieces sells 1 and keeps 2 (see sellUnits).
       A line asking for more than its row holds draws the rest from other
       in-stock rows of the same barcode at this business (an IC challan can
       land one barcode as several rows); short even then, the bill is
       refused rather than selling stock that is not there. */
    const toSell = [...units];
    const qtyByUnit = new Map();
    const incentiveAllocations = new Map();
    if (units.length) {
      const asked = new Map();
      saleLines.forEach((l) => {
        const unit = l.barcodeNo ? unitOf.get(barcodeKey(l.barcodeNo)) : null;
        const q = Number(l.qty);
        if (unit && q > 0) asked.set(String(unit._id), (asked.get(String(unit._id)) || 0) + q);
      });
      const taken = new Set(units.map((u) => String(u._id)));
      for (const unit of units) {
        let need = asked.get(String(unit._id));
        if (!(need > 0)) continue;
        const have = inHandQty(unit);
        qtyByUnit.set(String(unit._id), Math.min(need, have));
        const primary = { unit, qty: Math.min(need, have) };
        const allocated = [primary];
        incentiveAllocations.set(String(unit._id), allocated);
        need = Math.round((need - have) * 1000) / 1000;
        if (need <= 0.0005) continue;

        const more = await BarcodeLabel.find({
          businessId: String(doc.businessId),
          barcodeNo: unit.barcodeNo,
          status: BARCODE_STATUS.IN_STOCK,
          _id: { $nin: [...taken] },
        }).session(dbSession || null).lean();
        for (const row of more) {
          if (need <= 0.0005) break;
          const take = Math.min(need, inHandQty(row));
          if (take <= 0) continue;
          taken.add(String(row._id));
          toSell.push(row);
          qtyByUnit.set(String(row._id), take);
          allocated.push({ unit: row, qty: take });
          need = Math.round((need - take) * 1000) / 1000;
        }
        if (need > 0.0005) {
          /* Physical stock verified at POS may exceed ERP closing stock. After
             exhausting all in-stock rows for this barcode, post the remaining
             sold quantity onto the scanned unit without creating fake stock or
             mutating opening stock, keeping StockMovement & sales[] exact. */
          const currentTake = Number(qtyByUnit.get(String(unit._id)) || 0);
          qtyByUnit.set(String(unit._id), Math.round((currentTake + need) * 1000) / 1000);
          primary.qty = qtyByUnit.get(String(unit._id));
        }
      }

    }

    const incentiveBill = { ...doc, salesPersonId: body.data?.salesPerson };
    const incentiveSnapshots = await snapshotIncentiveSale(incentiveBill, saleLines, incentiveUnits, incentiveAllocations, incentiveIssuedAt, dbSession);
    await PosInvoice.updateOne({ _id: invoice._id }, { $set: { incentiveSnapshots } }, { session: dbSession || undefined });
    invoice.set('incentiveSnapshots', incentiveSnapshots);

    if (units.length) {
      await sellUnits({
        units: toSell, invoice, locationId: doc.locationId, user: session, session: dbSession, qtyByUnit, allowNegativeStock: true,
      });
    }

    /* Lines the operator ticked STOCK ISSUE on are also recorded as a Stock
       Adjustment, so they show on Inventory -> Stock Adjustment. One document
       per bill carrying only the ticked lines; an untouched line stays a
       plain sale and is not repeated here.

       DELIBERATELY NOT calling adjustStock(). That is what the manual
       adjustment screen does, and it is right there because nothing else has
       moved the stock yet. Here sellUnits() above has ALREADY taken these
       units out (IN_STOCK -> SOLD) and written their POS_OUT ledger rows, so
       adjusting again would remove the same stock twice and leave the
       movement ledger disagreeing with the barcode rows. This record is the
       register entry, not a second movement.

       Inside the same transaction as the invoice: a bill that rolls back must
       not leave an adjustment behind pointing at a sale that never happened. */
    /* ONE VOCABULARY ACROSS BOTH SCREENS. The manual adjustment screen's scan
       tabs are "Stock Addition" and "Stock Subtraction", and the rows it
       writes carry type "Addition" - so the till files "Subtraction" and
       "Addition" rather than the "ISSUE" it used to write, which was the same
       idea under a third name. Rows already stored as "ISSUE" keep that value;
       nothing rewrites history. */
    const registerEntry = async (lines, type, reason) => {
      if (!lines.length) return;

      const adjustmentNo = await nextDocNumber(
        StockAdjustment, 'adjustmentNo', 'Stock Adjustment',
        { businessId: doc.businessId, locationId: doc.locationId, finYear: doc.finYear },
        dbSession
      );

      await StockAdjustment.create([{
        businessId: doc.businessId,
        locationId: doc.locationId,
        finYear: doc.finYear,
        adjustmentNo,
        type,
        adjustmentReason: reason,
        adjustmentDate: doc.date,
        remarks: 'Auto-created from POS invoice ' + (invoice.invoiceNo || ''),
        createdBy: session?.name || session?.email || '',
        items: lines,
      }], dbSession ? { session: dbSession } : {});
    };

    /* Check adjustStock permission if any line has stock adjustment flags */
    const hasStockAdjustment = (doc.items || []).some((l) => l.stockIssue === true || l.stockAddition === true);
    if (hasStockAdjustment) {
      const stockDenied = await screenDenial({
        session,
        screen: SCREENS.POS,
        label: 'POS bills',
        action: PERM.ADJUST_STOCK,
        businessId: doc.businessId || scope.businessId || body.business,
      });
      if (stockDenied) throw new InventoryError(stockDenied.code, stockDenied.message, { status: 403 });
    }

    /* Each tick files its own document, so a bill carrying both produces one
       of each rather than a mixed one that neither screen could read. */
    await registerEntry(
      (doc.items || []).filter((l) => l.stockIssue === true),
      'Subtraction', 'POS Stock Issue'
    );
    await registerEntry(
      (doc.items || []).filter((l) => l.stockAddition === true),
      'Addition', 'POS Stock Addition'
    );

    return invoice;
  });

  /* the OTP that allowed this redemption cannot be used for another bill */
  if (redeemPoints > 0 && loyaltyOtpToken) {
    await markLoyaltyOtpUsed(loyaltyOtpToken, created._id).catch(() => {});
  }

  return json(posSaveResult(created));
});

function posSaveResult(created) {
  return {
    ok: true,
    id: String(created._id),
    invoiceNo: created.invoiceNo,
    exchangeReturnId: created.exchangeReturnId ? String(created.exchangeReturnId) : '',
    exchangeReturnNo: created.exchangeReturnNo || '',
  };
}

/* Writes both key spellings, and carries the barcode through so the sale can
   be traced back to the physical unit and returned against it later. */
function normaliseLines(items) {
  return (items || []).map((l) => {
    const itemCode = String(l.itemCode ?? l.code ?? l['Item Code'] ?? '').trim();
    const rawQty = l.qty ?? l.Qty ?? l.QTY;
    const parsedQty = (rawQty === undefined || rawQty === null || rawQty === '') ? 0 : Number(rawQty);
    const qty = Number.isFinite(parsedQty) ? Math.round(parsedQty * 1000) / 1000 : NaN;
    const { rate, discountPct, discountAmt, netAmount } = posLinePricing({ ...l, qty });

    return {
      ...l,
      itemCode,
      code: itemCode || l.code || '',
      itemName: l.itemName || l.name || '',
      barcodeNo: String(l.barcodeNo || l.barcode || '').trim(),
      qty,
      rate,
      discountPct,
      discountAmt,
      netAmount,
    };
  });
}

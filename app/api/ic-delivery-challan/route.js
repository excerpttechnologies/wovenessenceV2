import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import IcDeliveryChallan from '@/models/IcDeliveryChallan';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';

const IC_DC = { screen: SCREENS.IC_DELIVERY_CHALLAN, label: 'inter company delivery challans' };

import { resolveRefLabels } from '@/lib/refLabels';
import { validate, escapeRegex } from '@/lib/validate';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import StockPoint from '@/models/StockPoint';
import { isValidGstin, normalizeGstin } from '@/lib/gstin';
import { GET as lookupChallanItem } from './item-lookup/route';
import { reserveSequence } from '@/models/Counter';
import { checkRoute } from '@/lib/icRouting';
import { shipChallanStock, IcStockError } from '@/lib/icStock';
import { withTransaction } from '@/lib/inventory';
import { FIELDS, TOTAL_KEYS, computeTotals } from '@/app/admin/transaction/intercompanysell/deliverychallan/fields';
import { sortedPage } from '@/lib/listSort';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { ProfitSharePricingError } from '@/lib/profitSharePricing';
import { prepareIcChallanLines } from '@/lib/icProfitSharing';

/* /api/ic-delivery-challan - list + create. */

const json = (d, s = 200) => Response.json(d, { status: s });
const PER_PAGE = 10;

/* ---------------------------------------------------------- DC number ----

   DC/26-27/TF/1000

     DC     fixed
     26-27  the financial year, short form
     TF     the branch RAISING the challan - Temple Fabrics. Suvarna Fabrics
            gives SF, Omshree Fabs OF.
     1000   a running number, per branch and per financial year

   Built here rather than through lib/docnumber.js and the Doc Setup master
   on purpose: this format is fixed for inter company challans and is not
   meant to be re-configured per business.

   The running number still comes from models/Counter.js, so it is atomic -
   two challans saved at the same moment cannot take the same number, and
   deleting one does not hand its number to the next. */

const FY_SHORT = (finYear) => {
  const [a, b] = String(finYear || '').split('-');
  return a && b ? a.slice(2) + '-' + b.slice(2) : String(finYear || '');
};

/* Initials of the first two meaningful words of the branch name.

   Anything in brackets is dropped first - "OMSHREE FABS (TEMPLE FABRICS,
   SILKS AND SAREES)" is Omshree Fabs, and carrying the parent's name into
   the code would make every branch read TF. */
const BRANCH_CODE = (name) => {
  const words = String(name || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^A-Za-z ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const code = words.slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return code || 'XX';
};

async function nextDcNo({ businessId, finYear }) {
  const business = businessId
    ? await Business.findById(businessId).select('name').lean()
    : null;

  const branch = BRANCH_CODE(business && business.name);
  const fy = FY_SHORT(finYear);

  /* one series per branch per year - the counter name carries both, so
     Suvarna's numbering is independent of Temple Fabrics' */
  const seq = await reserveSequence('icDcNo|' + branch, { businessId, finYear }, 1);

  return ['DC', fy, branch, 999 + seq].join('/');
}

/* Totals are RECOMPUTED here from the line items rather than trusted from the
   form, the way the Transport module handles freight. A request carrying its
   own taxableValue or netValue has those values ignored. */
function applyTotals(doc, body, preparedItems = null) {
  const items = Array.isArray(preparedItems)
    ? preparedItems
    : (Array.isArray(body.data?.items) ? body.data.items : []);
  const t = computeTotals(items, {
    discountPercent: body.data?.discountPercent,
    roundOffDiscountAmt: body.data?.roundOffDiscountAmt,
  });

  doc.items = items.map((item, index) => {
    const { igst, cgst, sgst, ...amounts } = t.calc[index];
    return { ...item, ...amounts, igstAmount: igst, cgstAmount: cgst, sgstAmount: sgst };
  });
  doc.discountPercent = Number(body.data?.discountPercent) || 0;
  doc.roundOffDiscountAmt = Number(body.data?.roundOffDiscountAmt) || 0;
  doc.taxableValue = t.taxableValue;
  doc.igstTotal = t.igstTotal;
  doc.cgstTotal = t.cgstTotal;
  doc.sgstTotal = t.sgstTotal;
  doc.roundOff = t.roundOff;
  doc.totalQty = t.totalQty;
  doc.netValue = t.netValue;
}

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

  /* Only refuses when this role has a saved permission matrix that withholds
     it - see lib/screenPermission.js. */
  const denied = await screenDenial({
    session, ...IC_DC, action: PERM.READ, businessId: scope.businessId || sp.get('business'),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(500, Number(sp.get('perPage') || PER_PAGE));

  const filter = {};
  filter.deletedAt = null;
  if (scope.businessFilter) filter.businessId = scope.businessFilter;
  if (scope.locationFilter) filter.locationId = scope.locationFilter;
  const y = sp.get('finYear'); if (y) filter.finYear = y;

  /* the Sales Invoice picker asks for one destination at a time */
  const tb = sp.get('toBusinessId'); if (tb && isValidObjectId(tb)) filter.toBusinessId = tb;
  const tl = sp.get('toLocationId'); if (tl && isValidObjectId(tl)) filter.toLocationId = tl;

  const from = sp.get('startDate');
  const to = sp.get('endDate');
  if (from) filter.dcDate = { ...(filter.dcDate || {}), $gte: new Date(from) };
  if (to) filter.dcDate = { ...(filter.dcDate || {}), $lte: new Date(to + 'T23:59:59') };

  /* WHICH HALF OF THE BOOK: waiting for the receiver, or accepted by them.

     The Delivery Challan screen shows two sections and asks once for each.
     receivedAt is stamped by lib/icReceive.js when somebody standing in the
     DESTINATION branch approves the challan, so null is "still sitting there"
     and a date is "landed".

     $eq/$ne null both match a MISSING field as well as a null one, which
     matters for challans written before receivedAt joined the schema.

     Absent means no condition at all, so every other caller of this route -
     the Sales Invoice picker, the print screens - is unaffected. */
  const received = sp.get('received');
  if (received === 'yes') filter.receivedAt = { $ne: null };
  if (received === 'no') filter.receivedAt = { $eq: null };

  /* "unconverted" challans: no inter company sales invoice raised yet.
     $eq: null matches missing AND null - passing '' here would be cast
     against an ObjectId path and throw. */
  const unconverted = sp.get('unconverted');
  if (unconverted) filter[unconverted] = { $eq: null };

  const search = (sp.get('search') || '').trim();
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [{ dcNo: rx }, { customerGstn: rx }, { customerAddress: rx }];
  }

  const total = await IcDeliveryChallan.countDocuments(filter);

  /* THE SUMMARY BOXES REPORT THE WHOLE BOOK, not the half in the table below
     them. The two sections each ask with their own `received`, so honouring
     that split here too would make Total DC No read 23 on a screen holding 25
     challans - it would count the section the boxes happen to sit above.

     Only the received condition is dropped. To Business, the dates and the
     search are all still applied, so the boxes react to the filter exactly as
     they did before there were two sections. With no `received` in the query
     this is the same object as `filter`, so every other caller is unchanged.

     `total` above is left alone - that one drives pagination, which must
     count the rows actually being paged through. */
  const { receivedAt: _receivedSplit, ...summaryFilter } = filter;
  const summaryTotal = received
    ? await IcDeliveryChallan.countDocuments(summaryFilter)
    : total;
  /* column-header sort (lib/listSort.js); without ?sortBy= the query
     below runs exactly as before */
  const rows = (await sortedPage(IcDeliveryChallan, filter, sp, {
    page,
    perPage,
    keys: ['dcNo', 'dcDate', 'totalQty', 'createdAt', 'netValue', 'receivedAt'],
    refs: ['toBusinessId', 'toLocationId', 'stockPointId'],
  })) ?? await IcDeliveryChallan.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)
    .lean();

  /* Summary over the WHOLE filtered set, not the page.

     Counting the ten rows on screen would report a different figure on every
     page, which is worse than no figure at all. This is a second round trip
     to the database on purpose - the alternative is fetching every matching
     challan just to add up two columns.

     The ids have to be CAST BY HAND. find() and countDocuments() run the
     filter through the schema, so the id strings off the query string become
     ObjectIds on the way; aggregate() passes the pipeline straight to the
     driver with no casting, so the same strings never match an ObjectId
     field. That is why the count was right while the quantity came back 0. */
  const idFields = ['businessId', 'locationId', 'toBusinessId', 'toLocationId'];
  const toOid = (v) => (typeof v === 'string' && isValidObjectId(v) ? new Types.ObjectId(v) : v);
  const matchIds = Object.fromEntries(Object.entries(summaryFilter).map(([k, v]) => {
    if (!idFields.includes(k)) return [k, v];
    if (typeof v === 'string') return [k, toOid(v)];
    if (v && typeof v === 'object' && Array.isArray(v.$in)) {
      return [k, { ...v, $in: v.$in.map(toOid) }];
    }
    return [k, v];
  }));

  const [sums] = await IcDeliveryChallan.aggregate([
    { $match: matchIds },
    {
      $group: {
        _id: null,
        totalQty: { $sum: { $ifNull: ['$totalQty', 0] } },
        netValue: { $sum: { $ifNull: ['$netValue', 0] } },
      },
    },
  ]);

  return json({
    /* barcodeNo - every barcode on the challan, so the list's View popup
       shows them (it lists every field a row carries; user, 15-10-2026) */
    rows: rows.map((r) => ({
      ...r,
      _id: String(r._id),
      barcodeNo: [...new Set((Array.isArray(r.items) ? r.items : []).map((l) => l?.barcodeNo).filter(Boolean))].join(', '),
    })),
    labels: await resolveRefLabels(rows),
    summary: {
      count: summaryTotal,
      totalQty: Math.round(((sums && sums.totalQty) || 0) * 100) / 100,
      netValue: Math.round(((sums && sums.netValue) || 0) * 100) / 100,
    },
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

  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session, ...IC_DC, action: PERM.CREATE, businessId: scope.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);

  if (!Array.isArray(body.data?.items) || body.data.items.length === 0) {
    return json({ errors: { items: 'Add at least one item' } }, 422);
  }

  if (scope.businessId) doc.businessId = scope.businessId;
  if (scope.locationId) doc.locationId = scope.locationId;
  if (body.finYear) doc.finYear = body.finYear;

  /* Branch to branch, directly. Checked here as well as in the dropdown
     because this route takes both branch ids straight from the request body.
     See lib/icRouting.js. */
  const badRoute = await checkRoute(doc.businessId, doc.toBusinessId);
  if (badRoute) return json({ error: badRoute.error, code: badRoute.code }, 422);
  if (!doc.businessId || !doc.locationId) return json({ error: 'Select a source company and location.' }, 422);

  const [source, destination, point, destinationBusiness] = await Promise.all([
    CompanyLocation.exists({ _id: doc.locationId, businessId: doc.businessId }),
    CompanyLocation.findOne({ _id: doc.toLocationId, businessId: doc.toBusinessId }).select('gstin addressLine1 addressLine2 city state zipCode').lean(),
    StockPoint.exists({ _id: doc.stockPointId, businessId: doc.businessId, locationId: doc.locationId }),
    Business.findById(doc.toBusinessId).select('gstin addressLine1 addressLine2 city state zipCode').lean(),
  ]);
  if (!source || !destination || !point) return json({ error: 'Check the source stock point and destination location.' }, 422);
  doc.customerGstn = normalizeGstin(destination.gstin || destinationBusiness?.gstin || '');
  doc.customerAddress = ['addressLine1', 'addressLine2', 'city', 'state', 'zipCode']
    .map((key) => destination[key] || destinationBusiness?.[key]).filter(Boolean).join(', ');
  if (!isValidGstin(doc.customerGstn)) return json({ error: 'Set a valid GSTIN on the destination location or company.' }, 422);

  const validatedItems = [];
  const seen = new Set();
  for (const line of body.data.items) {
    const code = String(line?.barcodeNo || '').trim();
    const qty = Number(line?.qty);
    if (!code || !Number.isFinite(qty) || qty <= 0 || Math.round(qty * 100) / 100 !== qty) {
      return json({ error: 'Every line needs a barcode and a positive quantity with up to two decimal places.' }, 422);
    }
    const url = new URL(req.url);
    url.search = new URLSearchParams({
      code, business: doc.businessId, location: doc.locationId, finYear: doc.finYear || '',
      toBusiness: doc.toBusinessId, toLocation: doc.toLocationId, stockPoint: doc.stockPointId,
      customerId: doc.customerId || '', strictSource: '1',
      qty: String(qty),
      discountPct: String(line.discountPct ?? 0),
      roffDiscount: String(Math.max(0, Number(line.roffDiscount) || 0)),
    }).toString();
    const response = await lookupChallanItem(new Request(url));
    const { item, error } = await response.json();
    if (!response.ok) return json({ error }, response.status);
    if (line.itemCode && String(line.itemCode).trim().toLowerCase() !== String(item.itemCode || '').trim().toLowerCase()) {
      return json({ error: 'The item code no longer matches barcode ' + item.barcodeNo }, 409);
    }
    const key = item.barcodeNo.trim().toLowerCase();
    if (seen.has(key) || qty > item.maxQty) return json({ error: 'Duplicate barcode or insufficient source stock: ' + item.barcodeNo }, 409);
    seen.add(key);
    validatedItems.push({
      ...item, qty, remarks: String(line.remarks || '').slice(0, 200),
      discountPct: item.priceMode === 'PROFIT_SHARING' ? 0 : Math.min(100, Math.max(0, Number(line.discountPct) || 0)),
      roffDiscount: item.priceMode === 'PROFIT_SHARING' ? 0 : Math.max(0, Number(line.roffDiscount) || 0),
    });
    const priced = validatedItems.at(-1);
    if (priced.roffDiscount > priced.unitRate * (1 - priced.discountPct / 100)) {
      return json({ error: 'Round-off discount exceeds the discounted rate for ' + item.barcodeNo }, 422);
    }
  }

  let preparedItems;
  try {
    preparedItems = await prepareIcChallanLines({
      doc,
      bodyItems: validatedItems,
      fromBusinessId: doc.businessId,
      toBusinessId: doc.toBusinessId,
      customerId: body.data?.customerId || doc.customerId,
      validatedPricing: true,
    });
  } catch (err) {
    if (err instanceof ProfitSharePricingError) {
      return json({ error: err.message, code: err.code }, err.status);
    }
    throw err;
  }
  applyTotals(doc, body, preparedItems);

  /* DC/26-27/TF/1000 - see nextDcNo above */
  if (!doc.dcNo) {
    doc.dcNo = await nextDcNo({ businessId: doc.businessId, finYear: doc.finYear });
  }

  let created;
  try {
    created = await withTransaction(async (dbSession) => {
      if (!dbSession) throw new IcStockError('A database transaction is required to dispatch this challan.', 503);
      const [challan] = await IcDeliveryChallan.create([doc], { session: dbSession });
      const shipped = await shipChallanStock({
        challan, lines: challan.items, user: session, strictSource: true, dbSession,
      });
      await IcDeliveryChallan.collection.updateOne(
        { _id: challan._id }, { $set: { items: shipped } }, { session: dbSession },
      );
      return challan;
    });
  } catch (err) {
    if (err instanceof IcStockError) return json({ error: err.message }, err.status);
    throw err;
  }

  /* THE GOODS ARE NOW IN TRANSIT, NOT RECEIVED.

     Sending no longer lands them at the destination. The receiving branch
     approves the challan on Inter Company Sell > Receive Delivery Challan,
     and that approval is what creates the rows at the far end - see the
     RECEIVE section of app/api/ic-receive-delivery-challan/route.js, which
     calls the one definition of receiving in lib/icReceive.js.

     The stock has still LEFT this branch: shipChallanStock above took the
     quantity off the sender's barcode rows, so a piece promised to another
     branch cannot also be sold here while the challan waits. `receivedAt`
     stays null until the approval, which is exactly what the To Receive tab
     lists.

     Nothing is rolled back here any more, because nothing is attempted here
     any more - the despatch either shipped (above) or was undone there. */
  return json({ ok: true, id: String(created._id), dcNo: created.dcNo, received: false });
}

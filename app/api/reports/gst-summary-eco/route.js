import mongoose, { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import { json, num, r2, requireReportScope } from '@/lib/reports';

/* /api/reports/gst-summary-eco - read-only. Feeds the ECO tab of
   /admin/reports/gst-summary (GSTR-1 "eco" sheet: Summary For Supplies
   through ECO-14). Added 14-12-2026.

   Source (user, 14-12-2026): the e-commerce website's orders. The website
   keeps its own database on the same cluster (STOREFRONT_DB_NAME, default
   woven_essence_web) - collection `orders`. Nothing there is written.

   Orders counted: placed (createdAt) within Date From - Date To, and not
   Cancelled and not payment-Failed (user: "all not cancelled").

   Values: item amounts are GST-inclusive and each item carries its GST
   amount (`gst`), so
     Net value of supplies = item amounts - item GST + shipping charge
   (shipping included per user; it carries no GST on the order).
   Tax: shipping state outside the seller's state -> Integrated Tax;
   otherwise half Central, half State/UT. A blank shipping state counts as
   within the state.

   Seller (E-Commerce Operator GSTIN / Name): the selected location's GSTIN,
   else the business's (or its first location with a GSTIN); name is the
   business print name. One row per operator. Cess is 0. */

const NATURE_OF_SUPPLY = 'Liable to collect tax u/s 52(TCS)';

const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
const CODE_BY_STATE = new Map();
CODES.forEach((code) => {
  const name = stateFromGstin(code);
  if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
});
const stateCode = (state) => CODE_BY_STATE.get(
  String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' ')
) || '';

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await requireReportScope(session, sp);
  if (!scope.ok) return scope.response;
  if (!scope.businessId) return json({ error: 'Select a business to run the GST report.' }, 422);
  const fromRaw = sp.get('fromDate');
  const toRaw = sp.get('toDate');
  if (!fromRaw || !toRaw) return json({ error: 'Date From and Date To are required.' }, 422);
  const from = new Date(fromRaw);
  const to = new Date(`${toRaw}T23:59:59.999`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return json({ error: 'Enter valid report dates.' }, 422);
  }

  const denied = await screenDenialAny({
    session,
    screens: [SCREENS.GST_SUMMARY, SCREENS.GST_REPORT],
    action: PERM.READ,
    businessId: scope.businessId,
    label: 'the GST summary',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  /* seller GSTIN / state */
  const business = isValidObjectId(String(scope.businessId))
    ? await Business.findById(scope.businessId).select('name businessPrintName state gstin').lean()
    : null;
  let location = null;
  if (scope.locationId && isValidObjectId(String(scope.locationId))) {
    location = await CompanyLocation.findById(scope.locationId).select('name state gstin').lean();
  }
  if (!location?.gstin && !business?.gstin) {
    location = await CompanyLocation.findOne({ businessId: scope.businessId, gstin: { $nin: ['', null] } })
      .select('name state gstin').lean() || location;
  }
  const sellerGstin = String(location?.gstin || business?.gstin || '').trim().toUpperCase();
  const sellerCode = stateCodeFromGstin(sellerGstin) || stateCode(location?.state || business?.state);
  const operatorName = String(business?.businessPrintName || business?.name || '').trim();

  /* the website's own database on the same cluster */
  const db = mongoose.connection.db;
  const storefrontDbName = String(process.env.STOREFRONT_DB_NAME || 'woven_essence_web').trim();
  const storefront = storefrontDbName && storefrontDbName !== db.databaseName
    ? mongoose.connection.useDb(storefrontDbName, { useCache: true })
    : mongoose.connection;

  let orders;
  try {
    orders = await storefront.collection('orders').find(
      {
        createdAt: { $gte: from, $lte: to },
        orderStatus: { $ne: 'Cancelled' },
        paymentStatus: { $ne: 'Failed' },
      },
      { projection: { orderNo: 1, items: 1, gstTotal: 1, shippingCharge: 1, 'shippingAddress.state': 1 } }
    ).limit(20000).toArray();
  } catch {
    return json({ error: 'Could not read the e-commerce orders.' }, 502);
  }

  let netValue = 0;
  let igst = 0;
  let cgst = 0;
  let sgst = 0;
  orders.forEach((order) => {
    const items = Array.isArray(order.items) ? order.items : [];
    const gross = items.reduce((s, it) => s + num(it.amount), 0);
    const itemTax = items.reduce((s, it) => s + num(it.gst), 0);
    const tax = itemTax || num(order.gstTotal);
    netValue += gross - tax + num(order.shippingCharge);
    const buyerCode = stateCode(order.shippingAddress?.state);
    if (buyerCode && sellerCode && buyerCode !== sellerCode) igst += tax;
    else { cgst += tax / 2; sgst += tax / 2; }
  });

  const rows = orders.length ? [{
    _id: `eco:${sellerGstin || 'seller'}`,
    natureOfSupply: NATURE_OF_SUPPLY,
    ecoGstin: sellerGstin,
    ecoName: operatorName,
    netValue: r2(netValue),
    integratedTax: r2(igst),
    centralTax: r2(cgst),
    stateTax: r2(sgst),
    cess: 0,
    orders: orders.length,
  }] : [];

  return json({
    rows,
    totals: {
      operators: rows.length,
      orders: orders.length,
      netValue: r2(netValue),
      integratedTax: r2(igst),
      centralTax: r2(cgst),
      stateTax: r2(sgst),
      cess: 0,
    },
  });
}

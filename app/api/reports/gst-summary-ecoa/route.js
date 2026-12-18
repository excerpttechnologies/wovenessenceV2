import mongoose, { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import { json, num, r2, requireReportScope } from '@/lib/reports';

/* /api/reports/gst-summary-ecoa - read-only. Feeds the ECOA tab of
   /admin/reports/gst-summary (GSTR-1 "ecoa" sheet: Summary For Amended
   Supplies through ECO-14). Added 14-12-2026.

   Source: the e-commerce website's orders (STOREFRONT_DB_NAME, default
   woven_essence_web, collection `orders`), as on the ECO tab.

   Amendment rule: a month is amended when an order PLACED IN AN EARLIER
   MONTH (before the month of Date From) changed status - e.g. Cancelled,
   Refunded - within Date From - Date To (statusHistory[].at). Orders carry
   no updatedAt, so the status history is the only edit trail.

   One row per amended original month: its REVISED totals, worked out
   exactly as the ECO tab does, over all orders of that month as they stand
   now - not Cancelled, payment not Failed; net value = item amounts - item
   GST + shipping; IGST when the shipping state is outside the seller's
   state, else half CGST / half SGST. Financial Year is April-March
   ("2026-27"); Original Month is the month name. Original and Revised
   operator GSTIN are the same (the seller's). Cess is 0. */

const NATURE_OF_SUPPLY = 'Liable to collect tax u/s 52(TCS)';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
const CODE_BY_STATE = new Map();
CODES.forEach((code) => {
  const name = stateFromGstin(code);
  if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
});
const stateCode = (state) => CODE_BY_STATE.get(
  String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' ')
) || '';

const finYearOf = (d) => {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
};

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
  const periodStart = new Date(from.getFullYear(), from.getMonth(), 1);

  const denied = await screenDenialAny({
    session,
    screens: [SCREENS.GST_SUMMARY, SCREENS.GST_REPORT],
    action: PERM.READ,
    businessId: scope.businessId,
    label: 'the GST summary',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  /* seller GSTIN / state - as on the ECO tab */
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

  const db = mongoose.connection.db;
  const storefrontDbName = String(process.env.STOREFRONT_DB_NAME || 'woven_essence_web').trim();
  const storefront = storefrontDbName && storefrontDbName !== db.databaseName
    ? mongoose.connection.useDb(storefrontDbName, { useCache: true })
    : mongoose.connection;
  const orders = storefront.collection('orders');

  /* 1) earlier-month orders whose status changed within the dates */
  let changed;
  try {
    changed = await orders.find(
      {
        createdAt: { $lt: periodStart },
        statusHistory: { $elemMatch: { at: { $gte: from, $lte: to } } },
      },
      { projection: { createdAt: 1 } }
    ).limit(20000).toArray();
  } catch {
    return json({ error: 'Could not read the e-commerce orders.' }, 502);
  }

  const monthStarts = new Map();
  changed.forEach((o) => {
    const d = new Date(o.createdAt);
    if (Number.isNaN(d.getTime())) return;
    const start = new Date(d.getFullYear(), d.getMonth(), 1);
    monthStarts.set(start.getTime(), start);
  });

  /* 2) revised totals of each amended month */
  const rows = [];
  for (const start of [...monthStarts.values()].sort((a, b) => a - b)) {
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    let monthOrders;
    try {
      monthOrders = await orders.find(
        {
          createdAt: { $gte: start, $lt: end },
          orderStatus: { $ne: 'Cancelled' },
          paymentStatus: { $ne: 'Failed' },
        },
        { projection: { items: 1, gstTotal: 1, shippingCharge: 1, 'shippingAddress.state': 1 } }
      ).limit(20000).toArray();
    } catch {
      return json({ error: 'Could not read the e-commerce orders.' }, 502);
    }

    let netValue = 0;
    let igst = 0;
    let cgst = 0;
    let sgst = 0;
    monthOrders.forEach((order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const gross = items.reduce((s, it) => s + num(it.amount), 0);
      const itemTax = items.reduce((s, it) => s + num(it.gst), 0);
      const tax = itemTax || num(order.gstTotal);
      netValue += gross - tax + num(order.shippingCharge);
      const buyerCode = stateCode(order.shippingAddress?.state);
      if (buyerCode && sellerCode && buyerCode !== sellerCode) igst += tax;
      else { cgst += tax / 2; sgst += tax / 2; }
    });

    rows.push({
      _id: `ecoa:${start.getFullYear()}-${start.getMonth() + 1}`,
      natureOfSupply: NATURE_OF_SUPPLY,
      finYear: finYearOf(start),
      originalMonth: MONTHS[start.getMonth()],
      originalGstin: sellerGstin,
      revisedGstin: sellerGstin,
      ecoName: operatorName,
      netValue: r2(netValue),
      integratedTax: r2(igst),
      centralTax: r2(cgst),
      stateTax: r2(sgst),
      cess: 0,
      orders: monthOrders.length,
    });
  }

  return json({
    rows,
    totals: {
      operators: rows.length ? 1 : 0,
      months: rows.length,
      netValue: r2(rows.reduce((s, r) => s + r.netValue, 0)),
      integratedTax: r2(rows.reduce((s, r) => s + r.integratedTax, 0)),
      centralTax: r2(rows.reduce((s, r) => s + r.centralTax, 0)),
      stateTax: r2(rows.reduce((s, r) => s + r.stateTax, 0)),
      cess: 0,
    },
  });
}

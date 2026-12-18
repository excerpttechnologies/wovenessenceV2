import mongoose, { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import { json, num, r2, requireReportScope } from '@/lib/reports';

/* /api/reports/gst-summary-ecoaurp2c - read-only. Feeds the ECOAURP2C tab
   of /admin/reports/gst-summary (GSTR-1 "ecoaurp2c" sheet: Amended Supplies
   U/s 9(5) - 15A - URP2C: an UN-REGISTERED supplier to un-registered
   recipients). Added 14-12-2026.

   Same rows and values as the ECOAB2C tab, without the supplier columns -
   but ONLY when the supplier is un-registered: the selected location, the
   business and its locations carry no GSTIN. A supplier with a GSTIN
   reports these amendments on ECOAB2C instead, so this tab is empty
   (supplierRegistered: true).

   Below: the ECOAB2C rules.

   Amendment rule (as on the ECOA tab): a month is amended when an order
   PLACED IN AN EARLIER MONTH (before the month of Date From) changed status
   within Date From - Date To (statusHistory[].at). For each amended month
   the rows below are its REVISED figures, worked out exactly as the ECOB2C
   tab does over all of that month's orders as they stand now. Financial
   Year is April-March ("2026-27"); Original Month is the month name.

   Below: the ECOB2C rules, applied per amended month.

   Source: the e-commerce website's database (STOREFRONT_DB_NAME, default
   woven_essence_web) - `orders` and `customers`. Nothing there is written.

   Orders counted: placed (createdAt) within Date From - Date To, not
   Cancelled, payment not Failed (as on the ECO tab), whose customer has NO
   valid GST number - everything the ECOB2B tab leaves out.

   One row per supplier + Place Of Supply + GST rate:
     Supplier GSTIN / Name  the selected location's (else business's) GSTIN,
                            business print name - as on the ECO tab
     Place Of Supply        shipping state ("36-TELANGANA"); when blank, the
                            supplier's own state
     Rate                   each item's GST over its taxable value, rounded
                            to the nearest GST rate
     Taxable Value          item amounts - item GST (shipping carries no
                            GST rate, so it is not in a rate line)
     Cess Amount            blank */

const GST_RATES = [0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 9, 12, 14, 18, 28, 40];
const VALID_GSTIN = /^\d{2}[A-Z0-9]{13}$/;

const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
const CODE_BY_STATE = new Map();
CODES.forEach((code) => {
  const name = stateFromGstin(code);
  if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
});
const normState = (state) => String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' ');
const placeFromState = (state) => {
  const name = normState(state);
  if (!name) return '';
  const code = CODE_BY_STATE.get(name);
  return code ? `${code}-${name}` : name;
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const finYearOf = (d) => {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
};
const nearestRate = (pct) => GST_RATES.reduce((best, r) => (Math.abs(r - pct) < Math.abs(best - pct) ? r : best), GST_RATES[0]);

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

  /* supplier - as on the ECO tab */
  const business = isValidObjectId(String(scope.businessId))
    ? await Business.findById(scope.businessId).select('name businessPrintName state gstin').lean()
    : null;
  let location = null;
  if (scope.locationId && isValidObjectId(String(scope.locationId))) {
    location = await CompanyLocation.findById(scope.locationId).select('state gstin').lean();
  }
  if (!location?.gstin && !business?.gstin) {
    location = await CompanyLocation.findOne({ businessId: scope.businessId, gstin: { $nin: ['', null] } })
      .select('state gstin').lean() || location;
  }
  const supplierGstin = String(location?.gstin || business?.gstin || '').trim().toUpperCase();
  if (supplierGstin) {
    return json({ rows: [], supplierRegistered: true, totals: { months: 0, orders: 0, taxableValue: 0, cess: 0 } });
  }
  const supplierPlace = placeFromState(stateFromGstin(supplierGstin.slice(0, 2)) || location?.state || business?.state);

  const db = mongoose.connection.db;
  const storefrontDbName = String(process.env.STOREFRONT_DB_NAME || 'woven_essence_web').trim();
  const storefront = storefrontDbName && storefrontDbName !== db.databaseName
    ? mongoose.connection.useDb(storefrontDbName, { useCache: true })
    : mongoose.connection;

  const ordersCol = storefront.collection('orders');
  let registeredIds;
  let changed;
  try {
    const withGst = await storefront.collection('customers').find(
      { gstNumber: { $exists: true, $nin: ['', null] } },
      { projection: { gstNumber: 1 } }
    ).toArray();
    registeredIds = withGst
      .filter((c) => VALID_GSTIN.test(String(c.gstNumber || '').trim().toUpperCase()))
      .map((c) => c._id);
    changed = await ordersCol.find(
      {
        customerId: { $nin: registeredIds },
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
    const s = new Date(d.getFullYear(), d.getMonth(), 1);
    monthStarts.set(s.getTime(), s);
  });

  const rows = [];
  let orderCount = 0;
  for (const start of [...monthStarts.values()].sort((a, b) => a - b)) {
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    let orders;
    try {
      orders = await ordersCol.find(
        {
          customerId: { $nin: registeredIds },
          createdAt: { $gte: start, $lt: end },
          orderStatus: { $ne: 'Cancelled' },
          paymentStatus: { $ne: 'Failed' },
        },
        { projection: { items: 1, 'shippingAddress.state': 1 } }
      ).limit(20000).toArray();
    } catch {
      return json({ error: 'Could not read the e-commerce orders.' }, 502);
    }
    orderCount += orders.length;

    const groups = new Map();
    orders.forEach((order) => {
      const placeOfSupply = placeFromState(order.shippingAddress?.state) || supplierPlace;
      (Array.isArray(order.items) ? order.items : []).forEach((it) => {
        const tax = num(it.gst);
        const taxable = num(it.amount) - tax;
        const rate = taxable > 0 ? nearestRate((tax / taxable) * 100) : 0;
        const key = `${placeOfSupply}|${rate}`;
        const g = groups.get(key) || { placeOfSupply, rate, taxable: 0 };
        g.taxable += taxable;
        groups.set(key, g);
      });
    });

    const finYear = finYearOf(start);
    const originalMonth = MONTHS[start.getMonth()];
    [...groups.values()]
      .sort((a, b) => String(a.placeOfSupply).localeCompare(String(b.placeOfSupply)) || a.rate - b.rate)
      .forEach((g) => rows.push({
        _id: `${start.getFullYear()}-${start.getMonth() + 1}:${g.placeOfSupply}:${g.rate}`,
        finYear,
        originalMonth,
        placeOfSupply: g.placeOfSupply,
        rate: r2(g.rate),
        taxableValue: r2(g.taxable),
        cessAmount: '',
      }));
  }

  return json({
    rows,
    supplierRegistered: false,
    totals: {
      months: monthStarts.size,
      orders: orderCount,
      taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
      cess: 0,
    },
  });
}

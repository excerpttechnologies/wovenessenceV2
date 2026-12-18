import mongoose, { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import { json, num, r2, requireReportScope } from '@/lib/reports';

/* /api/reports/gst-summary-ecoaurp2b - read-only. Feeds the ECOAURP2B tab
   of /admin/reports/gst-summary (GSTR-1 "ecoaurp2b" sheet: Amended Supplies
   U/s 9(5) - 15A - URP2B: an UN-REGISTERED supplier to registered
   recipients). Added 14-12-2026.

   Same orders and values as the ECOAB2B tab, without the supplier columns -
   but ONLY when the supplier is un-registered: the selected location, the
   business and its locations carry no GSTIN. A supplier with a GSTIN
   reports these amendments on ECOAB2B instead, so this tab is empty
   (supplierRegistered: true).

   Below: the ECOAB2B rules.

   Source: the e-commerce website's database (STOREFRONT_DB_NAME, default
   woven_essence_web) - `orders` and `customers`. Nothing there is written.

   Amendment rule (as on the ECOA tab): an ECOB2B order - customer with a
   valid GST number, not Cancelled, payment not Failed - PLACED IN AN EARLIER
   MONTH (before the month of Date From) whose status changed within Date
   From - Date To (statusHistory[].at). Orders carry no updatedAt, so the
   status history is the only edit trail.

   One row per order per GST rate, with the order's figures as they stand
   now. An order number never changes, so Original and Revised Document
   Number / Date are the same (orderNo / createdAt). Other columns as on the
   ECOB2B tab: supplier GSTIN / name, recipient GSTIN / name, value of
   supplies made (order net amount), place of supply (shipping state, else
   recipient GSTIN state), "Regular B2B", nearest GST rate, taxable value
   (items - GST), cess blank. */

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
    ? await Business.findById(scope.businessId).select('gstin').lean()
    : null;
  let location = null;
  if (scope.locationId && isValidObjectId(String(scope.locationId))) {
    location = await CompanyLocation.findById(scope.locationId).select('gstin').lean();
  }
  if (!location?.gstin && !business?.gstin) {
    location = await CompanyLocation.findOne({ businessId: scope.businessId, gstin: { $nin: ['', null] } })
      .select('gstin').lean() || location;
  }
  const supplierGstin = String(location?.gstin || business?.gstin || '').trim().toUpperCase();
  const empty = { rows: [], totals: { recipients: 0, documents: 0, value: 0, taxableValue: 0, cess: 0 }, supplierRegistered: true };
  if (supplierGstin) return json(empty);

  const db = mongoose.connection.db;
  const storefrontDbName = String(process.env.STOREFRONT_DB_NAME || 'woven_essence_web').trim();
  const storefront = storefrontDbName && storefrontDbName !== db.databaseName
    ? mongoose.connection.useDb(storefrontDbName, { useCache: true })
    : mongoose.connection;

  let customers;
  let orders;
  try {
    customers = await storefront.collection('customers').find(
      { gstNumber: { $exists: true, $nin: ['', null] } },
      { projection: { customerName: 1, gstNumber: 1 } }
    ).toArray();
    const registered = customers.filter((c) => VALID_GSTIN.test(String(c.gstNumber || '').trim().toUpperCase()));
    customers = new Map(registered.map((c) => [String(c._id), c]));
    orders = customers.size
      ? await storefront.collection('orders').find(
        {
          customerId: { $in: registered.map((c) => c._id) },
          createdAt: { $lt: periodStart },
          statusHistory: { $elemMatch: { at: { $gte: from, $lte: to } } },
          orderStatus: { $ne: 'Cancelled' },
          paymentStatus: { $ne: 'Failed' },
        },
        { projection: { orderNo: 1, customerId: 1, createdAt: 1, items: 1, netAmount: 1, 'shippingAddress.state': 1 } }
      ).sort({ createdAt: 1 }).limit(20000).toArray()
      : [];
  } catch {
    return json({ error: 'Could not read the e-commerce orders.' }, 502);
  }

  const rows = [];
  orders.forEach((order) => {
    const customer = customers.get(String(order.customerId));
    if (!customer) return;
    const recipientGstin = String(customer.gstNumber).trim().toUpperCase();
    const placeOfSupply = placeFromState(order.shippingAddress?.state)
      || placeFromState(stateFromGstin(recipientGstin.slice(0, 2)));

    const byRate = new Map();
    (Array.isArray(order.items) ? order.items : []).forEach((it) => {
      const tax = num(it.gst);
      const taxable = num(it.amount) - tax;
      const rate = taxable > 0 ? nearestRate((tax / taxable) * 100) : 0;
      byRate.set(rate, (byRate.get(rate) || 0) + taxable);
    });

    [...byRate.entries()].sort((a, b) => a[0] - b[0]).forEach(([rate, taxable]) => {
      rows.push({
        _id: `${String(order._id)}:${rate}`,
        recipientGstin,
        recipientName: customer.customerName || '',
        originalDocumentNo: order.orderNo || '',
        originalDocumentDate: order.createdAt || null,
        revisedDocumentNo: order.orderNo || '',
        revisedDocumentDate: order.createdAt || null,
        value: r2(order.netAmount),
        placeOfSupply,
        documentType: 'Regular B2B',
        rate: r2(rate),
        taxableValue: r2(taxable),
        cessAmount: '',
      });
    });
  });

  const valueByDoc = new Map(rows.map((r) => [r._id.split(':')[0], r.value]));
  return json({
    rows,
    supplierRegistered: false,
    totals: {
      recipients: new Set(rows.map((r) => r.recipientGstin)).size,
      documents: valueByDoc.size,
      value: r2([...valueByDoc.values()].reduce((s, v) => s + v, 0)),
      taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
      cess: 0,
    },
  });
}

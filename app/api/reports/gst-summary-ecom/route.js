import mongoose, { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { uomTypeOf } from '@/lib/barcodeUnits';
import { stateFromGstin } from '@/lib/gstLookup';
import { json, num, r2, requireReportScope } from '@/lib/reports';

/* /api/reports/gst-summary-ecom - read-only. Feeds the ECOM tab of
   /admin/reports/gst-summary (user, 01-01-2027): one row per website order,
   the orders of /admin/transaction/sell/online-billing ("Paid Orders"), in
   the same columns as the POS tab (/api/reports/gst-summary-pos).

   Source: the website database's `orders`, read exactly as /api/sell-online
   reads it (ECOM_DB_NAME / WEB_DB_NAME, optional ECOM_MONGODB_URI). Nothing
   is written.

   Item amounts are GST-inclusive and items[].gst is the GST amount:
   taxable = amount - gst; rate = nearest GST rate to gst / taxable.
   Shipping state = supplier's state (or blank) -> CGST + SGST halves;
   another state -> IGST. Shipping carries no GST, so it is in Final Amount
   only. */

const GST_RATES = [0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 9, 12, 14, 18, 28, 40];
const nearestRate = (pct) => GST_RATES.reduce((best, r) => (Math.abs(r - pct) < Math.abs(best - pct) ? r : best), GST_RATES[0]);
const normState = (state) => String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' ');

/* the website orders database - same resolution as /api/sell-online */
const cache = global._wovenEcomReadCache || (global._wovenEcomReadCache = { conn: null, promise: null, uri: '', dbName: '' });
async function getEcomDb() {
  const dbName = String(process.env.ECOM_DB_NAME || process.env.WEB_DB_NAME || 'woven_essence_web').trim();
  const explicitUri = String(process.env.ECOM_MONGODB_URI || process.env.WEB_MONGODB_URI || '').trim();
  const baseUri = String(process.env.MONGODB_URI || '').trim();
  if (!explicitUri || explicitUri === baseUri) {
    return mongoose.connection.useDb(dbName, { useCache: true }).db;
  }
  if (cache.conn && cache.uri === explicitUri && cache.dbName === dbName && cache.conn.readyState === 1) {
    return cache.conn.db;
  }
  if (!cache.promise || cache.uri !== explicitUri || cache.dbName !== dbName) {
    cache.uri = explicitUri;
    cache.dbName = dbName;
    cache.promise = mongoose
      .createConnection(explicitUri, {
        dbName, readPreference: 'secondaryPreferred', bufferCommands: false, maxPoolSize: 5, serverSelectionTimeoutMS: 8000,
      })
      .asPromise()
      .then((conn) => {
        cache.conn = conn;
        conn.once('disconnected', () => { if (cache.conn === conn) cache.conn = null; });
        return conn;
      })
      .catch((err) => { cache.promise = null; cache.conn = null; throw err; });
  }
  const conn = await cache.promise;
  return conn.db;
}

function istDayBounds(startYmd, endYmd) {
  const range = {};
  if (startYmd) range.$gte = new Date(`${startYmd}T00:00:00.000+05:30`);
  if (endYmd) range.$lte = new Date(`${endYmd}T23:59:59.999+05:30`);
  return range;
}

function lineUomType(order, item, index, uomBySku) {
  const invLines = Array.isArray(order?.inventory?.lines) ? order.inventory.lines : [];
  const matched = invLines.find((l) => Number(l?.index) === index)
    || invLines.find((l) => String(l?.sku || '').trim() === String(item?.sku || '').trim());
  const allocUom = matched?.allocations?.[0]?.uom;
  if (allocUom) return uomTypeOf(allocUom);
  return uomBySku.get(String(item?.sku || '').trim()) || 'PC';
}

const pad = (n) => String(n).padStart(2, '0');
const istDdmmyyyy = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const ist = new Date(d.getTime() + 330 * 60000);
  return `${pad(ist.getUTCDate())}-${pad(ist.getUTCMonth() + 1)}-${ist.getUTCFullYear()}`;
};

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await requireReportScope(session, sp);
  if (!scope.ok) return scope.response;
  if (!scope.businessId) return json({ error: 'Select a business to run the GST report.' }, 422);
  const fromRaw = String(sp.get('fromDate') || '').trim();
  const toRaw = String(sp.get('toDate') || '').trim();
  if (!fromRaw || !toRaw) return json({ error: 'Date From and Date To are required.' }, 422);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromRaw) || !/^\d{4}-\d{2}-\d{2}$/.test(toRaw)) {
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

  /* supplier state - as on the ECO tabs */
  const business = isValidObjectId(String(scope.businessId))
    ? await Business.findById(scope.businessId).select('state gstin').lean()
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
  const supplierState = normState(stateFromGstin(supplierGstin.slice(0, 2)) || location?.state || business?.state);

  let orders;
  try {
    const ecomDb = await getEcomDb();
    if (!ecomDb) return json({ error: 'Website orders database is not connected.' }, 500);
    orders = await ecomDb.collection('orders').find(
      { paymentStatus: 'Paid', createdAt: istDayBounds(fromRaw, toRaw) },
      {
        projection: {
          orderNo: 1, erpInvoiceNo: 1, createdAt: 1, netAmount: 1, paymentMode: 1,
          shippingAddress: 1, items: 1, inventory: 1,
        },
      },
    ).sort({ createdAt: 1, _id: 1 }).limit(20000).toArray();
  } catch {
    return json({ error: 'Could not read the website orders.' }, 502);
  }

  /* fallback unit from the ERP barcode label, as /api/sell-online does */
  const missingSkus = new Set();
  orders.forEach((order) => {
    const invLines = Array.isArray(order?.inventory?.lines) ? order.inventory.lines : [];
    (order.items || []).forEach((it, idx) => {
      const matched = invLines.find((l) => Number(l?.index) === idx) || invLines.find((l) => l?.sku === it?.sku);
      if (!matched?.allocations?.[0]?.uom && it?.sku) missingSkus.add(String(it.sku).trim());
    });
  });
  const uomBySku = new Map();
  if (missingSkus.size) {
    const labels = await BarcodeLabel.find({ barcodeNo: { $in: [...missingSkus] } })
      .select('barcodeNo uom uomType').lean().catch(() => []);
    labels.forEach((lbl) => {
      const key = String(lbl.barcodeNo || '').trim();
      if (!key || uomBySku.has(key)) return;
      const stored = String(lbl.uomType || '').trim().toUpperCase();
      uomBySku.set(key, stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(String(lbl.uom || 'PC')));
    });
  }

  const rateSet = new Set([5, 12]);
  const methodSet = [];

  const rows = orders.map((order) => {
    const addr = order.shippingAddress || {};
    const buyerState = normState(addr.state);
    const interState = Boolean(supplierState && buyerState && supplierState !== buyerState);

    const byRate = {};
    let taxable = 0; let igst = 0; let cgst = 0; let sgst = 0; let pcs = 0; let mtrs = 0;
    (Array.isArray(order.items) ? order.items : []).forEach((it, idx) => {
      const tax = num(it.gst);
      const lineTaxable = num(it.amount) - tax;
      const rate = lineTaxable > 0 ? nearestRate((tax / lineTaxable) * 100) : 0;
      rateSet.add(rate);
      const key = String(rate);
      if (!byRate[key]) byRate[key] = { taxable: 0, igst: 0, cgst: 0, sgst: 0 };
      byRate[key].taxable += lineTaxable;
      taxable += lineTaxable;
      if (interState) { byRate[key].igst += tax; igst += tax; }
      else { byRate[key].cgst += tax / 2; byRate[key].sgst += tax / 2; cgst += tax / 2; sgst += tax / 2; }
      if (lineUomType(order, it, idx, uomBySku) === 'MTR') mtrs += num(it.qty); else pcs += num(it.qty);
    });
    Object.values(byRate).forEach((v) => {
      v.taxable = r2(v.taxable); v.igst = r2(v.igst); v.cgst = r2(v.cgst); v.sgst = r2(v.sgst);
    });

    const net = r2(order.netAmount);
    const method = String(order.paymentMode || 'RAZORPAY').toUpperCase() === 'COD' ? 'Cash' : 'UPI/Card';
    if (!methodSet.includes(method)) methodSet.push(method);

    const name = String(addr.name || 'Online Customer').trim() || 'Online Customer';
    const phone = String(addr.phone || '').trim();
    return {
      _id: String(order._id),
      invoiceNo: String(order.erpInvoiceNo || '').trim().toUpperCase() || String(order.orderNo || ''),
      date: istDdmmyyyy(order.createdAt),
      finalAmount: net,
      totalTaxable: r2(taxable),
      totalIgst: r2(igst),
      totalCgst: r2(cgst),
      totalSgst: r2(sgst),
      payments: { [method]: net },
      customer: phone ? `${name} - ${phone}` : name,
      totalPcs: r2(pcs),
      totalMtrs: r2(mtrs),
      salesPerson: '',
      byRate,
    };
  });

  const sum = (k) => r2(rows.reduce((s, r) => s + num(r[k]), 0));
  return json({
    rows,
    rates: [...rateSet].sort((a, b) => a - b),
    methods: methodSet,
    totals: {
      bills: rows.length,
      finalAmount: sum('finalAmount'),
      totalTaxable: sum('totalTaxable'),
      totalIgst: sum('totalIgst'),
      totalCgst: sum('totalCgst'),
      totalSgst: sum('totalSgst'),
    },
  });
}

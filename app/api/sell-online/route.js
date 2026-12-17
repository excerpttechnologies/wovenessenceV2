import mongoose from 'mongoose';
import dbConnect from '@/lib/db';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { uomTypeOf } from '@/lib/barcodeUnits';
import { requireSession } from '@/lib/session';
import { escapeRegex } from '@/lib/validate';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { round2 } from '@/lib/posRounding';

const json = (data, status = 200) => Response.json(data, { status });
const PER_PAGE = 10;
const POS = { screen: SCREENS.POS, label: 'POS bills' };

const cache = global._wovenEcomReadCache || (global._wovenEcomReadCache = { conn: null, promise: null, uri: '', dbName: '' });

/** Resolve the read-only database handle holding Website `orders` (`woven_essence_web`). */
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
        dbName,
        readPreference: 'secondaryPreferred',
        bufferCommands: false,
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 8000,
      })
      .asPromise()
      .then((conn) => {
        cache.conn = conn;
        conn.once('disconnected', () => {
          if (cache.conn === conn) cache.conn = null;
        });
        return conn;
      })
      .catch((err) => {
        cache.promise = null;
        cache.conn = null;
        throw err;
      });
  }

  const conn = await cache.promise;
  return conn.db;
}

function istDayBounds(startYmd, endYmd) {
  const range = {};
  if (startYmd) range.$gte = new Date(`${startYmd}T00:00:00.000+05:30`);
  if (endYmd) range.$lte = new Date(`${endYmd}T23:59:59.999+05:30`);
  return Object.keys(range).length ? range : null;
}

function buildPaymentFilter(paymentModeParam) {
  const mode = String(paymentModeParam || 'Paid').trim().toLowerCase();
  if (mode === 'all') return null;
  if (mode === 'pending') {
    return { paymentStatus: 'Pending', orderStatus: { $nin: ['Cancelled', 'Returned'] } };
  }
  if (mode === 'failed') {
    return {
      $or: [
        { paymentStatus: { $in: ['Failed', 'Refunded'] } },
        { orderStatus: { $in: ['Cancelled', 'Returned'] } },
      ],
    };
  }
  return { paymentStatus: 'Paid' };
}

function resolveLineUom(order, item, index, uomBySku) {
  const invLines = Array.isArray(order?.inventory?.lines) ? order.inventory.lines : [];
  const matched =
    invLines.find((l) => Number(l?.index) === index) ||
    invLines.find((l) => String(l?.sku || '').trim() === String(item?.sku || '').trim());
  const allocUom = matched?.allocations?.[0]?.uom;
  if (allocUom) {
    return { uom: String(allocUom), uomType: uomTypeOf(allocUom) };
  }
  const fallback = uomBySku.get(String(item?.sku || '').trim());
  if (fallback) return fallback;
  return { uom: 'PC', uomType: 'PC' };
}

function toOnlineRow(doc, uomBySku) {
  const addr = doc.shippingAddress || {};
  const isPaid = String(doc.paymentStatus || '') === 'Paid';
  const net = round2(doc.netAmount);
  const rawItems = Array.isArray(doc.items) ? doc.items : [];

  const items = rawItems.map((it, idx) => {
    const { uom, uomType } = resolveLineUom(doc, it, idx, uomBySku);
    const invLines = Array.isArray(doc?.inventory?.lines) ? doc.inventory.lines : [];
    const matched = invLines.find((l) => Number(l?.index) === idx) || invLines.find((l) => l?.sku === it?.sku);
    return {
      sku: String(it.sku || ''),
      itemCode: matched?.allocations?.[0]?.itemCode || String(it.sku || ''),
      name: String(it.productName || it.sku || ''),
      image: String(it.image || ''),
      qty: Number(it.qty || 0),
      uom,
      uomType,
      rate: round2(it.rate),
      discount: round2(it.discount),
      gst: round2(it.gst),
      amount: round2(it.amount),
    };
  });

  const totalQty = round2(items.reduce((s, it) => s + (Number(it.qty) || 0), 0));
  const methodLabel = String(doc.paymentMode || 'RAZORPAY').toUpperCase() === 'COD' ? 'Cash' : 'UPI/Card';

  return {
    _id: String(doc._id),
    date: doc.createdAt || null,
    createdAt: doc.createdAt || null,
    invoiceNo: String(doc.orderNo || ''),
    erpInvoiceNo: String(doc.erpInvoiceNo || ''),
    counterName: 'ONLINE STORE',
    customerName: String(addr.name || 'Online Customer').trim() || 'Online Customer',
    customerContact: String(addr.phone || ''),
    customerCity: String(addr.city || ''),
    salesChannel: 'Website',
    totalAmount: net,
    paid: isPaid ? net : 0,
    sellDue: isPaid ? 0 : net,
    billingType: String(doc.paymentMode || 'RAZORPAY'),
    paymentStatus: String(doc.paymentStatus || 'Pending'),
    orderStatus: String(doc.orderStatus || 'Placed'),
    stockStatus: String(doc.inventory?.status || 'Pending'),
    payments: isPaid
      ? [{ method: methodLabel, amount: String(net), note: String(doc.paymentTransactionId || ''), custom: false }]
      : [],
    totalItems: items.length,
    totalQty,
    subTotal: round2(doc.subTotal),
    discountTotal: round2(doc.discountTotal),
    gstTotal: round2(doc.gstTotal),
    shippingCharge: round2(doc.shippingCharge),
    netAmount: net,
    couponCode: String(doc.couponCode || ''),
    paymentGatewayOrderId: String(doc.paymentGatewayOrderId || ''),
    paymentTransactionId: String(doc.paymentTransactionId || ''),
    paidAt: doc.paidAt || null,
    shippingAddress: {
      name: String(addr.name || ''),
      phone: String(addr.phone || ''),
      line1: String(addr.line1 || ''),
      line2: String(addr.line2 || ''),
      city: String(addr.city || ''),
      state: String(addr.state || ''),
      pincode: String(addr.pincode || ''),
      country: String(addr.country || 'India'),
    },
    shipping: doc.shipping
      ? {
          status: String(doc.shipping.status || ''),
          courierName: String(doc.shipping.courierName || ''),
          awbNo: String(doc.shipping.awbNo || ''),
          trackingUrl: String(doc.shipping.trackingUrl || ''),
        }
      : null,
    items,
  };
}

function buildSort(sp) {
  const key = sp.get('sortBy') || '';
  const dir = sp.get('sortDir') === 'asc' ? 1 : sp.get('sortDir') === 'desc' ? -1 : 0;
  if (!key || !dir) return { createdAt: -1, _id: -1 };
  const map = {
    date: 'createdAt',
    invoiceNo: 'orderNo',
    customerName: 'shippingAddress.name',
    customerContact: 'shippingAddress.phone',
    totalAmount: 'netAmount',
    orderStatus: 'orderStatus',
  };
  const field = map[key];
  return field ? { [field]: dir, _id: -1 } : { createdAt: -1, _id: -1 };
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

  const denied = await screenDenial({
    session,
    ...POS,
    action: PERM.READ,
    businessId: scope.businessId || sp.get('business'),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(500, Math.max(1, Number(sp.get('perPage') || PER_PAGE)));

  const andClauses = [];
  const payClause = buildPaymentFilter(sp.get('paymentStatus'));
  if (payClause) andClauses.push(payClause);

  const from = (sp.get('startDate') || '').trim();
  const to = (sp.get('endDate') || '').trim();
  const dateRange = istDayBounds(from, to);
  if (dateRange) andClauses.push({ createdAt: dateRange });

  const orderNoQuery = (sp.get('invoiceNo') || '').trim();
  if (orderNoQuery) {
    const rx = { $regex: escapeRegex(orderNoQuery), $options: 'i' };
    andClauses.push({ $or: [{ orderNo: rx }, { erpInvoiceNo: rx }, { paymentTransactionId: rx }] });
  }

  const search = (sp.get('search') || '').trim();
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    andClauses.push({
      $or: [
        { orderNo: rx },
        { erpInvoiceNo: rx },
        { 'shippingAddress.name': rx },
        { 'shippingAddress.phone': rx },
        { 'shippingAddress.city': rx },
        { 'shippingAddress.pincode': rx },
        { paymentTransactionId: rx },
        { 'items.sku': rx },
        { 'items.productName': rx },
      ],
    });
  }

  const filter = andClauses.length ? { $and: andClauses } : {};

  let ecomDb;
  try {
    ecomDb = await getEcomDb();
    if (!ecomDb) return json({ error: 'Website orders database is not connected.' }, 500);
  } catch (err) {
    return json({ error: `Could not connect to website orders database: ${err.message}` }, 500);
  }

  const ordersCol = ecomDb.collection('orders');
  const sort = buildSort(sp);

  /* Keep summary cards aligned with the active filter (`FilterPanel` already opens on today's
     IST date by default, and clearing the dates summarizes all matching orders). */
  const summaryFilter = filter;

  const [total, docs, summaryDocs] = await Promise.all([
    ordersCol.countDocuments(filter),
    ordersCol
      .find(filter)
      .sort(sort)
      .skip((page - 1) * perPage)
      .limit(perPage)
      .toArray(),
    ordersCol
      .find(summaryFilter, {
        projection: { netAmount: 1, paymentStatus: 1, paymentMode: 1, items: 1, inventory: 1 },
      })
      .toArray(),
  ]);

  /* Fallback UOM lookup from ERP BarcodeLabel for any items without saved allocation UOM. */
  const missingSkus = new Set();
  for (const doc of [...docs, ...summaryDocs]) {
    const invLines = Array.isArray(doc?.inventory?.lines) ? doc.inventory.lines : [];
    (doc.items || []).forEach((it, idx) => {
      const matched = invLines.find((l) => Number(l?.index) === idx) || invLines.find((l) => l?.sku === it?.sku);
      if (!matched?.allocations?.[0]?.uom && it?.sku) {
        missingSkus.add(String(it.sku).trim());
      }
    });
  }

  const uomBySku = new Map();
  if (missingSkus.size > 0) {
    const labels = await BarcodeLabel.find({ barcodeNo: { $in: [...missingSkus] } })
      .select('barcodeNo uom uomType')
      .lean()
      .catch(() => []);
    for (const lbl of labels) {
      const key = String(lbl.barcodeNo || '').trim();
      if (!key || uomBySku.has(key)) continue;
      const uom = String(lbl.uom || lbl.uomType || 'PC');
      const storedType = String(lbl.uomType || '').trim().toUpperCase();
      uomBySku.set(key, {
        uom,
        uomType: storedType === 'PC' || storedType === 'MTR' ? storedType : uomTypeOf(uom),
      });
    }
  }

  /* Summary aggregates */
  let summaryTotalAmount = 0;
  let summaryPaid = 0;
  let summaryCod = 0;
  let summaryOnline = 0;
  let qtyPcs = 0;
  let qtyMtrs = 0;

  for (const doc of summaryDocs) {
    const net = Number(doc.netAmount) || 0;
    summaryTotalAmount += net;
    if (doc.paymentStatus === 'Paid') {
      summaryPaid += net;
      if (String(doc.paymentMode || '').toUpperCase() === 'COD') {
        summaryCod += net;
      } else {
        summaryOnline += net;
      }
    }
    (doc.items || []).forEach((it, idx) => {
      const qty = Number(it?.qty) || 0;
      const { uomType } = resolveLineUom(doc, it, idx, uomBySku);
      if (uomType === 'MTR') qtyMtrs += qty;
      else qtyPcs += qty;
    });
  }

  const rows = docs.map((doc) => toOnlineRow(doc, uomBySku));

  return json({
    rows,
    labels: {},
    summary: {
      count: summaryDocs.length,
      totalAmount: round2(summaryTotalAmount),
      paid: round2(summaryPaid),
      paidBy: [
        { label: 'Cash', amount: round2(summaryCod) },
        { label: 'UPI / Online', amount: round2(summaryOnline) },
        { label: 'Total', amount: round2(summaryCod + summaryOnline) },
      ],
      sellDue: round2(Math.max(0, summaryTotalAmount - summaryPaid)),
      totalQty: round2(qtyPcs + qtyMtrs),
      qtyBy: [
        { label: 'Pcs', amount: round2(qtyPcs) },
        { label: 'Mtrs', amount: round2(qtyMtrs) },
      ],
    },
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    perPage,
  });
}

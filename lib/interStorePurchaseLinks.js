import { Types } from 'mongoose';

const key = value => String(value ?? '').trim();
const includesId = (values, id) => Boolean(id) && (values || []).some(value => key(value) === id);
const list = (value) => Array.isArray(value) ? value : [];

// Native queries preserve both spellings used in historical documents.
export function interStoreIdVariants(values) {
  return [...new Set(values.map(key).filter(id => /^[a-f0-9]{24}$/i.test(id)))]
    .flatMap(id => [new Types.ObjectId(id), id]);
}

export function interStorePurchaseReceiverMatches(purchase, businessId, locationId) {
  const businesses = [purchase.businessId, purchase.toBusinessId].map(key).filter(Boolean);
  const locations = [purchase.locationId, purchase.toLocationId].map(key).filter(Boolean);
  return Boolean(key(businessId) && key(locationId) && businesses.length && locations.length)
    && businesses.every(value => value === key(businessId))
    && locations.every(value => value === key(locationId));
}

function invoiceContainsChallan(invoice, dc) {
  const id = key(dc._id);
  const lineIds = list(invoice.items).map(line => line.challanId).filter(Boolean);
  return lineIds.length ? includesId(lineIds, id)
    : includesId(invoice.deliveryChallanIds, id) || id === key(invoice.deliveryChallanId);
}

function invoiceScopeMatches(invoice, dc, toBusinessId) {
  return (!invoice.module || invoice.module === 'interStoreSell')
    && (!invoice.businessId || key(invoice.businessId) === key(dc.businessId))
    && (!invoice.locationId || key(invoice.locationId) === key(dc.locationId))
    && (!invoice.toBusinessId || key(invoice.toBusinessId) === key(toBusinessId))
    && (!invoice.toLocationId || key(invoice.toLocationId) === key(dc.toLocationId))
    && (!invoice.finYear || !dc.finYear || invoice.finYear === dc.finYear);
}

export function salesInvoicesForChallan(dc, invoices, toBusinessId) {
  return invoices.filter(invoice => invoiceScopeMatches(invoice, dc, toBusinessId)
    && (invoiceContainsChallan(invoice, dc)
      || (!list(invoice.deliveryChallanIds).length && !invoice.deliveryChallanId
        && !list(invoice.items).some(line => line.challanId)
        && key(dc.salesInvoiceId) === key(invoice._id))));
}

function purchaseContainsChallan(purchase, dc, linkedSalesInvoices) {
  const id = key(dc._id);
  const direct = key(purchase._id) === key(dc.purchaseInvoiceId);
  const headerIds = list(purchase.deliveryChallanIds).filter(Boolean);
  const lineIds = list(purchase.items).map(line => line.challanId).filter(Boolean);
  if (includesId(lineIds, id)) return true;
  if (lineIds.length && list(purchase.items).every(line => line.challanId)) return false;
  if (includesId(headerIds, id) || key(purchase.deliveryChallanId) === id) return true;
  if (headerIds.length) return false;
  if (direct && !purchase.deliveryChallanId) return true;

  // A legacy number is only evidence when a scoped Sales Invoice also ties
  // this specific DC to this purchase. Sharing a Sales Invoice is insufficient.
  const names = [
    ...list(purchase.deliveryChallanNos),
    ...key(purchase.deliveryChallanNo).split(','),
    ...list(purchase.items).map(line => line.challanNo),
  ].map(key);
  return Boolean(key(dc.dcNo)) && names.includes(key(dc.dcNo))
    && linkedSalesInvoices.some(invoice => invoiceContainsChallan(invoice, dc));
}

function add(map, id, value) {
  if (!id) return;
  const entries = map.get(id) || [];
  entries.push(value);
  map.set(id, entries);
}

export function indexInterStorePurchases(purchases) {
  const byId = new Map();
  const byChallan = new Map();
  const bySales = new Map();
  for (const purchase of purchases) {
    byId.set(key(purchase._id), purchase);
    add(bySales, key(purchase.salesInvoiceId), purchase);
    const challans = new Set([
      purchase.deliveryChallanId, ...list(purchase.deliveryChallanIds),
      ...list(purchase.items).map(line => line.challanId),
    ].map(key).filter(Boolean));
    for (const challan of challans) add(byChallan, challan, purchase);
  }
  return { byId, byChallan, bySales };
}

export function resolveInterStorePurchases(dc, toBusinessId, sales, index) {
  if (dc.dcType === 'return') return [];
  const candidates = new Set([
    index.byId.get(key(dc.purchaseInvoiceId)),
    ...(index.byChallan.get(key(dc._id)) || []),
    ...sales.flatMap(invoice => [
      index.byId.get(key(invoice.purchaseInvoiceId)),
      ...(index.bySales.get(key(invoice._id)) || []),
    ]),
  ]);
  const statusRank = { accepted: 0, pending: 1, rejected: 2 };
  return [...candidates].filter(purchase => {
    if (!purchase || purchase.sourceType !== 'interStoreSell' || purchase.status === 'cancelled'
      || !key(purchase.purchaseInvoiceNo)
      || !interStorePurchaseReceiverMatches(purchase, toBusinessId, dc.toLocationId)
      || (purchase.fromBusinessId && key(purchase.fromBusinessId) !== key(dc.businessId))
      || (purchase.fromLocationId && key(purchase.fromLocationId) !== key(dc.locationId))
      || (purchase.finYear && dc.finYear && purchase.finYear !== dc.finYear)) return false;

    const linkedSales = sales.filter(invoice => invoice.status !== 'cancelled'
      && (key(purchase.salesInvoiceId)
        ? key(purchase.salesInvoiceId) === key(invoice._id)
        : key(invoice.purchaseInvoiceId) === key(purchase._id)));
    if (purchase.salesInvoiceId && sales.length && !linkedSales.length) return false;
    return purchaseContainsChallan(purchase, dc, linkedSales);
  }).sort((a, b) => (statusRank[a.status] ?? 3) - (statusRank[b.status] ?? 3)
    || Number(key(b._id) === key(dc.purchaseInvoiceId)) - Number(key(a._id) === key(dc.purchaseInvoiceId))
    || key(a._id).localeCompare(key(b._id)));
}

export const INTERSTORE_SALES_LINK_FIELDS = {
  module: 1, businessId: 1, locationId: 1, toBusinessId: 1, toLocationId: 1, finYear: 1,
  invoiceNo: 1, status: 1, deliveryChallanId: 1, deliveryChallanIds: 1, purchaseInvoiceId: 1,
  'items.challanId': 1,
};

export const INTERSTORE_PURCHASE_LINK_FIELDS = {
  sourceType: 1, businessId: 1, locationId: 1, toBusinessId: 1, toLocationId: 1,
  fromBusinessId: 1, fromLocationId: 1, finYear: 1, salesInvoiceId: 1, salesInvoiceNo: 1,
  purchaseInvoiceNo: 1, deliveryChallanId: 1, deliveryChallanIds: 1,
  deliveryChallanNo: 1, deliveryChallanNos: 1, status: 1, 'items.challanId': 1, 'items.challanNo': 1,
};

export async function loadInterStoreSalesLinks(challans, collection, session) {
  const ids = interStoreIdVariants(challans.map(dc => dc._id));
  if (!ids.length) return [];
  return collection.find({
    module: { $in: ['interStoreSell', null] },
    $or: [
      { deliveryChallanIds: { $in: ids } },
      { deliveryChallanId: { $in: ids } },
      { _id: { $in: interStoreIdVariants(challans.map(dc => dc.salesInvoiceId)) } },
    ],
  }, { projection: INTERSTORE_SALES_LINK_FIELDS, session }).toArray();
}

export async function loadInterStorePurchaseLinks({ challans, sales, collection, session }) {
  const challanIds = interStoreIdVariants(challans.map(dc => dc._id));
  if (!challanIds.length) return indexInterStorePurchases([]);
  const invoiceIds = interStoreIdVariants(sales.map(invoice => invoice._id));
  const purchaseIds = interStoreIdVariants([
    ...challans.flatMap(dc => [dc.purchaseInvoiceId, dc.sourcePurchaseInvoiceId]),
    ...sales.map(invoice => invoice.purchaseInvoiceId),
  ]);
  const purchases = await collection.find({
    sourceType: 'interStoreSell',
    $or: [
      { deliveryChallanId: { $in: challanIds } },
      { deliveryChallanIds: { $in: challanIds } },
      ...(invoiceIds.length ? [{ salesInvoiceId: { $in: invoiceIds } }] : []),
      ...(purchaseIds.length ? [{ _id: { $in: purchaseIds } }] : []),
    ],
  }, { projection: INTERSTORE_PURCHASE_LINK_FIELDS, session }).toArray();
  return indexInterStorePurchases(purchases);
}

import mongoose from 'mongoose';
import { isShipmentEnabled, resolveInvoiceShipping } from '../lib/posShipping.js';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('Missing MONGODB_URI');
  process.exit(1);
}

await mongoose.connect(uri);
const db = mongoose.connection.db;

const docs = await db.collection('posinvoice').find({
  $or: [
    { createdAt: { $gte: new Date('2026-12-17T00:00:00.000Z') } },
    { shipping: { $gt: 0 } },
    { 'shippingDetails.enabled': true },
    { 'shippingDetails.totalAmount': { $gt: 0 } },
    { 'shippingDetails.totalGst': { $gt: 0 } },
  ],
}).project({
  invoiceNo: 1,
  date: 1,
  createdAt: 1,
  businessId: 1,
  locationId: 1,
  createdByName: 1,
  shipping: 1,
  shippingDetails: 1,
  items: 1,
  totalAmount: 1,
  paid: 1,
  roundOff: 1,
}).sort({ _id: -1 }).toArray();

const anomalies = [];
for (const doc of docs) {
  const sd = doc.shippingDetails || null;
  const enabled = isShipmentEnabled(sd?.enabled);
  const shipNum = Number(doc.shipping || 0);
  const sdTotal = Number(sd?.totalAmount || 0);
  const sdGst = Number(sd?.totalGst || 0);
  const itemsSum = (doc.items || []).reduce((s, l) => s + (l?.isReturn ? -1 : 1) * Number(l?.netAmount || 0), 0);
  const resolved = resolveInvoiceShipping(doc);

  let issue = null;
  if (sd && !enabled && (shipNum > 0 || sdTotal > 0 || sdGst > 0)) {
    issue = 'DISABLED_WITH_NONZERO_SHIPPING';
  } else if (enabled && !(Number(sd?.amount || 0) > 0)) {
    issue = 'ENABLED_WITHOUT_VALID_AMOUNT';
  } else if (shipNum > 0 && sdTotal > 0 && Math.abs(shipNum - sdTotal) > 0.01) {
    issue = 'SHIPPING_TOTAL_MISMATCH';
  }

  if (issue) {
    const expectedPayable = Math.round(itemsSum);
    anomalies.push({
      invoiceNo: doc.invoiceNo,
      date: doc.date,
      businessId: doc.businessId ? String(doc.businessId) : '',
      locationId: doc.locationId ? String(doc.locationId) : '',
      cashier: doc.createdByName || '',
      shipmentEnabled: enabled,
      shipping: shipNum,
      shippingTotalGst: sdGst,
      actualPaid: Number(doc.paid || 0),
      actualTotal: Number(doc.totalAmount || 0),
      expectedPayable,
      potentialExcess: Math.round((Number(doc.totalAmount || 0) - expectedPayable) * 100) / 100,
      resolvedTotal: resolved.totalAmount,
      issue,
    });
  }
}

console.log(JSON.stringify({
  database: db.databaseName,
  scannedInvoices: docs.length,
  anomaliesCount: anomalies.length,
  anomalies,
}, null, 2));

await mongoose.disconnect();

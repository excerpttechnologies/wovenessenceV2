/* Read-only. Redirect stdout to a local JSON report. */
import mongoose from 'mongoose';
import StoreDeliveryChallan from '../models/StoreDeliveryChallan.js';
import StoreSalesInvoice from '../models/StoreSalesInvoice.js';
import StockMovement from '../models/StockMovement.js';
import JournalEntry from '../models/JournalEntry.js';
import { BarcodeLabel } from '../lib/barcodeLabel.js';
import IcDeliveryChallan from '../models/IcDeliveryChallan.js';

if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI to the database to audit.');
mongoose.set('autoCreate', false);
mongoose.set('autoIndex', false);
try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  const findings = [];
  let storeDocuments = 0;
  for await (const dc of StoreDeliveryChallan.find({}).lean().cursor()) {
    storeDocuments++;
    const invoices = await StoreSalesInvoice.find({ deliveryChallanIds: dc._id }).lean();
    const [ledger, barcodeRows, financial] = await Promise.all([
      StockMovement.find({ refId: { $in: [dc._id, ...invoices.map(i => i._id)] } }).lean(),
      BarcodeLabel.find({ storeChallanId: String(dc._id) }).select('barcodeNo qtyNum currentLocationId status').lean(),
      JournalEntry.find({ sourceRefId: dc._id }).select('referenceNo status totalDebit totalCredit').lean(),
    ]);
    for (const line of dc.items || []) {
      const billed = invoices.flatMap(i => i.items || []).filter(l => String(l.challanId) === String(dc._id) && String(l.challanLineId) === String(line.lineId)).reduce((n,l) => n + Number(l.qty || 0), 0);
      const moves = ledger.filter(m => m.barcodeNo === line.barcodeNo);
      const flags = [];
      const ledgerKeys = moves.map(m => [m.type, m.refId, m.barcodeId, m.qty, m.fromLocationId, m.toLocationId].join('|'));
      if (new Set(ledgerKeys).size < ledgerKeys.length) flags.push('Review repeated stock ledger entries');
      const locationRows = barcodeRows.filter(row => row.barcodeNo === line.barcodeNo);
      if (dc.postingStage === 'invoice' && billed === 0 && locationRows.some(row => row.status === 'IN_STOCK')) flags.push('Destination stock present without a posted invoice');
      if (financial.length) flags.push('Financial journal linked directly to a DC');
      if (moves.some(m => String(m.refId) === String(dc._id) && m.qty < 0)) flags.push('Dispatch posted on DC');
      if (Math.abs(billed - Number(line.billedQty || 0)) > 0.001) flags.push('Invoice quantity mismatch');
      if (billed > Number(line.qty) + 0.001) flags.push('Over-invoiced');
      if (moves.filter(m => m.qty > 0).reduce((n,m) => n + m.qty,0) > Number(line.qty) + 0.001) flags.push('Review inbound ledger quantity');
      if (flags.length) findings.push({ module: 'Inter Store', dc: dc.dcNo, barcode: line.barcodeNo, source: dc.locationId, destination: dc.toLocationId, qty: line.qty, invoices: invoices.map(i => i.invoiceNo), billed, financial, barcodeRows: locationRows, flags });
    }
  }
  for await (const dc of IcDeliveryChallan.find({ $or: [{ icSalesInvoiceId: { $ne: null } }, { transactionType: 'consignment' }] }).lean().cursor()) {
    const financial = await JournalEntry.find({ sourceRefId: dc._id }).select('referenceNo status totalDebit totalCredit').lean();
    const flags = [];
    if (dc.icSalesInvoiceId) flags.push('Review historical invoice link before classifying as consignment');
    if (financial.length) flags.push('Financial journal linked directly to a DC');
    if (flags.length) findings.push({ module: 'Inter Company', dc: dc.dcNo, source: dc.locationId, destination: dc.toLocationId, items: (dc.items || []).map(l => ({ barcode: l.barcodeNo, qty: l.qty })), invoiceId: dc.icSalesInvoiceId, financial, flags });
  }
  console.log(JSON.stringify({ generatedAt: new Date(), storeDocuments, findings }, null, 2));
} finally {
  await mongoose.disconnect();
}

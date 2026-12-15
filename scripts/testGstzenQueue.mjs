import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import dbConnect from '@/lib/db';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import GstzenRegistration from '@/models/GstzenRegistration';
import { Customer } from '@/lib/contacts';
import { applyStoreTotals } from '@/lib/storeSell';
import { gstzenQueueFields, gstzenReadiness, invoiceModels, processGstzenInvoice, runGstzenQueue } from '@/lib/gstzen/service';

const uri = new URL(process.env.MONGODB_URI);
assert.equal(uri.protocol, 'mongodb:');
assert.equal(uri.hostname, '127.0.0.1');
assert.match(uri.pathname, /^\/gstzen_test_[a-z0-9]+$/);
assert.equal(process.env.GSTZEN_ENV, 'sandbox');
const { GSTZEN_TEST_SELLER: sellerGstin, GSTZEN_TEST_LOCAL_BUYER: localGstin, GSTZEN_TEST_REMOTE_BUYER: remoteGstin } = process.env;
for (const gstin of [sellerGstin, localGstin, remoteGstin]) {
  assert.ok(gstin && process.env.GSTZEN_SANDBOX_GSTINS?.split(',').includes(gstin));
}

await dbConnect();
try {
  assert.equal(await Business.countDocuments(), 0, 'Use a fresh disposable database.');
  const seller = await Business.create({ name: 'Demo seller', gstin: sellerGstin });
  const buyer = await Business.create({ name: 'Demo buyer', gstin: remoteGstin });
  const source = await CompanyLocation.create({ name: 'Demo source', businessId: seller._id,
    gstin: sellerGstin, addressLine1: 'Demo Road', zipCode: '560001', city: 'Bengaluru', state: 'Karnataka' });
  const destination = await CompanyLocation.create({ name: 'Demo destination', businessId: buyer._id,
    gstin: remoteGstin, addressLine1: 'Demo Road', zipCode: '110001', city: 'Delhi', state: 'Delhi' });
  const localCustomer = await Customer.create({ contactKind: 'Customer', contactType2: 'Business', businessName: 'Demo local buyer', gstNo: localGstin,
    billingAddressLine1: 'Demo buyer road', billingZipCode: '560077', billingCity: 'Bengaluru', billingState: 'Karnataka' });
  for (const [gstin, city, pin] of [[sellerGstin, 'Bengaluru', '560001'], [remoteGstin, 'Delhi', '110001']]) {
    await GstzenRegistration.create({ _id: gstin, enabled: true, turnoverCrore: 8, address: 'Demo Road',
      legalName: 'GSTZen demo business', city, pin });
  }
  const base = { businessId: seller._id, locationId: source._id };
  const local = { ...base, customerId: localCustomer._id, customerGstn: localGstin };
  const nextNo = suffix => 'GZQ' + Date.now().toString(36).toUpperCase() + suffix;
  const domestic = applyStoreTotals([{ itemName: 'Synthetic cotton shirt', hsn: '62052000', uom: 'PC',
    qty: 2, unitRate: 200, gstPct: 5 }], { mode: 'cgst_sgst' });
  const interstate = applyStoreTotals([{ itemName: 'Synthetic fabric', hsn: '520811', uom: 'MTR',
    qty: 2.5, unitRate: 28000, gstPct: 5, discountPct: 15.03 }], { mode: 'igst' });
  const remote = await invoiceModels.interstore.create({ ...base, ...interstate, ...gstzenQueueFields(),
    invoiceNo: nextNo('R'), invoiceDate: new Date(), toLocationId: destination._id, toBusinessId: buyer._id,
    customerGstn: remoteGstin, gstMode: 'igst' });
  const sales = await invoiceModels.sales.create({ ...local, ...domestic, ...gstzenQueueFields(), salesInvoiceNo: nextNo('L') });
  const stock = mongoose.connection.collection('stockmovement');
  const journals = mongoose.connection.collection('journalentry');
  await stock.insertOne({ documentId: remote._id, synthetic: true });
  await journals.insertOne({ documentId: remote._id, synthetic: true });
  const statements = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const payload = JSON.parse(init.body || '{}');
    const docNo = payload.DocDtls?.No;
    statements.push({ path: new URL(url).pathname, docNo });
    return realFetch(url, init);
  };
  const unlistedBuyer = await invoiceModels.sales.create({
    ...local, ...domestic, ...gstzenQueueFields(), customerGstn: '36AADCG4992P1ZU', salesInvoiceNo: nextNo('X'),
  });
  const readiness = await gstzenReadiness(unlistedBuyer.toObject());
  assert.match(readiness.blockedReason, /Buyer GSTIN.*sandbox test set/);
  await processGstzenInvoice('sales', unlistedBuyer._id);
  const blocked = await invoiceModels.sales.findById(unlistedBuyer._id).lean();
  assert.equal(blocked.einvoice.errorMessage, readiness.blockedReason);
  assert.equal(blocked.gstzen.lastRequestAt, undefined);
  assert.equal(statements.length, 0);
  await Promise.all([processGstzenInvoice('sales', sales._id), processGstzenInvoice('sales', sales._id)]);
  const issued = await invoiceModels.sales.findById(sales._id).lean();
  assert.equal(issued.einvoice.status, 'GENERATED', issued.einvoice.errorMessage);
  assert.equal(statements.filter(call => call.docNo === sales.salesInvoiceNo).length, 1);
  console.log(JSON.stringify({ operation: 'concurrentSalesRegistration', ackNo: issued.einvoice.ackNo, irn: issued.einvoice.irn }));
  const collision = await invoiceModels.sales.create({ ...local, ...domestic, ...gstzenQueueFields(), salesInvoiceNo: sales.salesInvoiceNo });
  await processGstzenInvoice('sales', collision._id);
  assert.equal((await invoiceModels.sales.findById(collision._id)).einvoice.status, 'RECONCILIATION_REQUIRED');
  assert.equal(statements.filter(call => call.docNo === sales.salesInvoiceNo).length, 1);

  await processGstzenInvoice('interstore', remote._id);
  const pending = await invoiceModels.interstore.findById(remote._id).lean();
  assert.equal(pending.einvoice.status, 'GENERATED', pending.einvoice.errorMessage);
  assert.equal(pending.ewayBill.status, 'PENDING', pending.ewayBill.errorMessage);
  await processGstzenInvoice('interstore', remote._id, { action: 'ewayBill',
    transport: { mode: '1', distance: '2150', vehicleNo: 'KA01AB1234', vehicleType: 'R' } });
  const posted = await invoiceModels.interstore.findById(remote._id).lean();
  assert.equal(posted.einvoice.irn, pending.einvoice.irn);
  assert.equal(posted.ewayBill.status, 'GENERATED', posted.ewayBill.errorMessage);
  assert.equal(await stock.countDocuments({ documentId: remote._id }), 1);
  assert.equal(await journals.countDocuments({ documentId: remote._id }), 1);
  assert.equal(await invoiceModels.interstore.countDocuments({ invoiceNo: remote.invoiceNo }), 1);
  console.log(JSON.stringify({ operation: 'interstoreTransportCompletion', irn: posted.einvoice.irn, ewb: posted.ewayBill.ewbNo,
    stockMovements: 1, journals: 1 }));

  const reverse = await invoiceModels.interstore.create({ businessId: buyer._id, locationId: destination._id, ...interstate,
    ...gstzenQueueFields(), invoiceNo: nextNo('B'), invoiceDate: new Date(), toLocationId: source._id,
    toBusinessId: seller._id, customerGstn: sellerGstin, gstMode: 'igst' });
  await processGstzenInvoice('interstore', reverse._id);
  const second = await invoiceModels.interstore.findById(reverse._id).lean();
  assert.equal(second.einvoice.status, 'GENERATED', second.einvoice.errorMessage);
  assert.equal(second.gstzen.sellerGstin, remoteGstin);
  console.log(JSON.stringify({ operation: 'secondSeller', irn: second.einvoice.irn, ackNo: second.einvoice.ackNo }));

  const retry = await invoiceModels.sales.create({ ...local, ...domestic, ...gstzenQueueFields(), salesInvoiceNo: nextNo('T') });
  const recordingFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}', { status: 429 });
  await processGstzenInvoice('sales', retry._id);
  assert.equal((await invoiceModels.sales.findById(retry._id)).einvoice.retryCount, 1);
  await invoiceModels.sales.updateOne({ _id: retry._id }, { $set: { 'gstzen.nextAttemptAt': new Date(0) } });
  globalThis.fetch = recordingFetch;
  assert.equal(await runGstzenQueue(), 1);
  assert.equal((await invoiceModels.sales.findById(retry._id)).einvoice.status, 'GENERATED');

  const ambiguous = await invoiceModels.sales.create({ ...local, ...domestic, ...gstzenQueueFields(), salesInvoiceNo: nextNo('A') });
  globalThis.fetch = async () => { throw new Error('Synthetic network timeout'); };
  await processGstzenInvoice('sales', ambiguous._id);
  assert.equal((await invoiceModels.sales.findById(ambiguous._id)).einvoice.status, 'RECONCILIATION_REQUIRED');
  globalThis.fetch = recordingFetch;
  assert.equal(await runGstzenQueue(), 0);
  await processGstzenInvoice('sales', sales._id, { action: 'cancelInvoice', reason: 'Sandbox test completed' });
  assert.equal((await invoiceModels.sales.findById(sales._id)).einvoice.status, 'CANCELLED');
  console.log(JSON.stringify({ operation: 'queueRecovery', rateLimitRetried: true, ambiguousBlocked: true, invoiceCancellationPersisted: true }));
} finally {
  await mongoose.disconnect();
}

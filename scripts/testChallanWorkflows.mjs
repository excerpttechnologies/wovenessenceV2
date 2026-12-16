/* Run with node --import ./scripts/aliasRegister.mjs against a fresh local test replica. */
import mongoose from 'mongoose';
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { applyStoreTotals, quotedStoreInvoiceLines } from '../lib/storeSell.js';
import { setTimeout as delay } from 'node:timers/promises';
const uri = process.env.CHALLAN_TEST_URI;
if (!/^mongodb:\/\/127\.0\.0\.1:\d+\/challan_test\?replicaSet=/.test(uri || '')) throw new Error('Local challan_test replica required.');
process.env.MONGODB_URI = uri;
const id = () => new mongoose.Types.ObjectId();
const user = { id: String(id()), role: 'Super Admin', name: 'Workflow test' };
globalThis.challanTestUser = user;
registerHooks({ resolve(spec, ctx, next) {
  if (spec === '@/lib/session') return { shortCircuit: true, url: 'data:text/javascript,export async function requireSession(){return globalThis.challanTestUser}' };
  if (spec === 'next/server') return next('next/server.js', ctx);
  return next(spec, ctx);
} });
const { storeInvoiceAcknowledgement } = await import('../lib/storeDocumentView.js');
const barcodeLookup = await import('../app/api/is-delivery-challan/item-lookup/route.js');
const dc = await import('../app/api/is-delivery-challan/route.js');
const detail = await import('../app/api/is-delivery-challan/[id]/route.js');
const si = await import('../app/api/is-sales-invoice/route.js');
const reversal = await import('../app/api/is-sales-invoice/[id]/route.js');
const salesReturn = await import('../app/api/is-sales-return/route.js');
const debitNote = await import('../app/api/is-debit-note/route.js');
const debitNoteDetail = await import('../app/api/is-debit-note/[id]/route.js');
const ic = await import('../app/api/ic-delivery-challan/route.js');
const receive = await import('../app/api/ic-receive-delivery-challan/route.js');
const dbConnect = (await import('../lib/db.js')).default;
await dbConnect();
const db = mongoose.connection.db;
const biz = id(), other = id(), src = id(), dst = id(), third = id(), sp = id(), dp = id(), cp = id();
const scope = { business: String(biz), location: String(src), finYear: '2026-2027' };
const now = '2026-12-12';
const codes = ['PCS','MTR'].map(s => s + '-' + src);
async function call(fn, body, docId, qs='', method=body ? 'POST' : 'GET', expect=200) {
  const req = new Request('http://localhost/test' + qs, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
  const res = await fn(req, { params: Promise.resolve({ id: docId }) });
  const data = await res.json();
  assert.equal(res.status, expect, JSON.stringify(data));
  return data;
}
function assertPrivatePricingHidden(payload) {
  assert.doesNotMatch(JSON.stringify(payload),
    /"(?:profitShar\w*|lineProfitShare|sharedAmountsAdjusted|sharePct|shareQuote|netCost|offerPrice|journalId)"\s*:/i);
}
async function balance(loc, code) {
  const rows = await db.collection('barcodeLabel').find({ currentLocationId: loc, barcodeNo: code, status: 'IN_STOCK' }).toArray();
  return rows.reduce((sum,r) => sum + r.qtyNum,0);
}
try {
  await db.collection('business').insertMany([{_id:biz,name:'Test seller'},{_id:other,name:'Consignment recipient'}]);
  const standardCustomer = id();
  await db.collection('contact').insertOne({ _id: standardCustomer, contactKind: 'Customer', businessName: 'Standard buyer', priceList: 'ON RSP' });
  await db.collection('businesscontact').insertOne({ pairs: { [String(biz)]: String(standardCustomer) } });
  await db.collection('companylocation').insertMany([
    { _id: src, businessId: biz, name: 'Source Shop', addressLine1: '42 Sample Arcade, Second Floor, 4th Block, Market Road',
      city: 'Example City', state: 'Karnataka', zipCode: '560001', mobile: '9000000001', gstin: 'TEST-GSTIN-SOURCE' },
    { _id: dst, businessId: biz, name: 'Destination Shop', addressLine1: '43 Example Plaza, Basement Shop, Sample Road, West Market District',
      city: 'Example City', state: 'Karnataka', zipCode: '560002', mobile: '9000000002', gstin: 'TEST-GSTIN-BUYER' },
    { _id: third, businessId: other, name: 'Consignment Shop', city: 'Example City', state: 'Karnataka' },
  ]);
  await db.collection('stockpoint').insertMany([[sp,src,biz],[dp,dst,biz],[cp,third,other]].map(([p,l,b])=>({_id:p,businessId:b,locationId:l,status:'Active',stockPoint:'Point '+String(l)})));
  const receiptId = id();
  await db.collection('grc').insertOne({ _id: receiptId, grcItems: [{ barcodeNo: codes[1], printDescription: 'Original woven fabric description from the GRC' }] });
  await db.collection('barcodeLabel').insertMany(codes.map((code,i)=>({barcodeNo:code,itemCode:'ITEM'+i,businessId:String(biz),locationId:String(src),
    currentLocationId:src,currentBusinessId:biz,currentStockPointId:sp,status:'IN_STOCK',qtyNum:10,qty:'10',retailPrice:175,wspPrice:100,hsn:'1234',uomType:i?'MTR':'PCS',
    ...(i ? { grcId: String(receiptId) } : { printDescription: 'Barcode-specific silk weave and cut description' })})));
  const tax = id();
  await db.collection('tax').insertOne({ _id: tax, businessId: biz, status: 'Active', taxName: 'GST 5%', cgst: 2.5, sgst: 2.5, igst: 5 });
  await db.collection('hsn').insertOne({ businessId: biz, code: '1234', status: 'Active', taxSlabs: [{ gstTaxNameId: tax }] });
  const lookup = await call(barcodeLookup.GET, null, null, '?' + new URLSearchParams({
    ...scope, barcode: codes[0], stockPoint: String(sp),
  }));
  assert.equal(lookup.found.rsp, 175);
  assert.equal(lookup.found.unitRate, 175);
  assert.equal(await storeInvoiceAcknowledgement({ status: 'GENERATED', mode: 'mock', irn: 'test' }), null);
  const items = codes.map((barcodeNo,i)=>({barcodeNo,itemCode:'ITEM'+i,qty:i?2.75:2,unitRate:100}));
  const payload = {...scope,data:{stockPointId:sp,toStockPointId:dp,toLocationId:dst,dcDate:now,items}};
  const {id:dcId}=await call(dc.POST,payload);
  const read = async () => (await call(detail.GET,null,dcId)).doc;
  const doc = await read();
  const printDC = await call(detail.GET,null,dcId,'?documentView=1');
  assert.equal(printDC.parties.source.name, 'Source Shop');
  assert.equal(printDC.doc.items[0].rsp, 175);
  assert.equal(printDC.doc.items[0].gstSlab, 'GST 5%');
  assert.equal(printDC.doc.items[0].gstPct, 0);
  assert.equal(doc.items[0].printDescription, 'Barcode-specific silk weave and cut description');
  assert.equal(printDC.doc.items[1].printDescription, 'Original woven fabric description from the GRC');
  assert.equal(doc.status,'pending_invoice');assert.equal(doc.cgstTotal+doc.sgstTotal+doc.igstTotal,0);
  await call(detail.PUT,{...scope,data:{remarks:'Edited',quantities:{[doc.items[0].lineId]:3}}},dcId,'','PUT');
  assert.equal((await read()).items[0].qty,3);
  await call(detail.PUT,{...scope,data:{quantities:{[doc.items[0].lineId]:2}}},dcId,'','PUT');
  const picker = '?invoiceImport=1&' + new URLSearchParams(scope);
  assert.ok((await call(dc.GET,null,null,picker)).rows.some(r=>r._id===dcId));
  const bill = {...scope,data:{deliveryChallanIds:[dcId],invoiceDate:now,postingKey:crypto.randomUUID(),
    lines:doc.items.map(l=>({challanId:dcId,lineId:l.lineId,qty:l.qty}))}};
  await call(si.POST,{...bill,data:{...bill.data,intent:'draft'}});
  assert.equal(await db.collection('journalentry').countDocuments({ sourceRefId: new mongoose.Types.ObjectId(dcId) }),0);
  assert.equal((await call(detail.GET,null,dcId,'?invoicePreview=1')).doc.draft.lines.length,2);
  for(const code of codes){assert.equal(await balance(src,code),10);assert.equal(await balance(dst,code),0);}
  const stock=db.collection('barcodeLabel');
  await stock.updateOne({barcodeNo:codes[1]},{$set:{qtyNum:1}});
  await call(si.POST,bill,null,'','POST',409);
  assert.equal(await balance(src,codes[0]),10);assert.equal(await balance(dst,codes[0]),0);
  await stock.updateOne({barcodeNo:codes[1]},{$set:{qtyNum:10}});
  const results=await Promise.allSettled([call(si.POST,bill),call(si.POST,bill)]);
  const posted=results.find(r=>r.status==='fulfilled');
  assert.ok(posted,JSON.stringify(results.map(r=>String(r.reason))));
  assert.equal((await call(si.POST,bill)).id,posted.value.id);
  assert.equal((await read()).status,'invoiced');
  const postedId = new mongoose.Types.ObjectId(posted.value.id);
  const persisted = await db.collection('storesalesinvoice').findOne({ _id: postedId });
  assert.equal(String(persisted.customerId), String(standardCustomer));
  assert.equal(persisted.profitShareAmount, undefined);
  assert.equal(await db.collection('journalentry').countDocuments({ sourceRefId: postedId }), 0);
  assert.equal(persisted.cgstTotal+persisted.sgstTotal,41.56);
  assert.equal(persisted.items[0].rsp,175);
  assert.equal(persisted.items[0].unitRate,175);
  assert.equal(String(persisted.items[0].toStockPointId),String(dp));
  assert.equal(persisted.items[0].challanLineId,doc.items[0].lineId);
  const invoiceView = await call(reversal.GET,null,posted.value.id,'?documentView=1');
  assert.equal(invoiceView.acknowledgement,null);
  assert.equal(invoiceView.parties.destination.name,'Destination Shop');
  assert.equal(await db.collection('stockmovement').countDocuments({ refId: postedId }),4);
  assert.equal(await db.collection('stockmovement').countDocuments({ refId: new mongoose.Types.ObjectId(dcId) }),0);
  assert.equal(await balance(dst,codes[1]),2.75);assert.equal(await balance(src,codes[1]),7.25);
  assert.equal((await call(dc.GET,null,null,picker)).rows.some(r=>r._id===dcId),false);
  await call(reversal.DELETE,null,posted.value.id,'','DELETE');
  assert.equal(await balance(src,codes[1]),10);assert.equal(await balance(dst,codes[1]),0);
  assert.equal((await read()).status,'pending_invoice');
  await call(si.POST,bill,null,'','POST',409);
  const partial={...bill,data:{...bill.data,postingKey:crypto.randomUUID(),lines:[{...bill.data.lines[1],qty:1.25}]}};
  const part=await call(si.POST,partial);assert.equal((await read()).status,'partially_invoiced');
  await call(reversal.DELETE,null,part.id,'','DELETE');
  await call(detail.DELETE,null,dcId,'','DELETE');assert.equal((await read()).status,'cancelled');
  globalThis.challanTestUser={id:user.id,name:user.name,role:'Location User',businessId:String(other),locationIds:[String(third)]};
  await call(dc.GET,null,null,picker,'GET',403);globalThis.challanTestUser=user;
  console.log('Inter Store API and stock assertions passed (PCS and MTR).');
  const cd=await call(ic.POST,{...scope,data:{...payload.data,toBusinessId:other,toLocationId:third,toStockPointId:cp}});
  assert.equal(await balance(src,codes[1]),7.25);assert.equal(await balance(third,codes[1]),0);
  await call(si.POST,{...bill,data:{...bill.data,deliveryChallanIds:[cd.id]}},null,'','POST',422);
  assert.equal(await db.collection('journalentry').countDocuments({ sourceRefId: new mongoose.Types.ObjectId(cd.id) }),0);
  const receipt={id:cd.id,business:String(other),location:String(third)};
  await call(receive.POST,{...receipt,location:String(dst)},null,'','POST',403);
  const receipts = await Promise.all([receive.POST,receive.POST].map(fn =>
    fn(new Request('http://localhost/test',{method:'POST',body:JSON.stringify(receipt)}))));
  assert.deepEqual(receipts.map(r => r.status).sort(),[200,409]);
  assert.equal(await db.collection('barcodeLabel').countDocuments({ currentLocationId: third, currentStockPointId: cp, status: 'IN_STOCK' }),2);
  assert.equal(await balance(third,codes[1]),2.75);
  const repeated=await receive.POST(new Request('http://localhost/test',{method:'POST',body:JSON.stringify(receipt)}));
  assert.ok([200,409].includes(repeated.status));assert.equal(await balance(third,codes[1]),2.75);
  assert.equal((await call(dc.GET,null,null,picker)).rows.some(r=>r._id===cd.id),false);
  console.log('Consignment dispatch, receipt and duplicate receipt assertions passed.');
  await profitSharingWorkflow();
  if (process.env.CHALLAN_BROWSER_MODULE) {
    await browserWorkflow(standardCustomer);
  }

} finally { await mongoose.disconnect(); }

async function profitSharingWorkflow() {
  const customerId = id();
  const buyerBusiness = id(), buyerStore = id(), buyerPoint = id();
  const buyerGstin = '33ABCDE1234F1Z5';
  const code = 'SHARE-MTR-' + src;
  const journals = db.collection('journalentry');
  const challans = db.collection('storedeliverychallan');
  const invoices = db.collection('storesalesinvoice');
  await db.collection('contact').insertOne({
    _id: customerId, contactKind: 'Customer', businessName: 'Receiving Customer', status: 'Active',
    priceList: 'ON Profit Sharing', profitSharingPercent: null, gstNo: buyerGstin,
  });
  await db.collection('business').insertOne({ _id: buyerBusiness, name: 'Buying branch', parentBusinessId: biz });
  await db.collection('companylocation').insertOne({ _id: buyerStore, businessId: buyerBusiness, name: 'Buying branch', state: 'Tamil Nadu', gstin: buyerGstin });
  await db.collection('stockpoint').insertOne({ _id: buyerPoint, businessId: buyerBusiness, locationId: buyerStore, status: 'Active' });
  await db.collection('businesscontact').updateOne({}, { $set: { [`pairs.${buyerBusiness}`]: String(customerId) } });
  await db.collection('barcodeLabel').insertMany([
    { qtyNum: 1.25, finalNet: 800, offerPrice: 1050, createdAt: new Date('2026-08-01') },
    { qtyNum: 3, finalNet: 900, offerPrice: 1260, createdAt: new Date('2026-08-02') },
  ].map(row => ({
    ...row, qty: String(row.qtyNum), barcodeNo: code, itemCode: 'SHARE', hsn: '1234', uomType: 'MTR', retailPrice: 1300,
    businessId: String(biz), locationId: String(src), currentBusinessId: biz, currentLocationId: src,
    currentStockPointId: sp, status: 'IN_STOCK',
  })));
  const createDc = () => call(dc.POST, { ...scope, data: {
    stockPointId: sp, toStockPointId: buyerPoint, toLocationId: buyerStore, dcDate: now,
    items: [{ barcodeNo: code, itemCode: 'SHARE', qty: 3.25 }],
  } });
  const draft = await createDc();
  const dcId = new mongoose.Types.ObjectId(draft.id);
  const original = await challans.findOne({ _id: dcId });
  const payload = { ...scope, data: {
    deliveryChallanIds: [draft.id], invoiceDate: now, postingKey: crypto.randomUUID(),
    lines: [{ challanId: draft.id, lineId: original.items[0].lineId, qty: 3.25 }],
  } };
  const invalid = await call(si.POST, payload, null, '', 'POST', 409);
  assert.match(invalid.error, /buying customer’s pricing settings/);
  const invalidPreview = await call(detail.GET, null, draft.id, '?invoicePreview=1');
  assert.equal(invalidPreview.doc.invoicePricingError, invalid.error);
  await db.collection('contact').updateOne({ _id: customerId }, { $set: { profitSharingPercent: 20 } });
  const { doc: pricingPreview } = await call(detail.GET, null, draft.id, '?invoicePreview=1');
  assert.equal(pricingPreview.usesInvoiceRates, true);
  assert.deepEqual(pricingPreview.items[0].invoiceRates, [
    { qty: 1.25, unitRate: 840, gstPct: 5 }, { qty: 2, unitRate: 960, gstPct: 5 },
  ]);
  assertPrivatePricingHidden(pricingPreview);
  const reducedQuote = quotedStoreInvoiceLines({ ...pricingPreview.items[0], qty: 2 });
  assert.deepEqual(reducedQuote.items.map(({ qty, unitRate }) => [qty, unitRate]), [[1.25, 840], [0.75, 960]]);
  assert.equal(await balance(src, code), 4.25);
  assert.equal(await balance(buyerStore, code), 0);

  const failed = await call(si.POST, payload, null, '', 'POST', 409);
  assert.match(failed.error, /Accounts Receivable/);
  assert.equal(await invoices.countDocuments({ deliveryChallanIds: dcId }), 0);
  assert.equal((await challans.findOne({ _id: dcId })).status, 'pending_invoice');
  assert.equal(await balance(src, code), 4.25);
  assert.equal(await balance(buyerStore, code), 0);

  const mappings = {};
  for (const role of ['accountsReceivable', 'sales', 'outputIgst', 'outputCgst', 'outputSgst']) {
    const accountId = id();
    await db.collection('accountsmaster').insertOne({ _id: accountId, businessId: biz, locationId: src, accountName: role, accountCode: role, isActive: true });
    mappings[role] = { accountId };
  }
  await db.collection('accountingsettings').insertOne({ businessId: biz, locationId: src, mappings });
  const [first, retry] = await Promise.all([call(si.POST, payload), call(si.POST, payload)]);
  assert.equal(first.id, retry.id);
  const invoiceId = new mongoose.Types.ObjectId(first.id);
  const invoice = await invoices.findOne({ _id: invoiceId });
  assert.equal(String(invoice.customerId), String(customerId));
  assert.equal(invoice.profitShareAmount, 170);
  assert.equal(invoice.taxableValue, 2970);
  assert.equal(invoice.igstTotal, 148.5);
  assert.equal(invoice.netValue, 3118.5);
  assert.deepEqual(invoice.items.map(line => [line.qty, line.unitRate, line.lineProfitShare]), [[1.25, 840, 50], [2, 960, 120]]);
  assert.equal(await balance(buyerStore, code), 3.25);
  const received = await db.collection('barcodeLabel').find({ currentLocationId: buyerStore, barcodeNo: code }).sort({ finalNet: 1 }).toArray();
  assert.deepEqual(received.map(row => row.finalNet), [840, 960]);
  const invoiceJournal = await journals.findOne({ sourceRefId: invoiceId });
  assert.equal(invoiceJournal.totalDebit, 3118.5);
  assert.equal(invoiceJournal.totalCredit, 3118.5);
  assert.equal(invoiceJournal.lines.find(line => line.narration === 'Customer Profit Sharing').credit, 170);
  assert.equal(await journals.countDocuments({ sourceRefId: invoiceId }), 1);
  for (const query of ['', '?documentView=1']) {
    const view = await call(reversal.GET, null, first.id, query);
    assertPrivatePricingHidden(view);
    assert.equal(view.doc.netValue, invoice.netValue);
    assert.deepEqual(view.doc.items.map(({ qty, unitRate }) => [qty, unitRate]), [[1.25, 840], [2, 960]]);
  }

  const buy = { ...scope, business: String(buyerBusiness), location: String(buyerStore) };
  const note = await call(debitNote.POST, { ...buy, data: {
    salesInvoiceId: first.id, debitNoteDate: now, lines: [{ lineId: invoice.items[1].lineId, qty: 0.5 }],
  } });
  assert.equal((await invoices.findOne({ _id: invoiceId })).profitShareAdjustedAmount, 30);
  assert.equal(await balance(buyerStore, code), 3.25);
  await call(debitNoteDetail.DELETE, null, note.id, '', 'DELETE');
  assert.equal((await invoices.findOne({ _id: invoiceId })).profitShareAdjustedAmount, 0);
  assert.equal(await journals.countDocuments({ sourceRefId: new mongoose.Types.ObjectId(note.id) }), 2);

  // Contact changes after posting cannot change a return's original share.
  await db.collection('contact').updateOne({ _id: customerId }, { $set: { profitSharingPercent: 90 } });
  const partial = await call(salesReturn.POST, { ...buy, data: {
    salesInvoiceId: first.id, returnDate: now, lines: [{ lineId: invoice.items[0].lineId, qty: 0.5 }],
  } });
  const partialDoc = await db.collection('storesalesreturn').findOne({ _id: new mongoose.Types.ObjectId(partial.id) });
  assert.equal(partialDoc.profitShareAmount, 20);
  assert.equal(await balance(buyerStore, code), 2.75);
  assert.equal(await balance(src, code), 1.5);
  assert.equal((await invoices.findOne({ _id: invoiceId })).profitShareAdjustedAmount, 20);

  const rest = await call(salesReturn.POST, { ...buy, data: {
    salesInvoiceId: first.id, returnDate: now,
    lines: [{ lineId: invoice.items[0].lineId, qty: 0.75 }, { lineId: invoice.items[1].lineId, qty: 2 }],
  } });
  const restDoc = await db.collection('storesalesreturn').findOne({ _id: new mongoose.Types.ObjectId(rest.id) });
  assert.equal(restDoc.profitShareAmount, 150);
  assert.equal(Math.round((restDoc.netValue + partialDoc.netValue) * 100), 311850);
  assert.equal(await balance(buyerStore, code), 0);
  assert.equal(await balance(src, code), 4.25);
  const list = await call(si.GET, null, null, '?' + new URLSearchParams(scope));
  assertPrivatePricingHidden(list);
  assert.equal(list.rows.find(row => row._id === first.id).netValue, 3118.5);
  const adjusted = await invoices.findOne({ _id: invoiceId });
  assert.equal(adjusted.profitShareAmount, 170);
  assert.equal(adjusted.profitShareAdjustedAmount, 170);

  const another = await createDc();
  const nextDc = await challans.findOne({ _id: new mongoose.Types.ObjectId(another.id) });
  await db.collection('businesscontact').updateOne({}, { $set: { [`pairs.${buyerBusiness}`]: String(buyerBusiness) } });
  const next = await call(si.POST, { ...scope, data: {
    ...payload.data, postingKey: crypto.randomUUID(), deliveryChallanIds: [another.id],
    lines: [{ challanId: another.id, lineId: nextDc.items[0].lineId, qty: 1.25 }],
  } });
  assert.equal((await invoices.findOne({ _id: new mongoose.Types.ObjectId(next.id) })).profitSharingPercent, 90);
  await call(reversal.DELETE, null, next.id, '', 'DELETE');
  assert.equal(await journals.countDocuments({ sourceRefId: new mongoose.Types.ObjectId(next.id) }), 2);
  assert.equal(await balance(buyerStore, code), 0);
  assert.equal(await balance(src, code), 4.25);
  console.log('Customer Profit Sharing assertions passed for pricing, journals, retries, returns and cancellation.');

  const workbookCode = `WORKBOOK-${src}`;
  await db.collection('barcodeLabel').insertOne({
    barcodeNo: workbookCode, itemCode: 'WORKBOOK', hsn: '1234', uomType: 'PCS',
    purRate: 1000, disc: 7, retailPrice: 1800, rspOfferPct: 10,
    qty: '2', qtyNum: 2, businessId: String(biz), locationId: String(src), currentBusinessId: biz,
    currentLocationId: src, currentStockPointId: sp, status: 'IN_STOCK',
  });
  for (const sample of [
    { pct: 25, share: 153, rawShare: 153.21, rate: 1083, gst: 54.15, total: 1137.15 },
    { pct: 35, share: 215, rawShare: 214.5, rate: 1145, gst: 57.25, total: 1202.25 },
  ]) {
    await db.collection('contact').updateOne({ _id: customerId }, { $set: { profitSharingPercent: sample.pct } });
    const challan = await call(dc.POST, { ...scope, data: {
      stockPointId: sp, toStockPointId: buyerPoint, toLocationId: buyerStore, dcDate: now,
      items: [{ barcodeNo: workbookCode, qty: 1, discountPct: 10 }],
    } });
    const { doc: preview } = await call(detail.GET, null, challan.id, '?invoicePreview=1');
    const quote = quotedStoreInvoiceLines(preview.items[0]);
    assert.equal(quote.complete, true);
    assert.equal(quote.items[0].discountPct, 0);
    assert.equal(applyStoreTotals(quote.items, { mode: preview.gstMode, roundInvoice: false }).netValue, sample.total);

    const posted = await call(si.POST, { ...scope, data: {
      deliveryChallanIds: [challan.id], invoiceDate: now, postingKey: crypto.randomUUID(),
      lines: [{ challanId: challan.id, lineId: preview.items[0].lineId, qty: 1 }],
    } });
    const postedId = new mongoose.Types.ObjectId(posted.id);
    const actual = await invoices.findOne({ _id: postedId });
    assert.equal(actual.items[0].unitRate, sample.rate);
    assert.equal(actual.items[0].profitSharing.profitShare, sample.rawShare);
    assert.equal(actual.profitShareAmount, sample.share);
    assert.equal(actual.taxableValue, sample.rate);
    assert.equal(actual.igstTotal, sample.gst);
    assert.equal(actual.netValue, sample.total);
    assert.equal((await journals.findOne({ sourceRefId: postedId })).totalDebit, sample.total);
    const dcView = await call(detail.GET, null, challan.id, '?documentView=1');
    assertPrivatePricingHidden(dcView.salesInvoices);
    assert.deepEqual(dcView.salesInvoices.map(row => [row._id, row.netValue]), [[posted.id, sample.total]]);
  }
  console.log('Workbook examples match the invoice preview, posted invoice, journal and linked Delivery Challan.');
}

async function browserWorkflow(customerId) {
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.CHALLAN_BROWSER_MODULE);
  const extraBarcode = 'SECOND-' + src;
  await db.collection('barcodeLabel').insertOne({ barcodeNo: extraBarcode, itemCode: 'ITEM0',
    businessId: String(biz), locationId: String(src), currentLocationId: src, currentBusinessId: biz,
    currentStockPointId: sp, status: 'IN_STOCK', qtyNum: 3, qty: '3', retailPrice: 325, wspPrice: 100, hsn: '1234', uomType: 'PCS',
  });
  const port = process.env.CHALLAN_BROWSER_PORT || '4411';
  const origin = 'http://127.0.0.1:' + port;
  process.env.AUTH_SECRET = crypto.randomUUID();
  const { signSession, COOKIE } = await import('../lib/auth.js');
  await db.collection('user').insertOne({ _id: new mongoose.Types.ObjectId(user.id), name: user.name, role: user.role, isActive: true });
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', process.env.CHALLAN_BROWSER_MODE || 'start', '-H','127.0.0.1','-p',port], { stdio: 'inherit', env: process.env });
  let browser;
  try {
    for (let attempt=0; attempt<60; attempt++) {
      if (server.exitCode !== null) throw new Error('Next.js exited before serving the browser test.');
      try { await fetch(origin + '/api/is-delivery-challan', { signal: AbortSignal.timeout(1500) }); break; }
      catch { await delay(1000); }
    }
    browser = await chromium.launch({ executablePath: process.env.CHALLAN_CHROME_PATH, headless: true });
    const context = await browser.newContext();
    await context.addCookies([{ name: COOKIE, value: signSession(user), url: origin }]);
    await context.addInitScript(({ b, l }) => {
      localStorage.setItem('orbit.business',b);
      localStorage.setItem('orbit.location.'+b,l);
      window.print = () => { document.documentElement.dataset.printed = 'true'; };
    }, { b: String(biz), l: String(src) });
    const page = await context.newPage();
    page.setDefaultTimeout(45000);
    const base = origin + '/admin/transaction/interstoresell/';
    await page.goto(base+'deliverychallan/add', { timeout: 120000 });
    await page.getByLabel('Destination Business').selectOption(String(biz));
    await page.getByLabel('Location Name').selectOption(String(dst));
    await page.getByLabel('Destination Stock Point').selectOption(String(dp));
    await page.getByPlaceholder('Enter a barcode or item code').fill(codes[0]);
    await page.getByRole('button',{ name:'Add Item' }).click();
    await page.getByText(codes[0],{exact:true}).waitFor();
    await page.getByPlaceholder('Enter a barcode or item code').fill(extraBarcode);
    await page.getByRole('button',{ name:'Add Item' }).click();
    await page.getByText(extraBarcode,{exact:true}).waitFor();
    const saved = page.waitForResponse(r => r.url().endsWith('/api/is-delivery-challan') && r.request().method() === 'POST');
    await page.getByRole('button', {name:'Save',exact:true}).click();
    const response = await saved;
    assert.ok(response.ok(),await response.text());
    const created = await response.json();
    await page.waitForURL(base+'deliverychallan');
    const dcListRow = page.getByRole('row').filter({ hasText: created.dcNo });
    await dcListRow.getByTitle('View', { exact: true }).click();
    const dcView = page.getByRole('region', { name: 'View Interstore Delivery Challan' });
    const dcTable = dcView.getByRole('table', {name:'Delivery Challan items'});
    await dcTable.waitFor();
    assert.deepEqual(await dcTable.getByRole('columnheader').allTextContents(),
      ['Sl No', 'Item Code', 'Image', 'Item Name', 'HSN', 'GST Slab', 'UOM', 'Quantity', 'RSP']);
    assert.equal(await dcTable.locator('tbody tr').count(),2);
    assert.match(await dcTable.getByText(extraBarcode,{exact:true}).locator('..').innerText(),/325\.00/);
    await dcView.getByRole('button',{name:'Close',exact:true}).click();
    const sourceBeforeInvoice = await balance(src,codes[0]);
    const destinationBeforeInvoice = await balance(dst,codes[0]);
    await page.goto(base+'deliverychallan/print/'+created.id,{ timeout:120000 });
    const printTable = page.getByRole('table', { name: 'Printable Delivery Challan items' });
    await printTable.waitFor();
    assert.deepEqual((await printTable.getByRole('columnheader').allInnerTexts()).map(text => text.replace(/\s+/g, ' ')),
      ['Sl No.', 'Barcode', 'Qty', 'UOM', 'HSN', 'Item Name / Description']);
    assert.match(await printTable.innerText(), /Barcode-specific silk weave and cut description/);
    assert.equal(await printTable.locator('tbody tr').count(), 2);
    assert.equal(await page.getByRole('columnheader', { name: 'RSP' }).count(), 0);
    await page.getByRole('button',{name:'Print',exact:true}).click();
    await page.locator('html[data-printed="true"]').waitFor();
    assert.equal(await balance(src,codes[0]),sourceBeforeInvoice);
    assert.equal(await balance(dst,codes[0]),destinationBeforeInvoice);

    // Reproduce the first two ISDC/0025 preview lines in the disposable database.
    await db.collection('contact').updateOne({ _id: customerId },
      { $set: { priceList: 'ON Profit Sharing', profitSharingPercent: 25 } });
    await db.collection('barcodeLabel').updateMany(
      { barcodeNo: { $in: [codes[0], extraBarcode] }, currentLocationId: src },
      { $set: { finalNet: 8820, offerPrice: 14301 } });
    await page.goto(base+'salesinvoice/add',{timeout:120000});
    await page.getByRole('button',{name:'Import DC',exact:true}).click();
    const picker = page.getByRole('dialog');
    await picker.getByPlaceholder('DC, barcode or item code').fill(extraBarcode);
    await picker.getByRole('checkbox',{name:'Select '+created.dcNo}).check();
    await picker.getByRole('button',{name:'Import',exact:true}).click();
    await page.getByText(created.dcNo,{exact:true}).and(page.locator('strong')).waitFor();
    assert.deepEqual(await page.getByRole('columnheader').allTextContents(),
      ['Sl', 'Barcode', 'Item', 'HSN', 'UOM', 'Qty', 'Rate', 'Disc %', 'GST %', 'Taxable',
        'IGST', 'CGST', 'SGST', 'Net', 'Remarks', 'Image']);
    assert.equal(await page.getByText(/Profit Shar/i).count(), 0);
    const previewRow = page.getByRole('row').filter({ hasText: extraBarcode });
    assert.deepEqual((await previewRow.getByRole('cell').allTextContents()).slice(6, 14),
      ['10020.00', '0.00', '5%', '10020.00', '0.00', '250.50', '250.50', '10521.00']);
    await page.getByRole('button',{name:'Save draft'}).click();
    await page.getByText('Draft saved.',{exact:false}).waitFor();
    assert.equal(await balance(src,codes[0]),sourceBeforeInvoice);
    const posting = page.waitForResponse(r => r.url().endsWith('/api/is-sales-invoice') && r.request().method()==='POST');
    await page.getByRole('button',{name:'Post Sales Invoice'}).click();
    const posted = await posting;
    assert.ok(posted.ok(),await posted.text());
    assert.ok(await balance(dst,codes[0]) > destinationBeforeInvoice);
    const { id: invoiceId } = await posted.json();
    const issuedInvoice = await db.collection('storesalesinvoice').findOne({ _id: new mongoose.Types.ObjectId(invoiceId) });
    assert.equal(issuedInvoice.profitSharingPercent, 25);
    assert.equal(issuedInvoice.profitShareAmount, 2400);
    assert.deepEqual([issuedInvoice.taxableValue, issuedInvoice.cgstTotal, issuedInvoice.sgstTotal, issuedInvoice.netValue],
      [20040, 501, 501, 21042]);
    assert.equal(await db.collection('stockmovement').countDocuments({ refId: issuedInvoice._id }), 4);
    const journal = await db.collection('journalentry').findOne({ sourceRefId: issuedInvoice._id });
    assert.equal(journal.lines.find(line => line.narration === 'Customer Profit Sharing').credit, 2400);
    await page.waitForURL(base+'salesinvoice');
    assert.equal(await page.getByText(/Profit Shar|Share %/i).count(), 0);
    const invoiceList = page.getByRole('table').getByRole('row').filter({ hasText: created.dcNo });
    await invoiceList.getByTitle('View', { exact: true }).click();
    const invoiceView = page.getByRole('region',{ name:'View Interstore Sales Invoice' });
    const taxTable = invoiceView.getByRole('table',{name:'Tax Invoice items'});
    await taxTable.waitFor();
    assert.doesNotMatch(await invoiceView.innerText(), /Profit Shar|Share %/i);
    assert.equal(await taxTable.locator('tbody tr').count(),1);
    assert.equal(await taxTable.getByText('ITEM0',{exact:true}).count(),1);
    assert.equal(await taxTable.getByText(extraBarcode,{exact:true}).count(),0);
    await invoiceView.getByRole('button',{name:'View Barcode Details'}).click();
    await invoiceView.locator('summary').filter({hasText:'ITEM0'}).click();
    await invoiceView.getByText(extraBarcode,{exact:false}).waitFor();
    await invoiceView.getByRole('button',{name:'Close',exact:true}).click();
    await page.goto(base+'salesinvoice/print/'+invoiceId,{timeout:120000});
    await page.getByRole('table',{name:'Tax Invoice items'}).waitFor();
    assert.doesNotMatch(await page.locator('.print-doc').textContent(), /Profit Shar|Share %/i);
    await page.getByRole('button',{name:'Print',exact:true}).click();
    await page.locator('html[data-printed="true"]').waitFor();

    if (process.env.CHALLAN_TEST_PDF_DIR) {
      await page.pdf({ path: path.join(process.env.CHALLAN_TEST_PDF_DIR, 'interstore-invoice-test.pdf'), preferCSSPageSize: true });
      await testChallanSamplePdfs(page, base);
      const manyItems = Array.from({length:120}, (_, i) => ({ ...issuedInvoice.items[0], qty: 1, itemCode: 'LONG-ROW-'+(i+1), barcodeNo: 'PRIVATE-BARCODE-'+i }));
      const totals = applyStoreTotals(manyItems, {mode: issuedInvoice.gstMode});
      const inserted = await db.collection('storesalesinvoice').insertOne({
        ...issuedInvoice, ...totals, _id:id(), postingKey:crypto.randomUUID(), invoiceNo:'TEST-LONG-INVOICE',
      });
      await page.goto(base+'salesinvoice/print/'+inserted.insertedId,{timeout:120000});
      await page.getByRole('table',{name:'Tax Invoice items'}).getByText('LONG-ROW-120',{exact:true}).waitFor();
      await page.pdf({path:path.join(process.env.CHALLAN_TEST_PDF_DIR,'interstore-long-invoice-test.pdf'),preferCSSPageSize:true});
    }
    const consignment = await page.goto(origin+'/admin/transaction/intercompanysell/deliverychallan/add',{timeout:120000});
    assert.ok(consignment.ok());
    await page.getByText('Consignment Given',{exact:true}).last().waitFor();
    await page.getByText('Destination Stock Point',{exact:false}).last().waitFor();
    assert.equal(await page.getByText('Sales Term',{exact:true}).count(),0);
    await page.locator('#ic-destination-business').selectOption(String(other));
    await page.locator('#ic-destination-location').selectOption(String(third));
    await page.getByLabel('Destination Stock Point').selectOption(String(cp));
    const code = page.getByPlaceholder('Enter Item Code');
    await code.fill(codes[1]);
    await code.press('Enter');
    await page.getByText(codes[1],{exact:true}).filter({visible:true}).first().waitFor();
    const issued = page.waitForResponse(r => r.url().endsWith('/api/ic-delivery-challan') && r.request().method() === 'POST');
    await page.getByRole('button',{ name:'Submit',exact:true }).click();
    const dispatch = await issued;
    assert.ok(dispatch.ok(),await dispatch.text());
    const dispatched = await dispatch.json();
    await page.waitForURL('**/deliverychallan/print/' + dispatched.id);
    const recipient = await browser.newContext();
    await recipient.addCookies([{ name: COOKIE, value: signSession(user), url: origin }]);
    await recipient.addInitScript(({ b, l }) => {
      localStorage.setItem('orbit.business',b);
      localStorage.setItem('orbit.location.'+b,l);
    }, { b: String(other), l: String(third) });
    const receiptPage = await recipient.newPage();
    await receiptPage.goto(origin+'/admin/transaction/intercompanysell/receivedeliverychallan',{timeout:120000});
    const approved = receiptPage.waitForResponse(r=>r.url().endsWith('/api/ic-receive-delivery-challan') && r.request().method() === 'POST');
    await receiptPage.getByTitle('Approve challan '+dispatched.dcNo).click({timeout:45000});
    const received = await approved;
    assert.ok(received.ok(),await received.text());
    assert.equal(await balance(third,codes[1]),10);
    console.log('Browser checks passed for Inter Store DC creation, print, draft and posting, plus consignment dispatch and receipt.');

  } finally {
    if (browser) await browser.close();
    server.kill();
  }
}

async function testChallanSamplePdfs(page, base) {
  const reference = process.env.CHALLAN_TEST_REFERENCE_FIXTURE
    ? JSON.parse(await readFile(process.env.CHALLAN_TEST_REFERENCE_FIXTURE, 'utf8'))
    : null;
  const initialMovements = await db.collection('stockmovement').countDocuments();
  const initialJournals = await db.collection('journalentry').countDocuments();

  for (const size of [1, 5, 21, 56]) {
    const compareReference = size === 21 && reference?.doc.items.length === 21;
    const items = compareReference ? reference.doc.items : Array.from({ length: size }, (_, i) => ({
      barcodeNo: 'DC-SAMPLE-' + (i + 1),
      qty: i % 2 === 0 ? 1 : 2.25,
      uom: i % 2 === 0 ? 'PCS' : 'MTR',
      hsn: '500790',
      printDescription: i % 3 === 0 ? 'Barcode-specific woven silk with intricate butta detailing and extended fabric and cut length information retained in full.' : 'Printed fabric with a saved weave and cut description.',
    }));
    const reverseRoute = size === 56;
    let businessId = reverseRoute ? other : biz;
    let locationId = reverseRoute ? third : src;
    let toLocationId = reverseRoute ? src : dst;
    let sellerName = reverseRoute ? 'Consignment recipient' : 'Test seller';
    if (compareReference) {
      businessId = id();
      locationId = id();
      toLocationId = id();
      sellerName = reference.parties.seller.name;
      await db.collection('business').insertOne({ ...reference.parties.seller, _id: businessId });
      await db.collection('companylocation').insertMany([
        { ...reference.parties.source, _id: locationId, businessId },
        { ...reference.parties.destination, _id: toLocationId, businessId },
      ]);
    }
    const inserted = await db.collection('storedeliverychallan').insertOne({
      module: 'interStoreSell',
      ...(compareReference && reference.doc),
      businessId, locationId, toLocationId,
      toLocationName: reverseRoute ? 'Source Shop' : 'Destination Shop',
      ...(size === 5 && { referenceNo: 'TEST-REFERENCE' }),
      dcNo: compareReference ? reference.doc.dcNo : 'TEST-PDF-' + size,
      dcDate: new Date(compareReference ? reference.doc.dcDate : now),
      finYear: scope.finYear,
      items,
    });
    await page.goto(base + 'deliverychallan/print/' + inserted.insertedId, { timeout: 120000 });
    const table = page.getByRole('table', { name: 'Printable Delivery Challan items' });
    await table.waitFor();
    const printedBarcodes = await table.locator('tbody td:nth-child(2)').allTextContents();
    assert.deepEqual(printedBarcodes, items.map(line => line.barcodeNo));
    assert.match(await page.getByText('Reference No.', { exact: false }).first().innerText(),
      size === 5 ? /TEST-REFERENCE/ : /^Reference No\. : *$/);
    assert.equal(await page.getByText('For ' + sellerName, { exact: true }).filter({ visible: true }).count(), 1);
    await page.pdf({ path: path.join(process.env.CHALLAN_TEST_PDF_DIR, 'interstore-challan-' + size + '-test.pdf'), preferCSSPageSize: true });
  }
  assert.equal(await db.collection('stockmovement').countDocuments(), initialMovements);
  assert.equal(await db.collection('journalentry').countDocuments(), initialJournals);
  console.log('Exported 1, 5, 21 and 56-row challan PDFs. Stock and journal counts matched before and after printing.');
}

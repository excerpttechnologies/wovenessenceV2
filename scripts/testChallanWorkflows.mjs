/* Run with node --import ./scripts/aliasRegister.mjs against a fresh local test replica. */
import mongoose from 'mongoose';
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { applyStoreTotals } from '../lib/storeSell.js';
import { setTimeout as delay } from 'node:timers/promises';
const uri = process.env.CHALLAN_TEST_URI;
if (!/^mongodb:\/\/127\.0\.0\.1:\d+\/challan_test\?replicaSet=/.test(uri || '')) throw new Error('Local challan_test replica required.');
process.env.MONGODB_URI = uri;
const id = () => new mongoose.Types.ObjectId();
const user = { id: String(id()), role: 'Super Admin', name: 'Workflow test' };
globalThis.challanTestUser = user;
registerHooks({ resolve(spec, ctx, next) {
  if (spec === '@/lib/session') return { shortCircuit: true, url: 'data:text/javascript,export async function requireSession(){return globalThis.challanTestUser}' };
  return next(spec, ctx);
} });
const { storeInvoiceAcknowledgement } = await import('../lib/storeDocumentView.js');
const barcodeLookup = await import('../app/api/is-delivery-challan/item-lookup/route.js');
const dc = await import('../app/api/is-delivery-challan/route.js');
const detail = await import('../app/api/is-delivery-challan/[id]/route.js');
const si = await import('../app/api/is-sales-invoice/route.js');
const reversal = await import('../app/api/is-sales-invoice/[id]/route.js');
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
async function balance(loc, code) {
  const rows = await db.collection('barcodeLabel').find({ currentLocationId: loc, barcodeNo: code, status: 'IN_STOCK' }).toArray();
  return rows.reduce((sum,r) => sum + r.qtyNum,0);
}
try {
  await db.collection('business').insertMany([{_id:biz,name:'Test seller'},{_id:other,name:'Consignment recipient'}]);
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
  assert.equal(lookup.found.unitRate, 100);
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
  assert.equal(persisted.cgstTotal+persisted.sgstTotal,23.75);
  assert.equal(persisted.items[0].rsp,175);
  assert.equal(persisted.items[0].unitRate,100);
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
  if (process.env.CHALLAN_BROWSER_MODULE) {
    await browserWorkflow();
  }

} finally { await mongoose.disconnect(); }

async function browserWorkflow() {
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
    await page.goto(base+'salesinvoice/add',{timeout:120000});
    await page.getByRole('button',{name:'Import DC',exact:true}).click();
    const picker = page.getByRole('dialog');
    await picker.getByPlaceholder('DC, barcode or item code').fill(extraBarcode);
    await picker.getByRole('checkbox',{name:'Select '+created.dcNo}).check();
    await picker.getByRole('button',{name:'Import',exact:true}).click();
    await page.getByText(created.dcNo,{exact:true}).and(page.locator('strong')).waitFor();
    await page.getByRole('button',{name:'Save draft'}).click();
    await page.getByText('Draft saved.',{exact:false}).waitFor();
    assert.equal(await balance(src,codes[0]),sourceBeforeInvoice);
    const posting = page.waitForResponse(r => r.url().endsWith('/api/is-sales-invoice') && r.request().method()==='POST');
    await page.getByRole('button',{name:'Post Sales Invoice'}).click();
    const posted = await posting;
    assert.ok(posted.ok(),await posted.text());
    assert.ok(await balance(dst,codes[0]) > destinationBeforeInvoice);
    const { id: invoiceId } = await posted.json();
    await page.waitForURL(base+'salesinvoice');
    const invoiceList = page.getByRole('table').getByRole('row').filter({ hasText: created.dcNo });
    await invoiceList.getByTitle('View', { exact: true }).click();
    const invoiceView = page.getByRole('region',{ name:'View Interstore Sales Invoice' });
    const taxTable = invoiceView.getByRole('table',{name:'Tax Invoice items'});
    await taxTable.waitFor();
    assert.equal(await taxTable.locator('tbody tr').count(),1);
    assert.equal(await taxTable.getByText('ITEM0',{exact:true}).count(),1);
    assert.equal(await taxTable.getByText(extraBarcode,{exact:true}).count(),0);
    await invoiceView.getByRole('button',{name:'View Barcode Details'}).click();
    await invoiceView.locator('summary').filter({hasText:'ITEM0'}).click();
    await invoiceView.getByText(extraBarcode,{exact:false}).waitFor();
    await invoiceView.getByRole('button',{name:'Close',exact:true}).click();
    await page.goto(base+'salesinvoice/print/'+invoiceId,{timeout:120000});
    await page.getByRole('table',{name:'Tax Invoice items'}).waitFor();
    await page.getByRole('button',{name:'Print',exact:true}).click();
    await page.locator('html[data-printed="true"]').waitFor();

    if (process.env.CHALLAN_TEST_PDF_DIR) {
      await testChallanSamplePdfs(page, base);
      const issuedInvoice = await db.collection('storesalesinvoice').findOne({ _id: new mongoose.Types.ObjectId(invoiceId) });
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

/* Run with node --import ./scripts/aliasRegister.mjs against a fresh local test replica. */
import mongoose from 'mongoose';
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
import { spawn } from 'node:child_process';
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
  await db.collection('companylocation').insertMany([[src,biz],[dst,biz],[third,other]].map(([l,b]) => ({_id:l,businessId:b,name:l.equals(src)?'Source Shop':l.equals(dst)?'Destination Shop':'Consignment Shop'})));
  await db.collection('stockpoint').insertMany([[sp,src,biz],[dp,dst,biz],[cp,third,other]].map(([p,l,b])=>({_id:p,businessId:b,locationId:l,status:'Active',stockPoint:'Point '+String(l)})));
  await db.collection('barcodeLabel').insertMany(codes.map((code,i)=>({barcodeNo:code,itemCode:'ITEM'+i,businessId:String(biz),locationId:String(src),
    currentLocationId:src,currentBusinessId:biz,currentStockPointId:sp,status:'IN_STOCK',qtyNum:10,qty:'10',retailPrice:100,hsn:'1234',uomType:i?'MTR':'PCS'})));
  const tax = id();
  await db.collection('tax').insertOne({ _id: tax, businessId: biz, status: 'Active', cgst: 2.5, sgst: 2.5, igst: 5 });
  await db.collection('hsn').insertOne({ businessId: biz, code: '1234', status: 'Active', taxSlabs: [{ gstTaxNameId: tax }] });
  const items = codes.map((barcodeNo,i)=>({barcodeNo,itemCode:'ITEM'+i,qty:i?2.75:2,unitRate:100}));
  const payload = {...scope,data:{stockPointId:sp,toStockPointId:dp,toLocationId:dst,dcDate:now,items}};
  const {id:dcId}=await call(dc.POST,payload);
  const read = async () => (await call(detail.GET,null,dcId)).doc;
  const doc = await read();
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
    const saved = page.waitForResponse(r => r.url().endsWith('/api/is-delivery-challan') && r.request().method() === 'POST');
    await page.getByRole('button', {name:'Save',exact:true}).click();
    const response = await saved;
    assert.ok(response.ok(),await response.text());
    const created = await response.json();
    await page.waitForURL(base+'deliverychallan');
    const sourceBeforeInvoice = await balance(src,codes[0]);
    const destinationBeforeInvoice = await balance(dst,codes[0]);
    await page.goto(base+'deliverychallan/print/'+created.id,{ timeout:120000 });
    await page.getByRole('button',{name:'Print',exact:true}).click();
    await page.locator('html[data-printed="true"]').waitFor();
    assert.equal(await balance(src,codes[0]),sourceBeforeInvoice);
    assert.equal(await balance(dst,codes[0]),destinationBeforeInvoice);
    await page.goto(base+'salesinvoice/add',{timeout:120000});
    await page.getByRole('button',{name:'Import DC',exact:true}).click();
    await page.getByRole('dialog').getByRole('button',{name:'Import',exact:true}).click();
    await page.getByText(created.dcNo,{exact:true}).and(page.locator('strong')).waitFor();
    await page.getByRole('button',{name:'Save draft'}).click();
    await page.getByText('Draft saved.',{exact:false}).waitFor();
    assert.equal(await balance(src,codes[0]),sourceBeforeInvoice);
    const posting = page.waitForResponse(r => r.url().endsWith('/api/is-sales-invoice') && r.request().method()==='POST');
    await page.getByRole('button',{name:'Post Sales Invoice'}).click();
    const posted = await posting;
    assert.ok(posted.ok(),await posted.text());
    assert.ok(await balance(dst,codes[0]) > destinationBeforeInvoice);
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

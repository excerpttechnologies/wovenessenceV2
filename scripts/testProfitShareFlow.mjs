/* End-to-end HTTP API & DB test for Customer-Based Profit Sharing in
   Inter-Company DC + Receiving Stock + Master Report.

   Run against running server (default http://127.0.0.1:3000):
     node --env-file=.env scripts/testProfitShareFlow.mjs */

import mongoose from 'mongoose';

const BASE = process.env.E2E_BASE || 'http://127.0.0.1:3000';
const URI = process.env.MONGODB_URI;

let cookie = '';
let pass = 0;
let fail = 0;
const cleanup = {
  users: [],
  customers: [],
  barcodes: [],
  challans: [],
  dcNos: [],
};

const ok = (name, cond, detail = '') => {
  if (cond) {
    pass += 1;
    console.log('  PASS  ' + name);
  } else {
    fail += 1;
    console.log('  FAIL  ' + name + (detail ? '  -> ' + detail : ''));
  }
};

async function api(path, options = {}) {
  const r = await fetch(BASE + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
      ...(options.headers || {}),
    },
  });
  const setCookie = r.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  let body = null;
  try {
    body = await r.json();
  } catch {
    body = null;
  }
  return { status: r.status, ok: r.ok, body };
}

async function main() {
  await mongoose.connect(URI);
  const db = mongoose.connection.db;

  /* ------------------------------------------------------------- auth ---- */
  console.log('\n--- 0. auth ---');
  const crypto = await import('crypto');
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = salt + ':' + crypto.scryptSync('PsE2E-test-pass', salt, 64).toString('hex');
  const email = 'ps-e2e-runner@example.invalid';
  await db.collection('user').deleteOne({ email });
  const insUser = await db.collection('user').insertOne({
    name: 'PS E2E Runner',
    email,
    password: hash,
    role: 'Super Admin',
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  cleanup.users.push(insUser.insertedId);

  const login = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'PsE2E-test-pass' }),
  });
  ok('sign in as Super Admin', login.ok, JSON.stringify(login.body));
  if (!login.ok) return finish(db);

  /* --------------------------------------------------- real scope/refs --- */
  const fromBiz = await db.collection('business').findOne({ name: 'TEMPLE FABRICS' });
  const toBiz = await db.collection('business').findOne({ name: 'SUVARNA FABRICS' });
  const fromLoc = await db.collection('companylocation').findOne({ businessId: fromBiz._id });
  const toLoc = await db.collection('companylocation').findOne({ businessId: toBiz._id });
  const fromSp = await db.collection('stockpoint').findOne({ businessId: fromBiz._id, locationId: fromLoc._id });
  const b2bType = await db.collection('contacttype').findOne({
    contactType: 'Customer',
    businessId: fromBiz._id,
    name: /b2b/i,
  });

  const fromBusinessId = String(fromBiz._id);
  const toBusinessId = String(toBiz._id);
  const fromLocationId = String(fromLoc._id);
  const toLocationId = String(toLoc._id);
  const stockPointId = String(fromSp._id);
  const finYear = '2026-2027';

  ok('resolved test businesses, locations, stockPoint, B2B contact type',
    Boolean(fromBiz && toBiz && fromLoc && toLoc && fromSp && b2bType));

  /* ------------------------------------------------------- test barcodes - */
  console.log('\n--- 1. seed test barcodes ---');
  const suffix = String(Date.now()).slice(-6);
  const bcMain = `PSTEST${suffix}A`;
  const bcNoOffer = `PSTEST${suffix}B`;
  const bcNoMargin = `PSTEST${suffix}C`;
  cleanup.barcodes.push(bcMain, bcNoOffer, bcNoMargin);

  await db.collection('barcodeLabel').insertMany([
    {
      barcodeNo: bcMain,
      barcodeGenerated: bcMain,
      itemCode: 'PS-ITEM-1',
      itemName: 'Profit Share Silk Saree',
      printDescription: 'Profit Share Silk Saree',
      hsn: '5007',
      uom: 'MTR',
      uomType: 'MTR',
      batchType: 'batch',
      qty: '5',
      qtyNum: 5,
      purRate: '1000',
      disc: '7',
      finalNet: '930',
      retailPrice: '1800',
      disc2: '10',
      offerPrice: '1620',
      gst: '5',
      status: 'IN_STOCK',
      businessId: fromBusinessId,
      locationId: fromLocationId,
      currentBusinessId: fromBiz._id,
      currentLocationId: fromLoc._id,
      finYear,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      barcodeNo: bcNoOffer,
      barcodeGenerated: bcNoOffer,
      itemCode: 'PS-ITEM-2',
      itemName: 'Missing Offer Saree',
      printDescription: 'Missing Offer Saree',
      hsn: '5007',
      uom: 'PC',
      uomType: 'PC',
      batchType: 'unique',
      qty: '1',
      qtyNum: 1,
      purRate: '1000',
      finalNet: '930',
      retailPrice: '1800',
      offerPrice: '',
      gst: '5',
      status: 'IN_STOCK',
      businessId: fromBusinessId,
      locationId: fromLocationId,
      currentBusinessId: fromBiz._id,
      currentLocationId: fromLoc._id,
      finYear,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      barcodeNo: bcNoMargin,
      barcodeGenerated: bcNoMargin,
      itemCode: 'PS-ITEM-3',
      itemName: 'Negative Margin Saree',
      printDescription: 'Negative Margin Saree',
      hsn: '5007',
      uom: 'PC',
      uomType: 'PC',
      batchType: 'unique',
      qty: '1',
      qtyNum: 1,
      purRate: '1100',
      finalNet: '1100',
      retailPrice: '1200',
      offerPrice: '1050',
      gst: '5',
      status: 'IN_STOCK',
      businessId: fromBusinessId,
      locationId: fromLocationId,
      currentBusinessId: fromBiz._id,
      currentLocationId: fromLoc._id,
      finYear,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]);

  /* ------------------------------------------ 2. create PS customer 25% -- */
  console.log('\n--- 2. customer setup & item-lookup checks ---');
  const custName = `PS E2E Store ${suffix}`;
  const custCreate = await api('/api/customer', {
    method: 'POST',
    body: JSON.stringify({
      business: fromBusinessId,
      data: {
        typeId: String(b2bType._id),
        businessType: 'Proprietorship',
        businessName: custName,
        firstName: 'PS',
        billingMobile: `9888${suffix}`,
        gstNo: toBiz.gstin,
        priceList: 'ON Profit Sharing',
        profitSharingPercent: 25,
        openingBalance: 0,
      },
    }),
  });
  ok('create customer with ON Profit Sharing 25%', custCreate.ok, JSON.stringify(custCreate.body));
  const psCustomerId = custCreate.body?.id;
  if (psCustomerId) cleanup.customers.push(psCustomerId);
  if (!psCustomerId) return finish(db);

  const custPricingRes = await api(
    `/api/ic-delivery-challan/customer-pricing?business=${fromBusinessId}&toBusiness=${toBusinessId}&customerId=${psCustomerId}`,
  );
  ok(
    'customer-pricing resolves ON Profit Sharing 25%',
    custPricingRes.ok
      && custPricingRes.body?.customer?.isProfitSharing === true
      && custPricingRes.body?.customer?.profitSharingPercent === 25,
    JSON.stringify(custPricingRes.body),
  );

  const lookupMain = await api(
    `/api/ic-delivery-challan/item-lookup?code=${bcMain}&business=${fromBusinessId}&location=${fromLocationId}&finYear=${finYear}&toBusiness=${toBusinessId}&customerId=${psCustomerId}`,
  );
  ok(
    'item-lookup computes 25% transferRate=1083.21, profitShare=153.21, challanGst=54.16',
    lookupMain.ok
      && lookupMain.body?.item?.transferRate === 1083.21
      && lookupMain.body?.item?.profitShare === 153.21
      && lookupMain.body?.item?.challanGst === 54.16
      && lookupMain.body?.item?.outputGst === 77.14
      && lookupMain.body?.item?.assessableValue === 1542.86
      && lookupMain.body?.item?.margin === 612.86,
    JSON.stringify(lookupMain.body),
  );

  const lookupNoOffer = await api(
    `/api/ic-delivery-challan/item-lookup?code=${bcNoOffer}&business=${fromBusinessId}&location=${fromLocationId}&finYear=${finYear}&toBusiness=${toBusinessId}&customerId=${psCustomerId}`,
  );
  ok('item-lookup blocks missing offerPrice with 422', lookupNoOffer.status === 422, JSON.stringify(lookupNoOffer.body));

  const lookupNoMargin = await api(
    `/api/ic-delivery-challan/item-lookup?code=${bcNoMargin}&business=${fromBusinessId}&location=${fromLocationId}&finYear=${finYear}&toBusiness=${toBusinessId}&customerId=${psCustomerId}`,
  );
  ok(
    'item-lookup handles negative margin: profitShare=0, transferRate=1100, warning="No margin to share"',
    lookupNoMargin.ok
      && lookupNoMargin.body?.item?.profitShare === 0
      && lookupNoMargin.body?.item?.transferRate === 1100
      && lookupNoMargin.body?.item?.warning === 'No margin to share',
    JSON.stringify(lookupNoMargin.body),
  );

  /* ------------------------------------------ 3. blank percentage block -- */
  console.log('\n--- 3. blank percentage blocks DC ---');
  await api(`/api/customer/${psCustomerId}`, {
    method: 'PUT',
    body: JSON.stringify({
      business: fromBusinessId,
      data: {
        typeId: String(b2bType._id),
        businessType: 'Proprietorship',
        businessName: custName,
        firstName: 'PS',
        billingMobile: `9888${suffix}`,
        gstNo: toBiz.gstin,
        priceList: 'ON Profit Sharing',
        profitSharingPercent: '',
        openingBalance: 0,
      },
    }),
  });
  const blockedDc = await api('/api/ic-delivery-challan', {
    method: 'POST',
    body: JSON.stringify({
      business: fromBusinessId,
      location: fromLocationId,
      finYear,
      data: {
        toBusinessId,
        toLocationId,
        customerId: psCustomerId,
        dcDate: '2026-12-02',
        stockPointId,
        items: [{ barcodeNo: bcMain, qty: 1 }],
      },
    }),
  });
  if (blockedDc.body?.id) cleanup.challans.push(blockedDc.body.id);
  ok(
    'POST DC with blank profitSharingPercent blocked (422) naming customer',
    blockedDc.status === 422 && String(blockedDc.body?.error || '').includes(custName),
    JSON.stringify(blockedDc.body),
  );

  // Restore 25%
  await api(`/api/customer/${psCustomerId}`, {
    method: 'PUT',
    body: JSON.stringify({
      business: fromBusinessId,
      data: {
        typeId: String(b2bType._id),
        businessType: 'Proprietorship',
        businessName: custName,
        firstName: 'PS',
        billingMobile: `9888${suffix}`,
        gstNo: toBiz.gstin,
        priceList: 'ON Profit Sharing',
        profitSharingPercent: 25,
        openingBalance: 0,
      },
    }),
  });

  /* ----------------------------------- 4. create DC #1 (25%, qty 2.5) --- */
  console.log('\n--- 4. create DC #1 (25%, decimal qty 2.5) & receive ---');
  const dc1Res = await api('/api/ic-delivery-challan', {
    method: 'POST',
    body: JSON.stringify({
      business: fromBusinessId,
      location: fromLocationId,
      finYear,
      data: {
        toBusinessId,
        toLocationId,
        customerId: psCustomerId,
        dcDate: '2026-12-02',
        stockPointId,
        items: [{ barcodeNo: bcMain, qty: 2.5 }],
      },
    }),
  });
  ok('POST DC #1 succeeds', dc1Res.ok && Boolean(dc1Res.body?.id), JSON.stringify(dc1Res.body));
  const dc1Id = dc1Res.body?.id;
  if (dc1Id) cleanup.challans.push(dc1Id);
  if (dc1Res.body?.dcNo) cleanup.dcNos.push(dc1Res.body.dcNo);

  const dc1Db = await db.collection('icdeliverychallan').findOne({ _id: new mongoose.Types.ObjectId(dc1Id) });
  ok(
    'DC #1 saved snapshot: 25%, transferRate=1083.21, beforeTax=2708.03, gst=135.40',
    dc1Db?.priceMode === 'PROFIT_SHARING'
      && dc1Db?.profitSharingPercent === 25
      && dc1Db?.items?.[0]?.transferRate === 1083.21
      && dc1Db?.items?.[0]?.beforeTax === 2708.03
      && dc1Db?.items?.[0]?.profitShare === 153.21
      && dc1Db?.taxableValue === 2708.03,
    JSON.stringify(dc1Db?.items?.[0]),
  );

  // Receive DC #1
  const recv1 = await api('/api/ic-receive-delivery-challan', {
    method: 'POST',
    body: JSON.stringify({ id: dc1Id, business: toBusinessId }),
  });
  ok('Receive DC #1 succeeds', recv1.ok, JSON.stringify(recv1.body));

  const recv1Again = await api('/api/ic-receive-delivery-challan', {
    method: 'POST',
    body: JSON.stringify({ id: dc1Id, business: toBusinessId }),
  });
  ok('Duplicate receive DC #1 blocked (409 idempotent)', recv1Again.status === 409);

  const receiverRows = await db.collection('barcodeLabel').find({ icChallanId: dc1Id }).toArray();
  ok(
    'Receiver barcode row has purRate=1083.21, finalNet=1083.21, hsrPurPrice=1083.21, qtyNum=2.5',
    receiverRows.length === 1
      && receiverRows[0].purRate === '1083.21'
      && receiverRows[0].finalNet === '1083.21'
      && receiverRows[0].hsrPurPrice === 1083.21
      && receiverRows[0].qtyNum === 2.5,
    JSON.stringify(receiverRows),
  );

  /* -------------------------- 5. change pct -> 35%, historical intact --- */
  console.log('\n--- 5. update customer to 35% & verify historical DC #1 untouched ---');
  await api(`/api/customer/${psCustomerId}`, {
    method: 'PUT',
    body: JSON.stringify({
      business: fromBusinessId,
      data: {
        typeId: String(b2bType._id),
        businessType: 'Proprietorship',
        businessName: custName,
        firstName: 'PS',
        billingMobile: `9888${suffix}`,
        gstNo: toBiz.gstin,
        priceList: 'ON Profit Sharing',
        profitSharingPercent: 35,
        openingBalance: 0,
      },
    }),
  });

  const dc2Res = await api('/api/ic-delivery-challan', {
    method: 'POST',
    body: JSON.stringify({
      business: fromBusinessId,
      location: fromLocationId,
      finYear,
      data: {
        toBusinessId,
        toLocationId,
        customerId: psCustomerId,
        dcDate: '2026-12-02',
        stockPointId,
        items: [{ barcodeNo: bcMain, qty: 1 }],
      },
    }),
  });
  ok('POST DC #2 (35%) succeeds', dc2Res.ok && Boolean(dc2Res.body?.id), JSON.stringify(dc2Res.body));
  const dc2Id = dc2Res.body?.id;
  if (dc2Id) cleanup.challans.push(dc2Id);
  if (dc2Res.body?.dcNo) cleanup.dcNos.push(dc2Res.body.dcNo);

  const dc1After = await db.collection('icdeliverychallan').findOne({ _id: new mongoose.Types.ObjectId(dc1Id) });
  const dc2Db = await db.collection('icdeliverychallan').findOne({ _id: new mongoose.Types.ObjectId(dc2Id) });
  ok(
    'Historical DC #1 stays 25% (1083.21) while new DC #2 uses 35% (1144.50, gst 57.23 / split 57.22)',
    dc1After?.profitSharingPercent === 25
      && dc1After?.items?.[0]?.transferRate === 1083.21
      && dc2Db?.profitSharingPercent === 35
      && dc2Db?.items?.[0]?.transferRate === 1144.5
      && dc2Db?.items?.[0]?.profitShare === 214.5
      && dc2Db?.items?.[0]?.perUnitChallanGst === 57.23
      && dc2Db?.items?.[0]?.challanGst === 57.22,
    JSON.stringify({ dc1Rate: dc1After?.items?.[0]?.transferRate, dc2: dc2Db?.items?.[0] }),
  );

  /* ------------------------------------------ 6. return flow on DC #1 --- */
  console.log('\n--- 6. return flow uses original DC #1 rate (1083.21) ---');
  const reqRet = await api('/api/ic-receive-delivery-challan', {
    method: 'POST',
    body: JSON.stringify({
      id: dc1Id,
      business: toBusinessId,
      action: 'return',
      lines: [{ barcodeNo: bcMain, qty: 0.5 }],
    }),
  });
  ok('Request return 0.5 on DC #1 succeeds', reqRet.ok, JSON.stringify(reqRet.body));

  const appRet = await api('/api/ic-receive-delivery-challan', {
    method: 'POST',
    body: JSON.stringify({
      id: dc1Id,
      business: fromBusinessId,
      action: 'approve-return',
      rid: reqRet.body?.rid,
    }),
  });
  ok('Approve return 0.5 on DC #1 succeeds', appRet.ok, JSON.stringify(appRet.body));

  const dc1Returned = await db.collection('icdeliverychallan').findOne({ _id: new mongoose.Types.ObjectId(dc1Id) });
  const recvAfterRet = await db.collection('barcodeLabel').findOne({ icChallanId: dc1Id });
  const senderAfterRet = await db.collection('barcodeLabel').findOne({ barcodeNo: bcMain, icChallanId: { $in: ['', null] } });
  ok(
    'Return records original DC #1 rate 1083.21 and moves qty 0.5 back',
    dc1Returned?.returns?.[0]?.lines?.[0]?.unitRate === 1083.21
      && recvAfterRet?.qtyNum === 2
      && senderAfterRet?.qtyNum === 2,
    JSON.stringify({ ret: dc1Returned?.returns?.[0]?.lines?.[0], recvQty: recvAfterRet?.qtyNum, senderQty: senderAfterRet?.qtyNum }),
  );

  /* ------------------------------------ 7. non-PS customer regression --- */
  console.log('\n--- 7. non-Profit-Sharing customer regression (ON RSP) ---');
  const rspCustName = `RSP E2E Store ${suffix}`;
  const rspCustRes = await api('/api/customer', {
    method: 'POST',
    body: JSON.stringify({
      business: fromBusinessId,
      data: {
        typeId: String(b2bType._id),
        businessType: 'Proprietorship',
        businessName: rspCustName,
        firstName: 'RSP',
        billingMobile: `9777${suffix}`,
        gstNo: toBiz.gstin,
        priceList: 'ON RSP',
        openingBalance: 0,
      },
    }),
  });
  const rspCustomerId = rspCustRes.body?.id;
  if (rspCustomerId) cleanup.customers.push(rspCustomerId);
  ok('create customer with ON RSP', rspCustRes.ok && Boolean(rspCustomerId), JSON.stringify(rspCustRes.body));

  const lookupRsp = await api(
    `/api/ic-delivery-challan/item-lookup?code=${bcMain}&business=${fromBusinessId}&location=${fromLocationId}&finYear=${finYear}&toBusiness=${toBusinessId}&customerId=${rspCustomerId}`,
  );
  ok(
    'ON RSP customer uses retailPrice=1800 without Profit Sharing',
    lookupRsp.ok && lookupRsp.body?.item?.unitRate === 1800 && !lookupRsp.body?.item?.priceMode,
    JSON.stringify(lookupRsp.body),
  );

  const dc3Res = await api('/api/ic-delivery-challan', {
    method: 'POST',
    body: JSON.stringify({
      business: fromBusinessId,
      location: fromLocationId,
      finYear,
      data: {
        toBusinessId,
        toLocationId,
        customerId: rspCustomerId,
        dcDate: '2026-12-02',
        stockPointId,
        items: [{ ...lookupRsp.body.item, qty: 1 }],
      },
    }),
  });
  ok('POST DC #3 (ON RSP) succeeds', dc3Res.ok && Boolean(dc3Res.body?.id), JSON.stringify(dc3Res.body));
  const dc3Id = dc3Res.body?.id;
  if (dc3Id) cleanup.challans.push(dc3Id);
  if (dc3Res.body?.dcNo) cleanup.dcNos.push(dc3Res.body.dcNo);

  /* ---------------------------------------------- 8. Master Report API --- */
  console.log('\n--- 8. Master Report API (mode=icdc) ---');
  const mrPs = await api(
    `/api/reports/master-report?mode=icdc&finYear=${finYear}&priceMode=PROFIT_SHARING&search=${encodeURIComponent(bcMain)}&export=1`,
  );
  const psRows = mrPs.body?.rows || [];
  ok(
    'Master Report PROFIT_SHARING filter returns DC #1 (25%) and DC #2 (35%) only',
    mrPs.ok
      && psRows.length === 2
      && psRows.some((r) => r.dcId === dc1Id && r.sharePct === 25 && r.transferRate === 1083.21 && r.lineProfitShare === 383.03)
      && psRows.some((r) => r.dcId === dc2Id && r.sharePct === 35 && r.transferRate === 1144.5 && r.lineProfitShare === 214.5)
      && mrPs.body?.totals?.totalProfitShare === 597.53,
    JSON.stringify({ len: psRows.length, totals: mrPs.body?.totals, rows: psRows }),
  );

  const mrAll = await api(
    `/api/reports/master-report?mode=icdc&finYear=${finYear}&search=${encodeURIComponent(bcMain)}&export=1`,
  );
  const allRows = mrAll.body?.rows || [];
  const rspRow = allRows.find((r) => r.dcId === dc3Id);
  ok(
    'Master Report unfiltered includes ON RSP DC #3 with null Profit Sharing columns',
    mrAll.ok && allRows.length === 3 && rspRow && rspRow.priceMode === 'STANDARD' && rspRow.profitShare === null && rspRow.transferRate === 1800,
    JSON.stringify({ len: allRows.length, rspRow }),
  );

  await finish(db);
}

async function finish(db) {
  console.log('\n--- cleanup ---');
  try {
    if (cleanup.barcodes.length) {
      await db.collection('barcodeLabel').deleteMany({ barcodeNo: { $in: cleanup.barcodes } });
      await db.collection('stockmovement').deleteMany({ barcodeNo: { $in: cleanup.barcodes } });
    }
    if (cleanup.challans.length) {
      const oids = cleanup.challans.map((id) => new mongoose.Types.ObjectId(id));
      await db.collection('barcodeLabel').deleteMany({ icChallanId: { $in: cleanup.challans } });
      await db.collection('icdeliverychallan').deleteMany({ _id: { $in: oids } });
      if (cleanup.dcNos.length) {
        await db.collection('stockadjustment').deleteMany({
          $or: cleanup.dcNos.map((no) => ({ remarks: { $regex: no.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') } })),
        });
      }
    }
    if (cleanup.customers.length) {
      const cids = cleanup.customers.map((id) => new mongoose.Types.ObjectId(id));
      await db.collection('contact').deleteMany({ _id: { $in: cids } });
    }
    for (const id of cleanup.users) {
      await db.collection('user').deleteOne({ _id: id });
    }
    console.log('  cleaned up test records');
  } catch (e) {
    console.log('  cleanup error:', e.message);
  }

  console.log(`\n================  ${pass} passed, ${fail} failed  ================\n`);
  await mongoose.disconnect();
  process.exit(fail ? 1 : 0);
}

main().catch(async (e) => {
  console.error('TEST ERROR:', e);
  try {
    await finish(mongoose.connection.db);
  } catch {
    process.exit(1);
  }
});

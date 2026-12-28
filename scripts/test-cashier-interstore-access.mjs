import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MongoClient, ObjectId } from 'mongodb';
import { signSession } from '../lib/auth.js';
import {
  IS_DC_RETURN_SCREEN, IS_DELIVERY_CHALLAN_SCREEN, IS_PURCHASE_RETURN_SCREEN,
  IS_PURCHASES_SCREEN, IS_SALES_INVOICE_SCREEN, IS_SALES_RETURN_SCREEN, RECEIVED_DC_SCREEN,
} from '../lib/roles.js';

// Requires the fixture Next server and a replica set on these loopback ports.
const origin = 'http://127.0.0.1:31289';
const mongo = new MongoClient('mongodb://127.0.0.1:27189/cashier_access_regression?replicaSet=cashierAccessTest');
const db = mongo.db();
const id = () => new ObjectId();
const warehouse = { business: id(), location: id(), point: id() };
const admin = { _id: id(), role: 'Admin', name: 'Admin fixture', isActive: true };
const superAdmin = { _id: id(), role: 'Super Admin', name: 'Super Admin fixture', isActive: true };
const nonce = randomUUID().slice(0, 8);
const year = '2026-2027';
const validDate = new Date('2026-12-23T08:00:00Z');
const confidential = {
  purchaseRate: 98765, unitRate: 98765, beforeTax: 98765, netAmount: 98765, netValue: 98765,
  taxableValue: 98765, gstPct: 5, cgstTotal: 98765, sgstTotal: 98765,
  profitSharing: { profitShareAmount: 98765 }, purchaseRateCode: 'PRIVATE-COST-CODE',
};
const explicitGrants = ['read', 'create', 'update', 'delete', 'download', 'generateEinvoice', 'generateEwayBill'];
const screens = [
  IS_DC_RETURN_SCREEN, IS_DELIVERY_CHALLAN_SCREEN, RECEIVED_DC_SCREEN,
  IS_PURCHASE_RETURN_SCREEN, IS_PURCHASES_SCREEN, IS_SALES_RETURN_SCREEN, IS_SALES_INVOICE_SCREEN,
];

function scopeFor(store) {
  return { business: String(store.business), location: String(store.location), finYear: year };
}
async function api(user, path, { method = 'GET', body } = {}) {
  const response = await fetch(origin + '/api/' + path, {
    method,
    headers: {
      Cookie: 'orbit_session=' + signSession({ id: String(user._id), role: user.role }),
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json() };
}
function assertSafe(response) {
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.match(response.cache, /no-store/);
  const payload = JSON.stringify(response.body);
  for (const field of [...Object.keys(confidential), 'stockMoves', 'returnStockMoves', 'signedInvoice', 'purchaseReturnId', 'salesReturnId']) {
    assert.ok(!payload.includes('"' + field + '"'), payload);
  }
  assert.ok(!payload.includes('PRIVATE-COST-CODE'));
}

try {
  await mongo.connect();
  await db.collection('business').insertOne({ _id: warehouse.business, name: 'Warehouse fixture', isMainBranch: true, gstin: '29BBBBB0000B1Z5' });
  await db.collection('companylocation').insertOne({ _id: warehouse.location, name: 'Warehouse fixture', businessId: warehouse.business });
  await db.collection('stockpoint').insertOne({ _id: warehouse.point, businessId: warehouse.business, locationId: warehouse.location, stockPoint: 'Receiving' });
  const stores = [];
  for (const [index, name] of ['RRN', 'HSR', 'JNR', 'Suvarna'].entries()) {
    const store = { business: id(), location: id(), point: id(), rdc: id(), pr: id(), sr: id(), pi: id(), invoice: id(), dc: id(), label: id(), originLabel: id() };
    const user = { _id: id(), role: 'Cashier', name: name + ' Cashier fixture', isActive: true, businessId: store.business, locationIds: [store.location], email: name + '-' + nonce + '@example.test' };
    store.user = user;
    store.name = name;
    const grants = Object.fromEntries(screens.map(screen => [
      screen, name === 'Suvarna' && screen === IS_DC_RETURN_SCREEN
        ? explicitGrants.filter(action => action !== 'download') : explicitGrants,
    ]));
    await db.collection('business').insertOne({ _id: store.business, name: name + ' fixture', parentBusinessId: warehouse.business, gstin: '29AAAAA000' + index + 'A1Z5' });
    await db.collection('companylocation').insertOne({ _id: store.location, businessId: store.business, name: name + ' fixture', shortCode: name.slice(0, 3) });
    await db.collection('stockpoint').insertOne({ _id: store.point, businessId: store.business, locationId: store.location, stockPoint: 'Sales floor' });
    await db.collection('user').insertOne(user);
    await db.collection('rolepermission').insertOne({ businessId: store.business, role: 'Cashier', permissions: grants });
    const outbound = { businessId: store.business, locationId: store.location, toBusinessId: warehouse.business, toLocationId: warehouse.location };
    const inbound = { businessId: warehouse.business, locationId: warehouse.location, toBusinessId: store.business, toLocationId: store.location };
    const barcodeNo = 'RDC' + nonce.toUpperCase() + index;
    const line = {
      lineId: 'line-1', barcodeNo, itemCode: 'ITEM-A', itemName: 'Cotton fixture', printDescription: 'Cotton fixture',
      qty: 3, uom: 'MTR', uomType: 'MTR', hsn: '5208',
      challanId: store.dc, stockMoves: [{ barcodeId: store.originLabel, destinationId: store.label, qty: 3 }],
      ...confidential,
    };
    await db.collection('storedeliverychallan').insertMany([
      {
        _id: store.rdc, ...outbound, dcNo: 'RDC/' + nonce + '/' + index, dcDate: validDate, finYear: year,
        module: 'interStoreSell', dcType: 'return', returnDispatchMode: 'rdc', financialStatus: 'completed',
        receivingStatus: 'accepted', status: 'received', toLocationName: 'Warehouse fixture', totalQty: 1,
        salesReturnId: store.sr, purchaseReturnId: store.pr, salesReturnNo: 'TFJ/SR/26/0074', purchaseReturnNo: 'ISPR/0005',
        originalDcNos: ['DC/original'], items: [{ ...line, qty: 1, returnReason: 'Damaged item', remarks: 'Visible fixture note' }], ...confidential,
      },
      {
        _id: store.dc, ...inbound, stockPointId: warehouse.point, toStockPointId: store.point, dcNo: 'DC/original',
        module: 'interStoreSell', dcType: 'transfer', status: 'invoiced', receivingStatus: 'accepted', items: [line], ...confidential,
      },
    ]);
    await db.collection('storesalesreturn').insertMany([
      { _id: store.sr, ...inbound, returnNo: 'TFJ/SR/26/0074', sourceType: 'warehouseSalesReturn', returningLocationId: store.location, returnDeliveryChallanId: store.rdc, finYear: year, items: [line], ...confidential },
      { _id: store.pr, ...outbound, returnNo: 'ISPR/0005', sourceType: 'purchaseReturn', returnDeliveryChallanId: store.rdc, finYear: year, items: [line], ...confidential },
    ]);
    await db.collection('storesalesinvoice').insertOne({
      _id: store.invoice, ...inbound, invoiceNo: 'INV/fixture/' + index, module: 'interStoreSell', status: 'posted',
      receivingStatus: 'accepted', deliveryChallanIds: [store.dc], items: [line], ...confidential,
    });
    await db.collection('purchaseinvoice').insertOne({
      _id: store.pi, businessId: store.business, locationId: store.location, fromBusinessId: warehouse.business,
      fromLocationId: warehouse.location, sourceType: 'interStoreSell', status: 'accepted', purchaseInvoiceNo: 'PI/fixture/' + index,
      salesInvoiceId: store.invoice, deliveryChallanId: store.dc, deliveryChallanIds: [store.dc], items: [line], ...confidential,
    });
    await db.collection('barcodeLabel').insertOne({
      _id: store.label, barcodeNo, businessId: String(store.business), locationId: String(store.location),
      currentBusinessId: store.business, currentLocationId: store.location, currentStockPointId: store.point,
      qtyNum: 3, qty: '3', uom: 'MTR', uomType: 'MTR', status: 'IN_STOCK',
      sourceBarcodeId: String(store.originLabel), storeInvoiceId: String(store.invoice), storeChallanId: String(store.dc),
      storeReceiptState: 'accepted', itemCode: 'ITEM-A', purRate: '98765', retailPrice: '120',
    });
    store.barcode = barcodeNo;
    stores.push(store);
  }
  const [rrn, ...otherStores] = stores;
  await db.collection('user').insertMany([
    { ...admin, businessId: rrn.business, locationIds: [rrn.location], email: 'admin-' + nonce + '@example.test' }, superAdmin,
  ]);

  for (const store of stores) {
    const { user, rdc, sr, pr, pi, invoice } = store;
    const scope = scopeFor(store);
    const q = new URLSearchParams(scope);
    const permissions = await api(user, 'my-permissions?' + q);
    assert.equal(permissions.status, 200);
    assert.ok(permissions.body.screens[IS_DC_RETURN_SCREEN].includes('create'));
    for (const screen of [IS_PURCHASE_RETURN_SCREEN, IS_PURCHASES_SCREEN, IS_SALES_RETURN_SCREEN, IS_SALES_INVOICE_SCREEN]) {
      assert.ok(!permissions.body.screens[screen]?.length, screen);
    }
    for (const path of [
      'is-purchase-return?' + q, 'is-purchase-return/' + pr,
      'is-sales-return?' + q, 'is-sales-return/' + sr, 'is-sales-return/' + sr + '/einvoice',
      'is-sales-return/' + sr + '/ewaybill?pdf=1', 'is-sales-invoice/' + invoice,
      'is-purchases/' + pi, 'purchase-invoice/' + pi + '/print', 'files/fixture/return.pdf',
    ]) {
      const response = await api(user, path);
      assert.equal(response.status, 403, JSON.stringify({ path, ...response }));
      assert.match(response.cache, /no-store/);
      assert.ok(!JSON.stringify(response.body).includes('98765'));
    }
    for (const endpoint of ['/api/is-purchase-return', '/api/is-sales-return', '/api/is-purchases', '/api/is-sales-invoice']) {
      const exportResponse = await api(user, 'export/full', { method: 'POST', body: { endpoint, params: scope } });
      assert.equal(exportResponse.status, 403, endpoint);
      assert.match(exportResponse.cache, /no-store/);
    }
    const edit = await api(user, 'is-purchase-return/' + pr, { method: 'DELETE' });
    assert.equal(edit.status, 403);
    const list = await api(user, 'is-dc-return?' + q);
    assertSafe(list);
    const row = list.body.rows.find(row => row._id === String(rdc));
    assert.equal(row?.salesReturnNo, 'TFJ/SR/26/0074');
    assert.equal(row.purchaseReturnNo, 'ISPR/0005');
    const detail = await api(user, 'is-dc-return/' + rdc);
    assertSafe(detail);
    assert.deepEqual(detail.body.salesReturns, [{ returnNo: 'TFJ/SR/26/0074' }]);
    assert.deepEqual(detail.body.purchaseReturns, [{ returnNo: 'ISPR/0005' }]);
    assert.ok(detail.body.doc.items[0].remarks);
    assert.equal((await api(user, 'is-dc-return/' + rdc + '?print=1')).status, store.name === 'Suvarna' ? 403 : 200);
    const options = await api(user, 'is-dc-return?' + new URLSearchParams({ ...scope, mode: 'barcodes', barcode: store.barcode }));
    assertSafe(options);
    const [choice] = options.body.rows;
    assert.equal(choice.barcodeNo, store.barcode);
    const created = await api(user, 'is-dc-return', {
      method: 'POST',
      body: {
        ...scope,
        data: {
          requestId: randomUUID(), stockPointId: store.point, dcDate: '2026-12-23',
          items: [{ key: choice.key, barcodeNo: choice.barcodeNo, qty: 1, returnReason: 'Damaged item', remarks: 'Operational remark' }],
        },
      },
    });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const record = await db.collection('storedeliverychallan').findOne({ _id: new ObjectId(created.body.id) });
    assert.equal(record.items[0].unitRate, 98765);
    assert.equal((await db.collection('barcodeLabel').findOne({ _id: store.label })).qtyNum, 2);
    assertSafe(await api(user, 'is-delivery-challan?' + q));
  }
  assert.equal((await api(rrn.user, 'is-dc-return/' + otherStores[0].rdc)).status, 403);
  const otherScope = new URLSearchParams(scopeFor(otherStores[0]));
  assert.equal((await api(rrn.user, 'is-dc-return?' + otherScope)).status, 403);
  for (const user of [admin, superAdmin]) {
    const pr = await api(user, 'is-purchase-return/' + rrn.pr);
    assert.equal(pr.status, 200, JSON.stringify(pr));
    assert.match(pr.cache, /no-store/);
    assert.equal(pr.body.doc.items[0].unitRate, 98765);
    const rdc = await api(user, 'is-dc-return/' + rrn.rdc);
    assert.equal(rdc.status, 200);
    assert.equal(rdc.body.purchaseReturns[0]._id, String(rrn.pr));
  }
  const sameCashierUrl = await api(rrn.user, 'is-purchase-return/' + rrn.pr);
  assert.equal(sameCashierUrl.status, 403);
  assert.match(sameCashierUrl.cache, /no-store/);
  const asAdmin = await api(rrn.user, 'is-purchase-return/' + rrn.pr + '?role=Admin&' + otherScope);
  assert.equal(asAdmin.status, 403);
  assert.ok(!JSON.stringify(asAdmin.body).includes('98765'));
  assert.equal((await api(superAdmin, 'is-sales-return/' + rrn.sr)).status, 200);
  console.log('Cashier API, RDC dispatch and admin access checks passed for RRN, HSR, JNR and Suvarna fixtures.');
  console.log(JSON.stringify({ rdc: String(rrn.rdc), purchaseReturn: String(rrn.pr), admin: String(admin._id), cashier: String(rrn.user._id) }));
} finally {
  await mongo.close();
}

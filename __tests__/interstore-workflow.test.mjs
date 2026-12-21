import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NAV } from '../config/nav.js';
import { filterNavItems } from '../lib/navRegistry.js';
import { SCREENS, ACTIONS, effectivePermissions, screenDenial } from '../lib/screenPermission.js';
import { actionsForResource } from '../app/admin/staff-management/roles-permissions/fields.js';
import { effectiveGstinOf } from '../lib/storeLocations.js';
import { acceptInterStoreChallan, rejectInterStoreChallan, deriveReceivingStatus, deriveInvoiceStatus } from '../lib/interStoreWorkflow.js';
import { multiDcCompatibilityError } from '../lib/storeSell.js';
import { cashierApiAllowed, cashierOptionAllowed } from '../lib/cashierApi.js';
import { cashierCustomerDocument, cashierPosDocument, cashierScanUnit } from '../lib/cashierData.js';
import { storeDisplayLines } from '../lib/storeDocumentView.js';
import { BarcodeLabel } from '../lib/barcodeLabel.js';
import CompanyLocation from '../models/CompanyLocation.js';
import PurchaseInvoice from '../models/PurchaseInvoice.js';
import RolePermission from '../models/RolePermission.js';
import StockMovement from '../models/StockMovement.js';
import StoreDeliveryChallan from '../models/StoreDeliveryChallan.js';
import StoreSalesInvoice from '../models/StoreSalesInvoice.js';
import { buildFullExportWorkbook } from '../lib/export/workbook.js';
import { toCsv } from '../lib/format.js';
import * as XLSX from 'xlsx';

function findInterStoreChildren(mode) {
  const visible = filterNavItems(NAV, {
    user: { role: 'Super Admin' },
    isAdminUser: true,
    interStoreMenuMode: mode,
  });
  const group = visible.find((g) => g.label === 'INTER STORE SELL');
  return (group?.children || []).map((c) => c.label);
}

test('GSTIN-aware sidebar shows Warehouse/JNR menu under warehouse_group mode', () => {
  assert.deepEqual(findInterStoreChildren('warehouse_group'), [
    'Delivery Challan Sent',
    'Sales Invoice',
    'Delivery Challan Received',
  ]);
});

test('GSTIN-aware sidebar shows Different-GSTIN menu under different_gstin mode', () => {
  assert.deepEqual(findInterStoreChildren('different_gstin'), [
    'Delivery Challan Sent',
    'Purchase Return',
    'Purchases',
    'Delivery Challan Received',
  ]);
});

test('SCREENS defines all Inter Store Sell routes and accept/reject actions', () => {
  assert.equal(SCREENS.IS_DELIVERY_CHALLAN, '/admin/transaction/interstoresell/deliverychallan');
  assert.equal(SCREENS.IS_DELIVERY_CHALLAN_RECEIVED, '/admin/transaction/interstoresell/receivedeliverychallan');
  assert.equal(SCREENS.IS_SALES_INVOICE, '/admin/transaction/interstoresell/salesinvoice');
  assert.equal(SCREENS.IS_PURCHASES, '/admin/transaction/interstoresell/purchases');
  assert.equal(SCREENS.IS_PURCHASE_RETURN, '/admin/transaction/interstoresell/purchasereturn');
  assert.equal(ACTIONS.ACCEPT, 'accept');
  assert.equal(ACTIONS.REJECT, 'reject');
});

test('actionsForResource exposes read, accept, reject and download for Delivery Challan Received only', () => {
  assert.deepEqual(
    actionsForResource('/admin/transaction/interstoresell/receivedeliverychallan').map((a) => a.k),
    ['read', 'download', 'accept', 'reject']
  );
  assert.deepEqual(
    actionsForResource('/admin/transaction/interstoresell/deliverychallan').map((a) => a.k),
    ['create', 'read', 'update', 'download', 'delete', 'adjustStock']
  );
});

test('effectiveGstinOf normalizes location GSTIN and falls back to business GSTIN', () => {
  assert.equal(effectiveGstinOf({ gstin: ' 29aanft6295p1zw ' }, { gstin: '29OTHER' }), '29AANFT6295P1ZW');
  assert.equal(effectiveGstinOf({ gstin: '' }, { gstin: ' 29aagfo9624g1zw ' }), '29AAGFO9624G1ZW');
});

test('deriveReceivingStatus and deriveInvoiceStatus keep statuses separated cleanly', () => {
  assert.equal(deriveReceivingStatus({ status: 'pending_invoice' }), 'pending');
  assert.equal(deriveReceivingStatus({ receivingStatus: 'accepted' }), 'accepted');
  assert.equal(deriveReceivingStatus({ receivingStatus: 'rejected' }), 'rejected');
  assert.equal(deriveInvoiceStatus({ status: 'pending_invoice', items: [{ qty: 2, billedQty: 0 }] }, []), 'awaiting_sales_invoice');
  assert.equal(deriveInvoiceStatus({ status: 'invoiced', items: [{ qty: 2, billedQty: 2 }] }, [{ _id: '1' }]), 'invoiced');
  assert.equal(deriveInvoiceStatus({ dcType: 'return', status: 'dispatched' }, []), 'return_challan');
});

test('multiDcCompatibilityError validates matching seller, buyer, GSTIN, GST mode, FY, and stage', () => {
  const dcA = { businessId: 'b1', locationId: 'l1', toLocationId: 'l2', toBusinessId: 'b2', customerGstn: '29AAA', gstMode: 'cgst_sgst', finYear: '2026-2027', postingStage: 'invoice' };
  const dcB = { ...dcA, customerGstn: '29aaa' };
  assert.equal(multiDcCompatibilityError([dcA, dcB]), '');
  assert.match(multiDcCompatibilityError([dcA, { ...dcB, toLocationId: 'l3' }]), /destination store/);
  assert.match(multiDcCompatibilityError([dcA, { ...dcB, gstMode: 'igst' }]), /GST \/ place-of-supply/);
  assert.match(multiDcCompatibilityError([dcA, { ...dcB, finYear: '2025-2026' }]), /financial year/);
  assert.match(multiDcCompatibilityError([dcA, { ...dcB, postingStage: 'challan' }]), /legacy received/);
});


const id = (n) => n.toString(16).padStart(24, '0');
const query = (value) => {
  const chain = { lean: async () => value };
  for (const method of ['select', 'session', 'sort']) chain[method] = () => chain;
  return chain;
};

test('inward grant is destination-scoped and survives an existing Cashier matrix', async (t) => {
  const screen = SCREENS.IS_DELIVERY_CHALLAN_RECEIVED;
  t.mock.method(RolePermission, 'findOne', () => query({
    permissions: {
      [SCREENS.POS]: ['read', 'create', 'update', 'delete'],
      [SCREENS.AI_ASSISTANT]: ['read'],
      [SCREENS.IS_SALES_INVOICE]: ['read', 'create'],
      [SCREENS.IS_PURCHASES]: ['read'],
      [screen]: ['read', 'accept', 'reject', 'download'],
    },
    masterStockFields: ['masterStock.columns.rsp', 'masterStock.columns.costPrice', 'masterStock.columns.supplierName'],
    navbarVisibility: { [screen]: true },
  }));
  const locations = ['HSR', 'Omshree Fabs - R.R. Nagar', 'Suvarna Fabrics', 'Warehouse'].map((name, index) => ({
    name, businessId: id(index + 10), locationId: id(index + 20),
  }));
  for (const [index, destination] of locations.entries()) {
    const { businessId, locationId } = destination;
    const session = {
      role: 'Cashier',
      _locationAccess: {
        isRestricted: true, needsAssignment: false,
        allowedBusinessIdSet: new Set([businessId]), allowedLocations: [destination],
      },
    };
    const args = { session, businessId, locationId };
    const effective = await effectivePermissions(args);
    assert.ok(effective.navbar[screen], destination.name);
    assert.deepEqual(effective.screens[SCREENS.POS], ['read', 'create', 'update']);
    assert.deepEqual(effective.masterStock.fields, ['masterStock.columns.rsp']);
    const nav = filterNavItems(NAV, {
      user: session,
      can: (href, action) => effective.screens[href]?.includes(action) || false,
      canNavbar: (href) => Boolean(effective.navbar[href]),
    }).find(section => section.label === 'INTER STORE SELL');
    assert.deepEqual(nav?.children.map(child => child.label) || [], ['Delivery Challan Received']);
    for (const action of ['read', 'accept', 'reject', 'download']) {
      assert.equal(await screenDenial({ ...args, screen, action }), null);
    }
    assert.ok(await screenDenial({ ...args, screen, locationId: locations[(index + 1) % locations.length].locationId, action: 'read' }));
    assert.ok(await screenDenial({ ...args, businessId: id(99), screen, action: 'read' }));
    assert.ok(await screenDenial({ ...args, screen: SCREENS.IS_SALES_INVOICE, action: 'create' }));
  }
});

test('a saved inward override can remove Cashier actions without affecting assigned branch access', async (t) => {
  const screen = SCREENS.IS_DELIVERY_CHALLAN_RECEIVED;
  const businessId = id(10);
  const locationId = id(20);
  const session = { role: 'Cashier', _locationAccess: {
    isRestricted: true,
    allowedBusinessIdSet: new Set([businessId]),
    allowedLocations: [{ businessId, locationId, name: 'HSR' }],
  } };
  let actions = ['read', 'reject'];
  t.mock.method(RolePermission, 'findOne', () => query({ permissions: { [screen]: actions } }));
  const args = { session, businessId, locationId };
  assert.deepEqual((await effectivePermissions(args)).screens[screen], ['read', 'reject']);
  assert.equal(await screenDenial({ ...args, screen, action: 'reject' }), null);
  assert.equal((await screenDenial({ ...args, screen, action: 'accept' })).code, 'SCREEN_FORBIDDEN');
  actions = [];
  assert.equal((await effectivePermissions(args)).screens[screen], undefined);
});

test('Admin and Super Admin retain authorised cost and supplier access', async (t) => {
  const businessId = id(10);
  const roles = ['Admin', 'Super Admin'];
  const fields = ['masterStock.columns.costPrice', 'masterStock.columns.supplierName'];
  t.mock.method(RolePermission, 'findOne', () => query({
    permissions: {
      [SCREENS.SUPPLIER]: ['read'],
      [SCREENS.MASTER_STOCK_REPORT]: ['read', 'download'],
    },
    masterStockFields: fields,
  }));
  for (const role of roles) {
    const session = { role, _locationAccess: {
      unrestricted: role === 'Super Admin',
      isRestricted: role === 'Admin',
      allowedBusinessIdSet: new Set([businessId]),
    } };
    assert.equal(await screenDenial({ session, businessId, screen: SCREENS.SUPPLIER, action: 'read' }), null);
    const result = await effectivePermissions({ session, businessId });
    for (const field of fields) assert.ok(result.masterStock.fields.includes(field), field);
  }
});

test('cashier responses keep RSP, billing amounts and physical barcode numbers', async (t) => {
  const barcodeId = id(1);
  t.mock.method(BarcodeLabel, 'find', () => query([
    { _id: barcodeId, barcodeNo: '9A1135', retailPrice: 699, supplierDescription: 'Vendor metadata' },
  ]));
  const [known, missing] = await storeDisplayLines({ items: [
    { barcodeId, barcodeNo: 'G524 * 01234 * 1 * 2', qty: 2.75, uom: 'MTR', unitRate: 100, supplierId: 'hidden' },
    { barcodeNo: '8A201', qty: 1, uom: 'PC', unitRate: 120, retailPrice: 120 },
  ] }, { challan: true, inwardSummary: true });
  assert.equal(known.barcodeNo, '9A1135');
  assert.equal(known.qty, 2.75);
  assert.equal(known.rsp, 699);
  assert.equal(missing.rsp, null);
  assert.equal(missing.barcodeNo, '8A201');
  assert.equal('unitRate' in known, false);
  assert.equal('supplierId' in known, false);

  const scan = cashierScanUnit({
    barcodeNo: '9A1135', printDescription: 'Dress fabric', supplierDescription: 'Hidden',
    rate: 100, rsp: 699, availableQty: 2.75, image: '/images/G524%2A01234%2A1%2A2.jpg',
  });
  assert.equal(scan.description, 'Dress fabric');
  assert.equal(scan.rsp, 699);
  assert.equal(scan.image, '');
  assert.equal('rate' in scan, false);
  const bill = cashierPosDocument({
    invoiceNo: 'POS-001', totalAmount: 699, profit: 300,
    items: [{ rsp: 699, qty: 1, costPrice: 300, barcodeNo: '9A1135', barcodeGenerated: 'G524*01234*1*2' }],
    payments: [{ method: 'Cash', amount: 699, purchaseDetails: { supplierId: 'hidden' } }],
    customerSnapshot: { firstName: 'Buyer', supplierName: 'Hidden' },
  });
  assert.equal(bill.items[0].rsp, 699);
  assert.deepEqual(bill.payments, [{ method: 'Cash', amount: 699 }]);
  assert.deepEqual(bill.customerSnapshot, { firstName: 'Buyer' });
  assert.doesNotMatch(JSON.stringify(bill), /profit|costPrice|supplier|G524/);
  const customer = cashierCustomerDocument({
    businessName: 'Retail customer', billingMobile: '5550100', supplierId: 'restricted', openingCost: 100,
  });
  assert.deepEqual(customer, { businessName: 'Retail customer', billingMobile: '5550100' });

  const workbook = buildFullExportWorkbook({ records: [bill], meta: { title: 'POS Bills' } });
  const sheets = XLSX.read(workbook.buffer, { type: 'buffer' });
  const exported = sheets.SheetNames.map(name => XLSX.utils.sheet_to_csv(sheets.Sheets[name])).join('\n');
  assert.match(exported, /POS-001/);
  assert.match(exported, /699/);
  assert.doesNotMatch(exported, /profit|cost price|supplier|G524|purchase details/i);
  const csv = toCsv(['Invoice', 'Barcode', 'RSP'], [[bill.invoiceNo, bill.items[0].barcodeNo, bill.items[0].rsp]]);
  assert.match(csv, /POS-001.*9A1135.*699/s);
  assert.doesNotMatch(csv, /profit|cost price|supplier|G524/i);
});

test('cashier API boundary limits reports, exports and challan methods', () => {
  const path = '/api/is-delivery-challan/' + id(20);
  assert.ok(cashierApiAllowed(path, 'GET'));
  assert.ok(cashierApiAllowed(path + '/accept', 'POST'));
  assert.ok(cashierApiAllowed(path + '/reject', 'POST'));
  assert.ok(cashierApiAllowed('/api/sell-pos-return/lookup', 'GET'));
  assert.ok(cashierApiAllowed('/api/sell-pos/' + id(99), 'PUT'));
  assert.ok(cashierOptionAllowed('companylocations'));
  assert.equal(cashierOptionAllowed('supplier-code'), false);
  assert.equal(cashierOptionAllowed('grc-number'), false);
  for (const [route, method] of [
    [path, 'PUT'], [path + '/receive', 'POST'], ['/api/is-sales-invoice', 'POST'],
    ['/api/is-purchases', 'GET'], ['/api/ai-assistant/chat', 'POST'],
    ['/api/reports/master-stock-report/supplier-details', 'GET'], ['/api/export/rows', 'POST'],
    ['/api/sell-pos/' + id(99), 'DELETE'],
    ['/api/sell-pos/' + id(99), 'PATCH'], ['/api/sell-pos-return/' + id(99), 'PUT'],
  ]) assert.equal(cashierApiAllowed(route, method), false, route);
});

test('accept preserves pre-posted stock and is idempotent, and reject records the actor', async (t) => {
  const businessId = id(10);
  const locationId = id(20);
  const challanId = id(30);
  const purchaseInvoice = { _id: id(50) };
  const invoice = { _id: id(40), deliveryChallanIds: [challanId] };
  const user = { id: id(60), name: 'Test cashier' };
  const session = {};
  const params = { challanId, businessId, locationId, user, session };
  const pending = { _id: challanId, toBusinessId: businessId, toLocationId: locationId,
    status: 'invoiced', receivingStatus: 'pending', postingStage: 'invoice', items: [{ qty: 2.75, uom: 'MTR' }] };
  let dc = { ...pending };
  let invoices = [];
  let existingPurchase = null;
  t.mock.method(StoreDeliveryChallan, 'findById', () => query(dc));
  t.mock.method(StoreDeliveryChallan, 'find', () => query([dc]));
  t.mock.method(StoreDeliveryChallan, 'findOneAndUpdate', (_filter, update) => {
    dc = { ...dc, ...update.$set };
    return query(dc);
  });
  const link = t.mock.method(StoreDeliveryChallan, 'updateMany', async (_filter, update) => {
    dc = { ...dc, ...update.$set };
  });
  t.mock.method(StoreSalesInvoice, 'find', () => query(invoices));
  t.mock.method(StoreSalesInvoice, 'updateOne', async () => ({}));
  t.mock.method(CompanyLocation, 'findById', () => query({ businessId }));
  t.mock.method(PurchaseInvoice, 'findOne', () => query(existingPurchase));
  t.mock.method(PurchaseInvoice, 'findById', () => query(purchaseInvoice));
  t.mock.method(PurchaseInvoice, 'updateOne', async () => ({}));
  t.mock.method(BarcodeLabel, 'exists', () => ({ session: async () => null }));
  t.mock.method(StockMovement, 'exists', () => ({ session: async () => null }));
  const writeStock = t.mock.method(BarcodeLabel.collection, 'insertOne', () => {
    assert.fail('Receiving a pre-posted challan must not insert destination stock.');
  });

  await assert.rejects(acceptInterStoreChallan({ ...params, locationId: id(99) }), { code: 'FORBIDDEN_LOCATION' });
  await assert.rejects(acceptInterStoreChallan({ ...params, businessId: id(99) }), { code: 'FORBIDDEN_LOCATION' });
  await assert.rejects(acceptInterStoreChallan(params), { code: 'AWAITING_SALES_INVOICE' });
  await assert.rejects(rejectInterStoreChallan({ ...params, reason: 'Wrong parcel' }), { code: 'AWAITING_SALES_INVOICE' });
  invoices = [invoice];
  await assert.rejects(acceptInterStoreChallan(params), { code: 'STOCK_NOT_MOVED' });

  // Model the transaction rollback, then exercise the path with an existing inward invoice.
  dc = { ...pending };
  existingPurchase = purchaseInvoice;
  const accepted = await acceptInterStoreChallan(params);
  assert.equal(accepted.challan.receivingStatus, 'accepted');
  assert.equal(accepted.challan.acceptedUserId, user.id);
  assert.ok(accepted.challan.acceptedAt instanceof Date);
  assert.equal(accepted.challan.items[0].qty, 2.75);
  assert.equal(accepted.purchaseInvoice._id, purchaseInvoice._id);
  assert.equal((await acceptInterStoreChallan(params)).alreadyAccepted, true);
  assert.equal(link.mock.callCount(), 1);
  assert.equal(writeStock.mock.callCount(), 0);
  await assert.rejects(rejectInterStoreChallan({ ...params, reason: 'Wrong parcel' }), /already been accepted/);

  dc = { ...pending };
  const rejected = await rejectInterStoreChallan({ ...params, reason: 'Wrong parcel' });
  assert.equal(rejected.challan.receivingStatus, 'rejected');
  assert.equal(rejected.challan.rejectedUserId, user.id);
  assert.equal(rejected.challan.rejectionReason, 'Wrong parcel');
  assert.ok(rejected.challan.rejectedAt instanceof Date);
  await assert.rejects(rejectInterStoreChallan({ ...params, reason: 'Wrong parcel' }), /already been rejected/);
  await assert.rejects(acceptInterStoreChallan(params), /already rejected/);
});

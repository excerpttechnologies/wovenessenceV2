import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NAV } from '../config/nav.js';
import { filterNavItems } from '../lib/navRegistry.js';
import { SCREENS, ACTIONS } from '../lib/screenPermission.js';
import { actionsForResource } from '../app/admin/staff-management/roles-permissions/fields.js';
import { effectiveGstinOf } from '../lib/storeLocations.js';
import { deriveReceivingStatus, deriveInvoiceStatus } from '../lib/interStoreWorkflow.js';
import { multiDcCompatibilityError } from '../lib/storeSell.js';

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

test('actionsForResource exposes read, accept, reject for Delivery Challan Received only', () => {
  assert.deepEqual(
    actionsForResource('/admin/transaction/interstoresell/receivedeliverychallan').map((a) => a.k),
    ['read', 'accept', 'reject']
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

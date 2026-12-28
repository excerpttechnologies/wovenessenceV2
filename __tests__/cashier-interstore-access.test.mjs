import assert from 'node:assert/strict';
import test from 'node:test';
import { cashierApiAllowed } from '../lib/cashierApi.js';
import { cashierChallanDocument, cashierPosDocument, cashierRdcAllocation } from '../lib/cashierData.js';
import {
  interStoreFinancialScreen, roleScreenDenial, IS_DC_RETURN_SCREEN, IS_PURCHASE_RETURN_SCREEN,
  IS_SALES_RETURN_SCREEN, IS_PURCHASES_SCREEN, IS_SALES_INVOICE_SCREEN, POS_RETURN_SCREEN,
} from '../lib/roles.js';

test('financial document screens deny every cashier action regardless of grants', () => {
  for (const screen of [IS_PURCHASE_RETURN_SCREEN, IS_SALES_RETURN_SCREEN, IS_PURCHASES_SCREEN, IS_SALES_INVOICE_SCREEN]) {
    assert.equal(interStoreFinancialScreen(screen + '/print/example'), screen);
    for (const action of ['read', 'create', 'update', 'delete', 'download', 'generateEinvoice', 'generateEwayBill']) {
      assert.equal(roleScreenDenial('Cashier', screen, action).code, 'CASHIER_INTERSTORE_FINANCIAL');
      assert.equal(roleScreenDenial('Admin', screen, action), null);
      assert.equal(roleScreenDenial('Super Admin', screen, action), null);
    }
  }
  assert.equal(roleScreenDenial('Cashier', IS_DC_RETURN_SCREEN, 'create'), null);
  assert.equal(roleScreenDenial('Cashier', POS_RETURN_SCREEN, 'create'), null);
});

test('cashier financial APIs, including print variants, are outside the allowlist', () => {
  const id = '000000000000000000000001';
  for (const base of ['is-purchase-return', 'is-sales-return', 'is-purchases', 'is-sales-invoice']) {
    for (const suffix of ['', '/' + id, '/' + id + '/print', '/' + id + '/einvoice', '/' + id + '/ewaybill']) {
      for (const method of ['GET', 'HEAD', 'POST', 'PUT', 'DELETE']) {
        assert.equal(cashierApiAllowed('/api/' + base + suffix, method), false);
      }
    }
  }
  for (const path of ['/api/is-dc-return', '/api/sell-pos', '/api/sell-pos-return']) {
    assert.equal(cashierApiAllowed(path, 'GET'), true);
    assert.equal(cashierApiAllowed(path, 'POST'), true);
  }
});

test('challan details and picker expose operational fields and omit nested cost and statutory data', () => {
  const doc = {
    dcNo: 'RDC/01', salesReturnNo: 'SR/01', financialStatus: 'completed',
    originalDcNos: ['DC/01', { costPrice: 100 }],
    salesReturnId: 'private', netValue: 500, einvoice: { signedInvoice: 'private' },
    items: [{
      barcodeNo: 'ABC123', qty: 2, remarks: 'Check stitching',
      unitRate: 123, beforeTax: 100, gstPct: 5, purchaseRateCode: 'hidden',
      stockMoves: [{ costPrice: 123 }], margin: 50,
    }],
  };
  assert.deepEqual(cashierChallanDocument(doc), {
    dcNo: 'RDC/01', salesReturnNo: 'SR/01', financialStatus: 'completed',
    hasSalesInvoice: false, originalDcNos: ['DC/01'],
    items: [{ barcodeNo: 'ABC123', qty: 2, remarks: 'Check stitching' }],
  });
  const alloc = cashierRdcAllocation({
    key: 'allocation', barcodeNo: 'ABC123', returnableQty: 2,
    supplierRef: 'private', unitRate: 37, gstPct: 5,
    toStockPoints: [{ id: 'point', name: 'Warehouse', landedCost: 37 }],
    allocations: [{ costPrice: 37 }],
  });
  assert.deepEqual(alloc, {
    key: 'allocation', barcodeNo: 'ABC123', returnableQty: 2, image: '',
    toStockPoints: [{ id: 'point', name: 'Warehouse' }],
  });
  assert.equal(cashierRdcAllocation({ barcodeNo: 'G100*00234*1*1' }), null);
  assert.equal(cashierPosDocument({ items: [{ barcodeNo: 'ABC123', rsp: 125, unitRate: 120, netAmount: 120 }] }).items[0].netAmount, 120);
});

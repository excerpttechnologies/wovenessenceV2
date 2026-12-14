import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import mongoose from 'mongoose';

import {
  BARCODE_STATUS,
  SCAN_ERRORS,
  inHandQty,
  scanBarcode,
  returnSoldUnits,
  sellUnits,
} from '@/lib/inventory';
import {
  openSaleQtyForBarcode,
  returnedQtyByBarcode,
  computeReturnLineAmounts,
} from '@/lib/posReturn';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import StockMovement from '@/models/StockMovement';

test('inHandQty preserves exact 0 quantity instead of coercing 0 to 1', () => {
  assert.equal(inHandQty({ status: BARCODE_STATUS.IN_STOCK, qtyNum: 0, qty: '0' }), 0);
  assert.equal(inHandQty({ status: BARCODE_STATUS.IN_STOCK, qty: '0' }), 0);
  assert.equal(inHandQty({ status: BARCODE_STATUS.IN_STOCK, qtyNum: 10 }), 10);
  assert.equal(inHandQty({ status: BARCODE_STATUS.IN_STOCK, qtyNum: 2.5 }), 2.5);
  assert.equal(inHandQty({ status: BARCODE_STATUS.IN_STOCK }), 1);
  assert.equal(inHandQty({ status: BARCODE_STATUS.SOLD, qtyNum: 5 }), 0);
});

test('openSaleQtyForBarcode excludes isReturn credit lines and subtracts prior returns', () => {
  const invoice = {
    _id: 'inv-1',
    invoiceNo: 'TFJ/26/04702',
    items: [
      { barcodeNo: '9A2608', qty: 1, rsp: 280, netAmount: 280, isReturn: true },
      { barcodeNo: '9A2608', qty: 2, rsp: 280, netAmount: 560, isReturn: false },
      { barcodeNo: '8A3247', qty: 1, rsp: 1450, netAmount: 1450, isReturn: true },
    ],
  };

  const fullReturn8A = openSaleQtyForBarcode(invoice, '8A3247', [], []);
  assert.equal(fullReturn8A.line, null);
  assert.equal(fullReturn8A.availableQty, 0);

  const open9A = openSaleQtyForBarcode(invoice, '9A2608', [], [
    { invoiceNo: 'PR/1', items: [{ barcodeNo: '9A2608', qty: 1 }] },
  ]);
  assert.equal(open9A.canonicalCode, '9A2608');
  assert.equal(open9A.soldQty, 2);
  assert.equal(open9A.returnedQty, 1);
  assert.equal(open9A.availableQty, 1);

  const taxInfo = computeReturnLineAmounts(open9A.line, 1);
  assert.equal(taxInfo.netAmount, 280);
});

test('scanBarcode POS_RETURN prioritizes SOLD/open-sale rows and allows IN_STOCK rows when invoice sale is verified', async () => {
  const originalFind = BarcodeLabel.find;
  const invId = new mongoose.Types.ObjectId();
  const rows = [
    {
      _id: new mongoose.Types.ObjectId(),
      businessId: 'biz-1',
      barcodeNo: '9A2608',
      status: BARCODE_STATUS.IN_STOCK,
      qtyNum: 0,
      qty: '0',
      sales: [],
    },
    {
      _id: new mongoose.Types.ObjectId(),
      businessId: 'biz-1',
      barcodeNo: '9A2608',
      status: BARCODE_STATUS.IN_STOCK,
      qtyNum: 10,
      qty: '10',
      sales: [{ invoiceId: invId, invoiceNo: 'TFJ/26/04701', qty: 2, returnedQty: 0 }],
    },
  ];

  BarcodeLabel.find = () => ({
    limit() { return this; },
    session() { return this; },
    async lean() { return rows; },
  });

  try {
    const picked = await scanBarcode({
      code: '9A2608',
      businessId: 'biz-1',
      intent: 'POS_RETURN',
      invoiceId: String(invId),
    });
    assert.equal(String(picked._id), String(rows[1]._id));

    // After stock import reset (IN_STOCK, empty sales[]), allowInvoiceReturn allows POS_RETURN
    rows.pop();
    await assert.rejects(
      () => scanBarcode({ code: '9A2608', businessId: 'biz-1', intent: 'POS_RETURN', invoiceId: String(invId) }),
      (err) => err.code === SCAN_ERRORS.ALREADY_RETURNED
    );

    const verifiedPick = await scanBarcode({
      code: '9A2608',
      businessId: 'biz-1',
      intent: 'POS_RETURN',
      invoiceId: String(invId),
      allowInvoiceReturn: true,
    });
    assert.equal(String(verifiedPick._id), String(rows[0]._id));
  } finally {
    BarcodeLabel.find = originalFind;
  }
});

test('returnSoldUnits restores 0-qty row to 1 (not 2) and matches string or ObjectId sales[].invoiceId', async () => {
  const origUpdateOne = BarcodeLabel.collection.updateOne;
  const origInsertMany = StockMovement.insertMany;

  const calls = [];
  const ledgerRows = [];
  BarcodeLabel.collection.updateOne = async (filter, update, options) => {
    calls.push({ filter, update, options });
    return { matchedCount: 1, modifiedCount: 1 };
  };
  StockMovement.insertMany = async (docs) => {
    ledgerRows.push(...docs);
    return docs;
  };

  try {
    const invId = new mongoose.Types.ObjectId();
    const zeroRow = {
      _id: new mongoose.Types.ObjectId(),
      barcodeNo: '8A3247',
      itemCode: 'CRB',
      status: BARCODE_STATUS.IN_STOCK,
      qtyNum: 0,
      qty: '0',
      sales: [],
    };
    const partSaleRow = {
      _id: new mongoose.Types.ObjectId(),
      barcodeNo: '9A2608',
      itemCode: 'FX-CRB',
      status: BARCODE_STATUS.IN_STOCK,
      qtyNum: 10,
      qty: '10',
      sales: [{ invoiceId: String(invId), invoiceNo: 'TFJ/26/04701', qty: 2, returnedQty: 0 }],
    };

    const qtyByUnit = new Map([
      [String(zeroRow._id), 1],
      [String(partSaleRow._id), 1],
    ]);

    await returnSoldUnits({
      units: [zeroRow, partSaleRow],
      credit: { _id: new mongoose.Types.ObjectId(), invoiceNo: 'PR/1', date: new Date() },
      locationId: new mongoose.Types.ObjectId(),
      businessId: new mongoose.Types.ObjectId(),
      reason: 'Customer Return',
      user: { name: 'Tester' },
      session: null,
      invoiceId: String(invId),
      qtyByUnit,
      allowVerifiedInvoiceReturn: true,
    });

    assert.equal(calls.length, 2);
    // 0-qty verified invoice return restores to 1, NOT 2
    assert.equal(calls[0].update.$set.qtyNum, 1);
    assert.equal(calls[0].update.$set.qty, '1');
    assert.equal(calls[0].update.$inc, undefined);

    // String/ObjectId invoiceId matching in sales.$[s].returnedQty
    assert.equal(calls[1].update.$set.qtyNum, 11);
    assert.equal(calls[1].update.$inc['sales.$[s].returnedQty'], 1);
    assert.ok(Array.isArray(calls[1].options.arrayFilters[0]['s.invoiceId'].$in));
    assert.equal(ledgerRows.length, 2);
  } finally {
    BarcodeLabel.collection.updateOne = origUpdateOne;
    StockMovement.insertMany = origInsertMany;
  }
});

test('sellUnits skips zero-qty placeholder entries when sibling stock fulfilled the bill', async () => {
  const origUpdateOne = BarcodeLabel.collection.updateOne;
  const origInsertMany = StockMovement.insertMany;

  const updates = [];
  BarcodeLabel.collection.updateOne = async (filter, update) => {
    updates.push({ filter, update });
    return { matchedCount: 1, modifiedCount: 1 };
  };
  StockMovement.insertMany = async (docs) => docs;

  try {
    const emptyUnit = { _id: new mongoose.Types.ObjectId(), barcodeNo: '8A3247', status: BARCODE_STATUS.IN_STOCK, qtyNum: 0 };
    const fullUnit = { _id: new mongoose.Types.ObjectId(), barcodeNo: '8A3247', status: BARCODE_STATUS.IN_STOCK, qtyNum: 1 };
    const qtyByUnit = new Map([
      [String(emptyUnit._id), 0],
      [String(fullUnit._id), 1],
    ]);
    await sellUnits({
      units: [emptyUnit, fullUnit],
      invoice: { _id: new mongoose.Types.ObjectId(), invoiceNo: 'TFJ/26/04703', date: new Date() },
      locationId: new mongoose.Types.ObjectId(),
      user: { name: 'Tester' },
      session: null,
      qtyByUnit,
    });
    assert.equal(updates.length, 1);
    assert.equal(String(updates[0].filter._id), String(fullUnit._id));
  } finally {
    BarcodeLabel.collection.updateOne = origUpdateOne;
    StockMovement.insertMany = origInsertMany;
  }
});

test('sell-pos runs exchange return leg before outbound sale lookup and PosTill keeps negative refund due', () => {
  const sellPosSrc = fs.readFileSync('app/api/sell-pos/route.js', 'utf8');
  const returnLegIdx = sellPosSrc.indexOf('executePosReturnInTransaction({');
  const saleLoadIdx = sellPosSrc.indexOf('await loadUnits(codes');
  const sellUnitsIdx = sellPosSrc.indexOf('await sellUnits({');
  assert.ok(returnLegIdx > 0 && saleLoadIdx > returnLegIdx && sellUnitsIdx > saleLoadIdx);

  const tillSrc = fs.readFileSync('components/PosTill.jsx', 'utf8');
  assert.ok(tillSrc.includes('scannedReturnRef'));
  assert.ok(tillSrc.includes('netAmount < 0 ? netAmount : Math.max(0, netAmount - redeemAmount)'));
  assert.ok(tillSrc.includes('Refund Due:'));
});

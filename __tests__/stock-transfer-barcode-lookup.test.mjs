import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import {
  BARCODE_STATUS,
  SCAN_ERRORS,
  barcodeFilter,
  despatchTransfer,
  loadUnits,
  scanBarcode,
  unitsByCode,
} from '@/lib/inventory';
import { barcodeKey, sameBarcode } from '@/lib/barcodeValue';
import { BarcodeLabel } from '@/lib/barcodeLabel';

test('sameBarcode and barcodeFilter match lowercase and uppercase barcode input', () => {
  assert.equal(sameBarcode('9a2392', '9A2392'), true);
  assert.equal(sameBarcode('g1318*05178*1*1', 'G1318 * 05178 * 1 * 1'), true);
  const filter = barcodeFilter(['9a2392']);
  const values = filter.$or[0].barcodeNo.$in;
  assert.ok(values.includes('9a2392'));
  assert.ok(values.includes('9A2392'));
});

test('scanBarcode finds stored uppercase barcode when typed in lowercase', async () => {
  const originalFind = BarcodeLabel.find;
  const whId = new mongoose.Types.ObjectId();
  const row = {
    _id: whId,
    barcodeNo: '9A2392',
    itemCode: 'FX-CRB',
    status: BARCODE_STATUS.IN_STOCK,
    qty: '13',
    qtyNum: 13,
    businessId: 'biz-1',
    locationId: 'loc-wh',
    currentLocationId: new mongoose.Types.ObjectId('6a858ded9d37d436b1fc02dc'),
  };

  BarcodeLabel.find = (query) => {
    const allowed = new Set(query.$or[0].barcodeNo.$in);
    const hits = allowed.has(row.barcodeNo) ? [row] : [];
    return { limit: () => ({ lean: async () => hits }) };
  };

  try {
    const unit = await scanBarcode({
      code: '9a2392',
      businessId: 'biz-1',
      locationId: '6a858ded9d37d436b1fc02dc',
      intent: 'TRANSFER',
    });
    assert.equal(String(unit._id), String(whId));
    assert.equal(unit.qtyNum, 13);
  } finally {
    BarcodeLabel.find = originalFind;
  }
});

test('loadUnits prefers the row at locationId when duplicate barcodes share a number across locations', async () => {
  const originalFind = BarcodeLabel.find;
  const jnrRow = {
    _id: new mongoose.Types.ObjectId(),
    barcodeNo: '9A2392',
    status: BARCODE_STATUS.IN_STOCK,
    qty: '1',
    qtyNum: 1,
    businessId: 'biz-1',
    locationId: '6a858d389d37d436b1fc02b0',
    currentLocationId: new mongoose.Types.ObjectId('6a858d389d37d436b1fc02b0'),
  };
  const whRow = {
    _id: new mongoose.Types.ObjectId(),
    barcodeNo: '9A2392',
    status: BARCODE_STATUS.IN_STOCK,
    qty: '13',
    qtyNum: 13,
    businessId: 'biz-1',
    locationId: '6a858ded9d37d436b1fc02dc',
    currentLocationId: new mongoose.Types.ObjectId('6a858ded9d37d436b1fc02dc'),
  };

  BarcodeLabel.find = () => ({
    session: () => ({ lean: async () => [jnrRow, whRow] }),
    lean: async () => [jnrRow, whRow],
  });

  try {
    const units = await loadUnits(['9a2392'], {
      businessId: 'biz-1',
      locationId: '6a858ded9d37d436b1fc02dc',
    });
    assert.equal(units.length, 1);
    assert.equal(String(units[0]._id), String(whRow._id));
    assert.equal(units[0].qtyNum, 13);

    const map = unitsByCode(['9a2392'], units);
    assert.equal(String(map.get(barcodeKey('9a2392'))._id), String(whRow._id));
  } finally {
    BarcodeLabel.find = originalFind;
  }
});

test('despatchTransfer rejects a unit held at a different location', async () => {
  const jnrRow = {
    _id: new mongoose.Types.ObjectId(),
    barcodeNo: '9A2392',
    status: BARCODE_STATUS.IN_STOCK,
    qty: '1',
    qtyNum: 1,
    locationId: '6a858d389d37d436b1fc02b0',
    currentLocationId: new mongoose.Types.ObjectId('6a858d389d37d436b1fc02b0'),
  };

  await assert.rejects(
    () => despatchTransfer({
      units: [jnrRow],
      transfer: { _id: new mongoose.Types.ObjectId(), transferNo: 'ST/26/TEST' },
      fromLocationId: '6a858ded9d37d436b1fc02dc',
      toLocationId: '6a858d389d37d436b1fc02b0',
    }),
    (err) => err?.code === SCAN_ERRORS.WRONG_LOCATION
  );
});

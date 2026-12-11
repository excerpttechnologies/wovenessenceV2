import test from 'node:test';
import assert from 'node:assert/strict';

import {
  soldQtyOfUnit,
  isGrcOriginUnit,
  currentStockQtyOfUnit,
  purchasedQtyOfUnit,
  hasUnitDownstreamActivity,
  buildGrcItemSnapshot,
  resolveGrcDisplayRows,
} from '@/lib/grcPurchasedQty';
import { grcTotals } from '@/lib/grcMoney';
import { isLockedRow, lockReason } from '@/lib/itemsSheet';

test('separates purchased qty (10) from live post-sale qty (8) on partial batch sales (GRC 05409 case)', () => {
  const unit = {
    _id: '6b1a86d0927c5ddb3a8c7e3e',
    grcId: '6b1a8636927c5ddb3a8c7aa1',
    itemCode: '4-PU SLK',
    uom: 'MTR',
    batchUnique: 'batch',
    batchType: 'batch',
    qty: '8',
    qtyNum: 8,
    finalNet: '1850',
    gst: '5',
    status: 'IN_STOCK',
    locationId: 'loc-1',
    currentLocationId: 'loc-2',
    sales: [
      { invoiceId: 'inv1', invoiceNo: 'TFJ/26/04688', qty: 1, returnedQty: 0 },
      { invoiceId: 'inv2', invoiceNo: 'TFJ/26/04697', qty: 1, returnedQty: 0 },
    ],
  };

  assert.equal(soldQtyOfUnit(unit), 2);
  assert.equal(currentStockQtyOfUnit(unit), 8);
  assert.equal(purchasedQtyOfUnit(unit, [unit]), 10);
  assert.equal(hasUnitDownstreamActivity(unit, [unit]), true);

  const grc = { _id: '6b1a8636927c5ddb3a8c7aa1', grcItems: [] };
  const resolved = resolveGrcDisplayRows(grc, [unit]);
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].qty, '10');
  assert.equal(resolved[0].qtyNum, 10);
  assert.equal(resolved[0].currentStockQty, 8);
  assert.equal(resolved[0].soldQty, 2);

  const totals = grcTotals(resolved);
  assert.equal(totals.totalQuantity, 10);
  assert.equal(totals.taxable, 18500);
  assert.equal(totals.gst, 925);
  assert.equal(totals.netAmount, 19425);
});

test('prefers immutable grc.grcItems snapshot when present even if barcode live qty decreased', () => {
  const liveUnit = {
    _id: 'u1',
    barcodeNo: '12A1000',
    qty: '3.5',
    qtyNum: 3.5,
    receivedQty: '10',
    receivedQtyNum: 10,
    finalNet: '1850',
    gst: '5',
    status: 'IN_STOCK',
    sales: [{ invoiceNo: 'INV1', qty: 6.5, returnedQty: 0 }],
  };
  const snapshot = buildGrcItemSnapshot({ ...liveUnit, qty: '10', qtyNum: 10 }, [liveUnit]);
  assert.equal(snapshot.qtyNum, 10);
  const grc = { _id: 'g1', grcItems: [snapshot] };

  const resolved = resolveGrcDisplayRows(grc, [liveUnit]);
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].qty, '10');
  assert.equal(resolved[0].qtyNum, 10);
  assert.equal(resolved[0].currentStockQty, 3.5);
  assert.equal(resolved[0].soldQty, 6.5);
  assert.equal(resolved[0].hasDownstreamActivity, true);
});

test('reconstructs full SOLD multi-sale batch unit without double counting and skips partial-transfer child rows', () => {
  const parent = {
    _id: 'p1',
    barcodeNo: '10A4704',
    qty: '1',
    qtyNum: 1,
    status: 'SOLD',
    locationId: 'loc-1',
    currentLocationId: 'loc-1',
    sales: [
      { invoiceNo: 'B1', qty: 6, returnedQty: 0 },
      { invoiceNo: 'B2', qty: 7, returnedQty: 0 },
    ],
  };
  assert.equal(currentStockQtyOfUnit(parent), 0);
  assert.equal(purchasedQtyOfUnit(parent, [parent]), 13);

  const transferParent = {
    _id: 'tp1',
    barcodeNo: '12A2001',
    qty: '7',
    qtyNum: 7,
    status: 'IN_STOCK',
    locationId: 'loc-1',
    currentLocationId: 'loc-1',
    sales: [{ invoiceNo: 'B3', qty: 1, returnedQty: 1 }],
  };
  const transferChild = {
    _id: 'tc1',
    barcodeNo: '12A2001',
    parentBarcodeId: 'tp1',
    qty: '2',
    qtyNum: 2,
    status: 'IN_STOCK',
    locationId: 'loc-1',
    currentLocationId: 'loc-2',
    sales: [{ invoiceNo: 'B4', qty: 1, returnedQty: 0 }],
  };
  assert.equal(isGrcOriginUnit(transferParent), true);
  assert.equal(isGrcOriginUnit(transferChild), false);
  // 7 (inHand parent) + 0 (net sold parent) + 2 (inHand child) + 1 (sold child) = 10
  assert.equal(purchasedQtyOfUnit(transferParent, [transferParent, transferChild]), 10);
  const resolved = resolveGrcDisplayRows({ _id: 'g2', grcItems: [] }, [transferParent, transferChild]);
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].qtyNum, 10);
});

test('lockReason and isLockedRow block partial batch sales at the same location and GRC-level locks', () => {
  const sameBranchPartialSold = {
    _id: 'u-partial',
    status: 'IN_STOCK',
    locationId: 'loc-1',
    currentLocationId: 'loc-1',
    sales: [{ invoiceNo: 'INV-1', qty: 2, returnedQty: 0 }],
  };
  assert.equal(isLockedRow(sameBranchPartialSold), true);
  assert.match(lockReason(sameBranchPartialSold), /sales history/i);

  const grcLockedRow = {
    _id: 'u-fresh',
    status: 'IN_STOCK',
    locationId: 'loc-1',
    currentLocationId: 'loc-1',
    grcLocked: 'This GRC entry is locked because Purchase Invoice PI/26/001 has been generated.',
  };
  assert.equal(isLockedRow(grcLockedRow), true);
  assert.match(lockReason(grcLockedRow), /Purchase Invoice PI\/26\/001/i);
});

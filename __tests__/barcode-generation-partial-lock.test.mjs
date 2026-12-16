import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BARCODE_GEN_HARD_LOCK_REASONS, isHardBarcodeGenerationLock } from '../lib/barcodeRowSync.js';

test('BARCODE_GEN_HARD_LOCK_REASONS only contains CANCELLED and PURCHASE_INVOICE', () => {
  assert.deepEqual([...BARCODE_GEN_HARD_LOCK_REASONS].sort(), ['CANCELLED', 'PURCHASE_INVOICE']);
});

test('isHardBarcodeGenerationLock returns false when unlocked or null', () => {
  assert.equal(isHardBarcodeGenerationLock(null), false);
  assert.equal(isHardBarcodeGenerationLock(undefined), false);
  assert.equal(isHardBarcodeGenerationLock({ locked: false, reasons: ['PURCHASE_INVOICE'] }), false);
});

test('isHardBarcodeGenerationLock returns true for CANCELLED or PURCHASE_INVOICE', () => {
  assert.equal(isHardBarcodeGenerationLock({ locked: true, reasons: ['CANCELLED'] }), true);
  assert.equal(isHardBarcodeGenerationLock({ locked: true, reasons: ['PURCHASE_INVOICE'] }), true);
  assert.equal(isHardBarcodeGenerationLock({ locked: true, reasons: ['STOCK_SOLD', 'PURCHASE_INVOICE'] }), true);
});

test('isHardBarcodeGenerationLock returns false for stock-movement-only reasons', () => {
  assert.equal(isHardBarcodeGenerationLock({ locked: true, reasons: ['STOCK_SOLD'] }), false);
  assert.equal(isHardBarcodeGenerationLock({ locked: true, reasons: ['STOCK_TRANSFERRED'] }), false);
  assert.equal(isHardBarcodeGenerationLock({ locked: true, reasons: ['STOCK_MOVED'] }), false);
  assert.equal(isHardBarcodeGenerationLock({ locked: true, reasons: ['STOCK_SOLD', 'STOCK_TRANSFERRED'] }), false);
});

test('isHardBarcodeGenerationLock falls back to flags if reasons array is empty', () => {
  assert.equal(isHardBarcodeGenerationLock({ locked: true, reasons: [], isCancelled: true }), true);
  assert.equal(isHardBarcodeGenerationLock({ locked: true, reasons: [], hasPurchaseInvoice: true }), true);
  assert.equal(isHardBarcodeGenerationLock({ locked: true, reasons: [], hasSales: true, hasTransfers: true }), false);
});

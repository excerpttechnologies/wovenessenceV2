import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { buildPrintableStockTransferLines } from '@/lib/stockTransferPacketPrintData';
import { renderStockTransferPacketPrintBody } from '@/lib/stockTransferPacketPrintLayout';

test('packet lines print saved barcode-specific RSP instead of transfer cost', () => {
  const firstId = new mongoose.Types.ObjectId();
  const secondId = new mongoose.Types.ObjectId();
  const lines = buildPrintableStockTransferLines([
    {
      barcodeId: firstId,
      barcodeNo: '12A1571',
      itemCode: '10.CTNSLK-SL',
      itemName: 'Cotton Silk',
      uomType: 'MTR',
      qty: 11.1,
      rate: 270,
      rsp: 490,
    },
    {
      barcodeId: secondId,
      barcodeNo: '12A1572',
      itemCode: '10.CTNSLK-SL',
      itemName: 'Cotton Silk',
      uomType: 'MTR',
      qty: 8.5,
      rate: 270,
      rsp: 520,
    },
  ]);

  assert.deepEqual(lines.map((line) => line.rsp), [490, 520]);
  assert.deepEqual(lines.map((line) => line.qty), [11.1, 8.5]);
  assert.deepEqual(lines.map((line) => line.sn), [1, 2]);
});

test('legacy packet lines resolve RSP from their exact barcode, without cost fallback', () => {
  const oneId = new mongoose.Types.ObjectId();
  const twoId = new mongoose.Types.ObjectId();
  const lines = buildPrintableStockTransferLines([
    { barcodeId: oneId, barcodeNo: '12A1571', itemCode: 'ITEM', qty: 1, rate: 270 },
    { barcodeId: twoId, barcodeNo: '12A1572', itemCode: 'ITEM', qty: 1, rate: 280 },
    { barcodeNo: 'MISSING', itemCode: 'ITEM', qty: 1, rate: 290 },
  ], [
    { _id: oneId, barcodeNo: '12A1571', retailPrice: '490', finalNet: '270' },
    { _id: twoId, barcodeNo: '12A1572', retailPrice: '520', finalNet: '280' },
  ]);

  assert.deepEqual(lines.map((line) => line.rsp), [490, 520, null]);
});

test('print body shows barcode instead of item code and prints RSP instead of cost', () => {
  const html = renderStockTransferPacketPrintBody({
    packetNo: 'ST/26/0036',
    lines: [{
      sn: 1,
      barcodeNo: '12A1571',
      itemCode: '10.CTNSLK-SL',
      itemName: 'Cotton Silk',
      hsn: '5007',
      gst: 5,
      uom: 'Mtr',
      qty: 11.1,
      rate: 270,
      rsp: 490,
    }],
    totalQty: 11.1,
  });

  assert.match(html, /<th>Barcode<\/th>/);
  assert.match(html, /12A1571/);
  assert.doesNotMatch(html, /10\.CTNSLK-SL/);
  assert.match(html, /<th>RSP<\/th>/);
  assert.match(html, /490\.00/);
  assert.doesNotMatch(html, /270\.00/);
});

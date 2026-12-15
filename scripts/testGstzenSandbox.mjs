import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import QRCode from 'qrcode';
import { buildINV01, indiaDate } from '../lib/gstzen/buildINV01.js';
import { applyStoreTotals } from '../lib/storeSell.js';
import { fetchEwayBillPdf, gstzenRequest } from '../lib/gstzen/client.js';
import { readInvoiceResponse, readEwbResponse } from '../lib/gstzen/responses.js';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');
const { QRCodeReader, RGBLuminanceSource, HybridBinarizer, BinaryBitmap, DecodeHintType } = require('html5-qrcode/third_party/zxing-js.umd.js');

async function verifyQr(payload) {
  const png = PNG.sync.read(await QRCode.toBuffer(payload, { errorCorrectionLevel: 'M', margin: 4, scale: 6 }));
  const pixels = Uint8ClampedArray.from({ length: png.width * png.height }, (_, index) => png.data[index * 4]);
  const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels, png.width, png.height)));
  const hints = new Map([[DecodeHintType.PURE_BARCODE, true]]);
  return new QRCodeReader().decode(bitmap, hints).getText() === payload;
}

const { GSTZEN_TEST_SELLER: sellerGstin, GSTZEN_TEST_LOCAL_BUYER: localBuyer, GSTZEN_TEST_REMOTE_BUYER: remoteBuyer } = process.env;
assert.equal(process.env.GSTZEN_ENV, 'sandbox');
for (const gstin of [sellerGstin, localBuyer, remoteBuyer]) {
  assert.ok(gstin && process.env.GSTZEN_SANDBOX_GSTINS?.split(',').includes(gstin), 'Use the documented demo GSTINs.');
}
const ping = await gstzenRequest('ping', { sellerGstin });
assert.equal(String(ping.status), '1');
console.log(JSON.stringify({ operation: 'ping', status: ping.status, version: ping.version }));

for (const remote of [false, true]) {
  const date = new Date();
  const mode = remote ? 'igst' : 'cgst_sgst';
  const items = [
    { itemName: 'Synthetic cotton fabric', hsn: '520811', qty: 2.5, uom: 'MTR', unitRate: remote ? 28000 : 2003, discountPct: 15.03, gstPct: 5 },
    { itemName: 'Synthetic cotton shirt', hsn: '62052000', qty: 2, uom: 'PC', unitRate: 200, gstPct: 5 },
  ];
  const totals = applyStoreTotals(items, { mode, roundInvoice: false });
  const seller = { gstin: sellerGstin, legalName: 'Synthetic demo seller', address: 'Demo Road', pin: 560001, city: 'Bengaluru' };
  const buyer = { gstin: remote ? remoteBuyer : localBuyer, legalName: 'Synthetic demo buyer',
    address: 'Demo Avenue', pin: remote ? 110001 : 560077, city: remote ? 'New Delhi' : 'Bengaluru' };
  const transport = remote ? { TransMode: '1', VehType: 'R', VehNo: 'KA01AB1234', Distance: 2150 } : undefined;
  const payload = buildINV01({ ...totals, gstMode: mode, invoiceDate: date,
    invoiceNo: 'GZS' + Date.now().toString(36).toUpperCase() + (remote ? 'R' : 'L') }, { seller, buyer, transport });
  console.log(JSON.stringify({ operation: 'request', payload }));
  const linkedOnly = remote && process.env.GSTZEN_TEST_LINKED === 'true';
  const result = await gstzenRequest('invoice', { data: linkedOnly ? { ...payload, EwbDtls: undefined } : payload, sellerGstin });
  const { status, message, Irn, IrnStatus, AckNo, AckDt, EwbNo, EwbStatus, SignedQRCode } = result;
  const issuer = SignedQRCode && JSON.parse(Buffer.from(SignedQRCode.split('.')[1], 'base64url')).iss;
  const qrRendered = Boolean(issuer && await verifyQr(SignedQRCode));
  console.log(JSON.stringify({ operation: 'generate', date: indiaDate(date), status, message, Irn, IrnStatus, AckNo, AckDt, EwbNo, EwbStatus, issuer, qrRendered }));
  assert.ok(Irn && /sandbox|test/i.test(issuer || '') && qrRendered, 'GSTZen must return a signed sandbox IRN and the QR must render.');
  readInvoiceResponse(result, payload, 'sandbox');
  if (!remote) {
    const duplicate = await gstzenRequest('invoice', { data: payload, sellerGstin });
    console.log(JSON.stringify({ operation: 'duplicate', status: duplicate.status, message: duplicate.message, sameIrn: duplicate.Irn === Irn }));
    const cancellation = await gstzenRequest('cancelInvoice', { data: payload, sellerGstin });
    console.log(JSON.stringify({ operation: 'cancelInvoice', status: cancellation.status, message: cancellation.message, IrnStatus: cancellation.IrnStatus }));
  } else {
    const ewbResult = linkedOnly ? await gstzenRequest('ewbByInvoice', { data: payload, sellerGstin }) : result;
    if (linkedOnly) console.log(JSON.stringify({ operation: 'ewayBillByIrn', status: ewbResult.status, message: ewbResult.message, ewbNo: ewbResult.EwbNo, ewbStatus: ewbResult.EwbStatus }));
    const mapped = readEwbResponse(ewbResult);
    console.log(JSON.stringify({ operation: 'combinedEwb', ewbNo: mapped.ewbNo, validTill: mapped.validTill,
      pdfPath: mapped.pdfUrl && new URL(mapped.pdfUrl, 'https://my.gstzen.in').pathname.replace(/[a-f0-9-]{36}/gi, '[uuid]') }));
    const bill = await gstzenRequest('getEwb', { sellerGstin, data: { ewbNo: Number(mapped.ewbNo) } });
    console.log(JSON.stringify({ operation: 'getEwb', status: bill.status, message: bill.message, ewbNo: bill.ewbNo, validUpto: bill.validUpto, pdfAvailable: Boolean(bill.EWayBillPdfUrl) }));
    if (mapped.pdfUrl) {
      try {
        const stream = await fetchEwayBillPdf(mapped.pdfUrl, sellerGstin, 'sandbox');
        const reader = stream.getReader();
        const { value } = await reader.read();
        console.log(JSON.stringify({ operation: 'pdf', valid: Buffer.from(value).subarray(0, 5).toString() === '%PDF-' }));
        await reader.cancel();
      } catch (error) {
        console.log(JSON.stringify({ operation: 'pdf', error: error.message }));
      }
    }
    const cancellation = await gstzenRequest('cancelLinkedEwb', { data: payload, sellerGstin });
    console.log(JSON.stringify({ operation: 'cancelLinkedEwb', status: cancellation.status, message: cancellation.message, EwbStatus: cancellation.EwbStatus }));
    if (cancellation.EwbStatus === 'CAN') {
      const cancelledInvoice = await gstzenRequest('cancelInvoice', { data: payload, sellerGstin });
      console.log(JSON.stringify({ operation: 'cancelRemoteIrn', status: cancelledInvoice.status, IrnStatus: cancelledInvoice.IrnStatus }));
    }
  }
}

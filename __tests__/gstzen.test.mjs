import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import { applyStoreTotals, finalPayableRounding } from '../lib/storeSell.js';
import { storeInvoicePresentation } from '../lib/storeInvoiceDisplay.js';
import { buildINV01, gstDate, validGstin } from '../lib/gstzen/buildINV01.js';
import { salesInvoiceRounding } from '../lib/gstzen/salesInvoiceRounding.js';
import { gstzenRequest } from '../lib/gstzen/client.js';
import { invoiceEligibility } from '../lib/gstzen/eligibility.js';
import { readInvoiceResponse, recoveredInvoiceResponse, readEwbResponse, signedInvoicePrintData } from '../lib/gstzen/responses.js';

const seller = { gstin: '29AADCG4992P1ZP', legalName: 'Test seller', city: 'Bengaluru', address: 'Demo Road', pin: 560001, stateCode: '29' };
const buyer = { gstin: '29AAFCC9980M1ZR', legalName: 'Test buyer', city: 'Bengaluru', address: 'Test Road', pin: 560077, stateCode: '29' };
const line = { itemName: 'Cotton fabric', hsn: '520811', uom: 'MTR', qty: 2.5, unitRate: 2003, gstPct: 5, discountPct: 15.03 };
const fixture = (items = [line], mode = 'cgst_sgst') => ({
  invoiceNo: 'INV/100', invoiceDate: new Date(), gstMode: mode, toLocationId: 'test',
  ...applyStoreTotals(items, { mode }),
});

test('keeps ERP totals, decimal quantities, discount precision, and GST UQC', () => {
  const invoice = fixture([
    line,
    { ...line, hsn: '62052000', uom: 'PC', qty: 2, unitRate: 200, discountPct: 0 },
    { ...line, hsn: '62052000', uom: 'Pc(s)', qty: 1, unitRate: 200, discountPct: 0 },
    { ...line, hsn: '520811', uom: 'Mts', qty: 2, unitRate: 200, discountPct: 0 },
  ]);
  const payload = buildINV01(invoice, { seller, buyer });
  assert.equal(payload.ItemList[0].Qty, 2.5);
  assert.equal(payload.ItemList[0].Discount, 752.62);
  assert.equal(payload.ItemList[0].CgstAmt, 106.37);
  assert.equal(payload.ItemList[0].SgstAmt, 106.37);
  assert.equal(payload.ItemList[1].Unit, 'PCS');
  assert.equal(payload.ItemList[2].Unit, 'PCS');
  assert.equal(payload.ItemList[3].Unit, 'MTR');
  assert.equal(payload.ValDtls.TotInvVal, invoice.netValue);
  assert.equal(payload.ValDtls.RndOffAmt, invoice.roundOff);
});

test('supports the saved display-key line shape used by the Sales Invoice form', () => {
  const invoice = fixture();
  invoice.items = [{ 'Item Name': 'Cotton fabric', 'HSN Code': '520811', UOM: 'MTR', QTY: 2.5,
    'GST Slab': '5%', 'Unit Rate': 2003, 'Before Tax': 4254.88, 'CGST Amount': 106.37, 'SGST Amount': 106.37, 'Net Amount': 4467.62 }];
  assert.equal(buildINV01(invoice, { seller, buyer }).ItemList[0].AssAmt, 4254.88);
});

test('validates an inclusive RSP without adding GST twice', () => {
  const invoice = { ...fixture(), items: [{ ...line, qty: 1, unitRate: 105, beforeTax: 100,
    cgst: 2.5, sgst: 2.5, igst: 0, netAmount: 105, taxInclusive: true }],
  taxableValue: 100, cgstTotal: 2.5, sgstTotal: 2.5, igstTotal: 0, roundOff: 0, netValue: 105 };
  const payload = buildINV01(invoice, { seller, buyer });
  assert.equal(payload.ItemList[0].UnitPrice, 100);
  assert.equal(payload.ValDtls.TotInvVal, 105);
});

test('rejects invoice totals and provider-specific GST and HSN discrepancies', () => {
  assert.throws(() => buildINV01({ ...fixture(), netValue: 1 }, { seller, buyer }), /Invoice total is 1 in ERP/);
  assert.throws(() => buildINV01(fixture([{ ...line, unitRate: 2000 }]), { seller, buyer }), /CGST \(106.22\).*SGST \(106.21\)/);
  assert.throws(() => buildINV01(fixture([{ ...line, hsn: '5208' }]), { seller, buyer }), /six digits/);
  assert.equal(validGstin('29AADCG4992P1ZX'), false);
});

test('corrects the reported rounding pattern on saved Sales Invoice lines without changing the payable amount', () => {
  const quantities = [114, 94, 152, 138, 90, 69, 152, 86, 79, 109, 125, 154, 123, 120, 90, 95, 83, 112, 152, 114];
  const invoice = {
    salesInvoiceNo: 'TEST/0209', invoiceDate: new Date(),
    ...applyStoreTotals(quantities.map(qty => ({ ...line, qty: qty / 10, unitRate: 349, hsn: '500790', discountPct: 0 })),
      { roundInvoice: false }),
  };
  // Regular Sales Invoices also store imported Delivery Challan lines under display keys.
  invoice.items = invoice.items.map(row => ({
    'Item Name': row.itemName, 'HSN Code': row.hsn, UOM: row.uom, QTY: row.qty, 'GST Slab': '5%',
    'Unit Rate': row.unitRate, 'Before Tax': row.beforeTax, 'CGST Amount': row.cgst, 'SGST Amount': row.sgst, 'Net Amount': row.netAmount,
  }));
  assert.equal(invoice.taxableValue, 78559.9);
  assert.throws(() => buildINV01(invoice, { seller, buyer }), /CGST \(99.47\).*SGST \(99.46\)/);
  const { fields, preview } = salesInvoiceRounding(invoice);
  assert.deepEqual(preview, {
    lineCount: 12, netValue: 82487.92,
    before: { taxableValue: 78559.9, cgst: 1964.07, sgst: 1963.95, roundOff: 0 },
    after: { taxableValue: 78559.9, cgst: 1964.04, sgst: 1964.04, roundOff: -0.06 },
  });
  const corrected = { ...invoice, ...fields };
  const payload = buildINV01(corrected, { seller, buyer });
  assert.deepEqual(payload.ValDtls, {
    AssVal: 78559.9, CgstVal: 1964.04, SgstVal: 1964.04, IgstVal: 0, RndOffAmt: -0.06, TotInvVal: 82487.92,
  });
  assert.ok(payload.ItemList.every(row => row.CgstAmt === row.SgstAmt));
  assert.deepEqual(fields.items.map(row => row.QTY), invoice.items.map(row => row.QTY));
  assert.equal(invoice.items[0]['CGST Amount'], 99.47);
  assert.equal(invoice.items[0]['SGST Amount'], 99.46);
  assert.equal(salesInvoiceRounding(corrected), null);
});

test('moves a misplaced header round-off out of the assessable value without altering saved lines', () => {
  const base = fixture([{ ...line, qty: 1, unitRate: 100, discountPct: 0 }]);
  for (const [adjustment, savedRoundOff] of [[-0.06, 0], [0.12, 0.12]]) {
    const invoice = { ...base, taxableValue: 100 + adjustment, roundOff: savedRoundOff, netValue: 105 + adjustment };
    const correction = salesInvoiceRounding(invoice);
    assert.equal(correction.preview.lineCount, 0);
    assert.equal(correction.preview.before.taxableValue, invoice.taxableValue);
    assert.equal(correction.preview.after.taxableValue, 100);
    assert.equal(correction.fields.roundOff, adjustment);
    assert.deepEqual(correction.fields.items, invoice.items);

    const corrected = { ...invoice, ...correction.fields };
    const payload = buildINV01(corrected, { seller, buyer });
    assert.equal(payload.ItemList[0].AssAmt, 100);
    assert.equal(payload.ItemList[0].Discount, 0);
    assert.equal(payload.ValDtls.AssVal, 100);
    assert.equal(payload.ValDtls.RndOffAmt, adjustment);
    assert.equal(payload.ValDtls.TotInvVal, invoice.netValue);
    const print = storeInvoicePresentation(corrected);
    assert.equal(print.discount, 0);
    assert.equal(print.taxRows[0].beforeTax, 100);
    assert.equal(salesInvoiceRounding(corrected), null);
  }
});

test('rounds the final payable amount to the nearest rupee on the 0.50 boundary', () => {
  for (const [value, payableAmount, adjustment] of [
    [945955.49, 945955, -0.49],
    [945955.5, 945956, 0.5],
    [945955.51, 945956, 0.49],
    [945955.64, 945956, 0.36],
    [945956, 945956, 0],
    [0.49, 0, -0.49],
    [0.5, 1, 0.5],
  ]) {
    const result = finalPayableRounding(value);
    assert.equal(result.payableAmount, payableAmount);
    assert.equal(result.adjustment, adjustment);
  }
});

test('keeps payable rounding separate through GST correction and INV-01 totals', () => {
  const quantities = [114, 94, 152, 138, 90, 69, 152, 86, 79, 109, 125, 154, 123, 120, 90, 95, 83, 112, 152, 114];
  const invoice = {
    salesInvoiceNo: 'TEST/0210', invoiceDate: new Date(),
    ...applyStoreTotals(quantities.map(qty => ({ ...line, qty: qty / 10, unitRate: 349, hsn: '500790', discountPct: 0 })),
      { roundInvoice: false }),
  };
  invoice.items = invoice.items.map(row => ({
    'Item Name': row.itemName, 'HSN Code': row.hsn, UOM: row.uom, QTY: row.qty, 'GST Slab': '5%',
    'Unit Rate': row.unitRate, 'Before Tax': row.beforeTax, 'CGST Amount': row.cgst, 'SGST Amount': row.sgst, 'Net Amount': row.netAmount,
  }));
  const { fields } = salesInvoiceRounding(invoice, { allocateLineRoundOff: true });
  // Stored document after creation: round off -0.06 unchanged, payable 82488.00.
  const payable = finalPayableRounding(invoice.netValue);
  const stored = { ...invoice, ...fields, payableRounding: payable.adjustment, netValue: payable.payableAmount };
  assert.equal(stored.roundOff, -0.06);
  assert.equal(stored.payableRounding, 0.08);
  assert.equal(stored.netValue, 82488);

  const payload = buildINV01(stored, { seller, buyer });
  assert.deepEqual(payload.ValDtls, {
    AssVal: 78559.9, CgstVal: 1964.04, SgstVal: 1964.04, IgstVal: 0, RndOffAmt: 0.02, TotInvVal: 82488,
  });
  assert.equal(salesInvoiceRounding(stored, { allocateLineRoundOff: true }), null);
});

test('rounding correction skips interstate GST and refuses inconsistent saved tax or totals', () => {
  const invoice = fixture([{ ...line, unitRate: 2000 }]);
  assert.equal(salesInvoiceRounding({ ...invoice, netValue: invoice.netValue + 1 }), null);
  assert.equal(salesInvoiceRounding({ ...invoice, taxableValue: invoice.taxableValue - 0.06 }), null);
  assert.equal(salesInvoiceRounding({ ...invoice, cgstTotal: invoice.cgstTotal + 1 }), null);
  assert.equal(salesInvoiceRounding({ ...invoice, items: [{ ...invoice.items[0], cgst: 104, sgst: 108.43 }] }), null);
  assert.equal(salesInvoiceRounding(fixture([{ ...line, unitRate: 2000 }], 'igst')), null);
});

test('keeps Inter Store line pricing, profit share and stock references while assigning the tax rounding difference', () => {
  const items = [{ ...line, qty: 11.4, unitRate: 349, discountPct: 0,
    lineProfitShare: 130, stockMoves: [{ qty: 11.4, barcodeId: 'fixture' }] }];
  const original = { invoiceNo: 'TEST/0209', invoiceDate: new Date(), gstMode: 'cgst_sgst',
    ...applyStoreTotals(items, { roundInvoice: false }) };
  const { fields } = salesInvoiceRounding(original, { allocateLineRoundOff: true });
  const [corrected] = fields.items;
  assert.equal(corrected.beforeTax, 3978.6);
  assert.equal(corrected.unitRate, 349);
  assert.equal(corrected.cgst, 99.47);
  assert.equal(corrected.sgst, 99.47);
  assert.equal(corrected.lineProfitShare, 130);
  assert.deepEqual(corrected.stockMoves, items[0].stockMoves);
  assert.equal(corrected.invoiceRoundOff, -0.01);
  assert.equal(fields.roundOff, -0.01);
  assert.equal(buildINV01({ ...original, ...fields }, { seller, buyer }).ValDtls.TotInvVal, original.netValue);
});

test('evaluates IRN and E-Way Bill independently and flags unknown registration rules', () => {
  assert.deepEqual((({ required, ewbRequired }) => [required, ewbRequired])(
    invoiceEligibility(fixture(), { seller, buyer, registration: { turnoverCrore: 8 } })), [true, false]);
  const remote = { ...buyer, gstin: '07AADCG4992P1ZV', stateCode: '07', pin: 110001, city: 'Delhi' };
  const invoice = fixture([{ ...line, unitRate: 28000 }], 'igst');
  assert.deepEqual((({ required, ewbRequired }) => [required, ewbRequired])(
    invoiceEligibility(invoice, { seller, buyer: remote, registration: { turnoverCrore: 2 } })), [false, true]);
  assert.equal(buildINV01(invoice, { seller, buyer: remote }).ItemList[0].IgstAmt, 2973.95);
  assert.match(invoiceEligibility(fixture(), { seller, buyer, registration: {} }).invoiceError, /turnover/);
});

test('checks registered identity, environment and signature for imported responses', t => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const previous = process.env.GSTZEN_IRP_SIGNING_PUBLIC_KEYS;
  process.env.GSTZEN_IRP_SIGNING_PUBLIC_KEYS = JSON.stringify({ demo: publicKey.export({ format: 'pem', type: 'spki' }) });
  t.after(() => {
    if (previous === undefined) delete process.env.GSTZEN_IRP_SIGNING_PUBLIC_KEYS;
    else process.env.GSTZEN_IRP_SIGNING_PUBLIC_KEYS = previous;
  });
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = value => {
    const body = encode({ alg: 'RS256', kid: 'demo' }) + '.' + encode({ data: JSON.stringify(value), iss: 'NIC Sandbox' });
    return body + '.' + sign('RSA-SHA256', Buffer.from(body), privateKey).toString('base64url');
  };
  const payload = buildINV01(fixture(), { seller, buyer });
  const Irn = 'e'.repeat(64);
  const invoiceData = { Irn, AckNo: 112610280786170, AckDt: '2026-12-15 13:56:00' };
  const qrData = { Irn, DocNo: payload.DocDtls.No, DocDt: payload.DocDtls.Dt, DocTyp: 'INV',
    SellerGstin: seller.gstin, BuyerGstin: buyer.gstin, TotInvVal: payload.ValDtls.TotInvVal };
  const result = recoveredInvoiceResponse({ SignedInvoice: token(invoiceData), SignedQRCode: token(qrData) });
  assert.equal(readInvoiceResponse(result, payload, 'sandbox').ackNo, '112610280786170');
  assert.throws(() => readInvoiceResponse(result, payload, 'production'), /environment/);
  assert.throws(() => recoveredInvoiceResponse({ ...result, SignedQRCode: result.SignedQRCode.replace(/\.[^.]+$/, '.tampered') }), /could not be verified/);
});

test('parses GSTZen E-Way Bill validity in India time and rejects Part A without validity', () => {
  assert.equal(gstDate('26/12/2026 11:59:00 PM').toISOString(), '2026-12-26T18:29:00.000Z');
  assert.equal(readEwbResponse({ EwbStatus: 'GEN', EwbNo: 111013006425, EwbValidTill: '2026-12-26 23:59:00' }).ewbNo, '111013006425');
  assert.throws(() => readEwbResponse({ EwbStatus: 'GEN', EwbNo: 111013006425 }), /Part B/);
});

test('blocks a production label and marks uncertain network outcomes for reconciliation', async t => {
  const original = { ...process.env };
  t.after(() => {
    for (const key of Object.keys(process.env)) if (!(key in original)) delete process.env[key];
    Object.assign(process.env, original);
  });
  Object.assign(process.env, { GSTZEN_ENABLED: 'true', GSTZEN_ENV: 'production', GSTZEN_PRODUCTION_ENABLED: 'false',
    GSTZEN_BASE_URL: 'https://my.gstzen.in', GSTZEN_API_TOKEN: 'test', GSTZEN_SANDBOX_GSTINS: seller.gstin });
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('socket closed'); });
  await assert.rejects(gstzenRequest('invoice', { sellerGstin: seller.gstin }), /disabled/);
  assert.equal(fetch.mock.callCount(), 0);
  process.env.GSTZEN_ENV = 'sandbox';
  await assert.rejects(gstzenRequest('invoice', { sellerGstin: seller.gstin, data: { BuyerDtls: { Gstin: buyer.gstin } } }), /sandbox test set/);
  await assert.rejects(gstzenRequest('invoice', { sellerGstin: seller.gstin }), { kind: 'RECONCILIATION_REQUIRED' });
  assert.equal(fetch.mock.callCount(), 1);
});

test('preserves statutory lines when the sum of the original GST does not equal the grouped tax', () => {
  const qtys = [11.4, 11.2, 10.9, 11.5, 11.1, 11.6, 11.3, 11.0, 11.2, 11.4, 11.1, 11.3, 11.5, 11.2, 11.0, 11.4, 11.3, 11.1, 11.2, 11.4];
  const baseLine = { itemCode: '10.CTNSLK-SL', itemName: '10.CTNSLK-SL', hsn: '500790', uom: 'MTR', unitRate: 349, gstPct: 5 };
  const rawItems = qtys.map((qty, idx) => ({ ...baseLine, barcodeNo: `12A${1000 + idx}`, qty }));
  const totals = applyStoreTotals(rawItems, { mode: 'cgst_sgst', roundInvoice: true });
  const inv = {
    invoiceNo: 'TFW/26/0209',
    invoiceDate: new Date('2026-12-16'),
    gstMode: 'cgst_sgst',
    ...totals,
    ...salesInvoiceRounding({ ...totals, invoiceNo: 'TFW/26/0209', gstMode: 'cgst_sgst' }, { allocateLineRoundOff: true })?.fields,
  };
  const consolidated = buildINV01(inv, { seller, buyer, consolidate: true });
  assert.deepEqual(consolidated.ItemList, buildINV01(inv, { seller, buyer }).ItemList);
  assert.equal(consolidated.ValDtls.CgstVal, inv.cgstTotal);
  assert.equal(consolidated.ValDtls.SgstVal, inv.sgstTotal);
  assert.equal(consolidated.ValDtls.TotInvVal, inv.netValue);
});

test('consolidates differing rates for statutory submission when the weighted gross, discount and GST reconcile', () => {
  const base = { ...line, itemCode: 'FABRIC', qty: 1, unitRate: 100, discountPct: 0 };
  const invoice = fixture([base, { ...base, qty: 3, unitRate: 150, discountPct: 20 }, { ...base, hsn: '500790' }]);
  const original = buildINV01(invoice, { seller, buyer });
  const grouped = buildINV01(invoice, { seller, buyer, consolidate: true });
  assert.equal(original.ItemList.length, 3);
  assert.equal(grouped.ItemList.length, 2);
  const [merged] = grouped.ItemList;
  assert.deepEqual([merged.Qty, merged.UnitPrice, merged.TotAmt, merged.Discount, merged.AssAmt], [4, 137.5, 550, 90, 460]);
  assert.deepEqual([merged.CgstAmt, merged.SgstAmt, merged.TotItemVal], [11.5, 11.5, 483]);
  assert.deepEqual(grouped.ValDtls, original.ValDtls);

  const precision = fixture([{ ...base, qty: 100, unitRate: 1, gstPct: 0 }, { ...base, qty: 101, unitRate: 2, gstPct: 0 }]);
  assert.equal(buildINV01(precision, { seller, buyer, consolidate: true }).ItemList.length, 2);
});

test('statutory printing uses the registered lines and amounts from the signed invoice', () => {
  const base = { ...line, itemCode: 'FABRIC', qty: 1, unitRate: 100, discountPct: 0 };
  const invoice = fixture([base, { ...base, unitRate: 200 }]);
  const registered = buildINV01(invoice, { seller, buyer });
  const Irn = 'e'.repeat(64);
  const token = Buffer.from(JSON.stringify({ iss: 'NIC', data: JSON.stringify({ Irn, ...registered }) })).toString('base64url');
  const doc = { ...invoice, einvoice: { status: 'GENERATED', irn: Irn, signedInvoice: 'header.' + token + '.signature' } };
  const print = signedInvoicePrintData(doc);
  assert.deepEqual(print.items.map(item => [item.serialNumber, item.unitRate, item.beforeTax]), [['1', 100, 100], ['2', 200, 200]]);
  assert.equal(print.netValue, registered.ValDtls.TotInvVal);
  assert.equal(buildINV01(invoice, { seller, buyer, consolidate: true }).ItemList.length, 1);
  assert.equal(signedInvoicePrintData({ ...doc, invoiceNo: 'INV/999' }), null);
});

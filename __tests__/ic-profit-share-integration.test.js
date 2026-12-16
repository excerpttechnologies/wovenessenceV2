/* Integration tests for Inter-Company Profit Sharing DC, Receiver Stock
   Valuation, Historical Protection, and Master Report logic.

   Run with:
     node --import ./scripts/aliasRegister.mjs --test __tests__/ic-profit-share-integration.test.js */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeStoreLine, GST_MODE } from '@/lib/storeSell';

import {
  extractBarcodePricingInputs,
  gstRateAtPrice,
  resolveRegularChallanRate,
  splitGstByBusinesses,
} from '@/lib/icProfitSharing';

it('uses the receiving customer price list and rejects unavailable configured rates', () => {
  const item = { rsp: 500, wsp: 350 };
  const barcode = { retailPrice: 550, dpPrice: 275 };
  assert.equal(resolveRegularChallanRate('ON RSP', item, barcode), 500);
  assert.equal(resolveRegularChallanRate('ON WSP', item, barcode), 350);
  assert.equal(resolveRegularChallanRate('ON DP', item, barcode), 275);
  assert.equal(resolveRegularChallanRate('ON WSP', { rsp: 500 }, barcode), null);
});
import { buildReceiverBarcodeDoc, shipChallanStock } from '@/lib/icStock';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import { validate } from '@/lib/validate';
import StockMovement from '@/models/StockMovement';
import { Types } from 'mongoose';
import {
  FIELDS,
  computeLine,
  computeTotals,
} from '@/app/admin/transaction/intercompanysell/deliverychallan/fields';
import {
  mapIcDcDocumentsToReportRows,
  filterAndSortIcDcReportRows,
  computeIcDcReportTotals,
} from '@/lib/masterReportIcDc';
import { computeProfitShareRate } from '@/lib/profitSharePricing';

it('validates the cleaned challan header without overwriting historical fields on edit', () => {
  const history = {
    customerWaybill: ['/uploads/waybill.pdf'], customerAddress: 'Saved address',
    salesPersonId: 'sales-person', agentId: 'agent', salesTerm: 'After Tax', logisticId: 'logistic',
  };
  const header = {
    toBusinessId: 'destination', toLocationId: 'destination-store', customerGstn: '29ABCDE1234F1Z5',
    dcDate: '2026-12-11', stockPointId: 'source-point', remarks: 'Updated remarks',
  };
  const create = validate(FIELDS, header);
  const edit = validate(FIELDS, { ...history, ...header });
  assert.equal(create.ok, true);
  assert.deepEqual(edit, create);
  assert.equal(edit.doc.remarks, header.remarks);
  for (const field of Object.keys(history)) assert.equal(Object.hasOwn(edit.doc, field), false);
});

it('uses Inter Store split rounding for new standard Inter Company challan lines', () => {
  for (const mode of Object.values(GST_MODE)) {
    const row = { qty: 2.75, unitRate: 100.23, discountPct: 7.5, gstPct: 5, gstMode: mode };
    assert.deepEqual(computeLine(row), computeStoreLine(row, { mode }));
  }
});

it('scopes barcode and item-code lookup to current source stock with legacy location fallback', () => {
  const filter = challanSourceFilter({ businessId: 'source', locationId: 'warehouse', stockPoint: 'main' });
  assert.deepEqual(filter.$expr.$and, [
    { $eq: [{ $toString: { $ifNull: ['$currentBusinessId', '$businessId'] } }, 'source'] },
    { $eq: [{ $toString: { $ifNull: ['$currentLocationId', '$locationId'] } }, 'warehouse'] },
    { $in: [{ $toString: '$currentStockPointId' }, [null, 'main']] },
  ]);
});

it('dispatches only source stock and passes the transaction to deductions and ledger writes', async (t) => {
  const id = () => new Types.ObjectId();
  const businessId = id();
  const locationId = id();
  const stockPointId = id();
  const challan = { _id: id(), businessId, locationId, stockPointId, toLocationId: id() };
  const local = { _id: id(), barcodeNo: 'TEST-SOURCE', qtyNum: 2.75, currentBusinessId: businessId, currentLocationId: locationId, currentStockPointId: stockPointId };
  const foreign = [
    { ...local, _id: id(), currentBusinessId: id() },
    { ...local, _id: id(), currentLocationId: id() },
    { ...local, _id: id(), currentStockPointId: id() },
  ];
  const session = {};
  let deductions = 0;
  let movements = 0;
  t.mock.method(BarcodeLabel, 'createIndexes', async () => []);
  t.mock.method(BarcodeLabel.collection, 'find', () => ({ toArray: async () => [local, ...foreign] }));
  t.mock.method(BarcodeLabel.collection, 'bulkWrite', async (ops, options) => {
    deductions += ops.length;
    assert.equal(options.session, session);
    assert.equal(String(ops[0].updateOne.filter._id), String(local._id));
    assert.equal(ops[0].updateOne.update.$inc.qtyNum, -2.5);
    return { modifiedCount: ops.length };
  });
  t.mock.method(StockMovement, 'insertMany', async (docs, options) => {
    assert.equal(options.session, session);
    movements += docs.length;
  });
  const dispatch = (qty) => shipChallanStock({
    challan, lines: [{ barcodeNo: local.barcodeNo, qty }], strictSource: true, dbSession: session,
  });
  await assert.rejects(dispatch(3));
  assert.equal(deductions, 0);
  const [shipped] = await dispatch(2.5);
  assert.equal(deductions, 1);
  assert.equal(movements, 1);
  assert.deepEqual(shipped.stockMoves, [{ barcodeId: String(local._id), qty: 2.5 }]);
});
describe('Barcode pricing extraction & GST resolution', () => {
  it('extracts finalNet and offerPrice directly when present', () => {
    const out = extractBarcodePricingInputs({
      barcodeNo: '9A1001',
      purRate: '1000',
      disc: '7',
      finalNet: '930',
      retailPrice: '1800',
      disc2: '10',
      offerPrice: '1620',
    });
    assert.equal(out.netCost, 930);
    assert.equal(out.offerPrice, 1620);
  });

  it('computes netCost from purRate & disc and offerPrice from retailPrice & rspOfferPct when derived fields are blank', () => {
    const out = extractBarcodePricingInputs({
      barcodeNo: '9A1002',
      purRate: '1000',
      disc: '7',
      finalNet: '',
      retailPrice: '1800',
      rspOfferPct: '10',
      offerPrice: '',
    });
    assert.equal(out.netCost, 930);
    assert.equal(out.offerPrice, 1620);
  });

  it('falls back offerPrice to retailPrice when RSP Offer % is blank, and returns null when both offerPrice and retailPrice are missing', () => {
    const fallbackOffer = extractBarcodePricingInputs({
      barcodeNo: '9A1003',
      finalNet: '930',
      retailPrice: '1800',
      offerPrice: '',
    });
    assert.equal(fallbackOffer.netCost, 930);
    assert.equal(fallbackOffer.offerPrice, 1800);

    const missingOffer = extractBarcodePricingInputs({
      barcodeNo: '9A1003B',
      finalNet: '930',
      retailPrice: '',
      offerPrice: '',
    });
    assert.equal(missingOffer.netCost, 930);
    assert.equal(missingOffer.offerPrice, null);

    const missingNet = extractBarcodePricingInputs({
      barcodeNo: '9A1004',
      finalNet: '',
      purRate: '',
      offerPrice: '1620',
    });
    assert.equal(missingNet.netCost, null);
    assert.equal(missingNet.offerPrice, 1620);
  });

  it('resolves price-dependent HSN tax slabs separately for offerPrice and transferRate', () => {
    const tax5 = { _id: 't5', taxName: 'GST 5%', igst: 5, cgst: 2.5, sgst: 2.5 };
    const tax12 = { _id: 't12', taxName: 'GST 12%', igst: 12, cgst: 6, sgst: 6 };
    const gstInfo = {
      slabs: [
        { amountFrom: 0, amountTo: 1000, gstTaxNameId: 't5' },
        { amountFrom: 1000.01, amountTo: null, gstTaxNameId: 't12' },
      ],
      taxById: new Map([['t5', tax5], ['t12', tax12]]),
      fallbackGstPct: null,
    };

    const atOffer = gstRateAtPrice(gstInfo, 1620);
    assert.equal(atOffer.gstRate, 12);

    const atTransfer = gstRateAtPrice(gstInfo, 980);
    assert.equal(atTransfer.gstRate, 5);
  });

  it('splits GST into CGST+SGST for intra-state and IGST for inter-state GSTINs', () => {
    const intra = splitGstByBusinesses({
      gstRate: 5,
      fromBusiness: { gstin: '29AAAAA0000A1Z5' },
      toBusiness: { gstin: '29BBBBB0000B1Z5' },
    });
    assert.deepEqual(intra, { igstPct: 0, cgstPct: 2.5, sgstPct: 2.5 });

    const inter = splitGstByBusinesses({
      gstRate: 5,
      fromBusiness: { gstin: '29AAAAA0000A1Z5' },
      toBusiness: { gstin: '27CCCCC0000C1Z5' },
    });
    assert.deepEqual(inter, { igstPct: 5, cgstPct: 0, sgstPct: 0 });
  });
});

describe('IC DC line totals & non-Profit-Sharing regression', () => {
  it('preserves non-Profit-Sharing RSP line maths identically', () => {
    const line = computeLine({
      unitRate: 1800,
      qty: 2,
      discountPct: 10,
      roffDiscount: 20,
      igstPct: 0,
      cgstPct: 2.5,
      sgstPct: 2.5,
    });
    assert.equal(line.discount, 180);
    assert.equal(line.finalRate, 1600);
    assert.equal(line.beforeTax, 3200);
    assert.equal(line.cgst, 80);
    assert.equal(line.sgst, 80);
    assert.equal(line.netAmount, 3360);
  });

  it('computes Profit Sharing DC document totals accurately', () => {
    const calc = computeProfitShareRate({ netCost: 930, offerPrice: 1620, gstRate: 5, sharePct: 25 });
    const totals = computeTotals([{
      unitRate: calc.transferRate,
      qty: 1,
      discountPct: 0,
      roffDiscount: 0,
      igstPct: 0,
      cgstPct: 2.5,
      sgstPct: 2.5,
    }]);
    assert.equal(totals.taxableValue, 1083.21);
    assert.equal(totals.cgstTotal, 27.08);
    assert.equal(totals.sgstTotal, 27.08);
    assert.equal(totals.netValue, 1137);
  });
});

describe('Receiver-side stock valuation (lib/icStock.js)', () => {
  const srcRow = {
    _id: '6712a3b4c5d6e7f8091a2b3c',
    barcodeNo: '9A1001',
    itemCode: 'ITEM-1',
    purRate: '1000',
    disc: '7',
    finalNet: '930',
    retailPrice: '1800',
    offerPrice: '1620',
    encodedPurRate: 'ABC',
    finYear: '2026-2027',
  };

  it('writes Profit Sharing transferRate into receiver purRate, finalNet, and hsrPurPrice', () => {
    const doc = buildReceiverBarcodeDoc({
      src: srcRow,
      challan: {
        _id: '6712a3b4c5d6e7f8091a2b99',
        dcNo: 'DC/26-27/TF/1001',
        toBusinessId: '6712a3b4c5d6e7f8091a2b11',
        toLocationId: '6712a3b4c5d6e7f8091a2b22',
        finYear: '2026-2027',
      },
      line: {
        priceMode: 'PROFIT_SHARING',
        transferRate: 1083.21,
      },
      qty: 2.5,
    });

    assert.equal(doc.purRate, '1083.21');
    assert.equal(doc.finalNet, '1083.21');
    assert.equal(doc.hsrPurPrice, 1083.21);
    assert.equal(doc.disc, '');
    assert.equal(doc.encodedPurRate, '');
    assert.equal(doc.retailPrice, '1800');
    assert.equal(doc.offerPrice, '1620');
    assert.equal(doc.qtyNum, 2.5);
    assert.equal(doc.status, BARCODE_STATUS.IN_STOCK);
    assert.equal(doc.sourceBarcodeId, '6712a3b4c5d6e7f8091a2b3c');
    assert.equal(doc.icChallanId, '6712a3b4c5d6e7f8091a2b99');
  });

  it('preserves sender purRate/finalNet/disc on non-Profit-Sharing DCs (regression)', () => {
    const doc = buildReceiverBarcodeDoc({
      src: srcRow,
      challan: {
        _id: '6712a3b4c5d6e7f8091a2b88',
        dcNo: 'DC/26-27/TF/1002',
        toBusinessId: '6712a3b4c5d6e7f8091a2b11',
        toLocationId: '6712a3b4c5d6e7f8091a2b22',
      },
      line: {
        unitRate: 1800,
      },
      qty: 1,
    });

    assert.equal(doc.purRate, '1000');
    assert.equal(doc.finalNet, '930');
    assert.equal(doc.disc, '7');
    assert.equal(doc.encodedPurRate, 'ABC');
  });
});

describe('Master Report IC DC & Profit Sharing integration', () => {
  const bizMap = new Map([
    ['b1', 'Temple Fabrics'],
    ['b2', 'HSR Store'],
    ['b3', 'JNR Store'],
  ]);
  const ps25 = computeProfitShareRate({ netCost: 930, offerPrice: 1620, gstRate: 5, sharePct: 25, qty: 2 });
  const ps35 = computeProfitShareRate({ netCost: 930, offerPrice: 1620, gstRate: 5, sharePct: 35, qty: 1 });

  const sampleChallans = [
    {
      _id: 'dc1',
      dcNo: 'DC/26-27/TF/1001',
      dcDate: '2026-11-10T00:00:00.000Z',
      businessId: 'b1',
      toBusinessId: 'b2',
      customerId: 'c1',
      customerName: 'HSR Franchise',
      contactTypeName: 'B2B INTERSTORES',
      priceList: 'ON Profit Sharing',
      profitSharingPercent: 25,
      priceMode: 'PROFIT_SHARING',
      items: [{
        itemName: 'Banarasi Saree',
        itemCode: 'BS-01',
        barcodeNo: '9A1001',
        hsn: '5007',
        qty: 2,
        uom: 'PC',
        priceMode: 'PROFIT_SHARING',
        sharePct: 25,
        netCost: ps25.netCost,
        offerPrice: ps25.offerPrice,
        gstRate: 5,
        challanGstRate: 5,
        outputGst: ps25.outputGst,
        assessableValue: ps25.assessableValue,
        margin: ps25.margin,
        profitShare: ps25.profitShare,
        lineProfitShare: 306.42,
        transferRate: ps25.transferRate,
        beforeTax: ps25.taxableAmount,
        cgstAmount: 54.16,
        sgstAmount: 54.16,
        igstAmount: 0,
        netAmount: ps25.lineTotal,
      }],
    },
    {
      _id: 'dc2',
      dcNo: 'DC/26-27/TF/1002',
      dcDate: '2026-11-12T00:00:00.000Z',
      businessId: 'b1',
      toBusinessId: 'b2',
      customerId: 'c1',
      customerName: 'HSR Franchise',
      contactTypeName: 'B2B INTERSTORES',
      priceList: 'ON Profit Sharing',
      profitSharingPercent: 35,
      priceMode: 'PROFIT_SHARING',
      items: [{
        itemName: 'Kanjeevaram Saree',
        itemCode: 'KS-02',
        barcodeNo: '9A1002',
        hsn: '5007',
        qty: 1,
        uom: 'PC',
        priceMode: 'PROFIT_SHARING',
        sharePct: 35,
        netCost: ps35.netCost,
        offerPrice: ps35.offerPrice,
        gstRate: 5,
        challanGstRate: 5,
        outputGst: ps35.outputGst,
        assessableValue: ps35.assessableValue,
        margin: ps35.margin,
        profitShare: ps35.profitShare,
        lineProfitShare: ps35.profitShare,
        transferRate: ps35.transferRate,
        beforeTax: ps35.taxableAmount,
        cgstAmount: 28.62,
        sgstAmount: 28.61,
        igstAmount: 0,
        netAmount: ps35.lineTotal,
      }],
    },
    // Historical non-Profit-Sharing DC without snapshot fields
    {
      _id: 'dc3',
      dcNo: 'DC/26-27/TF/1000',
      dcDate: '2026-10-05T00:00:00.000Z',
      businessId: 'b1',
      toBusinessId: 'b3',
      items: [{
        itemName: 'Old Silk Saree',
        itemCode: 'OS-01',
        barcodeNo: '8A0900',
        hsn: '5007',
        qty: 1,
        uom: 'PC',
        unitRate: 1500,
        finalRate: 1500,
        beforeTax: 1500,
        cgstPct: 2.5,
        sgstPct: 2.5,
        cgstAmount: 37.5,
        sgstAmount: 37.5,
        netAmount: 1575,
      }],
    },
  ];

  it('maps saved snapshots without recalculating historical DCs and handles older non-PS DCs safely', () => {
    const rows = mapIcDcDocumentsToReportRows(sampleChallans, { businessNameById: bizMap });
    assert.equal(rows.length, 3);

    // DC1 keeps its historical 25% snapshot even though DC2 has 35%
    assert.equal(rows[0].sharePct, 25);
    assert.equal(rows[0].transferRate, 1083.21);
    assert.equal(rows[0].lineProfitShare, 306.42);
    assert.equal(rows[0].priceMode, 'PROFIT_SHARING');

    assert.equal(rows[1].sharePct, 35);
    assert.equal(rows[1].transferRate, 1144.5);

    // Historical non-PS DC
    assert.equal(rows[2].priceMode, 'STANDARD');
    assert.equal(rows[2].sharePct, null);
    assert.equal(rows[2].netCost, null);
    assert.equal(rows[2].profitShare, null);
    assert.equal(rows[2].transferRate, 1500);
    assert.equal(rows[2].finalTotal, 1575);
  });

  it('filters by PROFIT_SHARING, date range, company, and search, and computes accurate non-double-counted totals', () => {
    const rows = mapIcDcDocumentsToReportRows(sampleChallans, { businessNameById: bizMap });

    const psOnly = filterAndSortIcDcReportRows(rows, { priceMode: 'PROFIT_SHARING' });
    assert.equal(psOnly.length, 2);
    assert.ok(psOnly.every((r) => r.priceMode === 'PROFIT_SHARING'));

    const psTotals = computeIcDcReportTotals(psOnly);
    assert.equal(psTotals.totalDocuments, 2);
    assert.equal(psTotals.totalQty, 3);
    assert.equal(psTotals.totalProfitShare, 520.92); // 306.42 + 214.50
    // Final total must NOT add profitShare a second time
    assert.equal(psTotals.totalTaxableValue, Math.round((ps25.taxableAmount + ps35.taxableAmount) * 100) / 100);
    assert.equal(psTotals.totalTransactionValue, Math.round((ps25.lineTotal + ps35.lineTotal) * 100) / 100);

    const octOnly = filterAndSortIcDcReportRows(rows, {
      fromDate: new Date('2026-10-01T00:00:00.000Z'),
      toDate: new Date('2026-10-31T23:59:59.999Z'),
    });
    assert.equal(octOnly.length, 1);
    assert.equal(octOnly[0].dcNo, 'DC/26-27/TF/1000');

    const searched = filterAndSortIcDcReportRows(rows, { search: 'Kanjeevaram' });
    assert.equal(searched.length, 1);
    assert.equal(searched[0].dcNo, 'DC/26-27/TF/1002');
  });
});

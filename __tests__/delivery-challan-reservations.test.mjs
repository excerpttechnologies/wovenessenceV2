import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import mongoose, { Types } from 'mongoose';
import { BarcodeLabel } from '../lib/barcodeLabel.js';
import { loadUnits, scanBarcode, sellUnits, withTransaction } from '../lib/inventory.js';
import { planChallanReservations, releaseChallanReservations, syncChallanReservations, validateChallanReservations } from '../lib/deliveryChallanReservations.js';
import { postStoreInvoiceLine, settleStoreReceipt } from '../lib/storeStock.js';
import StoreDeliveryChallan, { DC_STATUS, MODULE } from '../models/StoreDeliveryChallan.js';
import StockMovement from '../models/StockMovement.js';

const uri = process.env.DC_RESERVATION_TEST_URI;
const oid = () => new Types.ObjectId();
const byCode = (barcodeNo, location) => BarcodeLabel.findOne({ barcodeNo, currentLocationId: location }).lean();

test('delivery challan reservations use transaction-safe stock ownership', { skip: !uri }, async () => {
  const testUrl = new URL(uri);
  assert.equal(testUrl.protocol, 'mongodb:');
  assert.ok(['127.0.0.1', 'localhost'].includes(testUrl.hostname), 'Use a local MongoDB replica set.');
  const database = 'dc_reservations_test_' + oid();
  testUrl.pathname = '/' + database;
  await mongoose.connect(testUrl.toString(), { autoIndex: false });
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    assert.ok(hello.setName, 'Reservations require a replica set.');
    await Promise.all([BarcodeLabel.createCollection(), StockMovement.createCollection(), StoreDeliveryChallan.createCollection()]);
    const business = oid();
    const location = oid();
    const otherLocation = oid();
    const stockPointId = oid();
    const otherPoint = oid();
    const destination = { toLocationId: oid(), toBusinessId: oid(), toStockPointId: oid() };
    const actor = { name: 'Test Operator' };
    const ageingDate = new Date('2026-08-18T00:00:00.000Z');
    const seed = async (barcodeNo, qtyNum, extras = {}) => {
      const row = { _id: oid(), barcodeNo, qtyNum, qty: String(qtyNum), status: 'IN_STOCK', itemCode: 'FABRIC',
        businessId: String(business), currentLocationId: location, currentStockPointId: stockPointId, stockDate: ageingDate, ...extras };
      await BarcodeLabel.collection.insertOne(row);
      return row;
    };
    const draft = (dcNo, items) => ({
      _id: oid(), module: MODULE, dcType: 'transfer', postingStage: 'invoice', status: DC_STATUS.PENDING,
      dcNo, businessId: business, locationId: location, stockPointId, ...destination,
      items: items.map(item => ({ lineId: String(oid()), billedQty: 0, ...item })),
    });
    const save = (dc) => withTransaction(async session => {
      const [saved] = await StoreDeliveryChallan.create([dc], { session });
      await syncChallanReservations(saved, { session, user: actor });
      return saved.toObject();
    });
    const scan = (code, at = location) => scanBarcode({ code, businessId: business, locationId: at, intent: 'SELL' });
    const a = await seed('DCMTR', 10, { uom: 'MTR', batchType: 'batch' });
    const siblingPoint = await seed('DCMTR', 2, { currentStockPointId: otherPoint, uom: 'MTR', batchType: 'batch' });
    await seed('DCMTR', 4, { currentLocationId: otherLocation, uom: 'MTR', batchType: 'batch' });
    await seed('DCPC', 1, { uom: 'PC', batchType: 'unique' });
    await seed('DCBATCH', 7, { uom: 'PC', batchType: 'batch' });
    await seed('DCCUT', 2.5, { uom: 'MTR', batchType: 'unique' });

    const concurrent = await Promise.allSettled([
      save(draft('DC-1', [{ barcodeNo: 'DCMTR', qty: 6 }])),
      save(draft('DC-2', [{ barcodeNo: 'DCMTR', qty: 6 }])),
    ]);
    const winner = concurrent.find(result => result.status === 'fulfilled').value;
    assert.equal(concurrent.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(concurrent.find(result => result.status === 'rejected').reason.code, 'BARCODE_LOCKED');
    assert.equal((await BarcodeLabel.findById(a._id).lean()).qtyNum, 10);
    assert.equal((await BarcodeLabel.findById(siblingPoint._id).lean()).dcReservation.qty, 0);
    assert.equal((await scan('DCMTR', otherLocation)).availableQty, 4);
    await assert.rejects(scan('DCMTR'), { code: 'BARCODE_LOCKED', dcNo: winner.dcNo });
    await assert.rejects(loadUnits(['DCMTR'], { businessId: business, locationId: location, posSale: true }), { code: 'BARCODE_LOCKED' });
    await assert.rejects(sellUnits({ units: [a], invoice: { _id: oid(), businessId: business }, locationId: location,
      user: actor, qtyByUnit: new Map([[String(a._id), 1]]) }), /changed by another till/);
    assert.equal(await StockMovement.countDocuments(), 0);

    const edit = (changes) => withTransaction(async session => {
      await StoreDeliveryChallan.updateOne({ _id: winner._id }, { $set: { items: changes } }, { session });
      await syncChallanReservations({ ...winner, items: changes }, { session, user: actor, event: 'edited' });
    });
    await assert.rejects(edit([{ barcodeNo: 'DCMTR', qty: 99 }]), /Insufficient available stock/);
    assert.equal((await byCode('DCMTR', location)).dcReservation.qty, 6);
    await edit([{ barcodeNo: 'DCPC', qty: 1, billedQty: 0 }]);
    assert.equal((await scan('DCMTR')).availableQty > 0, true);
    await assert.rejects(scan('DCPC'), { code: 'BARCODE_LOCKED' });
    await withTransaction(async session => {
      await StoreDeliveryChallan.updateOne({ _id: winner._id }, { $set: { status: DC_STATUS.CANCELLED } }, { session });
      await releaseChallanReservations(winner._id, { session, user: actor });
    });
    assert.equal((await scan('DCPC')).availableQty, 1);
    assert.equal((await StoreDeliveryChallan.findById(winner._id).lean()).reservationHistory.at(-1).action, 'cancelled');

    const dcA = await save(draft('DC-3', [{ barcodeNo: 'DCMTR', qty: 6, uom: 'MTR' }, { barcodeNo: 'DCPC', qty: 1, uom: 'PC' }]));
    const dcB = await save(draft('DC-4', [{ barcodeNo: 'DCBATCH', qty: 2, uom: 'PC' }, { barcodeNo: 'DCCUT', qty: 1.25, uom: 'MTR' }]));
    const invoice = { _id: oid(), businessId: business, locationId: location, ...destination, stockReceiptDeferred: true };
    const post = (docs, fail) => withTransaction(async session => {
      const items = [];
      for (const dc of docs) {
        await validateChallanReservations(dc, session);
        for (const line of dc.items) {
          items.push({ ...line, challanId: dc._id, stockMoves: await postStoreInvoiceLine({ invoice, challan: dc, line, user: actor, session }) });
        }
      }
      if (fail) throw new Error('Invoice save failed');
      return items;
    });
    await assert.rejects(post([dcA, dcB], true), /Invoice save failed/);
    assert.equal(await StockMovement.countDocuments(), 0);
    assert.equal((await byCode('DCMTR', location)).qtyNum, 10);
    await assert.rejects(scan('DCMTR'), { code: 'BARCODE_LOCKED' });
    invoice.items = await post([dcA, dcB], false);
    assert.equal((await byCode('DCMTR', location)).qtyNum, 4);
    assert.equal((await byCode('DCBATCH', location)).qtyNum, 5);
    assert.equal((await byCode('DCCUT', location)).qtyNum, 1.25);
    assert.equal(await StockMovement.countDocuments(), 4);
    await assert.rejects(post([dcA, dcB], false), /missing a valid reservation/);
    const dest = await BarcodeLabel.findOne({ storeInvoiceId: String(invoice._id), barcodeNo: 'DCMTR' }).lean();
    assert.equal(dest.status, 'IN_TRANSIT');
    assert.equal(dest.dcReservation, undefined);
    assert.equal(dest.stockDate.toISOString(), ageingDate.toISOString());
    for (const dc of [dcA, dcB]) {
      await withTransaction(session => settleStoreReceipt({ invoice, challan: dc, session, user: actor }));
      await withTransaction(session => settleStoreReceipt({ invoice, challan: dc, session, user: actor }));
    }
    assert.equal((await BarcodeLabel.findById(dest._id).lean()).status, 'IN_STOCK');
    assert.equal(await StockMovement.countDocuments(), 8);

    const legacy = await seed('DCLEGACY', 5);
    const verifiedOld = draft('LEGACY-1', [{ barcodeNo: 'DCLEGACY', barcodeId: String(legacy._id), qty: 2 }]);
    await StoreDeliveryChallan.create(verifiedOld);
    const disputed = await seed('DISPUTED', 3);
    const legacyLine = { barcodeNo: 'DISPUTED', barcodeId: String(disputed._id), qty: 1 };
    await StoreDeliveryChallan.create([draft('LEGACY-2', [legacyLine]), draft('LEGACY-3', [legacyLine])]);
    const reconcile = flags => {
      const run = spawnSync(process.execPath, ['--import', './scripts/aliasRegister.mjs', './scripts/reconcileDeliveryChallanReservations.mjs', ...flags],
        { env: { ...process.env, MONGODB_URI: testUrl.toString() }, encoding: 'utf8' });
      assert.equal(run.status, 0, run.stderr);
      return JSON.parse(run.stdout);
    };
    const preview = reconcile([]);
    assert.equal(preview.mode, 'dry-run');
    assert.equal(preview.report.find(row => row.dcNo === 'LEGACY-1')?.decision, 'eligible');
    assert.equal((await BarcodeLabel.findById(legacy._id).lean()).dcReservation, undefined);
    const report = reconcile(['--apply']);
    assert.equal(report.report.find(row => row.dcNo === 'LEGACY-1')?.decision, 'reserved');
    assert.equal(report.report.find(row => row.dcNo === 'LEGACY-2')?.decision, 'conflict');
    assert.equal((await BarcodeLabel.findById(legacy._id).lean()).dcReservation.qty, 2);
    assert.equal((await BarcodeLabel.findById(disputed._id).lean()).dcReservation, undefined);
    await assert.rejects(planChallanReservations(draft('DC-5', [{ barcodeNo: 'DCLEGACY', qty: 1 }])), { code: 'BARCODE_LOCKED' });
  } finally {
    await mongoose.disconnect();
  }
});

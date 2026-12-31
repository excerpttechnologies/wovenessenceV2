import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { isValidObjectId } from 'mongoose';
import { barcodeKey, barcodeSpellings } from '@/lib/barcodeValue';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import { blockedInterStoreStock } from '@/lib/interStoreStockAvailability';
import { r2 } from '@/lib/storeSell';
import StoreDeliveryChallan, { DC_STATUS } from '@/models/StoreDeliveryChallan';

export const BARCODE_LOCKED = 'BARCODE_LOCKED';
export const unreservedStock = { 'dcReservation.dcId': { $exists: false } };

export class ChallanStockError extends Error {
  constructor(message, { code = 'DC_STOCK_UNAVAILABLE', barcodeNo, dcNo } = {}) {
    super(message);
    this.name = 'ChallanStockError';
    this.code = code;
    this.status = 409;
    if (barcodeNo) this.barcodeNo = barcodeNo;
    if (dcNo) this.dcNo = dcNo;
  }
}

export function barcodeLocked(row) {
  const barcodeNo = row.barcodeNo || row.barcodeGenerated || '';
  const { dcNo } = row.dcReservation;
  return new ChallanStockError(
    'BARCODE LOCKED: ' + barcodeNo + ' is reserved against ' + dcNo
      + ' (Pending Sales Invoice). Complete or cancel that Delivery Challan before using this barcode.',
    { code: BARCODE_LOCKED, barcodeNo, dcNo },
  );
}

export function otherReservation(rows, dcId = null) {
  return rows.find(row => row.dcReservation?.dcId && String(row.dcReservation.dcId) !== String(dcId));
}

export function challanStockResponse(err) {
  return Response.json({ error: err.message, code: err.code, barcodeNo: err.barcodeNo, dcNo: err.dcNo }, { status: err.status });
}

export async function guardInvoiceBarcodes(items, { businessId, locationId }, session = null) {
  const spellings = [...new Set(items.flatMap(line => barcodeSpellings(line?.barcodeNo || line?.barcode))
    .flatMap(exactSpellings))];
  const ids = items.map(line => line?.barcodeId).filter(isValidObjectId);
  if (!spellings.length && !ids.length) return;
  const locked = await BarcodeLabel.findOne({
    'dcReservation.dcId': { $exists: true },
    ...(businessId ? { 'dcReservation.businessId': String(businessId) } : {}),
    ...(locationId ? { 'dcReservation.locationId': String(locationId) } : {}),
    $or: [{ _id: { $in: ids } }, { barcodeNo: { $in: spellings } },
      { barcodeGenerated: { $in: spellings } }, { oldBarcode: { $in: spellings } }],
  }).session(session).lean();
  if (locked) throw barcodeLocked(locked);
}

export function requireReservationTransaction(session) {
  if (!session) throw new ChallanStockError('Saving a stock reservation requires a database transaction.');
}

const isSourcePoint = (row, point) => !row.currentStockPointId || String(row.currentStockPointId) === String(point);
const labelCode = row => row.barcodeNo || row.barcodeGenerated;

function exactSpellings(code) {
  return [...new Set([code, code.toUpperCase(), code.toLowerCase()])];
}

async function sourceRows(challan, code, session) {
  const spelling = exactSpellings(String(code || '').trim());
  return BarcodeLabel.find({
    ...challanSourceFilter(challan),
    $or: [{ barcodeNo: { $in: spelling } }, { barcodeGenerated: { $in: spelling } }],
    status: BARCODE_STATUS.IN_STOCK, qtyNum: { $gt: 0 },
  }).sort({ createdAt: 1, _id: 1 }).session(session).lean();
}

export async function planChallanReservations(challan, session = null) {
  if (!challan.businessId || !challan.locationId || !challan.stockPointId) {
    throw new ChallanStockError('The source business, location and stock point are required to reserve stock.');
  }
  const allocations = [];
  const seen = new Set();
  for (const line of challan.items || []) {
    if (!(Number(line.qty) > 0)) throw new ChallanStockError('Invalid stock quantity on ' + challan.dcNo + '.');
    let qty = r2(Number(line.qty) - (Number(line.billedQty) || 0));
    if (qty === 0) continue;
    const key = barcodeKey(line.barcodeNo).toUpperCase();
    if (!key || !Number.isFinite(qty) || qty < 0 || seen.has(key)) {
      throw new ChallanStockError('Invalid or repeated barcode on the Delivery Challan: ' + line.barcodeNo);
    }
    seen.add(key);
    const rows = (await sourceRows(challan, line.barcodeNo, session))
      .filter(row => barcodeKey(labelCode(row)).toUpperCase() === key);
    const reserved = otherReservation(rows, challan._id);
    if (reserved) throw barcodeLocked(reserved);
    const blocked = await blockedInterStoreStock(rows, session);
    for (const row of rows) {
      if (blocked.has(String(row._id))) continue;
      const capacity = Math.floor((Number(row.qtyNum) + 1e-8) * 100) / 100;
      const take = isSourcePoint(row, challan.stockPointId) ? Math.min(qty, capacity) : 0;
      allocations.push({ row, qty: take, key });
      qty = r2(qty - take);
    }
    if (qty > 0) throw new ChallanStockError('Insufficient available stock to reserve barcode ' + line.barcodeNo + '.', { barcodeNo: line.barcodeNo });
  }
  return allocations;
}

export async function validateChallanReservations(challan, session) {
  requireReservationTransaction(session);
  const rows = await BarcodeLabel.find({
    ...challanSourceFilter({ ...challan, stockPoint: String(challan.stockPointId || '') }),
    'dcReservation.dcId': challan._id, 'dcReservation.qty': { $gt: 0 },
    status: BARCODE_STATUS.IN_STOCK,
  }).session(session).lean();
  const blocked = await blockedInterStoreStock(rows, session);
  const totals = new Map();
  for (const row of rows) {
    const { barcodeKey: key, qty } = row.dcReservation;
    if (qty > row.qtyNum || blocked.has(String(row._id))) {
      throw new ChallanStockError('Reserved stock changed for barcode ' + labelCode(row) + ' on ' + challan.dcNo + '.');
    }
    totals.set(key, r2((totals.get(key) || 0) + qty));
  }
  for (const line of challan.items || []) {
    const remaining = r2(Number(line.qty) - (Number(line.billedQty) || 0));
    const key = barcodeKey(line.barcodeNo).toUpperCase();
    if (remaining !== (totals.get(key) || 0)) {
      throw new ChallanStockError('Barcode ' + line.barcodeNo + ' is missing a valid reservation on ' + challan.dcNo + '.');
    }
    totals.delete(key);
  }
  if (totals.size) throw new ChallanStockError('Unexpected reserved stock on ' + challan.dcNo + '.');
}

function auditRows(rows) {
  return rows.map(row => ({ stockId: row._id, barcodeNo: labelCode(row), qty: row.dcReservation.qty }));
}

export async function syncChallanReservations(challan, { session, user, event = 'reserved' }) {
  requireReservationTransaction(session);
  const codes = [...new Set((challan.items || []).filter(line => Number(line.qty) > (Number(line.billedQty) || 0))
    .flatMap(line => exactSpellings(String(line.barcodeNo || '').trim())))];
  const peers = await StoreDeliveryChallan.find({
    _id: { $ne: challan._id }, businessId: challan.businessId, locationId: challan.locationId,
    postingStage: 'invoice', dcType: { $ne: 'return' }, receivingStatus: { $ne: 'rejected' },
    status: { $in: [DC_STATUS.PENDING, DC_STATUS.PARTIAL] }, 'items.barcodeNo': { $in: codes },
  }).select('dcNo items.barcodeNo items.qty items.billedQty').session(session).lean();
  for (const peer of peers) {
    const line = peer.items.find(item => codes.includes(item.barcodeNo) && Number(item.qty) > (Number(item.billedQty) || 0));
    if (line) throw barcodeLocked({ barcodeNo: line.barcodeNo, dcReservation: { dcNo: peer.dcNo } });
  }
  const allocations = await planChallanReservations(challan, session);
  const previous = await BarcodeLabel.find({ 'dcReservation.dcId': challan._id }).session(session).lean();
  const keep = new Set(allocations.map(({ row }) => String(row._id)));
  const released = previous.filter(row => !keep.has(String(row._id)));
  const at = new Date();
  const by = user?.name || user?.email || '';
  const writes = allocations.map(({ row, qty, key }) => ({
    updateOne: {
      filter: {
        _id: row._id, status: BARCODE_STATUS.IN_STOCK, qtyNum: row.qtyNum,
        $or: [unreservedStock, { 'dcReservation.dcId': challan._id }],
      },
      update: { $set: { dcReservation: {
        dcId: challan._id, dcNo: challan.dcNo, barcodeKey: key,
        businessId: String(challan.businessId), locationId: String(challan.locationId),
        qty, reservedAt: row.dcReservation?.reservedAt || at, reservedBy: row.dcReservation?.reservedBy || by,
      } } },
    },
  }));
  if (writes.length) {
    const { matchedCount } = await BarcodeLabel.collection.bulkWrite(writes, { session });
    if (matchedCount !== writes.length) throw new ChallanStockError('Source stock changed while reserving the Delivery Challan. Reload it and retry.');
  }
  if (released.length) {
    await BarcodeLabel.collection.updateMany({ _id: { $in: released.map(row => row._id) }, 'dcReservation.dcId': challan._id },
      { $unset: { dcReservation: '' } }, { session });
  }
  await StoreDeliveryChallan.updateOne({ _id: challan._id }, { $push: { reservationHistory: {
    action: event, at, by, released: auditRows(released),
    reserved: allocations.map(({ row, qty }) => ({ stockId: row._id, barcodeNo: labelCode(row), qty })),
  } } }, { session });
}

export async function releaseChallanReservations(challanId, { session, user }) {
  requireReservationTransaction(session);
  const filter = { 'dcReservation.dcId': challanId };
  const rows = await BarcodeLabel.find(filter).session(session).lean();
  if (!rows.length) return;
  await BarcodeLabel.collection.updateMany(filter, { $unset: { dcReservation: '' } }, { session });
  await StoreDeliveryChallan.updateOne({ _id: challanId }, { $push: { reservationHistory: {
    action: 'cancelled', at: new Date(), by: user?.name || user?.email || '', released: auditRows(rows),
  } } }, { session });
}

export async function consumeChallanReservation({ challan, line, moves, invoice, user, session }) {
  requireReservationTransaction(session);
  const filter = { 'dcReservation.dcId': challan._id, 'dcReservation.barcodeKey': barcodeKey(line.barcodeNo).toUpperCase() };
  const outstanding = await BarcodeLabel.collection.findOne({ ...filter, 'dcReservation.qty': { $gt: 0 } }, { session, projection: { _id: 1 } });
  if (!outstanding) await BarcodeLabel.collection.updateMany(filter, { $unset: { dcReservation: '' } }, { session });
  await StoreDeliveryChallan.updateOne({ _id: challan._id }, { $push: { reservationHistory: {
    action: 'invoiced', at: new Date(), by: user?.name || user?.email || '', invoiceId: invoice._id,
    consumed: moves.map(move => ({ stockId: move.barcodeId, barcodeNo: line.barcodeNo, qty: move.qty })),
  } } }, { session });
}

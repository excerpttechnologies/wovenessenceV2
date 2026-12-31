import mongoose from 'mongoose';
import { barcodeKey } from '../lib/barcodeValue.js';
import {
  ChallanStockError, planChallanReservations, requireReservationTransaction, syncChallanReservations,
} from '../lib/deliveryChallanReservations.js';
import { withTransaction } from '../lib/inventory.js';
import StoreDeliveryChallan, { DC_STATUS, MODULE } from '../models/StoreDeliveryChallan.js';
import StoreSalesInvoice from '../models/StoreSalesInvoice.js';
import StockMovement from '../models/StockMovement.js';

const flags = process.argv.slice(2);
if (flags.some(flag => !['--dry-run', '--apply'].includes(flag)) || flags.includes('--dry-run') && flags.includes('--apply')) {
  throw new Error('Use --dry-run or --apply.');
}
const apply = flags.includes('--apply');
if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI before running this command.');

const pending = {
  module: MODULE, postingStage: 'invoice', dcType: { $ne: 'return' },
  status: { $in: [DC_STATUS.PENDING, DC_STATUS.PARTIAL] }, receivingStatus: { $ne: 'rejected' },
};
const ownerKey = (doc, line) => [
  String(doc.businessId), String(doc.locationId), barcodeKey(line.barcodeNo).toUpperCase(),
].join('|');

function pendingOwners(docs) {
  const owners = new Map();
  for (const doc of docs) {
    for (const line of doc.items || []) {
      if (Number(line.qty) <= (Number(line.billedQty) || 0)) continue;
      const key = ownerKey(doc, line);
      if (!owners.has(key)) owners.set(key, new Map());
      owners.get(key).set(String(doc._id), doc.dcNo);
    }
  }
  return owners;
}

async function inspect(challan, owners, session = null) {
  const base = { id: String(challan._id), dcNo: challan.dcNo, businessId: challan.businessId,
    locationId: challan.locationId, barcodes: (challan.items || []).map(line => line.barcodeNo) };
  const result = (decision, reason, evidence) => ({ ...base, decision, reason, evidence });
  if (!challan.items?.length) return result('conflict', 'No barcode lines.');
  if (challan.reservationHistory?.length) return result('existing', 'Reservation history exists. Use the regular challan workflow to resolve it.');
  const duplicates = challan.items.flatMap(line => {
    const matches = owners.get(ownerKey(challan, line));
    return matches?.size > 1 ? [{ barcode: line.barcodeNo, dcs: [...matches.values()] }] : [];
  });
  if (duplicates.length) return result('conflict', 'Barcode appears on multiple pending DCs in the same location.', duplicates);
  if (challan.status === DC_STATUS.PARTIAL || challan.salesInvoiceId || challan.items.some(line => Number(line.billedQty) > 0)
    || await StoreSalesInvoice.exists({ deliveryChallanIds: challan._id, status: { $ne: 'cancelled' } }).session(session)) {
    return result('conflict', 'Invoice or billed quantity already exists.');
  }
  if (!challan.createdAt) return result('conflict', 'No creation timestamp to verify prior stock use.');

  let plan;
  try {
    plan = await planChallanReservations(challan, session);
  } catch (err) {
    if (!(err instanceof ChallanStockError)) throw err;
    return result('conflict', err.message);
  }
  if (plan.some(({ row }) => row.dcReservation?.dcId)) return result('conflict', 'Stock already carries reservation data.');
  const exactIds = challan.items.map(line => String(line.barcodeId || '')).filter(mongoose.isValidObjectId);
  const exactUnits = plan.filter(({ qty }) => qty > 0);
  if (exactIds.length !== challan.items.length || challan.items.some(line =>
    !exactUnits.some(({ row }) => String(row._id) === String(line.barcodeId)))) {
    return result('conflict', 'An original barcode stock record is absent, moved, or no longer eligible.');
  }
  if (exactUnits.some(({ row }) =>
    row.sales?.some(sale => sale.at && new Date(sale.at) >= new Date(challan.createdAt)))) {
    return result('conflict', 'An original stock row was billed after the challan was saved.');
  }
  const movement = await StockMovement.findOne({
    qty: { $lt: 0 }, fromLocationId: challan.locationId,
    barcodeId: { $in: [...new Set([...exactIds, ...exactUnits.map(({ row }) => String(row._id))])]
      .map(id => new mongoose.Types.ObjectId(id)) },
    $or: [{ at: { $gte: challan.createdAt } }, { createdAt: { $gte: challan.createdAt } }],
  }).select('barcodeNo type at refModel refNo').session(session).lean();
  if (movement) return result('conflict', 'An outward stock movement occurred after the challan was saved.', movement);
  return result('eligible', 'Current stock and transaction history verified.', exactUnits.map(({ row, qty }) => ({
    stockId: row._id, barcodeNo: row.barcodeNo, qty,
  })));
}

await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, autoCreate: false });
try {
  const challans = await StoreDeliveryChallan.find(pending).sort({ createdAt: 1, _id: 1 }).lean();
  const owners = pendingOwners(challans);
  const report = [];
  for (const challan of challans) {
    let outcome = await inspect(challan, owners);
    if (apply && outcome.decision === 'eligible') {
      try {
        outcome = await withTransaction(async (session) => {
          requireReservationTransaction(session);
          const current = await StoreDeliveryChallan.findOne({
            ...pending, _id: challan._id, updatedAt: challan.updatedAt,
          }).session(session).lean();
          if (!current) return { ...outcome, decision: 'conflict', reason: 'Challan changed during reconciliation.' };
          const peers = await StoreDeliveryChallan.find({
            ...pending, businessId: current.businessId, locationId: current.locationId,
          }).session(session).lean();
          const checked = await inspect(current, pendingOwners(peers), session);
          if (checked.decision !== 'eligible') return checked;
          await syncChallanReservations(current, { session, user: { name: 'DC reconciliation' }, event: 'reconciled' });
          return { ...checked, decision: 'reserved' };
        });
      } catch (error) {
        if (!(error instanceof ChallanStockError)) throw error;
        outcome = { ...outcome, decision: 'conflict', reason: error.message };
      }
    }
    report.push(outcome);
  }
  const counts = Object.fromEntries(['eligible', 'reserved', 'existing', 'conflict'].map(decision =>
    [decision, report.filter(item => item.decision === decision).length]));
  console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', database: mongoose.connection.name, counts, report }, null, 2));
} finally {
  await mongoose.disconnect();
}

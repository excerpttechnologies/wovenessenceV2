import { isValidObjectId } from 'mongoose';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import Grc from '@/models/Grc';
import StockMovement, { MOVEMENT_TYPES } from '@/models/StockMovement';
import { stockAgeReference } from '@/lib/stockAge';

export const AGE_STOCK_FIELDS = 'stockDate grcNo createdAt businessId finYear sourceBarcodeId parentBarcodeId rootBarcodeId icChallanId storeChallanId storeInvoiceId';
const str = (value) => String(value || '');
const sourceId = (row) => str(row.sourceBarcodeId || row.parentBarcodeId || (str(row.rootBarcodeId) !== str(row._id) ? row.rootBarcodeId : ''));
const transferred = (row) => Boolean(sourceId(row) || row.icChallanId || row.storeChallanId || row.storeInvoiceId);

function grcDateFor(row, candidates) {
  const company = candidates.filter((grc) => str(grc.businessId) === str(row.businessId));
  const year = company.filter((grc) => grc.finYear && grc.finYear === row.finYear);
  const matching = year.length ? year : company.length ? company : candidates;
  const dates = new Map(matching.filter((grc) => grc.grcDate).map((grc) => [String(grc.grcDate), grc.grcDate]));
  return dates.size === 1 ? dates.values().next().value : null;
}

/** Stock date first, then the original receipt and the original row's creation date. */
export async function loadIncentiveStockDates(rows, session = null) {
  const byId = new Map(rows.map((row) => [str(row._id), row]));
  let frontier = rows;
  const loaded = new Set(byId.keys());
  while (frontier.length) {
    const ids = [...new Set(frontier.filter((row) => !row.stockDate).map(sourceId))]
      .filter((id) => isValidObjectId(id) && !loaded.has(id));
    if (!ids.length) break;
    ids.forEach((id) => loaded.add(id));
    frontier = await BarcodeLabel.find({ _id: { $in: ids } }).select(AGE_STOCK_FIELDS).session(session).lean();
    frontier.forEach((row) => byId.set(str(row._id), row));
  }

  const withoutDate = [...byId.values()].filter((row) => !row.stockDate);
  const movementIds = withoutDate.filter((row) => !row.grcNo && !transferred(row)).map((row) => row._id);
  const movements = movementIds.length ? await StockMovement.find({ barcodeId: { $in: movementIds },
    type: MOVEMENT_TYPES.GRC_IN, refModel: 'grc', refId: { $ne: null },
  }).select('barcodeId refId').session(session).lean() : [];
  const receiptByBarcode = new Map();
  for (const move of movements) {
    const key = str(move.barcodeId);
    const ids = receiptByBarcode.get(key) || new Set();
    ids.add(str(move.refId));
    receiptByBarcode.set(key, ids);
  }

  const grcNos = [...new Set(withoutDate.map((row) => row.grcNo).filter(Boolean))];
  const grcIds = [...new Set(movements.map((move) => move.refId))];
  const filters = [];
  if (grcNos.length) filters.push({ grcNumber: { $in: grcNos } });
  if (grcIds.length) filters.push({ _id: { $in: grcIds } });
  const receipts = filters.length ? await Grc.find({ $or: filters })
    .select('grcNumber grcDate businessId finYear').session(session).lean() : [];
  const receiptById = new Map(receipts.map((grc) => [str(grc._id), grc]));
  const receiptsByNo = new Map();
  for (const receipt of receipts) {
    const group = receiptsByNo.get(receipt.grcNumber) || [];
    group.push(receipt);
    receiptsByNo.set(receipt.grcNumber, group);
  }

  function resolve(row) {
    const visited = new Set();
    const chain = [];
    while (row && !visited.has(str(row._id))) {
      if (row.stockDate) return row.stockDate;
      visited.add(str(row._id));
      chain.push(row);
      row = byId.get(sourceId(row));
    }
    for (const origin of chain.reverse()) {
      const ids = receiptByBarcode.get(str(origin._id));
      const receiptDate = ids?.size === 1 ? receiptById.get(ids.values().next().value)?.grcDate : null;
      const grcDate = receiptDate || grcDateFor(origin, receiptsByNo.get(origin.grcNo) || []);
      if (grcDate) return grcDate;
    }
    const original = chain[0];
    return original && !transferred(original) ? stockAgeReference({ createdAt: original.createdAt }) : null;
  }

  return new Map(rows.map((row) => [str(row._id), resolve(row)]));
}

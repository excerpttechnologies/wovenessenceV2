import { isValidObjectId } from 'mongoose';
import Grt from '@/models/Grt';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { barcodeLocked } from '@/lib/deliveryChallanReservations';
import { barcodeKey } from '@/lib/barcodeValue';
import { loadGrtPurchaseMetadata } from '@/lib/grtPurchaseMeta';
import { grtLinkKey, grtPurchaseReturnCandidates, grtSourceMetadata, loadGrtPurchaseReturns, warehouseGrtLinkKey } from '@/lib/grtPurchaseReturns';
import { returnReasonError, returnReasonFields, returnText } from '@/lib/purchaseReturnReasons';

const idOf = (value) => String(value ?? '');

export function grtStockScope({ businessId, locationId }) {
  return {
    $and: [
      { $or: [{ currentBusinessId: businessId }, { currentBusinessId: null, businessId }] },
      { $or: [{ currentLocationId: locationId }, { currentLocationId: null, locationId }] },
    ],
  };
}

export function grtStockOwned(unit, { businessId, locationId, supplierId }) {
  return idOf(unit.currentBusinessId || unit.businessId) === idOf(businessId)
    && idOf(unit.currentLocationId || unit.locationId) === idOf(locationId)
    && idOf(unit.supplierId) === idOf(supplierId);
}

/** Extract numeric stock quantity from a BarcodeLabel document. */
export function stockQtyOf(row) {
  if (!row) return 0;
  const raw = row.qtyNum !== undefined && row.qtyNum !== null && row.qtyNum !== ''
    ? row.qtyNum
    : row.qty;
  if (raw === undefined || raw === null || raw === '') return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** True when a BarcodeLabel unit is currently in stock (not sold, void, in transit, etc.). */
export function isBarcodeInStock(row) {
  if (!row) return false;
  return !row.status || row.status === BARCODE_STATUS.IN_STOCK;
}

/**
 * Sum previously returned quantities from saved GRTs, keyed by BarcodeLabel `_id`
 * and fallback normalized barcode string (never double-counting items matched by `_id`).
 */
export async function loadReturnedQuantities({
  businessId,
  supplierId,
  excludeGrtId,
  knownLabelIds,
} = {}) {
  const query = {};
  if (businessId && isValidObjectId(String(businessId))) query.businessId = businessId;
  if (supplierId && isValidObjectId(String(supplierId))) query.supplierId = supplierId;
  if (excludeGrtId && isValidObjectId(String(excludeGrtId))) {
    query._id = { $ne: excludeGrtId };
  }

  const grts = await Grt.find(query).select('items').lean();
  const byId = new Map();
  const byBarcode = new Map();

  for (const grt of grts) {
    const items = Array.isArray(grt?.items) ? grt.items : [];
    for (const item of items) {
      if (item?.purchaseReturnId && !item.warehouseReturnReceipt) continue;
      const qty = Number(item?.qty);
      if (!Number.isFinite(qty) || qty <= 0) continue;

      const idStr = item?._id ? String(item._id) : '';
      const hasKnownId = Boolean(idStr && (!knownLabelIds || knownLabelIds.has(idStr)));
      if (hasKnownId) {
        byId.set(idStr, (byId.get(idStr) || 0) + qty);
        continue;
      }

      const code = barcodeKey(item?.barcodeNo || item?.barcodeGenerated || '');
      if (code) {
        byBarcode.set(code, (byBarcode.get(code) || 0) + qty);
      }
    }
  }

  return { byId, byBarcode };
}

/** Compute remaining returnable quantity for one BarcodeLabel row. */
export function computeReturnableBreakdown(unit, returnedMaps) {
  if (!isBarcodeInStock(unit) || unit.dcReservation?.dcId) {
    return { receivedQty: stockQtyOf(unit), returnedQty: 0, returnableQty: 0 };
  }
  const receivedQty = stockQtyOf(unit);
  if (receivedQty <= 0) {
    return { receivedQty: 0, returnedQty: 0, returnableQty: 0 };
  }

  const idStr = String(unit._id || '');
  const code = barcodeKey(unit.barcodeNo || unit.barcodeGenerated || '');
  const returnedById = idStr ? (returnedMaps?.byId?.get(idStr) || 0) : 0;
  const returnedByCode = code ? (returnedMaps?.byBarcode?.get(code) || 0) : 0;
  const returnedQty = returnedById + returnedByCode;
  const returnableQty = Math.max(0, Number((receivedQty - returnedQty).toFixed(6)));

  return { receivedQty, returnedQty, returnableQty };
}

/**
 * Validate GRT line items before creating or updating a GRT:
 * - Every item must have positive numeric return quantity (> 0).
 * - Each item must have positive remaining returnable quantity and cannot exceed
 *   (receivedQty - previouslyReturnedQty) in MongoDB.
 */
export async function validateGrtReturnItems({
  items,
  businessId,
  locationId,
  supplierId,
  excludeGrtId,
  existingItems = [],
}) {
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, error: 'Select at least one vendor item.' };
  }

  const scope = { businessId, locationId, supplierId, excludeGrtId };
  const fail = (error) => ({ ok: false, error });
  if (![businessId, locationId, supplierId].every((id) => isValidObjectId(idOf(id)))) {
    return fail('Select a business, stock location, and supplier.');
  }
  const availableIds = items.map((item) => idOf(item?._id)).filter(isValidObjectId);
  const codes = items.map((item) => returnText(item?.barcodeNo)).filter(Boolean);
  const lookup = [
    ...(availableIds.length ? [{ _id: { $in: availableIds } }] : []),
    ...(codes.length ? [{ barcodeNo: { $in: codes }, supplierId: idOf(supplierId), ...grtStockScope(scope) }] : []),
  ];
  const [units, returns, returnedMaps] = await Promise.all([
    lookup.length ? BarcodeLabel.find({ $or: lookup }).lean() : [],
    loadGrtPurchaseReturns(scope),
    loadReturnedQuantities(scope),
  ]);
  const metadata = await loadGrtPurchaseMetadata(units, idOf(supplierId));
  const unitById = new Map(units.map((unit) => [idOf(unit._id), unit]));
  const used = new Map();
  const checked = [];
  for (const item of items) {
    const code = barcodeKey(item?.barcodeNo);
    const label = item?.barcodeNo || `Row ${checked.length + 1}`;
    const qty = Number(item?.qty);
    if (!code) return fail(`A barcode is required for ${label}.`);
    if (!Number.isFinite(qty) || qty <= 0) return fail(`Return quantity for "${label}" must be greater than 0.`);

    const id = idOf(item._id);
    const scopedMatches = isValidObjectId(id) ? [] : units.filter((unit) => (
      barcodeKey(unit.barcodeNo) === code && grtStockOwned(unit, scope)
    ));
    const unit = unitById.get(id) || (scopedMatches.length === 1 ? scopedMatches[0] : null);
    if (!unit || barcodeKey(unit.barcodeNo) !== code) return fail(`Barcode "${label}" could not be verified.`);

    const unitId = idOf(unit._id);
    const previous = existingItems.find((old) => idOf(old._id) === id && barcodeKey(old.barcodeNo) === code);
    const meta = metadata.get(unitId);
    const candidates = grtPurchaseReturnCandidates(unit, meta, returns);
    let source;
    if (item.purchaseReturnId) {
      source = candidates.find((entry) => entry.id === idOf(item.purchaseReturnId)
        && entry.lineId === idOf(item.purchaseReturnLineId));
      if (!source) return fail(`The Purchase Return selected for "${label}" is no longer available in this location.`);
    } else if (!previous && candidates.length > 1) {
      return fail(`Select the original Purchase Return for "${label}".`);
    } else if (!previous) {
      source = candidates[0];
    } else if (previous.purchaseReturnId) {
      return fail(`Select the linked Purchase Return for "${label}".`);
    }

    const needsCurrentStock = !source || source.warehouseReturnReceipt;
    if (needsCurrentStock && !grtStockOwned(unit, scope)) {
      return fail(`Barcode "${label}" does not belong to the selected supplier and stock location.`);
    }
    if (needsCurrentStock && unit.dcReservation?.dcId) return fail(barcodeLocked(unit).message);
    const stockQty = needsCurrentStock ? computeReturnableBreakdown(unit, returnedMaps).returnableQty : Infinity;
    const maximumQuantity = Math.min(source?.remaining ?? Infinity, stockQty);
    const key = source?.warehouseReturnReceipt ? warehouseGrtLinkKey(source.id, source.lineId, unitId)
      : source ? grtLinkKey(source.id, source.lineId) : unitId;
    const totalFromStock = needsCurrentStock ? Number(((used.get(unitId) || 0) + qty).toFixed(6)) : 0;
    if (totalFromStock > stockQty) return fail(`Return quantity (${totalFromStock}) for "${label}" exceeds available quantity (${stockQty}).`);
    const requested = Number(((used.get(key) || 0) + qty).toFixed(6));
    if (requested > maximumQuantity) {
      return fail(`Return quantity (${requested}) for "${label}" exceeds available quantity (${maximumQuantity}).`);
    }
    used.set(key, requested);
    if (needsCurrentStock) used.set(unitId, totalFromStock);

    const reason = returnReasonFields(item.returnReason === undefined ? previous || source : item);
    const reasonError = returnReasonError(reason);
    const isHistoricalReason = previous && !previous.returnReason && !item.returnReason && !source;
    if (reasonError && !isHistoricalReason) return fail(`${label}: ${reasonError}`);
    const { sourceReturns, historicalReason, ...savedItem } = item;
    checked.push({
      ...savedItem,
      ...grtSourceMetadata(meta, source),
      ...reason,
      _id: unitId,
      barcodeNo: unit.barcodeNo,
      barcodeGenerated: unit.barcodeGenerated,
      grcId: unit.grcId,
      qty,
      maximumQuantity,
      remarks: returnText(item.remarks) || returnText(previous?.remarks) || returnText(source?.remarks),
      purchaseReturnId: source?.id || '',
      purchaseReturnLineId: source?.lineId || '',
      warehouseReturnReceipt: Boolean(source?.warehouseReturnReceipt),
    });
  }

  return { ok: true, items: checked };
}

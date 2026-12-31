import { Types, isValidObjectId } from 'mongoose';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { barcodeLocked, unreservedStock } from '@/lib/deliveryChallanReservations';
import StockMovement, { MOVEMENT_TYPES } from '@/models/StockMovement';
import { getImageUrl } from '@/lib/imageUrl';
import { fromScaled, roundQty, toScaled } from '@/lib/stockCorrection';

const toId = (v) => (v && isValidObjectId(String(v)) ? new Types.ObjectId(String(v)) : null);

export class StockCorrectionError extends Error {
  constructor(message, status = 409, code = 'CORRECTION_ERROR', details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Resolve the authoritative BarcodeLabel document for a given barcodeNo/id
 * within a business + location scope.
 */
export async function findScopedBarcode({ barcodeId, barcodeNo, businessId, locationId, stockPointId, session }) {
  const q = {};
  if (businessId) q.businessId = String(businessId);
  if (locationId) {
    const locObj = toId(locationId);
    q.$or = [
      { currentLocationId: locObj || locationId },
      { currentLocationId: String(locationId) },
    ];
  }

  let unit = null;
  if (barcodeId && isValidObjectId(String(barcodeId))) {
    unit = await BarcodeLabel.findOne({ _id: toId(barcodeId), ...q }).session(session || null).lean();
  }
  if (!unit && barcodeNo) {
    const rx = new RegExp(`^\\s*${String(barcodeNo).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
    unit = await BarcodeLabel.findOne({ barcodeNo: rx, ...q })
      .sort({ qtyNum: -1, updatedAt: -1 })
      .session(session || null)
      .lean();
  }
  if (!unit && barcodeNo && businessId) {
    // Fallback without location restriction only to report accurate error context
    const elsewhere = await BarcodeLabel.findOne({
      barcodeNo: String(barcodeNo).trim(),
      businessId: String(businessId),
    }).select('_id barcodeNo currentLocationId').session(session || null).lean();
    if (elsewhere) {
      throw new StockCorrectionError(
        `Barcode "${barcodeNo}" is not at the selected location.`,
        409,
        'WRONG_LOCATION'
      );
    }
  }
  if (!unit) {
    throw new StockCorrectionError(`Barcode "${barcodeNo || barcodeId}" was not found.`, 404, 'BARCODE_NOT_FOUND');
  }
  return unit;
}

export function currentStockOf(unit) {
  const n = Number(unit?.qtyNum ?? unit?.qty ?? 0);
  return Number.isFinite(n) ? roundQty(Math.max(0, n)) : 0;
}

export function barcodeImageOf(unit) {
  const raw = unit?.imageUrl || unit?.image || '';
  return raw ? getImageUrl(raw) : '';
}

/**
 * Atomically apply stock correction lines to BarcodeLabel + StockMovement.
 * - Verifies latest stock === originalStock when `verifyOriginal` is true
 *   (used during Admin Accept so stale pending requests never blindly overwrite
 *   stock that changed while waiting for approval).
 * - Updates BarcodeLabel qty/qtyNum to the exact correctedStock (sets VOID only
 *   when correctedStock === 0; keeps IN_STOCK when > 0).
 * - Never writes a movement for zero-difference lines.
 */
export async function applyStockCorrectionLines({
  lines,
  adjustmentDoc,
  businessId,
  locationId,
  finYear,
  reason,
  user,
  verifyOriginal = false,
  session = null,
}) {
  const movements = [];
  const appliedLines = [];
  const conflicts = [];

  for (const line of lines || []) {
    const unit = await findScopedBarcode({
      barcodeId: line.barcodeId,
      barcodeNo: line.barcodeNo,
      businessId,
      locationId,
      stockPointId: line.stockPointId,
      session,
    });

    const latestStock = currentStockOf(unit);
    const expectedOrig = roundQty(line.originalStock);
    if (verifyOriginal && toScaled(latestStock) !== toScaled(expectedOrig)) {
      conflicts.push({
        barcodeNo: unit.barcodeNo || line.barcodeNo,
        originalStock: expectedOrig,
        latestStock,
        requestedPhysicalStock: roundQty(line.physicalStock),
      });
      continue;
    }

    const physicalStock = roundQty(line.physicalStock);
    const diffScaled = toScaled(physicalStock) - toScaled(latestStock);
    const diff = fromScaled(diffScaled);

    if (diffScaled === 0) {
      appliedLines.push({ ...line, barcodeId: String(unit._id), barcodeNo: unit.barcodeNo || line.barcodeNo, imageUrl: line.imageUrl || barcodeImageOf(unit) });
      continue;
    }

    const isAdd = diffScaled > 0;
    const statusBefore = String(unit.status || BARCODE_STATUS.IN_STOCK);
    const statusAfter = physicalStock > 0 ? BARCODE_STATUS.IN_STOCK : BARCODE_STATUS.VOID;

    if (unit.dcReservation?.dcId) throw barcodeLocked(unit);
    const updated = await BarcodeLabel.updateOne(
      { _id: unit._id, ...unreservedStock },
      {
        $set: {
          qty: String(physicalStock),
          qtyNum: physicalStock,
          status: statusAfter,
          currentLocationId: toId(locationId) || unit.currentLocationId,
          currentBusinessId: toId(businessId) || unit.currentBusinessId,
          ...(physicalStock === 0 ? { returnReason: reason || 'Stock Correction' } : {}),
        },
      },
      session ? { session } : {}
    );
    if (!updated.matchedCount) throw new StockCorrectionError('Stock changed for ' + unit.barcodeNo + '. Reload and retry.');

    movements.push({
      businessId: toId(businessId),
      finYear: finYear || '',
      type: isAdd ? MOVEMENT_TYPES.ADJUST_IN : MOVEMENT_TYPES.ADJUST_OUT,
      barcodeId: unit._id,
      barcodeNo: unit.barcodeNo || line.barcodeNo,
      itemId: unit.itemId || toId(line.itemId),
      itemCode: line.itemCode || unit.itemCode || '',
      itemName: line.printDescription || line.itemName || unit.itemName || '',
      uom: line.uom || unit.uom || '',
      batchType: unit.batchType || '',
      qty: diff, // signed: positive for ADJUST_IN, negative for ADJUST_OUT
      fromLocationId: isAdd ? null : toId(locationId),
      toLocationId: isAdd ? toId(locationId) : null,
      statusBefore,
      statusAfter,
      refModel: 'stockAdjustment',
      refId: toId(adjustmentDoc?._id),
      refNo: adjustmentDoc?.adjustmentNo || '',
      reason: `${isAdd ? 'Stock Correction – Added' : 'Stock Correction – Reduced'}: ${reason || ''}`.trim(),
      notes: adjustmentDoc?.salesPersonName ? `Salesperson: ${adjustmentDoc.salesPersonName}` : '',
      userId: toId(user?.id),
      userName: user?.name || '',
      userEmail: user?.email || '',
      at: adjustmentDoc?.adjustmentDate ? new Date(adjustmentDoc.adjustmentDate) : new Date(),
    });

    appliedLines.push({
      ...line,
      barcodeId: String(unit._id),
      barcodeNo: unit.barcodeNo || line.barcodeNo,
      imageUrl: line.imageUrl || barcodeImageOf(unit),
      originalStock: latestStock,
      correctedStock: physicalStock,
      physicalStock,
      addedQuantity: isAdd ? Math.abs(diff) : 0,
      reducedQuantity: isAdd ? 0 : Math.abs(diff),
      correctionDifference: diff,
    });
  }

  if (conflicts.length) {
    throw new StockCorrectionError(
      `Stock changed since submission for ${conflicts.map((c) => `${c.barcodeNo} (was ${c.originalStock}, now ${c.latestStock})`).join(', ')}. Review and resubmit with the latest stock.`,
      409,
      'STOCK_CHANGED',
      { conflicts }
    );
  }

  if (movements.length) {
    await StockMovement.insertMany(movements, session ? { session, ordered: true } : { ordered: true });
  }

  return { appliedLines, movementCount: movements.length };
}

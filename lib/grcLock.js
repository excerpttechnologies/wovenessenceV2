import { isValidObjectId } from 'mongoose';
import Grc from '@/models/Grc';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { checkGrcDependencies } from '@/lib/grcDependencies';
import { hasUnitDownstreamActivity, round3, soldQtyOfUnit } from '@/lib/grcPurchasedQty';

/**
 * Evaluates whether a GRC entry must be locked against edits/deletions/cancellation.
 *
 * Locking triggers:
 * 1. Purchase Invoice generated (`grc.purchaseInvoiceId` is set)
 * 2. GRC cancelled (`grc.accountingStatus === 'reversed'`)
 * 3. Any barcode of this GRC has downstream activity:
 *    - sold (full or partial POS sale via status/sales[]/billingId)
 *    - transferred / received at another branch / IC or Store challan
 *    - split, merged, returned (GRT), or voided
 */
export async function evaluateGrcLock(grcId, { grc = null, barcodeRows = null, checkTransfers = true } = {}) {
  const idStr = String(grcId || '');
  if (!isValidObjectId(idStr)) {
    return {
      locked: false,
      reasons: [],
      message: '',
      hasPurchaseInvoice: false,
      purchaseInvoiceNo: '',
      isCancelled: false,
      hasSales: false,
      soldQty: 0,
      hasTransfers: false,
      transfers: [],
      hasMovedUnits: false,
      movedBarcodes: [],
    };
  }

  const grcDoc = grc || await Grc.findById(idStr)
    .select('grcNumber purchaseInvoiceId accountingStatus')
    .lean();

  if (!grcDoc) {
    return {
      locked: false,
      reasons: [],
      message: '',
      hasPurchaseInvoice: false,
      purchaseInvoiceNo: '',
      isCancelled: false,
      hasSales: false,
      soldQty: 0,
      hasTransfers: false,
      transfers: [],
      hasMovedUnits: false,
      movedBarcodes: [],
    };
  }

  const rows = barcodeRows || await BarcodeLabel.find({ grcId: idStr })
    .select('_id barcodeNo barcodeGenerated status locationId currentLocationId qty qtyNum sales billingId billingNo splitChildCount splitId mergeId returnId parentBarcodeId')
    .lean();

  let purchaseInvoiceNo = '';
  const hasPurchaseInvoice = Boolean(grcDoc.purchaseInvoiceId);
  if (hasPurchaseInvoice && isValidObjectId(String(grcDoc.purchaseInvoiceId))) {
    const inv = await PurchaseInvoice.findById(grcDoc.purchaseInvoiceId)
      .select('purchaseInvoiceNo')
      .lean();
    purchaseInvoiceNo = String(inv?.purchaseInvoiceNo || '').trim();
  }

  const isCancelled = grcDoc.accountingStatus === 'reversed';

  let soldQty = 0;
  let hasSales = false;
  const movedBarcodes = [];

  for (const unit of rows) {
    const unitSold = soldQtyOfUnit(unit);
    if (unitSold > 0) soldQty = round3(soldQty + unitSold);
    if (
      unit.status === BARCODE_STATUS.SOLD
      || (Array.isArray(unit.sales) && unit.sales.some((s) => (Number(s?.qty) || 0) > 0))
      || unit.billingId
      || unit.billingNo
    ) {
      hasSales = true;
    }
    if (hasUnitDownstreamActivity(unit, rows)) {
      movedBarcodes.push(String(unit.barcodeNo || unit.barcodeGenerated || unit._id));
    }
  }

  let hasTransfers = false;
  let transfers = [];
  if (checkTransfers) {
    const dep = await checkGrcDependencies(idStr, grcDoc.grcNumber || '');
    hasTransfers = Boolean(dep?.hasTransfers);
    transfers = Array.isArray(dep?.transfers) ? dep.transfers : [];
  }

  const hasMovedUnits = movedBarcodes.length > 0;
  const reasons = [];
  if (isCancelled) reasons.push('CANCELLED');
  if (hasPurchaseInvoice) reasons.push('PURCHASE_INVOICE');
  if (hasSales) reasons.push('STOCK_SOLD');
  if (hasTransfers) reasons.push('STOCK_TRANSFERRED');
  else if (hasMovedUnits && !hasSales) reasons.push('STOCK_MOVED');

  const parts = [];
  if (isCancelled) parts.push('this GRC has been cancelled');
  if (hasPurchaseInvoice) {
    parts.push(`Purchase Invoice ${purchaseInvoiceNo || String(grcDoc.purchaseInvoiceId)} has already been generated`);
  }
  if (hasSales) {
    parts.push(soldQty > 0 ? `${soldQty} qty from this GRC has been sold` : 'stock from this GRC has been sold');
  }
  if (hasTransfers) {
    const ref = transfers.slice(0, 3).map((t) => `${t.type}: ${t.refNo}`).join(', ');
    parts.push(`stock has been transferred (${ref}${transfers.length > 3 ? `, +${transfers.length - 3} more` : ''})`);
  } else if (hasMovedUnits && !hasSales) {
    parts.push(`${movedBarcodes.length} barcode(s) have already moved or been split/returned`);
  }

  const locked = reasons.length > 0;
  const message = locked
    ? `This GRC entry is locked because ${parts.join(' and ')}.`
    : '';

  return {
    locked,
    reasons,
    message,
    hasPurchaseInvoice,
    purchaseInvoiceNo,
    isCancelled,
    hasSales,
    soldQty,
    hasTransfers,
    transfers: transfers.slice(0, 10),
    hasMovedUnits,
    movedBarcodes: movedBarcodes.slice(0, 15),
  };
}

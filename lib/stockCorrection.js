/**
 * Centralized Stock Correction business rules and decimal-safe calculations.
 * Single source of truth shared by frontend preview, API validation,
 * Accept/Reject workflow, notifications, and automated tests.
 */

export const STOCK_CORRECTION_MTR_THRESHOLD = 0.24;

export const CORRECTION_STATUS = Object.freeze({
  DRAFT: 'Draft',
  PENDING_APPROVAL: 'Pending Approval',
  COMPLETED: 'Completed',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
});

export const APPROVAL_STATUS = Object.freeze({
  NOT_REQUIRED: 'Not Required',
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
});

export const CORRECTION_REASONS = [
  { v: 'Physical stock mismatch', l: 'Physical stock mismatch' },
  { v: 'Lost', l: 'Lost' },
  { v: 'Damaged', l: 'Damaged' },
  { v: 'Expired', l: 'Expired' },
  { v: 'Theft', l: 'Theft' },
  { v: 'Excess found', l: 'Excess found' },
  { v: 'Other', l: 'Other' },
];

/* Scale by 1000 so 0.25 - 0.01 = 0.24 exactly (no IEEE-754 drift). */
const SCALE = 1000;
const THRESHOLD_SCALED = Math.round(STOCK_CORRECTION_MTR_THRESHOLD * SCALE);

export function toScaled(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * SCALE);
}

export function fromScaled(scaled) {
  return Math.round(scaled) / SCALE;
}

export function roundQty(value) {
  return fromScaled(toScaled(value));
}

export function isMtrUom(uom) {
  const s = String(uom || '').trim().toUpperCase();
  return s.startsWith('MTR') || s.startsWith('METER') || s.startsWith('METRE');
}

export function uomBucket(uom) {
  return isMtrUom(uom) ? 'MTR' : 'PC';
}

export function normalizeCorrectionStatus(doc) {
  const st = String(doc?.status || '').trim();
  if (st) return st;
  return CORRECTION_STATUS.COMPLETED; // legacy stockAdjustment docs were applied immediately
}

/**
 * Compute per-line added/reduced/difference/corrected stock and evaluate the
 * mandatory > 0.24 MTR approval threshold both per line AND combined (without
 * offsetting additions against reductions).
 */
export function evaluateCorrectionLines(rawLines = []) {
  const lines = [];
  let addedMtrScaled = 0;
  let reducedMtrScaled = 0;
  let addedPcScaled = 0;
  let reducedPcScaled = 0;
  let anyLineExceeds = false;
  const errors = [];
  const seenKeys = new Set();

  for (let i = 0; i < rawLines.length; i += 1) {
    const raw = rawLines[i] || {};
    const barcodeNo = String(raw.barcodeNo || raw.barcode || raw['Barcode No'] || '').trim();
    const stockPointId = String(raw.stockPointId || '').trim();
    if (!barcodeNo) {
      errors.push(`Row ${i + 1}: Barcode number is required.`);
      continue;
    }

    const dupKey = `${barcodeNo.toUpperCase()}|${stockPointId}`;
    if (seenKeys.has(dupKey)) {
      errors.push(`Duplicate barcode "${barcodeNo}" for the same stock point.`);
      continue;
    }
    seenKeys.add(dupKey);

    const origNum = Number(raw.originalStock ?? raw.currentStock ?? 0);
    const physRaw = raw.physicalStock ?? raw.correctedStock;
    const physNum = physRaw === '' || physRaw === null || physRaw === undefined ? NaN : Number(physRaw);

    if (!Number.isFinite(origNum) || origNum < 0) {
      errors.push(`Row ${i + 1} (${barcodeNo}): Invalid current available stock.`);
      continue;
    }
    if (!Number.isFinite(physNum) || physNum < 0) {
      errors.push(`Row ${i + 1} (${barcodeNo}): Physical stock must be a valid non-negative number.`);
      continue;
    }

    const origScaled = toScaled(origNum);
    const physScaled = toScaled(physNum);
    const diffScaled = physScaled - origScaled;
    const addScaled = diffScaled > 0 ? diffScaled : 0;
    const redScaled = diffScaled < 0 ? -diffScaled : 0;
    const absScaled = Math.abs(diffScaled);

    const uom = String(raw.uom || raw.UOM || '').trim();
    const bucket = uomBucket(uom);
    const lineExceeds = bucket === 'MTR' && absScaled > THRESHOLD_SCALED;

    if (bucket === 'MTR') {
      addedMtrScaled += addScaled;
      reducedMtrScaled += redScaled;
      if (lineExceeds) anyLineExceeds = true;
    } else {
      addedPcScaled += addScaled;
      reducedPcScaled += redScaled;
    }

    lines.push({
      barcodeId: raw.barcodeId ? String(raw.barcodeId) : '',
      barcodeNo,
      itemId: raw.itemId ? String(raw.itemId) : '',
      itemCode: String(raw.itemCode || raw.code || '').trim(),
      itemName: String(raw.itemName || raw.name || '').trim(),
      printDescription: String(raw.printDescription || raw.description || raw.itemName || '').trim(),
      imageUrl: String(raw.imageUrl || raw.image || '').trim(),
      hsn: String(raw.hsn || raw.HSN || '').trim(),
      gst: Number(raw.gst ?? raw['GST Slab'] ?? 0) || 0,
      uom: uom || (bucket === 'MTR' ? 'MTR' : 'Pc(s)'),
      uomType: bucket,
      stockPointId,
      originalStock: fromScaled(origScaled),
      physicalStock: fromScaled(physScaled),
      correctedStock: fromScaled(physScaled),
      addedQuantity: fromScaled(addScaled),
      reducedQuantity: fromScaled(redScaled),
      correctionDifference: fromScaled(diffScaled),
      absCorrection: fromScaled(absScaled),
      approvalRequired: lineExceeds,
      rate: Number(raw.rate ?? raw.rsp ?? 0) || 0,
      purRate: Number(raw.purRate ?? 0) || 0,
      qty: fromScaled(absScaled), // backward compatibility with legacy views
    });
  }

  const combinedAbsMtrScaled = addedMtrScaled + reducedMtrScaled;
  const approvalRequired = anyLineExceeds || combinedAbsMtrScaled > THRESHOLD_SCALED;
  const netMtrScaled = addedMtrScaled - reducedMtrScaled;
  const netPcScaled = addedPcScaled - reducedPcScaled;

  let correctionDirection = 'Zero';
  const hasAdd = addedMtrScaled > 0 || addedPcScaled > 0;
  const hasRed = reducedMtrScaled > 0 || reducedPcScaled > 0;
  if (hasAdd && hasRed) correctionDirection = 'Mixed';
  else if (hasAdd) correctionDirection = 'Addition';
  else if (hasRed) correctionDirection = 'Subtraction';

  const hasAnyDiff = hasAdd || hasRed;

  return {
    ok: errors.length === 0,
    errors,
    lines,
    hasAnyDiff,
    correctionDirection,
    approvalRequired,
    approvalThreshold: STOCK_CORRECTION_MTR_THRESHOLD,
    totals: {
      addedMtr: fromScaled(addedMtrScaled),
      reducedMtr: fromScaled(reducedMtrScaled),
      combinedAbsMtr: fromScaled(combinedAbsMtrScaled),
      netMtr: fromScaled(netMtrScaled),
      addedPc: fromScaled(addedPcScaled),
      reducedPc: fromScaled(reducedPcScaled),
      netPc: fromScaled(netPcScaled),
    },
  };
}

export function isApproverRole(role) {
  const r = String(role || '').trim();
  return r === 'Admin' || r === 'Super Admin';
}

export function isSameUser(docUserId, sessionUserId) {
  if (!docUserId || !sessionUserId) return false;
  return String(docUserId) === String(sessionUserId);
}

/** Format a signed quantity label for UI & notifications (e.g. "+0.50 MTR", "-0.50 MTR"). */
export function formatSignedQty(diff, uom = '') {
  const n = roundQty(diff);
  const sign = n > 0 ? '+' : (n < 0 ? '−' : '');
  const unit = uom ? ` ${uom}` : '';
  return `${sign}${Math.abs(n).toFixed(2)}${unit}`;
}

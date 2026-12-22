import { cashierBarcode } from './cashierData.js';

const priceFields = ['rsp', 'rate', 'price', 'unitRate', 'offerPrice', 'discountPct', 'discountAmt', 'discountAmount', 'discountPctDisplay', 'gst'];
const itemFields = ['_id', 'id', 'itemId', 'itemCode', 'code', 'barcodeNo', 'barcode', 'isReturn'];

export const CASHIER_PRICE_EDIT_ERROR = 'You do not have permission to modify the RSP Price or Discount fields.';

function sameValue(submitted, saved) {
  if (submitted === saved) return true;
  const numeric = (value) => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== ''))
    && Number.isFinite(Number(value));
  return numeric(submitted) && numeric(saved) && Number(submitted) === Number(saved);
}

function sameItem(submitted, saved) {
  const savedBarcode = saved.barcodeNo || saved.barcode || '';
  const barcode = submitted.barcodeNo || submitted.barcode || '';
  return (barcode === savedBarcode || barcode === cashierBarcode(savedBarcode))
    && ['_id', 'id', 'itemId'].every((key) => String(submitted[key] ?? '') === String(saved[key] ?? ''))
    && String(submitted.itemCode || submitted.code || '') === String(saved.itemCode || saved.code || '')
    && Boolean(submitted.isReturn) === Boolean(saved.isReturn);
}

export function restoreSavedPriceFields(line, saved) {
  for (const field of priceFields) {
    if (Object.hasOwn(saved, field)) line[field] = saved[field];
    else delete line[field];
  }
  return line;
}

// An existing line supplies the price. Each saved line may be matched once,
// so swapping the item or duplicating a row cannot supply a new price basis.
export function matchCashierInvoiceLines(submitted, saved) {
  if (!Array.isArray(submitted) || !Array.isArray(saved)) return null;
  const used = new Set();
  const matches = [];
  for (const line of submitted) {
    if (!line || typeof line !== 'object' || Array.isArray(line)) return null;
    const matchesLine = (original, index) => original && !used.has(index) && sameItem(line, original)
      && priceFields.every((field) => !Object.hasOwn(line, field) || sameValue(line[field],
        field === 'rsp' ? (original.rsp ?? original.rate ?? original.price ?? '') : original[field]));
    const index = Object.hasOwn(line, 'originalLineIndex') ? line.originalLineIndex : saved.findIndex(matchesLine);
    if (!Number.isInteger(index) || !matchesLine(saved[index], index)) return null;
    const original = saved[index];
    used.add(index);
    const { originalLineIndex, ...changes } = line;
    const input = { ...original, ...changes };
    for (const field of itemFields) {
      if (Object.hasOwn(original, field)) input[field] = original[field];
      else delete input[field];
    }
    matches.push({ input: restoreSavedPriceFields(input, original), original });
  }
  return matches;
}

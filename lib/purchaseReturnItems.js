import { r2 } from '@/lib/storeSell';

export const purchaseReturnGroupKey = (row) => JSON.stringify([row.purchaseInvoiceId, row.originalDcId]);

export function returnQuantityError(row, value) {
  const qty = Number(value);
  if (!Number.isFinite(qty) || qty <= 0) return 'Enter a positive return quantity.';
  if (row.uomType !== 'MTR' && !Number.isInteger(qty)) return 'Enter a whole number of pieces.';
  if (row.uniquePc && qty !== 1) return 'A unique piece must be returned with quantity 1.';
  if (row.uomType === 'MTR' && Math.abs(qty - r2(qty)) > 1e-8) return 'Enter metres to two decimal places.';
  if (qty > row.returnableQty) return 'Return quantity exceeds the available returnable quantity.';
  return '';
}

import { r2 } from './storeSell';

const fields = ['beforeTax', 'igst', 'cgst', 'sgst', 'invoiceRoundOff', 'lineProfitShare'];

export function applyStoreShareRate(line, price, qty) {
  const lineProfitShare = price.profitShare > 0
    ? Math.max(0, r2(r2(price.transferRate * qty) - r2(price.netCost * qty)))
    : 0;
  return {
    ...line, qty, unitRate: price.transferRate, discountPct: 0, roffDiscount: 0,
    gstPct: price.transferGstPct, gstSlab: price.slabName, lineProfitShare,
  };
}

export function quotedStoreShareLines(line) {
  let remaining = Number(line.qty) || 0;
  const items = [];
  for (const { qty, price, error } of line.shareQuote || []) {
    if (remaining <= 0) break;
    if (error) return { items, complete: false, error };
    const take = Math.min(remaining, qty);
    items.push(applyStoreShareRate(line, price, take));
    remaining = r2(remaining - take);
  }
  return { items, complete: remaining <= 0 };
}

export function storeShareAdjustment(line, qty) {
  const remainingQty = r2(line.qty - (line.returnedQty || 0) - (line.debitedQty || 0));
  if (!(qty > 0) || qty > remainingQty) throw new Error(`Only ${remainingQty} remains adjustable for ${line.barcodeNo}.`);
  return Object.fromEntries(fields.map(field => {
    const remaining = r2((line[field] || 0) - (line.sharedAmountsAdjusted?.[field] || 0));
    return [field, r2(remaining * qty / remainingQty)];
  }));
}

export function addStoreShareAdjustment(previous, adjustment, sign = 1) {
  return Object.fromEntries(fields.map(field => [field, r2((previous?.[field] || 0) + sign * adjustment[field])]));
}

export function storeShareAdjustmentTotals(items) {
  const sum = key => r2(items.reduce((total, line) => total + line[key], 0));
  const roundOff = sum('invoiceRoundOff');
  return {
    items,
    totalQty: sum('qty'),
    taxableValue: sum('beforeTax'),
    igstTotal: sum('igst'),
    cgstTotal: sum('cgst'),
    sgstTotal: sum('sgst'),
    roundOff,
    netValue: r2(sum('netAmount') + roundOff),
    profitShareAmount: sum('lineProfitShare'),
  };
}

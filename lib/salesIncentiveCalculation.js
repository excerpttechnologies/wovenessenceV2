import { barcodeKey } from '@/lib/barcodeValue';
import { lineNet, lineQty, r2 } from '@/lib/reports';
import { proratedReturnValue } from '@/lib/posFinancials';
import { istDateString } from '@/lib/stockAge';
import { matchingStockAgeSlab, schemeLookupTime, stockAgeAtSale } from '@/lib/salesIncentiveAge';

export const incentiveId = (value) => String(value?._id ?? value ?? '').trim();
export const incentiveBarcode = (line) => String(line?.barcodeNo || line?.barcode || '').trim();
export const incentiveQty = (line) => Math.abs(lineQty({ ...line, isReturn: false }));
export const incentiveNet = (line) => Math.abs(lineNet({ ...line, isReturn: false }));

// Percent incentives have always used net after line discounts and before GST.
export function incentiveTaxable(line, net = incentiveNet(line)) {
  const gst = Number(String(line?.gst ?? '').replace('%', '').trim()) || 0;
  return gst > 0 ? net / (1 + gst / 100) : net;
}

export function saleIncentiveSnapshot({ bill, line, stockDate, scheme, legacyRule, issue = '' }) {
  const saleDate = istDateString(bill.originalDate || bill.date || bill.createdAt);
  const ownAge = stockAgeAtSale(stockDate, saleDate);
  const slab = matchingStockAgeSlab(scheme?.stockAgeSlabs, ownAge.stockAge);
  const legacy = slab ? null : legacyRule;
  const qty = incentiveQty(line);
  const netAmount = incentiveNet(line);
  const taxable = incentiveTaxable(line, netAmount);
  const percentage = slab?.incentivePercentage ?? (legacy?.type === 'percent' ? Number(legacy.amount) : legacy || issue ? null : 0);
  const fixedAmount = legacy && legacy.type !== 'percent' ? Number(legacy.amount) : null;
  return {
    barcode: incentiveBarcode(line),
    description: String(line.description || line.printDescription || line.itemName || line.name || '').trim(),
    stockDate: istDateString(stockDate),
    saleDate,
    stockAge: ownAge.stockAge,
    schemeId: slab ? incentiveId(scheme._id) : incentiveId(legacy?._id),
    slab: slab ? { minAge: slab.minAge, maxAge: slab.maxAge } : null,
    percentage,
    fixedAmount,
    qty,
    netAmount: r2(netAmount),
    eligibleAmount: r2(taxable),
    amount: issue ? null : r2(percentage === null ? (fixedAmount || 0) * qty : taxable * percentage / 100),
    salesPersonId: incentiveId(line.salesPerson) || incentiveId(bill.salesPersonId),
    businessId: incentiveId(bill.businessId),
    locationId: incentiveId(bill.locationId),
    issue: issue || ownAge.issue,
  };
}

export function legacyIncentiveForSale(bill, line, rules) {
  const barcode = incentiveBarcode(line);
  if (!barcode || line.isReturn) return null;
  const saleDate = bill.originalDate || bill.date || bill.createdAt;
  const issuedAt = bill.createdAt ? new Date(bill.createdAt) : null;
  const cutoff = issuedAt && schemeLookupTime(saleDate, issuedAt);
  const candidates = (rules.get(`${incentiveId(bill.businessId)}|${barcodeKey(barcode)}`) || [])
    .filter((rule) => cutoff && rule.createdAt && new Date(rule.createdAt) <= cutoff);
  const labelId = incentiveId(line.barcodeLabelId || line.barcodeId);
  const exact = labelId && candidates.find((rule) => incentiveId(rule.barcodeLabelId) === labelId);
  const rule = exact || (candidates.length === 1 ? candidates[0] : null);
  const hint = Number(line.incentive) || 0;
  const reliable = rule && rule.updatedAt && new Date(rule.updatedAt) <= cutoff && (!hint || hint === Number(rule.amount));
  if (!reliable && !hint && !candidates.length) return null;
  const snapshot = saleIncentiveSnapshot({ bill, line, legacyRule: reliable ? rule : null, issue: reliable ? '' : 'unresolved-legacy-incentive' });
  return { ...snapshot, issue: reliable ? '' : snapshot.issue };
}

/** Returns are barcode-level in POS. Allocate each original line's values by
 * cumulative quantity so partial credits add up exactly to the original sale. */
export function reverseIncentiveSnapshots(snapshots, barcode, soldQty, qty, previousQty) {
  const returnedQty = Math.min(qty, Math.max(0, Math.round((soldQty - previousQty) * 1000) / 1000));
  if (!(returnedQty > 0)) return [];
  const key = barcodeKey(barcode);
  return snapshots.filter((line) => barcodeKey(line.barcode) === key).map((line) => ({
    ...line,
    qty: Math.round(line.qty * returnedQty / soldQty * 1000) / 1000,
    netAmount: proratedReturnValue(line.netAmount, soldQty, returnedQty, previousQty),
    eligibleAmount: proratedReturnValue(line.eligibleAmount, soldQty, returnedQty, previousQty),
    amount: line.amount === null ? null : proratedReturnValue(line.amount, soldQty, returnedQty, previousQty),
  }));
}

export function originalIncentiveQty(bill, snapshots, barcode, legacyQty) {
  if (!bill.incentiveSnapshots) return legacyQty;
  const key = barcodeKey(barcode);
  const qty = snapshots.reduce((total, line) => total + (barcodeKey(line.barcode) === key ? line.qty : 0), 0);
  return Math.round(qty * 1000) / 1000;
}

import { barcodeKey } from '@/lib/barcodeValue';
import { istDateString } from '@/lib/stockAge';
import { schemeLookupTime } from '@/lib/salesIncentiveAge';
import { incentiveBarcode, incentiveId, incentiveNet, incentiveQty, incentiveTaxable, legacyIncentiveForSale, saleIncentiveSnapshot } from '@/lib/salesIncentiveCalculation';
import { proratedReturnValue } from '@/lib/posFinancials';
import { r2 } from '@/lib/reports';
import { loadIncentiveStockDates } from '@/lib/salesIncentiveStock';
import SalesIncentive from '@/models/SalesIncentive';
import SalesIncentiveScheme from '@/models/SalesIncentiveScheme';

export async function loadSaleIncentiveScheme({ businessId, locationId, date }, issuedAt, session = null) {
  const day = istDateString(date);
  const cutoff = schemeLookupTime(date, issuedAt);
  if (!businessId || !cutoff) return null;
  const locations = locationId ? [incentiveId(locationId), ''] : [''];
  for (const location of locations) {
    const scheme = await SalesIncentiveScheme.findOne({ businessId: incentiveId(businessId), locationId: location,
      publishedAt: { $lte: cutoff },
    }).sort({ revision: -1 }).session(session).lean();
    if (scheme?.stockAgeSlabs?.length && (!scheme.validFrom || scheme.validFrom <= day) && (!scheme.validTo || scheme.validTo >= day)) return scheme;
  }
  return null;
}

export function allocateIncentiveLines(lines, unitOf, allocations) {
  return lines.flatMap((line, lineIndex) => {
    if (line.isReturn || !incentiveBarcode(line)) return [];
    const unit = unitOf.get(barcodeKey(incentiveBarcode(line)));
    const parts = allocations.get(incentiveId(unit?._id)) || [];
    const qty = incentiveQty(line);
    let used = 0;
    const result = [];
    for (const part of parts) {
      const take = Math.round(Math.min(part.qty, qty - used) * 1000) / 1000;
      if (take <= 0) continue;
      result.push({ unit: part.unit, lineIndex, line: { ...line, qty: take, netAmount: proratedReturnValue(incentiveNet(line), qty, take, used) } });
      used = Math.round((used + take) * 1000) / 1000;
      part.qty = Math.round((part.qty - take) * 1000) / 1000;
    }
    const remaining = Math.round((qty - used) * 1000) / 1000;
    if (remaining > 0) result.push({ unit, lineIndex, line: { ...line, qty: remaining, netAmount: proratedReturnValue(incentiveNet(line), qty, remaining, used) } });
    return result;
  });
}

export async function snapshotIncentiveSale(bill, lines, unitOf, allocations, issuedAt, session = null) {
  const saleLines = allocateIncentiveLines(lines, unitOf, allocations);
  if (!saleLines.length) return [];
  const units = [...new Set(saleLines.map(({ unit }) => unit).filter(Boolean))];
  const scheme = await loadSaleIncentiveScheme(bill, issuedAt, session);
  const dates = await loadIncentiveStockDates(units, session);
  const cutoff = schemeLookupTime(bill.date, issuedAt);
  const rules = cutoff && units.length ? await SalesIncentive.find({ businessId: incentiveId(bill.businessId),
    barcodeLabelId: { $in: units.map((unit) => unit._id) }, createdAt: { $lte: cutoff },
  }).session(session).lean() : [];
  const byUnit = new Map(rules.map((rule) => [incentiveId(rule.barcodeLabelId), rule]));
  const baseByRate = new Map();
  return saleLines.map(({ line, unit, lineIndex }) => {
    const id = incentiveId(unit?._id);
    const legacy = byUnit.get(id);
    const updated = legacy?.updatedAt && new Date(legacy.updatedAt) > cutoff;
    const snapshot = saleIncentiveSnapshot({ bill, line, scheme, stockDate: dates.get(id), legacyRule: updated ? null : legacy });
    if (updated && !snapshot.slab) return { ...snapshot, percentage: null, amount: null, issue: 'unresolved-legacy-incentive' };
    const rate = snapshot.percentage === null ? snapshot.fixedAmount : snapshot.percentage / 100;
    const key = `${lineIndex}|${snapshot.percentage === null ? 'fixed' : 'percent'}|${rate}`;
    const previous = baseByRate.get(key) || 0;
    const next = previous + (snapshot.percentage === null ? snapshot.qty : incentiveTaxable(line));
    baseByRate.set(key, next);
    // Keep one rounding boundary per original POS line and rate, even if the
    // quantity came from several physical rows of the same barcode.
    snapshot.amount = r2(r2(next * rate) - r2(previous * rate));
    return snapshot;
  });
}

export async function loadLegacyIncentiveRules(bills, session = null) {
  const companies = [...new Set(bills.map((bill) => incentiveId(bill.businessId)).filter(Boolean))];
  if (!companies.length) return new Map();
  const rules = await SalesIncentive.find({ businessId: { $in: companies } })
    .select('businessId barcodeNo barcodeLabelId amount type createdAt updatedAt').session(session).lean();
  const byKey = new Map();
  for (const rule of rules) {
    const key = `${rule.businessId}|${barcodeKey(rule.barcodeNo)}`;
    const matches = byKey.get(key) || [];
    matches.push(rule);
    byKey.set(key, matches);
  }
  return byKey;
}

export function originalIncentiveSnapshots(bill, legacyRules) {
  return bill.incentiveSnapshots ?? (bill.items || []).map((line) => line && legacyIncentiveForSale(bill, line, legacyRules)).filter(Boolean);
}

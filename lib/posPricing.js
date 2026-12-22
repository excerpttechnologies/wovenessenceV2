import { round2 } from './posRounding.js';

export function posOfferPrice(rsp, value) {
  const offer = Number(value);
  return Number.isFinite(offer) && offer > 0 && offer < rsp ? offer : undefined;
}

export function posLinePricing(line) {
  const rate = Number(line.rsp ?? line.rate ?? line.price ?? line.unitRate ?? 0) || 0;
  const qty = Number(line.qty || 0);
  const gross = round2(rate * qty);
  const offerPrice = posOfferPrice(rate, line.offerPrice);
  if (offerPrice !== undefined) {
    const netAmount = round2(offerPrice * qty);
    const discountAmt = round2(gross - netAmount);
    return { rate, gross, discountPct: (rate - offerPrice) / rate * 100, discountAmt, discountAmount: discountAmt, netAmount };
  }

  const amount = line.discountAmt == null || line.discountAmt === '' ? NaN : Number(line.discountAmt);
  const hasAmount = Number.isFinite(amount);
  const pct = Math.min(100, Math.max(0, Number(line.discountPct) || 0));
  const discountAmount = round2(hasAmount ? Math.min(Math.max(amount, 0), Math.max(gross, 0)) : rate * qty * pct / 100);
  return {
    rate,
    gross,
    discountPct: hasAmount && gross > 0 ? discountAmount / gross * 100 : pct,
    discountAmt: hasAmount ? discountAmount : '',
    discountAmount,
    netAmount: round2(gross - discountAmount),
  };
}

export function cashierSalePriceMatches(line, master) {
  const priced = posLinePricing({ ...master, qty: line.qty });
  const matches = (value, expected) => value === undefined || value === null || value === ''
    || ((typeof value === 'number' || typeof value === 'string') && Number.isFinite(Number(value))
      && Math.abs(Number(value) - expected) < 1e-8);
  return ['rsp', 'rate', 'price', 'unitRate'].every(key => matches(line[key], priced.rate))
    && matches(line.offerPrice, master.offerPrice ?? 0)
    && matches(line.discountPct, priced.discountPct)
    && ['discountAmt', 'discountAmount'].every(key => matches(line[key], priced.discountAmount))
    && (master.gst === undefined || matches(line.gst, master.gst));
}

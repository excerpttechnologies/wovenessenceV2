/**
 * Pure Profit Sharing pricing calculation for Inter-Company Delivery Challans.
 *
 * No database, API, or frontend dependencies. Uses full floating-point precision
 * for all intermediate steps and rounds only final outputs per `rounding`.
 */

export const PROFIT_SHARE_RATE_ROUNDING = 'paise'; // 'paise' | 'rupee'
export const PROFIT_SHARING_PRICE_LIST = 'ON Profit Sharing';

export class ProfitSharePricingError extends Error {
  constructor(message, code = 'PROFIT_SHARE_INVALID_INPUT') {
    super(message);
    this.name = 'ProfitSharePricingError';
    this.code = code;
    this.status = 422;
  }
}

export function isProfitSharingPriceList(priceList) {
  const normalized = String(priceList || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ');
  return normalized === 'on profit sharing' || normalized === 'profit sharing';
}

export function roundMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function roundRateByMode(value, rounding = PROFIT_SHARE_RATE_ROUNDING) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (rounding === 'rupee') {
    return Math.round(n + Number.EPSILON);
  }
  return roundMoney(n);
}

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === '';
}

/**
 * Validate a receiving customer's Profit Sharing configuration.
 */
export function validateProfitShareConfig({
  customerName = 'Selected Customer',
  priceList = '',
  profitSharingPercent = null,
} = {}) {
  if (!isProfitSharingPriceList(priceList)) {
    return { enabled: false, ok: true, sharePct: null, error: '' };
  }

  const label = String(customerName || '').trim() || 'Selected Customer';
  if (isBlank(profitSharingPercent)) {
    return {
      enabled: true,
      ok: false,
      sharePct: null,
      error: `Profit Sharing Percentage is blank for "${label}". Set a valid percentage (0–100) in Customer > Sales Details.`,
    };
  }

  const pct = Number(profitSharingPercent);
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
    return {
      enabled: true,
      ok: false,
      sharePct: null,
      error: `Invalid Profit Sharing Percentage (${profitSharingPercent}) for "${label}". It must be a number between 0 and 100.`,
    };
  }

  return { enabled: true, ok: true, sharePct: pct, error: '' };
}

/**
 * Compute Profit Sharing transfer rate and GST/line breakdown.
 *
 * @param {object} params
 * @param {number} params.netCost Supplier-discounted net cost before GST (per unit)
 * @param {number} params.offerPrice Customer-facing selling offer price including GST (per unit)
 * @param {number} params.gstRate GST percentage used to back out output GST from offerPrice
 * @param {number} [params.challanGstRate] Optional GST percentage for DC GST on transferRate (defaults to gstRate)
 * @param {number} params.sharePct Profit Sharing Percentage (0–100)
 * @param {number} [params.qty=1] Line quantity (supports decimals e.g. metres)
 * @param {'paise'|'rupee'} [params.rounding=PROFIT_SHARE_RATE_ROUNDING]
 */
export function computeProfitShareRate({
  netCost,
  offerPrice,
  gstRate,
  challanGstRate,
  sharePct,
  qty = 1,
  rounding = PROFIT_SHARE_RATE_ROUNDING,
} = {}) {
  if (isBlank(netCost)) {
    throw new ProfitSharePricingError('Missing net cost for Profit Sharing calculation.', 'MISSING_NET_COST');
  }
  const rawNetCost = Number(netCost);
  if (!Number.isFinite(rawNetCost) || rawNetCost <= 0) {
    throw new ProfitSharePricingError('Net cost must be a positive number.', 'INVALID_NET_COST');
  }

  if (isBlank(offerPrice)) {
    throw new ProfitSharePricingError('Missing offer price for Profit Sharing calculation.', 'MISSING_OFFER_PRICE');
  }
  const rawOfferPrice = Number(offerPrice);
  if (!Number.isFinite(rawOfferPrice) || rawOfferPrice <= 0) {
    throw new ProfitSharePricingError('Offer price must be a positive number.', 'INVALID_OFFER_PRICE');
  }

  if (isBlank(gstRate)) {
    throw new ProfitSharePricingError('Missing GST rate for Profit Sharing calculation.', 'MISSING_GST');
  }
  const rawGstRate = Number(gstRate);
  if (!Number.isFinite(rawGstRate) || rawGstRate < 0) {
    throw new ProfitSharePricingError('GST rate must be a non-negative number.', 'INVALID_GST');
  }

  const effectiveChallanGstRate = !isBlank(challanGstRate) ? Number(challanGstRate) : rawGstRate;
  if (!Number.isFinite(effectiveChallanGstRate) || effectiveChallanGstRate < 0) {
    throw new ProfitSharePricingError('DC GST rate must be a non-negative number.', 'INVALID_GST');
  }

  if (isBlank(sharePct)) {
    throw new ProfitSharePricingError('Profit Sharing Percentage is required.', 'MISSING_SHARE_PCT');
  }
  const rawSharePct = Number(sharePct);
  if (!Number.isFinite(rawSharePct) || rawSharePct < 0 || rawSharePct > 100) {
    throw new ProfitSharePricingError('Profit Sharing Percentage must be between 0 and 100.', 'INVALID_SHARE_PCT');
  }

  const rawQty = isBlank(qty) ? 1 : Number(qty);
  if (!Number.isFinite(rawQty) || rawQty < 0) {
    throw new ProfitSharePricingError('Quantity must be a non-negative number.', 'INVALID_QTY');
  }

  if (rounding !== 'paise' && rounding !== 'rupee') {
    throw new ProfitSharePricingError(`Unsupported rounding mode "${rounding}".`, 'INVALID_ROUNDING');
  }

  // Step 3: Output GST inside tax-inclusive offerPrice (full precision)
  const rawOutputGst = rawGstRate > 0 ? (rawOfferPrice * rawGstRate) / (100 + rawGstRate) : 0;

  // Step 4: Assessable Value = Offer Price - Output GST
  const rawAssessableValue = rawOfferPrice - rawOutputGst;

  // Step 5: Margin = Assessable Value - Net Cost
  const rawMargin = rawAssessableValue - rawNetCost;

  // Step 6 & 7: Profit Share & Transfer Rate
  let rawProfitShare = 0;
  let rawTransferRate = rawNetCost;
  let warning = '';

  if (rawMargin <= 0) {
    rawProfitShare = 0;
    rawTransferRate = rawNetCost;
    warning = 'No margin to share';
  } else {
    rawProfitShare = (rawMargin * rawSharePct) / 100;
    rawTransferRate = rawNetCost + rawProfitShare;
  }

  const transferRate = roundRateByMode(rawTransferRate, rounding);
  const taxableAmount = roundMoney(transferRate * rawQty);
  const perUnitChallanGst = roundMoney((transferRate * effectiveChallanGstRate) / 100);
  const challanGst = roundMoney((taxableAmount * effectiveChallanGstRate) / 100);
  const lineTotal = roundMoney(taxableAmount + challanGst);
  const receiverMargin = roundMoney(rawAssessableValue - rawTransferRate);

  return {
    netCost: roundMoney(rawNetCost),
    offerPrice: roundMoney(rawOfferPrice),
    gstRate: rawGstRate,
    challanGstRate: effectiveChallanGstRate,
    sharePct: rawSharePct,
    qty: rawQty,
    outputGst: roundMoney(rawOutputGst),
    assessableValue: roundMoney(rawAssessableValue),
    margin: roundMoney(rawMargin),
    profitShare: roundMoney(rawProfitShare),
    transferRate,
    taxableAmount,
    perUnitChallanGst,
    challanGst,
    lineTotal,
    receiverMargin,
    warning,
  };
}

/**
 * Shared POS shipment charge calculation, GST split, and validation helpers.
 * Client- and server-safe: keeps frontend live preview and backend invoice
 * persistence identical without duplicating GST formulas.
 */
import { round2, roundRupee } from '@/lib/posRounding';

export const SHIPMENT_PROVIDERS = ['Porter', 'Rapido', 'Other'];
export const SHIPMENT_GST_RATES = [18, 5, 12, 28, 0];
export const SHIPMENT_SAC_CODE = '9965';

export function isShipmentEnabled(value) {
  if (value === true) return true;
  if (typeof value === 'string') return value.trim().toLowerCase() === 'true';
  return false;
}

function asStrictBool(value) {
  return value === true || (typeof value === 'string' && value.trim().toLowerCase() === 'true');
}

export const DEFAULT_SHIPMENT_DETAILS = Object.freeze({
  enabled: false,
  provider: '',
  customProvider: '',
  amount: 0,
  taxInclusive: true,
  gstRate: 18,
  taxableAmount: 0,
  cgst: 0,
  sgst: 0,
  igst: 0,
  totalGst: 0,
  totalAmount: 0,
});

const STATE_CODE_BY_NAME = {
  'JAMMU AND KASHMIR': '01', 'HIMACHAL PRADESH': '02', 'PUNJAB': '03', 'CHANDIGARH': '04',
  'UTTARAKHAND': '05', 'HARYANA': '06', 'DELHI': '07', 'NCT OF DELHI': '07', 'RAJASTHAN': '08',
  'UTTAR PRADESH': '09', 'BIHAR': '10', 'SIKKIM': '11', 'ARUNACHAL PRADESH': '12',
  'NAGALAND': '13', 'MANIPUR': '14', 'MIZORAM': '15', 'TRIPURA': '16', 'MEGHALAYA': '17',
  'ASSAM': '18', 'WEST BENGAL': '19', 'JHARKHAND': '20', 'ODISHA': '21', 'CHHATTISGARH': '22',
  'MADHYA PRADESH': '23', 'GUJARAT': '24', 'DAMAN AND DIU': '25',
  'DADRA AND NAGAR HAVELI': '26', 'DADRA AND NAGAR HAVELI AND DAMAN AND DIU': '26',
  'MAHARASHTRA': '27', 'KARNATAKA': '29', 'GOA': '30', 'LAKSHADWEEP': '31',
  'KERALA': '32', 'TAMIL NADU': '33', 'PUDUCHERRY': '34', 'PONDICHERRY': '34',
  'ANDAMAN AND NICOBAR ISLANDS': '35', 'TELANGANA': '36', 'ANDHRA PRADESH': '37', 'LADAKH': '38',
};

function resolveStateCode({ gstin = '', state = '' } = {}) {
  const gstCode = String(gstin || '').trim().slice(0, 2);
  if (/^[0-9]{2}$/.test(gstCode)) return gstCode;
  const norm = String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' ');
  return STATE_CODE_BY_NAME[norm] || '';
}

/**
 * Determine whether a POS sale is interstate based on seller location/business
 * and customer billing state/GSTIN. Walk-in or unknown customer state defaults
 * to intrastate (CGST + SGST).
 */
export function isInterstatePosSupply({
  sellerState = '',
  sellerGstin = '',
  customerState = '',
  customerGstin = '',
} = {}) {
  const sellerCode = resolveStateCode({ gstin: sellerGstin, state: sellerState });
  const customerCode = resolveStateCode({ gstin: customerGstin, state: customerState });
  if (!sellerCode || !customerCode) return false;
  return sellerCode !== customerCode;
}

/** Human-readable delivery service label for invoices, receipts, and views. */
export function providerDisplayLabel(details) {
  if (!details) return '';
  const provider = String(details.provider || '').trim();
  if (provider === 'Other') {
    return String(details.customProvider || '').trim() || 'Other';
  }
  return provider;
}

/** Validate client/API shipment payload before persisting or computing totals. */
export function validateShipmentInput(input) {
  if (input == null) return { ok: true };
  if (typeof input !== 'object') {
    return { ok: false, error: 'Invalid shipment payload.', code: 'INVALID_SHIPPING' };
  }
  const enabled = isShipmentEnabled(input.enabled);
  if (!enabled) return { ok: true };
  const rawAmt = Number(input.amount);

  if (Number.isFinite(rawAmt) && rawAmt < 0) {
    return { ok: false, error: 'Shipment amount cannot be negative.', code: 'INVALID_SHIPPING' };
  }

  if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
    return {
      ok: false,
      error: 'Enter a valid shipment amount greater than ₹0 when Add Shipment Charges is checked.',
      code: 'INVALID_SHIPPING_AMOUNT',
    };
  }

  const provider = String(input.provider || '').trim();
  if (!SHIPMENT_PROVIDERS.includes(provider)) {
    return {
      ok: false,
      error: 'Select a delivery service (Porter, Rapido, or Other).',
      code: 'INVALID_SHIPPING_PROVIDER',
    };
  }
  if (provider === 'Other' && !String(input.customProvider || '').trim()) {
    return {
      ok: false,
      error: 'Enter the delivery service name when Other is selected.',
      code: 'CUSTOM_PROVIDER_REQUIRED',
    };
  }

  const rawRate = input.gstRate === undefined || input.gstRate === null || input.gstRate === ''
    ? 18
    : Number(input.gstRate);
  if (!Number.isFinite(rawRate) || rawRate < 0 || rawRate > 28) {
    return {
      ok: false,
      error: 'Shipment GST rate must be between 0% and 28%.',
      code: 'INVALID_SHIPPING_GST',
    };
  }
  return { ok: true };
}

/**
 * Compute decimal-safe shipment base amount, CGST/SGST or IGST, total GST,
 * and total shipment charges. Checkout always takes a GST-inclusive amount.
 */
export function computeShipmentTotals(input, { isInterstate = false } = {}) {
  if (typeof input === 'number') {
    const legacy = round2(Math.max(0, Number(input) || 0));
    return {
      ...DEFAULT_SHIPMENT_DETAILS,
      amount: legacy,
      totalAmount: legacy,
      taxableAmount: legacy,
      gstRate: 0,
    };
  }

  const src = input && typeof input === 'object' ? input : {};
  const enabled = isShipmentEnabled(src.enabled);
  if (!enabled) {
    return { ...DEFAULT_SHIPMENT_DETAILS };
  }
  const provider = SHIPMENT_PROVIDERS.includes(String(src.provider || '').trim())
    ? String(src.provider).trim()
    : 'Porter';
  const customProvider = provider === 'Other' ? String(src.customProvider || '').trim() : '';
  const parsedRate = src.gstRate === undefined || src.gstRate === null || src.gstRate === ''
    ? 18
    : Number(src.gstRate);
  const gstRate = Number.isFinite(parsedRate) ? round2(Math.min(28, Math.max(0, parsedRate))) : 18;
  const parsedAmt = Number(src.amount);
  const amount = Number.isFinite(parsedAmt) ? round2(Math.max(0, parsedAmt)) : 0;

  if (amount <= 0) {
    return {
      enabled: true,
      provider,
      customProvider,
      amount: 0,
      taxInclusive: true,
      gstRate,
      taxableAmount: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      totalGst: 0,
      totalAmount: 0,
    };
  }

  const totalPaise = Math.round(amount * 100);
  const taxablePaise = Math.round(totalPaise / (1 + gstRate / 100));
  const gstPaise = totalPaise - taxablePaise;
  const cgstPaise = isInterstate ? 0 : Math.ceil(gstPaise / 2);

  return {
    enabled: true,
    provider,
    customProvider,
    amount,
    taxInclusive: true,
    gstRate,
    taxableAmount: taxablePaise / 100,
    cgst: cgstPaise / 100,
    sgst: isInterstate ? 0 : (gstPaise - cgstPaise) / 100,
    igst: isInterstate ? gstPaise / 100 : 0,
    totalGst: gstPaise / 100,
    totalAmount: amount,
  };
}

// Reopening an exclusive shipment starts with the gross amount already on the bill.
export function shipmentDetailsForCheckout(details) {
  const savedGross = !asStrictBool(details.taxInclusive) && Number(details.totalAmount) > 0
    ? Number(details.totalAmount) : Number(details.amount);
  return { ...details, amount: savedGross, amountInput: savedGross > 0 ? String(savedGross) : '', taxInclusive: true };
}

// Keep the till's existing product round-off and add the shipment in exact paise.
export function posPayableWithShipment(products, shipping, details, saved) {
  if (shipping > 0 && saved?.totalAmount != null && round2(saved.shipping) === shipping
    && round2(saved.totalAmount - (saved.roundOff || 0)) === round2(products + shipping)) {
    return round2(saved.totalAmount);
  }
  return isShipmentEnabled(details?.enabled) && shipping > 0
    ? round2(roundRupee(products) + shipping)
    : roundRupee(round2(products + shipping));
}

/**
 * Resolve shipment breakdown on a saved POS invoice (supports both new
 * structured `shippingDetails` and legacy plain numeric `shipping`).
 */
export function resolveInvoiceShipping(doc) {
  const sd = doc?.shippingDetails;
  if (sd && isShipmentEnabled(sd.enabled) && Number(sd.totalAmount || 0) > 0) {
    const taxableAmount = round2(sd.taxableAmount || 0);
    const cgst = round2(sd.cgst || 0);
    const sgst = round2(sd.sgst || 0);
    const igst = round2(sd.igst || 0);
    const totalGst = round2(sd.totalGst ?? (cgst + sgst + igst));
    const totalAmount = round2(sd.totalAmount || (taxableAmount + totalGst));
    return {
      enabled: true,
      legacy: false,
      provider: String(sd.provider || ''),
      customProvider: String(sd.customProvider || ''),
      providerLabel: providerDisplayLabel(sd),
      amount: round2(sd.amount || totalAmount),
      taxInclusive: asStrictBool(sd.taxInclusive),
      gstRate: round2(sd.gstRate ?? 0),
      taxableAmount,
      cgst,
      sgst,
      igst,
      totalGst,
      totalAmount,
      isInterstate: igst > 0 && cgst === 0 && sgst === 0,
    };
  }
  const legacyAmt = round2(Number(doc?.shipping || 0));
  if (legacyAmt > 0) {
    return {
      enabled: false,
      legacy: true,
      provider: '',
      customProvider: '',
      providerLabel: '',
      amount: legacyAmt,
      taxInclusive: false,
      gstRate: 0,
      taxableAmount: legacyAmt,
      cgst: 0,
      sgst: 0,
      igst: 0,
      totalGst: 0,
      totalAmount: legacyAmt,
      isInterstate: false,
    };
  }
  return {
    ...DEFAULT_SHIPMENT_DETAILS,
    legacy: false,
    providerLabel: '',
    isInterstate: false,
  };
}

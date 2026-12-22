/* Pricing maths shared by the Barcode Report UI and the barcode-detail API.

   Pure functions only (no mongoose, no next imports) so both a client
   component and a route handler can import them. The rules mirror Barcode
   Generation (components/GCRBarcodeGeneration.jsx, withFormPrices):

     final purchase rate = purchase rate - discount
                           (discountType 'Flat' = amount, '%' = percentage)
     RSP   = final * (1 + markupRSP / 100)     when not typed directly
     WSP   = final * (1 + markupWSP / 100)     when not typed directly
     DP    = final * (1 + markupDP / 100)      when not typed directly
     Offer = RSP * (1 - offerPct / 100)        when not typed directly
     Offer discount amount = RSP - Offer
     Offer discount %      = (RSP - Offer) / RSP * 100

   A value the operator typed is never replaced by a derived one; the
   derived ones only fill what was left blank. */

export const num = (v) => {
  if (v === null || v === undefined || String(v).trim() === '') return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
export const money = (v) => (v === null || v === undefined || v === '' ? '' : String(round2(v)));

export const normalizeDiscountType = (value) => (
  String(value || '').trim().toLowerCase() === 'flat' ? 'Flat' : '%'
);

export function computeFinalRate(purchaseRate, discount, discountType = '%') {
  const rate = Math.max(0, num(purchaseRate));
  const d = Math.max(0, num(discount));
  if (!rate) return 0;
  if (normalizeDiscountType(discountType) === 'Flat') return round2(Math.max(0, rate - d));
  return round2(Math.max(0, rate - (rate * d) / 100));
}

/* Derive every pricing figure from whatever the caller has. Accepts both
   the detail API's names (purchaseRate, rsp, offerPrice, wsp, dp) and the
   barcode row's stored names (purRate, retailPrice, wspPrice, dpPrice). */
export function derivePricing(src = {}) {
  const purchaseRate = num(src.purchaseRate ?? src.purRate);
  const discountType = normalizeDiscountType(src.discountType);
  const discount = num(src.purchaseDiscount ?? src.discount ?? src.disc);
  const finalRate = Math.max(0, num(src.finalRate ?? src.finalNet))
    || computeFinalRate(purchaseRate, discount, discountType);

  const markupRSP = num(src.markupRSP);
  const markupWSP = num(src.markupWSP);
  const markupDP = num(src.markupDP);

  let rsp = num(src.rsp ?? src.retailPrice);
  if (!rsp && finalRate > 0 && markupRSP > 0) rsp = round2(finalRate * (1 + markupRSP / 100));

  let wsp = num(src.wsp ?? src.wspPrice);
  if (!wsp && finalRate > 0 && markupWSP > 0) wsp = round2(finalRate * (1 + markupWSP / 100));

  let dp = num(src.dp ?? src.dpPrice);
  if (!dp && finalRate > 0 && markupDP > 0) dp = round2(finalRate * (1 + markupDP / 100));

  let offerDiscountPct = src.offerDiscountPct !== undefined && src.offerDiscountPct !== null && String(src.offerDiscountPct).trim() !== ''
    ? Math.max(0, num(src.offerDiscountPct))
    : (src.rspOfferPct !== undefined ? Math.max(0, num(src.rspOfferPct)) : 0);

  let offerPrice = num(src.offerPrice);
  if (!offerPrice && rsp > 0 && offerDiscountPct > 0) {
    offerPrice = round2(rsp * (1 - offerDiscountPct / 100));
  }
  if (rsp > 0 && offerPrice > 0) {
    offerDiscountPct = round2(((rsp - offerPrice) / rsp) * 100);
  } else {
    offerPrice = 0;
  }
  const offerDiscountAmount = rsp > 0 && offerPrice > 0 ? round2(rsp - offerPrice) : 0;

  return {
    purchaseRate: round2(purchaseRate),
    discountType,
    discount: round2(discount),
    finalRate: round2(finalRate),
    rsp: round2(rsp),
    offerPrice: round2(offerPrice),
    offerDiscountPct,
    offerDiscountAmount,
    wsp: round2(wsp),
    dp: round2(dp),
    markupRSP,
    markupWSP,
    markupDP,
  };
}

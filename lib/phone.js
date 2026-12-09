/* Shared mobile-number normalization for global customer lookup & duplicate
   prevention. Preserves whatever formatted string was originally saved on
   `billingMobile` / `billingAlternateContactNumber` while producing a canonical
   digit key for fast indexed searches across 58,000+ records. */

export function normalizePhone(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  let digits = raw.replace(/\D+/g, '');
  if (!digits) return '';
  /* Strip leading international prefix (e.g. +91 / 0091) for Indian 10-digit
     numbers while leaving shorter/partial inputs intact. */
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 14 && digits.startsWith('0091')) {
    digits = digits.slice(4);
  } else if (digits.length > 10 && digits.startsWith('91')) {
    digits = digits.slice(-10);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
}

/* True when the user's search string looks like a phone/digits input (digits,
   spaces, dashes, parens, or leading +) rather than a person/company name. */
export function isPhoneSearch(value) {
  const s = String(value ?? '').trim();
  if (!s) return false;
  return /^[+\d\s\-().]+$/.test(s) && /\d{2,}/.test(s);
}

import { isValidObjectId } from 'mongoose';
import LoyaltyOtp from '@/models/LoyaltyOtp';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';

/* Loyalty redemption OTP - shared by /api/loyalty/otp/send, /verify and the
   POS bill save (user, 11-12-2026). See models/LoyaltyOtp.js. */

/* how long a verified OTP may be used to bill with */
export const VERIFIED_VALID_MINUTES = 30;
/* seconds between two sends to the same customer */
export const RESEND_COOLDOWN_SECONDS = 30;
/* wrong codes allowed per OTP */
export const MAX_VERIFY_ATTEMPTS = 5;

/* Same gate as /api/loyalty: POS Read, Create or Update for the business. */
export async function posAccessDenied(session, businessId) {
  let denied = null;
  for (const action of [PERM.READ, PERM.CREATE, PERM.UPDATE]) {
    denied = await screenDenial({ session, screen: SCREENS.POS, label: 'POS', action, businessId });
    if (!denied) break;
  }
  return denied;
}

/* Is `token` a verified, unused, still-valid OTP for this business + customer?
   Returns { ok, error }. */
export async function checkLoyaltyOtpToken({ token, businessId, customerId }) {
  const id = String(token || '').trim();
  if (!id || !isValidObjectId(id)) {
    return { ok: false, error: 'Verify the customer with the WhatsApp OTP before redeeming loyalty points.' };
  }
  const row = await LoyaltyOtp.findById(id).lean();
  if (!row || !row.verifiedAt) {
    return { ok: false, error: 'Verify the customer with the WhatsApp OTP before redeeming loyalty points.' };
  }
  if (String(row.businessId || '') !== String(businessId || '')
    || String(row.customerId || '') !== String(customerId || '')) {
    return { ok: false, error: 'The OTP was verified for a different customer. Verify again.' };
  }
  if (row.usedAt) {
    return { ok: false, error: 'This OTP was already used on another bill. Send a new OTP.' };
  }
  if (Date.now() - new Date(row.verifiedAt).getTime() > VERIFIED_VALID_MINUTES * 60 * 1000) {
    return { ok: false, error: 'The OTP verification has expired. Send a new OTP.' };
  }
  return { ok: true, error: '' };
}

/* Send the OTP on WhatsApp for loyalty redemption.

   Kept separate from lib/whatsappOtp.js (customer login), which always sends
   two body values and no button. This one follows .env so it matches the
   approved template:
     WHATSAPP_OTP_TEMPLATE / WHATSAPP_OTP_TEMPLATE_LANGUAGE (or WHATSAPP_TEMPLATE_LANGUAGE)
     WHATSAPP_OTP_BODY_PARAMS     1 = {{1}} code only (Meta authentication
                                  template), 2 = code + validity minutes
     WHATSAPP_OTP_INCLUDE_BUTTON  true = the template's Copy-code button,
                                  which must carry the code too
   Returns { ok, messageId, error }. The code is never logged. */
export async function sendLoyaltyWhatsAppOtp(phone, otp, expiryMinutes = 10) {
  const env = process.env;
  if (String(env.WHATSAPP_ENABLED).toLowerCase() === 'false') {
    return { ok: false, error: 'WhatsApp is disabled in configuration.' };
  }
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    return { ok: false, error: 'WhatsApp is not configured on the server.' };
  }

  /* Loyalty-specific keys win, so the login OTP's settings stay untouched:
       WHATSAPP_LOYALTY_OTP_TEMPLATE     e.g. wovenessence_otp
       WHATSAPP_LOYALTY_OTP_BODY_PARAMS  2 = "OTP Code: {{1}} ... for {{2}}"
       WHATSAPP_LOYALTY_OTP_PURPOSE      the text that fills {{2}} */
  const paramCount = Number(env.WHATSAPP_LOYALTY_OTP_BODY_PARAMS || env.WHATSAPP_OTP_BODY_PARAMS) || 2;
  /* WhatsApp allows at most 15 characters in a body value */
  const purpose = String(env.WHATSAPP_LOYALTY_OTP_PURPOSE || 'Loyalty Points').slice(0, 15);
  const bodyParams = paramCount === 1
    ? [{ type: 'text', text: otp }]
    : [{ type: 'text', text: otp }, { type: 'text', text: purpose || String(expiryMinutes) }];
  const components = [{ type: 'body', parameters: bodyParams }];
  if (String(env.WHATSAPP_OTP_INCLUDE_BUTTON).toLowerCase() === 'true') {
    components.push({
      type: 'button', sub_type: 'url', index: '0',
      parameters: [{ type: 'text', text: otp }],
    });
  }

  const version = env.WHATSAPP_API_VERSION || 'v21.0';
  const timeout = Math.max(8000, Number(env.WHATSAPP_REQUEST_TIMEOUT_MS) || 8000);
  try {
    const response = await fetch(`https://graph.facebook.com/${version}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: String(phone).replace(/^\+/, ''),
        type: 'template',
        template: {
          name: env.WHATSAPP_LOYALTY_OTP_TEMPLATE || env.WHATSAPP_OTP_TEMPLATE || 'otp',
          language: { code: env.WHATSAPP_OTP_TEMPLATE_LANGUAGE || env.WHATSAPP_TEMPLATE_LANGUAGE || 'en_US' },
          components,
        },
      }),
      signal: AbortSignal.timeout(timeout),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = data?.error || {};
      const detail = err.error_data?.details || err.error_user_msg || err.message || `HTTP ${response.status}`;
      return { ok: false, error: `WhatsApp: ${detail}${err.code ? ` (code ${err.code})` : ''}` };
    }
    return { ok: true, messageId: data.messages?.[0]?.id || '' };
  } catch (error) {
    const timedOut = error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return { ok: false, error: timedOut ? 'WhatsApp did not respond in time. Try again.' : `Failed to send OTP: ${error?.message || 'unknown error'}` };
  }
}

/* Single use: stamp it against the bill once the bill is saved. */
export async function markLoyaltyOtpUsed(token, invoiceId) {
  const id = String(token || '').trim();
  if (!id || !isValidObjectId(id)) return;
  await LoyaltyOtp.updateOne(
    { _id: id, usedAt: null },
    { $set: { usedAt: new Date(), invoiceId: invoiceId || null } }
  );
}

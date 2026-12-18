import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { Customer } from '@/lib/contacts';
import { requireSession } from '@/lib/session';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import LoyaltyOtp from '@/models/LoyaltyOtp';
import {
  generateOtp, getOtpExpiry, hashOtp, hashPhone, normalizePhone, OTP_CONFIG,
} from '@/lib/otp';
import {
  posAccessDenied, RESEND_COOLDOWN_SECONDS, sendLoyaltyWhatsAppOtp,
} from '@/lib/loyaltyOtp';

const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json().catch(() => ({}));
  const businessId = String(body.business || '').trim();
  const customerId = String(body.customer || '').trim();
  const phone = normalizePhone(body.phone);
  if (!isValidObjectId(businessId) || !isValidObjectId(customerId)) {
    return json({ error: 'Select a valid business and customer.' }, 422);
  }
  if (!phone) return json({ error: 'Enter a valid customer mobile number.' }, 422);

  await dbConnect();
  const scope = await resolveAuthorizedScope(session, { businessId });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await posAccessDenied(session, scope.businessId || businessId);
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const customer = await Customer.findById(customerId)
    .select('contactKind billingMobile status')
    .lean();
  if (!customer || customer.contactKind !== 'Customer'
    || ['inactive', 'disabled'].includes(String(customer.status || '').trim().toLowerCase())) {
    return json({ error: 'Customer not found or inactive.' }, 404);
  }
  if (normalizePhone(customer.billingMobile) !== phone) {
    return json({ error: 'The mobile number must match the selected customer record.' }, 422);
  }

  const now = new Date();
  const previous = await LoyaltyOtp.findOne({ businessId, customerId })
    .sort({ createdAt: -1 })
    .select('createdAt')
    .lean();
  if (previous?.createdAt) {
    const elapsed = Math.floor((now.getTime() - new Date(previous.createdAt).getTime()) / 1000);
    if (elapsed < RESEND_COOLDOWN_SECONDS) {
      const cooldownSeconds = RESEND_COOLDOWN_SECONDS - Math.max(0, elapsed);
      return json({
        error: `Please wait ${cooldownSeconds} seconds before requesting another OTP.`,
        cooldownSeconds,
      }, 429);
    }
  }

  const otp = generateOtp();
  const phoneHash = hashPhone(phone);
  const sent = await sendLoyaltyWhatsAppOtp(phone, otp, OTP_CONFIG.OTP_EXPIRY_MINUTES);
  if (!sent.ok) {
    return json({ error: sent.error || 'Could not send the OTP.' }, 502);
  }

  const created = await LoyaltyOtp.create({
    businessId,
    customerId,
    phoneHash,
    phoneMasked: phone.slice(0, -4) + '****',
    otpHash: hashOtp(otp),
    expiresAt: getOtpExpiry(),
    attempts: 0,
    sentBy: String(session.name || session.email || ''),
    messageId: sent.messageId || '',
  });

  return json({
    ok: true,
    requestId: String(created._id),
    message: 'OTP sent on WhatsApp.',
    expiresIn: OTP_CONFIG.OTP_EXPIRY_MINUTES * 60,
  });
}
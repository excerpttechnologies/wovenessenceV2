import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import LoyaltyOtp from '@/models/LoyaltyOtp';
import { verifyOtp, isExpired } from '@/lib/otp';
import { posAccessDenied, MAX_VERIFY_ATTEMPTS, VERIFIED_VALID_MINUTES } from '@/lib/loyaltyOtp';

/* POST /api/loyalty/otp/verify  { business, customer, requestId, otp }

   Checks the code the customer read out from WhatsApp (user, 11-12-2026).
   On success the request id becomes the verification token the till sends
   with the bill (loyaltyOtpToken); the bill save checks it again - see
   lib/loyaltyOtp.js and app/api/sell-pos/route.js. */

const json = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'no-store' } });

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json().catch(() => ({}));
  const businessId = String(body.business || '').trim();
  const customerId = String(body.customer || '').trim();
  const requestId = String(body.requestId || '').trim();
  const otp = String(body.otp || '').replace(/\D/g, '');
  if (!isValidObjectId(businessId) || !isValidObjectId(customerId) || !isValidObjectId(requestId)) {
    return json({ error: 'Send the OTP first.' }, 422);
  }
  if (otp.length !== 6) return json({ error: 'Enter the 6-digit OTP.' }, 422);

  await dbConnect();
  const denied = await posAccessDenied(session, businessId);
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const row = await LoyaltyOtp.findById(requestId).lean();
  if (!row || String(row.businessId) !== businessId || String(row.customerId) !== customerId) {
    return json({ error: 'OTP request not found. Send a new OTP.' }, 404);
  }
  if (row.verifiedAt) {
    return json({ ok: true, token: String(row._id), validMinutes: VERIFIED_VALID_MINUTES });
  }
  if (isExpired(row.expiresAt)) return json({ error: 'The OTP has expired. Send a new OTP.' }, 410);
  if (row.attempts >= MAX_VERIFY_ATTEMPTS) {
    return json({ error: 'Too many wrong attempts. Send a new OTP.' }, 429);
  }

  if (!verifyOtp(otp, row.otpHash)) {
    await LoyaltyOtp.updateOne({ _id: row._id }, { $inc: { attempts: 1 } });
    const left = MAX_VERIFY_ATTEMPTS - (row.attempts + 1);
    return json({ error: left > 0 ? `Wrong OTP. ${left} attempt(s) left.` : 'Wrong OTP. Send a new OTP.' }, 401);
  }

  await LoyaltyOtp.updateOne({ _id: row._id }, { $set: { verifiedAt: new Date() } });
  return json({ ok: true, token: String(row._id), validMinutes: VERIFIED_VALID_MINUTES });
}

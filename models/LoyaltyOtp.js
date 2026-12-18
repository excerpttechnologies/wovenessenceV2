import mongoose from 'mongoose';

/* Loyalty redemption OTPs (user, 11-12-2026).

   Before a POS bill may spend a customer's loyalty points under a scheme with
   "OTP Required = YES", the till sends a WhatsApp OTP to the customer's mobile
   and the cashier types it back. One document per OTP request:

     otpHash     HMAC of the code (lib/otp.js) - the code itself is never stored
     verifiedAt  set once the right code is entered; the _id is then the
                 "verification token" the till sends with the bill
     usedAt      set when a bill has spent points against it - single use

   Kept apart from OtpSession (customer login) so the two flows can never
   consume or rate-limit each other. Documents expire a day after creation. */

const LoyaltyOtpSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    phoneHash: { type: String, default: '' },
    phoneMasked: { type: String, default: '' },
    otpHash: { type: String, default: '' },
    expiresAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
    verifiedAt: { type: Date, default: null },
    usedAt: { type: Date, default: null },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    sentBy: { type: String, default: '' },
    messageId: { type: String, default: '' },
  },
  { timestamps: true }
);

LoyaltyOtpSchema.index({ businessId: 1, customerId: 1, createdAt: -1 });
LoyaltyOtpSchema.index({ createdAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

export default mongoose.models.loyaltyOtp
  || mongoose.model('loyaltyOtp', LoyaltyOtpSchema, 'loyaltyotp');

import mongoose from 'mongoose';

/* Loyalty Point
   Collection name is pinned lowercase: Mongoose would pluralise it
   otherwise, and MongoDB collection names are case-sensitive. */

export const LABEL_FIELD = 'loyaltyPointName';

const LoyaltyPointSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    active: { type: String, default: "Yes" },
    loyaltyPointName: { type: String, default: '' },
    pointsToInr: { type: Number, default: 0 },
    /* THE EARNING MODEL since 30-09-2026: one point per every this-many
       rupees of purchase (25 -> a 100 bill earns 4). 0 = earns nothing.
       Replaces earningPercentage on the screen; that field stays below so a
       config saved before the change keeps working until re-saved. */
    purchaseAmountForOnePoint: { type: Number, default: 0 },
    /* months - the master's "Points expire after" dropdown */
    pointsExpireAfter: { type: Number, default: 0 },
    earningPercentage: { type: Number, default: 0 },
    minPurchaseAmount: { type: Number, default: 0 },
    maxRewardPoint: { type: Number, default: 0 },
    expiryPeriod: { type: Number, default: 0 },
    ledgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
    minRedemptionPoints: { type: Number, default: 0 },
    maxRedemptionPoints: { type: Number, default: 0 },
    minAmountForRedemption: { type: Number, default: 0 },
    redemptionType: { type: String, default: "Gateway" },
    otpRequired: { type: String, default: "No" },
    /* WHEN EARNED POINTS BECOME REDEEMABLE (27-11-2026):
       'instant'  - points earned on a bill may be redeemed on the same day
       'nextDay'  - points earned today stay pending until the next business
                    day (the behaviour every scheme had before this field
                    existed, so it is the default) */
    redeemTiming: { type: String, default: "nextDay" },
    fromDate: { type: Date, default: null },
    toDate: { type: Date, default: null },
    loyaltyPointsApplicable: { type: String, default: "Yes" },
    /* Explicit business & location applicability (02-01-2027).
       Once applicabilityConfigured === true:
         - Empty applicableLocationIds strictly means "applies NOWHERE".
         - Eligibility checks exact locationId membership in applicableLocationIds,
           so selecting a business never overrides a deselected location, and newly
           added businesses/locations are never automatically eligible.
       Legacy docs created before this change (applicabilityConfigured !== true)
       preserve their existing businessId behaviour until migrated. */
    applicableBusinessIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'business' }],
      default: [],
    },
    applicableLocationIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation' }],
      default: [],
    },
    applicabilityConfigured: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.models.loyaltyPoint ||
  mongoose.model('loyaltyPoint', LoyaltyPointSchema, 'loyaltypoint');

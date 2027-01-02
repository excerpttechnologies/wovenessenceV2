import mongoose from 'mongoose';

/* Contact Types
   Collection name pinned lowercase - Mongoose would pluralise it otherwise
   and MongoDB collection names are case-sensitive. */

export const LABEL_FIELD = 'name';

const ContactTypeSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    name: { type: String, default: '' },
    contactType: { type: String, default: '' },
    prefix: { type: String, default: '' },
    status: { type: String, default: "Active" },
    colorLebel: { type: String, default: '' },
    description: { type: String, default: '' },
    /* Selected Loyalty Point scheme assigned to this Contact Type (null = Not Applicable). */
    loyaltySchemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'loyaltyPoint', default: null },
    /* Derived flag kept in sync with loyaltySchemeId for compatibility. */
    loyaltyPointsApplicable: { type: Boolean, default: false },
    /* Explicit multi-business & multi-location applicability (02-01-2027).
       Once applicabilityConfigured === true:
         - Empty applicableLocationIds strictly means "applies NOWHERE".
         - Eligibility checks exact locationId membership in applicableLocationIds,
           so newly added locations are never automatically eligible.
       Legacy docs created before this change (applicabilityConfigured !== true)
       preserve their existing businessId behaviour until approved migration. */
    applicableBusinessIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'business' }],
      default: [],
    },
    applicableLocationIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation' }],
      default: [],
    },
    applicabilityConfigured: { type: Boolean, default: true },
    /* Optional per-location prefix overrides ({ [locationId]: 'PREFIX' }) so a
       single unified Contact Type can keep distinct location-wise customer codes
       without creating duplicate Contact Type documents. */
    locationPrefixes: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export default mongoose.models.contactType ||
  mongoose.model('contactType', ContactTypeSchema, 'contacttype');

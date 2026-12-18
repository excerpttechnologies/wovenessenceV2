// // import mongoose from 'mongoose';
// // import { buildContactSchema, LABEL_FIELD, LEGACY_CONTACT_COLLECTION } from './contactSchema.js';

// // /* LEGACY - the shared `contact` collection, where suppliers, customers and
// //    agents lived together told apart by `contactKind`.

// //    Nothing in the application imports this model directly any more. Every
// //    reader and writer goes through lib/contacts.js, which hands back this model
// //    only while CONTACT_STORAGE is not `split` (lib/contactStorage.js), and the
// //    kind's own model - models/Supplier.js, Customer.js, Agent.js - once it is.

// //    It is kept, unchanged in what it reads and writes, because `contact` is the
// //    source and the rollback target of
// //    scripts/migrateContactsToSeparateCollections.mjs, and it stays the backup
// //    until the split has been verified and the business retires it. Do not drop
// //    the collection and do not delete this file before then.

// //    The fields are the shared set in ./contactSchema.js - the same set the
// //    three kind models use - so a record copied either way keeps every field. */

// // export { LABEL_FIELD };

// // const ContactSchema = buildContactSchema();

// // /* One supplier per GST NO within a business - the rule as this collection has
// //    always enforced it: only records marked Supplier, and only those with a GST
// //    number, since customers and agents share the collection. The kind-specific
// //    form of the same rule is on models/Supplier.js. */
// // export const SUPPLIER_GST_INDEX = {
// //   key: { businessId: 1, gstNo: 1 },
// //   options: {
// //     name: 'supplier_gstNo_unique',
// //     unique: true,
// //     partialFilterExpression: { contactKind: 'Supplier', gstNo: { $gt: '' } },
// //     collation: { locale: 'en', strength: 2 },
// //   },
// // };
// // ContactSchema.index(SUPPLIER_GST_INDEX.key, SUPPLIER_GST_INDEX.options);

// // export default mongoose.models.contact ||
// //   mongoose.model('contact', ContactSchema, LEGACY_CONTACT_COLLECTION);


// //SAGAR



// import mongoose from 'mongoose';
// import { normalizePhone } from '../lib/phone.js';

// /* Suppliers
//    Collection name pinned lowercase - Mongoose would pluralise it otherwise
//    and MongoDB collection names are case-sensitive. */

// export const LABEL_FIELD = 'businessName';

// const ContactSchema = new mongoose.Schema(
//   {
//     businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
//     /* AVAILABILITY SCOPE (Masters > Master Data Scope). Same two fields the
//        split kind models carry - while CONTACT_STORAGE is unset this schema is
//        what suppliers, customers and agents are actually written through, so
//        omitting them here would silently drop a record's assignment. */
//     scope: { type: String, enum: ['universal', 'locations', null], default: null, index: true },
//     locationIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'companyLocation', default: [] },
//     typeId: { type: mongoose.Schema.Types.ObjectId, ref: 'contactType', default: null },
//     businessType: { type: String, default: '' },
//     gstNo: { type: String, default: '' },
//     contactType2: { type: String, default: "Individual" },
//     businessName: { type: String, default: '' },
//     shortName: { type: String, default: '' },
//     /* Read off the GST portal's taxpayer result and kept as the portal
//        printed it - Active / Cancelled, Regular / Composition, Yes / No. They
//        are stored so the registration a supplier was accepted on can still be
//        seen later; nothing computes from them. The two jurisdiction offices
//        have no field on the form at all and are held only as a record of what
//        the search returned. */
//     additionalTradeName: { type: String, default: '' },
//     gstStatus: { type: String, default: '' },
//     gstTaxpayerType: { type: String, default: '' },
//     gstAadhaarAuthenticated: { type: String, default: '' },
//     gstEkycVerified: { type: String, default: '' },
//     gstAdministrativeOffice: { type: String, default: '' },
//     gstOtherOffice: { type: String, default: '' },
//     prefix: { type: String, default: "Mr." },
//     firstName: { type: String, default: '' },
//     middleName: { type: String, default: '' },
//     lastName: { type: String, default: '' },
//     dob: { type: Date, default: null },
//     gender: { type: String, default: '' },
//     allowLogin: { type: Boolean, default: false },
//     userName: { type: String, default: '' },
//     password: { type: String, default: '' },
//     billingAddressLine1: { type: String, default: '' },
//     billingAddressLine2: { type: String, default: '' },
//     billingCity: { type: String, default: '' },
//     billingState: { type: String, default: '' },
//     billingCountry: { type: String, default: '' },
//     billingDistrict: { type: String, default: '' },
//    billingTaluk: { type: String, default: '' },
//     billingZipCode: { type: String, default: '' },
//     billingMobile: { type: String, default: '' },
//     billingAlternateContactNumber: { type: String, default: '' },
//     normalizedMobile: { type: String, default: '', index: true },
//     normalizedAltMobile: { type: String, default: '', index: true },
//     createdLocationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null },
//     createdBy: { type: String, default: '' },
//     status: { type: String, default: 'Active' },
//     billingLandline: { type: String, default: '' },
//     billingFax: { type: String, default: '' },
//     billingEmail: { type: String, default: '' },
//     billingEmail2: { type: String, default: '' },
//     billingWebsiteUrl: { type: String, default: '' },
//     shippingAddressLine1: { type: String, default: '' },
//     shippingAddressLine2: { type: String, default: '' },
//     shippingCity: { type: String, default: '' },
//     shippingState: { type: String, default: '' },
//     shippingCountry: { type: String, default: '' },
//     shippingDistrict: { type: String, default: '' },
//     shippingZipCode: { type: String, default: '' },
//     shippingMobile: { type: String, default: '' },
//     shippingAlternateContactNumber: { type: String, default: '' },
//     shippingLandline: { type: String, default: '' },
//     shippingFax: { type: String, default: '' },
//     shippingEmail: { type: String, default: '' },
//     shippingEmail2: { type: String, default: '' },
//     shippingWebsiteUrl: { type: String, default: '' },
//     sameAsBilling: { type: Boolean, default: false },
//     markupPriceCalculation: { type: String, default: "Purchase Rate" },
//     discountType: { type: String, default: '' },
//     discount: { type: Number, default: null },
//     markUpOnCostRsp: { type: Number, default: null },
//     rspRoundOff: { type: Number, default: null },
//     markUpOnCostWsp: { type: Number, default: null },
//     wspRoundOff: { type: Number, default: null },
//     markUpOnCostDp: { type: Number, default: null },
//     dpRoundOff: { type: Number, default: null },
//     agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'contact', default: null },
//     commissionPercent: { type: Number, default: null },
//     paymentLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
//     orderDeliveryEstimatedDays: { type: Number, default: null },
//     orderAcceptedDelaysDays: { type: Number, default: null },
//     orderAdvanceLimit: { type: Number, default: null },
//     paymentWithinDays: { type: Number, default: null },
//     paymentDateType: { type: String, default: '' },
//     /* Payment Setup on the Agent form asks for these two as dates rather than
//        for a "Payment Date Type" choice, matching the deployed screen. Supplier
//        and Customer still use paymentDateType, so all three keys coexist. */
//     entryDate: { type: Date, default: null },
//     documentDate: { type: Date, default: null },
//     discountAllowWithinPercent: { type: Number, default: null },
//     discountAllowInDays: { type: Number, default: null },
//     purchaseTermsId: { type: mongoose.Schema.Types.ObjectId, ref: 'purchaseTerm', default: null },
//     logisticsTerms: { type: String, default: '' },
//     supplierType: { type: String, default: '' },
//     openingBalance: { type: Number, default: 0 },
//     purchasesLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
//     purchasesReturnLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
//     consignmentPurchases: { type: String, default: '' },
//     pan: { type: String, default: '' },
//     cin: { type: String, default: '' },
//     gstType: { type: String, default: '' },
//     gstRegDate: { type: Date, default: null },
//     ssiNo: { type: String, default: '' },
//     ssiRegDate: { type: Date, default: null },
//     msmeNo: { type: String, default: '' },
//     msmeRegDate: { type: Date, default: null },
//     tdsLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
//     tdsPercent: { type: Number, default: null },
//     tdsName: { type: String, default: '' },
//     tdsSection: { type: String, default: '' },
//     bankAccountName: { type: String, default: '' },
//     bankName: { type: String, default: '' },
//     accountNo: { type: String, default: '' },
//     ifsc: { type: String, default: '' },
//     swiftCode: { type: String, default: '' },
//     allowProduction: { type: String, default: '' },
//     allowToStockPoint: { type: String, default: '' },
//     maximumOverDueDays: { type: Number, default: null },

//     /* Customer form only - the deployed Sales Details / Financial Details tabs.
//        Supplier and Agent have no equivalent, so these stay empty on those two.
//        See app/admin/contact/customer/README-CUSTOMER-FORM.md */
//     priceList: { type: String, default: 'ON RSP' },
//     /* Customer > Sales Details: Profit Sharing Percentage % (30-10-2026) */
//     profitSharingPercent: { type: Number, default: null },
//     saleDueDate: { type: Number, default: null },
//     interestChargedIfDelay: { type: Number, default: null },
//     graceDays: { type: Number, default: null },
//     invoiceCreditLimit: { type: Number, default: null },
//     overdues: { type: Number, default: null },
//     overduesDaysLock: { type: Number, default: null },
//     logisticsApplicable: { type: String, default: '' },
//     salesTermId: { type: mongoose.Schema.Types.ObjectId, ref: 'salesTerm', default: null },
//     transporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'transporter', default: null },
//     remarks: { type: String, default: '' },
//     customerType: { type: String, default: '' },
//     additionalDetails: { type: String, default: '' },
//     salesLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
//     salesReturnLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
//     /* supplier / agent / customer share this collection; stamped server-side */
//     contactKind: { type: String, enum: ['Supplier', 'Agent', 'Customer'], index: true },
//     contactId: { type: String, index: true },
//   },
//   { timestamps: true }
// );

// ContactSchema.pre('save', function syncNormalizedPhones(next) {
//   if (this.isModified('billingMobile') || !this.normalizedMobile) {
//     this.normalizedMobile = normalizePhone(this.billingMobile);
//   }
//   if (this.isModified('billingAlternateContactNumber') || !this.normalizedAltMobile) {
//     this.normalizedAltMobile = normalizePhone(this.billingAlternateContactNumber);
//   }
//   next();
// });

// ContactSchema.pre('findOneAndUpdate', function syncNormalizedPhonesOnUpdate(next) {
//   const update = this.getUpdate() || {};
//   const flat = update.$set || update;
//   if (Object.prototype.hasOwnProperty.call(flat, 'billingMobile')) {
//     const val = normalizePhone(flat.billingMobile);
//     if (update.$set) update.$set.normalizedMobile = val;
//     else update.normalizedMobile = val;
//   }
//   if (Object.prototype.hasOwnProperty.call(flat, 'billingAlternateContactNumber')) {
//     const val = normalizePhone(flat.billingAlternateContactNumber);
//     if (update.$set) update.$set.normalizedAltMobile = val;
//     else update.normalizedAltMobile = val;
//   }
//   next();
// });

// ContactSchema.index({ businessId: 1, contactKind: 1, createdAt: -1 });
// ContactSchema.index({ businessId: 1, contactKind: 1, scope: 1, locationIds: 1 });
// ContactSchema.index({ contactKind: 1, normalizedMobile: 1 });
// ContactSchema.index({ contactKind: 1, normalizedAltMobile: 1 });
// ContactSchema.index({ contactKind: 1, firstName: 1 });
// ContactSchema.index({ contactKind: 1, businessName: 1 });
// ContactSchema.index({ contactKind: 1, contactId: 1 });
// ContactSchema.index({ contactKind: 1, createdAt: -1 });

// export default mongoose.models.contact ||
//   mongoose.model('contact', ContactSchema, 'contact');




import mongoose from 'mongoose';
import { normalizePhone } from '../lib/phone.js';

/* Suppliers
   Collection name pinned lowercase - Mongoose would pluralise it otherwise
   and MongoDB collection names are case-sensitive. */

export const LABEL_FIELD = 'businessName';

const ContactSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    /* AVAILABILITY SCOPE (Masters > Master Data Scope). Same two fields the
       split kind models carry - while CONTACT_STORAGE is unset this schema is
       what suppliers, customers and agents are actually written through, so
       omitting them here would silently drop a record's assignment. */
    scope: { type: String, enum: ['universal', 'locations', null], default: null, index: true },
    locationIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'companyLocation', default: [] },
    typeId: { type: mongoose.Schema.Types.ObjectId, ref: 'contactType', default: null },
    businessType: { type: String, default: '' },
    gstNo: { type: String, default: '' },
    contactType2: { type: String, default: "Individual" },
    businessName: { type: String, default: '' },
    shortName: { type: String, default: '' },
    /* Read off the GST portal's taxpayer result and kept as the portal
       printed it - Active / Cancelled, Regular / Composition, Yes / No. They
       are stored so the registration a supplier was accepted on can still be
       seen later; nothing computes from them. The two jurisdiction offices
       have no field on the form at all and are held only as a record of what
       the search returned. */
    additionalTradeName: { type: String, default: '' },
    gstStatus: { type: String, default: '' },
    gstTaxpayerType: { type: String, default: '' },
    gstAadhaarAuthenticated: { type: String, default: '' },
    gstEkycVerified: { type: String, default: '' },
    gstAdministrativeOffice: { type: String, default: '' },
    gstOtherOffice: { type: String, default: '' },
    prefix: { type: String, default: "Mr." },
    firstName: { type: String, default: '' },
    middleName: { type: String, default: '' },
    lastName: { type: String, default: '' },
    dob: { type: Date, default: null },
    gender: { type: String, default: '' },
    allowLogin: { type: Boolean, default: false },
    userName: { type: String, default: '' },
    password: { type: String, default: '' },
    billingAddressLine1: { type: String, default: '' },
    billingAddressLine2: { type: String, default: '' },
    billingCity: { type: String, default: '' },
    billingState: { type: String, default: '' },
    billingCountry: { type: String, default: '' },
    billingDistrict: { type: String, default: '' },
   billingTaluk: { type: String, default: '' },
    billingZipCode: { type: String, default: '' },
    billingMobile: { type: String, default: '' },
    billingAlternateContactNumber: { type: String, default: '' },
    normalizedMobile: { type: String, default: '', index: true },
    normalizedAltMobile: { type: String, default: '', index: true },
    createdLocationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null },
    createdBy: { type: String, default: '' },
    status: { type: String, default: 'Active' },
    billingLandline: { type: String, default: '' },
    billingFax: { type: String, default: '' },
    billingEmail: { type: String, default: '' },
    billingEmail2: { type: String, default: '' },
    billingWebsiteUrl: { type: String, default: '' },
    shippingAddressLine1: { type: String, default: '' },
    shippingAddressLine2: { type: String, default: '' },
    shippingCity: { type: String, default: '' },
    shippingState: { type: String, default: '' },
    shippingCountry: { type: String, default: '' },
    shippingDistrict: { type: String, default: '' },
    shippingZipCode: { type: String, default: '' },
    shippingMobile: { type: String, default: '' },
    shippingAlternateContactNumber: { type: String, default: '' },
    shippingLandline: { type: String, default: '' },
    shippingFax: { type: String, default: '' },
    shippingEmail: { type: String, default: '' },
    shippingEmail2: { type: String, default: '' },
    shippingWebsiteUrl: { type: String, default: '' },
    sameAsBilling: { type: Boolean, default: false },
    markupPriceCalculation: { type: String, default: "Purchase Rate" },
    discountType: { type: String, default: '' },
    discount: { type: Number, default: null },
    markUpOnCostRsp: { type: Number, default: null },
    rspRoundOff: { type: Number, default: null },
    markUpOnCostWsp: { type: Number, default: null },
    wspRoundOff: { type: Number, default: null },
    markUpOnCostDp: { type: Number, default: null },
    dpRoundOff: { type: Number, default: null },
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'contact', default: null },
    commissionPercent: { type: Number, default: null },
    paymentLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
    orderDeliveryEstimatedDays: { type: Number, default: null },
    orderAcceptedDelaysDays: { type: Number, default: null },
    orderAdvanceLimit: { type: Number, default: null },
    paymentWithinDays: { type: Number, default: null },
    paymentDateType: { type: String, default: '' },
    /* Payment Setup on the Agent form asks for these two as dates rather than
       for a "Payment Date Type" choice, matching the deployed screen. Supplier
       and Customer still use paymentDateType, so all three keys coexist. */
    entryDate: { type: Date, default: null },
    documentDate: { type: Date, default: null },
    discountAllowWithinPercent: { type: Number, default: null },
    discountAllowInDays: { type: Number, default: null },
    purchaseTermsId: { type: mongoose.Schema.Types.ObjectId, ref: 'purchaseTerm', default: null },
    logisticsTerms: { type: String, default: '' },
    supplierType: { type: String, default: '' },
    openingBalance: { type: Number, default: 0 },
    purchasesLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
    purchasesReturnLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
    consignmentPurchases: { type: String, default: '' },
    pan: { type: String, default: '' },
    cin: { type: String, default: '' },
    gstType: { type: String, default: '' },
    gstRegDate: { type: Date, default: null },
    ssiNo: { type: String, default: '' },
    ssiRegDate: { type: Date, default: null },
    msmeNo: { type: String, default: '' },
    msmeRegDate: { type: Date, default: null },
    tdsLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
    tdsPercent: { type: Number, default: null },
    tdsName: { type: String, default: '' },
    tdsSection: { type: String, default: '' },
    bankAccountName: { type: String, default: '' },
    bankName: { type: String, default: '' },
    accountNo: { type: String, default: '' },
    ifsc: { type: String, default: '' },
    swiftCode: { type: String, default: '' },
    allowProduction: { type: String, default: '' },
    allowToStockPoint: { type: String, default: '' },
    maximumOverDueDays: { type: Number, default: null },

    /* Customer form only - the deployed Sales Details / Financial Details tabs.
       Supplier and Agent have no equivalent, so these stay empty on those two.
       See app/admin/contact/customer/README-CUSTOMER-FORM.md */
    priceList: { type: String, default: 'ON RSP' },
    /* Customer > Sales Details: Profit Sharing Percentage % (30-10-2026) */
    profitSharingPercent: { type: Number, default: null },
    saleDueDate: { type: Number, default: null },
    interestChargedIfDelay: { type: Number, default: null },
    graceDays: { type: Number, default: null },
    invoiceCreditLimit: { type: Number, default: null },
    overdues: { type: Number, default: null },
    overduesDaysLock: { type: Number, default: null },
    logisticsApplicable: { type: String, default: '' },
    salesTermId: { type: mongoose.Schema.Types.ObjectId, ref: 'salesTerm', default: null },
    transporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'transporter', default: null },
    remarks: { type: String, default: '' },
    customerType: { type: String, default: '' },
    additionalDetails: { type: String, default: '' },
    /* Customer-level loyalty settings (user, 11-12-2026). They were missing
       here, so the customer edit page's Loyalty Points Applicable / Loyalty
       Point Scheme were silently dropped on save (strict schema) and the till
       kept showing "Loyalty Points Not Applicable for This Customer Type".
       Same definitions as models/contactSchema.js. */
    loyaltyPointsApplicable: { type: String, default: '' },
    loyaltyPointSchemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'loyaltyPoint', default: null },
    salesLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
    salesReturnLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
    /* supplier / agent / customer share this collection; stamped server-side */
    contactKind: { type: String, enum: ['Supplier', 'Agent', 'Customer'], index: true },
    contactId: { type: String, index: true },
  },
  { timestamps: true }
);

ContactSchema.pre('save', function syncNormalizedPhones(next) {
  if (this.isModified('billingMobile') || !this.normalizedMobile) {
    this.normalizedMobile = normalizePhone(this.billingMobile);
  }
  if (this.isModified('billingAlternateContactNumber') || !this.normalizedAltMobile) {
    this.normalizedAltMobile = normalizePhone(this.billingAlternateContactNumber);
  }
  next();
});

ContactSchema.pre('findOneAndUpdate', function syncNormalizedPhonesOnUpdate(next) {
  const update = this.getUpdate() || {};
  const flat = update.$set || update;
  if (Object.prototype.hasOwnProperty.call(flat, 'billingMobile')) {
    const val = normalizePhone(flat.billingMobile);
    if (update.$set) update.$set.normalizedMobile = val;
    else update.normalizedMobile = val;
  }
  if (Object.prototype.hasOwnProperty.call(flat, 'billingAlternateContactNumber')) {
    const val = normalizePhone(flat.billingAlternateContactNumber);
    if (update.$set) update.$set.normalizedAltMobile = val;
    else update.normalizedAltMobile = val;
  }
  next();
});

ContactSchema.index({ businessId: 1, contactKind: 1, createdAt: -1 });
ContactSchema.index({ businessId: 1, contactKind: 1, scope: 1, locationIds: 1 });
ContactSchema.index({ contactKind: 1, normalizedMobile: 1 });
ContactSchema.index({ contactKind: 1, normalizedAltMobile: 1 });
ContactSchema.index({ contactKind: 1, firstName: 1 });
ContactSchema.index({ contactKind: 1, businessName: 1 });
ContactSchema.index({ contactKind: 1, contactId: 1 });
ContactSchema.index({ contactKind: 1, createdAt: -1 });

export default mongoose.models.contact ||
  mongoose.model('contact', ContactSchema, 'contact');


  
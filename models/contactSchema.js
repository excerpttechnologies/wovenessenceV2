import mongoose from 'mongoose';
import { normalizePhone } from '../lib/phone.js';

/* THE CONTACT FIELD SET - shared by models/Supplier.js, models/Customer.js,
   models/Agent.js and the legacy models/Contact.js.

   Suppliers, customers and agents used to live together in one `contact`
   collection, told apart by `contactKind`. They now each have a collection of
   their own (supplier / customer / agent), moved there with their original
   _id by scripts/migrateContactsToSeparateCollections.mjs, so every
   supplierId, customerId and agentId already stored anywhere in the ERP
   still resolves to the same record.

   The field set is deliberately NOT split per kind. The three forms use
   different subsets of it, but the documents were written against this one
   schema for their whole life, and a narrower schema would make Mongoose
   quietly drop a field the moment an old record is saved again. One set, so
   no field a record already carries can be lost by editing it.

   A function rather than a shared Schema instance: a Mongoose schema belongs
   to the model compiled from it, and each collection declares its own
   indexes. */

export const LABEL_FIELD = 'businessName';

/* The three kinds, and the collection each one now lives in. Singular and
   pinned lowercase like every other collection in this database (contact,
   grc, contacttype, salesperson) - and NOT `customers`, which already exists
   and belongs to the e-commerce storefront's shopper accounts (Google login,
   a unique index on email). */
export const CONTACT_KINDS = ['Supplier', 'Customer', 'Agent'];
export const COLLECTION_BY_KIND = { Supplier: 'supplier', Customer: 'customer', Agent: 'agent' };
export const LEGACY_CONTACT_COLLECTION = 'contact';

export function buildContactSchema({ kind } = {}) {
  const schema = new mongoose.Schema(
    {
      businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
      /* AVAILABILITY SCOPE (Masters > Master Data Scope).

         'universal' - available in every location of the business
         'locations' - available only where locationIds names it
         absent      - a record that predates the setting; treated as
                       universal, so an upgrade hides nothing

         Kept here rather than on one kind, because suppliers, customers and
         agents share this field set and all three have their own scope row on
         the Masters screen. Nothing about the existing relationships changes:
         supplierId / customerId / agentId on transactions still point at the
         same _id. */
      scope: { type: String, enum: ['universal', 'locations', null], default: null, index: true },
      locationIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'companyLocation', default: [] },
      typeId: { type: mongoose.Schema.Types.ObjectId, ref: 'contactType', default: null },
      businessType: { type: String, default: '' },
      gstNo: { type: String, default: '' },
      contactType2: { type: String, default: 'Individual' },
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
      gstCoreBusinessActivity: { type: String, default: '' },
      hsn: { type: String, default: '' },
      gstAadhaarAuthenticated: { type: String, default: '' },
      gstEkycVerified: { type: String, default: '' },
      gstAdministrativeOffice: { type: String, default: '' },
      gstOtherOffice: { type: String, default: '' },
      prefix: { type: String, default: 'Mr.' },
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
      markupPriceCalculation: { type: String, default: 'Purchase Rate' },
      discountType: { type: String, default: '' },
      discount: { type: Number, default: null },
      markUpOnCostRsp: { type: Number, default: null },
      rspRoundOff: { type: Number, default: null },
      markUpOnCostWsp: { type: Number, default: null },
      wspRoundOff: { type: Number, default: null },
      markUpOnCostDp: { type: Number, default: null },
      dpRoundOff: { type: Number, default: null },
      /* a supplier's agent - an Agent, now in the agent collection */
      agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'agent', default: null },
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
      /* Customer-level Loyalty Point configuration (27-11-2026).
         '' on loyaltyPointsApplicable = inherit from Contact Type (preserves
         all existing customer records without migration). 'YES' / 'NO' acts as
         a customer-level override. loyaltyPointSchemeId = null -> Default / Auto Apply. */
      loyaltyPointsApplicable: { type: String, default: '' },
      loyaltyPointSchemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'loyaltyPoint', default: null },
      salesLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },
      salesReturnLedgerId: { type: mongoose.Schema.Types.ObjectId, ref: 'ledger', default: null },

      /* Still stamped on every record even though the collection now says what
         a record is. It keeps each document self-describing, and it is what
         lets a record be copied back into the legacy `contact` collection
         (the migration's --rollback) without anyone having to classify it
         again. On a kind-specific model it is pinned to that kind. */
      contactKind: kind
        ? { type: String, enum: [kind], default: kind }
        : { type: String, enum: CONTACT_KINDS, index: true },
      contactId: { type: String, index: true },
    },
    { timestamps: true }
  );
  schema.pre('save', function syncNormalizedPhones(next) {
    if (this.isModified('billingMobile') || !this.normalizedMobile) {
      this.normalizedMobile = normalizePhone(this.billingMobile);
    }
    if (this.isModified('billingAlternateContactNumber') || !this.normalizedAltMobile) {
      this.normalizedAltMobile = normalizePhone(this.billingAlternateContactNumber);
    }
    next();
  });

  schema.pre('findOneAndUpdate', function syncNormalizedPhonesOnUpdate(next) {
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

  schema.index({ businessId: 1, contactKind: 1, createdAt: -1 });
  schema.index({ businessId: 1, contactKind: 1, scope: 1, locationIds: 1 });
  schema.index({ contactKind: 1, normalizedMobile: 1 });
  schema.index({ contactKind: 1, normalizedAltMobile: 1 });
  schema.index({ contactKind: 1, firstName: 1 });
  schema.index({ contactKind: 1, businessName: 1 });
  schema.index({ contactKind: 1, contactId: 1 });
  schema.index({ contactKind: 1, createdAt: -1 });
  return schema;
}

// import mongoose from 'mongoose';

// /* Pos
//    Collection name pinned lowercase - Mongoose would pluralise it otherwise
//    and MongoDB collection names are case-sensitive. */

// export const LABEL_FIELD = 'invoiceNo';

// const PosInvoiceSchema = new mongoose.Schema(
//   {
//     businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
//     locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
//     finYear: { type: String, default: '', index: true },
//     date: { type: Date, default: null },
//     invoiceNo: { type: String, default: '' },
//     counterId: { type: mongoose.Schema.Types.ObjectId, default: null },
//     /* Authenticated user who created this POS invoice (immutable after create)
//        and last user who modified it. Used to isolate Cashier visibility while
//        retaining Admin/Super Admin audit visibility across edits. */
//     createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', default: null, index: true },
//     createdByName: { type: String, default: '' },
//     updatedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', default: null },
//     updatedByName: { type: String, default: '' },
//     customerId: { type: mongoose.Schema.Types.ObjectId, default: null },
//     customerContact: { type: String, default: '' },
//     customerSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
//     exempted: { type: String, default: '' },
//     billingType: { type: String, default: '' },
//     paymentStatus: { type: String, default: '' },

//     /* WHERE THE SALE CAME FROM. The business asked for Instagram orders to be
//        attributable without an integration, so the till records the channel
//        on the bill itself. Only "instagram" is stored; anything else, old or
//        new, is an offline store sale (see lib/salesChannel.js). No document is
//        rewritten - the field is absent until an operator sets it. */
//     salesChannel: {
//       type: String,
//       enum: ['', 'instagram'],
//       default: '',
//       index: true,
//     },
//     /* Shipping charge entered on the till. Part of totalAmount, but kept
//        separately too so a bill can say WHY its total exceeds the goods. */
//     shipping: { type: Number, default: 0 },
//     /* Optional structured shipment breakdown (Porter / Rapido / Other + GST).
//        Kept alongside numeric `shipping` so legacy bills stay untouched. */
//     shippingDetails: {
//       enabled: { type: Boolean, default: false },
//       provider: { type: String, default: '' },
//       customProvider: { type: String, default: '' },
//       amount: { type: Number, default: 0 },
//       taxInclusive: { type: Boolean, default: false },
//       gstRate: { type: Number, default: 18 },
//       taxableAmount: { type: Number, default: 0 },
//       cgst: { type: Number, default: 0 },
//       sgst: { type: Number, default: 0 },
//       igst: { type: Number, default: 0 },
//       totalGst: { type: Number, default: 0 },
//       totalAmount: { type: Number, default: 0 },
//     },
//     roundOff: { type: Number, default: 0 },
//     totalAmount: { type: Number, default: 0 },
//     paid: { type: Number, default: 0 },
//     sellDue: { type: Number, default: 0 },
//     payments: { type: mongoose.Schema.Types.Mixed, default: [] },

//     /* LOYALTY POINTS on this bill. Declared here because Mongoose's strict
//        mode silently DROPS anything that is not - documents written by an
//        earlier deployment carry these three keys and this schema was throwing
//        them away on every save.

//        totalAmount is the goods, undiscounted. loyaltyAmount is what the
//        redeemed points took off it, and is counted as a payment rather than as
//        a discount - so a 1000 bill settled with 300 points stores
//        totalAmount 1000, loyaltyAmount 300, and 700 left for the customer.
//        The points themselves live in models/LoyaltyLedger.js; these are the
//        bill's own record of what happened. */
//     loyaltyPointsRedeemed: { type: Number, default: 0 },
//     loyaltyPointsEarned: { type: Number, default: 0 },
//     loyaltyAmount: { type: Number, default: 0 },
//     loyaltySchemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'loyaltyPoint', default: null },
//     loyaltySchemeName: { type: String, default: '' },
//     sellNote: { type: String, default: '' },
//     staffNote: { type: String, default: '' },

//     /* Exchange linkage when a new bill credits a prior POS return / invoice */
//     exchangeParentInvoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'posInvoice', default: null, index: true },
//     exchangeParentInvoiceNo: { type: String, default: '' },
//     exchangeReturnId: { type: mongoose.Schema.Types.ObjectId, ref: 'posReturn', default: null, index: true },
//     exchangeReturnNo: { type: String, default: '' },
//     exchangeCreditAmount: { type: Number, default: 0 },

//     /* line items are free-form per document type */
//     items: { type: mongoose.Schema.Types.Mixed, default: [] },
//   },
//   { timestamps: true }
// );

// /* Report scope: business/location plus the invoice date. `date` is nullable
//    on legacy bills, so the dashboard also has a createdAt fallback; these
//    indexes keep the normal dated path covered without changing any document. */
// PosInvoiceSchema.index({ businessId: 1, date: 1 });
// PosInvoiceSchema.index({ businessId: 1, locationId: 1, date: 1 });
// PosInvoiceSchema.index({ businessId: 1, locationId: 1, createdByUserId: 1, date: 1 });
// PosInvoiceSchema.index({ businessId: 1, invoiceNo: 1 });
// PosInvoiceSchema.index({ businessId: 1, customerId: 1, finYear: 1, locationId: 1, date: 1 });
// /* Channel is an equality match on the dashboard's Instagram scope, alongside
//    the same business/date range the report already uses. */
// PosInvoiceSchema.index({ businessId: 1, salesChannel: 1, date: 1 });

// export default mongoose.models.posInvoice ||
//   mongoose.model('posInvoice', PosInvoiceSchema, 'posinvoice');



import mongoose from 'mongoose';

/* Pos
   Collection name pinned lowercase - Mongoose would pluralise it otherwise
   and MongoDB collection names are case-sensitive. */

export const LABEL_FIELD = 'invoiceNo';

const PosInvoiceSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
    finYear: { type: String, default: '', index: true },
    date: { type: Date, default: null },
    invoiceNo: { type: String, default: '' },
    counterId: { type: mongoose.Schema.Types.ObjectId, default: null },
    /* Authenticated user who created this POS invoice (immutable after create)
       and last user who modified it. Used to isolate Cashier visibility while
       retaining Admin/Super Admin audit visibility across edits. */
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', default: null, index: true },
    createdByName: { type: String, default: '' },
    updatedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', default: null },
    updatedByName: { type: String, default: '' },
    customerId: { type: mongoose.Schema.Types.ObjectId, default: null },
    customerContact: { type: String, default: '' },
    customerSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
    exempted: { type: String, default: '' },
    billingType: { type: String, default: '' },
    paymentStatus: { type: String, default: '' },

    /* WHERE THE SALE CAME FROM. The business asked for Instagram orders to be
       attributable without an integration, so the till records the channel
       on the bill itself. Only "instagram" is stored; anything else, old or
       new, is an offline store sale (see lib/salesChannel.js). No document is
       rewritten - the field is absent until an operator sets it. */
    salesChannel: {
      type: String,
      enum: ['', 'instagram'],
      default: '',
      index: true,
    },
    /* Shipping charge entered on the till. Part of totalAmount, but kept
       separately too so a bill can say WHY its total exceeds the goods. */
    shipping: { type: Number, default: 0 },
    /* Optional structured shipment breakdown (Porter / Rapido / Other + GST).
       Kept alongside numeric `shipping` so legacy bills stay untouched. */
    shippingDetails: {
      enabled: { type: Boolean, default: false },
      provider: { type: String, default: '' },
      customProvider: { type: String, default: '' },
      amount: { type: Number, default: 0 },
      taxInclusive: { type: Boolean, default: false },
      gstRate: { type: Number, default: 18 },
      taxableAmount: { type: Number, default: 0 },
      cgst: { type: Number, default: 0 },
      sgst: { type: Number, default: 0 },
      igst: { type: Number, default: 0 },
      totalGst: { type: Number, default: 0 },
      totalAmount: { type: Number, default: 0 },
    },
    roundOff: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    paid: { type: Number, default: 0 },
    sellDue: { type: Number, default: 0 },
    payments: { type: mongoose.Schema.Types.Mixed, default: [] },

    /* LOYALTY POINTS on this bill. Declared here because Mongoose's strict
       mode silently DROPS anything that is not - documents written by an
       earlier deployment carry these three keys and this schema was throwing
       them away on every save.

       totalAmount is the goods, undiscounted. loyaltyAmount is what the
       redeemed points took off it, and is counted as a payment rather than as
       a discount - so a 1000 bill settled with 300 points stores
       totalAmount 1000, loyaltyAmount 300, and 700 left for the customer.
       The points themselves live in models/LoyaltyLedger.js; these are the
       bill's own record of what happened. */
    loyaltyPointsRedeemed: { type: Number, default: 0 },
    loyaltyPointsEarned: { type: Number, default: 0 },
    loyaltyAmount: { type: Number, default: 0 },
    loyaltySchemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'loyaltyPoint', default: null },
    loyaltySchemeName: { type: String, default: '' },
    sellNote: { type: String, default: '' },
    staffNote: { type: String, default: '' },

    /* Exchange linkage when a new bill credits a prior POS return / invoice */
    exchangeParentInvoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'posInvoice', default: null, index: true },
    exchangeParentInvoiceNo: { type: String, default: '' },
    exchangeReturnId: { type: mongoose.Schema.Types.ObjectId, ref: 'posReturn', default: null, index: true },
    exchangeReturnNo: { type: String, default: '' },
    exchangeCreditAmount: { type: Number, default: 0 },
    exchangeReplacementAmount: Number,
    exchangeSettlementAmount: Number,
    exchangeRefundPayments: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    exchangeRefundAmount: Number,
    exchangeRequestId: String,
    returnRevision: Number,

    /* GSTR-1 B2BA (amendments) - set by PUT /api/sell-pos/<id> when a bill is
       edited. originalDate / originalTotalAmount keep the bill as first
       issued (only the first edit writes them); amendedAt is the last edit.
       Added 11-12-2026. */
    amendedAt: { type: Date, default: null },
    originalDate: { type: Date, default: null },
    originalTotalAmount: { type: Number, default: null },

    /* line items are free-form per document type */
    items: { type: mongoose.Schema.Types.Mixed, default: [] },
    incentiveSnapshots: { type: [mongoose.Schema.Types.Mixed], default: undefined, select: false },
  },
  { timestamps: true }
);

/* Report scope: business/location plus the invoice date. `date` is nullable
   on legacy bills, so the dashboard also has a createdAt fallback; these
   indexes keep the normal dated path covered without changing any document. */
PosInvoiceSchema.index({ businessId: 1, date: 1 });
PosInvoiceSchema.index({ businessId: 1, locationId: 1, date: 1 });
PosInvoiceSchema.index({ businessId: 1, locationId: 1, createdByUserId: 1, date: 1 });
PosInvoiceSchema.index({ businessId: 1, invoiceNo: 1 });
PosInvoiceSchema.index({ businessId: 1, customerId: 1, finYear: 1, locationId: 1, date: 1 });
/* Channel is an equality match on the dashboard's Instagram scope, alongside
   the same business/date range the report already uses. */
PosInvoiceSchema.index({ businessId: 1, salesChannel: 1, date: 1 });
PosInvoiceSchema.index({ exchangeRequestId: 1 }, { unique: true, sparse: true });

export default mongoose.models.posInvoice ||
  mongoose.model('posInvoice', PosInvoiceSchema, 'posinvoice');

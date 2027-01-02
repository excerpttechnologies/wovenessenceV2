// import mongoose from 'mongoose';

// /* POS Returns - a credit raised against a POS invoice.

//    The model previously declared `locationId` TWICE, the second declaration
//    without a ref, which is what Mongoose keeps; the field silently lost its
//    relationship to companyLocation and every location join on a return came
//    back empty. Declared once now, with the ref.

//    The rest of the fields are the return itself: which invoice, which units,
//    how much was refunded and how. Returned quantity is not a number the
//    operator types - it is the count of the barcodes on this document, and the
//    route checks each one was actually sold on the invoice being credited.

//    Collection name pinned lowercase - Mongoose would pluralise it otherwise
//    and MongoDB collection names are case-sensitive. */

// export const LABEL_FIELD = 'invoiceNo';

// const PosReturnSchema = new mongoose.Schema(
//   {
//     businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
//     locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
//     stockPointId: { type: mongoose.Schema.Types.ObjectId, ref: 'stockPoint', default: null },
//     finYear: { type: String, default: '', index: true },
//     date: { type: Date, default: null },

//     /* the credit note's own number */
//     invoiceNo: { type: String, default: '', index: true },

//     /* what is being credited, and any linked replacement exchange invoice */
//     parentInvoice: { type: String, default: '', index: true },
//     parentInvoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'posInvoice', default: null },
//     exchangeInvoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'posInvoice', default: null, index: true },
//     exchangeInvoiceNo: { type: String, default: '' },

//     customerId: { type: mongoose.Schema.Types.ObjectId, default: null },
//     customerName: { type: String, default: '' },
//     customerContact: { type: String, default: '' },

//     /* money. refundAmount is what actually left the till. */
//     totalAmount: { type: Number, default: 0 },
//     taxableAmount: { type: Number, default: 0 },
//     taxAmount: { type: Number, default: 0 },
//     refundAmount: { type: Number, default: 0 },
//     refundMode: { type: String, default: 'Cash' },
//     paymentStatus: { type: String, default: 'Refunded' },

//     /* The channel of the invoice being credited, copied when the return is
//        raised. A return against an Instagram bill must reduce Instagram
//        revenue, not the offline store's. Legacy returns have no field and
//        stay offline. */
//     salesChannel: {
//       type: String,
//       enum: ['', 'instagram'],
//       default: '',
//       index: true,
//     },

//     reason: { type: String, default: '' },
//     notes: { type: String, default: '' },

//     returnedQty: { type: Number, default: 0 },
//     returnedCount: { type: Number, default: 0 },

//     /* who processed it, for the till audit */
//     processedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', default: null, index: true },
//     processedBy: { type: String, default: '' },

//     /* line items: one per barcode returned */
//     items: { type: mongoose.Schema.Types.Mixed, default: [] },
//   },
//   { timestamps: true }
// );

// PosReturnSchema.index({ businessId: 1, date: -1 });
// PosReturnSchema.index({ businessId: 1, locationId: 1, date: 1 });
// PosReturnSchema.index({ parentInvoiceId: 1 });
// PosReturnSchema.index({ businessId: 1, salesChannel: 1, date: 1 });
// PosReturnSchema.index({ 'items.barcodeNo': 1 });

// export default mongoose.models.posReturn ||
//   mongoose.model('posReturn', PosReturnSchema, 'posreturn');
import mongoose from 'mongoose';

/* POS Returns - a credit raised against a POS invoice.

   The model previously declared `locationId` TWICE, the second declaration
   without a ref, which is what Mongoose keeps; the field silently lost its
   relationship to companyLocation and every location join on a return came
   back empty. Declared once now, with the ref.

   The rest of the fields are the return itself: which invoice, which units,
   how much was refunded and how. Returned quantity is not a number the
   operator types - it is the count of the barcodes on this document, and the
   route checks each one was actually sold on the invoice being credited.

   Collection name pinned lowercase - Mongoose would pluralise it otherwise
   and MongoDB collection names are case-sensitive. */

export const LABEL_FIELD = 'invoiceNo';

const PosReturnSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
    stockPointId: { type: mongoose.Schema.Types.ObjectId, ref: 'stockPoint', default: null },
    finYear: { type: String, default: '', index: true },
    date: { type: Date, default: null },

    /* the credit note's own number */
    invoiceNo: { type: String, default: '', index: true },

    /* what is being credited, and any linked replacement exchange invoice */
    parentInvoice: { type: String, default: '', index: true },
    parentInvoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'posInvoice', default: null },
    parentInvoiceDate: Date,
    parentLocationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation' },
    parentCashierId: { type: mongoose.Schema.Types.ObjectId, ref: 'user' },
    parentCashierName: String,
    parentCounterId: { type: mongoose.Schema.Types.ObjectId, ref: 'posCounter' },
    processedCounterId: { type: mongoose.Schema.Types.ObjectId, ref: 'posCounter' },
    exchangeInvoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'posInvoice', default: null, index: true },
    exchangeInvoiceNo: { type: String, default: '' },

    customerId: { type: mongoose.Schema.Types.ObjectId, default: null },
    customerName: { type: String, default: '' },
    customerContact: { type: String, default: '' },

    /* money. refundAmount is what actually left the till. */
    totalAmount: { type: Number, default: 0 },
    taxableAmount: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    refundAmount: { type: Number, default: 0 },
    refundMode: { type: String, default: 'Cash' },
    refundPayments: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    customerCreditAmount: Number,
    returnRequestId: String,
    paymentStatus: { type: String, default: 'Refunded' },

    /* The channel of the invoice being credited, copied when the return is
       raised. A return against an Instagram bill must reduce Instagram
       revenue, not the offline store's. Legacy returns have no field and
       stay offline. */
    salesChannel: {
      type: String,
      enum: ['', 'instagram'],
      default: '',
      index: true,
    },

    reason: { type: String, default: '' },
    notes: { type: String, default: '' },

    returnedQty: { type: Number, default: 0 },
    returnedCount: { type: Number, default: 0 },

    /* who processed it, for the till audit */
    processedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', default: null, index: true },
    processedBy: { type: String, default: '' },

    /* GSTR-1 CDNRA (amended credit notes) - set by PUT /api/sell-pos-return/<id>
       when a credit note is edited. originalDate / originalTotalAmount keep
       the note as first issued (only the first edit writes them); amendedAt
       is the last edit. Added 11-12-2026. */
    amendedAt: { type: Date, default: null },
    originalDate: { type: Date, default: null },
    originalTotalAmount: { type: Number, default: null },

    /* Loyalty snapshot taken once, inside the return transaction, when the
       return reverses points earned on the original bill and/or restores
       redeemed points. Stored as values so viewing or printing an old return
       never recalculates or touches a customer's balance. */
    loyaltyPointsReturned: { type: Number, default: 0 },
    loyaltyPointsRestored: { type: Number, default: 0 },
    loyaltySchemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'loyaltyPoint', default: null },
    loyaltySchemeName: { type: String, default: '' },

    /* line items: one per barcode returned */
    items: { type: mongoose.Schema.Types.Mixed, default: [] },
    incentiveSnapshots: { type: [mongoose.Schema.Types.Mixed], default: undefined, select: false },
  },
  { timestamps: true }
);

PosReturnSchema.index({ businessId: 1, date: -1 });
PosReturnSchema.index({ businessId: 1, locationId: 1, date: 1 });
PosReturnSchema.index({ parentInvoiceId: 1 });
PosReturnSchema.index({ businessId: 1, salesChannel: 1, date: 1 });
PosReturnSchema.index({ 'items.barcodeNo': 1 });
PosReturnSchema.index({ returnRequestId: 1 }, { unique: true, sparse: true });

export default mongoose.models.posReturn ||
  mongoose.model('posReturn', PosReturnSchema, 'posreturn');

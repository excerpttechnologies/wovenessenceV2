// import mongoose from 'mongoose';

// /* ==========================================================================
//    Cashier stock-adjust alerts from the POS till.

//    When a Cashier presses the − / + under the Stock column of a billing line
//    (each press moves the line quantity by 0.25), one row is written here and
//    Admin / Super Admin see it in the top-bar notification bell.

//    Unlike the rest of the bell (derived live counts), these ARE stored
//    messages, so they carry a read list: each admin marks them read for
//    themselves without clearing them for the other admins.

//    A burst of presses on one line is sent as ONE row (the till batches them),
//    with the quantity before and after and the net change.

//    Collection name pinned lowercase, as elsewhere. */

// const PosStockAlertSchema = new mongoose.Schema(
//   {
//     businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
//     locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
//     finYear: { type: String, default: '' },

//     userId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', default: null },
//     userName: { type: String, default: '' },
//     role: { type: String, default: '' },

//     barcode: { type: String, default: '' },
//     itemCode: { type: String, default: '' },
//     description: { type: String, default: '' },
//     unit: { type: String, default: '' },

//     qtyBefore: { type: Number, default: 0 },
//     qtyAfter: { type: Number, default: 0 },
//     /* signed: negative = − presses, positive = + presses */
//     change: { type: Number, default: 0 },
//     presses: { type: Number, default: 1 },

//     /* admins who have marked this alert read */
//     readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'user' }],
//   },
//   { timestamps: true }
// );

// PosStockAlertSchema.index({ businessId: 1, createdAt: -1 });

// export default mongoose.models.posStockAlert ||
//   mongoose.model('posStockAlert', PosStockAlertSchema, 'posstockalert');





import mongoose from 'mongoose';

/* ==========================================================================
   Cashier stock-adjust alerts from the POS till.

   When a Cashier presses the − / + under the Stock column of a billing line
   (each press moves the line quantity by 0.25), one row is written here and
   Admin / Super Admin see it in the top-bar notification bell.

   Unlike the rest of the bell (derived live counts), these ARE stored
   messages, so they carry a read list: each admin marks them read for
   themselves without clearing them for the other admins.

   All presses by one cashier on one barcode in a day stay ONE row until an
   admin reads it (see the POST in app/api/notifications/pos-stock/route.js):
   first quantity before, latest quantity after, net change and press count.

   Collection name pinned lowercase, as elsewhere. */

const PosStockAlertSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
    finYear: { type: String, default: '' },

    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', default: null },
    userName: { type: String, default: '' },
    role: { type: String, default: '' },

    barcode: { type: String, default: '' },
    itemCode: { type: String, default: '' },
    description: { type: String, default: '' },
    unit: { type: String, default: '' },

    qtyBefore: { type: Number, default: 0 },
    qtyAfter: { type: Number, default: 0 },
    /* signed: negative = − presses, positive = + presses */
    change: { type: Number, default: 0 },
    presses: { type: Number, default: 0 },
    /* totals of the + and - presses folded into this alert */
    plusQty: { type: Number, default: 0 },
    minusQty: { type: Number, default: 0 },

    /* admins who have marked this alert read */
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'user' }],
  },
  { timestamps: true }
);

PosStockAlertSchema.index({ businessId: 1, createdAt: -1 });

export default mongoose.models.posStockAlert ||
  mongoose.model('posStockAlert', PosStockAlertSchema, 'posstockalert');

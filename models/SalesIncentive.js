
import mongoose from 'mongoose';

/* Sales Person Incentive (26-12-2026).
   An incentive amount (Rs.) the admin sets on one barcode (barcodeLabel row)
   from Masters -> Sales Person Incentive. The POS shows a blinking
   "Incentive" label when that barcode is billed. Kept in its own collection
   so the barcodeLabel schema and its writers are not touched. */
const SalesIncentiveSchema = new mongoose.Schema(
  {
    businessId: { type: String, required: true, index: true },
    barcodeLabelId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
    /* snapshot of the barcode when the incentive was set, for display */
    barcodeNo: { type: String, default: '' },
    itemCode: { type: String, default: '' },
    itemName: { type: String, default: '' },
    stockAge: { type: Number, default: null },
    amount: { type: Number, required: true, min: 0 },
    /* 26-12-2026: 'amount' = Rs. per piece, 'percent' = % of the sale value */
    type: { type: String, enum: ['amount', 'percent'], default: 'amount' },
    createdBy: { type: mongoose.Schema.Types.Mixed, default: null },
    updatedBy: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

/* dev hot reload keeps the old cached model - rebuild it if it predates `type` */
if (mongoose.models.salesIncentive && !mongoose.models.salesIncentive.schema.path('type')) {
  mongoose.deleteModel('salesIncentive');
}

export default mongoose.models.salesIncentive
  || mongoose.model('salesIncentive', SalesIncentiveSchema, 'salesincentive');

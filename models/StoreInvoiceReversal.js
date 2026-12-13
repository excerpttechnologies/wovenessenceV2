import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: mongoose.Schema.Types.ObjectId,
  businessId: mongoose.Schema.Types.ObjectId,
  locationId: mongoose.Schema.Types.ObjectId,
  postingKey: String,
  invoice: mongoose.Schema.Types.Mixed,
  reversedBy: String,
}, { timestamps: true });

schema.index({ businessId: 1, locationId: 1, postingKey: 1 }, { unique: true });
export default mongoose.models.storeInvoiceReversal || mongoose.model('storeInvoiceReversal', schema);

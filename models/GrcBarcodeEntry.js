import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// A row's groupId describes merchandise or cuts. This document records one
// completed Submit, with the newly inserted barcode IDs in print order.
const schema = new mongoose.Schema({
  grcId: { type: ObjectId, required: true },
  businessId: { type: String, default: '' },
  locationId: { type: String, default: '' },
  lastSeq: { type: Number, required: true },
  barcodeIds: { type: [ObjectId], required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

schema.index({ grcId: 1, lastSeq: -1, _id: -1 });

export default mongoose.models.grcBarcodeEntry ||
  mongoose.model('grcBarcodeEntry', schema, 'grcBarcodeEntry');

import mongoose from 'mongoose';

// The statutory key is shared across both invoice collections.
const schema = new mongoose.Schema({
  _id: String,
  invoiceId: { type: mongoose.Schema.Types.ObjectId, required: true },
  kind: { type: String, required: true },
}, { timestamps: true });

export default mongoose.models.gstzenDocument ||
  mongoose.model('gstzenDocument', schema, 'gstzendocuments');

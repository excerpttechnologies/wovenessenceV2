import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: String,
  invoiceDate: Date,
  remarks: String,
  lines: [{ _id: false, lineId: String, qty: Number }],
}, { timestamps: true });

export default mongoose.models.storeInvoiceDraft || mongoose.model('storeInvoiceDraft', schema);

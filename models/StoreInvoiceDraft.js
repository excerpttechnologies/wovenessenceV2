import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: String,
  billingType: { type: String, default: '' },
  businessId: { type: String, default: '' },
  locationId: { type: String, default: '' },
  toBusinessId: { type: String, default: '' },
  toLocationId: { type: String, default: '' },
  customerId: { type: String, default: '' },
  customerName: { type: String, default: '' },
  customerGstn: { type: String, default: '' },
  customerPhone: { type: String, default: '' },
  customerState: { type: String, default: '' },
  customerAddress: { type: String, default: '' },
  stockPointId: { type: String, default: '' },
  toStockPointId: { type: String, default: '' },
  invoiceDate: Date,
  remarks: String,
  transport: { type: mongoose.Schema.Types.Mixed, default: null },
  lines: [{ _id: false, lineId: String, qty: Number }],
  items: { type: mongoose.Schema.Types.Mixed, default: [] },
  createdBy: { type: String, default: '' },
}, { timestamps: true });

export default mongoose.models.storeInvoiceDraft || mongoose.model('storeInvoiceDraft', schema);

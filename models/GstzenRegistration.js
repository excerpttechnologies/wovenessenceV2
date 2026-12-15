import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: String,
  enabled: { type: Boolean, default: false },
  legalName: String,
  tradeName: String,
  address: String,
  city: String,
  pin: String,
  turnoverCrore: { type: Number, min: 0 },
  exemptEinvoice: { type: Boolean, default: false },
  autoEinvoice: { type: Boolean, default: true },
  autoEwayBill: { type: Boolean, default: true },
  connectionStatus: String,
  updatedBy: String,
}, { timestamps: true });

export default mongoose.models.gstzenRegistration ||
  mongoose.model('gstzenRegistration', schema, 'gstzenregistrations');

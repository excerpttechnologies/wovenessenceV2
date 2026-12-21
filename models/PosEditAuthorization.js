import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  invoiceId: mongoose.Schema.Types.ObjectId,
  invoiceNo: String,
  businessId: mongoose.Schema.Types.ObjectId,
  locationId: mongoose.Schema.Types.ObjectId,
  cashierId: mongoose.Schema.Types.ObjectId,
  cashierName: String,
  adminId: mongoose.Schema.Types.ObjectId,
  adminName: String,
  sessionKey: String,
  tokenHash: String,
  expiresAt: Date,
  invoiceVersion: Date,
  status: { type: String, enum: ['denied', 'approved', 'saved'] },
  reason: String,
  originalValues: mongoose.Schema.Types.Mixed,
  modifiedValues: mongoose.Schema.Types.Mixed,
  authorizedAt: Date,
  savedAt: Date,
}, { timestamps: true });

schema.index({ tokenHash: 1 }, { unique: true, sparse: true });
schema.index({ cashierId: 1, createdAt: -1 });

const rateSchema = new mongoose.Schema({ _id: String, count: Number, expiresAt: Date });
rateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PosEditAttemptWindow = mongoose.models.posEditAttemptWindow ||
  mongoose.model('posEditAttemptWindow', rateSchema, 'poseditattemptwindow');

export default mongoose.models.posEditAuthorization ||
  mongoose.model('posEditAuthorization', schema, 'poseditauthorization');

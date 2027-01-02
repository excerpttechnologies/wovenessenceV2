import mongoose from 'mongoose';

const StockAgeSlab = new mongoose.Schema({
  minAge: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  maxAge: { type: Number, default: null, min: 0, validate: (value) => value === null || Number.isSafeInteger(value) },
  incentivePercentage: { type: Number, required: true, min: 0.01, max: 100 },
}, { _id: false });

// Versions are append-only. The deterministic ID makes simultaneous edits to
// the same revision conflict even before the secondary index is built.
const SalesIncentiveScheme = new mongoose.Schema({
  _id: String,
  businessId: { type: String, required: true },
  locationId: { type: String, default: '' },
  revision: { type: Number, required: true },
  publishedAt: { type: Date, required: true },
  validFrom: { type: String, default: '' },
  validTo: { type: String, default: '' },
  stockAgeSlabs: { type: [StockAgeSlab], default: [] },
  updatedBy: { id: String, name: String },
});

SalesIncentiveScheme.index({ businessId: 1, locationId: 1, revision: -1 });

export default mongoose.models.salesIncentiveScheme
  || mongoose.model('salesIncentiveScheme', SalesIncentiveScheme, 'salesincentivescheme');

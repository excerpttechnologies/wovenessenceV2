import mongoose from 'mongoose';

/* Stock Corrections (historically named Stock Adjustments).
   Collection name pinned lowercase `'stockadjustment'` for full backward
   compatibility with existing records and inventory movement references. */

export const LABEL_FIELD = 'adjustmentNo';

const StockAdjustmentSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
    finYear: { type: String, default: '', index: true },
    adjustmentNo: { type: String, default: '', index: true },
    createdBy: { type: String, default: '' },
    createdByUserId: { type: String, default: '', index: true },
    salesPersonId: { type: mongoose.Schema.Types.ObjectId, ref: 'salesPerson', default: null, index: true },
    salesPersonName: { type: String, default: '' },
    adjustmentReason: { type: String, default: '' },
    adjustmentDate: { type: Date, default: null },
    stockPointId: { type: mongoose.Schema.Types.ObjectId, ref: 'stockPoint', default: null },
    remarks: { type: String, default: '' },
    items: { type: mongoose.Schema.Types.Mixed, default: [] },
    type: { type: String, default: '' }, // 'Addition' | 'Subtraction' | 'Mixed'

    /* Stock Correction Approval & Audit Workflow (backward-compatible) */
    status: {
      type: String,
      enum: ['Draft', 'Pending Approval', 'Completed', 'Rejected', 'Cancelled'],
      default: 'Completed',
      index: true,
    },
    approvalStatus: {
      type: String,
      enum: ['Not Required', 'Pending', 'Accepted', 'Rejected'],
      default: 'Not Required',
      index: true,
    },
    approvalRequired: { type: Boolean, default: false, index: true },
    approvalThreshold: { type: Number, default: 0.24 },

    totalAddedMtr: { type: Number, default: 0 },
    totalReducedMtr: { type: Number, default: 0 },
    combinedAbsMtr: { type: Number, default: 0 },
    totalAddedPc: { type: Number, default: 0 },
    totalReducedPc: { type: Number, default: 0 },

    acceptedBy: { type: String, default: '' },
    acceptedUserId: { type: String, default: '' },
    acceptedAt: { type: Date, default: null },
    acceptanceRemarks: { type: String, default: '' },

    rejectedBy: { type: String, default: '' },
    rejectedUserId: { type: String, default: '' },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: '' },

    cancelledBy: { type: String, default: '' },
    cancelledAt: { type: Date, default: null },

    /* Immutable audit trail of status transitions and actions */
    auditLog: { type: mongoose.Schema.Types.Mixed, default: [] },
  },
  { timestamps: true }
);

StockAdjustmentSchema.index({ businessId: 1, locationId: 1, status: 1, createdAt: -1 });
StockAdjustmentSchema.index({ businessId: 1, 'items.barcodeNo': 1, createdAt: -1 });

export default mongoose.models.stockAdjustment ||
  mongoose.model('stockAdjustment', StockAdjustmentSchema, 'stockadjustment');

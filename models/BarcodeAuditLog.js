import mongoose from 'mongoose';

/* Modification History for one barcode row - one document per changed FIELD
   per save, so the Barcode Report's History panel can show "Field / Previous
   Value / New Value / Modified By / Date & Time / Business / Location /
   Reason" without parsing movement notes.

   Append-only: the route only ever inserts here, never updates or deletes.
   Deliberately a separate collection rather than more fields on StockMovement:
   the movement ledger records stock events and must stay readable by the
   inventory engine; this records metadata edits (a corrected description, a
   revised RSP, a supplier reassignment) which are not stock events.

   Collection name pinned lowercase like every other model in models/. */

const barcodeAuditLogSchema = new mongoose.Schema(
  {
    unitId: { type: mongoose.Schema.Types.ObjectId, ref: 'barcodeLabel', default: null, index: true },
    barcodeNo: { type: String, default: '', index: true },
    businessId: { type: String, default: '' },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null },
    locationId: { type: String, default: '' },
    /* product | pricing | supplier | additional | stock | origin | image | barcode */
    category: { type: String, default: 'product', index: true },
    field: { type: String, default: '' },
    fieldLabel: { type: String, default: '' },
    oldValue: { type: String, default: '' },
    newValue: { type: String, default: '' },
    reason: { type: String, default: '' },
    changedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
    changedByName: { type: String, default: '' },
    changedByEmail: { type: String, default: '' },
    changedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true, collection: 'barcodeauditlog' }
);

barcodeAuditLogSchema.index({ unitId: 1, changedAt: -1 });
barcodeAuditLogSchema.index({ barcodeNo: 1, changedAt: -1 });
barcodeAuditLogSchema.index({ businessId: 1, changedAt: -1 });

const BarcodeAuditLog = mongoose.models.barcodeAuditLog
  || mongoose.model('barcodeAuditLog', barcodeAuditLogSchema, 'barcodeauditlog');

export default BarcodeAuditLog;

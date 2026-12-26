import mongoose from 'mongoose';

const statutoryDocument = new mongoose.Schema({
  status: String,
  mode: String,
  required: Boolean,
  irn: String,
  ackNo: String,
  ackDate: Date,
  signedInvoice: String,
  signedQrCode: String,
  uuid: String,
  ewbNo: String,
  generatedAt: Date,
  validTill: Date,
  distance: Number,
  pdfUrl: String,
  qrCodeUrl: String,
  errorCode: String,
  errorMessage: String,
  retryCount: Number,
  generatedBy: String,
  cancelledAt: Date,
  cancelReason: String,
  cancelReasonCode: Number,
  reusedFromRdcNo: String,
}, { _id: false });

export function addGstzenInvoiceFields(schema) {
  schema.add({
    gstzen: {
      provider: String,
      environment: String,
      sellerGstin: String,
      uuid: String,
      lastRequestAt: Date,
      nextAttemptAt: Date,
      leaseUntil: Date,
      lock: String,
      operation: String,
      ready: Boolean,
      transport: mongoose.Schema.Types.Mixed,
      ewayBillRequired: Boolean,
      roundingJournalId: { type: mongoose.Schema.Types.ObjectId, ref: 'journalEntry' },
      audit: [{ _id: false, at: Date, operation: String, status: String, actor: String, reason: String }],
    },
    einvoice: statutoryDocument,
    ewayBill: statutoryDocument,
  });
  schema.index({ 'gstzen.nextAttemptAt': 1 }, { sparse: true });
}

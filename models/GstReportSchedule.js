

import mongoose from 'mongoose';

/* GST Report Email Schedule (user, 24-12-2026)
   Masters -> GST Report Email Schedule. On sendAt the server builds the GST
   Summary report (all 23 sheets) for businessId / locationId and periodFrom ..
   periodTo, and mails it to emails (lib/gstReportScheduler.js).
   repeat 'monthly': after each send, sendAt moves 1 month ahead and the period
   becomes the month before the new sendAt. */

const GstReportScheduleSchema = new mongoose.Schema(
  {
    // null when allCompanies (every company, all locations - 24-12-2026)
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    allCompanies: { type: Boolean, default: false },
    locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companylocation', default: null },
    emails: { type: [String], default: [] },
    format: { type: String, enum: ['excel', 'json', 'both'], default: 'excel' },
    sendAt: { type: Date, required: true, index: true },
    periodFrom: { type: String, required: true }, // yyyy-mm-dd
    periodTo: { type: String, required: true },
    repeat: { type: String, enum: ['once', 'monthly'], default: 'once' },
    status: { type: String, enum: ['pending', 'running', 'sent', 'failed'], default: 'pending', index: true },
    runningSince: { type: Date, default: null },
    lastSentAt: { type: Date, default: null },
    lastError: { type: String, default: '' },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

/* dev hot-reload keeps the first compiled model; drop it when it predates
   allCompanies so the current schema is used without a server restart */
if (mongoose.models.gstReportSchedule && !mongoose.models.gstReportSchedule.schema.path('allCompanies')) {
  mongoose.deleteModel('gstReportSchedule');
}

export default mongoose.models.gstReportSchedule ||
  mongoose.model('gstReportSchedule', GstReportScheduleSchema, 'gstreportschedule');

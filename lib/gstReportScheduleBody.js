
import { isValidObjectId } from 'mongoose';

/* Validation of a GST Report Email Schedule form (user, 24-12-2026), shared by
   POST /api/gst-report-schedule and PUT /api/gst-report-schedule/[id]. */

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;
export const ALL_COMPANIES = '__all__'; // All Companies (24-12-2026): every company, all locations

/* shared by POST here and PUT in [id] */
export function readScheduleBody(body) {
  const businessId = String(body?.businessId || '');
  const allCompanies = businessId === ALL_COMPANIES;
  const locationId = allCompanies ? '' : String(body?.locationId || '');
  const emails = String(Array.isArray(body?.emails) ? body.emails.join(',') : body?.emails || '')
    .split(/[,;\s]+/).map((e) => e.trim()).filter(Boolean);
  const format = ['excel', 'json', 'both'].includes(body?.format) ? body.format : 'excel';
  const repeat = body?.repeat === 'monthly' ? 'monthly' : 'once';
  const sendAt = new Date(body?.sendAt);
  const periodFrom = String(body?.periodFrom || '');
  const periodTo = String(body?.periodTo || '');

  if (!allCompanies && !isValidObjectId(businessId)) return { error: 'Select a company.' };
  if (locationId && !isValidObjectId(locationId)) return { error: 'Select a valid location.' };
  if (!emails.length) return { error: 'Enter at least one email address.' };
  const bad = emails.find((e) => !EMAIL_RX.test(e));
  if (bad) return { error: `"${bad}" is not a valid email address.` };
  if (emails.length > 10) return { error: 'At most 10 email addresses.' };
  if (Number.isNaN(sendAt.getTime())) return { error: 'Enter the send date and time.' };
  if (!DATE_RX.test(periodFrom) || !DATE_RX.test(periodTo)) return { error: 'Enter the report period (From and To).' };
  if (periodFrom > periodTo) return { error: 'Period From must be on or before Period To.' };

  return {
    data: {
      businessId: allCompanies ? null : businessId, allCompanies, locationId: locationId || null, emails, format, repeat, sendAt, periodFrom, periodTo,
    },
  };
}

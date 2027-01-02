
// // import nodemailer from 'nodemailer';
// // import dbConnect from '@/lib/db';
// // import { COOKIE, signSession } from '@/lib/auth';
// // import User from '@/models/User';
// // import Business from '@/models/Business';
// // import GstReportSchedule from '@/models/GstReportSchedule';
// // import { ALL_SHEETS, buildAllExcel, buildAllJson } from '@/lib/gstSummarySheets';

// // /* GST Report Email Schedule - the sender (user, 24-12-2026)

// //    Every minute (instrumentation.js -> startGstScheduler) the due rows of
// //    Masters -> GST Report Email Schedule are claimed one at a time and sent:
// //      1. the 23 GST Summary report APIs are called on this same server as the
// //         user who created the row (so the same scope / permission checks apply),
// //      2. the Excel / JSON is built exactly like the page's Download All,
// //      3. it is mailed through the SMTP account in .env (as Send Email does).
// //    A row is claimed atomically (pending -> running), so it is never sent twice. */

// // const SHOP = 'Woven Essence by Temple Fabrics';
// // const STUCK_MS = 15 * 60 * 1000;

// // const pad = (n) => String(n).padStart(2, '0');
// // const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// // /* the calendar month before `date`: { from, to } as yyyy-mm-dd */
// // export function previousMonthPeriod(date) {
// //   const d = new Date(date);
// //   const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
// //   const last = new Date(d.getFullYear(), d.getMonth(), 0);
// //   return { from: ymd(first), to: ymd(last) };
// // }

// // function baseUrl() {
// //   return (process.env.GST_SCHEDULER_BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/+$/, '');
// // }

// // function smtp() {
// //   const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
// //   if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
// //     throw new Error('Email sending is not set up. Add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS to .env and restart the server.');
// //   }
// //   const port = Number(SMTP_PORT || 465);
// //   return {
// //     from: SMTP_FROM || SMTP_USER,
// //     transport: nodemailer.createTransport({
// //       host: SMTP_HOST,
// //       port,
// //       secure: port === 465,
// //       auth: { user: SMTP_USER, pass: String(SMTP_PASS).replace(/\s+/g, '') },
// //     }),
// //   };
// // }

// // async function fetchAllReports(schedule, cookie) {
// //   if (schedule.allCompanies) return fetchAllCompaniesReports(schedule, cookie);
// //   return fetchCompanyReports(schedule, String(schedule.businessId), schedule.locationId ? String(schedule.locationId) : '', cookie);
// // }

// // /* All Companies (24-12-2026): every active company, all its locations; the
// //    rows of each report are put together, like the GST Summary page does. A
// //    sheet keeps an error only when it failed for every company. */
// // async function fetchAllCompaniesReports(schedule, cookie) {
// //   const companies = (await Business.find({}).select('isActive').lean())
// //     .filter((b) => !['inactive', 'false'].includes(String(b.isActive ?? '').trim().toLowerCase()));
// //   if (!companies.length) throw new Error('No companies found.');
// //   const perCompany = [];
// //   for (const company of companies) {
// //     perCompany.push(await fetchCompanyReports(schedule, String(company._id), '', cookie));
// //   }
// //   return ALL_SHEETS.map((entry, index) => {
// //     const parts = perCompany.map((results) => results[index]);
// //     const ok = parts.filter((part) => !part.error);
// //     return {
// //       entry,
// //       rows: ok.flatMap((part) => part.rows),
// //       error: ok.length ? '' : parts[0]?.error || 'Could not load this report.',
// //     };
// //   });
// // }

// // async function fetchCompanyReports(schedule, businessId, locationId, cookie) {
// //   const params = new URLSearchParams({
// //     business: businessId,
// //     location: locationId,
// //     finYear: '',
// //     fromDate: schedule.periodFrom,
// //     toDate: schedule.periodTo,
// //   });
// //   const base = baseUrl();
// //   return Promise.all(ALL_SHEETS.map(async (entry) => {
// //     try {
// //       const response = await fetch(`${base}/api/reports/${entry.api}?${params}`, {
// //         headers: { cookie: `${COOKIE}=${cookie}` },
// //         cache: 'no-store',
// //       });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || `Could not load this report (${response.status}).`);
// //       return { entry, rows: result.rows || [], error: '' };
// //     } catch (requestError) {
// //       return { entry, rows: [], error: requestError.message || 'Could not reach the server.' };
// //     }
// //   }));
// // }

// // /* Build and mail one schedule. Throws with a readable message on failure. */
// // export async function sendScheduleNow(schedule) {
// //   await dbConnect();
// //   const user = await User.findById(schedule.createdByUserId)
// //     .select('name email role isActive businessId locationIds allow deny').lean();
// //   if (!user || user.isActive === false) throw new Error('The user who created this schedule is no longer active.');

// //   const cookie = signSession({
// //     id: String(user._id),
// //     name: user.name,
// //     email: user.email,
// //     role: user.role,
// //     businessId: user.businessId ? String(user.businessId) : '',
// //     locationIds: (user.locationIds || []).map(String),
// //     allow: user.allow || [],
// //     deny: user.deny || [],
// //   });

// //   const { transport, from } = smtp();
// //   const results = await fetchAllReports(schedule, cookie);
// //   const failed = results.filter((r) => r.error);
// //   if (failed.length === results.length) {
// //     throw new Error('Could not load the GST report: ' + failed[0].error);
// //   }

// //   const attachments = [];
// //   if (schedule.format !== 'json') attachments.push(await buildAllExcel(results, schedule.periodFrom, schedule.periodTo));
// //   if (schedule.format !== 'excel') attachments.push(buildAllJson(results, schedule.periodFrom, schedule.periodTo));

// //   const business = schedule.allCompanies ? null
// //     : await Business.findById(schedule.businessId).select('businessName name').lean().catch(() => null);
// //   const company = schedule.allCompanies ? 'All Companies' : business?.businessName || business?.name || '';
// //   const period = `${schedule.periodFrom} to ${schedule.periodTo}`;

// //   try {
// //     await transport.sendMail({
// //       from,
// //       to: schedule.emails.join(', '),
// //       subject: `GST Summary Report ${period}${company ? ' - ' + company : ''} - ${SHOP}`,
// //       text: [
// //         'Hello,',
// //         '',
// //         `Please find the GST Summary Report${company ? ' of ' + company : ''} for ${period} attached.`,
// //         'This email was sent automatically by the ERP (GST Report Email Schedule).',
// //         '',
// //         'Regards,',
// //         SHOP,
// //       ].join('\n'),
// //       attachments,
// //     });
// //   } catch (e) {
// //     const auth = e && (e.code === 'EAUTH' || e.responseCode === 535);
// //     throw new Error(auth
// //       ? 'The email account in .env refused the login. For Gmail, SMTP_PASS must be an App Password.'
// //       : 'Could not send the email: ' + (e?.message || 'unknown error'));
// //   }
// // }

// // /* after a send: 'once' -> sent; 'monthly' -> next month, back to pending */
// // function afterSentUpdate(schedule) {
// //   const now = new Date();
// //   if (schedule.repeat !== 'monthly') {
// //     return { status: 'sent', lastSentAt: now, lastError: '', runningSince: null };
// //   }
// //   // same day next month, kept inside the month (31 Jan -> 28/29 Feb, not 3 Mar)
// //   const start = new Date(schedule.sendAt);
// //   const addMonths = (k) => {
// //     const y = start.getFullYear();
// //     const m = start.getMonth() + k;
// //     const lastDay = new Date(y, m + 1, 0).getDate();
// //     return new Date(y, m, Math.min(start.getDate(), lastDay), start.getHours(), start.getMinutes());
// //   };
// //   let k = 1;
// //   let next = addMonths(k);
// //   while (next <= now) next = addMonths(++k);
// //   const period = previousMonthPeriod(next);
// //   return {
// //     status: 'pending', lastSentAt: now, lastError: '', runningSince: null,
// //     sendAt: next, periodFrom: period.from, periodTo: period.to,
// //   };
// // }

// // export async function runOne(schedule) {
// //   try {
// //     await sendScheduleNow(schedule);
// //     await GstReportSchedule.updateOne({ _id: schedule._id }, { $set: afterSentUpdate(schedule) });
// //     return { ok: true };
// //   } catch (e) {
// //     const message = String(e?.message || e || 'unknown error').slice(0, 500);
// //     console.error('gst-report-schedule send failed:', schedule._id?.toString(), message);
// //     await GstReportSchedule.updateOne({ _id: schedule._id },
// //       { $set: { status: 'failed', lastError: message, runningSince: null } });
// //     return { ok: false, error: message };
// //   }
// // }

// // export async function runDueSchedules() {
// //   await dbConnect();
// //   const now = new Date();
// //   // a row left 'running' (server stopped mid-send) goes back to pending
// //   await GstReportSchedule.updateMany(
// //     { status: 'running', runningSince: { $lt: new Date(now.getTime() - STUCK_MS) } },
// //     { $set: { status: 'pending', runningSince: null } },
// //   );
// //   for (let i = 0; i < 20; i++) {
// //     const schedule = await GstReportSchedule.findOneAndUpdate(
// //       { status: 'pending', isActive: true, sendAt: { $lte: new Date() } },
// //       { $set: { status: 'running', runningSince: new Date() } },
// //       { sort: { sendAt: 1 }, new: true },
// //     ).lean();
// //     if (!schedule) break;
// //     await runOne(schedule);
// //   }
// // }

// // export function startGstScheduler() {
// //   const g = globalThis;
// //   if (g.__gstReportScheduler) return;
// //   let busy = false;
// //   const tick = async () => {
// //     if (busy) return;
// //     busy = true;
// //     try { await runDueSchedules(); } catch (e) { console.error('gst-report-schedule tick failed:', e?.message || e); }
// //     finally { busy = false; }
// //   };
// //   g.__gstReportScheduler = setInterval(tick, 60 * 1000);
// //   setTimeout(tick, 15 * 1000); // first check shortly after start
// //   console.log('GST report email scheduler started (checks every minute).');
// // }









// import nodemailer from 'nodemailer';
// import dbConnect from '@/lib/db';
// import { COOKIE, signSession } from '@/lib/auth';
// import User from '@/models/User';
// import Business from '@/models/Business';
// import GstReportSchedule from '@/models/GstReportSchedule';
// import { ALL_SHEETS, buildAllExcel, buildAllJson } from '@/lib/gstSummarySheets';

// /* GST Report Email Schedule - the sender (user, 24-12-2026)

//    Every minute (instrumentation.js -> startGstScheduler) the due rows of
//    Masters -> GST Report Email Schedule are claimed one at a time and sent:
//      1. the 23 GST Summary report APIs are called on this same server as the
//         user who created the row (so the same scope / permission checks apply),
//      2. the Excel / JSON is built exactly like the page's Download All,
//      3. it is mailed through the SMTP account in .env (as Send Email does).
//    A row is claimed atomically (pending -> running), so it is never sent twice. */

// const SHOP = 'Woven Essence by Temple Fabrics';
// const STUCK_MS = 15 * 60 * 1000;

// const pad = (n) => String(n).padStart(2, '0');
// const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// /* the calendar month before `date`: { from, to } as yyyy-mm-dd */
// export function previousMonthPeriod(date) {
//   const d = new Date(date);
//   const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
//   const last = new Date(d.getFullYear(), d.getMonth(), 0);
//   return { from: ymd(first), to: ymd(last) };
// }

// function baseUrl() {
//   return (process.env.GST_SCHEDULER_BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/+$/, '');
// }

// function smtp() {
//   const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
//   if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
//     throw new Error('Email sending is not set up. Add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS to .env and restart the server.');
//   }
//   const port = Number(SMTP_PORT || 465);
//   return {
//     from: SMTP_FROM || SMTP_USER,
//     transport: nodemailer.createTransport({
//       host: SMTP_HOST,
//       port,
//       secure: port === 465,
//       auth: { user: SMTP_USER, pass: String(SMTP_PASS).replace(/\s+/g, '') },
//     }),
//   };
// }

// async function fetchAllReports(schedule, cookie) {
//   if (schedule.allCompanies) return fetchAllCompaniesReports(schedule, cookie);
//   return fetchCompanyReports(schedule, String(schedule.businessId), schedule.locationId ? String(schedule.locationId) : '', cookie);
// }

// /* All Companies (24-12-2026): every active company, all its locations; the
//    rows of each report are put together, like the GST Summary page does. A
//    sheet keeps an error only when it failed for every company. */
// async function fetchAllCompaniesReports(schedule, cookie) {
//   const companies = (await Business.find({}).select('isActive').lean())
//     .filter((b) => !['inactive', 'false'].includes(String(b.isActive ?? '').trim().toLowerCase()));
//   if (!companies.length) throw new Error('No companies found.');
//   const perCompany = [];
//   for (const company of companies) {
//     perCompany.push(await fetchCompanyReports(schedule, String(company._id), '', cookie));
//   }
//   return ALL_SHEETS.map((entry, index) => {
//     const parts = perCompany.map((results) => results[index]);
//     const ok = parts.filter((part) => !part.error);
//     return {
//       entry,
//       rows: ok.flatMap((part) => part.rows),
//       error: ok.length ? '' : parts[0]?.error || 'Could not load this report.',
//     };
//   });
// }

// /* All Companies, one Excel per company (user, 31-12-2026): the same active
//    companies as above, fetched once each. Returns
//      perCompany: [{ company: { id, name, gstin }, results }]
//      merged:     every company's rows put together (as fetchAllCompaniesReports) */
// async function fetchPerCompanyReports(schedule, cookie) {
//   const companies = (await Business.find({}).select('isActive businessName name gstin').lean())
//     .filter((b) => !['inactive', 'false'].includes(String(b.isActive ?? '').trim().toLowerCase()));
//   if (!companies.length) throw new Error('No companies found.');
//   const perCompany = [];
//   for (const company of companies) {
//     perCompany.push({
//       company: {
//         id: String(company._id),
//         name: String(company.businessName || company.name || '').trim(),
//         gstin: String(company.gstin || '').trim().toUpperCase(),
//       },
//       results: await fetchCompanyReports(schedule, String(company._id), '', cookie),
//     });
//   }
//   const merged = ALL_SHEETS.map((entry, index) => {
//     const parts = perCompany.map((one) => one.results[index]);
//     const ok = parts.filter((part) => !part.error);
//     return {
//       entry,
//       rows: ok.flatMap((part) => part.rows),
//       error: ok.length ? '' : parts[0]?.error || 'Could not load this report.',
//     };
//   });
//   return { perCompany, merged };
// }

// const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// /* "<GSTIN>_<mon>_<yyyy>.xlsx" from the report period's start (yyyy-mm-dd),
//    e.g. 29AANFT6295P1ZW_dec_2026.xlsx; no GSTIN -> the company name */
// export function companyExcelName(company, periodFrom, used) {
//   const [y, m] = String(periodFrom || '').split('-');
//   const month = MONTHS[Number(m) - 1] || 'period';
//   const who = (company.gstin || company.name || company.id || 'company')
//     .replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-');
//   const base = `${who}_${month}_${y || ''}`.replace(/_$/, '');
//   let name = base;
//   for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${base}_${n}`;
//   used.add(name.toLowerCase());
//   return `${name}.xlsx`;
// }

// async function fetchCompanyReports(schedule, businessId, locationId, cookie) {
//   const params = new URLSearchParams({
//     business: businessId,
//     location: locationId,
//     finYear: '',
//     fromDate: schedule.periodFrom,
//     toDate: schedule.periodTo,
//   });
//   const base = baseUrl();
//   return Promise.all(ALL_SHEETS.map(async (entry) => {
//     try {
//       const response = await fetch(`${base}/api/reports/${entry.api}?${params}`, {
//         headers: { cookie: `${COOKIE}=${cookie}` },
//         cache: 'no-store',
//       });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || `Could not load this report (${response.status}).`);
//       return { entry, rows: result.rows || [], error: '' };
//     } catch (requestError) {
//       return { entry, rows: [], error: requestError.message || 'Could not reach the server.' };
//     }
//   }));
// }

// /* Build and mail one schedule. Throws with a readable message on failure. */
// export async function sendScheduleNow(schedule) {
//   await dbConnect();
//   const user = await User.findById(schedule.createdByUserId)
//     .select('name email role isActive businessId locationIds allow deny').lean();
//   if (!user || user.isActive === false) throw new Error('The user who created this schedule is no longer active.');

//   const cookie = signSession({
//     id: String(user._id),
//     name: user.name,
//     email: user.email,
//     role: user.role,
//     businessId: user.businessId ? String(user.businessId) : '',
//     locationIds: (user.locationIds || []).map(String),
//     allow: user.allow || [],
//     deny: user.deny || [],
//   });

//   const { transport, from } = smtp();
//   // const results = await fetchAllReports(schedule, cookie);
//   // const failed = results.filter((r) => r.error);
//   // if (failed.length === results.length) {
//   //   throw new Error('Could not load the GST report: ' + failed[0].error);
//   // }
//   //
//   // const attachments = [];
//   // if (schedule.format !== 'json') attachments.push(await buildAllExcel(results, schedule.periodFrom, schedule.periodTo));
//   // if (schedule.format !== 'excel') attachments.push(buildAllJson(results, schedule.periodFrom, schedule.periodTo));

//   /* All Companies: one Excel per company named <GSTIN>_<mon>_<yyyy>.xlsx
//      (user, 31-12-2026); the JSON stays one combined file. A single company
//      works exactly as before. */
//   const split = schedule.allCompanies ? await fetchPerCompanyReports(schedule, cookie) : null;
//   const results = split ? split.merged : await fetchAllReports(schedule, cookie);
//   const failed = results.filter((r) => r.error);
//   if (failed.length === results.length) {
//     throw new Error('Could not load the GST report: ' + failed[0].error);
//   }

//   const attachments = [];
//   const skippedCompanies = [];
//   if (schedule.format !== 'json') {
//     if (split) {
//       const used = new Set();
//       for (const { company, results: own } of split.perCompany) {
//         if (own.every((r) => r.error)) { skippedCompanies.push(company.name || company.gstin || company.id); continue; }
//         const file = await buildAllExcel(own, schedule.periodFrom, schedule.periodTo);
//         attachments.push({ ...file, filename: companyExcelName(company, schedule.periodFrom, used) });
//       }
//     } else {
//       attachments.push(await buildAllExcel(results, schedule.periodFrom, schedule.periodTo));
//     }
//   }
//   if (schedule.format !== 'excel') attachments.push(buildAllJson(results, schedule.periodFrom, schedule.periodTo));

//   const business = schedule.allCompanies ? null
//     : await Business.findById(schedule.businessId).select('businessName name').lean().catch(() => null);
//   const company = schedule.allCompanies ? 'All Companies' : business?.businessName || business?.name || '';
//   const period = `${schedule.periodFrom} to ${schedule.periodTo}`;

//   try {
//     await transport.sendMail({
//       from,
//       to: schedule.emails.join(', '),
//       subject: `GST Summary Report ${period}${company ? ' - ' + company : ''} - ${SHOP}`,
//       text: [
//         'Hello,',
//         '',
//         `Please find the GST Summary Report${company ? ' of ' + company : ''} for ${period} attached.`,
//         'This email was sent automatically by the ERP (GST Report Email Schedule).',
//         ...(skippedCompanies.length
//           ? ['', `Not attached - the report could not be loaded for: ${skippedCompanies.join(', ')}.`]
//           : []),
//         '',
//         'Regards,',
//         SHOP,
//       ].join('\n'),
//       attachments,
//     });
//   } catch (e) {
//     const auth = e && (e.code === 'EAUTH' || e.responseCode === 535);
//     throw new Error(auth
//       ? 'The email account in .env refused the login. For Gmail, SMTP_PASS must be an App Password.'
//       : 'Could not send the email: ' + (e?.message || 'unknown error'));
//   }
// }

// /* after a send: 'once' -> sent; 'monthly' -> next month, back to pending */
// function afterSentUpdate(schedule) {
//   const now = new Date();
//   if (schedule.repeat !== 'monthly') {
//     return { status: 'sent', lastSentAt: now, lastError: '', runningSince: null };
//   }
//   // same day next month, kept inside the month (31 Jan -> 28/29 Feb, not 3 Mar)
//   const start = new Date(schedule.sendAt);
//   const addMonths = (k) => {
//     const y = start.getFullYear();
//     const m = start.getMonth() + k;
//     const lastDay = new Date(y, m + 1, 0).getDate();
//     return new Date(y, m, Math.min(start.getDate(), lastDay), start.getHours(), start.getMinutes());
//   };
//   let k = 1;
//   let next = addMonths(k);
//   while (next <= now) next = addMonths(++k);
//   const period = previousMonthPeriod(next);
//   return {
//     status: 'pending', lastSentAt: now, lastError: '', runningSince: null,
//     sendAt: next, periodFrom: period.from, periodTo: period.to,
//   };
// }

// export async function runOne(schedule) {
//   try {
//     await sendScheduleNow(schedule);
//     await GstReportSchedule.updateOne({ _id: schedule._id }, { $set: afterSentUpdate(schedule) });
//     return { ok: true };
//   } catch (e) {
//     const message = String(e?.message || e || 'unknown error').slice(0, 500);
//     console.error('gst-report-schedule send failed:', schedule._id?.toString(), message);
//     await GstReportSchedule.updateOne({ _id: schedule._id },
//       { $set: { status: 'failed', lastError: message, runningSince: null } });
//     return { ok: false, error: message };
//   }
// }

// export async function runDueSchedules() {
//   await dbConnect();
//   const now = new Date();
//   // a row left 'running' (server stopped mid-send) goes back to pending
//   await GstReportSchedule.updateMany(
//     { status: 'running', runningSince: { $lt: new Date(now.getTime() - STUCK_MS) } },
//     { $set: { status: 'pending', runningSince: null } },
//   );
//   for (let i = 0; i < 20; i++) {
//     const schedule = await GstReportSchedule.findOneAndUpdate(
//       { status: 'pending', isActive: true, sendAt: { $lte: new Date() } },
//       { $set: { status: 'running', runningSince: new Date() } },
//       { sort: { sendAt: 1 }, new: true },
//     ).lean();
//     if (!schedule) break;
//     await runOne(schedule);
//   }
// }

// export function startGstScheduler() {
//   const g = globalThis;
//   if (g.__gstReportScheduler) return;
//   let busy = false;
//   const tick = async () => {
//     if (busy) return;
//     busy = true;
//     try { await runDueSchedules(); } catch (e) { console.error('gst-report-schedule tick failed:', e?.message || e); }
//     finally { busy = false; }
//   };
//   g.__gstReportScheduler = setInterval(tick, 60 * 1000);
//   setTimeout(tick, 15 * 1000); // first check shortly after start
//   console.log('GST report email scheduler started (checks every minute).');
// }








import nodemailer from 'nodemailer';
import dbConnect from '@/lib/db';
import { COOKIE, signSession } from '@/lib/auth';
import User from '@/models/User';
import Business from '@/models/Business';
import GstReportSchedule from '@/models/GstReportSchedule';
// import { ALL_SHEETS, buildAllExcel, buildAllJson } from '@/lib/gstSummarySheets';
import { ALL_SHEETS, buildAllExcel, buildAllJson, typedCells } from '@/lib/gstSummarySheets';
import { buildGstr1 } from '@/lib/gstr1Export';
import { buildGstr1Json, gstr1JsonFileName } from '@/lib/gstr1Json';
import { validateGstr1Json } from '@/lib/gstr1Schema';

/* GST Report Email Schedule - the sender (user, 24-12-2026)

   Every minute (instrumentation.js -> startGstScheduler) the due rows of
   Masters -> GST Report Email Schedule are claimed one at a time and sent:
     1. the 23 GST Summary report APIs are called on this same server as the
        user who created the row (so the same scope / permission checks apply),
     2. the Excel / JSON is built exactly like the page's Download All,
     3. it is mailed through the SMTP account in .env (as Send Email does).
   A row is claimed atomically (pending -> running), so it is never sent twice. */

const SHOP = 'Woven Essence by Temple Fabrics';
const STUCK_MS = 15 * 60 * 1000;

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/* the calendar month before `date`: { from, to } as yyyy-mm-dd */
export function previousMonthPeriod(date) {
  const d = new Date(date);
  const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const last = new Date(d.getFullYear(), d.getMonth(), 0);
  return { from: ymd(first), to: ymd(last) };
}

function baseUrl() {
  return (process.env.GST_SCHEDULER_BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/+$/, '');
}

function smtp() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error('Email sending is not set up. Add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS to .env and restart the server.');
  }
  const port = Number(SMTP_PORT || 465);
  return {
    from: SMTP_FROM || SMTP_USER,
    transport: nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: SMTP_USER, pass: String(SMTP_PASS).replace(/\s+/g, '') },
    }),
  };
}

async function fetchAllReports(schedule, cookie) {
  if (schedule.allCompanies) return fetchAllCompaniesReports(schedule, cookie);
  return fetchCompanyReports(schedule, String(schedule.businessId), schedule.locationId ? String(schedule.locationId) : '', cookie);
}

/* All Companies (24-12-2026): every active company, all its locations; the
   rows of each report are put together, like the GST Summary page does. A
   sheet keeps an error only when it failed for every company. */
async function fetchAllCompaniesReports(schedule, cookie) {
  const companies = (await Business.find({}).select('isActive').lean())
    .filter((b) => !['inactive', 'false'].includes(String(b.isActive ?? '').trim().toLowerCase()));
  if (!companies.length) throw new Error('No companies found.');
  const perCompany = [];
  for (const company of companies) {
    perCompany.push(await fetchCompanyReports(schedule, String(company._id), '', cookie));
  }
  return ALL_SHEETS.map((entry, index) => {
    const parts = perCompany.map((results) => results[index]);
    const ok = parts.filter((part) => !part.error);
    return {
      entry,
      rows: ok.flatMap((part) => part.rows),
      error: ok.length ? '' : parts[0]?.error || 'Could not load this report.',
    };
  });
}

/* All Companies, one Excel per company (user, 31-12-2026): the same active
   companies as above, fetched once each. Returns
     perCompany: [{ company: { id, name, gstin }, results }]
     merged:     every company's rows put together (as fetchAllCompaniesReports) */
async function fetchPerCompanyReports(schedule, cookie) {
  const companies = (await Business.find({}).select('isActive businessName name gstin').lean())
    .filter((b) => !['inactive', 'false'].includes(String(b.isActive ?? '').trim().toLowerCase()));
  if (!companies.length) throw new Error('No companies found.');
  const perCompany = [];
  for (const company of companies) {
    perCompany.push({
      company: {
        id: String(company._id),
        name: String(company.businessName || company.name || '').trim(),
        gstin: String(company.gstin || '').trim().toUpperCase(),
      },
      results: await fetchCompanyReports(schedule, String(company._id), '', cookie),
    });
  }
  const merged = ALL_SHEETS.map((entry, index) => {
    const parts = perCompany.map((one) => one.results[index]);
    const ok = parts.filter((part) => !part.error);
    return {
      entry,
      rows: ok.flatMap((part) => part.rows),
      error: ok.length ? '' : parts[0]?.error || 'Could not load this report.',
    };
  });
  return { perCompany, merged };
}

// const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']; /* capital month (user, 02-01-2027) */

/* "<GSTIN>_<mon>_<yyyy>.xlsx" from the report period's start (yyyy-mm-dd),
   e.g. 29AANFT6295P1ZW_DEC_2026.xlsx; no GSTIN -> the company name */
export function companyExcelName(company, periodFrom, used) {
  const [y, m] = String(periodFrom || '').split('-');
  const month = MONTHS[Number(m) - 1] || 'period';
  const who = (company.gstin || company.name || company.id || 'company')
    .replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-');
  const base = `${who}_${month}_${y || ''}`.replace(/_$/, '');
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${base}_${n}`;
  used.add(name.toLowerCase());
  return `${name}.xlsx`;
}

async function fetchCompanyReports(schedule, businessId, locationId, cookie) {
  const params = new URLSearchParams({
    business: businessId,
    location: locationId,
    finYear: '',
    fromDate: schedule.periodFrom,
    toDate: schedule.periodTo,
  });
  const base = baseUrl();
  return Promise.all(ALL_SHEETS.map(async (entry) => {
    try {
      const response = await fetch(`${base}/api/reports/${entry.api}?${params}`, {
        headers: { cookie: `${COOKIE}=${cookie}` },
        cache: 'no-store',
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Could not load this report (${response.status}).`);
      return { entry, rows: result.rows || [], error: '' };
    } catch (requestError) {
      return { entry, rows: [], error: requestError.message || 'Could not reach the server.' };
    }
  }));
}

/* ---- GSTR-1 template Excel for the schedule email (user, 02-01-2027) ----
   The same file as "Download All Excel" on the GST Summary page: the official
   GSTR-1 template, one file per GSTIN, the 10 E-Commerce (eco...) sheets left
   empty, and the POS / ECOM / WSP sheets at the end. Built the same way the
   page does it (gstr1PayloadsFor / fetchPosLike / posLikeSheets). */

const POS_LIKE = [
  { key: 'pos', name: 'POS', api: 'gst-summary-pos', label: 'POS report' },
  { key: 'ecom', name: 'ECOM', api: 'gst-summary-ecom', label: 'ECOM report', once: true },
  { key: 'wsp', name: 'WSP', api: 'gst-summary-wsp', label: 'WSP report' },
];

/* the GSTINs of a company and their locations - the same API the page uses */
async function gstinGroups(schedule, businessId, cookie) {
  const response = await fetch(`${baseUrl()}/api/reports/gst-summary/gstr1-excel?business=${encodeURIComponent(businessId)}`, {
    headers: { cookie: `${COOKIE}=${cookie}` },
    cache: 'no-store',
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Could not read the GSTIN of the locations (${response.status}).`);
  const selected = !schedule.allCompanies && schedule.locationId ? String(schedule.locationId) : '';
  let groups = body.groups || [];
  if (selected) {
    groups = groups.map((group) => ({ ...group, locations: group.locations.filter((loc) => loc.id === selected) }))
      .filter((group) => group.locations.length);
  }
  return groups;
}

async function fetchPosLike(schedule, businessId, group, cookie) {
  const out = {};
  for (const report of POS_LIKE) {
    const part = { rows: [], methods: [], rates: [] };
    const locations = report.once ? group.locations.slice(0, 1) : group.locations;
    for (const loc of locations) {
      const params = new URLSearchParams({
        business: businessId, location: loc.id, finYear: '',
        fromDate: schedule.periodFrom, toDate: schedule.periodTo,
      });
      try {
        const response = await fetch(`${baseUrl()}/api/reports/${report.api}?${params}`, {
          headers: { cookie: `${COOKIE}=${cookie}` },
          cache: 'no-store',
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) continue;
        part.rows.push(...(result.rows || []));
        part.methods.push(...(result.methods || []));
        part.rates.push(...(result.rates || []));
      } catch { /* this report is left out for the location */ }
    }
    out[report.key] = part;
  }
  return out;
}

/* same headers / cells as the page's posLikeSheets */
function posLikeSheets(posLike) {
  if (!posLike) return [];
  const n2 = (value) => Math.round(Number(value || 0) * 100) / 100;
  return POS_LIKE.map((report) => {
    const part = posLike[report.key] || { rows: [], methods: [], rates: [] };
    const methods = [...new Set([...part.methods, ...part.rows.flatMap((row) => Object.keys(row.payments || {}))])];
    const rateList = [...new Set([...part.rates, ...part.rows.flatMap((row) => Object.keys(row.byRate || {}))].map(Number))]
      .filter((rate) => Number.isFinite(rate)).sort((a, b) => a - b);
    const rates = rateList.length ? rateList : [5, 12];
    const headers = [
      'Sln.', 'Inv No.', 'Date', 'Final Amount', 'Total Taxable', 'Total IGST', 'Total CGST', 'Total SGST',
      ...methods,
      'Customer', 'Total Pc(s)', 'Total Mtrs', 'Sales Person',
      ...rates.flatMap((rate) => [`${rate}%`, `${rate}% (IGST)`, `${rate / 2}% (CGST)`, `${rate / 2}% (SGST)`]),
    ];
    const rows = part.rows.map((row, index) => [
      index + 1, String(row.invoiceNo ?? ''), String(row.date ?? ''),
      n2(row.finalAmount), n2(row.totalTaxable), n2(row.totalIgst), n2(row.totalCgst), n2(row.totalSgst),
      ...methods.map((method) => n2(row.payments?.[method])),
      String(row.customer ?? ''), n2(row.totalPcs), n2(row.totalMtrs), String(row.salesPerson ?? ''),
      ...rates.flatMap((rate) => {
        const v = row.byRate?.[String(rate)] || {};
        return [n2(v.taxable), n2(v.igst), n2(v.cgst), n2(v.sgst)];
      }),
    ]);
    return { name: report.name, headers, rows };
  });
}

/* EXEMP (Nil / exempted / non-GST) sheet for the GSTR-1 JSON - same headers
   and cells as the page's gstr1ExempSheet / exempCells (02-01-2027) */
const EXEMP_HEADERS = [
  'Description', 'Nil Rated Supplies', 'Exempted (other than nil rated/non GST supply )', 'Non-GST supplies',
];
async function exempSheet(schedule, businessId, group, cookie) {
  const rows = [];
  const errors = [];
  for (const loc of group.locations) {
    const params = new URLSearchParams({
      business: businessId, location: loc.id, finYear: '',
      fromDate: schedule.periodFrom, toDate: schedule.periodTo,
    });
    try {
      const response = await fetch(`${baseUrl()}/api/reports/gst-summary-exemp?${params}`, {
        headers: { cookie: `${COOKIE}=${cookie}` },
        cache: 'no-store',
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `status ${response.status}`);
      (result.rows || []).forEach((row) => rows.push([
        row.description,
        Number(row.nilRated || 0).toFixed(2), Number(row.exempted || 0).toFixed(2), Number(row.nonGst || 0).toFixed(2),
      ]));
    } catch (e) {
      errors.push(`${loc.name}: EXEMP report could not be loaded - ${e.message || e}`);
    }
  }
  return { sheet: { sheet: 'exemp', headers: EXEMP_HEADERS, rows }, errors };
}

/* { files: [{ filename, content, contentType, gstin }], skipped: [names] } */
// export async function gstr1ExcelFiles(schedule, cookie) {
/* gstr1Files (02-01-2027): the Excel and/or the GSTR-1 JSON of every GSTIN
   (as Download All Excel / Download All JSON); jsonSkipped lists GSTINs whose
   JSON had errors and was not attached. */
export async function gstr1ExcelFiles(schedule, cookie) {
  return gstr1Files(schedule, cookie, { excel: true, json: false });
}
export async function gstr1Files(schedule, cookie, { excel = true, json = false } = {}) {
  let companies;
  if (schedule.allCompanies) {
    companies = (await Business.find({}).select('isActive businessName name').lean())
      .filter((b) => !['inactive', 'false'].includes(String(b.isActive ?? '').trim().toLowerCase()))
      .map((b) => ({ id: String(b._id), name: String(b.businessName || b.name || '').trim() }));
    if (!companies.length) throw new Error('No companies found.');
  } else {
    const b = await Business.findById(schedule.businessId).select('businessName name').lean().catch(() => null);
    companies = [{ id: String(schedule.businessId), name: String(b?.businessName || b?.name || '').trim() }];
  }
  const files = [];
  const skipped = [];
  const jsonSkipped = [];
  const used = new Set();
  const now = new Date();
  for (const company of companies) {
    let groups;
    try { groups = await gstinGroups(schedule, company.id, cookie); }
    catch { skipped.push(company.name || company.id); continue; }
    if (!groups.length) continue; /* no business location (as the page) */
    for (const group of groups) {
      const perLocation = [];
      for (const loc of group.locations) {
        perLocation.push(await fetchCompanyReports(schedule, company.id, loc.id, cookie));
      }
      if (perLocation.every((results) => results.every((r) => r.error))) {
        skipped.push(`${company.name || company.id}${group.gstin ? ' (' + group.gstin + ')' : ''}`);
        continue;
      }
      /* the eco... sheets are left empty, as in Download All Excel */
      const sheets = ALL_SHEETS.map((entry, index) => ({
        sheet: entry.sheet,
        headers: entry.headers,
        rows: String(entry.sheet).startsWith('eco') ? []
          : perLocation.flatMap((results) => results[index].rows.map((row) => typedCells(entry, row))),
      }));
      const tag = group.gstin || company.name;
      if (excel) {
        const posLike = await fetchPosLike(schedule, company.id, group, cookie);
        const built = buildGstr1({ gstin: group.gstin, sheets, extraSheets: posLikeSheets(posLike) });
        files.push({
          filename: companyExcelName({ gstin: group.gstin, name: company.name, id: company.id }, schedule.periodFrom, used),
          content: built.buffer,
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          gstin: tag,
        });
      }
      if (json) {
        /* as Download All JSON: every sheet (ECO is dropped by buildGstr1Json) + EXEMP */
        const jsonSheets = ALL_SHEETS.map((entry, index) => ({
          sheet: entry.sheet,
          headers: entry.headers,
          rows: (entry.api.startsWith('gst-summary-eco') ? perLocation.slice(0, 1) : perLocation)
            .flatMap((results) => results[index].rows.map((row) => typedCells(entry, row))),
        }));
        const exemp = await exempSheet(schedule, company.id, group, cookie);
        let problem = exemp.errors[0] || '';
        let text = '';
        if (!problem) {
          try {
            const builtJson = buildGstr1Json({ gstin: group.gstin, fromDate: schedule.periodFrom, toDate: schedule.periodTo, sheets: [...jsonSheets, exemp.sheet] });
            const issues = [...builtJson.issues, ...validateGstr1Json(builtJson.json)];
            const firstError = issues.find((issue) => issue.level === 'error');
            if (firstError) problem = firstError.message || 'GSTR-1 JSON has errors.';
            else text = JSON.stringify(builtJson.json);
          } catch (e) {
            problem = e.message || 'Could not build the GSTR-1 JSON.';
          }
        }
        if (problem) jsonSkipped.push(`${tag}: ${problem}`);
        else files.push({ filename: gstr1JsonFileName(group.gstin, now), content: Buffer.from(text, 'utf8'), contentType: 'application/json', gstin: tag });
      }
    }
  }
  return { files, skipped, jsonSkipped };
}

/* Build and mail one schedule. Throws with a readable message on failure. */
export async function sendScheduleNow(schedule) {
  await dbConnect();
  const user = await User.findById(schedule.createdByUserId)
    .select('name email role isActive businessId locationIds allow deny').lean();
  if (!user || user.isActive === false) throw new Error('The user who created this schedule is no longer active.');

  const cookie = signSession({
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    businessId: user.businessId ? String(user.businessId) : '',
    locationIds: (user.locationIds || []).map(String),
    allow: user.allow || [],
    deny: user.deny || [],
  });

  const { transport, from } = smtp();
  // const results = await fetchAllReports(schedule, cookie);
  // const failed = results.filter((r) => r.error);
  // if (failed.length === results.length) {
  //   throw new Error('Could not load the GST report: ' + failed[0].error);
  // }
  //
  // const attachments = [];
  // if (schedule.format !== 'json') attachments.push(await buildAllExcel(results, schedule.periodFrom, schedule.periodTo));
  // if (schedule.format !== 'excel') attachments.push(buildAllJson(results, schedule.periodFrom, schedule.periodTo));

  /* All Companies: one Excel per company named <GSTIN>_<mon>_<yyyy>.xlsx
     (user, 31-12-2026); the JSON stays one combined file. A single company
     works exactly as before. */
  // const split = schedule.allCompanies ? await fetchPerCompanyReports(schedule, cookie) : null;
  // const results = split ? split.merged : await fetchAllReports(schedule, cookie);
  // const failed = results.filter((r) => r.error);
  // if (failed.length === results.length) {
  //   throw new Error('Could not load the GST report: ' + failed[0].error);
  // }

  // const attachments = [];
  // const skippedCompanies = [];
  // if (schedule.format !== 'json') {
  //   if (split) {
  //     const used = new Set();
  //     for (const { company, results: own } of split.perCompany) {
  //       if (own.every((r) => r.error)) { skippedCompanies.push(company.name || company.gstin || company.id); continue; }
  //       const file = await buildAllExcel(own, schedule.periodFrom, schedule.periodTo);
  //       attachments.push({ ...file, filename: companyExcelName(company, schedule.periodFrom, used) });
  //     }
  //   } else {
  //     attachments.push(await buildAllExcel(results, schedule.periodFrom, schedule.periodTo));
  //   }
  // }
  // if (schedule.format !== 'excel') attachments.push(buildAllJson(results, schedule.periodFrom, schedule.periodTo));

  // /* GSTR-1 template Excel, like Download All Excel (user, 02-01-2027). The
  //    JSON is unchanged (the old combined GST Summary JSON). */
  // const needJson = schedule.format !== 'excel';
  // let results = [];
  // if (needJson) {
  //   results = await fetchAllReports(schedule, cookie);
  //   const failed = results.filter((r) => r.error);
  //   if (failed.length === results.length) {
  //     throw new Error('Could not load the GST report: ' + failed[0].error);
  //   }
  // }

  // const attachments = [];
  // const skippedCompanies = [];
  // let excelFiles = [];
  // if (schedule.format !== 'json') {
  //   const built = await gstr1ExcelFiles(schedule, cookie);
  //   skippedCompanies.push(...built.skipped);
  //   if (!built.files.length) {
  //     throw new Error('Could not load the GST report for any GSTIN'
  //       + (built.skipped.length ? ': ' + built.skipped.join(', ') : '.'));
  //   }
  //   excelFiles = built.files;
  //   attachments.push(...built.files.map(({ gstin, ...file }) => file));
  // }
  // const jsonFile = needJson ? buildAllJson(results, schedule.periodFrom, schedule.periodTo) : null;
  // if (jsonFile) attachments.push(jsonFile);
  /* Government-portal files, exactly as Download All (user, 02-01-2027):
     Excel = GSTR-1 template per GSTIN, JSON = GSTR-1 JSON per GSTIN. */
  const built = await gstr1Files(schedule, cookie, {
    excel: schedule.format !== 'json',
    json: schedule.format !== 'excel',
  });
  const skippedCompanies = [...built.skipped];
  const jsonSkipped = built.jsonSkipped;
  if (!built.files.length) {
    throw new Error('Could not create any GST report file'
      + ([...built.skipped, ...jsonSkipped].length ? ': ' + [...built.skipped, ...jsonSkipped].join('; ') : '.'));
  }
  const attachments = built.files.map(({ gstin, ...file }) => file);

  const business = schedule.allCompanies ? null
    : await Business.findById(schedule.businessId).select('businessName name').lean().catch(() => null);
  const company = schedule.allCompanies ? 'All Companies' : business?.businessName || business?.name || '';
  const period = `${schedule.periodFrom} to ${schedule.periodTo}`;

  // try {
  //   await transport.sendMail({
  //     from,
  //     to: schedule.emails.join(', '),
  //     subject: `GST Summary Report ${period}${company ? ' - ' + company : ''} - ${SHOP}`,
  //     text: [
  //       'Hello,',
  //       '',
  //       `Please find the GST Summary Report${company ? ' of ' + company : ''} for ${period} attached.`,
  //       'This email was sent automatically by the ERP (GST Report Email Schedule).',
  //       ...(skippedCompanies.length
  //         ? ['', `Not attached - the report could not be loaded for: ${skippedCompanies.join(', ')}.`]
  //         : []),
  //       '',
  //       'Regards,',
  //       SHOP,
  //     ].join('\n'),
  //     attachments,
  //   });
  /* Gmail refuses emails over 25 MB; a GSTR-1 template file is ~7 MB. Up to
     18 MB everything goes in one email (as before); above that, one email per
     GSTIN file, the JSON with the first (user, 02-01-2027). */
  const sizeOf = (file) => (file.content ? Buffer.byteLength(file.content) : 0);
  const total = attachments.reduce((sum, file) => sum + sizeOf(file), 0);
  // const batches = total > 18 * 1024 * 1024 && excelFiles.length > 1
  //   ? excelFiles.map(({ gstin, ...file }, index) => ({
  //     label: ` (${gstin} - ${index + 1} of ${excelFiles.length})`,
  //     files: index === 0 && jsonFile ? [file, jsonFile] : [file],
  //   }))
  //   : [{ label: '', files: attachments }];
  /* above 18 MB: one email per GSTIN with its Excel + JSON (02-01-2027) */
  const perGstin = new Map();
  built.files.forEach(({ gstin, ...file }) => {
    if (!perGstin.has(gstin)) perGstin.set(gstin, []);
    perGstin.get(gstin).push(file);
  });
  const gstinList = [...perGstin.keys()];
  const batches = total > 18 * 1024 * 1024 && gstinList.length > 1
    ? gstinList.map((gstin, index) => ({
      label: ` (${gstin} - ${index + 1} of ${gstinList.length})`,
      files: perGstin.get(gstin),
    }))
    : [{ label: '', files: attachments }];

  try {
    for (const batch of batches) {
      await transport.sendMail({
        from,
        to: schedule.emails.join(', '),
        subject: `GST Summary Report ${period}${company ? ' - ' + company : ''}${batch.label} - ${SHOP}`,
        text: [
          'Hello,',
          '',
          `Please find the GST Summary Report${company ? ' of ' + company : ''} for ${period} attached.`,
          'This email was sent automatically by the ERP (GST Report Email Schedule).',
          ...(skippedCompanies.length
            ? ['', `Not attached - the report could not be loaded for: ${skippedCompanies.join(', ')}.`]
            : []),
          ...(jsonSkipped.length
            ? ['', 'GSTR-1 JSON not attached (it has errors - use Download All JSON on the GST Summary page to see them):', ...jsonSkipped.map((line) => `  ${line}`)]
            : []),
          '',
          'Regards,',
          SHOP,
        ].join('\n'),
        attachments: batch.files,
      });
    }
  } catch (e) {
    const auth = e && (e.code === 'EAUTH' || e.responseCode === 535);
    throw new Error(auth
      ? 'The email account in .env refused the login. For Gmail, SMTP_PASS must be an App Password.'
      : 'Could not send the email: ' + (e?.message || 'unknown error'));
  }
}

/* after a send: 'once' -> sent; 'monthly' -> next month, back to pending */
function afterSentUpdate(schedule) {
  const now = new Date();
  if (schedule.repeat !== 'monthly') {
    return { status: 'sent', lastSentAt: now, lastError: '', runningSince: null };
  }
  // same day next month, kept inside the month (31 Jan -> 28/29 Feb, not 3 Mar)
  const start = new Date(schedule.sendAt);
  const addMonths = (k) => {
    const y = start.getFullYear();
    const m = start.getMonth() + k;
    const lastDay = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(start.getDate(), lastDay), start.getHours(), start.getMinutes());
  };
  let k = 1;
  let next = addMonths(k);
  while (next <= now) next = addMonths(++k);
  const period = previousMonthPeriod(next);
  return {
    status: 'pending', lastSentAt: now, lastError: '', runningSince: null,
    sendAt: next, periodFrom: period.from, periodTo: period.to,
  };
}

export async function runOne(schedule) {
  try {
    await sendScheduleNow(schedule);
    await GstReportSchedule.updateOne({ _id: schedule._id }, { $set: afterSentUpdate(schedule) });
    return { ok: true };
  } catch (e) {
    const message = String(e?.message || e || 'unknown error').slice(0, 500);
    console.error('gst-report-schedule send failed:', schedule._id?.toString(), message);
    await GstReportSchedule.updateOne({ _id: schedule._id },
      { $set: { status: 'failed', lastError: message, runningSince: null } });
    return { ok: false, error: message };
  }
}

export async function runDueSchedules() {
  await dbConnect();
  const now = new Date();
  // a row left 'running' (server stopped mid-send) goes back to pending
  await GstReportSchedule.updateMany(
    { status: 'running', runningSince: { $lt: new Date(now.getTime() - STUCK_MS) } },
    { $set: { status: 'pending', runningSince: null } },
  );
  for (let i = 0; i < 20; i++) {
    const schedule = await GstReportSchedule.findOneAndUpdate(
      { status: 'pending', isActive: true, sendAt: { $lte: new Date() } },
      { $set: { status: 'running', runningSince: new Date() } },
      { sort: { sendAt: 1 }, new: true },
    ).lean();
    if (!schedule) break;
    await runOne(schedule);
  }
}

export function startGstScheduler() {
  const g = globalThis;
  if (g.__gstReportScheduler) return;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try { await runDueSchedules(); } catch (e) { console.error('gst-report-schedule tick failed:', e?.message || e); }
    finally { busy = false; }
  };
  g.__gstReportScheduler = setInterval(tick, 60 * 1000);
  setTimeout(tick, 15 * 1000); // first check shortly after start
  console.log('GST report email scheduler started (checks every minute).');
}

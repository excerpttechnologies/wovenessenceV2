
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
//   const results = await fetchAllReports(schedule, cookie);
//   const failed = results.filter((r) => r.error);
//   if (failed.length === results.length) {
//     throw new Error('Could not load the GST report: ' + failed[0].error);
//   }

//   const attachments = [];
//   if (schedule.format !== 'json') attachments.push(await buildAllExcel(results, schedule.periodFrom, schedule.periodTo));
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
import { ALL_SHEETS, buildAllExcel, buildAllJson } from '@/lib/gstSummarySheets';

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

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/* "<GSTIN>_<mon>_<yyyy>.xlsx" from the report period's start (yyyy-mm-dd),
   e.g. 29AANFT6295P1ZW_dec_2026.xlsx; no GSTIN -> the company name */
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
  const split = schedule.allCompanies ? await fetchPerCompanyReports(schedule, cookie) : null;
  const results = split ? split.merged : await fetchAllReports(schedule, cookie);
  const failed = results.filter((r) => r.error);
  if (failed.length === results.length) {
    throw new Error('Could not load the GST report: ' + failed[0].error);
  }

  const attachments = [];
  const skippedCompanies = [];
  if (schedule.format !== 'json') {
    if (split) {
      const used = new Set();
      for (const { company, results: own } of split.perCompany) {
        if (own.every((r) => r.error)) { skippedCompanies.push(company.name || company.gstin || company.id); continue; }
        const file = await buildAllExcel(own, schedule.periodFrom, schedule.periodTo);
        attachments.push({ ...file, filename: companyExcelName(company, schedule.periodFrom, used) });
      }
    } else {
      attachments.push(await buildAllExcel(results, schedule.periodFrom, schedule.periodTo));
    }
  }
  if (schedule.format !== 'excel') attachments.push(buildAllJson(results, schedule.periodFrom, schedule.periodTo));

  const business = schedule.allCompanies ? null
    : await Business.findById(schedule.businessId).select('businessName name').lean().catch(() => null);
  const company = schedule.allCompanies ? 'All Companies' : business?.businessName || business?.name || '';
  const period = `${schedule.periodFrom} to ${schedule.periodTo}`;

  try {
    await transport.sendMail({
      from,
      to: schedule.emails.join(', '),
      subject: `GST Summary Report ${period}${company ? ' - ' + company : ''} - ${SHOP}`,
      text: [
        'Hello,',
        '',
        `Please find the GST Summary Report${company ? ' of ' + company : ''} for ${period} attached.`,
        'This email was sent automatically by the ERP (GST Report Email Schedule).',
        ...(skippedCompanies.length
          ? ['', `Not attached - the report could not be loaded for: ${skippedCompanies.join(', ')}.`]
          : []),
        '',
        'Regards,',
        SHOP,
      ].join('\n'),
      attachments,
    });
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

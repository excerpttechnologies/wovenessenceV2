
// import nodemailer from 'nodemailer';
// import { requireSession } from '@/lib/session';

// /* POST /api/reports/gst-summary/email  (user, 24-12-2026)

//    The GST Summary page's Send Email button: the user types an address, the
//    page builds the same file(s) as Download All Excel / JSON in the browser and
//    sends them here; this server mails them as attachments. Nothing is saved.

//    The sending account comes from .env only (same as /api/invoice-email):
//      SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM (optional) */

// export const runtime = 'nodejs';

// const json = (d, s = 200) => Response.json(d, { status: s });
// const MAX_BYTES = 15 * 1024 * 1024;
// const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// const SHOP = 'Woven Essence by Temple Fabrics';
// const TYPES = {
//   '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
//   '.json': 'application/json',
// };

// export async function POST(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
//   if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
//     return json({ error: 'Email sending is not set up. Add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS to .env and restart the server.' }, 503);
//   }

//   let form;
//   try { form = await req.formData(); } catch { return json({ error: 'Send the report as form data.' }, 400); }
//   const to = String(form.get('to') || '').trim();
//   const fromDate = String(form.get('fromDate') || '').slice(0, 10);
//   const toDate = String(form.get('toDate') || '').slice(0, 10);
//   if (!EMAIL_RX.test(to)) return json({ error: 'Enter a valid email address.' }, 422);

//   const files = form.getAll('files').filter((f) => f && typeof f.arrayBuffer === 'function');
//   if (!files.length || files.length > 2) return json({ error: 'No report file received.' }, 400);

//   const attachments = [];
//   for (const file of files) {
//     const filename = String(file.name || '').replace(/[^\w.-]+/g, '_');
//     const ext = (filename.match(/\.(xlsx|json)$/i)?.[0] || '').toLowerCase();
//     if (!ext) return json({ error: 'Only Excel (.xlsx) or JSON files can be sent.' }, 400);
//     const content = Buffer.from(await file.arrayBuffer());
//     if (!content.length || content.length > MAX_BYTES) return json({ error: 'The report file is empty or too large (max 15 MB).' }, 413);
//     attachments.push({ filename, content, contentType: TYPES[ext] });
//   }

//   const period = fromDate && toDate ? `${fromDate} to ${toDate}` : '';
//   const port = Number(SMTP_PORT || 465);
//   const transport = nodemailer.createTransport({
//     host: SMTP_HOST,
//     port,
//     secure: port === 465,
//     auth: { user: SMTP_USER, pass: String(SMTP_PASS).replace(/\s+/g, '') },
//   });

//   try {
//     await transport.sendMail({
//       from: SMTP_FROM || SMTP_USER,
//       to,
//       subject: `GST Summary Report${period ? ' ' + period : ''} - ${SHOP}`,
//       text: [
//         'Hello,',
//         '',
//         `Please find the GST Summary Report${period ? ' for ' + period : ''} attached.`,
//         '',
//         'Regards,',
//         SHOP,
//       ].join('\n'),
//       attachments,
//     });
//   } catch (e) {
//     console.error('gst-summary email send failed:', e);
//     const auth = e && (e.code === 'EAUTH' || e.responseCode === 535);
//     return json({
//       error: auth
//         ? 'The email account in .env refused the login. For Gmail, SMTP_PASS must be an App Password.'
//         : 'Could not send the email: ' + (e?.message || 'unknown error'),
//     }, 502);
//   }

//   return json({ ok: true, to });
// }

import nodemailer from 'nodemailer';
import { requireSession } from '@/lib/session';

/* POST /api/reports/gst-summary/email  (user, 24-12-2026)

   The GST Summary page's Send Email button: the user types an address, the
   page builds the same file(s) as Download All Excel / JSON in the browser and
   sends them here; this server mails them as attachments. Nothing is saved.

   The sending account comes from .env only (same as /api/invoice-email):
     SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM (optional) */

export const runtime = 'nodejs';

const json = (d, s = 200) => Response.json(d, { status: s });
const MAX_BYTES = 15 * 1024 * 1024;
/* All Companies sends one GSTR-1 Excel per company (+ the JSON), so more than
   2 files can come (user, 01-01-2027). Gmail refuses mail over 25 MB. */
const MAX_FILES = 10;
const MAX_TOTAL_BYTES = 24 * 1024 * 1024;
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SHOP = 'Woven Essence by Temple Fabrics';
const TYPES = {
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.json': 'application/json',
};

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    return json({ error: 'Email sending is not set up. Add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS to .env and restart the server.' }, 503);
  }

  let form;
  try { form = await req.formData(); } catch { return json({ error: 'Send the report as form data.' }, 400); }
  const to = String(form.get('to') || '').trim();
  const fromDate = String(form.get('fromDate') || '').slice(0, 10);
  const toDate = String(form.get('toDate') || '').slice(0, 10);
  if (!EMAIL_RX.test(to)) return json({ error: 'Enter a valid email address.' }, 422);

  const files = form.getAll('files').filter((f) => f && typeof f.arrayBuffer === 'function');
  // if (!files.length || files.length > 2) return json({ error: 'No report file received.' }, 400);
  if (!files.length) return json({ error: 'No report file received.' }, 400);
  if (files.length > MAX_FILES) return json({ error: `Too many report files (max ${MAX_FILES}).` }, 400);

  const attachments = [];
  let totalBytes = 0;
  for (const file of files) {
    const filename = String(file.name || '').replace(/[^\w.-]+/g, '_');
    const ext = (filename.match(/\.(xlsx|json)$/i)?.[0] || '').toLowerCase();
    if (!ext) return json({ error: 'Only Excel (.xlsx) or JSON files can be sent.' }, 400);
    const content = Buffer.from(await file.arrayBuffer());
    if (!content.length || content.length > MAX_BYTES) return json({ error: 'The report file is empty or too large (max 15 MB).' }, 413);
    totalBytes += content.length;
    if (totalBytes > MAX_TOTAL_BYTES) return json({ error: 'The report files are too large to email together (max 24 MB).' }, 413);
    attachments.push({ filename, content, contentType: TYPES[ext] });
  }

  const period = fromDate && toDate ? `${fromDate} to ${toDate}` : '';
  const port = Number(SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: String(SMTP_PASS).replace(/\s+/g, '') },
  });

  try {
    await transport.sendMail({
      from: SMTP_FROM || SMTP_USER,
      to,
      subject: `GST Summary Report${period ? ' ' + period : ''} - ${SHOP}`,
      text: [
        'Hello,',
        '',
        `Please find the GST Summary Report${period ? ' for ' + period : ''} attached.`,
        '',
        'Regards,',
        SHOP,
      ].join('\n'),
      attachments,
    });
  } catch (e) {
    console.error('gst-summary email send failed:', e);
    const auth = e && (e.code === 'EAUTH' || e.responseCode === 535);
    return json({
      error: auth
        ? 'The email account in .env refused the login. For Gmail, SMTP_PASS must be an App Password.'
        : 'Could not send the email: ' + (e?.message || 'unknown error'),
    }, 502);
  }

  return json({ ok: true, to });
}

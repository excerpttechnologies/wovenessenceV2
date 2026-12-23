// import nodemailer from 'nodemailer';
// import mongoose, { isValidObjectId, Types } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { Customer } from '@/lib/contacts';

// /* POST /api/invoice-email  (26-10-2026)

//    The POS print page's Email button: the operator types the customer's
//    address, the invoice PDF (built in the browser, as for WhatsApp) comes
//    here and is SENT DIRECTLY by this server as an attachment - no mail
//    window opens. Any logged-in user.

//    The sending account comes from .env only - nothing is hard-coded:
//      SMTP_HOST  smtp.gmail.com
//      SMTP_PORT  465 (SSL) or 587 (STARTTLS)
//      SMTP_USER  the sending Gmail address
//      SMTP_PASS  its Gmail App Password (not the login password)
//      SMTP_FROM  optional display sender, e.g. "Woven Essence <shop@gmail.com>"
//    Without them the request is refused with a message saying so. */

// export const runtime = 'nodejs';

// const json = (d, s = 200) => Response.json(d, { status: s });
// const MAX_BYTES = 5 * 1024 * 1024;
// const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// const SHOP = 'WOVENESSENCE BY TEMPLE FABRICS';

// export async function POST(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
//   if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
//     return json({ error: 'Email sending is not set up. Add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS to .env and restart the server.' }, 503);
//   }

//   let form;
//   try { form = await req.formData(); } catch { return json({ error: 'Send the PDF as form data.' }, 400); }
//   const to = String(form.get('to') || '').trim();
//   const invoiceId = String(form.get('invoiceId') || '');
//   const file = form.get('file');
//   if (!EMAIL_RX.test(to)) return json({ error: 'Enter a valid email address.' }, 422);
//   if (!isValidObjectId(invoiceId)) return json({ error: 'Invoice not found.' }, 404);
//   if (!file || typeof file.arrayBuffer !== 'function') return json({ error: 'No PDF received.' }, 400);

//   const bytes = Buffer.from(await file.arrayBuffer());
//   if (!bytes.length || bytes.length > MAX_BYTES) return json({ error: 'The PDF is empty or too large.' }, 413);
//   if (bytes.subarray(0, 5).toString() !== '%PDF-') return json({ error: 'That is not a PDF.' }, 400);

//   await dbConnect();
//   const invoice = await mongoose.connection.db.collection('posinvoice').findOne(
//     { _id: new Types.ObjectId(invoiceId) },
//     { projection: { invoiceNo: 1, totalAmount: 1, date: 1, customerId: 1 } },
//   );
//   if (!invoice) return json({ error: 'Invoice not found.' }, 404);

//   const invoiceNo = invoice.invoiceNo || '';
//   const amount = Math.trunc(Number(invoice.totalAmount || 0));
//   const date = invoice.date ? new Date(invoice.date).toLocaleDateString('en-GB') : '';
//   const fileName = 'Invoice_' + String(invoiceNo || 'invoice').replace(/[^\w-]+/g, '_') + '.pdf';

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
//       subject: 'Your invoice ' + invoiceNo + ' - ' + SHOP,
//       text: [
//         'Dear Customer,',
//         '',
//         'Thank you for shopping with ' + SHOP + '.',
//         'Please find your invoice ' + invoiceNo + (date ? ' dated ' + date : '') + ' attached (Amount: Rs ' + amount + ').',
//         '',
//         'Regards,',
//         SHOP,
//       ].join('\n'),
//       attachments: [{ filename: fileName, content: bytes, contentType: 'application/pdf' }],
//     });
//   } catch (e) {
//     console.error('invoice-email send failed:', e);
//     const auth = e && (e.code === 'EAUTH' || e.responseCode === 535);
//     return json({
//       error: auth
//         ? 'The email account in .env refused the login. For Gmail, SMTP_PASS must be an App Password.'
//         : 'Could not send the email: ' + (e?.message || 'unknown error'),
//     }, 502);
//   }

//   const savedToCustomer = await saveEmailOnCustomer(invoice.customerId, to);
//   return json({ ok: true, to, invoiceNo, savedToCustomer });
// }

// /* KEEP THE ADDRESS ON THE CUSTOMER (user, 30-10-2026): the Add Customer form
//    is usually saved without an email, so the address typed here to send the
//    bill is written onto the bill's customer - into Email when that is empty,
//    else into Email 2 when that is empty and the address is new. An address
//    already on file is never overwritten. A bill with no customer saves
//    nothing, and a failure here never fails the send. */
// async function saveEmailOnCustomer(customerId, to) {
//   if (!customerId || !isValidObjectId(customerId)) return false;
//   try {
//     const c = await Customer.findById(customerId, { billingEmail: 1, billingEmail2: 1 }).lean();
//     if (!c) return false;
//     const has = (v) => String(v || '').trim().toLowerCase();
//     if (has(c.billingEmail) === has(to) || has(c.billingEmail2) === has(to)) return false;
//     const field = !has(c.billingEmail) ? 'billingEmail' : !has(c.billingEmail2) ? 'billingEmail2' : null;
//     if (!field) return false;
//     await Customer.updateOne({ _id: c._id }, { $set: { [field]: to } });
//     return true;
//   } catch (e) {
//     console.error('invoice-email: could not save the email on the customer:', e);
//     return false;
//   }
// }










import nodemailer from 'nodemailer';
import mongoose, { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { Customer } from '@/lib/contacts';
import { isCashierRole } from '@/lib/roles';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { assertCashierDocumentAccess } from '@/lib/posOwnership';
import { assertCashierHistoryAccess } from '@/lib/posHistory';
import { screenDenial, SCREENS, ACTIONS } from '@/lib/screenPermission';

/* POST /api/invoice-email  (26-10-2026)

   The POS print page's Email button: the operator types the customer's
   address, the invoice PDF (built in the browser, as for WhatsApp) comes
   here and is SENT DIRECTLY by this server as an attachment - no mail
   window opens. Any logged-in user.

   The sending account comes from .env only - nothing is hard-coded:
     SMTP_HOST  smtp.gmail.com
     SMTP_PORT  465 (SSL) or 587 (STARTTLS)
     SMTP_USER  the sending Gmail address
     SMTP_PASS  its Gmail App Password (not the login password)
     SMTP_FROM  optional display sender, e.g. "Woven Essence <shop@gmail.com>"
   Without them the request is refused with a message saying so. */

export const runtime = 'nodejs';

const json = (d, s = 200) => Response.json(d, { status: s });
const MAX_BYTES = 5 * 1024 * 1024;
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/* Normal case on purpose: an all-caps name in the subject is a spam signal
   (user, 08-12-2026 - invoice mails were landing in Spam). */
const SHOP = 'Woven Essence by Temple Fabrics';
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    return json({ error: 'Email sending is not set up. Add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS to .env and restart the server.' }, 503);
  }

  let form;
  try { form = await req.formData(); } catch { return json({ error: 'Send the PDF as form data.' }, 400); }
  const to = String(form.get('to') || '').trim();
  const invoiceId = String(form.get('invoiceId') || '');
  const isReturn = form.get('documentType') === 'return';
  const file = form.get('file');
  if (!EMAIL_RX.test(to)) return json({ error: 'Enter a valid email address.' }, 422);
  if (!isValidObjectId(invoiceId)) return json({ error: 'Invoice not found.' }, 404);
  if (!file || typeof file.arrayBuffer !== 'function') return json({ error: 'No PDF received.' }, 400);

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_BYTES) return json({ error: 'The PDF is empty or too large.' }, 413);
  if (bytes.subarray(0, 5).toString() !== '%PDF-') return json({ error: 'That is not a PDF.' }, 400);

  await dbConnect();
  const invoice = await mongoose.connection.db.collection(isReturn ? 'posreturn' : 'posinvoice').findOne(
    { _id: new Types.ObjectId(invoiceId) },
    { projection: { invoiceNo: 1, totalAmount: 1, refundAmount: 1, date: 1, customerId: 1, businessId: 1, locationId: 1, createdByUserId: 1, processedByUserId: 1 } },
  );
  if (!invoice) return json({ error: 'Invoice not found.' }, 404);
  if (isReturn || isCashierRole(session.role)) {
    const deniedScope = await assertDocumentLocationAccess(session, invoice);
    if (deniedScope) return deniedScope;
    const ownerDenied = isReturn
      ? await assertCashierHistoryAccess(session, invoice, 'processedByUserId')
      : assertCashierDocumentAccess(session, invoice);
    if (ownerDenied) return ownerDenied;
    const denied = await screenDenial({ session, screen: isReturn ? SCREENS.POS_RETURN : SCREENS.POS, action: ACTIONS.READ, businessId: invoice.businessId });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);
  }

  const invoiceNo = invoice.invoiceNo || '';
  const amount = Math.trunc(Number(invoice.totalAmount || 0));
  const date = invoice.date ? new Date(invoice.date).toLocaleDateString('en-GB') : '';
  const fileName = (isReturn ? 'Return_Invoice_' : 'Invoice_') + String(invoiceNo || 'invoice').replace(/[^\w-]+/g, '_') + '.pdf';

  const port = Number(SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: String(SMTP_PASS).replace(/\s+/g, '') },
  });

  try {
    /* SPAM FIX (user, 08-12-2026): a text-only mail with a PDF and a
       one-line body is the shape of invoice phishing, so filters binned it.
       It now goes as text + HTML (multipart/alternative) with a real body,
       a normal-case subject and a Reply-To. No images, links or tracking -
       those raise the score. Sender, attachment and auth are unchanged. */
    const sender = SMTP_FROM || SMTP_USER;
    const rows = [
      ['Invoice No', invoiceNo],
      ...(date ? [['Date', date]] : []),
      ...(isReturn ? [
        ['Total Return Amount', 'Rs ' + Number(invoice.totalAmount || 0).toFixed(2)],
        ['Actual Refunded Amount', 'Rs ' + Number(invoice.refundAmount || 0).toFixed(2)],
      ] : [['Amount', 'Rs ' + amount]]),
    ];
    await transport.sendMail({
      from: sender,
      replyTo: sender,
      to,
      subject: (isReturn ? 'Return Invoice ' : 'Invoice ') + invoiceNo + ' from ' + SHOP,
      text: [
        'Dear Customer,',
        '',
        'Thank you for shopping with ' + SHOP + '.',
        '',
        ...rows.map(([k, v]) => k + ': ' + v),
        '',
        'Your invoice is attached to this email as a PDF.',
        'If you have any questions about this bill, simply reply to this email.',
        '',
        'Regards,',
        SHOP,
      ].join('\n'),
      html: '<!DOCTYPE html><html><body style="margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;color:#222;">'
        + '<div style="max-width:520px;margin:0 auto;padding:20px;">'
        + '<p style="margin:0 0 12px;">Dear Customer,</p>'
        + '<p style="margin:0 0 16px;">Thank you for shopping with ' + esc(SHOP) + '.</p>'
        + '<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;margin:0 0 16px;font-size:14px;">'
        + rows.map(([k, v]) => '<tr><td style="border:1px solid #ddd;background:#f7f7f7;">' + esc(k)
          + '</td><td style="border:1px solid #ddd;">' + esc(v) + '</td></tr>').join('')
        + '</table>'
        + '<p style="margin:0 0 12px;">Your invoice is attached to this email as a PDF.</p>'
        + '<p style="margin:0 0 16px;">If you have any questions about this bill, simply reply to this email.</p>'
        + '<p style="margin:0;">Regards,<br>' + esc(SHOP) + '</p>'
        + '</div></body></html>',
      attachments: [{ filename: fileName, content: bytes, contentType: 'application/pdf' }],
    });
  } catch (e) {
    console.error('invoice-email send failed:', e);
    const auth = e && (e.code === 'EAUTH' || e.responseCode === 535);
    return json({
      error: auth
        ? 'The email account in .env refused the login. For Gmail, SMTP_PASS must be an App Password.'
        : 'Could not send the email: ' + (e?.message || 'unknown error'),
    }, 502);
  }

  const savedToCustomer = !isReturn && await saveEmailOnCustomer(invoice.customerId, to);
  return json({ ok: true, to, invoiceNo, savedToCustomer });
}

/* KEEP THE ADDRESS ON THE CUSTOMER (user, 30-10-2026): the Add Customer form
   is usually saved without an email, so the address typed here to send the
   bill is written onto the bill's customer - into Email when that is empty,
   else into Email 2 when that is empty and the address is new. An address
   already on file is never overwritten. A bill with no customer saves
   nothing, and a failure here never fails the send. */
async function saveEmailOnCustomer(customerId, to) {
  if (!customerId || !isValidObjectId(customerId)) return false;
  try {
    const c = await Customer.findById(customerId, { billingEmail: 1, billingEmail2: 1 }).lean();
    if (!c) return false;
    const has = (v) => String(v || '').trim().toLowerCase();
    if (has(c.billingEmail) === has(to) || has(c.billingEmail2) === has(to)) return false;
    const field = !has(c.billingEmail) ? 'billingEmail' : !has(c.billingEmail2) ? 'billingEmail2' : null;
    if (!field) return false;
    await Customer.updateOne({ _id: c._id }, { $set: { [field]: to } });
    return true;
  } catch (e) {
    console.error('invoice-email: could not save the email on the customer:', e);
    return false;
  }
}

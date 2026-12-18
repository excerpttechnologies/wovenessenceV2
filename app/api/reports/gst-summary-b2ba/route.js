import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosInvoice from '@/models/PosInvoice';
import { Customer } from '@/lib/contacts';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import {
  json, num, r2, requireReportScope, scopeFilter, linesOf, lineNet,
} from '@/lib/reports';

/* /api/reports/gst-summary-b2ba - read-only. Feeds the B2BA tab of
   /admin/reports/gst-summary (GSTR-1 "b2ba" sheet: Summary For B2BA,
   amendments of B2B invoices). Added 11-12-2026.

   A B2BA row is a REGISTERED customer's POS bill that was
   - edited within the selected Date From / Date To, and
   - originally dated BEFORE the month of Date From, i.e. it was already
     reported in an earlier return. A bill edited in its own month is simply
     part of that month's B2B.

   An edit (PUT /api/sell-pos/<id>) now stamps amendedAt and keeps the
   original date / value. Bills edited before that existed have no
   amendedAt: for those the last update time stands in for the edit time
   (only when it is well after creation) and the current date stands in for
   the original date. The invoice number never changes on edit, so Original
   and Revised Invoice Number are the same. */

const isRegistered = (contact) =>
  String(contact?.businessType || '').trim().toLowerCase() === 'registered';

function receiverName(contact) {
  if (!contact) return '';
  return String(contact.businessName || '').trim()
    || [contact.firstName, contact.middleName, contact.lastName]
      .map((part) => String(part || '').trim()).filter(Boolean).join(' ');
}

/* an update this long after creation counts as an edit (the till itself
   touches a new bill a few seconds after saving it) */
const LEGACY_EDIT_GAP_MS = 5 * 60 * 1000;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await requireReportScope(session, sp);
  if (!scope.ok) return scope.response;
  if (!scope.businessId) return json({ error: 'Select a business to run the GST report.' }, 422);
  if (!sp.get('fromDate') || !sp.get('toDate')) {
    return json({ error: 'Date From and Date To are required.' }, 422);
  }
  const from = new Date(sp.get('fromDate'));
  const to = new Date(`${sp.get('toDate')}T23:59:59.999`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return json({ error: 'Enter valid report dates.' }, 422);
  }

  const denied = await screenDenialAny({
    session,
    screens: [SCREENS.GST_SUMMARY, SCREENS.GST_REPORT],
    action: PERM.READ,
    businessId: scope.businessId,
    label: 'the GST summary',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  /* the earlier return period ends where Date From's month starts */
  const periodStart = new Date(from.getFullYear(), from.getMonth(), 1);

  const bills = await PosInvoice.find({
    ...scopeFilter(scope),
    customerId: { $ne: null },
    $or: [
      { amendedAt: { $gte: from, $lte: to } },
      { amendedAt: null, updatedAt: { $gte: from, $lte: to } },
    ],
  }).select('invoiceNo date customerId customerSnapshot totalAmount items amendedAt originalDate createdAt updatedAt')
    .limit(10000).lean();

  const edited = bills.filter((bill) => {
    if (!bill.amendedAt) {
      const gap = new Date(bill.updatedAt || 0) - new Date(bill.createdAt || 0);
      if (!(gap > LEGACY_EDIT_GAP_MS)) return false;
    }
    const original = bill.originalDate || bill.date;
    return original && new Date(original) < periodStart;
  });

  const customerIds = [...new Set(edited.map((b) => String(b.customerId || '')).filter(isValidObjectId))];
  const customers = customerIds.length
    ? await Customer.find({ _id: { $in: customerIds } })
      .select('_id businessType gstNo businessName firstName middleName lastName').lean()
    : [];
  const customerById = new Map(customers.map((c) => [String(c._id), c]));

  const rows = [];
  edited.forEach((bill) => {
    const contact = customerById.get(String(bill.customerId)) || bill.customerSnapshot || null;
    if (!isRegistered(contact)) return;

    const gstin = String(contact.gstNo || bill.customerSnapshot?.gstNo || '').trim().toUpperCase();
    const stateCode = stateCodeFromGstin(gstin);
    const state = stateFromGstin(gstin);
    const placeOfSupply = stateCode ? `${stateCode}-${state}` : '';

    const byRate = new Map();
    linesOf(bill).forEach((line) => {
      const rate = num(line.gst);
      byRate.set(rate, (byRate.get(rate) || 0) + lineNet(line) / (1 + rate / 100));
    });

    [...byRate.entries()].sort((a, b) => a[0] - b[0]).forEach(([rate, taxable]) => {
      rows.push({
        _id: `${String(bill._id)}:${rate}`,
        gstin,
        receiverName: receiverName(contact),
        originalInvoiceNo: bill.invoiceNo || '',
        originalInvoiceDate: bill.originalDate || bill.date || null,
        revisedInvoiceNo: bill.invoiceNo || '',
        revisedInvoiceDate: bill.date || null,
        invoiceValue: r2(bill.totalAmount),
        placeOfSupply,
        reverseCharge: 'NO',
        applicablePct: r2(rate),
        invoiceType: 'Regular B2B',
        ecommerceGstin: '',
        rate: r2(rate),
        taxableValue: r2(taxable),
        cessAmount: '',
      });
    });
  });

  rows.sort((a, b) => new Date(a.revisedInvoiceDate || 0) - new Date(b.revisedInvoiceDate || 0)
    || String(a.revisedInvoiceNo).localeCompare(String(b.revisedInvoiceNo), undefined, { numeric: true }));

  const billKey = (r) => r._id.split(':')[0];
  const invoices = new Set(rows.map(billKey));
  const recipients = new Set(rows.map((r) => r.gstin).filter(Boolean));
  const invoiceValueTotal = r2([...new Map(rows.map((r) => [billKey(r), r.invoiceValue])).values()]
    .reduce((s, v) => s + v, 0));

  return json({
    rows,
    totals: {
      recipients: recipients.size,
      invoices: invoices.size,
      invoiceValue: invoiceValueTotal,
      taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
    },
  });
}

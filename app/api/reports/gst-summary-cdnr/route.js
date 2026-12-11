
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosReturn from '@/models/PosReturn';
import PosInvoice from '@/models/PosInvoice';
import { Customer } from '@/lib/contacts';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import {
  json, num, r2, requireReportScope, scopeFilter, dateRange,
} from '@/lib/reports';

/* /api/reports/gst-summary-cdnr - read-only. Feeds the CDNR tab of
   /admin/reports/gst-summary (GSTR-1 "cdnr" sheet: Summary For CDNR(9B)).

   Credit/Debit Notes to REGISTERED customers (user, 10-12-2026): every POS
   return (its own credit-note number) whose customer's Business Type is
   Registered. A return with no customer on it takes the customer of the
   invoice it credits. The POS raises no debit notes, so Note Type is "C".

   One row per note per GST rate. Return lines are GST-inclusive; their
   stored taxable amount is used, else amount / (1 + rate/100).
   Place Of Supply comes from the customer's GSTIN, as on the B2B tab.
   Applicable % of Tax Rate and Cess Amount are blank. */

const isRegistered = (contact) =>
  String(contact?.businessType || '').trim().toLowerCase() === 'registered';

function receiverName(contact) {
  if (!contact) return '';
  return String(contact.businessName || '').trim()
    || [contact.firstName, contact.middleName, contact.lastName]
      .map((part) => String(part || '').trim()).filter(Boolean).join(' ');
}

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
  if (Number.isNaN(new Date(sp.get('fromDate')).getTime()) || Number.isNaN(new Date(sp.get('toDate')).getTime())) {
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

  const notes = await PosReturn.find({ ...scopeFilter(scope), ...dateRange(sp, 'date') })
    .select('invoiceNo date customerId parentInvoiceId totalAmount items').limit(10000).lean();

  /* the credited invoice supplies the customer when the return has none,
     and its snapshot covers a customer since deleted */
  const parentIds = [...new Set(notes.map((n) => String(n.parentInvoiceId || '')).filter(isValidObjectId))];
  const parents = parentIds.length
    ? await PosInvoice.find({ _id: { $in: parentIds } }).select('_id customerId customerSnapshot').lean()
    : [];
  const parentById = new Map(parents.map((p) => [String(p._id), p]));

  const customerOf = (note) => {
    const parent = parentById.get(String(note.parentInvoiceId || ''));
    return { id: note.customerId || parent?.customerId || null, snapshot: parent?.customerSnapshot || null };
  };

  const customerIds = [...new Set(notes.map((n) => String(customerOf(n).id || '')).filter(isValidObjectId))];
  const customers = customerIds.length
    ? await Customer.find({ _id: { $in: customerIds } })
      .select('_id businessType gstNo businessName firstName middleName lastName').lean()
    : [];
  const customerById = new Map(customers.map((c) => [String(c._id), c]));

  const rows = [];
  notes.forEach((note) => {
    const { id, snapshot } = customerOf(note);
    if (!id) return; /* walk-in: not a registered customer */
    const contact = customerById.get(String(id)) || snapshot || null;
    if (!isRegistered(contact)) return;

    const gstin = String(contact.gstNo || snapshot?.gstNo || '').trim().toUpperCase();
    const stateCode = stateCodeFromGstin(gstin);
    const placeOfSupply = stateCode ? `${stateCode}-${stateFromGstin(gstin)}` : '';

    const lines = Array.isArray(note.items) ? note.items : [];
    const byRate = new Map();
    let lineTotal = 0;
    lines.forEach((line) => {
      const rate = num(line?.gst);
      const amount = num(line?.netAmount);
      const stored = Number(line?.taxableAmount);
      const taxable = Number.isFinite(stored) && line?.taxableAmount !== '' && line?.taxableAmount != null
        ? stored : amount / (1 + rate / 100);
      lineTotal += amount;
      byRate.set(rate, (byRate.get(rate) || 0) + taxable);
    });
    const noteValue = r2(num(note.totalAmount) || lineTotal);

    [...byRate.entries()].sort((a, b) => a[0] - b[0]).forEach(([rate, taxable]) => {
      rows.push({
        _id: `${String(note._id)}:${rate}`,
        gstin,
        receiverName: receiverName(contact),
        noteNo: note.invoiceNo || '',
        noteDate: note.date || null,
        noteType: 'C',
        placeOfSupply,
        reverseCharge: 'N',
        noteSupplyType: 'Regular B2B',
        noteValue,
        applicablePct: '',
        rate: r2(rate),
        taxableValue: r2(taxable),
        cessAmount: '',
      });
    });
  });

  rows.sort((a, b) => new Date(a.noteDate || 0) - new Date(b.noteDate || 0)
    || String(a.noteNo).localeCompare(String(b.noteNo), undefined, { numeric: true }));

  const valueByNote = new Map(rows.map((r) => [r._id.split(':')[0], r.noteValue]));
  return json({
    rows,
    totals: {
      recipients: new Set(rows.map((r) => r.gstin).filter(Boolean)).size,
      notes: valueByNote.size,
      noteValue: r2([...valueByNote.values()].reduce((s, v) => s + v, 0)),
      taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
    },
  });
}

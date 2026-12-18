import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosReturn from '@/models/PosReturn';
import PosInvoice from '@/models/PosInvoice';
import { Customer } from '@/lib/contacts';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import {
  json, num, r2, requireReportScope, scopeFilter,
} from '@/lib/reports';

/* /api/reports/gst-summary-cdnra - read-only. Feeds the CDNRA tab of
   /admin/reports/gst-summary (GSTR-1 "cdnra" sheet: Summary For CDNRA,
   amended credit/debit notes of registered customers). Added 11-12-2026.

   A CDNRA row is a POS return (credit note) that
   - belongs to a REGISTERED customer - same rule as the CDNR tab (a return
     with no customer takes the customer of the invoice it credits),
   - was edited within the selected Date From / Date To, and
   - was originally dated BEFORE the month of Date From (already reported in
     an earlier return).

   Edits are known only from amendedAt, stamped by PUT /api/sell-pos-return/<id>
   from 11-12-2026. There is no updatedAt fallback here: an exchange also
   updates a return (it claims the credit), which is not an amendment.
   The note number never changes on edit, so Original and Revised Note Number
   are the same. The POS raises no debit notes, so Note Type is "C". */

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

  const periodStart = new Date(from.getFullYear(), from.getMonth(), 1);

  const found = await PosReturn.find({
    ...scopeFilter(scope),
    amendedAt: { $gte: from, $lte: to },
  }).select('invoiceNo date customerId parentInvoiceId totalAmount items amendedAt originalDate')
    .limit(10000).lean();

  const notes = found.filter((note) => {
    const original = note.originalDate || note.date;
    return original && new Date(original) < periodStart;
  });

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
    if (!id) return;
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
        originalNoteNo: note.invoiceNo || '',
        originalNoteDate: note.originalDate || note.date || null,
        revisedNoteNo: note.invoiceNo || '',
        revisedNoteDate: note.date || null,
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

  rows.sort((a, b) => new Date(a.revisedNoteDate || 0) - new Date(b.revisedNoteDate || 0)
    || String(a.revisedNoteNo).localeCompare(String(b.revisedNoteNo), undefined, { numeric: true }));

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

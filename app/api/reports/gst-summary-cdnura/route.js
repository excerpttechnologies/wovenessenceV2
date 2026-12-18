
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosReturn from '@/models/PosReturn';
import PosInvoice from '@/models/PosInvoice';
import CompanyLocation from '@/models/CompanyLocation';
import { Customer } from '@/lib/contacts';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import {
  json, num, r2, requireReportScope, scopeFilter,
} from '@/lib/reports';

/* /api/reports/gst-summary-cdnura - read-only. Feeds the CDNURA tab of
   /admin/reports/gst-summary (GSTR-1 "cdnura" sheet: Summary For CDNURA,
   amended credit/debit notes for unregistered persons). Added 11-12-2026.

   CDNUR rule (below) + amendment rule, as on the CDNRA tab: the note was
   edited within the selected Date From / Date To (amendedAt, stamped by
   PUT /api/sell-pos-return/<id> from 11-12-2026 - no updatedAt fallback,
   since an exchange also updates a return) and was originally dated BEFORE
   the month of Date From. The note number never changes on edit, so
   Original and Revised Note Number are the same.

   CDNUR rule, copied from /api/reports/gst-summary-cdnur:

   Credit/Debit Notes to UN-REGISTERED customers - GST portal rule (user,
   11-12-2026; replaces the earlier "credited bill above 50,000" rule of
   10-12-2026): POS returns (credit notes) whose customer's Business Type is
   Un-Registered and whose CREDITED INVOICE is a B2C Large bill, the same
   rule as the B2CL tab:
     a) INTER-STATE - the customer's billing state is outside the selling
        location's state (no billing state = not inter-state, left out), and
     b) invoice value above 1,00,000 for bills from 1 Aug 2024, above
        2,50,000 for bills up to 31 Jul 2024 (by the credited bill's date).
   Returns on other bills belong to B2CS, as GSTR-1 wants.
   A return with no customer on it takes the credited invoice's customer.
   The POS raises no debit notes, so Note Type is "C"; UR Type is "B2CL".

   One row per note per GST rate; the stored taxable amount is used, else
   amount / (1 + rate/100). Place Of Supply: the customer's billing state
   (as on the B2CL tab).
   Applicable % of Tax Rate and Cess Amount are blank. */

const B2CL_MIN_BILL = 100000;       /* from the August 2024 return period */
const B2CL_MIN_BILL_OLD = 250000;   /* up to the July 2024 return period */
const NEW_LIMIT_FROM = new Date('2024-08-01T00:00:00');

const isUnregistered = (contact) =>
  String(contact?.businessType || '').trim().toLowerCase().replace(/[^a-z]/g, '') === 'unregistered';

/* state name -> "code-NAME", built from the GSTIN state list */
const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
const CODE_BY_STATE = new Map();
CODES.forEach((code) => {
  const name = stateFromGstin(code);
  if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
});

function placeFromState(state) {
  const name = String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' ');
  if (!name) return '';
  const code = CODE_BY_STATE.get(name);
  return code ? `${code}-${name}` : name;
}

/* "29-KARNATAKA" / "KARNATAKA" -> "29" */
function stateCodeOf(place) {
  const m = String(place || '').match(/^(\d{2})-/);
  if (m) return m[1];
  return CODE_BY_STATE.get(String(place || '').trim().toUpperCase()) || '';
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

  /* the earlier return period ends where Date From's month starts */
  const periodStart = new Date(from.getFullYear(), from.getMonth(), 1);
  const found = await PosReturn.find({
    ...scopeFilter(scope),
    amendedAt: { $gte: from, $lte: to },
  }).select('invoiceNo date locationId customerId parentInvoiceId totalAmount items amendedAt originalDate')
    .limit(10000).lean();
  const notes = found.filter((note) => {
    const original = note.originalDate || note.date;
    return original && new Date(original) < periodStart;
  });

  /* the credited invoice decides B2CL (its bill amount) and supplies the
     customer when the return has none */
  const parentIds = [...new Set(notes.map((n) => String(n.parentInvoiceId || '')).filter(isValidObjectId))];
  const parents = parentIds.length
    ? await PosInvoice.find({ _id: { $in: parentIds } })
      .select('_id date locationId customerId customerSnapshot totalAmount').lean()
    : [];
  const parentById = new Map(parents.map((p) => [String(p._id), p]));

  const customerIds = new Set();
  const locationIds = new Set();
  notes.forEach((n) => {
    const parent = parentById.get(String(n.parentInvoiceId || ''));
    const cid = String(n.customerId || parent?.customerId || '');
    if (isValidObjectId(cid)) customerIds.add(cid);
    const lid = String(n.locationId || parent?.locationId || '');
    if (isValidObjectId(lid)) locationIds.add(lid);
  });
  const [customers, locations] = await Promise.all([
    customerIds.size
      ? Customer.find({ _id: { $in: [...customerIds] } }).select('_id businessType billingState').lean()
      : [],
    locationIds.size
      ? CompanyLocation.find({ _id: { $in: [...locationIds] } }).select('_id state gstin').lean()
      : [],
  ]);
  const customerById = new Map(customers.map((c) => [String(c._id), c]));
  const locationById = new Map(locations.map((l) => [String(l._id), l]));

  const rows = [];
  notes.forEach((note) => {
    const parent = parentById.get(String(note.parentInvoiceId || ''));
    if (!parent) return;
    /* b) the credited bill's value limit, by its date */
    const limit = parent.date && new Date(parent.date) < NEW_LIMIT_FROM ? B2CL_MIN_BILL_OLD : B2CL_MIN_BILL;
    if (!(num(parent.totalAmount) > limit)) return; /* not a B2CL bill */
    const customerId = note.customerId || parent.customerId || null;
    if (!customerId) return; /* walk-in */
    const contact = customerById.get(String(customerId)) || parent.customerSnapshot || null;
    if (!isUnregistered(contact)) return;

    /* a) inter-state only */
    const loc = locationById.get(String(parent.locationId || note.locationId || ''));
    const placeOfSupply = placeFromState(contact.billingState || parent.customerSnapshot?.billingState);
    const buyerCode = stateCodeOf(placeOfSupply);
    const sellerCode = stateCodeFromGstin(loc?.gstin) || stateCodeOf(placeFromState(loc?.state));
    if (!buyerCode || !sellerCode || buyerCode === sellerCode) return;

    const lines = Array.isArray(note.items) ? note.items : [];
    const byRate = new Map();
    let lineTotal = 0;
    lines.forEach((line) => {
      const rate = num(line?.gst);
      const amount = num(line?.netAmount);
      const stored = line?.taxableAmount;
      const taxable = stored !== '' && stored != null && Number.isFinite(Number(stored))
        ? Number(stored) : amount / (1 + rate / 100);
      lineTotal += amount;
      byRate.set(rate, (byRate.get(rate) || 0) + taxable);
    });
    const noteValue = r2(num(note.totalAmount) || lineTotal);

    [...byRate.entries()].sort((a, b) => a[0] - b[0]).forEach(([rate, taxable]) => {
      rows.push({
        _id: `${String(note._id)}:${rate}`,
        urType: 'B2CL',
        originalNoteNo: note.invoiceNo || '',
        originalNoteDate: note.originalDate || note.date || null,
        revisedNoteNo: note.invoiceNo || '',
        revisedNoteDate: note.date || null,
        noteType: 'C',
        placeOfSupply,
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
      notes: valueByNote.size,
      noteValue: r2([...valueByNote.values()].reduce((s, v) => s + v, 0)),
      taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
    },
  });
}

import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosInvoice from '@/models/PosInvoice';
import CompanyLocation from '@/models/CompanyLocation';
import { Customer } from '@/lib/contacts';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import {
  json, num, r2, requireReportScope, scopeFilter, linesOf, lineNet,
} from '@/lib/reports';

/* /api/reports/gst-summary-b2cla - read-only. Feeds the B2CLA tab of
   /admin/reports/gst-summary (GSTR-1 "b2cla" sheet: Summary For B2CLA,
   amendments of B2C Large invoices). Added 11-12-2026.

   A B2CLA row is a bill that
   - is a B2C Large invoice per the GST portal rule (user, 11-12-2026,
     B2CLA only - the B2CL tab keeps its own 50,000 rule):
       * UN-REGISTERED customer (a consumer),
       * INTER-STATE - place of supply (customer's billing state) is outside
         the state of the selling location, and
       * invoice value above 1,00,000 for bills dated from 1 Aug 2024, or
         above 2,50,000 for bills up to 31 Jul 2024 (original bill date), and
   - was edited within the selected Date From / Date To, and
   - was originally dated BEFORE the month of Date From (already reported in
     an earlier return) - same amendment rule as gst-summary-b2ba.

   An edit (PUT /api/sell-pos/<id>) stamps amendedAt and keeps the original
   date. Bills edited before that have no amendedAt: their last update time
   stands in for the edit (only when well after creation) and the current
   date for the original date. The invoice number never changes on edit, so
   Original and Revised Invoice Number are the same. */

const MIN_BILL = 100000;          /* from the August 2024 return period */
const MIN_BILL_OLD = 250000;      /* up to the July 2024 return period */
const NEW_LIMIT_FROM = new Date('2024-08-01T00:00:00');
const LEGACY_EDIT_GAP_MS = 5 * 60 * 1000;

const isUnregistered = (contact) =>
  String(contact?.businessType || '').trim().toLowerCase().replace(/[^a-z]/g, '') === 'unregistered';

/* state name -> "code-NAME", built from the GSTIN state list (as in B2CL) */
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
  const name = String(place || '').trim().toUpperCase();
  return CODE_BY_STATE.get(name) || '';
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

  const bills = await PosInvoice.find({
    ...scopeFilter(scope),
    customerId: { $ne: null },
    totalAmount: { $gt: MIN_BILL },
    $or: [
      { amendedAt: { $gte: from, $lte: to } },
      { amendedAt: null, updatedAt: { $gte: from, $lte: to } },
    ],
  }).select('invoiceNo date locationId customerId customerSnapshot totalAmount items amendedAt originalDate createdAt updatedAt')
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
  const locationIds = [...new Set(edited.map((b) => String(b.locationId || '')).filter(isValidObjectId))];
  const [customers, locations] = await Promise.all([
    customerIds.length
      ? Customer.find({ _id: { $in: customerIds } }).select('_id businessType billingState').lean()
      : [],
    locationIds.length
      ? CompanyLocation.find({ _id: { $in: locationIds } }).select('_id state gstin').lean()
      : [],
  ]);
  const customerById = new Map(customers.map((c) => [String(c._id), c]));
  const locationById = new Map(locations.map((l) => [String(l._id), l]));

  const rows = [];
  edited.forEach((bill) => {
    const contact = customerById.get(String(bill.customerId)) || bill.customerSnapshot || null;
    if (!isUnregistered(contact)) return;

    /* value limit by the bill's original date */
    const originalDate = new Date(bill.originalDate || bill.date);
    const limit = originalDate >= NEW_LIMIT_FROM ? MIN_BILL : MIN_BILL_OLD;
    if (!(num(bill.totalAmount) > limit)) return;

    /* inter-state only: customer's state must differ from the seller's.
       A customer with no billing state cannot be shown inter-state. */
    const loc = locationById.get(String(bill.locationId || ''));
    const placeOfSupply = placeFromState(contact.billingState || bill.customerSnapshot?.billingState);
    const buyerCode = stateCodeOf(placeOfSupply);
    const sellerCode = stateCodeFromGstin(loc?.gstin) || stateCodeOf(placeFromState(loc?.state));
    if (!buyerCode || !sellerCode || buyerCode === sellerCode) return;

    const byRate = new Map();
    linesOf(bill).forEach((line) => {
      const rate = num(line.gst);
      byRate.set(rate, (byRate.get(rate) || 0) + lineNet(line) / (1 + rate / 100));
    });

    [...byRate.entries()].sort((a, b) => a[0] - b[0]).forEach(([rate, taxable]) => {
      rows.push({
        _id: `${String(bill._id)}:${rate}`,
        originalInvoiceNo: bill.invoiceNo || '',
        originalInvoiceDate: bill.originalDate || bill.date || null,
        originalPlaceOfSupply: placeOfSupply,
        revisedInvoiceNo: bill.invoiceNo || '',
        revisedInvoiceDate: bill.date || null,
        invoiceValue: r2(bill.totalAmount),
        applicablePct: r2(rate),
        rate: r2(rate),
        taxableValue: r2(taxable),
        cessAmount: '',
        ecommerceGstin: '',
      });
    });
  });

  rows.sort((a, b) => new Date(a.revisedInvoiceDate || 0) - new Date(b.revisedInvoiceDate || 0)
    || String(a.revisedInvoiceNo).localeCompare(String(b.revisedInvoiceNo), undefined, { numeric: true }));

  const valueByInvoice = new Map(rows.map((r) => [r._id.split(':')[0], r.invoiceValue]));
  return json({
    rows,
    totals: {
      invoices: valueByInvoice.size,
      invoiceValue: r2([...valueByInvoice.values()].reduce((s, v) => s + v, 0)),
      taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
    },
  });
}

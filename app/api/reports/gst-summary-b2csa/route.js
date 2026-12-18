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

/* /api/reports/gst-summary-b2csa - read-only. Feeds the B2CSA tab of
   /admin/reports/gst-summary (GSTR-1 "b2csa" sheet: Summary For B2CSA,
   amendments of B2C Small supplies). Added 11-12-2026.

   B2C small, GST portal rule (as on the sheet; the B2CS tab keeps its own
   50,000 rule): walk-in bills and UN-REGISTERED customer bills that are
     - intra-state (customer's state = selling location's state): any value
     - inter-state: invoice value 1,00,000 or less for bills from 1 Aug 2024,
       2,50,000 or less up to 31 Jul 2024 (by the original bill date).
   Registered customers (B2B) are left out. A customer with no billing state
   is taken as intra-state - place of supply falls back to the store.

   Amendment rule, same as B2BA / B2CLA: the bill was edited within the
   selected Date From / Date To and was originally dated BEFORE the month of
   Date From. An edit (PUT /api/sell-pos/<id>) stamps amendedAt and keeps the
   original date; for bills edited before that, the last update (well after
   creation) stands in for the edit and the current date for the original.

   Rows are grouped by Financial Year + Original Month + Place Of Supply +
   GST rate, Type "OE". Taxable = amount / (1 + rate/100), as on the till;
   return lines count negative. Applicable %, Cess and E-Commerce GSTIN blank. */

const INTER_MAX = 100000;          /* from the August 2024 return period */
const INTER_MAX_OLD = 250000;      /* up to the July 2024 return period */
const NEW_LIMIT_FROM = new Date('2024-08-01T00:00:00');
const LEGACY_EDIT_GAP_MS = 5 * 60 * 1000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

const typeKey = (contact) =>
  String(contact?.businessType || '').trim().toLowerCase().replace(/[^a-z]/g, '');

/* state name -> "code-NAME", built from the GSTIN state list (as in B2CS) */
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

function placeFromGstin(gstin) {
  const code = stateCodeFromGstin(gstin);
  return code ? `${code}-${stateFromGstin(gstin)}` : '';
}

/* "29-KARNATAKA" / "KARNATAKA" -> "29" */
function stateCodeOf(place) {
  const m = String(place || '').match(/^(\d{2})-/);
  if (m) return m[1];
  return CODE_BY_STATE.get(String(place || '').trim().toUpperCase()) || '';
}

/* Indian financial year of a date: Apr-Mar -> "2026-27" */
function finYearOf(date) {
  const y = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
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
    $or: [
      { amendedAt: { $gte: from, $lte: to } },
      { amendedAt: null, updatedAt: { $gte: from, $lte: to } },
    ],
  }).select('date locationId customerId customerSnapshot totalAmount items amendedAt originalDate createdAt updatedAt')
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

  const groups = new Map();
  let billCount = 0;
  edited.forEach((bill) => {
    const contact = bill.customerId
      ? customerById.get(String(bill.customerId)) || bill.customerSnapshot || null
      : null;
    if (typeKey(contact) === 'registered') return; /* B2B */

    const loc = locationById.get(String(bill.locationId || ''));
    const sellerPlace = placeFromState(loc?.state) || placeFromGstin(loc?.gstin);
    const placeOfSupply = placeFromState(contact?.billingState || bill.customerSnapshot?.billingState)
      || sellerPlace;

    const originalDate = new Date(bill.originalDate || bill.date);
    const buyerCode = stateCodeOf(placeOfSupply);
    const sellerCode = stateCodeFromGstin(loc?.gstin) || stateCodeOf(sellerPlace);
    const interState = Boolean(buyerCode && sellerCode && buyerCode !== sellerCode);
    if (interState) {
      const max = originalDate >= NEW_LIMIT_FROM ? INTER_MAX : INTER_MAX_OLD;
      if (num(bill.totalAmount) > max) return; /* B2C Large */
    }

    const finYear = finYearOf(originalDate);
    const month = MONTHS[originalDate.getMonth()];
    billCount += 1;
    linesOf(bill).forEach((line) => {
      const rate = num(line.gst);
      const key = `${finYear}|${originalDate.getMonth()}|${placeOfSupply}|${rate}`;
      if (!groups.has(key)) {
        groups.set(key, { finYear, monthIndex: originalDate.getMonth(), month, placeOfSupply, rate, taxable: 0 });
      }
      groups.get(key).taxable += lineNet(line) / (1 + rate / 100);
    });
  });

  /* financial-year month order: April first */
  const fyMonth = (m) => (m + 9) % 12;
  const rows = [...groups.values()].map((g) => ({
    _id: `${g.finYear}|${g.monthIndex}|${g.placeOfSupply}|${g.rate}`,
    finYear: g.finYear,
    monthIndex: g.monthIndex,
    originalMonth: g.month,
    placeOfSupply: g.placeOfSupply,
    type: 'OE',
    applicablePct: '',
    rate: r2(g.rate),
    taxableValue: r2(g.taxable),
    cessAmount: '',
    ecommerceGstin: '',
  })).sort((a, b) => a.finYear.localeCompare(b.finYear)
    || fyMonth(a.monthIndex) - fyMonth(b.monthIndex)
    || a.placeOfSupply.localeCompare(b.placeOfSupply, undefined, { numeric: true })
    || a.rate - b.rate);

  return json({
    rows,
    totals: {
      bills: billCount,
      taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
    },
  });
}

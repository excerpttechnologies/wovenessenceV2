// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import PosInvoice from '@/models/PosInvoice';
// import CompanyLocation from '@/models/CompanyLocation';
// import { Customer } from '@/lib/contacts';
// import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
// import {
//   json, num, r2, requireReportScope, scopeFilter, dateRange, linesOf, lineNet,
// } from '@/lib/reports';

// /* /api/reports/gst-summary-b2cl - read-only. Feeds the B2CL tab of
//    /admin/reports/gst-summary (GSTR-1 "b2cl" sheet: Summary For B2CL(5)).

//    Rule (user, 09-12-2026): POS bills of UN-REGISTERED customers only - the
//    Business Type chosen in the till's Add Customer popup - whose bill amount
//    is greater than 50,000. Registered customers and walk-in bills (no
//    customer) are left out.

//    One row per invoice per GST rate. RSP is GST-inclusive, so a rate's
//    taxable value is its lines / (1 + rate/100), as on the till.
//    Place Of Supply: the customer's billing state; when that is blank, the
//    selling location's state. Cess Amount and E-Commerce GSTIN are blank. */

// const MIN_BILL = 50000;

// const isUnregistered = (contact) =>
//   String(contact?.businessType || '').trim().toLowerCase().replace(/[^a-z]/g, '') === 'unregistered';

// /* state name -> "code-NAME", built from the GSTIN state list */
// const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
// const CODE_BY_STATE = new Map();
// CODES.forEach((code) => {
//   const name = stateFromGstin(code);
//   if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
// });

// function placeFromState(state) {
//   const name = String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' ');
//   if (!name) return '';
//   const code = CODE_BY_STATE.get(name);
//   return code ? `${code}-${name}` : name;
// }

// function placeFromGstin(gstin) {
//   const code = stateCodeFromGstin(gstin);
//   return code ? `${code}-${stateFromGstin(gstin)}` : '';
// }

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const sp = new URL(req.url).searchParams;
//   await dbConnect();
//   const scope = await requireReportScope(session, sp);
//   if (!scope.ok) return scope.response;
//   if (!scope.businessId) return json({ error: 'Select a business to run the GST report.' }, 422);
//   if (!sp.get('fromDate') || !sp.get('toDate')) {
//     return json({ error: 'Date From and Date To are required.' }, 422);
//   }
//   if (Number.isNaN(new Date(sp.get('fromDate')).getTime()) || Number.isNaN(new Date(sp.get('toDate')).getTime())) {
//     return json({ error: 'Enter valid report dates.' }, 422);
//   }

//   const denied = await screenDenialAny({
//     session,
//     screens: [SCREENS.GST_SUMMARY, SCREENS.GST_REPORT],
//     action: PERM.READ,
//     businessId: scope.businessId,
//     label: 'the GST summary',
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   const bills = await PosInvoice.find({
//     ...scopeFilter(scope),
//     ...dateRange(sp, 'date'),
//     customerId: { $ne: null },
//     totalAmount: { $gt: MIN_BILL },
//   }).select('invoiceNo date locationId customerId customerSnapshot totalAmount items').limit(10000).lean();

//   const customerIds = [...new Set(bills.map((b) => String(b.customerId || '')).filter(isValidObjectId))];
//   const locationIds = [...new Set(bills.map((b) => String(b.locationId || '')).filter(isValidObjectId))];
//   const [customers, locations] = await Promise.all([
//     customerIds.length
//       ? Customer.find({ _id: { $in: customerIds } }).select('_id businessType billingState').lean()
//       : [],
//     locationIds.length
//       ? CompanyLocation.find({ _id: { $in: locationIds } }).select('_id state gstin').lean()
//       : [],
//   ]);
//   const customerById = new Map(customers.map((c) => [String(c._id), c]));
//   const locationById = new Map(locations.map((l) => [String(l._id), l]));

//   const rows = [];
//   bills.forEach((bill) => {
//     /* the customer master is the truth; the snapshot covers a deleted one */
//     const contact = customerById.get(String(bill.customerId)) || bill.customerSnapshot || null;
//     if (!isUnregistered(contact)) return;

//     const loc = locationById.get(String(bill.locationId || ''));
//     const placeOfSupply = placeFromState(contact.billingState || bill.customerSnapshot?.billingState)
//       || placeFromState(loc?.state) || placeFromGstin(loc?.gstin);

//     const byRate = new Map();
//     linesOf(bill).forEach((line) => {
//       const rate = num(line.gst);
//       byRate.set(rate, (byRate.get(rate) || 0) + lineNet(line) / (1 + rate / 100));
//     });

//     [...byRate.entries()].sort((a, b) => a[0] - b[0]).forEach(([rate, taxable]) => {
//       rows.push({
//         _id: `${String(bill._id)}:${rate}`,
//         invoiceNo: bill.invoiceNo || '',
//         invoiceDate: bill.date || null,
//         invoiceValue: r2(bill.totalAmount),
//         placeOfSupply,
//         applicablePct: r2(rate),
//         rate: r2(rate),
//         taxableValue: r2(taxable),
//         cessAmount: '',
//         ecommerceGstin: '',
//       });
//     });
//   });

//   rows.sort((a, b) => new Date(a.invoiceDate || 0) - new Date(b.invoiceDate || 0)
//     || String(a.invoiceNo).localeCompare(String(b.invoiceNo), undefined, { numeric: true }));

//   const valueByInvoice = new Map(rows.map((r) => [r._id.split(':')[0], r.invoiceValue]));
//   return json({
//     rows,
//     totals: {
//       invoices: valueByInvoice.size,
//       invoiceValue: r2([...valueByInvoice.values()].reduce((s, v) => s + v, 0)),
//       taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
//     },
//   });
// }
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosInvoice from '@/models/PosInvoice';
import CompanyLocation from '@/models/CompanyLocation';
import { Customer } from '@/lib/contacts';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import {
  json, num, r2, requireReportScope, scopeFilter, dateRange, linesOf, lineNet,
} from '@/lib/reports';

/* /api/reports/gst-summary-b2cl - read-only. Feeds the B2CL tab of
   /admin/reports/gst-summary (GSTR-1 "b2cl" sheet: Summary For B2CL(5)).

   Rule - GST portal B2C Large (user, 11-12-2026; replaces the earlier
   "above 50,000, any state" rule of 09-12-2026): POS bills of UN-REGISTERED
   customers - the Business Type chosen in the till's Add Customer popup -
   that are
     a) INTER-STATE: the customer's billing state is outside the selling
        location's state (a customer with no billing state cannot be shown
        inter-state, so is left out), and
     b) invoice value above 1,00,000 for bills from 1 Aug 2024, above
        2,50,000 for bills up to 31 Jul 2024.
   Registered customers and walk-in bills (no customer) are left out.
   Applicable % of Tax Rate is blank (only "65%" when eligible).

   One row per invoice per GST rate. RSP is GST-inclusive, so a rate's
   taxable value is its lines / (1 + rate/100), as on the till.
   Place Of Supply: the customer's billing state; when that is blank, the
   selling location's state. Cess Amount and E-Commerce GSTIN are blank. */

const MIN_BILL = 100000;          /* from the August 2024 return period */
const MIN_BILL_OLD = 250000;      /* up to the July 2024 return period */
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

  const bills = await PosInvoice.find({
    ...scopeFilter(scope),
    ...dateRange(sp, 'date'),
    customerId: { $ne: null },
    totalAmount: { $gt: MIN_BILL },
  }).select('invoiceNo date locationId customerId customerSnapshot totalAmount items').limit(10000).lean();

  const customerIds = [...new Set(bills.map((b) => String(b.customerId || '')).filter(isValidObjectId))];
  const locationIds = [...new Set(bills.map((b) => String(b.locationId || '')).filter(isValidObjectId))];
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
  bills.forEach((bill) => {
    /* the customer master is the truth; the snapshot covers a deleted one */
    const contact = customerById.get(String(bill.customerId)) || bill.customerSnapshot || null;
    if (!isUnregistered(contact)) return;

    /* b) value limit by bill date */
    const limit = bill.date && new Date(bill.date) < NEW_LIMIT_FROM ? MIN_BILL_OLD : MIN_BILL;
    if (!(num(bill.totalAmount) > limit)) return;

    /* a) inter-state only */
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
        invoiceNo: bill.invoiceNo || '',
        invoiceDate: bill.date || null,
        invoiceValue: r2(bill.totalAmount),
        placeOfSupply,
        applicablePct: '',
        rate: r2(rate),
        taxableValue: r2(taxable),
        cessAmount: '',
        ecommerceGstin: '',
      });
    });
  });

  rows.sort((a, b) => new Date(a.invoiceDate || 0) - new Date(b.invoiceDate || 0)
    || String(a.invoiceNo).localeCompare(String(b.invoiceNo), undefined, { numeric: true }));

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

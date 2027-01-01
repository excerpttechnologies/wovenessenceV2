// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import PosInvoice from '@/models/PosInvoice';
// import CompanyLocation from '@/models/CompanyLocation';
// import { Customer } from '@/lib/contacts';
// import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
// import {
//   json, num, r2, requireReportScope, scopeFilter, dateRange, linesOf, lineNet, lineQty,
// } from '@/lib/reports';

// /* /api/reports/gst-summary-hsn-b2c - read-only. Feeds the HSN(B2C) tab of
//    /admin/reports/gst-summary (GSTR-1 "hsn(b2c)" sheet: Summary For HSN(12),
//    HSN Summary of B2C Supplies). Added 11-12-2026.

//    Every POS bill NOT in the HSN(B2B) tab (/api/reports/gst-summary-hsn-b2b):
//    walk-in bills, Un-Registered customers, and Registered customers without
//    a valid GST number. HSN(B2B) + HSN(B2C) together cover every bill once.
//    The existing HSN tab (B2B + B2C together) is unchanged.

//    Lines grouped by HSN + UQC + Rate. RSP is GST-inclusive:
//    Total Value = the lines' amount, Taxable Value = amount / (1 + rate/100),
//    tax = the difference. Same state (customer's billing state = selling
//    location's state, or no billing state / walk-in) -> split equally into
//    Central and State/UT; another state -> Integrated. Return lines count negative. Description and Cess
//    Amount are blank. UQC in the sheet's wording (MTR-METERS, PCS-PIECES). */

// const isRegistered = (contact) =>
//   String(contact?.businessType || '').trim().toLowerCase() === 'registered';

// const GSTIN_RE = /^\d{2}[A-Z0-9]{13}$/;

// /* state name -> code, built from the GSTIN state list */
// const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
// const CODE_BY_STATE = new Map();
// CODES.forEach((code) => {
//   const name = stateFromGstin(code);
//   if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
// });
// const codeOfState = (state) => CODE_BY_STATE.get(
//   String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' '),
// ) || '';

// /* the till's unit -> the GSTR-1 UQC wording used in the hsn(b2c) sheet */
// function uqcOf(line) {
//   const raw = String(line.uom || line.unit || '').trim();
//   const key = raw.toLowerCase().replace(/[^a-z]/g, '');
//   if (['mtr', 'mtrs', 'meter', 'meters', 'metre', 'metres', 'm'].includes(key)) return 'MTR-METERS';
//   if (['pc', 'pcs', 'piece', 'pieces', 'nos', 'no', 'pcss'].includes(key)) return 'PCS-PIECES';
//   return raw.toUpperCase();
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
//   }).select('locationId customerId customerSnapshot items').limit(10000).lean();

//   const customerIds = [...new Set(bills.map((b) => String(b.customerId || '')).filter(isValidObjectId))];
//   const locationIds = [...new Set(bills.map((b) => String(b.locationId || '')).filter(isValidObjectId))];
//   const [customers, locations] = await Promise.all([
//     customerIds.length
//       ? Customer.find({ _id: { $in: customerIds } }).select('_id businessType gstNo billingState').lean()
//       : [],
//     locationIds.length
//       ? CompanyLocation.find({ _id: { $in: locationIds } }).select('_id state gstin').lean()
//       : [],
//   ]);
//   const customerById = new Map(customers.map((c) => [String(c._id), c]));
//   const locationById = new Map(locations.map((l) => [String(l._id), l]));

//   const groups = new Map();
//   bills.forEach((bill) => {
//     const contact = bill.customerId
//       ? customerById.get(String(bill.customerId)) || bill.customerSnapshot || null
//       : null;
//     const gstin = String(contact?.gstNo || bill.customerSnapshot?.gstNo || '').trim().toUpperCase();
//     if (isRegistered(contact) && GSTIN_RE.test(gstin)) return; /* HSN(B2B) tab */

//     const loc = locationById.get(String(bill.locationId || ''));
//     const sellerCode = stateCodeFromGstin(loc?.gstin) || codeOfState(loc?.state);
//     const buyerCode = codeOfState(contact?.billingState || bill.customerSnapshot?.billingState);
//     const interState = Boolean(sellerCode && buyerCode && sellerCode !== buyerCode);

//     linesOf(bill).forEach((line) => {
//       const hsn = String(line.hsn || line.hsnCode || '').trim();
//       const uqc = uqcOf(line);
//       const rate = num(line.gst);
//       const key = `${hsn}|${uqc}|${rate}`;
//       if (!groups.has(key)) {
//         groups.set(key, { hsn, uqc, rate, qty: 0, value: 0, taxable: 0, igst: 0, splitTax: 0 });
//       }
//       const g = groups.get(key);
//       const amount = lineNet(line);
//       const taxable = amount / (1 + rate / 100);
//       g.qty += lineQty(line);
//       g.value += amount;
//       g.taxable += taxable;
//       if (interState) g.igst += amount - taxable;
//       else g.splitTax += amount - taxable;
//     });
//   });

//   const rows = [...groups.values()].map((g) => {
//     const split = r2(g.splitTax);
//     const central = r2(split / 2);
//     return {
//       _id: `${g.hsn}|${g.uqc}|${g.rate}`,
//       hsn: g.hsn,
//       description: '',
//       uqc: g.uqc,
//       totalQuantity: r2(g.qty),
//       totalValue: r2(g.value),
//       rate: r2(g.rate),
//       taxableValue: r2(g.taxable),
//       integratedTax: r2(g.igst),
//       centralTax: central,
//       stateTax: r2(split - central),
//       cessAmount: '',
//     };
//   }).sort((a, b) => a.hsn.localeCompare(b.hsn, undefined, { numeric: true })
//     || a.uqc.localeCompare(b.uqc)
//     || a.rate - b.rate);

//   const sum = (k) => r2(rows.reduce((s, r) => s + num(r[k]), 0));
//   return json({
//     rows,
//     totals: {
//       hsnCount: new Set(rows.map((r) => r.hsn).filter(Boolean)).size,
//       totalValue: sum('totalValue'),
//       taxableValue: sum('taxableValue'),
//       integratedTax: sum('integratedTax'),
//       centralTax: sum('centralTax'),
//       stateTax: sum('stateTax'),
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
  json, num, r2, requireReportScope, scopeFilter, dateRange, linesOf, lineNet, lineQty,
} from '@/lib/reports';

/* /api/reports/gst-summary-hsn-b2c - read-only. Feeds the HSN(B2C) tab of
   /admin/reports/gst-summary (GSTR-1 "hsn(b2c)" sheet: Summary For HSN(12),
   HSN Summary of B2C Supplies). Added 11-12-2026.

   Every POS bill NOT in the HSN(B2B) tab (/api/reports/gst-summary-hsn-b2b):
   walk-in bills, Un-Registered customers, and Registered customers without
   a valid GST number. HSN(B2B) + HSN(B2C) together cover every bill once.
   The existing HSN tab (B2B + B2C together) is unchanged.

   Lines grouped by HSN + UQC + Rate. RSP is GST-inclusive:
   Total Value = the lines' amount, Taxable Value = amount / (1 + rate/100),
   tax = the difference. Same state (customer's billing state = selling
   location's state, or no billing state / walk-in) -> split equally into
   Central and State/UT; another state -> Integrated. Return lines count negative. Description and Cess
   Amount are blank. UQC in the sheet's wording (MTR-METERS, PCS-PIECES). */

const isRegistered = (contact) =>
  String(contact?.businessType || '').trim().toLowerCase() === 'registered';

const GSTIN_RE = /^\d{2}[A-Z0-9]{13}$/;

/* state name -> code, built from the GSTIN state list */
const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
const CODE_BY_STATE = new Map();
CODES.forEach((code) => {
  const name = stateFromGstin(code);
  if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
});
const codeOfState = (state) => CODE_BY_STATE.get(
  String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' '),
) || '';

/* the till's unit -> the GSTR-1 UQC wording used in the hsn(b2c) sheet */
function uqcOf(line) {
  const raw = String(line.uom || line.unit || '').trim();
  const key = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (['mtr', 'mtrs', 'meter', 'meters', 'metre', 'metres', 'm'].includes(key)) return 'MTR-METERS';
  if (['pc', 'pcs', 'piece', 'pieces', 'nos', 'no', 'pcss'].includes(key)) return 'PCS-PIECES';
  return raw.toUpperCase();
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
  }).select('locationId customerId customerSnapshot items').limit(10000).lean();

  const customerIds = [...new Set(bills.map((b) => String(b.customerId || '')).filter(isValidObjectId))];
  const locationIds = [...new Set(bills.map((b) => String(b.locationId || '')).filter(isValidObjectId))];
  const [customers, locations] = await Promise.all([
    customerIds.length
      ? Customer.find({ _id: { $in: customerIds } }).select('_id businessType gstNo billingState').lean()
      : [],
    locationIds.length
      ? CompanyLocation.find({ _id: { $in: locationIds } }).select('_id state gstin').lean()
      : [],
  ]);
  const customerById = new Map(customers.map((c) => [String(c._id), c]));
  const locationById = new Map(locations.map((l) => [String(l._id), l]));

  const groups = new Map();
  bills.forEach((bill) => {
    const contact = bill.customerId
      ? customerById.get(String(bill.customerId)) || bill.customerSnapshot || null
      : null;
    const gstin = String(contact?.gstNo || bill.customerSnapshot?.gstNo || '').trim().toUpperCase();
    if (isRegistered(contact) && GSTIN_RE.test(gstin)) return; /* HSN(B2B) tab */

    const loc = locationById.get(String(bill.locationId || ''));
    const sellerCode = stateCodeFromGstin(loc?.gstin) || codeOfState(loc?.state);
    const buyerCode = codeOfState(contact?.billingState || bill.customerSnapshot?.billingState);
    const interState = Boolean(sellerCode && buyerCode && sellerCode !== buyerCode);

    linesOf(bill).forEach((line) => {
      const hsn = String(line.hsn || line.hsnCode || '').trim();
      const uqc = uqcOf(line);
      const rate = num(line.gst);
      const key = `${hsn}|${uqc}|${rate}`;
      if (!groups.has(key)) {
        groups.set(key, { hsn, uqc, rate, qty: 0, value: 0, taxable: 0, igst: 0, splitTax: 0 });
      }
      const g = groups.get(key);
      const amount = lineNet(line);
      const taxable = amount / (1 + rate / 100);
      g.qty += lineQty(line);
      g.value += amount;
      g.taxable += taxable;
      if (interState) g.igst += amount - taxable;
      else g.splitTax += amount - taxable;
    });
  });

  const rows = [...groups.values()].map((g) => {
    const split = r2(g.splitTax);
    const central = r2(split / 2);
    return {
      _id: `${g.hsn}|${g.uqc}|${g.rate}`,
      hsn: g.hsn,
      description: '',
      uqc: g.uqc,
      totalQuantity: r2(g.qty),
      totalValue: r2(g.value),
      rate: r2(g.rate),
      taxableValue: r2(g.taxable),
      integratedTax: r2(g.igst),
      centralTax: central,
      // stateTax: r2(split - central),
      stateTax: central, /* CGST = SGST (user, 01-01-2027) */
      cessAmount: '',
    };
  }).sort((a, b) => a.hsn.localeCompare(b.hsn, undefined, { numeric: true })
    || a.uqc.localeCompare(b.uqc)
    || a.rate - b.rate);

  const sum = (k) => r2(rows.reduce((s, r) => s + num(r[k]), 0));
  return json({
    rows,
    totals: {
      hsnCount: new Set(rows.map((r) => r.hsn).filter(Boolean)).size,
      totalValue: sum('totalValue'),
      taxableValue: sum('taxableValue'),
      integratedTax: sum('integratedTax'),
      centralTax: sum('centralTax'),
      stateTax: sum('stateTax'),
    },
  });
}


import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosInvoice from '@/models/PosInvoice';
import CompanyLocation from '@/models/CompanyLocation';
import SalesPerson from '@/models/SalesPerson';
import { Customer } from '@/lib/contacts';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import { activePosTransaction } from '@/lib/posFinancials';
import {
  json, num, r2, requireReportScope, scopeFilter, dateRange, linesOf, lineNet, lineQty,
} from '@/lib/reports';

/* /api/reports/gst-summary-pos - read-only. Feeds the POS tab of
   /admin/reports/gst-summary (user, 01-01-2027): one row per POS SALE bill
   (the bills of /admin/transaction/sell/pos; POS Return bills are left out,
   as the user asked), in the columns of the "POS Detail Report" Excel.

   RSP is GST-inclusive, as in the other GST tabs: per line
   taxable = net / (1 + rate/100), tax = net - taxable. Same state (or no
   billing state / walk-in) -> tax split equally into CGST and SGST; another
   state -> IGST. Exchange return lines count negative (lineNet/lineQty). */

const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
const CODE_BY_STATE = new Map();
CODES.forEach((code) => {
  const name = stateFromGstin(code);
  if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
});
const codeOfState = (state) => CODE_BY_STATE.get(
  String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' '),
) || '';

const unitKey = (line) => String(line.uom || line.unit || line.uomType || '').toLowerCase().replace(/[^a-z]/g, '');
const isMtr = (line) => ['mtr', 'mtrs', 'meter', 'meters', 'metre', 'metres', 'm'].includes(unitKey(line));

const pad = (n) => String(n).padStart(2, '0');
const ddmmyyyy = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
};

const personName = (c) => (c
  ? String(c.businessName || [c.firstName, c.middleName, c.lastName].filter(Boolean).join(' ') || '').trim()
  : '');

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
    ...activePosTransaction,
  })
    .select('invoiceNo date createdAt locationId customerId customerContact customerSnapshot totalAmount payments items')
    .sort({ date: 1, createdAt: 1, _id: 1 })
    .limit(20000)
    .lean();

  const customerIds = [...new Set(bills.map((b) => String(b.customerId || '')).filter(isValidObjectId))];
  const locationIds = [...new Set(bills.map((b) => String(b.locationId || '')).filter(isValidObjectId))];
  const spIds = [...new Set(bills.flatMap((b) => linesOf(b).map((l) => String(l.salesPerson || ''))).filter(isValidObjectId))];
  const [customers, locations, salesPeople] = await Promise.all([
    customerIds.length
      ? Customer.find({ _id: { $in: customerIds } }).select('_id businessName firstName middleName lastName billingMobile billingState').lean()
      : [],
    locationIds.length
      ? CompanyLocation.find({ _id: { $in: locationIds } }).select('_id state gstin').lean()
      : [],
    spIds.length ? SalesPerson.find({ _id: { $in: spIds } }).select('_id name').lean() : [],
  ]);
  const customerById = new Map(customers.map((c) => [String(c._id), c]));
  const locationById = new Map(locations.map((l) => [String(l._id), l]));
  const spName = new Map(salesPeople.map((p) => [String(p._id), p.name || '']));

  const rateSet = new Set([5, 12]);
  const methodSet = [];

  const rows = bills.map((bill) => {
    const customer = bill.customerId ? customerById.get(String(bill.customerId)) : null;
    const snap = bill.customerSnapshot || null;
    const name = personName(customer) || personName(snap) || 'Walk-in Customer';
    const mobile = String(bill.customerContact || customer?.billingMobile || snap?.billingMobile || '').trim();

    const loc = locationById.get(String(bill.locationId || ''));
    const sellerCode = stateCodeFromGstin(loc?.gstin) || codeOfState(loc?.state);
    const buyerCode = codeOfState(customer?.billingState || snap?.billingState);
    const interState = Boolean(sellerCode && buyerCode && sellerCode !== buyerCode);

    const byRate = {};
    let taxable = 0; let igst = 0; let cgst = 0; let sgst = 0; let pcs = 0; let mtrs = 0;
    const persons = [];
    linesOf(bill).forEach((line) => {
      const rate = num(String(line.gst ?? '').replace('%', ''));
      rateSet.add(rate);
      const net = lineNet(line);
      const lineTaxable = rate > 0 ? net / (1 + rate / 100) : net;
      const tax = net - lineTaxable;
      const key = String(rate);
      if (!byRate[key]) byRate[key] = { taxable: 0, igst: 0, cgst: 0, sgst: 0 };
      byRate[key].taxable += lineTaxable;
      taxable += lineTaxable;
      if (interState) { byRate[key].igst += tax; igst += tax; }
      else { byRate[key].cgst += tax / 2; byRate[key].sgst += tax / 2; cgst += tax / 2; sgst += tax / 2; }
      if (isMtr(line)) mtrs += lineQty(line); else pcs += lineQty(line);
      const person = spName.get(String(line.salesPerson || ''));
      if (person && !persons.includes(person)) persons.push(person);
    });
    Object.values(byRate).forEach((v) => {
      v.taxable = r2(v.taxable); v.igst = r2(v.igst); v.cgst = r2(v.cgst); v.sgst = r2(v.sgst);
    });

    const payments = {};
    (Array.isArray(bill.payments) ? bill.payments : []).forEach((p) => {
      const amountPaid = num(p?.amount);
      const method = String(p?.method || '').trim();
      if (!method || !(amountPaid > 0)) return;
      if (!methodSet.includes(method)) methodSet.push(method);
      payments[method] = r2((payments[method] || 0) + amountPaid);
    });

    return {
      _id: String(bill._id),
      invoiceNo: bill.invoiceNo || '',
      date: ddmmyyyy(bill.date),
      finalAmount: r2(bill.totalAmount),
      totalTaxable: r2(taxable),
      totalIgst: r2(igst),
      totalCgst: r2(cgst),
      totalSgst: r2(sgst),
      payments,
      customer: mobile ? `${name} - ${mobile}` : name,
      totalPcs: r2(pcs),
      totalMtrs: r2(mtrs),
      salesPerson: persons.join(', '),
      byRate,
    };
  });

  const sum = (k) => r2(rows.reduce((s, r) => s + num(r[k]), 0));
  return json({
    rows,
    rates: [...rateSet].sort((a, b) => a - b),
    methods: methodSet,
    totals: {
      bills: rows.length,
      finalAmount: sum('finalAmount'),
      totalTaxable: sum('totalTaxable'),
      totalIgst: sum('totalIgst'),
      totalCgst: sum('totalCgst'),
      totalSgst: sum('totalSgst'),
    },
  });
}

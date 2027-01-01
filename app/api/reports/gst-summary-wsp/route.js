import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import StoreSalesInvoice, { MODULE } from '@/models/StoreSalesInvoice';
import SalesPerson from '@/models/SalesPerson';
import {
  json, num, r2, requireReportScope, scopeFilter, dateRange,
} from '@/lib/reports';

/* /api/reports/gst-summary-wsp - read-only. Feeds the WSP tab of
   /admin/reports/gst-summary (user, 01-01-2027): one row per WSP bill of
   /admin/transaction/interstoresell/wsp-billing (StoreSalesInvoice,
   module interStoreSell, billingType wsp - the bills /api/is-wsp-billing
   lists, every status), in the same columns as the POS tab.

   WSP rates are GST-exclusive and the tax is stored on the bill, so
   nothing is recalculated: the bill totals are taxableValue / igstTotal /
   cgstTotal / sgstTotal / netValue, and the per-rate columns sum each
   line's beforeTax / igst / cgst / sgst by its gstPct. WSP bills carry no
   payment rows, so there are no payment columns. */

const unitKey = (line) => String(line.uom || line.uomType || line.unit || '').toLowerCase().replace(/[^a-z]/g, '');
const isMtr = (line) => ['mtr', 'mtrs', 'meter', 'meters', 'metre', 'metres', 'm'].includes(unitKey(line));

const pad = (n) => String(n).padStart(2, '0');
const ddmmyyyy = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
};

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

  const bills = await StoreSalesInvoice.find({
    module: MODULE,
    billingType: 'wsp',
    ...scopeFilter(scope),
    ...dateRange(sp, 'invoiceDate'),
  })
    .select('invoiceNo wspBillNo invoiceDate createdAt customerName toLocationName customerPhone taxableValue igstTotal cgstTotal sgstTotal netValue items')
    .sort({ invoiceDate: 1, createdAt: 1, _id: 1 })
    .limit(20000)
    .lean();

  const spIds = [...new Set(bills.flatMap((b) => (Array.isArray(b.items) ? b.items : []).map((l) => String(l?.salesPerson || ''))).filter(isValidObjectId))];
  const salesPeople = spIds.length ? await SalesPerson.find({ _id: { $in: spIds } }).select('_id name').lean() : [];
  const spName = new Map(salesPeople.map((p) => [String(p._id), p.name || '']));

  const rateSet = new Set([5, 12]);

  const rows = bills.map((bill) => {
    const byRate = {};
    let pcs = 0; let mtrs = 0;
    const persons = [];
    (Array.isArray(bill.items) ? bill.items : []).forEach((line) => {
      const rate = num(String(line?.gstPct ?? line?.gst ?? '').replace('%', ''));
      rateSet.add(rate);
      const key = String(rate);
      if (!byRate[key]) byRate[key] = { taxable: 0, igst: 0, cgst: 0, sgst: 0 };
      byRate[key].taxable += num(line.beforeTax);
      byRate[key].igst += num(line.igst);
      byRate[key].cgst += num(line.cgst);
      byRate[key].sgst += num(line.sgst);
      if (isMtr(line)) mtrs += num(line.qty); else pcs += num(line.qty);
      const person = spName.get(String(line.salesPerson || ''));
      if (person && !persons.includes(person)) persons.push(person);
    });
    Object.values(byRate).forEach((v) => {
      v.taxable = r2(v.taxable); v.igst = r2(v.igst); v.cgst = r2(v.cgst); v.sgst = r2(v.sgst);
    });

    const name = String(bill.customerName || bill.toLocationName || '').trim() || 'Customer';
    const phone = String(bill.customerPhone || '').trim();
    return {
      _id: String(bill._id),
      invoiceNo: bill.wspBillNo || bill.invoiceNo || '',
      date: ddmmyyyy(bill.invoiceDate),
      finalAmount: r2(bill.netValue),
      totalTaxable: r2(bill.taxableValue),
      totalIgst: r2(bill.igstTotal),
      totalCgst: r2(bill.cgstTotal),
      totalSgst: r2(bill.sgstTotal),
      payments: {},
      customer: phone ? `${name} - ${phone}` : name,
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
    methods: [],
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

import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosInvoice from '@/models/PosInvoice';
import { Customer } from '@/lib/contacts';
import {
  json, num, r2, requireReportScope, scopeFilter, dateRange, linesOf, lineNet, lineQty,
} from '@/lib/reports';

/* /api/reports/gst-summary-hsn - read-only. Feeds the HSN tab of
   /admin/reports/gst-summary (GSTR-1 "hsn" sheet: Summary For HSN(12)).

   POS bill lines grouped by Type + HSN + UQC + Rate (user, 09-12-2026):
     Type B2B = the customer's Business Type is Registered
     Type B2C = everyone else - Un-Registered customers and walk-in bills
   RSP is GST-inclusive: Total Value = the lines' amount, Taxable Value =
   amount / (1 + rate/100), tax = the difference split equally into Central
   and State/UT (POS sales are intra-state, so Integrated is 0). Return lines
   count negative. Description and Cess Amount are left blank. */

const isRegistered = (contact) =>
  String(contact?.businessType || '').trim().toLowerCase() === 'registered';

/* the till's unit -> the GSTR-1 UQC wording used in the sheet */
function uqcOf(line) {
  const raw = String(line.uom || line.unit || '').trim();
  const key = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (['mtr', 'mtrs', 'meter', 'meters', 'metre', 'metres', 'm'].includes(key)) return 'Mtr';
  if (['pc', 'pcs', 'piece', 'pieces', 'nos', 'no', 'pcss'].includes(key)) return 'Pc(s)';
  return raw;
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

  const bills = await PosInvoice.find({ ...scopeFilter(scope), ...dateRange(sp, 'date') })
    .select('customerId customerSnapshot shippingDetails items').limit(10000).lean();

  const customerIds = [...new Set(bills.map((b) => String(b.customerId || '')).filter(isValidObjectId))];
  const customers = customerIds.length
    ? await Customer.find({ _id: { $in: customerIds } }).select('_id businessType').lean()
    : [];
  const customerById = new Map(customers.map((c) => [String(c._id), c]));

  const groups = new Map();
  bills.forEach((bill) => {
    const contact = bill.customerId
      ? customerById.get(String(bill.customerId)) || bill.customerSnapshot || null
      : null;
    const type = isRegistered(contact) ? 'B2B' : 'B2C';

    linesOf(bill).forEach((line) => {
      const hsn = String(line.hsn || line.hsnCode || '').trim();
      const uqc = uqcOf(line);
      const rate = num(line.gst);
      const key = `${type}|${hsn}|${uqc}|${rate}`;
      if (!groups.has(key)) {
        groups.set(key, { type, hsn, uqc, rate, qty: 0, value: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 });
      }
      const g = groups.get(key);
      const amount = lineNet(line);
      const tVal = amount / (1 + rate / 100);
      const taxLine = amount - tVal;
      g.qty += lineQty(line);
      g.value += amount;
      g.taxable += tVal;
      g.cgst += taxLine / 2;
      g.sgst += taxLine - taxLine / 2;
    });

    const sd = bill.shippingDetails;
    if (sd?.enabled && Number(sd.totalAmount || 0) > 0) {
      const rate = num(sd.gstRate);
      const key = `${type}|9965|OTH|${rate}`;
      if (!groups.has(key)) {
        groups.set(key, { type, hsn: '9965', uqc: 'OTH', rate, qty: 0, value: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 });
      }
      const g = groups.get(key);
      const totalAmt = num(sd.totalAmount);
      const tVal = Number.isFinite(Number(sd.taxableAmount)) ? num(sd.taxableAmount) : totalAmt / (1 + rate / 100);
      g.qty += 1;
      g.value += totalAmt;
      g.taxable += tVal;
      g.igst += num(sd.igst);
      g.cgst += num(sd.cgst);
      g.sgst += num(sd.sgst);
    }
  });

  const rows = [...groups.values()].map((g) => {
    const value = r2(g.value);
    const taxable = r2(g.taxable);
    const igst = r2(g.igst);
    const cgst = r2(g.cgst);
    const sgst = r2(g.sgst);
    return {
      _id: `${g.type}|${g.hsn}|${g.uqc}|${g.rate}`,
      type: g.type,
      hsn: g.hsn,
      description: '',
      uqc: g.uqc,
      totalQuantity: r2(g.qty),
      totalValue: value,
      rate: r2(g.rate),
      taxableValue: taxable,
      integratedTax: igst,
      centralTax: cgst,
      stateTax: sgst,
      cessAmount: '',
    };
  }).sort((a, b) => a.type.localeCompare(b.type)
    || a.hsn.localeCompare(b.hsn, undefined, { numeric: true })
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

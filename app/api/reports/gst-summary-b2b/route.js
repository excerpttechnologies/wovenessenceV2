import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosInvoice from '@/models/PosInvoice';
import { Customer } from '@/lib/contacts';
import { stateFromGstin, stateCodeFromGstin } from '@/lib/gstLookup';
import {
  json, num, r2, requireReportScope, scopeFilter, dateRange, linesOf, lineNet,
} from '@/lib/reports';

/* /api/reports/gst-summary-b2b - read-only. Feeds the B2B tab of
   /admin/reports/gst-summary (GSTR-1 "b2b" sheet: Summary For B2B(4)).

   Only POS bills of REGISTERED customers - the Business Type chosen in the
   till's Add Customer popup (Registered / Un-Registered). Un-Registered and
   walk-in bills are left out.

   One row per invoice per GST rate, as the GSTR-1 sheet wants. RSP is
   GST-inclusive, so a rate's taxable value is its lines / (1 + rate/100) -
   the same figure the till shows as Taxable Amt. E-Commerce GSTIN and Cess
   Amount are left blank for now (user, 09-12-2026). */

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

  const bills = await PosInvoice.find({
    ...scopeFilter(scope),
    ...dateRange(sp, 'date'),
    customerId: { $ne: null },
  }).select('invoiceNo date customerId customerSnapshot totalAmount shippingDetails items').limit(10000).lean();

  const customerIds = [...new Set(bills.map((b) => String(b.customerId || '')).filter(isValidObjectId))];
  const customers = customerIds.length
    ? await Customer.find({ _id: { $in: customerIds } })
      .select('_id businessType gstNo businessName firstName middleName lastName').lean()
    : [];
  const customerById = new Map(customers.map((c) => [String(c._id), c]));

  const rows = [];
  bills.forEach((bill) => {
    /* the customer master is the truth; the bill's snapshot covers a
       customer since deleted */
    const contact = customerById.get(String(bill.customerId)) || bill.customerSnapshot || null;
    if (!isRegistered(contact)) return;

    const gstin = String(contact.gstNo || bill.customerSnapshot?.gstNo || '').trim().toUpperCase();
    const stateCode = stateCodeFromGstin(gstin);
    const state = stateFromGstin(gstin);
    const placeOfSupply = stateCode ? `${stateCode}-${state}` : '';

    /* group the bill's lines by GST rate */
    const byRate = new Map();
    linesOf(bill).forEach((line) => {
      const amount = lineNet(line);
      const rate = num(line.gst);
      byRate.set(rate, (byRate.get(rate) || 0) + amount / (1 + rate / 100));
    });

    const sd = bill.shippingDetails;
    if (sd?.enabled && Number(sd.totalAmount || 0) > 0) {
      const sRate = num(sd.gstRate);
      const sTaxable = Number.isFinite(Number(sd.taxableAmount))
        ? num(sd.taxableAmount)
        : num(sd.totalAmount) / (1 + sRate / 100);
      byRate.set(sRate, (byRate.get(sRate) || 0) + sTaxable);
    }

    [...byRate.entries()].sort((a, b) => a[0] - b[0]).forEach(([rate, taxable]) => {
      rows.push({
        _id: `${String(bill._id)}:${rate}`,
        gstin,
        receiverName: receiverName(contact),
        invoiceNo: bill.invoiceNo || '',
        invoiceDate: bill.date || null,
        invoiceValue: r2(bill.totalAmount),
        placeOfSupply,
        reverseCharge: 'NO',
        applicablePct: r2(rate),
        invoiceType: 'Regular B2B',
        ecommerceGstin: '',
        rate: r2(rate),
        taxableValue: r2(taxable),
        cessAmount: '',
      });
    });
  });

  rows.sort((a, b) => new Date(a.invoiceDate || 0) - new Date(b.invoiceDate || 0)
    || String(a.invoiceNo).localeCompare(String(b.invoiceNo), undefined, { numeric: true }));

  const invoices = new Set(rows.map((r) => r._id.split(':')[0]));
  const recipients = new Set(rows.map((r) => r.gstin).filter(Boolean));
  const invoiceValueTotal = r2([...new Map(rows.map((r) => [r._id.split(':')[0], r.invoiceValue])).values()]
    .reduce((s, v) => s + v, 0));

  return json({
    rows,
    totals: {
      recipients: recipients.size,
      invoices: invoices.size,
      invoiceValue: invoiceValueTotal,
      taxableValue: r2(rows.reduce((s, r) => s + r.taxableValue, 0)),
    },
  });
}

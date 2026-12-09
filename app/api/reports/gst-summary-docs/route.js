import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import { json, requireReportScope, scopeFilter, dateRange } from '@/lib/reports';

/* /api/reports/gst-summary-docs - read-only. Feeds the DOCS tab of
   /admin/reports/gst-summary (GSTR-1 "docs" sheet: Summary of documents
   issued during the tax period).

   For the chosen window and scope:
     Invoices for outward supply - POS invoices (PosInvoice.invoiceNo)
     Credit Note                 - POS returns  (PosReturn.invoiceNo)
   Sr. No. From = the lowest invoice number billed in the window,
   Sr. No. To   = the highest, ordered by the running number at the end of
   the invoice no (SF/26/10260 -> 10260). Total Number = To - From + 1.
   POS bills carry no cancelled status, so Cancelled is 0. */

const DOC_TYPES = [
  { key: 'invoice', nature: 'Invoices for outward supply', Model: PosInvoice },
  { key: 'creditNote', nature: 'Credit Note', Model: PosReturn },
];

function serialOf(no) {
  const match = String(no || '').match(/(\d+)\D*$/);
  return match ? Number(match[1]) : Number.NaN;
}

function compareNos(a, b) {
  const sa = serialOf(a.invoiceNo);
  const sb = serialOf(b.invoiceNo);
  if (Number.isFinite(sa) && Number.isFinite(sb) && sa !== sb) return sa - sb;
  if (Number.isFinite(sa) !== Number.isFinite(sb)) return Number.isFinite(sa) ? -1 : 1;
  const byText = String(a.invoiceNo).localeCompare(String(b.invoiceNo), undefined, { numeric: true });
  if (byText) return byText;
  return new Date(a.date || 0) - new Date(b.date || 0);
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

  const filter = { ...scopeFilter(scope), ...dateRange(sp, 'date') };

  const rows = await Promise.all(DOC_TYPES.map(async ({ key, nature, Model }) => {
    const docs = await Model.find({ ...filter, invoiceNo: { $nin: ['', null] } })
      .select('invoiceNo date').lean();
    const sorted = docs.sort(compareNos);
    const fromNo = sorted.length ? sorted[0].invoiceNo : '';
    const toNo = sorted.length ? sorted[sorted.length - 1].invoiceNo : '';
    /* Total Number = Sr. No. To - Sr. No. From (+1, both ends counted):
       POS0001 .. POS0008 -> 8. Falls back to the count when a number has
       no running serial. */
    const fromSerial = serialOf(fromNo);
    const toSerial = serialOf(toNo);
    const totalNumber = Number.isFinite(fromSerial) && Number.isFinite(toSerial)
      ? toSerial - fromSerial + 1
      : sorted.length;
    return {
      _id: key,
      nature,
      fromNo,
      toNo,
      totalNumber,
      cancelled: 0,
    };
  }));

  return json({ rows });
}

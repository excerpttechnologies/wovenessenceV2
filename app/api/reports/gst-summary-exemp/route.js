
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

/* /api/reports/gst-summary-exemp - read-only. Feeds the EXEMP tab of
   /admin/reports/gst-summary (GSTR-1 "exemp" sheet: Summary For Nil rated,
   exempted and non GST outward supplies (8)).

   Four fixed rows (user, 10-12-2026): Inter-/Intra-State x registered /
   unregistered persons. Registered = the customer's Business Type is
   Registered; everyone else, walk-in included, is unregistered.
   Inter-State when the place of supply's state code differs from the selling
   location's; walk-in bills are intra-state.

   Columns, from POS bills:
     Nil Rated Supplies - lines billed at 0% GST (bill not marked exempted)
     Exempted           - every line of a bill whose `exempted` flag is YES
                          (the till saves NO today, so this is 0 for now)
     Non-GST supplies   - nothing in the POS marks a sale non-GST: 0
   Return lines count negative. */

const isRegistered = (contact) =>
  String(contact?.businessType || '').trim().toLowerCase() === 'registered';

const isYes = (value) => ['yes', 'y', 'true', '1'].includes(String(value || '').trim().toLowerCase());

/* state name -> GST state code */
const CODES = [...Array.from({ length: 38 }, (_, i) => String(i + 1).padStart(2, '0')), '97'];
const CODE_BY_STATE = new Map();
CODES.forEach((code) => {
  const name = stateFromGstin(code);
  if (name && !CODE_BY_STATE.has(name)) CODE_BY_STATE.set(name, code);
});
const codeFromState = (state) => CODE_BY_STATE.get(
  String(state || '').trim().toUpperCase().replace(/\s*&\s*/g, ' AND ').replace(/\s+/g, ' ')
) || '';

const ROWS = [
  { key: 'inter|reg', description: 'Inter-State supplies to registered persons' },
  { key: 'intra|reg', description: 'Intra-State supplies to registered persons' },
  { key: 'inter|unreg', description: 'Inter-State supplies to unregistered persons' },
  { key: 'intra|unreg', description: 'Intra-State supplies to unregistered persons' },
];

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
    .select('locationId customerId customerSnapshot exempted items').limit(10000).lean();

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

  const sums = new Map(ROWS.map((r) => [r.key, { nil: 0, exempted: 0, nonGst: 0 }]));
  bills.forEach((bill) => {
    const contact = bill.customerId
      ? customerById.get(String(bill.customerId)) || bill.customerSnapshot || null
      : null;
    const registered = isRegistered(contact);

    const loc = locationById.get(String(bill.locationId || ''));
    const sellerCode = stateCodeFromGstin(loc?.gstin) || codeFromState(loc?.state);
    const buyerCode = contact
      ? (registered ? stateCodeFromGstin(contact.gstNo || bill.customerSnapshot?.gstNo) : '')
        || codeFromState(contact.billingState || bill.customerSnapshot?.billingState)
      : '';
    const inter = Boolean(sellerCode && buyerCode && sellerCode !== buyerCode);
    const bucket = sums.get(`${inter ? 'inter' : 'intra'}|${registered ? 'reg' : 'unreg'}`);

    const exemptBill = isYes(bill.exempted);
    linesOf(bill).forEach((line) => {
      const amount = lineNet(line);
      if (exemptBill) bucket.exempted += amount;
      else if (num(line.gst) === 0) bucket.nil += amount;
    });
  });

  const rows = ROWS.map((r) => {
    const s = sums.get(r.key);
    return {
      _id: r.key,
      description: r.description,
      nilRated: r2(s.nil),
      exempted: r2(s.exempted),
      nonGst: r2(s.nonGst),
    };
  });

  const sum = (k) => r2(rows.reduce((t, r) => t + r[k], 0));
  return json({
    rows,
    totals: { nilRated: sum('nilRated'), exempted: sum('exempted'), nonGst: sum('nonGst') },
  });
}

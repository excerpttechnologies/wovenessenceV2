import dbConnect from '@/lib/db';
import SalesInvoice from '@/models/SalesInvoice';
import { requireSession } from '@/lib/session';
import { json } from '@/lib/reports';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import {
  authorizedReportRequest,
  billPipeline,
  customerInBusiness,
  customerLookup,
  formatCustomerDisplayName,
  locationNames,
} from '../shared';

const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

const parsePage = (sp) => {
  const page = Number(sp.get('page') || 1);
  const pageSize = Number(sp.get('pageSize') || 25);
  return Number.isInteger(page) && page > 0 && Number.isInteger(pageSize) && pageSize > 0
    ? { page, pageSize: Math.min(pageSize, 100) }
    : null;
};

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await authorizedReportRequest(session, sp, { requireCustomer: false });
  if (scope.error) return json({ error: scope.error, ...(scope.code ? { code: scope.code } : {}) }, scope.status);
  const paging = parsePage(sp);
  if (!paging) return json({ error: 'Invalid pagination values.' }, 400);

  const denied = await screenDenial({
    session,
    screen: SCREENS.CUSTOMER_REPORT,
    label: 'the customer report',
    action: PERM.READ,
    businessId: String(scope.businessId),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  try {
    if (scope.customerId) {
      const customer = await customerInBusiness(scope.customerId);
      if (!customer) return json({ error: 'Customer not found.' }, 404);
    }

    const exporting = sp.get('export') === '1';
    const offset = exporting ? 0 : (paging.page - 1) * paging.pageSize;
    const limit = exporting ? 10000 : paging.pageSize;
    const [result] = await SalesInvoice.aggregate([
      ...billPipeline(scope),
      {
        $facet: {
          records: [
            { $sort: { date: -1, _id: -1, source: 1 } },
            { $skip: offset },
            { $limit: limit },
          ],
          totals: [{
            $group: {
              _id: null,
              qty: { $sum: '$qty' },
              billValue: { $sum: '$billValue' },
              taxableValue: { $sum: '$taxableValue' },
              tax: { $sum: '$tax' },
              roundOff: { $sum: '$roundOff' },
              paid: { $sum: '$paid' },
              due: { $sum: '$due' },
            },
          }],
          count: [{ $count: 'totalRecords' }],
        },
      },
    ]);

    const records = result?.records || [];
    const [names, customers] = await Promise.all([
      locationNames(records),
      customerLookup(records),
    ]);
    const totalRecords = result?.count?.[0]?.totalRecords || 0;
    const totals = result?.totals?.[0] || {};
    return json({
      records: records.map((row) => {
        const cust = customers.get(String(row.customerId || ''));
        return {
          id: `${row.source}:${row._id}`,
          source: row.source === 'pos' ? 'POS' : 'Sales',
          customerId: row.customerId ? String(row.customerId) : '',
          customerName: cust ? formatCustomerDisplayName(cust) : 'Walk-in / Unassigned',
          customerMobile: cust?.billingMobile || '',
          location: names.get(String(row.locationId || '')) || '',
          invNo: row.invNo || '',
          date: row.date || null,
          qty: r2(row.qty),
          billValue: r2(row.billValue),
          taxableValue: r2(row.taxableValue),
          tax: r2(row.tax),
          roundOff: r2(row.roundOff),
          paid: r2(row.paid),
          due: r2(row.due),
        };
      }),
      totalRecords,
      totalPages: Math.max(1, Math.ceil(totalRecords / paging.pageSize)),
      page: paging.page,
      pageSize: paging.pageSize,
      totals: {
        qty: r2(totals.qty),
        billValue: r2(totals.billValue),
        taxableValue: r2(totals.taxableValue),
        tax: r2(totals.tax),
        roundOff: r2(totals.roundOff),
        paid: r2(totals.paid),
        due: r2(totals.due),
      },
    });
  } catch (error) {
    console.error('Customer bill report failed:', error);
    return json({ error: 'Unable to load customer bills.' }, 500);
  }
}

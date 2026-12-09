import dbConnect from '@/lib/db';
import SalesInvoice from '@/models/SalesInvoice';
import { requireSession } from '@/lib/session';
import { json } from '@/lib/reports';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { authorizedReportRequest, customerInBusiness, itemPipeline, locationNames } from '../shared';

const parsePage = (sp) => {
  const page = Number(sp.get('page') || 1);
  const pageSize = Number(sp.get('pageSize') || 15);
  return Number.isInteger(page) && page > 0 && Number.isInteger(pageSize) && pageSize > 0
    ? { page, pageSize: Math.min(pageSize, 50) }
    : null;
};

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await authorizedReportRequest(session, sp);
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
    const customer = await customerInBusiness(scope.customerId, scope.businessId);
    if (!customer) return json({ error: 'Customer not found.' }, 404);

    const exporting = sp.get('export') === '1';
    const offset = exporting ? 0 : (paging.page - 1) * paging.pageSize;
    const limit = exporting ? 10000 : paging.pageSize;
    const [result] = await SalesInvoice.aggregate([
      ...itemPipeline(scope),
      {
        $facet: {
          records: [
            { $sort: { date: -1, invNo: 1, _id: -1, lineIndex: 1 } },
            { $skip: offset },
            { $limit: limit },
          ],
          totals: [{
            $group: {
              _id: null,
              qty: { $sum: '$qty' },
              taxableValue: { $sum: '$taxableValue' },
              tax: { $sum: '$tax' },
              amount: { $sum: '$amount' },
            },
          }],
          count: [{ $count: 'totalRecords' }],
        },
      },
    ]);

    const records = result?.records || [];
    const names = await locationNames(records);
    const totalRecords = result?.count?.[0]?.totalRecords || 0;
    const totals = result?.totals?.[0] || {};
    return json({
      records: records.map((row) => ({
        id: `${row.source}:${row._id}:${row.lineIndex}`,
        location: names.get(String(row.locationId || '')) || '',
        invNo: row.invNo || '',
        date: row.date || null,
        itemCode: row.itemCode || '',
        itemName: row.itemName || '',
        qty: Number(row.qty) || 0,
        rate: Number(row.rate) || 0,
        taxableValue: Number(row.taxableValue) || 0,
        tax: Number(row.tax) || 0,
        amount: Number(row.amount) || 0,
      })),
      totalRecords,
      totalPages: Math.ceil(totalRecords / paging.pageSize),
      page: paging.page,
      pageSize: paging.pageSize,
      totals: {
        qty: Number(totals.qty) || 0,
        taxableValue: Number(totals.taxableValue) || 0,
        tax: Number(totals.tax) || 0,
        amount: Number(totals.amount) || 0,
      },
    });
  } catch (error) {
    console.error('Customer item report failed:', error);
    return json({ error: 'Unable to load customer items.' }, 500);
  }
}

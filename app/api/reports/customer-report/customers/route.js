import dbConnect from '@/lib/db';
import { Customer, globalContactBusinessFilter } from '@/lib/contacts';
import SalesInvoice from '@/models/SalesInvoice';
import { requireSession } from '@/lib/session';
import { json } from '@/lib/reports';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { escapeRegex } from '@/lib/validate';
import {
  authorizedReportRequest,
  billPipeline,
  formatCustomerDisplayName,
  locationNames,
  PosReturn,
  posReturnPipeline,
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
    const activityParam = sp.get('activity') || (sp.get('onlyWithSales') === '1' ? 'with_sales' : 'all');
    const activity = (Boolean(scope.billNo) || Boolean(scope.itemSearch)) ? 'with_sales' : activityParam;
    const exporting = sp.get('export') === '1';

    const customerFilter = {
      ...(globalContactBusinessFilter(scope.access) ? { businessId: globalContactBusinessFilter(scope.access) } : {}),
      contactKind: 'Customer',
    };
    if (scope.customerId) {
      customerFilter._id = scope.customerId;
    } else if (scope.q) {
      const rx = { $regex: escapeRegex(scope.q), $options: 'i' };
      customerFilter.$or = [
        { businessName: rx },
        { firstName: rx },
        { middleName: rx },
        { lastName: rx },
        { shortName: rx },
        { contactId: rx },
        { billingMobile: rx },
        { billingAlternateContactNumber: rx },
        { billingCity: rx },
        { billingState: rx },
        { gstNo: rx },
      ];
    }

    const includeReturns = !scope.billNo && !scope.itemSearch;

    const [billStats, returnStats, customerDocs] = await Promise.all([
      SalesInvoice.aggregate([
        ...billPipeline(scope),
        { $sort: { date: 1, _id: 1, source: 1 } },
        {
          $group: {
            _id: '$customerId',
            billCount: { $sum: 1 },
            qty: { $sum: { $ifNull: ['$qty', 0] } },
            billValue: { $sum: { $ifNull: ['$billValue', 0] } },
            taxableValue: { $sum: { $ifNull: ['$taxableValue', 0] } },
            tax: { $sum: { $ifNull: ['$tax', 0] } },
            roundOff: { $sum: { $ifNull: ['$roundOff', 0] } },
            paid: { $sum: { $ifNull: ['$paid', 0] } },
            due: { $sum: { $ifNull: ['$due', 0] } },
            first: { $first: { date: '$date', locationId: '$locationId' } },
            last: { $last: { date: '$date', locationId: '$locationId' } },
          },
        },
      ]),
      includeReturns
        ? PosReturn.aggregate([
          ...posReturnPipeline(scope),
          {
            $group: {
              _id: '$customerId',
              returnsCount: { $sum: 1 },
              returnsValue: { $sum: { $ifNull: ['$returnValue', 0] } },
              refundAmount: { $sum: { $ifNull: ['$refundAmount', 0] } },
            },
          },
        ])
        : Promise.resolve([]),
      Customer.find(customerFilter)
        .select('_id businessName shortName contactId prefix firstName middleName lastName billingMobile billingAlternateContactNumber billingEmail billingCity billingState gstNo status')
        .sort({ businessName: 1, firstName: 1, _id: 1 })
        .lean(),
    ]);

    const billMap = new Map();
    for (const row of billStats) {
      const key = row._id ? String(row._id) : '__walkin__';
      billMap.set(key, row);
    }

    const returnMap = new Map();
    for (const row of returnStats) {
      const key = row._id ? String(row._id) : '__walkin__';
      returnMap.set(key, row);
    }

    const locationRefs = [];
    for (const b of billStats) {
      if (b.first?.locationId) locationRefs.push({ locationId: b.first.locationId });
      if (b.last?.locationId) locationRefs.push({ locationId: b.last.locationId });
    }
    const locNames = await locationNames(locationRefs);

    const buildRow = (idKey, customer) => {
      const b = billMap.get(idKey) || {};
      const ret = returnMap.get(idKey) || {};
      const billValue = r2(b.billValue);
      const returnsValue = r2(ret.returnsValue);
      const netSales = r2(billValue - returnsValue);
      return {
        id: idKey === '__walkin__' ? '' : idKey,
        rowKey: idKey,
        isWalkIn: idKey === '__walkin__',
        customerName: customer ? formatCustomerDisplayName(customer) : 'Walk-in / Unassigned',
        code: customer?.shortName || '',
        contactId: customer?.contactId || '',
        mobile: customer?.billingMobile || '',
        altMobile: customer?.billingAlternateContactNumber || '',
        email: customer?.billingEmail || '',
        city: customer?.billingCity || '',
        state: customer?.billingState || '',
        gstin: customer?.gstNo || '',
        status: customer?.status || 'Active',
        firstSaleDate: b.first?.date || null,
        firstSaleLocation: locNames.get(String(b.first?.locationId || '')) || '',
        lastVisitDate: b.last?.date || null,
        lastVisitLocation: locNames.get(String(b.last?.locationId || '')) || '',
        billCount: Number(b.billCount) || 0,
        returnsCount: Number(ret.returnsCount) || 0,
        qty: r2(b.qty),
        billValue,
        taxableValue: r2(b.taxableValue),
        tax: r2(b.tax),
        roundOff: r2(b.roundOff),
        returnsValue,
        netSales,
        paid: r2(b.paid),
        due: r2(b.due),
      };
    };

    const rows = [];
    const seenKeys = new Set();

    for (const c of customerDocs) {
      const key = String(c._id);
      seenKeys.add(key);
      const row = buildRow(key, c);
      const hasActivity = row.billCount > 0 || row.returnsCount > 0;
      if (activity === 'with_sales' && !hasActivity) continue;
      if (activity === 'no_sales' && hasActivity) continue;
      rows.push(row);
    }

    // Include bills whose customerId is null (Walk-in) when not filtering by a specific customer/search
    if (!scope.customerId && !scope.q && activity !== 'no_sales' && (billMap.has('__walkin__') || returnMap.has('__walkin__'))) {
      const walkInRow = buildRow('__walkin__', null);
      if (activity !== 'with_sales' || walkInRow.billCount > 0 || walkInRow.returnsCount > 0) {
        rows.push(walkInRow);
      }
    }

    // Also include any orphaned customerIds present on invoices that weren't in customerDocs (if no search/customer filter)
    if (!scope.customerId && !scope.q) {
      const missingIds = [...billMap.keys()].filter((k) => k !== '__walkin__' && !seenKeys.has(k));
      if (missingIds.length) {
        const extraCustomers = await Customer.find({ _id: { $in: missingIds } })
          .select('_id businessName shortName contactId prefix firstName middleName lastName billingMobile billingAlternateContactNumber billingEmail billingCity billingState gstNo status')
          .lean();
        const extraMap = new Map(extraCustomers.map((c) => [String(c._id), c]));
        for (const idKey of missingIds) {
          rows.push(buildRow(idKey, extraMap.get(idKey) || null));
        }
      }
    }

    rows.sort((a, b) => {
      if (b.billValue !== a.billValue) return b.billValue - a.billValue;
      return a.customerName.localeCompare(b.customerName);
    });

    const totals = rows.reduce(
      (acc, row) => ({
        customers: acc.customers + 1,
        activeCustomers: acc.activeCustomers + (row.billCount > 0 || row.returnsCount > 0 ? 1 : 0),
        billCount: acc.billCount + row.billCount,
        returnsCount: acc.returnsCount + row.returnsCount,
        qty: r2(acc.qty + row.qty),
        billValue: r2(acc.billValue + row.billValue),
        taxableValue: r2(acc.taxableValue + row.taxableValue),
        tax: r2(acc.tax + row.tax),
        roundOff: r2(acc.roundOff + row.roundOff),
        returnsValue: r2(acc.returnsValue + row.returnsValue),
        netSales: r2(acc.netSales + row.netSales),
        paid: r2(acc.paid + row.paid),
        due: r2(acc.due + row.due),
      }),
      {
        customers: 0,
        activeCustomers: 0,
        billCount: 0,
        returnsCount: 0,
        qty: 0,
        billValue: 0,
        taxableValue: 0,
        tax: 0,
        roundOff: 0,
        returnsValue: 0,
        netSales: 0,
        paid: 0,
        due: 0,
      }
    );

    const totalRecords = rows.length;
    const totalPages = Math.max(1, Math.ceil(totalRecords / paging.pageSize));
    const pagedRows = exporting
      ? rows.slice(0, 10000)
      : rows.slice((paging.page - 1) * paging.pageSize, paging.page * paging.pageSize);

    return json({
      records: pagedRows,
      totalRecords,
      totalPages,
      page: paging.page,
      pageSize: paging.pageSize,
      totals,
    });
  } catch (error) {
    console.error('All customers report failed:', error);
    return json({ error: 'Unable to load customer details report.' }, 500);
  }
}

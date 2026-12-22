import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { json } from '@/lib/reports';
import SalesInvoice from '@/models/SalesInvoice';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import {
  authorizedReportRequest,
  billPipeline,
  customerInBusiness,
  formatCustomerDisplayName,
  locationNames,
  PosReturn,
  posReturnPipeline,
} from '../shared';

const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await authorizedReportRequest(session, sp, { requireCustomer: true });
  if (scope.error) return json({ error: scope.error, ...(scope.code ? { code: scope.code } : {}) }, scope.status);

  const denied = await screenDenial({
    session,
    screen: SCREENS.CUSTOMER_REPORT,
    label: 'the customer report',
    action: PERM.READ,
    businessId: String(scope.businessId),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  try {
    const customer = await customerInBusiness(scope.customerId);
    if (!customer) return json({ error: 'Customer not found.' }, 404);

    const includeReturns = !scope.billNo && !scope.itemSearch;
    const tillDateScope = {
      ...scope,
      locationFilter: null,
      locationId: null,
      finYear: '',
      billNo: '',
      itemSearch: '',
    };

    const [[periodResult], [tillDateResult], [periodReturnResult]] = await Promise.all([
      SalesInvoice.aggregate([
        ...billPipeline(scope),
        { $sort: { date: 1, _id: 1, source: 1 } },
        {
          $group: {
            _id: null,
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
      SalesInvoice.aggregate([
        ...billPipeline(tillDateScope, { ignoreDate: true }),
        { $sort: { date: 1, _id: 1, source: 1 } },
        {
          $group: {
            _id: null,
            billCount: { $sum: 1 },
            first: { $first: { date: '$date', locationId: '$locationId' } },
            last: { $last: { date: '$date', locationId: '$locationId' } },
            totalSaleTillDate: { $sum: { $ifNull: ['$billValue', 0] } },
          },
        },
      ]),
      includeReturns
        ? PosReturn.aggregate([
          ...posReturnPipeline(scope),
          {
            $group: {
              _id: null,
              returnsCount: { $sum: 1 },
              returnsValue: { $sum: { $ifNull: ['$returnValue', 0] } },
            },
          },
        ])
        : Promise.resolve([]),
    ]);

    const points = [
      tillDateResult?.first,
      tillDateResult?.last,
      periodResult?.first,
      periodResult?.last,
    ].filter(Boolean);
    const names = await locationNames(points);

    const address = [
      customer.billingAddressLine1,
      customer.billingAddressLine2,
      customer.billingCity,
      customer.billingState,
      customer.billingZipCode,
    ].filter(Boolean).join(', ');

    const periodBillValue = r2(periodResult?.billValue);
    const periodReturnsValue = r2(periodReturnResult?.returnsValue);

    return json({
      id: String(customer._id),
      customerName: formatCustomerDisplayName(customer),
      code: customer.shortName || '',
      mobile: customer.billingMobile || '',
      altMobile: customer.billingAlternateContactNumber || '',
      email: customer.billingEmail || '',
      contactId: customer.contactId || '',
      city: customer.billingCity || '',
      state: customer.billingState || '',
      address,
      gstin: customer.gstNo || '',
      status: customer.status || 'Active',
      firstSaleDate: tillDateResult?.first?.date || null,
      firstSaleLocation: names.get(String(tillDateResult?.first?.locationId || '')) || '',
      lastVisitDate: tillDateResult?.last?.date || null,
      lastVisitLocation: names.get(String(tillDateResult?.last?.locationId || '')) || '',
      totalSaleTillDate: r2(tillDateResult?.totalSaleTillDate),
      totalBillsTillDate: Number(tillDateResult?.billCount) || 0,
      periodBills: Number(periodResult?.billCount) || 0,
      periodReturnsCount: Number(periodReturnResult?.returnsCount) || 0,
      periodQty: r2(periodResult?.qty),
      periodBillValue,
      periodTaxableValue: r2(periodResult?.taxableValue),
      periodTax: r2(periodResult?.tax),
      periodRoundOff: r2(periodResult?.roundOff),
      periodReturnsValue,
      periodNetSales: r2(periodBillValue - periodReturnsValue),
      periodPaid: r2(periodResult?.paid),
      periodDue: r2(periodResult?.due),
    });
  } catch (error) {
    console.error('Customer report summary failed:', error);
    return json({ error: 'Unable to load customer summary.' }, 500);
  }
}

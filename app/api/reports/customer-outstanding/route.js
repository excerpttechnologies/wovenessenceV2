import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import CityGroup from '@/models/CityGroup';
import { Customer } from '@/lib/contacts';
import { escapeRegex } from '@/lib/validate';
import {
  json, num, r2, requireReportScope, scopeFilter, pageOf,
} from '@/lib/reports';
import { parseIstDate, excludedDocument } from '@/app/api/reports/customer-report/shared';

const s = (v) => String(v ?? '').trim();
const oid = (v) => (v && isValidObjectId(String(v)) ? new Types.ObjectId(String(v)) : null);

function istExprRange(from, to) {
  const conditions = [];
  const docDate = { $ifNull: ['$date', '$createdAt'] };
  if (from) {
    const start = parseIstDate(from, false) || new Date(from);
    conditions.push({ $gte: [docDate, start] });
  }
  if (to) {
    const end = parseIstDate(to, true) || new Date(to + 'T23:59:59.999');
    conditions.push({ $lte: [docDate, end] });
  }
  return conditions.length ? { $expr: { $and: conditions } } : {};
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await requireReportScope(session, sp, { asObjectId: true, allowAllLocations: true });
  if (!scope.ok) return scope.response;
  const denied = await screenDenial({
    session,
    screen: SCREENS.CUSTOMER_OUTSTANDING,
    action: PERM.READ,
    businessId: scope.businessId,
    label: 'the customer outstanding report',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { page, perPage } = pageOf(sp);
  const tab = sp.get('tab') === 'detailed' ? 'detailed' : 'summary';

  const from = s(sp.get('fromDate'));
  const to = s(sp.get('toDate'));
  if ((from && Number.isNaN(new Date(from).getTime())) || (to && Number.isNaN(new Date(to).getTime()))) {
    return json({ error: 'Enter valid From and To dates.' }, 422);
  }
  if (from && to && new Date(from) > new Date(to)) {
    return json({ error: 'Date From cannot be after Date To.' }, 422);
  }

  const many = (key) => String(sp.get(key) || '').split(',').map((v) => v.trim()).filter(Boolean);
  const base = scopeFilter(scope);
  const custPicks = many('customerId').filter((v) => isValidObjectId(v)).map((v) => oid(v)).filter(Boolean);
  const city = s(sp.get('city'));
  const cityGroupIds = many('cityGroupId').filter((v) => isValidObjectId(v));
  const billNo = s(sp.get('billNo'));
  const balanceStatus = s(sp.get('balanceStatus')).toLowerCase();

  const aggBase = { ...excludedDocument };
  if (scope.businessFilter) aggBase.businessId = scope.businessFilter;
  if (scope.locationFilter) aggBase.locationId = scope.locationFilter;
  if (base.finYear && (from || to)) aggBase.finYear = base.finYear;

  if (custPicks.length || city || cityGroupIds.length) {
    const cFilter = { contactKind: 'Customer' };
    if (custPicks.length) cFilter._id = { $in: custPicks };

    let cities = city ? [city] : [];
    if (cityGroupIds.length) {
      const groups = await CityGroup.find({ _id: { $in: cityGroupIds } }).select('cities').lean();
      cities = [...new Set([...cities, ...groups.flatMap((g) => (Array.isArray(g.cities) ? g.cities : []))].map(s).filter(Boolean))];
    }
    if (city || cityGroupIds.length) {
      if (!cities.length) {
        return json({
          tiles: { totalCustomers: 0, outstandingInvoice: 0, outstandingReturn: 0, grandTotalDue: 0 },
          sections: [{ key: tab, rows: [], count: 0, totals: {} }],
          total: 0, pages: 1, page, perPage,
          note: 'No customer matches those filters.',
        });
      }
      const rxs = cities.map((c) => new RegExp('^\\s*' + escapeRegex(c) + '\\s*$', 'i'));
      cFilter.$or = [{ billingCity: { $in: rxs } }, { shippingCity: { $in: rxs } }];
    }

    const matchedIds = (city || cityGroupIds.length)
      ? await Customer.distinct('_id', cFilter)
      : custPicks;

    if (!matchedIds.length) {
      return json({
        tiles: { totalCustomers: 0, outstandingInvoice: 0, outstandingReturn: 0, grandTotalDue: 0 },
        sections: [{ key: tab, rows: [], count: 0, totals: {} }],
        total: 0, pages: 1, page, perPage,
        note: 'No customer matches those filters.',
      });
    }
    aggBase.customerId = matchedIds.length === 1 ? matchedIds[0] : { $in: matchedIds.map((v) => oid(v) || v) };
  }

  const dateMatch = istExprRange(from, to);
  const billNoMatch = billNo ? { invoiceNo: { $regex: escapeRegex(billNo), $options: 'i' } } : {};
  const billMatch = { ...aggBase, ...dateMatch, ...billNoMatch };
  const returnMatch = { ...aggBase, ...dateMatch, ...billNoMatch };

  const invoiceDueExpr = {
    $ifNull: [
      '$sellDue',
      {
        $max: [
          0,
          {
            $subtract: [
              { $ifNull: ['$totalAmount', 0] },
              {
                $add: [
                  { $ifNull: ['$paid', 0] },
                  { $ifNull: ['$loyaltyAmount', 0] },
                  { $ifNull: ['$exchangeCreditAmount', 0] },
                ],
              },
            ],
          },
        ],
      },
    ],
  };

  const documentStages = [
    {
      $project: {
        customerId: 1,
        docType: { $literal: 'POS Invoice' },
        docNo: { $ifNull: ['$invoiceNo', ''] },
        date: { $ifNull: ['$date', '$createdAt'] },
        amount: { $ifNull: ['$totalAmount', 0] },
        paid: { $ifNull: ['$paid', 0] },
        due: invoiceDueExpr,
      },
    },
    {
      $unionWith: {
        coll: PosReturn.collection.name,
        pipeline: [
          { $match: returnMatch },
          {
            $project: {
              customerId: 1,
              docType: { $literal: 'POS Return' },
              docNo: { $ifNull: ['$invoiceNo', ''] },
              date: { $ifNull: ['$date', '$createdAt'] },
              amount: { $multiply: [{ $ifNull: ['$totalAmount', 0] }, -1] },
              paid: { $multiply: [{ $ifNull: ['$refundAmount', 0] }, -1] },
              due: { $multiply: [{ $ifNull: ['$totalAmount', 0] }, -1] },
            },
          },
        ],
      },
    },
  ];

  const exporting = sp.get('export') === '1';
  const EXPORT_CAP = 20000;
  const skip = exporting ? 0 : (page - 1) * perPage;
  const detailLimit = exporting ? EXPORT_CAP : perPage;
  const dueStage = balanceStatus === 'due'
    ? [{ $match: { due: { $gt: 0 } } }]
    : balanceStatus === 'settled'
      ? [{ $match: { due: 0 } }]
      : balanceStatus === 'credit'
        ? [{ $match: { due: { $lt: 0 } } }]
        : [];

  const [summaryRaw, detailFacet] = await Promise.all([
    PosInvoice.aggregate([
      { $match: billMatch },
      ...documentStages,
      {
        $group: {
          _id: '$customerId',
          billAmount: { $sum: { $cond: [{ $eq: ['$docType', 'POS Invoice'] }, '$amount', 0] } },
          paidAmount: { $sum: { $cond: [{ $eq: ['$docType', 'POS Invoice'] }, '$paid', 0] } },
          invoice: {
            $sum: { $cond: [{ $eq: ['$docType', 'POS Invoice'] }, '$due', 0] },
          },
          returned: {
            $sum: {
              $cond: [
                { $eq: ['$docType', 'POS Return'] },
                { $multiply: ['$due', -1] },
                0,
              ],
            },
          },
          due: { $sum: '$due' },
          documents: { $sum: 1 },
        },
      },
      ...dueStage,
      { $sort: { due: -1, billAmount: -1, _id: 1 } },
    ]).allowDiskUse(true),

    tab === 'detailed'
      ? PosInvoice.aggregate([
        { $match: billMatch },
        ...documentStages,
        ...dueStage,
        {
          $facet: {
            rows: [
              { $sort: { date: -1, _id: -1 } },
              { $skip: skip },
              { $limit: detailLimit },
            ],
            totals: [{
              $group: {
                _id: null,
                amount: { $sum: '$amount' },
                paid: { $sum: '$paid' },
                balance: { $sum: '$due' },
                count: { $sum: 1 },
              },
            }],
          },
        },
      ]).allowDiskUse(true)
      : Promise.resolve([]),
  ]);

  const totalDocuments = summaryRaw.reduce((a, r) => a + num(r.documents), 0);

  const summary = summaryRaw.map((r) => ({
    _id: r._id ? String(r._id) : '(walk-in)',
    customerId: r._id ? String(r._id) : '',
    billAmount: r2(r.billAmount),
    paidAmount: r2(r.paidAmount),
    outstandingInvoice: r2(r.invoice),
    outstandingReturn: r2(r.returned),
    totalDue: r2(r.due),
    documents: num(r.documents),
  }));

  const totalOf = (k) => r2(summary.reduce((a, r) => a + num(r[k]), 0));
  const totals = {
    billAmount: totalOf('billAmount'),
    paidAmount: totalOf('paidAmount'),
    outstandingInvoice: totalOf('outstandingInvoice'),
    outstandingReturn: totalOf('outstandingReturn'),
    totalDue: totalOf('totalDue'),
  };
  const tiles = {
    totalCustomers: summary.length,
    outstandingInvoice: totals.outstandingInvoice,
    outstandingReturn: totals.outstandingReturn,
    grandTotalDue: totals.totalDue,
  };

  const nameIn = async (ids) => {
    const list = [...new Set(ids.filter((v) => v && isValidObjectId(v)).map(String))];
    if (!list.length) return new Map();
    const docs = await Customer.find({ _id: { $in: list } })
      .select('businessName firstName middleName lastName prefix').lean();
    return new Map(docs.map((c) => [String(c._id), c]));
  };

  const label = (byId, id) => {
    const c = byId.get(String(id));
    if (!c) return '(walk-in)';
    if (c.businessName) return c.businessName;
    const full = [c.prefix, c.firstName, c.middleName, c.lastName].filter(Boolean).join(' ').trim();
    return full || '(walk-in)';
  };

  /* -------------------------------------------------------- detailed --- */
  if (tab === 'detailed') {
    const facetResult = detailFacet?.[0] || {};
    const detailRaw = facetResult.rows || [];
    const detailTotals = facetResult.totals?.[0] || {};
    const detailCount = num(detailTotals.count) || detailRaw.length;
    const byId = await nameIn(detailRaw.map((r) => r.customerId));
    const rows = detailRaw.map((r) => ({
      _id: String(r._id),
      customerId: String(r.customerId || ''),
      customer: label(byId, r.customerId),
      docType: r.docType,
      docNo: s(r.docNo),
      date: r.date || null,
      amount: r2(r.amount),
      paid: r2(r.paid),
      balance: r2(r.due),
    }));

    return json({
      tiles,
      sections: [{
        key: 'detailed',
        rows,
        count: detailCount,
        totals: {
          amount: r2(detailTotals.amount),
          paid: r2(detailTotals.paid),
          balance: r2(detailTotals.balance),
        },
      }],
      total: detailCount,
      pages: Math.max(1, Math.ceil(detailCount / perPage)),
      page,
      perPage,
      ...(tiles.grandTotalDue === 0
        ? {
          note: detailCount === 0
            ? 'No till bills or POS returns in this period for these filters.'
            : `All ${detailCount} till bill(s) in this period are fully paid - there is nothing outstanding.`,
        }
        : {}),
    });
  }

  /* --------------------------------------------------------- summary --- */
  const pageRows = exporting ? summary.slice(0, EXPORT_CAP) : summary.slice(skip, skip + perPage);
  const byId = await nameIn(pageRows.map((r) => r.customerId));

  return json({
    tiles,
    sections: [{
      key: 'summary',
      rows: pageRows.map((r) => ({ ...r, customer: label(byId, r.customerId) })),
      count: summary.length,
      totals,
    }],
    total: summary.length,
    pages: Math.max(1, Math.ceil(summary.length / perPage)),
    page,
    perPage,
    ...(summary.length === 0
      ? {
        note: totalDocuments === 0
          ? 'No till bills or POS returns in this period for these filters.'
          : `All ${totalDocuments} till bill(s) in this period are fully paid - there is nothing outstanding.`,
      }
      : {}),
  });
}

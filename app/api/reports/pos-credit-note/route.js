import { isCashierRole } from '@/lib/roles';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import PosReturn from '@/models/PosReturn';
// import CompanyLocation from '@/models/CompanyLocation';
// import {
//   json, r2, scopeOf, scopeFilter, dateRange, pageOf, paged,
// } from '@/lib/reports';

// /* /api/reports/pos-credit-note - read-only.

//    Credit notes raised against POS bills. One row per PosReturn.

//    The lightest report in the module: PosReturn already stores everything the
//    four columns need, so nothing is derived. Dates are optional here, matching
//    the deployed screen - it opens on the whole financial year rather than a
//    month.

//    It reports nothing today only because the POS till never posts, so no
//    PosReturn is ever created. The deployed screen shows "No Data.." for the
//    same reason. */

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const sp = new URL(req.url).searchParams;
//   await dbConnect();

//   const scope = scopeOf(sp);
//   const { page, perPage } = pageOf(sp);

//   const returns = await PosReturn.find({
//     ...scopeFilter(scope),
//     ...dateRange(sp, 'date'),
//   }).sort({ date: -1 }).limit(5000).lean();

//   const locIds = [...new Set(returns.map((r) => r.locationId).filter(Boolean).map(String))];
//   const locs = locIds.length
//     ? await CompanyLocation.find({ _id: { $in: locIds } }).select('name').lean()
//     : [];
//   const locName = new Map(locs.map((l) => [String(l._id), l.name || '']));

//   const rows = returns.map((r) => ({
//     _id: String(r._id),
//     location: locName.get(String(r.locationId)) || '',
//     creditNo: r.invoiceNo || '',
//     date: r.date || r.createdAt || null,
//     finalTotal: r2(r.totalAmount),
//   }));

//   const p = paged(rows, page, perPage);

//   return json({
//     tiles: {},
//     sections: [{
//       rows: p.rows,
//       count: p.total,
//       totals: { finalTotal: r2(rows.reduce((a, r) => a + r.finalTotal, 0)) },
//     }],
//     total: p.total,
//     pages: p.pages,
//     page,
//     perPage,
//   });
// }





	 import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { cashierHistoryOwnershipFilter, posHistoryDateBounds } from '@/lib/posHistory';
import PosReturn from '@/models/PosReturn';
import CompanyLocation from '@/models/CompanyLocation';
import { escapeRegex } from '@/lib/validate';
import {
  json, r2, requireReportScope, scopeFilter, pageOf, paged,
} from '@/lib/reports';

/* /api/reports/pos-credit-note - read-only.

   Credit notes raised against POS bills. One row per PosReturn.

   The lightest report in the module: PosReturn already stores everything the
   four columns need, so nothing is derived. Dates are optional here, matching
   the deployed screen - it opens on the whole financial year rather than a
   month.

   Returns with a missing legacy date are matched using their creation date. */

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await requireReportScope(session, sp);
  if (!scope.ok) return scope.response;
  const denied = await screenDenial({ session, screen: SCREENS.POS_CREDIT_NOTE, action: PERM.READ, businessId: scope.businessId, label: 'the POS credit note report' });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);
  if (sp.get('export') === '1' && isCashierRole(session.role)
    && await screenDenial({ session, screen: SCREENS.POS_CREDIT_NOTE, action: PERM.DOWNLOAD, businessId: scope.businessId })) {
    return json({ error: 'Export is outside Cashier permissions.' }, 403);
  }
  const { page, perPage } = pageOf(sp);

  const returnScope = scopeFilter(scope);
  if (scope.access?.unrestricted && !sp.get('locationId')) {
    delete returnScope.locationId;
  }
  const filter = {
    ...returnScope,
    ...cashierHistoryOwnershipFilter(session, 'processedByUserId'),
  };
  const locationId = sp.get('locationId');
  if (locationId && isValidObjectId(locationId)) filter.locationId = locationId;
  const customerId = String(sp.get('customerId') || '').trim();
  if (customerId && isValidObjectId(customerId)) filter.customerId = customerId;
  const creditNo = String(sp.get('creditNo') || '').trim();
  if (creditNo) filter.invoiceNo = { $regex: escapeRegex(creditNo), $options: 'i' };
  const refundMode = String(sp.get('refundMode') || '').trim();
  if (refundMode) filter.refundMode = { $regex: '^' + escapeRegex(refundMode) + '$', $options: 'i' };

  const from = String(sp.get('fromDate') || '').trim();
  const to = String(sp.get('toDate') || '').trim();
  if (from && to && !Number.isNaN(Date.parse(from)) && !Number.isNaN(Date.parse(to)) && new Date(from) > new Date(to)) {
    return json({ error: 'From Date cannot be after To Date.' }, 422);
  }

  if (from || to) {
    const dateFilter = posHistoryDateBounds(session, from, to, '23:59:59.999');
    filter.$or = [
      { date: dateFilter },
      {
        $and: [
          { $or: [{ date: null }, { date: { $exists: false } }] },
          { createdAt: dateFilter },
        ],
      },
    ];
  }

  const returns = await PosReturn.find(filter)
    .sort({ date: -1, createdAt: -1 })
    .limit(5000)
    .lean();

  const locIds = [...new Set(returns.map((r) => r.locationId).filter(Boolean).map(String))];
  const locs = locIds.length
    ? await CompanyLocation.find({ _id: { $in: locIds } }).select('name').lean()
    : [];
  const locName = new Map(locs.map((l) => [String(l._id), l.name || '']));

  const rows = returns.map((r) => ({
    _id: String(r._id),
    location: locName.get(String(r.locationId)) || '',
    creditNo: r.invoiceNo || '',
    date: r.date || r.createdAt || null,
    finalTotal: r2(r.totalAmount),
  }));

  const exporting = sp.get('export') === '1';
  const p = exporting ? { rows: rows.slice(0, 20000), total: rows.length, pages: 1 } : paged(rows, page, perPage);

  return json({
    tiles: {},
    sections: [{
      rows: p.rows,
      count: p.total,
      totals: { finalTotal: r2(rows.reduce((a, r) => a + r.finalTotal, 0)) },
    }],
    total: p.total,
    pages: p.pages,
    page,
    perPage,
  });
}

import { cashierPosDocument } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import PosReturn from '@/models/PosReturn';
import { activePosTransaction, validPosRequestId } from '@/lib/posFinancials';
import PosInvoice from '@/models/PosInvoice';
import { requireSession } from '@/lib/session';
import { resolveRefLabels } from '@/lib/refLabels';
import { handler } from '@/lib/apiError';
import { requirePermission, PERMISSIONS } from '@/lib/rbac';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { InventoryError, withTransaction } from '@/lib/inventory';
import { parseRequestedReturnItems, executePosReturnInTransaction } from '@/lib/posReturn';
import { sortedPage } from '@/lib/listSort';
import { resolveAuthorizedScope, scopeErrorResponse, assertDocumentLocationAccess } from '@/lib/locationAccess';
import { originalPosInvoiceFilter } from '@/lib/posReturnScope';
import { cashierHistoryOwnershipFilter, cashierHistoryReturnOwnershipFilter, posHistoryDateBounds, posHistoryInvoiceSearch } from '@/lib/posHistory';

const POS_RETURN = { screen: SCREENS.POS_RETURN, label: 'POS returns' };

/* /api/sell-pos-return - list + create. */

const json = (d, s = 200) => Response.json(d, { status: s });
const PER_PAGE = 10;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(500, Number(sp.get('perPage') || PER_PAGE));

  /* Only refuses when this role has a saved permission matrix that
     withholds it - see lib/screenPermission.js. */
  const denied = await screenDenial({
    session, ...POS_RETURN, action: PERM.READ, businessId: scope.businessId || sp.get('business'),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const ownerFilter = cashierHistoryOwnershipFilter(session, 'processedByUserId');
  const filter = {
    ...(await cashierHistoryReturnOwnershipFilter(session, ownerFilter)),
  };
  if (scope.businessFilter) filter.businessId = scope.businessFilter;
  if (scope.locationFilter) filter.locationId = scope.locationFilter;
  const y = sp.get('finYear'); if (y) filter.finYear = y;

  /* Date range — mirrors the pattern in /api/sell-pos. Falls back to
     createdAt when date is null so legacy returns are not silently excluded. */
  const from = sp.get('startDate');
  const to = sp.get('endDate');
  if (from || to) {
    const dateFilter = posHistoryDateBounds(session, from, to);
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


  const invoiceSearch = posHistoryInvoiceSearch(sp);
  if (invoiceSearch.length) filter.$and = invoiceSearch;

  const total = await PosReturn.countDocuments(filter);
  /* column-header sort (lib/listSort.js); without ?sortBy= the query
     below runs exactly as before */
  const rows = (await sortedPage(PosReturn, filter, sp, {
    page,
    perPage,
    keys: ['date', 'invoiceNo', 'parentInvoice', 'paymentStatus', 'returnedCount', 'totalAmount', 'refundAmount', 'reason', 'processedBy'],
    refs: ['customerId', 'locationId'],
  })) ?? await PosReturn.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)
    .lean();

  const cashier = isCashierRole(session.role);
  const responseRows = rows.map(r => ({ ...(cashier ? cashierPosDocument(r) : r), _id: String(r._id) }));
  return json({
    rows: responseRows,
    labels: await resolveRefLabels(responseRows),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    perPage,
  });
}

/* POST /api/sell-pos-return
   { business, location, finYear, data: { parentInvoiceId, barcodes[], reason,
     notes, refundMode } }

   The customer return / refund flow, which was previously a stub that wrote
   whatever it was handed and touched neither stock nor the original sale.

   What it now enforces, in this order:

     1. the original invoice exists and belongs to this business
     2. every barcode being returned was sold ON THAT INVOICE
     3. none of them has already been credited on an earlier return
     4. the refund cannot exceed what was actually charged for those lines

   Rules 2 and 3 together are what make "more quantity returned than was
   sold" and "the same unit refunded twice" impossible - and because a line
   IS a barcode, the check is exact rather than a running quantity total that
   can be argued with.

   The units go back into sellable stock in the same transaction as the credit
   note, so a refund can never leave stock unaccounted for. */
export const POST = handler(async (req) => {
  const body = await req.json().catch(() => ({}));
  const data = body?.data || {};
  const session = await requirePermission(PERMISSIONS.POS_RETURN, { locationId: body.location || data.locationId || null });
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location || data.locationId,
  });
  if (!scope.ok) return scopeErrorResponse(scope);
  if (!scope.access.unrestricted && !scope.locationId) {
    return json({ error: 'Please select an authorized location.', code: 'LOCATION_REQUIRED' }, 422);
  }

  /* Ahead of every field check below, so a refused refund comes back as 403
     "not allowed" rather than 422 "pick an invoice first". */
  const denied = await screenDenial({
    session, ...POS_RETURN, action: PERM.CREATE, businessId: scope.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const businessId = scope.businessId || (isValidObjectId(body.business) ? body.business : null);
  const locationId = scope.locationId || (isValidObjectId(body.location) ? body.location : null);

  const parentId = data.parentInvoiceId;
  if (!isValidObjectId(parentId)) {
    return json({ errors: { parentInvoiceId: 'Choose the invoice being returned against.' } }, 422);
  }

  const requestedItems = parseRequestedReturnItems(data);
  if (!requestedItems.length) {
    return json({ errors: { barcodes: 'Scan or select the items being returned.' } }, 422);
  }

  const reason = String(data.reason || '').trim();
  if (!reason) return json({ errors: { reason: 'Give a reason for the return.' } }, 422);

  const invoice = await PosInvoice.findOne({
    _id: parentId,
    ...(isCashierRole(session.role) ? originalPosInvoiceFilter(scope) : activePosTransaction),
  }).lean();
  if (!invoice) return json({ errors: { parentInvoiceId: 'That invoice is unavailable for return at the selected location.' } }, 422);
  const invDenied = await assertDocumentLocationAccess(session, invoice);
  if (invDenied) return invDenied;
  if (businessId && String(invoice.businessId) !== String(businessId)) {
    return json({ errors: { parentInvoiceId: 'That invoice belongs to a different business.' } }, 422);
  }

  const returnRequestId = validPosRequestId(data.returnRequestId) ? data.returnRequestId : undefined;
  const created = await withTransaction(async (dbSession) => {
    if (!dbSession) throw new InventoryError('TRANSACTION_REQUIRED', 'POS returns are temporarily unavailable.', { status: 503 });
    if (returnRequestId) {
      const prior = await PosReturn.findOne({
        returnRequestId, parentInvoiceId: invoice._id, processedByUserId: session.id,
        businessId: businessId || invoice.businessId, locationId: locationId || invoice.locationId,
        ...activePosTransaction,
      }).session(dbSession).lean();
      if (prior) return prior;
    }
    return executePosReturnInTransaction({
      dbSession,
      invoice,
      requestedItems,
      businessId: businessId || invoice.businessId,
      locationId: locationId || invoice.locationId,
      stockPointId: data.stockPointId || (String(locationId || invoice.locationId) === String(invoice.locationId) ? invoice.stockPointId : null) || null,
      finYear: body.finYear || invoice.finYear || '',
      date: data.date || null,
      reason,
      notes: String(data.notes || ''),
      refundMode: String(data.refundMode || 'Cash'),
      refundAmount: data.refundAmount,
      refundPayments: data.refundPayments,
      returnRequestId,
      customerName: data.customerName || '',
      processedBy: session.name || session.email || '',
      user: session,
    });
  });

  return json({
    ok: true,
    id: String(created._id),
    invoiceNo: created.invoiceNo,
    refundAmount: created.refundAmount,
    customerCreditAmount: created.customerCreditAmount,
    totalAmount: created.totalAmount,
    returnedCount: created.returnedCount,
    returnedQty: created.returnedQty,
    paymentStatus: created.paymentStatus,
    loyaltyPointsReturned: created.loyaltyPointsReturned || 0,
    loyaltyPointsRestored: created.loyaltyPointsRestored || 0,
    loyaltySchemeName: created.loyaltySchemeName || '',
  }, 201);
});

import { cashierBarcode } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import PosCounter from '@/models/PosCounter';
import { requireSession } from '@/lib/session';
import { escapeRegex } from '@/lib/validate';
import { barcodeCandidates, lineBarcodeSpellings } from '@/lib/inventory';
import { openSaleQtyForBarcode } from '@/lib/posReturn';
import { barcodeKey } from '@/lib/barcodeValue';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { originalPosInvoiceFilter, originalPosInvoiceSearch } from '@/lib/posReturnScope';
import { can, PERMISSIONS } from '@/lib/rbac';
import { activePosTransaction, proratedReturnValue } from '@/lib/posFinancials';

const POS = { screen: SCREENS.POS, label: 'POS bills' };

/* /api/sell-pos/recent?code=<barcode|item code|invoice number>&business=&location=

   The past sales that contain a given piece, newest first. The till uses it in
   exchange mode: the operator scans what the customer is handing back and
   picks which sale it came from, instead of having to know the invoice number.

   Matched on barcodeNo OR itemCode because both are on the line and the
   operator may have either in hand - a label that still scans, or a code read
   off the garment. Matching is exact but case-insensitive; a partial match
   would pull in unrelated items whose code merely starts the same. */

const json = (d, s = 200) => Response.json(d, {
  status: s,
  headers: { 'Cache-Control': 'no-store' },
});

const LIMIT = 20;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  const code = (sp.get('code') || '').trim();
  const invoiceId = sp.get('invoiceId');
  const cashier = isCashierRole(session.role);
  const search = originalPosInvoiceSearch(sp);

  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
    requireLocation: cashier,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  if ((!code && !Object.keys(search).length) || (invoiceId && !isValidObjectId(invoiceId))) return json({ rows: [] });

  /* Read OR create, not read alone: this is the till's exchange lookup, used
     while a sale is being rung up. A role allowed to bill but not to browse
     the day's sales would otherwise be unable to take a return against the
     bill it is allowed to raise. */
  let gate = await screenDenial({
    session, ...POS, action: PERM.READ, businessId: scope.businessId || sp.get('business'),
  });
  if (gate) {
    gate = await screenDenial({
      session, ...POS, action: PERM.CREATE, businessId: scope.businessId || sp.get('business'),
    });
  }
  if (gate) return json({ error: gate.message, code: gate.code }, 403);

  const b = scope.businessId || sp.get('business');
  const returnDenied = await screenDenial({
    session, screen: SCREENS.POS_RETURN, action: PERM.CREATE, businessId: b, label: 'POS returns',
  });
  if (returnDenied || !can(session, PERMISSIONS.POS_RETURN)) {
    return json({ error: returnDenied?.message || 'You do not have permission to process POS exchanges.', code: returnDenied?.code || 'FORBIDDEN' }, 403);
  }

  /* The line stores the unit's own number; the label in hand may carry its
     composed value or its old barcode. So the code is resolved to the units
     it may mean first, and the lines are matched on every exact spelling of
     the code and of those units' values - as well as, as before, on the code
     itself ignoring case. */
  const candidates = code ? await barcodeCandidates([code], { businessId: b && isValidObjectId(b) ? b : null }) : [];
  const exact = { $regex: '^' + escapeRegex(code) + '$', $options: 'i' };
  const historyScope = {
    ...originalPosInvoiceFilter(scope),
    ...search,
    ...(invoiceId ? { _id: invoiceId } : {}),
  };
  const filter = {
    ...historyScope,
    items: {
      $elemMatch: {
        isReturn: { $ne: true },
        $or: [
          { barcodeNo: { $in: lineBarcodeSpellings([code], candidates) } },
          { barcodeNo: exact },
          { itemCode: exact },
        ],
      },
    },
  };

  const findInvoices = (query) => PosInvoice.find(query)
    .sort({ date: -1, createdAt: -1 })
    .limit(LIMIT)
    .lean();
  const itemMatches = code ? await findInvoices(filter) : [];
  const byInvoiceNumber = itemMatches.length === 0;
  const invoices = byInvoiceNumber
    ? await findInvoices(code ? { ...historyScope, invoiceNo: exact } : historyScope)
    : itemMatches;

  const returns = invoices.length
    ? await PosReturn.find({
      ...activePosTransaction,
      parentInvoiceId: { $in: invoices.map((i) => i._id) },
    }).select('parentInvoiceId items').lean()
    : [];
  const legacyCounters = invoices.filter(inv => !inv.createdByName && inv.counterId).map(inv => inv.counterId);
  const counters = legacyCounters.length
    ? await PosCounter.find({ _id: { $in: legacyCounters } }).select('counterName locationId businessId').lean()
    : [];
  const counterById = new Map(counters.map(counter => [String(counter._id), counter]));
  const returnsByParent = new Map();
  returns.forEach((r) => {
    const pid = String(r.parentInvoiceId || '');
    if (!returnsByParent.has(pid)) returnsByParent.set(pid, []);
    returnsByParent.get(pid).push(r);
  });

  // Item searches keep their existing single matching line per bill. An
  // exact bill-number search offers each sold barcode once on that bill.
  const rows = invoices
    .flatMap((inv) => {
      const prior = returnsByParent.get(String(inv._id)) || [];
      const counter = counterById.get(String(inv.counterId));
      const counterName = counter && String(counter.businessId) === String(inv.businessId)
        && String(counter.locationId) === String(inv.locationId) ? counter.counterName : '';
      const codes = byInvoiceNumber
        ? new Map((inv.items || []).filter((line) => line?.barcodeNo && !line.isReturn)
          .map((line) => [barcodeKey(line.barcodeNo), line.barcodeNo])).values()
        : [code];
      return Array.from(codes).flatMap((lookupCode) => {
        const { line, soldQty, returnedQty, availableQty } = openSaleQtyForBarcode(
          inv, lookupCode, byInvoiceNumber ? [] : candidates, prior,
        );
        if (!line) return [];
        const barcodeNo = cashier ? cashierBarcode(line.barcodeNo) : line.barcodeNo || '';
        if (!barcodeNo) return [];

        return [{
          _id: String(inv._id),
          invoiceNo: inv.invoiceNo || '',
          date: inv.date || inv.createdAt,
          cashierName: inv.createdByName || counterName,
          customerName: inv.customerSnapshot?.businessName
            || [inv.customerSnapshot?.firstName, inv.customerSnapshot?.lastName].filter(Boolean).join(' ')
            || 'Walk-in Customer',
          totalAmount: Number(inv.totalAmount || 0),
          barcodeNo,
          itemCode: line.itemCode || line.code || '',
          itemName: line.itemName || line.name || '',
          qty: Number(line.qty || 0),
          soldQty,
          returnedQty,
          availableQty,
          rsp: Number(line.rsp ?? line.rate ?? 0),
          gst: Number(line.gst || 0),
          offerPrice: line.offerPrice,
          discountPct: Number(line.discountPct || 0),
          discountAmt: line.discountAmt,
          netAmount: Number(line.netAmount || 0),
          creditValue: line.creditValue,
          refundValue: proratedReturnValue(line.creditValue, soldQty, availableQty, returnedQty),
          salesPerson: line.salesPerson ? String(line.salesPerson) : '',
        }];
      });
    })
    .sort((a, b) => Number(b.availableQty > 0.0005) - Number(a.availableQty > 0.0005));

  return json({ rows });
}

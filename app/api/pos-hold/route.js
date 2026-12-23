import { cashierPosDocument } from '@/lib/cashierData';
import { posLinePricing } from '@/lib/posPricing';
import { priceCashierSaleLines } from '@/lib/posPricingServer';
import { isCashierRole } from '@/lib/roles';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import PosHold from '@/models/PosHold';
import { Customer } from '@/lib/contacts';
import SalesPerson from '@/models/SalesPerson';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { cashierOwnerId, cashierOwnershipFilter } from '@/lib/posOwnership';
import { round2, roundRupee } from '@/lib/posRounding';
import { resolveServerPosShipment } from '@/lib/posShippingServer';
import { posPayableWithShipment } from '@/lib/posShipping';
import { handler } from '@/lib/apiError';

/* A PARKED BILL IS PART OF MAKING A SALE, not a document of its own, so it
   answers to the POS screen rather than to one of its own. Parking needs
   create - it is a sale in progress. Listing them accepts read OR create,
   for the same reason the exchange lookup does. */
const POS = { screen: SCREENS.POS, label: 'POS bills' };

/* /api/pos-hold - list + create.

   Parked POS bills. Scoped to the business, location and financial year the
   till is standing in, so a cashier only ever sees holds from their own
   counter. Newest first, because the one just parked is the one most likely
   to be picked up again. */

const json = (d, s = 200) => Response.json(d, {
  status: s,
  headers: { 'Cache-Control': 'no-store' },
});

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

  let gate = await screenDenial({
    session, ...POS, action: PERM.READ, businessId: scope.businessId || sp.get('business'),
  });
  if (gate) {
    gate = await screenDenial({
      session, ...POS, action: PERM.CREATE, businessId: scope.businessId || sp.get('business'),
    });
  }
  if (gate) return json({ error: gate.message, code: gate.code }, 403);

  const filter = {
    ...cashierOwnershipFilter(session),
  };
  if (scope.businessFilter) filter.businessId = scope.businessFilter;
  if (scope.locationFilter) filter.locationId = scope.locationFilter;
  const y = sp.get('finYear'); if (y) filter.finYear = y;

  const rows = await PosHold.find(filter).sort({ createdAt: -1 }).limit(50).lean();

  return json({
    rows: rows.map((r) => ({ ...(isCashierRole(session.role) ? cashierPosDocument(r) : r), _id: String(r._id) })),
    total: rows.length,
  });
}

export const POST = handler(async (req) => {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  const cashier = isCashierRole(session.role);

  const body = await req.json();
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location,
    requireLocation: cashier,
  });
  if (!scope.ok) return scopeErrorResponse(scope);
  if (!scope.access.unrestricted && !scope.locationId) {
    return json({ error: 'Please select an authorized location.', code: 'LOCATION_REQUIRED' }, 422);
  }

  /* Ahead of the empty-cart check, so a refused hold reads as 403 rather
     than as a complaint about the cart. */
  const denied = await screenDenial({
    session, ...POS, action: PERM.CREATE, businessId: scope.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const data = body.data || {};

  /* An empty cart is not worth parking, and a hold with no lines would sit in
     the list forever with nothing to resume. */
  const items = Array.isArray(data.items) ? data.items : [];
  if (!items.length) return json({ error: 'Add an item before holding the bill.' }, 422);
  if (items.some(line => !line || typeof line !== 'object' || Array.isArray(line))) {
    return json({ error: 'Invalid bill item.', code: 'INVALID_ITEM' }, 422);
  }

  const targetBusinessId = scope.businessId || (body.business && isValidObjectId(body.business) ? body.business : null);
  const rawCustomerName = String(data.customerName || '').trim();
  const hasNamedCustomerLabel = Boolean(rawCustomerName && !/^walk[-\s]?in(\s+customer)?$/i.test(rawCustomerName));
  const hasCustomerInput = Boolean(
    (data.customerId && String(data.customerId).trim())
    || String(data.customerContact || '').trim()
    || data.customerSnapshot
    || hasNamedCustomerLabel,
  );
  if (hasCustomerInput) {
    const custDenied = await screenDenial({
      session,
      screen: SCREENS.CUSTOMER,
      label: 'Customer',
      action: PERM.READ,
      businessId: targetBusinessId,
    });
    if (custDenied) return json({ error: custDenied.message, code: custDenied.code }, 403);
    if (data.customerId && isValidObjectId(data.customerId)) {
      /* customers are shared across branches - any Customer-kind contact is
         usable here regardless of which business created it */
      const validCustomer = await Customer.findOne({
        _id: data.customerId,
        contactKind: 'Customer',
      }).select('_id').lean();
      if (!validCustomer) {
        return json({ error: 'Selected customer does not belong to this business.', code: 'INVALID_CUSTOMER' }, 422);
      }
    }
  }

  const spIds = [...new Set(
    [data.salesPerson, ...items.map((l) => l?.salesPerson)]
      .map((v) => String(v || '').trim())
      .filter(Boolean),
  )];
  if (spIds.length) {
    const spDenied = await screenDenial({
      session,
      screen: SCREENS.SALES_PERSON,
      label: 'Sales Person',
      action: PERM.READ,
      businessId: targetBusinessId,
    });
    if (spDenied) return json({ error: spDenied.message, code: spDenied.code }, 403);
    if (spIds.some((id) => !isValidObjectId(id))) {
      return json({ error: 'Invalid sales person selection.', code: 'INVALID_SALES_PERSON' }, 422);
    }
    const matchedSpCount = await SalesPerson.countDocuments({
      _id: { $in: spIds },
      ...(targetBusinessId ? { businessId: targetBusinessId } : {}),
    });
    if (matchedSpCount !== spIds.length) {
      return json({ error: 'Selected sales person does not belong to this business.', code: 'INVALID_SALES_PERSON' }, 422);
    }
  }

  const holdBusinessId = scope.businessId || (body.business && isValidObjectId(body.business) ? body.business : null);
  const holdLocationId = scope.locationId || (body.location && isValidObjectId(body.location) ? body.location : null);
  const pricedItems = cashier
    ? (await priceCashierSaleLines(items, { ...scope, businessId: holdBusinessId, locationId: holdLocationId }))
      .map(line => line.isReturn ? line : { ...line, netAmount: posLinePricing(line).netAmount })
    : items;
  const shipResolved = await resolveServerPosShipment({
    shipping: data.shipping,
    shippingDetails: data.shippingDetails,
    businessId: holdBusinessId,
    locationId: holdLocationId,
    customerId: data.customerId && isValidObjectId(data.customerId) ? data.customerId : null,
    customerSnapshot: data.customerSnapshot || null,
    allowLegacyFallback: false,
  });
  if (!shipResolved.ok) {
    return json({ error: shipResolved.error, code: shipResolved.code }, 422);
  }
  const products = round2(pricedItems.reduce((sum, line) => (
    sum + (line?.isReturn ? -1 : 1) * Number(line?.netAmount || 0)
  ), 0));

  const doc = {
    businessId: holdBusinessId,
    locationId: holdLocationId,
    finYear: body.finYear || '',

    /* Time-of-day label, which is how a cashier actually refers to a parked
       bill ("the one from just before lunch"). Not a document number - a hold
       is not a document and must not consume a series. */
    holdNo: data.holdNo || new Date().toTimeString().slice(0, 5),
    date: data.date ? new Date(data.date) : new Date(),

    customerId: data.customerId && isValidObjectId(data.customerId) ? data.customerId : null,
    customerName: String(data.customerName || ''),
    customerContact: String(data.customerContact || ''),
    customerSnapshot: data.customerSnapshot || null,
    counterId: data.counterId && isValidObjectId(data.counterId) ? data.counterId : null,
    billingType: String(data.billingType || ''),
    exempted: String(data.exempted || 'NO'),
    salesPerson: String(data.salesPerson || ''),

    items: pricedItems,
    shipping: shipResolved.shipping,
    shippingDetails: shipResolved.shippingDetails,
    totalAmount: shipResolved.shippingDetails?.enabled
      ? posPayableWithShipment(products, shipResolved.shipping, shipResolved.shippingDetails)
      : roundRupee(products || data.totalAmount || 0),
    totalQty: Number(data.totalQty || 0),
    createdByUserId: cashierOwnerId(session),
    createdBy: session?.name || session?.email || '',
  };

  const created = await PosHold.create(doc);
  return json({ ok: true, id: String(created._id), holdNo: created.holdNo });
});

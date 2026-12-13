import dbConnect from '@/lib/db';
import IcDeliveryChallan from '@/models/IcDeliveryChallan';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';

const IC_DC = { screen: SCREENS.IC_DELIVERY_CHALLAN, label: 'inter company delivery challans' };

import { validate } from '@/lib/validate';
import { FIELDS, computeTotals } from '@/app/admin/transaction/intercompanysell/deliverychallan/fields';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { ProfitSharePricingError } from '@/lib/profitSharePricing';
import { prepareIcChallanLines } from '@/lib/icProfitSharing';
import { adjustChallanStock, restoreChallanStock, IcStockError } from '@/lib/icStock';

/* /api/ic-delivery-challan/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });

function applyTotals(doc, body, preparedItems = null) {
  const items = Array.isArray(preparedItems)
    ? preparedItems
    : (Array.isArray(body.data?.items) ? body.data.items : []);
  const t = computeTotals(items, {
    discountPercent: body.data?.discountPercent,
    roundOffDiscountAmt: body.data?.roundOffDiscountAmt,
  });

  doc.items = items;
  doc.discountPercent = Number(body.data?.discountPercent) || 0;
  doc.roundOffDiscountAmt = Number(body.data?.roundOffDiscountAmt) || 0;
  doc.taxableValue = t.taxableValue;
  doc.igstTotal = t.igstTotal;
  doc.cgstTotal = t.cgstTotal;
  doc.sgstTotal = t.sgstTotal;
  doc.roundOff = t.roundOff;
  doc.totalQty = t.totalQty;
  doc.netValue = t.netValue;
}

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const doc = await IcDeliveryChallan.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);
  if (doc.deletedAt) return json({ doc: null, error: 'This Delivery Challan is deleted or cancelled.' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, doc, {
    locationKeys: ['locationId', 'toLocationId'],
  });
  if (locDenied) return locDenied;

  /* Scoped to the challan's own business - the id arrives in the path, so
     there is no query string to take it from. */
  const denied = await screenDenial({
    session, ...IC_DC, action: PERM.READ, businessId: doc.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  return json({ doc: { ...doc, _id: String(doc._id) } });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  /* A challan already pulled into an invoice must not change underneath it -
     the invoice's own lines were copied from these. Release it by deleting
     the invoice, then edit. */
  const existing = await IcDeliveryChallan.findById(id)
    .select('transactionType dcNo dcDate totalQty editHistory icSalesInvoiceId receivedAt deletedAt returns returnRequests businessId locationId finYear toBusinessId toLocationId customerId customerName contactTypeName priceList profitSharingPercent priceMode items')
    .lean();
  if (!existing) return json({ error: 'Not found' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, existing);
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...IC_DC, action: PERM.UPDATE, businessId: existing.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (existing.deletedAt) {
    return json({ error: 'This Delivery Challan is already deleted or cancelled.' }, 409);
  }

  if (existing.icSalesInvoiceId) {
    return json(
      { error: 'This Delivery Challan cannot be edited or deleted because it is linked to a Consignment Receive or Sales Invoice record.' },
      409
    );
  }
  if (existing.receivedAt) {
    return json(
      { error: 'This Delivery Challan cannot be edited or deleted because it is linked to a Consignment Receive or Sales Invoice record.' },
      409
    );
  }
  if ((Array.isArray(existing.returns) && existing.returns.length)
    || (Array.isArray(existing.returnRequests) && existing.returnRequests.some((r) => r?.status === 'approved' || r?.status === 'pending'))) {
    return json(
      { error: 'This Delivery Challan cannot be edited or deleted because it is linked to a Consignment Receive or Sales Invoice record.' },
      409
    );
  }

  if (existing.transactionType === 'consignment') {
    // Dispatched quantities and destinations are already linked to stock movements.
    const updated = await IcDeliveryChallan.updateOne({
      _id: id, receivedAt: null, deletedAt: null, transactionType: 'consignment',
    }, { $set: { remarks: String(body.data?.remarks || '') } });
    return updated.matchedCount ? json({ ok: true, id }) : json({ error: 'The consignment is no longer editable.' }, 409);
  }
  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);

  let preparedItems;
  try {
    preparedItems = await prepareIcChallanLines({
      doc,
      bodyItems: body.data?.items,
      fromBusinessId: existing.businessId,
      toBusinessId: doc.toBusinessId || existing.toBusinessId,
      customerId: body.data?.customerId || existing.customerId,
      existingDoc: existing,
    });
  } catch (err) {
    if (err instanceof ProfitSharePricingError) {
      return json({ error: err.message, code: err.code }, err.status);
    }
    throw err;
  }

  applyTotals(doc, body, preparedItems);

  /* never overwrite the document number on edit */
  delete doc.dcNo;

  let adjustedItems;
  try {
    adjustedItems = await adjustChallanStock({
      challan: existing,
      updatedItems: preparedItems,
      user: session,
    });
  } catch (err) {
    if (err instanceof IcStockError) return json({ error: err.message }, err.status);
    throw err;
  }

  doc.items = adjustedItems;
  doc.editHistory = [
    ...(Array.isArray(existing.editHistory) ? existing.editHistory : []),
    {
      editedAt: new Date(),
      editedBy: session?.name || session?.email || '',
      previousItems: existing.items || [],
      updatedItems: adjustedItems,
      previousQty: Number(existing.totalQty) || 0,
      updatedQty: Number(doc.totalQty) || 0,
    },
  ];

  const updated = await IcDeliveryChallan.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
  if (!updated) return json({ error: 'Not found' }, 404);

  return json({ ok: true, id, message: 'Delivery Challan updated successfully.' });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const existing = await IcDeliveryChallan.findById(id)
    .select('dcNo dcDate icSalesInvoiceId receivedAt deletedAt returns returnRequests businessId locationId finYear toBusinessId toLocationId customerId customerName contactTypeName priceList profitSharingPercent priceMode items totalQty')
    .lean();
  if (!existing) return json({ ok: true });

  const locDenied = await assertDocumentLocationAccess(session, existing);
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...IC_DC, action: PERM.DELETE, businessId: existing.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (existing.icSalesInvoiceId) {
    return json(
      { error: 'This Delivery Challan cannot be edited or deleted because it is linked to a Consignment Receive or Sales Invoice record.' },
      409
    );
  }
  if (existing.receivedAt
    || (Array.isArray(existing.returns) && existing.returns.length)
    || (Array.isArray(existing.returnRequests) && existing.returnRequests.some((r) => r?.status === 'approved' || r?.status === 'pending'))) {
    return json(
      { error: 'This Delivery Challan cannot be edited or deleted because it is linked to a Consignment Receive or Sales Invoice record.' },
      409
    );
  }
  if (existing.deletedAt) {
    return json({ ok: true, message: 'Delivery Challan deleted successfully' });
  }

  let reason = '';
  try {
    const body = await req.json();
    reason = String(body?.reason || '').trim();
  } catch {
    reason = '';
  }
  const cancelled = await IcDeliveryChallan.findOneAndUpdate(
    {
      _id: id,
      deletedAt: null,
      $or: [{ receivedAt: null }, { receivedAt: { $exists: false } }],
      icSalesInvoiceId: null,
    },
    {
      $set: {
        deletedAt: new Date(),
        deletedBy: session?.name || session?.email || '',
        deleteReason: reason,
      },
    },
    { new: true }
  ).lean();
  if (!cancelled) return json({ ok: true, message: 'Delivery Challan deleted successfully' });

  try {
    await restoreChallanStock({ challan: cancelled, user: session });
  } catch (err) {
    await IcDeliveryChallan.findByIdAndUpdate(id, {
      $set: { deletedAt: null, deletedBy: '', deleteReason: '' },
    });
    if (err instanceof IcStockError) return json({ error: err.message }, err.status);
    throw err;
  }

  return json({ ok: true, message: 'Delivery Challan deleted successfully' });
}

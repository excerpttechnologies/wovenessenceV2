import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import StoreInvoiceReversal from '@/models/StoreInvoiceReversal';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import StoreDeliveryChallan, { DC_STATUS } from '@/models/StoreDeliveryChallan';
import StoreDebitNote from '@/models/StoreDebitNote';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import { withTransaction } from '@/lib/inventory';
import { ChallanStockError, challanStockResponse, syncChallanReservations } from '@/lib/deliveryChallanReservations';
import { reverseStoreInvoiceLine } from '@/lib/storeStock';
import { reverseStoreSharingJournal } from '@/lib/storeProfitSharing';
import { storeDisplayLines, storeDocumentParties, storeInvoiceAcknowledgement, storeInvoiceForDisplay } from '@/lib/storeDocumentView';
import { r2 } from '@/lib/storeSell';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { statutoryMutationFilter, statutorySummary } from '@/lib/gstzen/service';
import { signedInvoicePrintData } from '@/lib/gstzen/responses';

/* /api/is-sales-invoice/<id> - read one, delete one.

   Deleting an invoice RELEASES the challan quantities it claimed, so those
   units can be billed again. It is refused while a Received Debit Note or a
   Sales Return still points at the invoice - those documents quote its number
   and its lines, and removing it would leave them referencing nothing. */

const SCREEN = { screen: SCREENS.IS_SALES_INVOICE, label: 'inter store sales invoices' };
const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ doc: null }, 404);

  await dbConnect();
  const doc = await StoreSalesInvoice.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  const locDenied = await assertDocumentLocationAccess(session, doc, {
    locationKeys: ['locationId', 'toLocationId', 'fromLocationId'],
  });
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session,
    screen: doc.billingType === 'wsp' ? SCREENS.IS_WSP_BILLING : SCREEN.screen,
    label: doc.billingType === 'wsp' ? 'inter store WSP billing' : SCREEN.label,
    action: PERM.READ,
    businessId: doc.businessId,
  });
  if (denied && doc.billingType === 'wsp') {
    const fallback = await screenDenial({ session, ...SCREEN, action: PERM.READ, businessId: doc.businessId });
    if (fallback) return json({ error: denied.message, code: denied.code }, 403);
  } else if (denied) {
    return json({ error: denied.message, code: denied.code }, 403);
  }

  const statutory = statutorySummary(doc);
  const invoice = storeInvoiceForDisplay(doc);
  if (new URL(req.url).searchParams.get('documentView') === '1') {
    const [items, parties, acknowledgement] = await Promise.all([
      storeDisplayLines(invoice), storeDocumentParties(doc), storeInvoiceAcknowledgement(doc.einvoice, doc.gstzen?.environment),
    ]);
    return json({ doc: { ...invoice, items }, parties, acknowledgement, statutory, signedInvoice: signedInvoicePrintData(doc) });
  }
  return json({ doc: { ...invoice, _id: String(doc._id), statutory } });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ ok: true });

  await dbConnect();
  const invoice = await StoreSalesInvoice.findById(id).lean();
  if (!invoice) return json({ ok: true });

  const locDenied = await assertDocumentLocationAccess(session, invoice, {
    locationKeys: invoice.postingKey ? ['locationId'] : ['locationId', 'toLocationId', 'fromLocationId'],
  });
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...SCREEN, action: PERM.DELETE, businessId: invoice.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (['accepted', 'partially_accepted'].includes(invoice.receivingStatus) || (!invoice.stockReceiptDeferred && invoice.purchaseInvoiceId)) {
    return json(
      { error: 'This invoice has already been accepted by the receiving business. Raise a Purchase Return or Sales Return instead.' },
      409
    );
  }

  if (invoice.einvoice?.irn || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(invoice.einvoice?.status)) {
    return json(
      {
        error: invoice.einvoice?.status === 'CANCELLED'
          ? 'An E-Invoice IRN was issued and cancelled for this invoice. Direct deletion is blocked to preserve GST cancellation and audit history.'
          : 'Cannot delete: an E-Invoice IRN exists (or requires reconciliation) for this Sales Invoice. Cancel the IRN via GSTZen within the permitted 24-hour window first.',
        code: 'EINVOICE_BLOCKS_DELETE',
      },
      409
    );
  }
  if (invoice.ewayBill?.ewbNo || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(invoice.ewayBill?.status)) {
    return json(
      {
        error: 'Cannot delete: an E-Way Bill exists (or requires reconciliation) for this Sales Invoice. Follow the E-Way Bill cancellation workflow first.',
        code: 'EWAYBILL_BLOCKS_DELETE',
      },
      409
    );
  }

  const [note, ret] = await Promise.all([
    StoreDebitNote.exists({ salesInvoiceId: invoice._id, status: { $ne: 'cancelled' } }),
    StoreSalesReturn.exists({
      $or: [{ salesInvoiceId: invoice._id }, { salesInvoiceIds: invoice._id }],
      status: { $ne: 'cancelled' },
    }),
  ]);

  if (note || ret) {
    return json(
      { error: 'This invoice has a Received Debit Note or Sales Return against it. Delete those first.' },
      409
    );
  }

  if (invoice.postingKey) {
    try {
      await withTransaction(async (dbSession) => {
        if (!dbSession) throw new Error('Invoice reversal requires database transactions.');
        const removed = await StoreSalesInvoice.findOneAndDelete({ _id: id, postingKey: invoice.postingKey,
          receivingStatus: { $nin: ['accepted', 'partially_accepted'] }, ...statutoryMutationFilter,
        }, { session: dbSession });
        if (!removed) throw new Error('Statutory registration blocks reversing this invoice, or the invoice changed.');
        if (removed.items.some(l => l.debitedQty > 0 || l.returnedQty > 0)) throw new Error('A debit note or return has claimed this invoice.');
        if (removed.stockReceiptDeferred && removed.purchaseInvoiceId) {
          const purchase = await PurchaseInvoice.updateOne({
            _id: removed.purchaseInvoiceId, status: { $in: ['pending', 'rejected'] },
          }, { $set: { status: 'cancelled' } }, { session: dbSession });
          if (!purchase.modifiedCount) throw new Error('The linked purchase has already changed.');
          await StoreDeliveryChallan.updateMany({
            _id: { $in: removed.deliveryChallanIds || [] }, purchaseInvoiceId: removed.purchaseInvoiceId,
          }, { $set: { purchaseInvoiceId: null } }, { session: dbSession });
        }
        await reverseStoreSharingJournal(removed.journalId, dbSession);
        await reverseStoreSharingJournal(removed.gstzen?.roundingJournalId, dbSession);
        await StoreInvoiceReversal.create([{
          _id: removed._id, businessId: removed.businessId, locationId: removed.locationId,
          postingKey: removed.postingKey, invoice: removed.toObject(), reversedBy: session.name || session.email,
        }], { session: dbSession });
        const reopened = new Map();
        for (const line of removed.items) {
          await reverseStoreInvoiceLine(removed, line, dbSession, session);
          const dc = await StoreDeliveryChallan.findOneAndUpdate({
            _id: line.challanId, items: { $elemMatch: { lineId: line.challanLineId, billedQty: { $gte: line.qty } } },
          }, { $inc: { 'items.$.billedQty': -line.qty } }, { new: true, session: dbSession }).lean();
          if (!dc) throw new Error('The linked challan quantity changed.');
          const stillBilled = (dc.items || []).some((l) => r2(l.billedQty) > 0);
          const survivor = stillBilled
            ? await StoreSalesInvoice.findOne({ _id: { $ne: removed._id }, deliveryChallanIds: dc._id }).select('_id').session(dbSession).lean()
            : null;
          await StoreDeliveryChallan.updateOne({ _id: dc._id }, { $set: {
            salesInvoiceId: survivor?._id || null,
            status: stillBilled ? DC_STATUS.PARTIAL : DC_STATUS.PENDING,
          } }, { session: dbSession });
          reopened.set(String(dc._id), dc);
        }
        for (const dc of reopened.values()) {
          await syncChallanReservations(dc, { session: dbSession, user: session, event: 'invoice reversed' });
        }
      });
    } catch (err) {
      if (err instanceof ChallanStockError) return challanStockResponse(err);
      return json({ error: err.message }, 409);
    }
    return json({ ok: true });
  }

  /* Give the billed quantities back to their challans. GUARDED: the release
     is a compare-and-set against the quantity this invoice claimed, so a stale
     or repeated delete cannot push a line below zero - a negative billedQty
     would let the same unit be billed a second time. If any line no longer
     matches, the ones already released are put back and nothing is deleted. */
  const released = [];
  const legacyLock = await StoreSalesInvoice.findOneAndUpdate({ _id: id, ...statutoryMutationFilter, 'gstzen.ready': { $ne: false } },
    { $set: { 'gstzen.ready': false } }, { new: true }).lean();
  if (!legacyLock) return json({ error: 'Statutory registration blocks deleting this invoice.' }, 409);

  for (const line of (invoice.items || [])) {
    if (!line.challanId || !line.challanLineId) continue;
    const qty = r2(line.qty);
    if (!(qty > 0)) continue;

    const res = await StoreDeliveryChallan.collection.updateOne(
      {
        _id: new Types.ObjectId(String(line.challanId)),
        items: { $elemMatch: { lineId: String(line.challanLineId), billedQty: { $gte: qty } } },
      },
      { $inc: { 'items.$[l].billedQty': -qty } },
      { arrayFilters: [{ 'l.lineId': String(line.challanLineId) }] }
    );

    if (!res.modifiedCount) {
      for (const undo of released) {
        await StoreDeliveryChallan.collection.updateOne(
          { _id: new Types.ObjectId(String(undo.challanId)) },
          { $inc: { 'items.$[l].billedQty': undo.qty } },
          { arrayFilters: [{ 'l.lineId': String(undo.lineId) }] }
        );
      }
      if (invoice.gstzen?.ready !== false) await StoreSalesInvoice.updateOne({ _id: id }, { $unset: { 'gstzen.ready': 1 } });
      return json(
        {
          error: 'Challan ' + (line.dcNo || '') + ' no longer records this invoice quantity. '
            + 'Nothing was deleted - reload and check the challan.',
        },
        409
      );
    }

    released.push({ challanId: line.challanId, lineId: String(line.challanLineId), qty });
  }

  /* A challan with nothing billed again is back to "received". One that
     ANOTHER invoice still bills must point at that invoice: leaving it naming
     the invoice just deleted made it un-editable and un-deletable for good,
     because both routes refuse while `salesInvoiceId` is set. */
  for (const challanId of (invoice.deliveryChallanIds || [])) {
    const challan = await StoreDeliveryChallan.findById(challanId).lean();
    if (!challan) continue;
    const stillBilled = (challan.items || []).some((l) => r2(l.billedQty) > 0);

    if (!stillBilled) {
      await StoreDeliveryChallan.collection.updateOne(
        { _id: challan._id },
        { $set: { salesInvoiceId: null, status: DC_STATUS.RECEIVED } }
      );
      continue;
    }

    const survivor = await StoreSalesInvoice.findOne({
      _id: { $ne: invoice._id },
      module: 'interStoreSell',
      deliveryChallanIds: challan._id,
    }).select('_id').lean();

    await StoreDeliveryChallan.collection.updateOne(
      { _id: challan._id },
      { $set: { salesInvoiceId: survivor ? survivor._id : null } }
    );
  }

  await StoreSalesInvoice.findByIdAndDelete(id);
  return json({ ok: true });
}

import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import StoreDeliveryChallan, { DC_STATUS } from '@/models/StoreDeliveryChallan';
import StoreInvoiceDraft from '@/models/StoreInvoiceDraft';
import StoreInvoiceReversal from '@/models/StoreInvoiceReversal';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import StoreDebitNote from '@/models/StoreDebitNote';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import { withTransaction } from '@/lib/inventory';
import { reverseStoreInvoiceLine } from '@/lib/storeStock';
import { reverseStoreSharingJournal } from '@/lib/storeProfitSharing';
import { storeDisplayLines, storeDocumentParties, storeInvoiceAcknowledgement, storeInvoiceForDisplay } from '@/lib/storeDocumentView';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { statutoryMutationFilter, statutorySummary } from '@/lib/gstzen/service';
import { signedInvoicePrintData } from '@/lib/gstzen/responses';

const SCREEN = { screen: SCREENS.IS_WSP_BILLING, label: 'inter store WSP billing' };
const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) {
    // Allow loading a saved draft by string _id
    await dbConnect();
    const draft = await StoreInvoiceDraft.findOne({ _id: id, billingType: 'wsp' }).lean();
    if (!draft) return json({ doc: null }, 404);
    const denied = await screenDenial({ session, ...SCREEN, action: PERM.READ, businessId: draft.businessId });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);
    return json({ draft });
  }

  await dbConnect();
  const doc = await StoreSalesInvoice.findOne({ _id: id, billingType: 'wsp' }).lean();
  if (!doc) return json({ doc: null }, 404);

  const locDenied = await assertDocumentLocationAccess(session, doc, {
    locationKeys: ['locationId', 'toLocationId'],
  });
  if (locDenied) return locDenied;

  const denied = await screenDenial({ session, ...SCREEN, action: PERM.READ, businessId: doc.businessId });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const statutory = statutorySummary(doc);
  const invoice = storeInvoiceForDisplay(doc);
  const [items, parties, acknowledgement] = await Promise.all([
    storeDisplayLines(invoice),
    storeDocumentParties(doc),
    storeInvoiceAcknowledgement(doc.einvoice, doc.gstzen?.environment),
  ]);
  return json({
    doc: { ...invoice, _id: String(doc._id), items },
    parties,
    acknowledgement,
    statutory,
    signedInvoice: signedInvoicePrintData(doc),
  });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  // Delete a saved draft
  if (!isValidObjectId(id)) {
    const draft = await StoreInvoiceDraft.findOne({ _id: id, billingType: 'wsp' }).lean();
    if (!draft) return json({ ok: true });
    const denied = await screenDenial({ session, ...SCREEN, action: PERM.DELETE, businessId: draft.businessId });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);
    await StoreInvoiceDraft.deleteOne({ _id: id });
    return json({ ok: true });
  }

  const invoice = await StoreSalesInvoice.findOne({ _id: id, billingType: 'wsp' }).lean();
  if (!invoice) return json({ ok: true });

  const locDenied = await assertDocumentLocationAccess(session, invoice, {
    locationKeys: ['locationId'],
  });
  if (locDenied) return locDenied;

  const denied = await screenDenial({ session, ...SCREEN, action: PERM.DELETE, businessId: invoice.businessId });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (['accepted', 'partially_accepted'].includes(invoice.receivingStatus)) {
    return json({ error: 'This WSP Bill has already been accepted by the receiving branch. Raise a return instead.' }, 409);
  }
  if (invoice.einvoice?.irn || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(invoice.einvoice?.status)) {
    return json({ error: 'Cannot delete: an E-Invoice IRN exists (or requires reconciliation) for this WSP Bill.' }, 409);
  }
  if (invoice.ewayBill?.ewbNo || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(invoice.ewayBill?.status)) {
    return json({ error: 'Cannot delete: an E-Way Bill exists (or requires reconciliation) for this WSP Bill.' }, 409);
  }

  const [note, ret] = await Promise.all([
    StoreDebitNote.exists({ salesInvoiceId: invoice._id, status: { $ne: 'cancelled' } }),
    StoreSalesReturn.exists({ $or: [{ salesInvoiceId: invoice._id }, { salesInvoiceIds: invoice._id }], status: { $ne: 'cancelled' } }),
  ]);
  if (note || ret) {
    return json({ error: 'This WSP Bill has a Debit Note or Sales Return against it.' }, 409);
  }

  try {
    await withTransaction(async (dbSession) => {
      if (!dbSession) throw new Error('Reversing a WSP Bill requires database transactions.');
      const removed = await StoreSalesInvoice.findOneAndDelete({
        _id: id,
        billingType: 'wsp',
        postingKey: invoice.postingKey,
        receivingStatus: { $nin: ['accepted', 'partially_accepted'] },
        ...statutoryMutationFilter,
      }, { session: dbSession });
      if (!removed) throw new Error('Statutory status blocks deleting this WSP Bill, or it changed.');
      if (removed.items.some((l) => (l.debitedQty || 0) > 0 || (l.returnedQty || 0) > 0)) {
        throw new Error('A debit note or return has claimed this WSP Bill.');
      }

      if (removed.purchaseInvoiceId) {
        const pi = await PurchaseInvoice.updateOne(
          { _id: removed.purchaseInvoiceId, status: { $in: ['pending', 'rejected'] } },
          { $set: { status: 'cancelled' } },
          { session: dbSession }
        );
        if (!pi.modifiedCount) throw new Error('The linked Purchase Invoice has already been accepted or changed.');
      }

      await reverseStoreSharingJournal(removed.journalId, dbSession);
      await reverseStoreSharingJournal(removed.gstzen?.roundingJournalId, dbSession);

      await StoreInvoiceReversal.create([{
        _id: removed._id,
        businessId: removed.businessId,
        locationId: removed.locationId,
        postingKey: removed.postingKey,
        invoice: removed.toObject(),
        reversedBy: session.name || session.email || '',
      }], { session: dbSession });

      for (const line of removed.items) {
        await reverseStoreInvoiceLine(removed, line, dbSession, session);
      }

      // Cancel the auto-generated WSP Delivery Challan since its bill was deleted
      for (const dcId of (removed.deliveryChallanIds || [])) {
        await StoreDeliveryChallan.updateOne(
          { _id: dcId, billingType: 'wsp', salesInvoiceId: removed._id },
          { $set: { status: DC_STATUS.CANCELLED, salesInvoiceId: null, purchaseInvoiceId: null } },
          { session: dbSession }
        );
      }
    });
  } catch (err) {
    return json({ error: err.message || 'Could not delete WSP Bill.' }, 409);
  }

  return json({ ok: true });
}

import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import Grc from '@/models/Grc';
import Delivery from '@/models/Delivery';
import { screenDenialAnyAction, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { requireSession } from '@/lib/session';
import { validate } from '@/lib/validate';
import { FORM } from '@/app/admin/transaction/purchase/grc/form';
import { nextDocNumber } from '@/lib/docnumber';
import { itemPriceErrors } from '@/lib/purchasePrice';
import { trySyncGrcPosting, reverseGrcPosting } from '@/lib/accounting/posting';
import { checkGrcDependencies, isLatestGrc } from '@/lib/grcDependencies';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { evaluateGrcLock } from '@/lib/grcLock';
import { buildGrcItemSnapshot, isGrcOriginUnit, resolveGrcDisplayRows } from '@/lib/grcPurchasedQty';

/* header fields AND the totals rows - the totals card holds real stored
   numbers (taxable value, round off, net value, the editable discounts).
   Leaving them out meant validate() silently dropped them on every save. */
const FIELDS = (FORM.cards || []).flatMap((c) => {
  if (c.type === 'fields') return c.fields || [];
  /* The Voucher Section's columns are stored inside voucherRows, so they are
     NOT header fields - except the ones marked `header: true` (Round Off,
     Freight Amount), which the Edit screen reads off the header for Net
     Purchases Value. */
  if (c.type === 'voucher') return (c.fields || []).filter((f) => f.header);
  if (c.type === 'totals') {
    return (c.rows || []).flatMap((r) => [
      ...(r.value ? [{ k: r.value, label: r.label, type: 'number' }] : []),
      ...(r.input ? [{ k: r.input, label: r.label, type: 'number', def: 0 }] : []),
    ]);
  }
  return [];
});

/* /api/purchase-grc/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });

/* Roles & Permissions (17-10-2026), Purchase > GRC: judged against the
   record's own business. A missing record is left to answer exactly as it
   did before (404 / ok), so no check runs for it. Returns a 403 Response or
   null. */
async function grcDenied(session, id, actions) {
  const rec = isValidObjectId(id) ? await Grc.findById(id).select('businessId locationId').lean() : null;
  if (!rec) return null;
  const locDenied = await assertDocumentLocationAccess(session, rec);
  if (locDenied) return locDenied;
  const denied = await screenDenialAnyAction({ session, screens: [SCREENS.GRC], actions, businessId: rec.businessId, locationId: rec.locationId, label: 'GRC' });
  return denied ? json({ error: denied.message, code: denied.code }, 403) : null;
}

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const doc = await Grc.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);
  /* read while viewing or editing the GRC */
  const no = await grcDenied(session, id, [PERM.READ, PERM.UPDATE]);
  if (no) return no;

  let lrCopy = doc.lrCopy;
  const hasLrCopy = Array.isArray(lrCopy) ? lrCopy.length > 0 : Boolean(lrCopy);
  if (!hasLrCopy && doc.lrTransactionId && isValidObjectId(doc.lrTransactionId)) {
    const delivery = await Delivery.findById(doc.lrTransactionId).select('document').lean();
    if (delivery?.document) lrCopy = delivery.document;
  }

  return json({ doc: { ...doc, _id: String(doc._id), lrCopy } });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  const no = await grcDenied(session, id, [PERM.UPDATE]);
  if (no) return no;

  const lock = await evaluateGrcLock(id);
  if (lock.locked) return json({ error: lock.message, code: 'GRC_LOCKED', grcLock: lock }, 409);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);

  /* same as the create route: an empty Round Off is 0, not null */
  if (doc.roundOff == null) doc.roundOff = 0;

  if (Array.isArray(body.data?.items)) doc.items = body.data.items;
  if (Array.isArray(body.data?.voucherRows)) doc.voucherRows = body.data.voucherRows;

  /* same rule as the create route - a priced line must carry a real price */
  const priceProblems = itemPriceErrors(doc.items);
  if (priceProblems.length) {
    return json({
      errors: { items: priceProblems[0].problem },
      error: priceProblems[0].problem,
      details: priceProblems.slice(0, 5).map((p) => `${p.ref}: ${p.problem}`),
    }, 422);
  }

  /* never overwrite the document number on edit */
  delete doc.grcNumber;

  const updated = await Grc.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
  if (!updated) return json({ error: 'Not found' }, 404);

  /* An edited GRC may carry a different value. The sync keeps the books in
     step: unchanged value -> nothing happens; changed value -> the old
     journal is reversed and a new one written. */
  await trySyncGrcPosting(id, { actor: session });

  return json({ ok: true, id });
}

export async function POST(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  await dbConnect();
  const { id } = await params;
  /* Generate Purchase Invoice - an action on the GRC: its Update */
  const no = await grcDenied(session, id, [PERM.UPDATE]);
  if (no) return no;

  /* Allow invoice generation even when stock sold/transferred - only block
     if PI already exists or GRC is cancelled (finalized financial state). */
  const lock = await evaluateGrcLock(id);
  const HARD_LOCK_REASONS = new Set(['PURCHASE_INVOICE', 'CANCELLED']);
  if (lock.locked && (lock.reasons || []).some((reason) => HARD_LOCK_REASONS.has(reason))) {
    return json({ error: lock.message, code: 'GRC_LOCKED', grcLock: lock }, 409);
  }
  const grc = await Grc.findById(id);
  if (!grc) return json({ error: 'GRC not found' }, 404);
  if (grc.purchaseInvoiceId) return json({ ok: true, id: String(grc.purchaseInvoiceId), existing: true });

  const rawRows = await BarcodeLabel.find({ grcId: id }).sort({ createdAt: 1, _id: 1 }).lean();
  const rows = resolveGrcDisplayRows(grc, rawRows);
  const items = rows.map((row, index) => ({
    itemCode: row.itemCode || '', itemName: row.supplierDescription || '',
    billSlNo: row.billSlNo || index + 1, hsn: row.hsn || '', qty: Number(row.qty) || 0,
    purchaseRate: Number(row.purRate) || 0, discount: Number(row.disc) || 0,
    finalRate: Number(row.finalNet) || 0,
    beforeTax: (Number(row.finalNet) || 0) * (Number(row.qty) || 0),
    igstAmount: ((Number(row.finalNet) || 0) * (Number(row.qty) || 0) * (Number(row.gst) || 0)) / 100,
  }));
  const taxableValue = items.reduce((sum, item) => sum + item.beforeTax, 0);
  const igstTotal = items.reduce((sum, item) => sum + item.igstAmount, 0);
  const invoice = await PurchaseInvoice.create({
    businessId: grc.businessId, locationId: grc.locationId, finYear: grc.finYear,
    supplierId: grc.supplierId, vendorGstNo: grc.vendorGstNo, grcNumber: grc.grcNumber,
    vendorDocNo: grc.vendorDocNo, grcDate: grc.grcDate, agentId: grc.agentId,
    vendorInvoiceCopy: grc.vendorInvoiceCopy, vendorWaybill: grc.vendorWaybill,
    purchaseInvoiceNo: await nextDocNumber(PurchaseInvoice, 'purchaseInvoiceNo', 'Purchase Invoice', {
      businessId: grc.businessId, locationId: grc.locationId, finYear: grc.finYear,
    }),
    purchaseDate: new Date(), taxableValue, igstTotal,
    totalQuantity: items.reduce((sum, item) => sum + item.qty, 0),
    netPurchaseAmt: taxableValue + igstTotal, totalPayable: taxableValue + igstTotal, items,
  });
  grc.purchaseInvoiceId = invoice._id;
  if ((!Array.isArray(grc.grcItems) || grc.grcItems.length === 0) && rawRows.length > 0) {
    const origins = rawRows.filter(isGrcOriginUnit);
    grc.grcItems = (origins.length ? origins : rawRows).map((u) => buildGrcItemSnapshot(u, rawRows));
  }
  await grc.save();

  /* Billing the GRC is the point its value is final, so its journal is
     confirmed here too - a GRC whose posting failed earlier (no mapping yet)
     gets another attempt rather than staying out of the books forever. */
  await trySyncGrcPosting(id, { actor: session });

  return json({ ok: true, id: String(invoice._id), purchaseInvoiceNo: invoice.purchaseInvoiceNo });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const no = await grcDenied(session, id, [PERM.DELETE]);
  if (no) return no;

  const grc = await Grc.findById(id).lean();
  if (!grc) return json({ error: 'GRC not found' }, 404);

  /* ---- Latest-only check: only the most recent GRC can be deleted --------
   
     All other GRCs must be cancelled instead of deleted. This preserves the
     audit trail and prevents gaps in the document sequence. */
  const latest = await isLatestGrc(id, grc);
  if (!latest) {
    return json({
      error: 'Cannot delete a non-latest GRC. Only the most recently created GRC in this scope can be deleted. Use the CANCEL option instead.',
      code: 'NOT_LATEST_GRC'
    }, 422);
  }

  /* ---- Dependency check: refuse if stock has moved downstream ------------
   
     A GRC can only be deleted if NONE of its stock has been transferred to
     any other location via Stock Transfer, Inter-Company, or Inter-Store
     transactions. This check must run for BOTH delete and cancel operations. */
  const { hasTransfers, transfers } = await checkGrcDependencies(id, grc.grcNumber);
  if (hasTransfers) {
    const transferList = transfers
      .slice(0, 5)
      .map(t => `${t.type}: ${t.refNo}`)
      .join(', ');
    
    return json({
      error: 'Cannot delete this GRC because stock from this GRC has already been transferred. Please check the related stock transfer transactions.',
      details: transferList + (transfers.length > 5 ? ` and ${transfers.length - 5} more` : ''),
      transfers: transfers.slice(0, 10),
      code: 'HAS_TRANSFERS'
    }, 422);
  }

  const lock = await evaluateGrcLock(id, { grc, checkTransfers: false });
  if (lock.locked) {
    return json({
      error: lock.message,
      code: lock.hasPurchaseInvoice ? 'HAS_PURCHASE_INVOICE' : 'GRC_LOCKED',
      grcLock: lock,
    }, 409);
  }

  /* Deleting a receipt takes its value out of the books by REVERSING the
     journal, not by deleting it - the stock and the money that moved are
     history, and history is offset, never erased. Done before the document
     goes, while it still carries the figures the journal was built from. */
  await reverseGrcPosting(id, { reason: 'GRC deleted' });

  await Grc.findByIdAndDelete(id);
  return json({ ok: true });
}

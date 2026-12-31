import { storeDisplayLines, storeDocumentParties } from '@/lib/storeDocumentView';
import { resolveLineGst } from '@/lib/storeGst';
import StoreInvoiceDraft from '@/models/StoreInvoiceDraft';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import { applyStoreTotals, r2 } from '@/lib/storeSell';
import { buildChallanLines } from '@/lib/isDeliveryChallan';
import StockPoint from '@/models/StockPoint';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { isCashierRole } from '@/lib/roles';
import StoreDeliveryChallan, { DC_STATUS, MODULE } from '@/models/StoreDeliveryChallan';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import { restoreDespatchedStock } from '@/lib/storeStock';
import { quoteStoreInvoiceLine, storeCustomerPricing } from '@/lib/storeProfitSharing';
import { deriveReceivingStatus, deriveInvoiceStatus } from '@/lib/interStoreWorkflow';
import CompanyLocation from '@/models/CompanyLocation';
import { assertDocumentLocationAccess, getSessionLocationAccess, resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { loadInvoiceParties } from '@/lib/gstzen/invoiceMapper';
import { withTransaction } from '@/lib/inventory';
import { ChallanStockError, challanStockResponse, releaseChallanReservations, requireReservationTransaction, syncChallanReservations } from '@/lib/deliveryChallanReservations';

/* /api/is-delivery-challan/<id> - read one, edit its header, delete one. */

const SCREEN = { screen: SCREENS.IS_DELIVERY_CHALLAN, label: 'inter store delivery challans' };
const json = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ doc: null }, 404);

  await dbConnect();
  const doc = await StoreDeliveryChallan.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  if (isCashierRole(session.role)) {
    const query = new URL(req.url).searchParams;
    if (query.has('dispatch') || query.has('invoicePreview')) return json({ error: 'Forbidden' }, 403);
    if (doc.module !== MODULE || !doc.toLocationId) return json({ doc: null }, 404);
    const scope = await resolveAuthorizedScope(session, {
      businessId: doc.toBusinessId,
      locationId: doc.toLocationId,
      requireLocation: true,
    });
    if (!scope.ok) return scopeErrorResponse(scope);
    const screen = SCREENS.IS_DELIVERY_CHALLAN_RECEIVED;
    const permission = { session, screen, businessId: scope.businessId, locationId: scope.locationId };
    const denied = await screenDenial({ ...permission, action: PERM.READ });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);
    const [items, parties, invoices, printDenied] = await Promise.all([
      storeDisplayLines(doc, { challan: true, inwardSummary: true }),
      storeDocumentParties(doc),
      StoreSalesInvoice.find({
        module: MODULE,
        $or: [{ deliveryChallanIds: doc._id }, ...(doc.salesInvoiceId ? [{ _id: doc.salesInvoiceId }] : [])],
      }).select('invoiceNo status').sort({ invoiceDate: 1, _id: 1 }).lean(),
      screenDenial({ ...permission, action: PERM.DOWNLOAD }),
    ]);
    return json({
      inwardSummary: true,
      mayPrint: !printDenied,
      doc: {
        dcNo: doc.dcNo,
        dcDate: doc.dcDate,
        ...(doc.dcType === 'return' ? { dcType: doc.dcType, returnReason: doc.returnReason } : {}),
        fromBusinessName: parties.seller?.businessPrintName || parties.seller?.name || '',
        toBusinessName: parties.buyer?.businessPrintName || parties.buyer?.name || '',
        fromLocationName: parties.source?.name || '',
        toLocationName: parties.destination?.name || doc.toLocationName || '',
        receivingStatus: deriveReceivingStatus(doc),
        invoiceStatus: deriveInvoiceStatus(doc, invoices),
        salesInvoiceNo: invoices.map(invoice => invoice.invoiceNo).filter(Boolean).join(', '),
        items,
      },
    });
  }

  const locDenied = await assertDocumentLocationAccess(session, doc, {
    locationKeys: ['locationId', 'toLocationId', 'fromLocationId'],
  });
  if (locDenied) return locDenied;

  const access = await getSessionLocationAccess(session);
  const docDestBiz = doc.toBusinessId || (await CompanyLocation.findById(doc.toLocationId).select('businessId').lean())?.businessId;
  const isSenderAllowed = access.unrestricted || access.allowedBusinessIds.includes(String(doc.businessId || ''));
  const isReceiverAllowed = docDestBiz && (access.unrestricted || access.allowedBusinessIds.includes(String(docDestBiz)));
  const permCheckBiz = isSenderAllowed ? doc.businessId : docDestBiz;
  const permCheckScreen = isSenderAllowed ? SCREEN.screen : SCREENS.IS_DELIVERY_CHALLAN_RECEIVED;

  let denied = await screenDenial({
    session, label: SCREEN.label, screen: permCheckScreen, action: PERM.READ, businessId: permCheckBiz,
  });
  if (denied && isSenderAllowed && isReceiverAllowed) {
    denied = await screenDenial({
      session, label: SCREEN.label, screen: SCREENS.IS_DELIVERY_CHALLAN_RECEIVED, action: PERM.READ, businessId: docDestBiz,
    });
  }
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  doc.reservationStatus = doc.status === DC_STATUS.INVOICED ? 'Completed / Transferred'
    : doc.reservationHistory?.length && [DC_STATUS.PENDING, DC_STATUS.PARTIAL].includes(doc.status)
      ? 'Reserved · Pending Sales Invoice' : null;
  const query = new URL(req.url).searchParams;
  if (query.get('invoicePreview') === '1') {
    const sourceDenied = await assertDocumentLocationAccess(session, doc, { locationKeys: ['locationId'] });
    if (sourceDenied) return sourceDenied;
    const invoiceDenied = await screenDenial({ session, screen: SCREENS.IS_SALES_INVOICE, action: PERM.CREATE, businessId: doc.businessId });
    if (invoiceDenied) return json({ error: invoiceDenied.message, code: invoiceDenied.code }, 403);
    if (doc.status === 'cancelled' || doc.status === 'invoiced' || (doc.postingStage !== 'invoice' && !doc.receivedAt)) {
      return json({ error: 'This DC is no longer eligible.' }, 409);
    }
    doc.items = await storeDisplayLines(doc);
    if (doc.postingStage === 'invoice') {
      doc.draft = await StoreInvoiceDraft.findById(String(session.id) + '/' + String(doc._id)).lean();
      const destination = await CompanyLocation.findById(doc.toLocationId).select('businessId gstin').lean();
      try {
        const pricing = await storeCustomerPricing({ toBusinessId: destination?.businessId, gstin: doc.customerGstn || destination?.gstin });
        if (pricing?.sharePct != null) {
          doc.items = await Promise.all(doc.items.map(line => quoteStoreInvoiceLine(doc, line, pricing.sharePct)));
          doc.usesInvoiceRates = true;
        }
      } catch (err) {
        doc.invoicePricingError = err.message;
      }
      if (!doc.usesInvoiceRates && !doc.invoicePricingError) doc.items = await Promise.all(doc.items.map(async line => ({
        ...line,
        gstPct: (await resolveLineGst({
          businessId: doc.businessId, documentMode: doc.gstMode,
          line: { ...line, qty: line.qty - (line.billedQty || 0) },
        })).gstPct,
      })));
    }
  }
  if (query.get('documentView') === '1' || query.get('dispatch') === '1') {
    const invoiceDenied = await screenDenial({ session, screen: SCREENS.IS_SALES_INVOICE, action: PERM.READ, businessId: doc.businessId });
    const [items, parties, invoices, registration, purchaseInvoice, sourcePurchaseInvoice] = await Promise.all([
      query.get('dispatch') === '1' ? [] : storeDisplayLines(doc, { challan: true }),
      query.get('dispatch') === '1' ? null : storeDocumentParties(doc, { challan: true }),
      StoreSalesInvoice.find({
        $or: [{ deliveryChallanIds: doc._id }, ...(doc.salesInvoiceId ? [{ _id: doc.salesInvoiceId }] : [])],
        module: 'interStoreSell',
      })
        .select('invoiceNo invoiceDate taxableValue igstTotal cgstTotal sgstTotal netValue status receivingStatus gstzen.provider gstzen.environment einvoice.required einvoice.status ewayBill.required ewayBill.status ewayBill.validTill')
        .sort({ invoiceDate: 1, _id: 1 }).lean(),
      doc.postingStage === 'invoice' && doc.returnDispatchMode !== 'purchaseReturn' && process.env.GSTZEN_ENABLED === 'true'
        ? loadInvoiceParties(doc).then(parties => parties.registration) : null,
      doc.purchaseInvoiceId
        ? PurchaseInvoice.findById(doc.purchaseInvoiceId).select('purchaseInvoiceNo purchaseDate netPurchaseAmt status').lean()
        : PurchaseInvoice.findOne({ sourceType: 'interStoreSell', deliveryChallanId: doc._id }).select('purchaseInvoiceNo purchaseDate netPurchaseAmt status').lean(),
      doc.sourcePurchaseInvoiceId
        ? PurchaseInvoice.findById(doc.sourcePurchaseInvoiceId).select('purchaseInvoiceNo vendorDocNo purchaseDate').lean()
        : null,
    ]);
    const incomplete = invoices.some(invoice => invoice.gstzen?.provider && (
      !invoice.einvoice?.status || !invoice.ewayBill?.status
      || (invoice.einvoice.required && (invoice.einvoice.status !== 'GENERATED' || invoice.gstzen.environment !== 'production'))
      || (invoice.ewayBill.required && (invoice.ewayBill.status !== 'GENERATED' || invoice.gstzen.environment !== 'production'
        || !invoice.ewayBill.validTill || +invoice.ewayBill.validTill <= Date.now()))
    ));
    const dispatchHold = registration?.enabled && (doc.status !== DC_STATUS.INVOICED || !invoices.length)
      ? 'Post the sales invoice for all challan quantities before dispatch.'
      : incomplete ? 'Complete statutory registration and obtain any required valid E-Way Bill before dispatch.' : '';
    if (query.get('dispatch') === '1') return dispatchHold ? json({ error: dispatchHold }, 409) : json({ ok: true });
    const salesInvoices = invoices.map(({ gstzen, einvoice, ewayBill, ...invoice }) => invoice);
    return json({
      doc: {
        ...doc,
        items,
        derivedReceivingStatus: deriveReceivingStatus(doc),
        derivedInvoiceStatus: deriveInvoiceStatus(doc, salesInvoices),
        linkedPurchaseInvoice: purchaseInvoice || null,
        sourcePurchaseInvoice: sourcePurchaseInvoice || null,
      },
      parties,
      salesInvoices,
      dispatchHold,
    });
  }
  return json({ doc: { ...doc, _id: String(doc._id) } });
}

/* EDITING - header detail only, and only while nobody has acted on it.

   The LINES are deliberately not editable: they are the record of stock that
   has already left the source store, and a Sales Invoice may already have
   claimed them. Rewriting a quantity here would leave the barcode rows and
   the movement ledger describing goods this document no longer lists.
   Changing what was shipped means deleting this challan (which restores the
   stock) and raising a corrected one. */
export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Not found' }, 404);

  const body = await req.json();
  await dbConnect();

  const existing = await StoreDeliveryChallan.findById(id).lean();
  if (!existing) return json({ error: 'Not found' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, existing, {
    locationKeys: existing.postingStage === 'invoice' ? ['locationId'] : ['locationId', 'toLocationId', 'fromLocationId'],
  });
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...SCREEN, action: PERM.UPDATE, businessId: existing.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (existing.unacceptedReturnInvoiceIds?.length || existing.returnDispatchMode === 'purchaseReturn') {
    return json({ error: 'This return challan records dispatched stock and cannot be edited.' }, 409);
  }
  if (existing.receivedAt || existing.salesInvoiceId) {
    return json(
      {
        error: existing.salesInvoiceId
          ? 'This challan is on a Sales Invoice and cannot be edited.'
          : 'The destination store has received this challan and it cannot be edited. Raise a Sales Return for a correction.',
      },
      409
    );
  }

  const patch = { updatedBy: session.name || session.email || '' };
  if (body.data?.remarks !== undefined) patch.remarks = String(body.data.remarks || '');
  if (body.data?.stockPointId !== undefined && existing.postingStage === 'invoice') {
    const point = body.data.stockPointId;
    if (!isValidObjectId(point) || !await StockPoint.exists({ _id: point, businessId: existing.businessId, locationId: existing.locationId })) return json({ error: 'Invalid source stock point.' }, 422);
  }
  if (body.data?.stockPointId !== undefined) {
    patch.stockPointId = isValidObjectId(body.data.stockPointId) ? body.data.stockPointId : null;
  }

  /* Full line-list update: the edit screen sends every row it wants kept -
     known lineIds update qty/remarks in place, anything else is validated
     and priced as a NEW barcode through the same builder the create route
     uses. Lines absent from the payload are removed. Only invoice-stage
     challans qualify: a dispatched/received one already has stockMoves
     written against its lines and must not have them rewritten. */
  /* Barcode lines may change only while the challan is completely unbilled.
     partially_invoiced / received already have billedQty claimed by a Sales
     Invoice - rewriting qty or removing a line there would leave the invoice
     describing goods this document no longer lists. */
  const linesEditable = existing.postingStage === 'invoice' && existing.status === DC_STATUS.PENDING;
  const linesLockedError = existing.postingStage === 'invoice'
    ? 'This Delivery Challan has already been invoiced. Barcode items cannot be modified.'
    : 'Barcode items on this challan can no longer be edited.';
  if (Array.isArray(body.data?.items)) {
    if (!linesEditable) {
      return json({ error: linesLockedError }, 409);
    }
    if (!body.data.items.length) return json({ error: 'Add at least one barcode item' }, 422);
    const keepById = new Map((existing.items || []).map(line => [String(line.lineId), line]));
    const source = challanSourceFilter({
      businessId: existing.businessId, locationId: existing.locationId,
      stockPoint: String(patch.stockPointId || existing.stockPointId),
    });
    let builtLines;
    try {
      builtLines = await buildChallanLines({
        items: body.data.items, sourceFilter: source,
        businessId: existing.businessId, keepById, dcId: existing._id,
      });
    } catch (err) {
      if (err instanceof ChallanStockError) return challanStockResponse(err);
      throw err;
    }
    const { built, errors: lineErrors } = builtLines;
    if (Object.keys(lineErrors).length) return json({ errors: lineErrors }, 422);
    const totals = applyStoreTotals(built, {
      mode: existing.gstMode,
      discountPercent: existing.discountPercent,
      roundOffDiscountAmt: existing.roundOffDiscountAmt,
    });
    const { calc, ...stored } = totals;
    Object.assign(patch, stored);
  } else if (existing.postingStage === 'invoice' && (body.data?.quantities || patch.stockPointId)) {
    if (!linesEditable) return json({ error: linesLockedError }, 409);
    const quantities = body.data?.quantities || {};
    const items = existing.items.map(line => ({ ...line, qty: Number(quantities[line.lineId] ?? line.qty) }));
    const source = challanSourceFilter({ businessId: existing.businessId, locationId: existing.locationId, stockPoint: String(patch.stockPointId || existing.stockPointId) });
    for (const line of items) {
      const rows = await BarcodeLabel.find({
        ...source, $or: [{ barcodeNo: line.barcodeNo }, { barcodeGenerated: line.barcodeNo }],
        status: BARCODE_STATUS.IN_STOCK, qtyNum: { $gt: 0 },
      }).select('qtyNum').lean();
      const available = r2(rows.reduce((sum, row) => sum + row.qtyNum, 0));
      if (!(line.qty > 0) || r2(line.qty) !== line.qty || line.qty > available) {
        return json({ error: 'Invalid or unavailable quantity for ' + line.barcodeNo }, 422);
      }
    }
    const totals = applyStoreTotals(items, { mode: existing.gstMode, discountPercent: existing.discountPercent, roundOffDiscountAmt: existing.roundOffDiscountAmt });
    const { calc, ...stored } = totals;
    Object.assign(patch, stored);
  }

  const guard = { _id: existing._id, salesInvoiceId: null, receivedAt: null,
    status: linesEditable ? DC_STATUS.PENDING : { $ne: DC_STATUS.CANCELLED }, ...(existing.updatedAt ? { updatedAt: existing.updatedAt } : {}) };
  let result;
  try {
    if (linesEditable) result = await withTransaction(async (dbSession) => {
      requireReservationTransaction(dbSession);
      const updated = await StoreDeliveryChallan.updateOne(guard, { $set: patch }, { session: dbSession });
      if (updated.matchedCount) await syncChallanReservations({ ...existing, ...patch }, {
        session: dbSession, user: session, event: 'edited',
      });
      return updated;
    });
    else result = await StoreDeliveryChallan.updateOne(guard, { $set: patch });
  } catch (err) {
    if (err instanceof ChallanStockError) return challanStockResponse(err);
    throw err;
  }
  if (!result.matchedCount) return json({ error: 'This challan can no longer be edited.' }, 409);
  return json({ ok: true, id });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ ok: true });

  await dbConnect();
  const existing = await StoreDeliveryChallan.findById(id).lean();
  if (!existing) return json({ ok: true });

  const locDenied = await assertDocumentLocationAccess(session, existing, {
    locationKeys: existing.postingStage === 'invoice' ? ['locationId'] : ['locationId', 'toLocationId', 'fromLocationId'],
  });
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...SCREEN, action: PERM.DELETE, businessId: existing.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (existing.returnDispatchMode === 'purchaseReturn') {
    return json({ error: 'Use Delivery Challan Received to accept or reject this dispatched Purchase Return.' }, 409);
  }

  if (existing.salesInvoiceId) {
    return json(
      { error: 'This challan is on an Inter Store Sales Invoice. Delete that invoice first.' },
      409
    );
  }

  /* Once the destination store has the goods, this document is the record of
     its receipt. Deleting it would leave stock at the far end that nothing
     explains, so it is refused - a return is the way back from there. */
  if (existing.receivedAt) {
    return json(
      { error: 'The destination store has already received this challan. Raise a Sales Return instead of deleting it.' },
      409
    );
  }

  if (existing.postingStage === 'invoice') {
    let result;
    try {
      result = await withTransaction(async (dbSession) => {
        requireReservationTransaction(dbSession);
        const updated = await StoreDeliveryChallan.updateOne(
          { _id: id, salesInvoiceId: null, status: DC_STATUS.PENDING },
          { $set: { status: DC_STATUS.CANCELLED, updatedBy: session.name || session.email || '' } },
          { session: dbSession },
        );
        if (updated.modifiedCount) await releaseChallanReservations(existing._id, { session: dbSession, user: session });
        return updated;
      });
    } catch (err) {
      if (err instanceof ChallanStockError) return challanStockResponse(err);
      throw err;
    }
    return result.modifiedCount || existing.status === 'cancelled'
      ? json({ ok: true }) : json({ error: 'This challan changed. Reload it before cancelling.' }, 409);
  }
  /* the goods left the source store but never arrived - put them back */
  await restoreDespatchedStock({ challan: existing, user: session });
  await StoreDeliveryChallan.findByIdAndDelete(id);

  return json({ ok: true });
}

import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import StockPoint from '@/models/StockPoint';
import StoreInvoiceReversal from '@/models/StoreInvoiceReversal';
import StoreInvoiceDraft from '@/models/StoreInvoiceDraft';
import StoreSalesInvoice, { MODULE } from '@/models/StoreSalesInvoice';
import StoreDeliveryChallan, { DC_STATUS } from '@/models/StoreDeliveryChallan';
import CompanyLocation from '@/models/CompanyLocation';
import DocSetup from '@/models/DocSetup';
import { nextDocNumber, nextSeriesNumber } from '@/lib/docnumber';
import { applyStoreTotals, finalPayableRounding, GST_MODE, r2 } from '@/lib/storeSell';
import { listStoreDocs } from '@/lib/storeDocList';
import { storeDisplayLines, storeInvoiceForDisplay } from '@/lib/storeDocumentView';
import { resolveLineGst } from '@/lib/storeGst';
import { withTransaction } from '@/lib/inventory';
import { ChallanStockError, challanStockResponse, validateChallanReservations } from '@/lib/deliveryChallanReservations';
import { postStoreInvoiceLine } from '@/lib/storeStock';
import { createPurchaseInvoiceFromInvoice } from '@/lib/interStoreWorkflow';
import { postStoreSharingJournal, priceStoreStock, sharedStoreInvoiceLine, storeCustomerPricing } from '@/lib/storeProfitSharing';
import { businessOfLocation } from '@/lib/storeLocations';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { salesInvoiceRounding } from '@/lib/gstzen/salesInvoiceRounding';
import { transportDetails } from '@/lib/gstzen/invoiceMapper';
import { gstzenQueueFields, isGstzenEnabled, makeInvoiceReady, statutorySummary } from '@/lib/gstzen/service';

/* /api/is-sales-invoice - list + raise.

   RAISED FROM THE CHALLAN'S SAVED LINES. The request names challans (and,
   optionally, particular lines with a quantity for a partial bill); it never
   posts item details. The lines are copied out of the stored documents, so an
   invoice cannot describe goods the challan did not carry.

   DUPLICATE BILLING. Every challan line carries `billedQty`. The copy is
   capped by what is left, and the increment is a compare-and-set on the value
   this request read - if somebody else billed the same unit in between, the
   update matches nothing, the invoice is removed again and the request is
   refused. That is the same guarded-claim pattern the Inter Company invoice
   uses, and it is what makes a double-click safe.

   GST is recomputed here from the line quantity and rate. The percentage on
   the line came from the HSN master when the challan was raised; a line that
   somehow has no percentage is resolved again. */

const SCREEN = { screen: SCREENS.IS_SALES_INVOICE, label: 'inter store sales invoices' };
const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req) {
  return listStoreDocs(req, {
    Model: StoreSalesInvoice,
    ...SCREEN,
    dateField: 'invoiceDate',
    searchFields: ['invoiceNo', 'toLocationName', 'customerName', 'remarks'],
    sortKeys: ['invoiceNo', 'invoiceDate', 'totalQty', 'netValue', 'status', 'customerName'],
    refs: ['locationId', 'toLocationId'],
    mapRow: (row) => ({
      ...storeInvoiceForDisplay(row), statutory: statutorySummary(row),
    }),
    /* raised BY the selling store, addressed TO the buying store - visible
       from either end of the transfer */
    fromField: 'locationId',
    toField: 'toLocationId',
  });
}

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json();
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session, ...SCREEN, action: PERM.CREATE, businessId: scope.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const data = body.data || {};
  if ((data.intent && !['draft','post'].includes(data.intent)) || data.status) return json({ error: 'Invalid invoice action.' }, 422);
  const requestedChallans = Array.isArray(data.deliveryChallanIds) ? data.deliveryChallanIds : [];
  const challanIds = [...new Set(requestedChallans.filter(isValidObjectId).map(String))];
  if (challanIds.length !== requestedChallans.length) return json({ error: 'Select each valid Delivery Challan only once.' }, 422);

  if (!isValidObjectId(body.business)) return json({ error: 'Select a business in the top bar first.' }, 422);
  if (!isValidObjectId(body.location)) return json({ error: 'Select the selling store.' }, 422);
  if (!challanIds.length) return json({ error: 'Select at least one Delivery Challan to invoice.' }, 422);
  if (!data.invoiceDate || !Number.isFinite(new Date(data.invoiceDate).valueOf())) return json({ error: 'Invoice Date is required.' }, 422);

  let validatedTransport = null;
  if (data.transport && typeof data.transport === 'object' && Object.values(data.transport).some((v) => String(v ?? '').trim() !== '')) {
    try {
      const cleanTransport = Object.fromEntries(
        ['mode', 'distance', 'transporterId', 'transporterName', 'vehicleNo', 'vehicleType', 'documentNo', 'documentDate']
          .map((key) => [key, String(data.transport[key] ?? '').trim().slice(0, 100)])
      );
      transportDetails(cleanTransport);
      validatedTransport = cleanTransport;
    } catch (err) {
      return json({ error: err.message || 'Check transport details for E-Way Bill.' }, 422);
    }
  }

  /* the selling store must belong to the business named in the top bar */
  const sellerBranch = await businessOfLocation(body.location);
  if (sellerBranch && String(sellerBranch) !== String(body.business)) {
    return json(
      { error: 'The selling store belongs to another business - select that business in the top bar.' },
      422
    );
  }

  const challans = await StoreDeliveryChallan.find({
    _id: { $in: challanIds },
    module: 'interStoreSell',
    businessId: body.business,
    locationId: body.location,
  }).lean();

  if (challans.length !== challanIds.length) {
    return json({ error: 'One of the selected challans was not found for this store.' }, 422);
  }

  /* The buying store chosen on the form must be the store the challans were
     addressed to - a submit that names another one was built from a stale
     list. */
  if (data.toLocationId && isValidObjectId(data.toLocationId)) {
    const wrongStore = challans.find((c) => String(c.toLocationId) !== String(data.toLocationId));
    if (wrongStore) {
      return json(
        { error: 'Challan ' + (wrongStore.dcNo || '') + ' was not despatched to the selected Buying Store.' },
        422
      );
    }
  }

  const posting = challans[0].postingStage === 'invoice';
  const baseMode = challans[0].gstMode || GST_MODE.CGST_SGST;
  const baseFinYear = String(challans[0].finYear || '');
  const baseGstin = String(challans[0].customerGstn || '').trim().toUpperCase();

  if (challans.some((c) => c.dcType === 'return')) {
    return json({ error: 'Return Delivery Challans cannot be converted into a Sales Invoice.' }, 422);
  }
  if (challans.some(c => String(c.toLocationId) !== String(challans[0].toLocationId)
    || (c.postingStage === 'invoice') !== posting
    || c.status === DC_STATUS.CANCELLED
    || (c.gstMode || GST_MODE.CGST_SGST) !== baseMode
    || (baseFinYear && c.finYear && String(c.finYear) !== baseFinYear)
    || (baseGstin && c.customerGstn && String(c.customerGstn).trim().toUpperCase() !== baseGstin)
    || (!posting && !c.receivedAt))) {
    return json({ error: 'Selected challans must belong to the same destination store, GST mode, financial year, and dispatch stage.' }, 422);
  }
  if (posting && (typeof data.postingKey !== 'string' || !/^[a-zA-Z0-9-]{16,80}$/.test(data.postingKey))) {
    return json({ error: 'Re-import the challan before posting.' }, 422);
  }
  const keyScope = { businessId: body.business, locationId: body.location, postingKey: data.postingKey };
  const lineKey = (challanId, lineId) => `${challanId}|${lineId}`;
  function retryResponse(existing) {
    const savedQuantities = new Map();
    for (const line of existing.items) {
      const key = lineKey(line.challanId, line.challanLineId);
      savedQuantities.set(key, r2((savedQuantities.get(key) || 0) + line.qty));
    }
    const sameLines = data.lines.length === savedQuantities.size && data.lines.every(line =>
      savedQuantities.get(lineKey(line.challanId, line.lineId)) === line.qty);
    if (!sameLines) return json({ error: 'This posting key was used for another invoice.' }, 409);
    return json({ ok: true, id: String(existing._id), invoiceNo: existing.invoiceNo });
  }
  if (posting) {
    if (!Array.isArray(data.lines) || !data.lines.length || data.lines.some(l => !l || !Number.isFinite(l.qty) || l.qty <= 0 || l.qty !== r2(l.qty))) {
      return json({ error: 'Select valid invoice quantities.' }, 422);
    }
    if (new Set(data.lines.map(line => lineKey(line.challanId, line.lineId))).size !== data.lines.length) {
      return json({ error: 'Each selected challan line must appear once.' }, 422);
    }
    if (data.intent !== 'draft') {
      if (await StoreInvoiceReversal.exists(keyScope)) return json({ error: 'This invoice was reversed. Re-import the DC to create a new invoice.' }, 409);
      const existing = await StoreSalesInvoice.findOne(keyScope).lean();
      if (existing) return retryResponse(existing);
    }
  }
  /* an optional [ { challanId, lineId, qty } ] allows a partial bill; without
     it every unbilled quantity is billed */
  const wanted = new Map();
  (Array.isArray(data.lines) ? data.lines : []).forEach((l) => {
    if (l && l.lineId && Number(l.qty) > 0) {
      wanted.set(lineKey(l.challanId, l.lineId), r2(l.qty));
    }
  });

  const mode = challans[0].gstMode || GST_MODE.CGST_SGST;
  const lines = [];
  const claims = [];

  for (const challan of challans) {
    for (const item of await storeDisplayLines(challan)) {
      const already = r2(item.billedQty);
      const remaining = r2((Number(item.qty) || 0) - already);
      if (remaining <= 0) continue;

      const key = lineKey(challan._id, item.lineId);
      const ask = wanted.size ? wanted.get(key) : remaining;
      if (!ask) continue;

      if (ask > remaining) {
        return json(
          {
            error: 'Challan ' + (challan.dcNo || '') + ' line ' + (item.barcodeNo || '')
              + ' can only be billed for ' + remaining + ' more.',
          },
          422
        );
      }

      const tax = posting ? await resolveLineGst({ businessId: body.business, documentMode: mode, line: { ...item, qty: ask } }) : null;
      lines.push({

        ...item,
        ...(tax ? { gstPct: tax.gstPct } : {}),
        lineId: String(item.lineId),
        challanLineId: String(item.lineId),
        challanId: String(challan._id),
        dcNo: challan.dcNo || '',
        stockPointId: challan.stockPointId || null,
        toStockPointId: challan.toStockPointId || null,
        locationId: challan.locationId,
        toLocationId: challan.toLocationId,
        qty: ask,
        billedQty: 0,
        returnedQty: 0,
        debitedQty: 0,
        stockMoves: undefined,
      });

      claims.push({ challanId: String(challan._id), lineId: String(item.lineId), qty: ask, before: already, originalQty: item.qty });
    }
  }

  if (!lines.length) {
    return json({ error: 'Nothing left to bill on the selected challans.' }, 422);
  }
  const billedChallanIds = new Set(lines.map(line => line.challanId));
  const billedChallans = challans.filter(challan => billedChallanIds.has(String(challan._id)));

  const destination = await CompanyLocation.findById(challans[0].toLocationId).lean();

  const totals = applyStoreTotals(lines, { mode });

  const draftId = String(session.id) + '/' + String(challans[0]._id);
  if (data.intent === 'draft') {
    if (!posting || challans.length !== 1 || lines.length !== data.lines.length) return json({ error: 'Select one eligible DC.' }, 422);
    await StoreInvoiceDraft.updateOne({ _id: draftId }, { $set: {
      invoiceDate: data.invoiceDate, remarks: String(data.remarks || ''), lines: lines.map(l => ({ lineId: l.lineId, qty: l.qty })),
    } }, { upsert: true });
    return json({ ok: true, draft: true });
  }
  const invoice = {
    module: MODULE,
    businessId: body.business,
    locationId: body.location,
    finYear: body.finYear || '',
    toLocationId: challans[0].toLocationId,
    toLocationName: challans[0].toLocationName || destination?.name || '',
    customerGstn: challans[0].customerGstn || destination?.gstin || '',
    customerAddress: challans[0].customerAddress || '',
    invoiceDate: new Date(data.invoiceDate),
    deliveryChallanIds: billedChallans.map(challan => challan._id),
    deliveryChallanNos: billedChallans.map(challan => challan.dcNo).filter(Boolean),
    gstMode: mode,
    taxableValue: totals.taxableValue,
    igstTotal: totals.igstTotal,
    cgstTotal: totals.cgstTotal,
    sgstTotal: totals.sgstTotal,
    roundOff: totals.roundOff,
    totalQty: totals.totalQty,
    netValue: totals.netValue,
    remarks: String(data.remarks || ''),
    status: 'confirmed',
    items: totals.items,
    createdBy: session.name || session.email || '',
  };

  const hasDocSetup = await DocSetup.exists({
    documentType: 'Inter Store Sales Invoice',
    ...(body.business ? { $or: [{ businessId: body.business }, { companyId: body.business }] } : {}),
    ...(body.finYear ? { finYear: body.finYear } : {}),
    status: { $ne: false },
  });
  const allocateInvoiceNo = (dbSession = null) => (
    hasDocSetup
      ? nextDocNumber(StoreSalesInvoice, 'invoiceNo', 'Inter Store Sales Invoice', {
        businessId: body.business, locationId: body.location, finYear: body.finYear || '',
      }, dbSession)
      : nextSeriesNumber(StoreSalesInvoice, 'invoiceNo', 'ISSI/', {
        scope: { businessId: body.business, locationId: body.location, finYear: body.finYear || '' },
        pad: 4,
      }, dbSession)
  );

  if (posting) {
    if (lines.length !== data.lines.length) return json({ error: 'Some selected DC lines are no longer eligible.' }, 409);
    if (billedChallans.length !== challans.length) return json({ error: 'Each selected Delivery Challan must have a line eligible for invoicing.' }, 409);
    invoice._id = new Types.ObjectId();
    invoice.postingKey = data.postingKey;
    invoice.stockReceiptDeferred = true;
    if (!destination?.businessId) return json({ error: 'Destination business is unavailable.' }, 422);
    if (billedChallans.some(challan => challan.toBusinessId && String(challan.toBusinessId) !== String(destination.businessId))) {
      return json({ error: 'The receiving business changed on a selected Delivery Challan.' }, 422);
    }
    invoice.toBusinessId = destination.businessId;
    try {
      await withTransaction(async (dbSession) => {
        if (!dbSession) throw new Error('Invoice posting requires database transactions.');
        if (await StoreInvoiceReversal.exists(keyScope).session(dbSession)) throw new Error('This invoice was reversed. Re-import the DC.');
        const customer = await storeCustomerPricing({ toBusinessId: invoice.toBusinessId, gstin: invoice.customerGstn }, dbSession);
        const sharePct = customer?.sharePct ?? null;
        const priceStock = sharePct === null ? undefined : (row) => priceStoreStock(row, {
          businessId: invoice.businessId, sharePct,
        });
        for (const challan of billedChallans) {
          const current = await StoreDeliveryChallan.findOne({ _id: challan._id,
            postingStage: 'invoice', status: { $in: [DC_STATUS.PENDING, DC_STATUS.PARTIAL] },
            ...(challan.updatedAt ? { updatedAt: challan.updatedAt } : {}),
          }).session(dbSession).lean();
          if (!current) throw new Error('The challan changed. Re-import it before posting.');
          await validateChallanReservations(current, dbSession);
          const sourcePoint = await StockPoint.exists({ _id: challan.stockPointId, businessId: challan.businessId, locationId: challan.locationId }).session(dbSession);
          const destinationPoint = await StockPoint.exists({ _id: challan.toStockPointId, businessId: destination.businessId, locationId: challan.toLocationId }).session(dbSession);
          if (!sourcePoint || !destinationPoint) throw new Error('Check the source and destination stock points on the challan.');
        }
        // Allocate inside the transaction AFTER all challan & reservation checks pass
        // so failed posts never burn an invoice number.
        invoice.invoiceNo = await allocateInvoiceNo(dbSession);
        for (const claim of claims) {
          const challan = challans.find(c => String(c._id) === claim.challanId);
          const updated = await StoreDeliveryChallan.findOneAndUpdate({
            _id: claim.challanId, stockPointId: challan.stockPointId, toStockPointId: challan.toStockPointId, postingStage: 'invoice', status: { $in: [DC_STATUS.PENDING, DC_STATUS.PARTIAL] }, receivingStatus: { $ne: 'rejected' },
            items: { $elemMatch: { lineId: claim.lineId, billedQty: claim.before, qty: claim.originalQty } },
          }, { $inc: { 'items.$.billedQty': claim.qty }, $set: { salesInvoiceId: invoice._id } },
          { new: true, session: dbSession }).lean();
          if (!updated) throw new Error('The challan changed. Re-import it before posting.');
          const status = updated.items.every(l => r2(l.qty - l.billedQty) === 0) ? DC_STATUS.INVOICED : DC_STATUS.PARTIAL;
          await StoreDeliveryChallan.updateOne(
            { _id: updated._id },
            { $set: { status, receivingStatus: 'pending', rejectedAt: null, rejectedBy: '', rejectedUserId: '', rejectionReason: '' } },
            { session: dbSession }
          );
        }
        const billedItems = [];
        for (const line of invoice.items) {
          const challan = challans.find(c => String(c._id) === String(line.challanId));
          const moves = await postStoreInvoiceLine({ invoice, challan, line, user: session, session: dbSession, priceStock });
          if (!priceStock) {
            billedItems.push({ ...line, stockMoves: moves });
            continue;
          }
          for (const move of moves) {
            billedItems.push(sharedStoreInvoiceLine(line, move));
          }
        }
        const posted = { ...invoice, items: billedItems };
        if (customer) Object.assign(posted, { customerId: customer.customerId, customerName: customer.customerName });
        if (priceStock) {
          const { calc, headDiscount, ...sharedTotals } = applyStoreTotals(billedItems, { mode, roundInvoice: false });
          Object.assign(posted, sharedTotals, {
            profitSharingPercent: sharePct,
            profitShareAmount: r2(billedItems.reduce((sum, line) => sum + line.lineProfitShare, 0)),
            profitShareAdjustedAmount: 0,
          });
        }
        Object.assign(posted, salesInvoiceRounding(posted, { allocateLineRoundOff: true })?.fields);
        const payable = finalPayableRounding(posted.netValue);
        posted.payableRounding = payable.adjustment;
        posted.netValue = payable.payableAmount;
        if (priceStock) {
          posted.journalId = await postStoreSharingJournal({
            invoice: posted, reference: posted.invoiceNo, date: posted.invoiceDate, user: session, session: dbSession,
          });
        }
        const ewbValue = Number(posted.netValue) - Number(posted.roundOff || 0) - Number(posted.payableRounding || 0);
        const queueFields = gstzenQueueFields({ auto: false, ewbRequired: ewbValue > 50000 });
        if (validatedTransport && queueFields.gstzen) {
          queueFields.gstzen.transport = validatedTransport;
        }
        await StoreSalesInvoice.create([{ ...posted, ...queueFields }], { session: dbSession });
        const pendingPurchase = await createPurchaseInvoiceFromInvoice({
          dc: billedChallans[0], invoice: posted, linkedDcs: billedChallans, user: session, session: dbSession, pending: true,
        });
        await StoreSalesInvoice.updateOne({ _id: posted._id }, { $set: { purchaseInvoiceId: pendingPurchase._id } }, { session: dbSession });
        // An already-billed portion can have its own purchase. Keep that
        // historical pointer intact and use the reverse links for additional bills.
        await StoreDeliveryChallan.updateMany({
          _id: { $in: posted.deliveryChallanIds }, salesInvoiceId: posted._id, purchaseInvoiceId: null,
        }, { $set: { purchaseInvoiceId: pendingPurchase._id } }, { session: dbSession });
        await StoreInvoiceDraft.deleteMany({ _id: { $in: billedChallans.map(c => String(session.id) + '/' + String(c._id)) } }, { session: dbSession });
      });
    } catch (err) {
      const existing = await StoreSalesInvoice.findOne(keyScope).lean();
      if (existing) return retryResponse(existing);
      if (err instanceof ChallanStockError) return challanStockResponse(err);
      return json({ error: err.message || 'Invoice posting failed.' }, 409);
    }
    return json({ ok: true, id: String(invoice._id), invoiceNo: invoice.invoiceNo });
  }

  if (!invoice.invoiceNo) invoice.invoiceNo = await allocateInvoiceNo();
  const payable = finalPayableRounding(invoice.netValue);
  invoice.payableRounding = payable.adjustment;
  invoice.netValue = payable.payableAmount;
  const correction = salesInvoiceRounding(invoice, { allocateLineRoundOff: true });
  const legacyEwbValue = Number(invoice.netValue) - Number(invoice.roundOff || 0) - Number(invoice.payableRounding || 0);
  const legacyQueueFields = gstzenQueueFields({ ready: false, auto: false, ewbRequired: legacyEwbValue > 50000 });
  if (validatedTransport && legacyQueueFields.gstzen) {
    legacyQueueFields.gstzen.transport = validatedTransport;
  }
  const created = await StoreSalesInvoice.create({ ...invoice, ...correction?.fields, ...legacyQueueFields });

  /* Claim each challan line. A compare-and-set on the billedQty we read: if it
     moved, this invoice was built on stale numbers and must not stand. */
  /* `applied` - not `claims` - is what a rollback may touch. Releasing the
     whole list would decrement lines this request never incremented, and a
     negative billedQty would then let the same unit be billed twice. */
  const applied = [];

  try {
    for (const claim of claims) {
      const res = await StoreDeliveryChallan.collection.updateOne(
        {
          _id: new Types.ObjectId(claim.challanId),
          items: { $elemMatch: { lineId: claim.lineId, billedQty: claim.before } },
        },
        {
          $inc: { 'items.$[l].billedQty': claim.qty },
          $set: { salesInvoiceId: created._id },
        },
        { arrayFilters: [{ 'l.lineId': claim.lineId }] }
      );

      if (!res.modifiedCount) {
        throw new Error(
          'Challan line ' + claim.lineId + ' was billed by another request. Nothing was saved - reload and retry.'
        );
      }
      applied.push(claim);
    }

    /* Invoiced only when nothing on the challan is left unbilled - a partial
       bill keeps it on the Received list, where it can be invoiced again. */
    for (const challan of challans) {
      const fresh = await StoreDeliveryChallan.findById(challan._id).lean();
      if (!fresh) continue;
      const fullyBilled = (fresh.items || []).every(
        (l) => r2((Number(l.qty) || 0) - r2(l.billedQty)) <= 0
      );
      await StoreDeliveryChallan.collection.updateOne(
        { _id: challan._id },
        { $set: { status: fullyBilled ? DC_STATUS.INVOICED : DC_STATUS.RECEIVED } }
      );
    }
  } catch (err) {
    await StoreSalesInvoice.findByIdAndDelete(created._id);
    /* release only the lines this request managed to claim before it failed */
    for (const claim of applied) {
      await StoreDeliveryChallan.collection.updateOne(
        { _id: new Types.ObjectId(claim.challanId) },
        { $inc: { 'items.$[l].billedQty': -claim.qty } },
        { arrayFilters: [{ 'l.lineId': claim.lineId }] }
      );
    }
    return json({ error: err.message || 'Could not raise the invoice.' }, 409);
  }

  await makeInvoiceReady(StoreSalesInvoice, created, { auto: false });
  return json({ ok: true, id: String(created._id), invoiceNo: created.invoiceNo });
}

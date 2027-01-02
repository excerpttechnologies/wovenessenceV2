import PosReturn from '@/models/PosReturn';
import PosInvoice from '@/models/PosInvoice';
import StockPoint from '@/models/StockPoint';
import { isValidObjectId } from 'mongoose';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { loadLegacyIncentiveRules, originalIncentiveSnapshots } from '@/lib/salesIncentiveBilling';
import { originalIncentiveQty, reverseIncentiveSnapshots } from '@/lib/salesIncentiveCalculation';
import { nextDocNumber } from '@/lib/docnumber';
import {
  loadUnits, returnSoldUnits, barcodeCandidates, linesAnswering,
  lineBarcodeSpellings, unitsByCode, InventoryError, BARCODE_STATUS,
} from '@/lib/inventory';
import { stockLocation } from '@/lib/interStoreStockAvailability';
import { isCashierRole } from '@/lib/roles';
import { uomBucketOf } from '@/lib/barcodeUnits';
import { barcodeKey, sameBarcode } from '@/lib/barcodeValue';
import { cashierOwnerId } from '@/lib/posOwnership';
import { activePosTransaction, exchangeAmounts, proratedReturnValue, settlePosRefund } from '@/lib/posFinancials';
import { posLinePricing } from '@/lib/posPricing';
import { round2 } from '@/lib/posRounding';
import { applyReturnLoyaltyReversal } from '@/lib/posReturnLoyalty';

export { round2 };

export const round3 = (v) => {
  const n = Math.round(((Number(v) || 0) + Number.EPSILON) * 1000) / 1000;
  return Object.is(n, -0) ? 0 : n;
};

/**
 * Summarize already-returned quantities per barcode across all prior PosReturn
 * credit notes referencing a given parent POS invoice.
 */
export function returnedQtyByBarcode(priorReturns = []) {
  const qtyByKey = new Map();
  const docsByKey = new Map();
  for (const ret of priorReturns) {
    for (const line of (ret.items || [])) {
      const code = String(line?.barcodeNo || '').trim();
      if (!code) continue;
      const key = barcodeKey(code);
      const q = Number(line?.qty || 0);
      if (q > 0) qtyByKey.set(key, round3((qtyByKey.get(key) || 0) + q));
      const list = docsByKey.get(key) || [];
      if (ret.invoiceNo && !list.includes(ret.invoiceNo)) list.push(ret.invoiceNo);
      docsByKey.set(key, list);
    }
  }
  return { qtyByKey, docsByKey };
}

/**
 * Resolve a scanned barcode/item code against non-return sale lines on a
 * single PosInvoice, returning sold, already-returned, and remaining open qty.
 */
export function soldReturnLines(invoice) {
  const lines = (invoice?.items || []).filter(line => line && !line.isReturn);
  const valued = lines.map(line => ({ ...line, ...computeReturnLineAmounts(line) }));
  const subtotal = round2(valued.reduce((sum, line) => sum + line.netAmount, 0));
  const roundOff = Number(invoice?.roundOff) || 0;
  let running = 0;
  const grouped = new Map();
  for (const [index, line] of valued.entries()) {
    const key = line.barcodeNo ? barcodeKey(line.barcodeNo) : index;
    const creditRoundOff = subtotal > 0 ? proratedReturnValue(roundOff, subtotal, line.netAmount, running) : 0;
    running = round2(running + line.netAmount);
    const creditValue = round2(line.netAmount + creditRoundOff);
    const prior = grouped.get(key);
    if (prior) {
      prior.qty = round3(prior.qty + line.qty);
      prior.netAmount = round2(prior.netAmount + line.netAmount);
      prior.taxAmount = round2(prior.taxAmount + line.taxAmount);
      prior.creditValue = round2(prior.creditValue + creditValue);
    } else grouped.set(key, { ...line, creditValue });
  }
  return [...grouped.values()];
}

export function openSaleQtyForBarcode(invoice, code, candidates = [], priorReturns = []) {
  const soldLines = soldReturnLines(invoice);
  const needle = String(code || '').trim();
  const matched = needle ? linesAnswering(soldLines, needle, candidates) : [];
  const line = matched[0] || soldLines.find((l) => (
    String(l.barcodeNo || '').toLowerCase() === needle.toLowerCase()
    || String(l.itemCode || l.code || '').toLowerCase() === needle.toLowerCase()
  )) || null;
  if (!line) {
    return { line: null, canonicalCode: '', soldQty: 0, returnedQty: 0, availableQty: 0 };
  }
  const canonicalCode = String(line.barcodeNo || '').trim();
  const key = canonicalCode ? barcodeKey(canonicalCode) : '';
  const soldQty = key
    ? round3(soldLines.reduce((sum, l) => (
      l.barcodeNo && barcodeKey(l.barcodeNo) === key ? sum + (Number(l.qty) || 0) : sum
    ), 0))
    : round3(Number(line.qty) || 0);
  const { qtyByKey } = returnedQtyByBarcode(priorReturns);
  const returnedQty = key ? round3(qtyByKey.get(key) || 0) : 0;
  const availableQty = canonicalCode ? Math.max(0, round3(soldQty - returnedQty)) : 0;
  return { line, canonicalCode, soldQty, returnedQty, availableQty };
}

/**
 * Compute GST-inclusive net value, backed-out tax, and taxable amount for a
 * sold line (or partial return fraction of that line) using the till's rule:
 * RSP / rate is already GST-inclusive.
 */
export function computeReturnLineAmounts(soldLine, requestedQty = null, previouslyReturned = 0) {
  const soldQty = round3(Number(soldLine?.qty) || 1);
  const qty = requestedQty === null ? soldQty : round3(Number(requestedQty) || 0);
  const pricing = posLinePricing({ ...soldLine, qty: soldQty });
  const { rate, discountPct } = pricing;
  const storedNet = Number(soldLine?.netAmount ?? NaN);
  const fullLineNet = Number.isFinite(storedNet) && storedNet >= 0
    ? storedNet
    : pricing.netAmount;

  const netAmount = soldQty > 0
    ? proratedReturnValue(fullLineNet, soldQty, qty, previouslyReturned)
    : posLinePricing({ ...soldLine, qty }).netAmount;
  const discountAmt = round2(Math.max(0, rate * qty - netAmount));
  const gst = Number(soldLine?.gst || 0) || 0;
  const storedTax = Number(soldLine?.taxAmount ?? NaN);
  const taxAmount = soldQty > 0 && Number.isFinite(storedTax)
    ? proratedReturnValue(storedTax, soldQty, qty, previouslyReturned)
    : round2(netAmount - netAmount / (1 + gst / 100));
  const taxableAmount = round2(netAmount - taxAmount);

  return { soldQty, qty, rate, discountPct, discountAmt, netAmount, taxAmount, taxableAmount, gst };
}

/**
 * Normalize requested return items from either `items: [{ barcodeNo, qty }]`
 * (supporting partial quantities) or legacy `barcodes: string[]`.
 */
export function parseRequestedReturnItems(data = {}) {
  if (Array.isArray(data.items) && data.items.length > 0) {
    const merged = new Map();
    for (const raw of data.items) {
      const code = String(raw?.barcodeNo || raw?.barcode || '').trim();
      if (!code) continue;
      const qty = round3(Number(raw?.qty ?? raw?.returnQty ?? 0));
      const key = barcodeKey(code);
      const prev = merged.get(key);
      merged.set(key, {
        barcodeNo: prev?.barcodeNo || code,
        qty: round3((prev?.qty || 0) + qty),
      });
    }
    return [...merged.values()];
  }

  const barcodes = [...new Set((data.barcodes || []).map((c) => String(c || '').trim()).filter(Boolean))];
  return barcodes.map((barcodeNo) => ({ barcodeNo, qty: null }));
}

/**
 * Build line items and perform quantity/eligibility validation against the parent
 * PosInvoice and prior PosReturn history, then atomically persist PosReturn and
 * restore BarcodeLabel + StockMovement inside `dbSession`.
 */
export async function executePosReturnInTransaction({
  dbSession,
  invoice,
  requestedItems,
  businessId,
  locationId,
  stockPointId = null,
  finYear = '',
  date = null,
  reason = 'Customer Return',
  notes = '',
  refundMode = 'Cash',
  refundAmount,
  refundPayments,
  replacementSubtotal = null,
  roundReplacement = true,
  returnRequestId,
  customerName = '',
  processedBy = '',
  processedCounterId = null,
  user = null,
  exchangeInvoiceId = null,
  exchangeInvoiceNo = '',
}) {
  // Serialize credits for one invoice, including legacy sold rows whose stock
  // linkage differs. MongoDB retries a concurrent transaction on write conflict.
  const source = await PosInvoice.findOneAndUpdate(
    { _id: invoice._id, businessId: invoice.businessId, locationId: invoice.locationId, ...activePosTransaction },
    { $inc: { returnRevision: 1 } },
    { session: dbSession, new: true, timestamps: false },
  ).select('+incentiveSnapshots').lean();
  if (!source) throw new InventoryError('NOT_FOUND', 'The original invoice is no longer available for return.', { status: 409 });
  invoice = source;

  if (stockPointId && !(isValidObjectId(stockPointId) && await StockPoint.exists({
    _id: stockPointId, businessId: businessId || invoice.businessId, locationId: locationId || invoice.locationId,
  }).session(dbSession))) {
    throw new InventoryError('WRONG_STOCK_POINT', 'The receiving stock point must belong to the selected location.', { status: 422 });
  }

  const soldLinesList = soldReturnLines(invoice).filter(line => line.barcodeNo);

  const scannedCodes = requestedItems.map((r) => r.barcodeNo);
  const candidates = await barcodeCandidates(scannedCodes, {
    businessId: businessId || invoice.businessId,
    lines: soldLinesList,
    session: dbSession,
  });
  const lineOf = (c) => linesAnswering(soldLinesList, c, candidates)[0];

  const notOnInvoice = scannedCodes.filter((c) => !lineOf(c));
  if (notOnInvoice.length) {
    throw new InventoryError(
      'NOT_ON_INVOICE',
      `Not sold on invoice ${invoice.invoiceNo}: ${notOnInvoice.slice(0, 8).join(', ')}. A unit can only be returned against the invoice it was sold on.`,
      { status: 422, skipped: notOnInvoice }
    );
  }

  // Merge by canonical sold barcodeNo in case alternate spellings were supplied
  const resolvedByKey = new Map();
  for (const reqItem of requestedItems) {
    const soldLine = lineOf(reqItem.barcodeNo);
    const canonicalCode = String(soldLine.barcodeNo);
    const key = barcodeKey(canonicalCode);
    const prev = resolvedByKey.get(key);
    const reqQty = reqItem.qty === null ? null : round3((prev?.qty || 0) + Number(reqItem.qty || 0));
    resolvedByKey.set(key, { barcodeNo: canonicalCode, soldLine, qty: reqQty });
  }

  const priorReturns = await PosReturn.find({ parentInvoiceId: invoice._id, ...activePosTransaction })
    .select('invoiceNo items taxableAmount loyaltyPointsReturned loyaltyPointsRestored loyaltySchemeId loyaltySchemeName')
    .session(dbSession || null)
    .lean();
  const { qtyByKey: returnedMap, docsByKey } = returnedQtyByBarcode(priorReturns);
  const legacyRules = invoice.incentiveSnapshots ? null : await loadLegacyIncentiveRules([invoice], dbSession);
  const originalIncentives = originalIncentiveSnapshots(invoice, legacyRules);
  const incentiveSnapshots = [];

  const lines = [];
  for (const [key, entry] of resolvedByKey.entries()) {
    /* the BARCODE-LEVEL sold record (all invoice lines merged), not the
       single line lineOf() matched - qty and netAmount are the barcode's
       totals on this invoice */
    const sold = entry.soldLine;
    const soldQty = round3(Number(sold.qty) || 1);
    const prevReturned = round3(returnedMap.get(key) || 0);
    const availableQty = Math.max(0, round3(soldQty - prevReturned));

    if (availableQty <= 0.0005) {
      const priorNos = (docsByKey.get(key) || []).join(', ');
      throw new InventoryError(
        'ALREADY_RETURNED',
        `Already returned in full: ${entry.barcodeNo}${priorNos ? ` (on ${priorNos})` : ''}.`,
        { status: 409, skipped: [entry.barcodeNo] }
      );
    }

    const askQty = entry.qty === null ? availableQty : round3(entry.qty);
    if (!Number.isFinite(askQty) || askQty <= 0) {
      throw new InventoryError(
        'INVALID_RETURN_QTY',
        `Return quantity for ${entry.barcodeNo} must be greater than zero.`,
        { status: 422, skipped: [entry.barcodeNo] }
      );
    }
    if (uomBucketOf(sold) === 'PCS' && !Number.isInteger(askQty)
      && (sold.uom || sold.uomType || Number.isInteger(soldQty))) {
      throw new InventoryError('INVALID_RETURN_QTY', 'Return whole pieces for ' + entry.barcodeNo + '.', { status: 422 });
    }
    if (askQty > availableQty + 0.0005) {
      throw new InventoryError(
        'EXCEEDS_SOLD_QTY',
        `Cannot return ${askQty} of ${entry.barcodeNo}. Available return quantity is ${availableQty} (Sold: ${soldQty}, Previously Returned: ${prevReturned}).`,
        { status: 422, skipped: [entry.barcodeNo] }
      );
    }

    const amounts = computeReturnLineAmounts(sold, askQty, prevReturned);
    const incentiveQty = originalIncentiveQty(invoice, originalIncentives, entry.barcodeNo, soldQty);
    incentiveSnapshots.push(...reverseIncentiveSnapshots(originalIncentives, entry.barcodeNo, incentiveQty, askQty, prevReturned));
    lines.push({
      originalItemId: sold.itemId ? String(sold.itemId) : '',
      barcodeNo: entry.barcodeNo,
      itemCode: sold.itemCode || sold.code || '',
      code: sold.itemCode || sold.code || '',
      itemName: sold.itemName || sold.name || '',
      description: sold.description || '',
      hsn: sold.hsn || '',
      gst: amounts.gst,
      uom: sold.uom || '',
      uomType: sold.uomType || '',
      qty: askQty,
      soldQty,
      rate: amounts.rate,
      rsp: Number(sold.rsp ?? amounts.rate) || 0,
      discountPct: amounts.discountPct,
      discountAmt: amounts.discountAmt,
      taxAmount: amounts.taxAmount,
      taxableAmount: amounts.taxableAmount,
      netAmount: amounts.netAmount,
      creditValue: proratedReturnValue(sold.creditValue, soldQty, askQty, prevReturned),
      salesPerson: sold.salesPerson || '',
      image: sold.image || '',
    });
  }

  const refundable = round2(lines.reduce((a, l) => a + l.creditValue, 0));
  const totalTax = round2(lines.reduce((a, l) => a + l.taxAmount, 0));
  const totalTaxable = round2(lines.reduce((a, l) => a + l.taxableAmount, 0));

  const refundDue = replacementSubtotal === null ? refundable
    : exchangeAmounts(replacementSubtotal, refundable, refundable, { roundReplacement }).refundDue;
  if (replacementSubtotal !== null && refundDue > 0 && (!refundMode || refundMode === 'Exchange Credit')) {
    throw new InventoryError('REFUND_MODE_REQUIRED', 'Choose how to settle the exchange refund.', { status: 422 });
  }
  let refund;
  try {
    refund = settlePosRefund(refundDue, { mode: refundMode, amount: refundAmount, payments: refundPayments });
  } catch (err) {
    throw new InventoryError(err instanceof RangeError ? 'REFUND_EXCEEDS_TOTAL' : 'INVALID_REFUND', err.message, { status: 422 });
  }

  const codes = lines.map((l) => l.barcodeNo);
  const units = await loadUnits(codes, {
    businessId: businessId || invoice.businessId,
    session: dbSession,
    prefer: BARCODE_STATUS.SOLD,
    locationId: invoice.locationId,
  });
  const unitOf = unitsByCode(codes, units);
  const missing = codes.filter((c, i) =>
    !unitOf.has(barcodeKey(c)) || codes.findIndex((d) => sameBarcode(d, c)) < i);
  if (missing.length) {
    throw new InventoryError(
      'BARCODE_NOT_FOUND',
      `These barcodes are no longer in the system: ${missing.join(', ')}`,
      { status: 422, skipped: missing }
    );
  }

  const doc = {
    businessId: businessId || invoice.businessId,
    locationId: locationId || invoice.locationId,
    stockPointId: stockPointId || null,
    finYear: finYear || invoice.finYear || '',
    date: date ? new Date(date) : new Date(),
    parentInvoice: invoice.invoiceNo || '',
    parentInvoiceId: invoice._id,
    parentInvoiceDate: invoice.date || invoice.createdAt || null,
    parentLocationId: invoice.locationId,
    parentCashierId: invoice.createdByUserId || null,
    parentCashierName: invoice.createdByName || '',
    parentCounterId: invoice.counterId || null,
    processedCounterId: processedCounterId || user?.counterId || null,
    exchangeInvoiceId: exchangeInvoiceId || null,
    exchangeInvoiceNo: exchangeInvoiceNo || '',
    salesChannel: invoice.salesChannel === 'instagram' ? 'instagram' : '',
    customerId: invoice.customerId || null,
    customerName: customerName || '',
    customerContact: invoice.customerContact || '',
    items: lines,
    incentiveSnapshots,
    returnedQty: round3(lines.reduce((a, l) => a + l.qty, 0)),
    returnedCount: lines.length,
    totalAmount: refundable,
    taxAmount: totalTax,
    taxableAmount: totalTaxable,
    ...refund,
    returnRequestId,
    paymentStatus: refund.customerCreditAmount > 0 ? 'Customer Credit'
      : replacementSubtotal !== null && refundDue === 0 ? 'Exchanged'
        : refund.refundAmount === refundDue ? 'Refunded' : 'Part Refunded',
    reason: String(reason || 'Customer Return'),
    notes: String(notes || ''),
    processedByUserId: cashierOwnerId(user),
    processedBy: processedBy || user?.name || user?.email || '',
  };

  doc.invoiceNo = await nextDocNumber(PosReturn, 'invoiceNo', 'POS Return', {
    businessId: doc.businessId,
    locationId: doc.locationId,
    finYear: doc.finYear,
  }, dbSession);

  const [credit] = await PosReturn.create([doc], dbSession ? { session: dbSession } : {});

  /* Loyalty reversal/restore happens once, inside the return transaction,
     before the credit note leaves it. */
  await applyReturnLoyaltyReversal({
    dbSession,
    invoice,
    credit,
    priorReturns,
    createdBy: doc.processedBy || '',
  });

  const invObjId = invoice._id;
  const invStrId = String(invoice._id);
  const tied = await BarcodeLabel.collection.find(
    {
      businessId: String(invoice.businessId),
      $or: [
        { 'sales.invoiceId': { $in: [invObjId, invStrId] } },
        { billingId: { $in: [invObjId, invStrId] } },
      ],
    },
    dbSession ? { session: dbSession } : {}
  ).toArray();
  const atInvoiceStore = (row) => !isCashierRole(user?.role) || (
    (!stockLocation(row) || stockLocation(row) === String(invoice.locationId))
    && (!row.currentBusinessId || String(row.currentBusinessId) === String(invoice.businessId))
  );
  const saleOn = (row) => (Array.isArray(row.sales) ? row.sales : [])
    .find((e) => String(e.invoiceId) === invStrId);

  const toReturn = [];
  const qtyByUnit = new Map();
  const pushedIds = new Set();
  for (const line of lines) {
    let need = Number(line.qty) || 0;
    const rows = tied.filter((r) => atInvoiceStore(r) && saleOn(r)
      && (sameBarcode(r.barcodeNo, line.barcodeNo) || sameBarcode(r.barcodeGenerated, line.barcodeNo)));
    for (const row of rows) {
      if (need <= 0.0005) break;
      const e = saleOn(row);
      const open = round3(Number(e.qty) - (Number(e.returnedQty) || 0));
      const take = Math.min(need, open);
      if (take <= 0.0005) continue;
      const idStr = String(row._id);
      toReturn.push(row);
      pushedIds.add(idStr);
      qtyByUnit.set(idStr, take);
      need = round3(need - take);
    }
    if (need > 0.0005) {
      const directUnit = unitOf.get(barcodeKey(line.barcodeNo));
      const fallback = tied.find((r) => atInvoiceStore(r) && !pushedIds.has(String(r._id))
        && (sameBarcode(r.barcodeNo, line.barcodeNo) || sameBarcode(r.barcodeGenerated, line.barcodeNo)))
        || (directUnit && atInvoiceStore(directUnit) && !pushedIds.has(String(directUnit._id))
          && (!directUnit.billingId || String(directUnit.billingId) === invStrId) ? directUnit : null);
      if (fallback) {
        const idStr = String(fallback._id);
        toReturn.push(fallback);
        pushedIds.add(idStr);
        qtyByUnit.set(idStr, need);
      } else {
        throw new InventoryError('MOVEMENT_CONFLICT', 'Could not restore stock for ' + line.barcodeNo + '.', { status: 409 });
      }
    }
  }

  await returnSoldUnits({
    units: toReturn,
    credit,
    locationId: doc.locationId,
    businessId: doc.businessId,
    stockPointId: doc.stockPointId,
    reason: doc.reason,
    user,
    session: dbSession,
    invoiceId: invoice._id,
    qtyByUnit,
    allowVerifiedInvoiceReturn: true,
  });

  return credit;
}

import { isValidObjectId } from 'mongoose';
import BusinessContact from '@/models/BusinessContact';
import JournalEntry from '@/models/JournalEntry';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import { Customer } from '@/lib/contacts';
import { computeProfitSharingChallanLine, customerDisplayName, findItemForBarcodeRow } from '@/lib/icProfitSharing';
import { isProfitSharingPriceList, validateProfitShareConfig } from '@/lib/profitSharePricing';
import { r2 } from '@/lib/storeSell';
import { createJournal, reverseJournal } from '@/lib/accounting/journal';
import { accountFor, loadSettings, MAPPING_LABELS } from '@/lib/accounting/settings';
import { withTransaction } from '@/lib/inventory';
import { availableStoreInvoiceStock, reverseStoreInvoiceLine } from '@/lib/storeStock';
import { addStoreShareAdjustment, applyStoreShareRate, storeShareAdjustment, storeShareAdjustmentTotals } from '@/lib/storeSharingAmounts';

export async function storeCustomerPricing({ toBusinessId, gstin }, session = null) {
  const mapping = await BusinessContact.findOne({}).select('pairs').session(session).lean();
  const customerId = mapping?.pairs?.[String(toBusinessId)];
  const fields = '_id businessName firstName middleName lastName priceList profitSharingPercent';
  const active = { contactKind: 'Customer', status: { $nin: [/^inactive$/i, /^deleted$/i] } };
  let customer = customerId && isValidObjectId(customerId)
    ? await Customer.findOne({ ...active, _id: customerId }).select(fields).session(session).lean()
    : null;

  // The old mapping screen could save a Business ID as the value. Use an
  // exact match to the buying location's GSTIN when there is no live link.
  const taxId = String(gstin || '').trim();
  if (!customer && /^[a-z0-9]{15}$/i.test(taxId)) {
    const matches = await Customer.find({ ...active, gstNo: new RegExp(`^\\s*${taxId}\\s*$`, 'i') })
      .select(fields).session(session).lean();
    if (matches.length > 1 && matches.some(match => isProfitSharingPriceList(match.priceList))) {
      throw new Error('Multiple Customers use the buying store GSTIN. Select the correct Customer in Business Contact Mapping.');
    }
    if (matches.length === 1) [customer] = matches;
  }
  if (!customer) return null;

  const customerName = customerDisplayName(customer);
  const config = validateProfitShareConfig({
    customerName, priceList: customer.priceList, profitSharingPercent: customer.profitSharingPercent,
  });
  if (!config.ok) throw new Error('Check the buying customer’s pricing settings in Customer > Sales Details.');
  return { customerId: customer._id, customerName, sharePct: config.sharePct };
}

export async function priceStoreStock(row, { businessId, sharePct }) {
  const item = await findItemForBarcodeRow(row, businessId);
  const input = { barcodeRow: row, item, businessId, sharePct };
  let pricing = await computeProfitSharingChallanLine({ ...input, rounding: sharePct > 0 ? 'rupee' : 'paise' });
  if (!pricing.profitShare && pricing.transferRate !== pricing.netCost) {
    pricing = await computeProfitSharingChallanLine({ ...input, rounding: 'paise' });
  }
  const { netCost, offerPrice, gstRate, outputGst, assessableValue, margin, transferRate, challanGstRate, slabName, profitShare } = pricing;
  return { netCost, offerPrice, outputGstPct: gstRate, outputGst, assessableValue, margin, sharePct, profitShare,
    transferRate, transferGstPct: challanGstRate, slabName };
}

export function sharedStoreInvoiceLine(line, move) {
  const { price, ...stockMove } = move;
  return {
    ...applyStoreShareRate(line, price, move.qty),
    lineId: String(move.destinationId),
    barcodeId: move.barcodeId,
    stockMoves: [stockMove],
    profitSharing: price,
  };
}

export async function quoteStoreInvoiceLine(challan, line, sharePct) {
  let remaining = r2(line.qty - (line.billedQty || 0));
  const invoiceRates = [];
  if (remaining > 0) {
    for (const row of await availableStoreInvoiceStock(challan, line)) {
      const qty = Math.min(remaining, row.qtyNum, row.dcReservation?.qty ?? row.qtyNum);
      try {
        const { transferRate, transferGstPct } = await priceStoreStock(row, { businessId: challan.businessId, sharePct });
        invoiceRates.push({ qty, unitRate: transferRate, gstPct: transferGstPct });
      } catch (err) {
        invoiceRates.push({ qty, error: err.message });
      }
      remaining = r2(remaining - qty);
      if (remaining <= 0) break;
    }
  }
  return { ...line, invoiceRates };
}

const journalAmounts = (doc) => [
  ['accountsReceivable', doc.netValue, 'Buying Customer receivable'],
  ['sales', -r2(doc.taxableValue - doc.profitShareAmount), 'Inter Store sales'],
  ['sales', -doc.profitShareAmount, 'Customer Profit Sharing'],
  ['outputIgst', -doc.igstTotal, 'Output IGST'],
  ['outputCgst', -doc.cgstTotal, 'Output CGST'],
  ['outputSgst', -doc.sgstTotal, 'Output SGST'],
  ['sales', -doc.roundOff, 'Invoice round off'],
  ['sales', -(doc.payableRounding || 0), 'Final payable rounding'],
].filter(([, signed]) => r2(signed) !== 0);

export async function postStoreSharingJournal({ invoice, doc = invoice, reference, date, user, session, adjustment = false, postingSeq = 1 }) {
  const amounts = journalAmounts(doc);
  if (!amounts.length) return null;
  const scope = { businessId: invoice.businessId, locationId: invoice.locationId, finYear: doc.finYear };
  let accounts = invoice.profitSharingAccounts;
  if (!accounts) {
    const settings = await loadSettings(scope, session);
    // Capture the selling store's accounts so adjustments use the original mapping.
    accounts = {};
    for (const role of new Set(amounts.map(([key]) => key))) {
      accounts[role] = accountFor(settings, role).accountId;
    }
    invoice.profitSharingAccounts = accounts;
  }
  const lines = amounts.map(([role, value, narration]) => {
    const signed = adjustment ? -value : value;
    return { accountId: accounts[role], accountName: MAPPING_LABELS[role], debit: Math.max(signed, 0), credit: Math.max(-signed, 0), narration };
  });
  const journal = await createJournal({
    scope, lines, journalDate: date, session,
    meta: {
      source: 'sales', sourceRefId: doc._id, postingSeq, referenceNo: reference, sourceRefNo: reference,
      narration: `${adjustment ? 'Inter Store adjustment for ' : 'Inter Store Sales Invoice '}${invoice.invoiceNo} (${invoice.customerName || 'Buying Customer'})`,
      createdBy: user.id, createdByName: user.name || user.email,
    },
  });
  return journal._id;
}

export async function reverseStoreSharingJournal(journalId, session) {
  if (!journalId) return;
  const journal = await JournalEntry.findById(journalId).session(session).lean();
  await reverseJournal(journal, { session });
}

export async function postStoreGstRoundingJournal(invoice, corrected, user, session) {
  if (!invoice.journalId) return null;
  const original = await JournalEntry.findOne({
    _id: invoice.journalId, source: 'sales', sourceRefId: invoice._id, status: 'posted',
    businessId: invoice.businessId, locationId: invoice.locationId,
  }).session(session).lean();
  if (!original) throw new Error('The original Inter Store Sales journal could not be verified.');

  const amounts = [
    ['outputCgst', r2(invoice.cgstTotal - corrected.cgstTotal), 'Output CGST rounding correction'],
    ['outputSgst', r2(invoice.sgstTotal - corrected.sgstTotal), 'Output SGST rounding correction'],
    ['sales', r2(invoice.roundOff - corrected.roundOff), 'Invoice round off correction'],
  ].filter(([, value]) => value !== 0);
  if (!amounts.length) return null;

  const scope = { businessId: invoice.businessId, locationId: invoice.locationId, finYear: original.finYear };
  const accounts = invoice.profitSharingAccounts || {};
  const settings = amounts.some(([role]) => !accounts[role]) ? await loadSettings(scope, session) : null;
  const journal = await createJournal({
    scope, journalDate: original.journalDate, session,
    lines: amounts.map(([role, value, narration]) => ({
      accountId: accounts[role] || accountFor(settings, role).accountId,
      accountName: MAPPING_LABELS[role], debit: Math.max(value, 0), credit: Math.max(-value, 0), narration,
    })),
    meta: {
      source: 'sales', sourceRefId: invoice._id, postingSeq: (original.postingSeq || 1) + 1,
      referenceNo: invoice.invoiceNo, sourceRefNo: invoice.invoiceNo, narration: 'GST rounding correction',
      createdBy: user.id, createdByName: user.name || user.email,
    },
  });
  return journal._id;
}

export async function postStoreShareAdjustment({ Model, doc, lines, user, isReturn = false }) {
  return withTransaction(async session => {
    if (!session) throw new Error('Posting this adjustment requires database transactions.');
    const invoice = await StoreSalesInvoice.findById(doc.salesInvoiceId).session(session).lean();
    if (!invoice) throw new Error('The Sales Invoice is no longer available.');

    const qtyKey = isReturn ? 'returnedQty' : 'debitedQty';
    const items = [];
    for (const { lineId, qty } of lines) {
      const original = invoice.items.find(line => line.lineId === lineId);
      if (!original) throw new Error('The invoice line is no longer available.');
      const figures = storeShareAdjustment(original, qty);
      const { stockMoves, sharedAmountsAdjusted, ...details } = original;
      items.push({ ...details, ...figures, qty,
        netAmount: r2(figures.beforeTax + figures.igst + figures.cgst + figures.sgst),
      });
      original[qtyKey] = r2((original[qtyKey] || 0) + qty);
      original.sharedAmountsAdjusted = addStoreShareAdjustment(sharedAmountsAdjusted, figures);
    }

    const adjustment = { ...doc, ...storeShareAdjustmentTotals(items) };
    const [created] = await Model.create([adjustment], { session });
    if (isReturn) {
      for (const item of items) {
        const original = invoice.items.find(line => line.lineId === item.lineId);
        await reverseStoreInvoiceLine(invoice, { ...original, qty: item.qty }, session, user, created);
      }
    }
    const journalId = await postStoreSharingJournal({
      invoice, doc: created, reference: isReturn ? doc.returnNo : doc.debitNoteNo,
      date: isReturn ? doc.returnDate : doc.debitNoteDate, user, session, adjustment: true,
    });
    if (journalId) await Model.updateOne({ _id: created._id }, { $set: { journalId } }, { session });
    await StoreSalesInvoice.updateOne({ _id: invoice._id }, {
      $set: { items: invoice.items, profitShareAdjustedAmount: r2(invoice.profitShareAdjustedAmount + adjustment.profitShareAmount) },
    }, { session });
    return created;
  });
}

export async function cancelStoreShareDebitNote(Model, id) {
  return withTransaction(async session => {
    if (!session) throw new Error('Cancelling this adjustment requires database transactions.');
    const note = await Model.findOne({ _id: id, status: { $ne: 'cancelled' } }).session(session).lean();
    if (!note) return;
    const invoice = await StoreSalesInvoice.findById(note.salesInvoiceId).session(session).lean();
    if (!invoice) throw new Error('The Sales Invoice is no longer available.');
    for (const item of note.items) {
      const original = invoice.items.find(line => line.lineId === item.lineId);
      if (!original || r2(original.debitedQty) < item.qty) throw new Error('The invoice no longer records this debit quantity.');
      original.debitedQty = r2(original.debitedQty - item.qty);
      original.sharedAmountsAdjusted = addStoreShareAdjustment(original.sharedAmountsAdjusted, item, -1);
    }
    await reverseStoreSharingJournal(note.journalId, session);
    await StoreSalesInvoice.updateOne({ _id: invoice._id }, {
      $set: { items: invoice.items, profitShareAdjustedAmount: r2(invoice.profitShareAdjustedAmount - note.profitShareAmount) },
    }, { session });
    await Model.updateOne({ _id: id }, { $set: { status: 'cancelled' } }, { session });
  });
}

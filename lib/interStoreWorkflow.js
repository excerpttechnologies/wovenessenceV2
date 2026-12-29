import { isValidObjectId } from 'mongoose';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import DocSetup from '@/models/DocSetup';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import StoreDeliveryChallan, { DC_STATUS, MODULE, RECEIVING_STATUS } from '@/models/StoreDeliveryChallan';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import StockMovement from '@/models/StockMovement';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { Customer, Supplier } from '@/lib/contacts';
import { nextDocNumber, nextSeriesNumber } from '@/lib/docnumber';
import { effectiveGstinOf } from '@/lib/storeLocations';
import { applyStoreTotals, GST_MODE, r2 } from '@/lib/storeSell';
import { returnReasonError, returnReasonLabel, returnText, savedReturnReason } from '@/lib/purchaseReturnReasons';
import { reverseStoreInvoiceLine, returnStoreStock, settleBarcodePurchaseReturn, settleStoreReceipt } from '@/lib/storeStock';
import { postStoreSharingJournal } from '@/lib/storeProfitSharing';
import { addStoreShareAdjustment, storeShareAdjustment, storeShareAdjustmentTotals } from '@/lib/storeSharingAmounts';
import { interStoreIdVariants, interStorePurchaseReceiverMatches, salesInvoicesForChallan } from '@/lib/interStorePurchaseLinks';

export class InterStoreWorkflowError extends Error {
  constructor(message, status = 409, code = 'WORKFLOW_CONFLICT') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function deriveReceivingStatus(dc) {
  if (dc?.receivingStatus === RECEIVING_STATUS.ACCEPTED) return 'accepted';
  if (dc?.receivingStatus === RECEIVING_STATUS.REJECTED) return 'rejected';
  if (dc?.status === DC_STATUS.RECEIVED) return 'accepted';
  return 'pending';
}

export function deriveInvoiceStatus(dc, invoices = []) {
  if (dc?.dcType === 'return') return 'return_challan';
  if (dc?.status === DC_STATUS.CANCELLED) return 'cancelled';
  if (dc?.status === DC_STATUS.INVOICED || (invoices.length > 0 && (dc?.items || []).every((l) => r2(l.qty) <= r2(l.billedQty || 0)))) {
    return 'invoiced';
  }
  if (dc?.status === DC_STATUS.PARTIAL || invoices.length > 0) {
    return 'partially_invoiced';
  }
  return 'awaiting_sales_invoice';
}

async function generateInterStorePurchaseNo({ businessId, locationId, finYear }, session) {
  const scopeFilter = {
    documentType: 'Purchase Invoice',
    status: { $ne: false },
    $or: [{ businessId }, { companyId: businessId }],
    ...(finYear ? { finYear } : {}),
  };
  const hasSetup = await DocSetup.exists(scopeFilter).session(session || null);
  if (hasSetup) {
    return nextDocNumber(PurchaseInvoice, 'purchaseInvoiceNo', 'Purchase Invoice', {
      businessId,
      locationId,
      finYear,
    }, session);
  }
  return nextSeriesNumber(PurchaseInvoice, 'purchaseInvoiceNo', 'ISPI/', {
    scope: { businessId, locationId, finYear: finYear || '' },
    pad: 4,
  }, session);
}

/**
 * Resolve optional supplier contact in the receiving business matching the
 * sending business's GSTIN or name. Never throws if none is mapped.
 */
async function resolveSupplierForSeller({ destBusinessId, sellerGstin, sellerName }, session) {
  if (!isValidObjectId(destBusinessId)) return null;
  const active = { businessId: destBusinessId, contactKind: 'Supplier', status: { $nin: [/^inactive$/i, /^deleted$/i] } };
  if (sellerGstin) {
    const byGst = await Supplier.findOne({
      ...active,
      gstNo: new RegExp(`^\\s*${sellerGstin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i'),
    }).select('_id businessName gstNo').session(session || null).lean();
    if (byGst) return byGst;
  }
  if (sellerName) {
    const byName = await Supplier.findOne({
      ...active,
      businessName: new RegExp(`^\\s*${sellerName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i'),
    }).select('_id businessName gstNo').session(session || null).lean();
    if (byName) return byName;
  }
  return null;
}

/**
 * Maps an invoiced StoreSalesInvoice (single or consolidated multi-DC) into a
 * single receiving-side PurchaseInvoice without exposing profit sharing or
 * duplicating stock movements.
 */
export async function createPurchaseInvoiceFromInvoice({ dc, invoice, linkedDcs = [], user, session, pending = false }) {
  const destLoc = await CompanyLocation.findById(dc.toLocationId).session(session || null).lean();
  const destBusinessId = destLoc?.businessId || dc.toBusinessId || invoice?.toBusinessId;
  if (!isValidObjectId(destBusinessId)) {
    throw new InterStoreWorkflowError('Receiving business could not be determined for this Delivery Challan.', 422);
  }

  // Idempotency guard: one consolidated Purchase Invoice per Sales Invoice
  const existingPurchases = await PurchaseInvoice.collection.find({
    sourceType: 'interStoreSell',
    $or: [
      ...(invoice.purchaseInvoiceId ? [{ _id: { $in: interStoreIdVariants([invoice.purchaseInvoiceId]) } }] : []),
      { salesInvoiceId: { $in: interStoreIdVariants([invoice._id]) } },
    ],
  }, session ? { session } : {}).limit(2).toArray();
  const [existingPi] = existingPurchases;
  if (existingPurchases.length > 1 || (existingPi && (
    !interStorePurchaseReceiverMatches(existingPi, destBusinessId, dc.toLocationId)
    || (existingPi.salesInvoiceId && String(existingPi.salesInvoiceId) !== String(invoice._id))
  ))) {
    throw new InterStoreWorkflowError('The linked Purchase Invoice does not match this Sales Invoice and receiving store.');
  }

  if (existingPi) {
    if (!pending && existingPi.status === 'pending') {
      return PurchaseInvoice.findOneAndUpdate({ _id: existingPi._id, status: 'pending' }, { $set: {
        status: 'accepted', purchaseDate: new Date(), acceptedAt: new Date(), acceptedBy: String(user?.name || user?.email || ''),
      } }, { new: true, session }).lean();
    }
    if (!pending && ['rejected', 'cancelled'].includes(existingPi.status)) {
      throw new InterStoreWorkflowError('This pending purchase has already been returned.');
    }
    return existingPi;
  }

  // Confirm that invoice-stage stock transfer actually ran (without adding stock again!)
  if (dc.postingStage === 'invoice') {
    const hasAllocation = await BarcodeLabel.exists({ storeInvoiceId: String(invoice._id) }).session(session || null)
      || await StockMovement.exists({
        refModel: 'storeSalesInvoice',
        refId: invoice._id,
      }).session(session || null);
    if (!hasAllocation) {
      throw new InterStoreWorkflowError(
        'Linked Sales Invoice stock transfer was not found. Reconcile the Sales Invoice before accepting.',
        409,
        'STOCK_NOT_MOVED'
      );
    }
  }

  const [sellerBiz, sellerLoc] = await Promise.all([
    Business.findById(dc.businessId).select('name businessPrintName gstin').lean(),
    CompanyLocation.findById(dc.locationId).select('name gstin state').lean(),
  ]);

  const sellerGstin = effectiveGstinOf(sellerLoc, sellerBiz);
  const sellerName = String(sellerBiz?.businessPrintName || sellerBiz?.name || '');
  const matchedSupplier = await resolveSupplierForSeller({
    destBusinessId,
    sellerGstin,
    sellerName,
  }, session);

  const dcNoById = new Map(linkedDcs.map((d) => [String(d._id), d.dcNo || '']));
  const mappedItems = (invoice.items || []).map((l) => {
    const cId = String(l.challanId || dc._id);
    return {
      lineId: l.lineId || '',
      challanId: cId,
      challanNo: dcNoById.get(cId) || l.dcNo || dc.dcNo || '',
      challanLineId: l.challanLineId || '',
      salesInvoiceId: String(invoice._id),
      salesInvoiceNo: invoice.invoiceNo || '',
      itemId: l.itemId ? String(l.itemId) : '',
      itemCode: l.itemCode || '',
      itemName: l.itemName || '',
      printDescription: l.printDescription || '',
      barcodeNo: l.barcodeNo || '',
      barcodeId: l.barcodeId ? String(l.barcodeId) : '',
      hsn: l.hsn || '',
      uom: l.uom || '',
      uomType: l.uomType || '',
      qty: r2(l.qty),
      returnedQty: 0,
      unitRate: r2(l.unitRate),
      discountPct: r2(l.discountPct || 0),
      beforeTax: r2(l.beforeTax),
      gstPct: r2(l.gstPct),
      igst: r2(l.igst),
      cgst: r2(l.cgst),
      sgst: r2(l.sgst),
      netAmount: r2(l.netAmount),
      ...(l.invoiceRoundOff != null ? { invoiceRoundOff: r2(l.invoiceRoundOff) } : {}),
      remarks: l.remarks || '',
    };
  });

  if (!mappedItems.length) {
    throw new InterStoreWorkflowError('No invoiced line items were found on the linked Sales Invoice.', 422);
  }

  const finYear = invoice.finYear || dc.finYear || '';
  const purchaseInvoiceNo = await generateInterStorePurchaseNo({
    businessId: destBusinessId,
    locationId: dc.toLocationId,
    finYear,
  }, session);

  const actor = String(user?.name || user?.email || '');
  const now = new Date();
  const challanIds = linkedDcs.length ? linkedDcs.map((d) => d._id) : (invoice.deliveryChallanIds?.length ? invoice.deliveryChallanIds : [dc._id]);
  const challanNos = linkedDcs.length
    ? linkedDcs.map((d) => d.dcNo).filter(Boolean)
    : (invoice.deliveryChallanNos?.length ? invoice.deliveryChallanNos : [dc.dcNo].filter(Boolean));
  const joinedDcNos = challanNos.join(', ') || dc.dcNo || '';

  const [created] = await PurchaseInvoice.create([{
    sourceType: 'interStoreSell',
    businessId: destBusinessId,
    locationId: dc.toLocationId,
    finYear,
    supplierId: matchedSupplier?._id || null,
    vendorGstNo: sellerGstin,
    vendorDocNo: invoice.invoiceNo || '',
    vendorDocDate: invoice.invoiceDate || dc.dcDate || now,
    grcNumber: joinedDcNos,
    grcDate: dc.dcDate || null,
    purchaseInvoiceNo,
    purchaseDate: now,
    fromBusinessId: dc.businessId || null,
    fromLocationId: dc.locationId || null,
    fromBusinessName: sellerName,
    fromLocationName: sellerLoc?.name || '',
    toBusinessId: destBusinessId,
    toLocationId: dc.toLocationId,
    deliveryChallanId: dc._id,
    deliveryChallanNo: joinedDcNos,
    deliveryChallanIds: challanIds,
    deliveryChallanNos: challanNos,
    salesInvoiceId: invoice._id,
    salesInvoiceNo: invoice.invoiceNo || '',
    gstMode: invoice.gstMode || dc.gstMode || GST_MODE.CGST_SGST,
    taxableValue: r2(invoice.taxableValue),
    discountPercent: 0,
    roundOffDiscount: 0,
    igstTotal: r2(invoice.igstTotal),
    cgstTotal: r2(invoice.cgstTotal),
    sgstTotal: r2(invoice.sgstTotal),
    freightBeforeGst: 0,
    roundOff: r2(invoice.roundOff),
    totalQuantity: r2(invoice.totalQty),
    netPurchaseAmt: r2(invoice.netValue),
    totalPayable: r2(invoice.netValue),
    ...(pending ? {} : { acceptedAt: now, acceptedBy: actor }),
    status: pending ? 'pending' : 'accepted',
    items: mappedItems,
  }], session ? { session } : {});

  return created.toObject ? created.toObject() : created;
}

/**
 * Compute remaining returnable quantity for each item on an accepted
 * Interstore PurchaseInvoice, capped by:
 *   purchased qty - already returned qty (StoreSalesReturn) - open Return DCs,
 *   and live IN_STOCK qty at the returning location.
 */
export async function eligibleReturnableItems({ businessId, locationId, purchaseInvoiceId, excludeChallanId = null }, session = null) {
  if (!isValidObjectId(purchaseInvoiceId)) return { purchaseInvoice: null, items: [] };

  const pi = await PurchaseInvoice.findOne({
    _id: purchaseInvoiceId,
    sourceType: 'interStoreSell',
    status: { $nin: ['pending', 'rejected', 'cancelled'] },
    businessId,
    locationId,
  }).session(session || null).lean();

  if (!pi) return { purchaseInvoice: null, items: [] };

  const [existingReturns, openReturnDcs, liveLabels] = await Promise.all([
    StoreSalesReturn.find({
      $or: [
        { purchaseInvoiceId: pi._id },
        ...(pi.salesInvoiceId ? [{ salesInvoiceId: pi.salesInvoiceId }] : []),
      ],
      status: { $nin: ['cancelled', 'pending_receipt'] },
    }).session(session || null).lean(),
    StoreDeliveryChallan.find({
      dcType: 'return',
      sourcePurchaseInvoiceId: pi._id,
      status: { $ne: DC_STATUS.CANCELLED },
      receivingStatus: { $ne: RECEIVING_STATUS.REJECTED },
      returnStockMoved: { $ne: true },
      ...(excludeChallanId && isValidObjectId(excludeChallanId) ? { _id: { $ne: excludeChallanId } } : {}),
    }).session(session || null).lean(),
    BarcodeLabel.find({
      currentBusinessId: businessId,
      currentLocationId: locationId,
      status: BARCODE_STATUS.IN_STOCK,
      qtyNum: { $gt: 0 },
      barcodeNo: { $in: (pi.items || []).map((i) => i.barcodeNo).filter(Boolean) },
    }).session(session || null).lean(),
  ]);

  const returnedByBarcode = new Map();
  for (const ret of existingReturns) {
    for (const item of ret.items || []) {
      const code = String(item.barcodeNo || '');
      if (!code) continue;
      returnedByBarcode.set(code, r2((returnedByBarcode.get(code) || 0) + (Number(item.qty) || 0)));
    }
  }
  const openReturnDcByBarcode = new Map();
  for (const rdc of openReturnDcs) {
    for (const item of rdc.items || []) {
      const code = String(item.barcodeNo || '');
      if (!code) continue;
      openReturnDcByBarcode.set(code, r2((openReturnDcByBarcode.get(code) || 0) + (Number(item.qty) || 0)));
    }
  }
  const stockByBarcode = new Map();
  for (const lbl of liveLabels) {
    const code = String(lbl.barcodeNo || '');
    if (!code) continue;
    stockByBarcode.set(code, r2((stockByBarcode.get(code) || 0) + (Number(lbl.qtyNum) || 0)));
  }

  const eligible = (pi.items || []).map((item) => {
    const purchased = r2(item.qty);
    const alreadyReturned = r2(Math.max(Number(item.returnedQty) || 0, returnedByBarcode.get(item.barcodeNo) || 0));
    const pendingDc = r2(openReturnDcByBarcode.get(item.barcodeNo) || 0);
    const availableStock = r2(stockByBarcode.get(item.barcodeNo) || 0);
    const maxFromPurchase = r2(Math.max(0, purchased - alreadyReturned - pendingDc));
    const returnableQty = r2(Math.min(maxFromPurchase, availableStock));
    return {
      ...item,
      purchasedQty: purchased,
      alreadyReturnedQty: alreadyReturned,
      pendingReturnDcQty: pendingDc,
      availableStockQty: availableStock,
      returnableQty,
    };
  });

  return { purchaseInvoice: pi, items: eligible };
}

/**
 * Execute stock deduction (returning buyer -> original seller) + create linked
 * StoreSalesReturn + reverse profit sharing journal if needed, guarding against
 * duplicate stock movements across Return DC and Purchase Return.
 */
export async function executeInterStorePurchaseReturn({
  businessId,
  locationId,
  finYear,
  purchaseInvoiceId,
  returnDeliveryChallanId = null,
  returnDate = new Date(),
  reason = '',
  items = [],
  requireItemReasons = false,
  preparedReturn = null,
  user,
  session,
}) {
  const pi = await PurchaseInvoice.findOne({
    _id: purchaseInvoiceId,
    sourceType: 'interStoreSell',
    status: { $nin: ['pending', 'rejected', 'cancelled'] },
    businessId,
    locationId,
  }).session(session || null).lean();

  if (!pi) throw new InterStoreWorkflowError('Accepted Purchase Invoice not found for this store.', 404);
  if (!isValidObjectId(pi.salesInvoiceId)) {
    throw new InterStoreWorkflowError('Linked Interstore Sales Invoice reference is missing.', 422);
  }

  const invoice = await StoreSalesInvoice.findById(pi.salesInvoiceId).session(session || null).lean();
  if (!invoice) throw new InterStoreWorkflowError('Original Warehouse Sales Invoice was not found.', 404);

  let returnDc = null;
  if (returnDeliveryChallanId && isValidObjectId(returnDeliveryChallanId)) {
    returnDc = await StoreDeliveryChallan.findOne({
      _id: returnDeliveryChallanId,
      dcType: 'return',
      businessId,
      locationId,
    }).session(session || null).lean();
    if (!returnDc) throw new InterStoreWorkflowError('Linked Return Delivery Challan was not found.', 404);
    if (returnDc.receivingStatus === RECEIVING_STATUS.REJECTED) {
      throw new InterStoreWorkflowError('Cannot link a rejected Return Delivery Challan.', 409);
    }
    if (returnDc.purchaseReturnId && !preparedReturn) {
      const existingRet = await StoreSalesReturn.findById(returnDc.purchaseReturnId).session(session || null).lean();
      if (existingRet) return { salesReturn: existingRet, alreadyCreated: true };
    }
  }

  const { items: eligible } = preparedReturn ? { items: [] } : await eligibleReturnableItems({
    businessId,
    locationId,
    purchaseInvoiceId: pi._id,
    excludeChallanId: returnDc?._id || null,
  }, session);
  const eligibleByBarcode = new Map(eligible.map((e) => [String(e.barcodeNo), e]));
  const invoiceLineByBarcode = new Map((invoice.items || []).map((l) => [String(l.barcodeNo), l]));
  const piLineByBarcode = new Map((pi.items || []).map((l) => [String(l.barcodeNo), l]));

  const requested = preparedReturn ? [] : Array.isArray(items) && items.length
    ? items
    : (returnDc?.items || []);

  if (!requested.length && !preparedReturn) {
    throw new InterStoreWorkflowError('Select at least one item to return.', 422);
  }

  const builtLines = preparedReturn?.items || [];
  const selectedBarcodes = new Set();
  for (const reqLine of requested) {
    const code = String(reqLine.barcodeNo || '').trim();
    const qty = r2(reqLine.qty);
    if (!code || qty <= 0) continue;
    const elig = eligibleByBarcode.get(code);
    const invLine = invoiceLineByBarcode.get(code);
    const piLine = piLineByBarcode.get(code);
    if (!elig || !invLine || !piLine) {
      throw new InterStoreWorkflowError(`Barcode ${code} does not belong to Purchase Invoice ${pi.purchaseInvoiceNo}.`, 422);
    }
    if (requireItemReasons && selectedBarcodes.has(code)) {
      throw new InterStoreWorkflowError(`Barcode ${code} may only appear once in the Purchase Return.`, 422);
    }
    selectedBarcodes.add(code);
    // If returnDc already moved stock, skip the live buyer-stock check (it already left buyer)
    const maxAllowed = returnDc?.returnStockMoved
      ? r2(Math.max(0, elig.purchasedQty - elig.alreadyReturnedQty))
      : elig.returnableQty;
    if (qty > maxAllowed) {
      throw new InterStoreWorkflowError(
        `Return qty (${qty}) exceeds eligible returnable qty (${maxAllowed}) for barcode ${code}.`,
        422
      );
    }
    const reasons = savedReturnReason(reqLine, requireItemReasons ? '' : returnDc?.returnReason);
    const reasonError = returnReasonError(reasons);
    if (requireItemReasons && reasonError) throw new InterStoreWorkflowError(`${code}: ${reasonError}`, 422);
    builtLines.push({
      ...invLine,
      qty,
      ...reasons,
      remarks: returnText(reqLine.remarks) || returnText(piLine.remarks),
    });
  }

  if (!builtLines.length) {
    throw new InterStoreWorkflowError('Return quantities must be greater than zero.', 422);
  }

  const totals = applyStoreTotals(builtLines, { mode: invoice.gstMode || GST_MODE.CGST_SGST });
  const returnNo = preparedReturn?.returnNo || await nextSeriesNumber(StoreSalesReturn, 'returnNo', 'ISPR/', {
    scope: { businessId, locationId, finYear: finYear || pi.finYear || '' },
    pad: 4,
  }, session);

  const returnDocPayload = {
    module: MODULE,
    sourceType: 'purchaseReturn',
    businessId,
    locationId,
    finYear: finYear || pi.finYear || '',
    fromLocationId: invoice.locationId,
    returnNo,
    returnDate: new Date(returnDate),
    salesInvoiceId: invoice._id,
    salesInvoiceNo: invoice.invoiceNo || '',
    purchaseInvoiceId: pi._id,
    purchaseInvoiceNo: pi.purchaseInvoiceNo || '',
    returnDeliveryChallanId: returnDc?._id || null,
    returnDeliveryChallanNo: returnDc?.dcNo || '',
    deliveryChallanIds: invoice.deliveryChallanIds || [],
    reason: requireItemReasons
      ? [...new Set(builtLines.map(returnReasonLabel))].join(', ')
      : String(reason || returnDc?.returnReason || ''),
    gstMode: invoice.gstMode || GST_MODE.CGST_SGST,
    taxableValue: totals.taxableValue,
    igstTotal: totals.igstTotal,
    cgstTotal: totals.cgstTotal,
    sgstTotal: totals.sgstTotal,
    roundOff: totals.roundOff,
    totalQty: totals.totalQty,
    netValue: totals.netValue,
    stockMoved: true,
    items: totals.items,
    createdBy: user?.name || user?.email || '',
  };

  const createdReturn = preparedReturn
    ? await StoreSalesReturn.findOneAndUpdate(
      { _id: preparedReturn._id, status: 'pending_receipt', returnDeliveryChallanId: returnDc._id },
      { $set: { status: 'confirmed', stockMoved: true, items: totals.items } }, { new: true, session })
    : (await StoreSalesReturn.create([returnDocPayload], session ? { session } : {}))[0];
  if (!createdReturn) throw new InterStoreWorkflowError('The Purchase Return is no longer awaiting receipt.');
  const returnObj = createdReturn.toObject ? createdReturn.toObject() : createdReturn;

  // Atomically update PurchaseInvoice.returnedQty and StoreSalesInvoice.returnedQty by exact lineId (fallback barcodeNo)
  for (const b of totals.items) {
    const elemFilter = b.lineId ? { 'elem.lineId': String(b.lineId) } : { 'elem.barcodeNo': b.barcodeNo };
    await PurchaseInvoice.updateOne(
      { _id: pi._id },
      { $inc: { 'items.$[elem].returnedQty': r2(b.qty) } },
      { arrayFilters: [elemFilter], ...(session ? { session } : {}) }
    );
    await StoreSalesInvoice.updateOne(
      { _id: invoice._id },
      { $inc: { 'items.$[elem].returnedQty': r2(b.qty) } },
      { arrayFilters: [elemFilter], ...(session ? { session } : {}) }
    );
  }

  // Move stock ONCE only if the Return DC did not already move it
  const shouldMoveStock = !preparedReturn && !returnDc?.returnStockMoved;
  if (preparedReturn || shouldMoveStock) {
    if (invoice.profitSharingPercent != null) {
      const adjustedItems = [];
      for (const item of totals.items) {
        const original = (invoice.items || []).find((line) => (
          item.lineId ? String(line.lineId) === String(item.lineId) : String(line.barcodeNo) === String(item.barcodeNo)
        ));
        if (!original) continue;
        const figures = storeShareAdjustment(original, item.qty);
        adjustedItems.push({ ...item, ...figures });
        original.sharedAmountsAdjusted = addStoreShareAdjustment(original.sharedAmountsAdjusted, figures);
        if (preparedReturn) original.returnedQty = r2((Number(original.returnedQty) || 0) + item.qty);
        else await reverseStoreInvoiceLine(invoice, { ...original, qty: item.qty }, session, user, returnObj);
      }
      const shareTotals = storeShareAdjustmentTotals(adjustedItems);
      const journalTotals = preparedReturn ? {
        ...shareTotals,
        taxableValue: returnObj.taxableValue, igstTotal: returnObj.igstTotal,
        cgstTotal: returnObj.cgstTotal, sgstTotal: returnObj.sgstTotal,
        roundOff: returnObj.roundOff, netValue: returnObj.netValue,
      } : shareTotals;
      const journalId = await postStoreSharingJournal({
        invoice,
        doc: { ...returnObj, ...journalTotals, items: adjustedItems },
        reference: returnNo,
        date: returnDate,
        user,
        session,
        adjustment: true,
      });
      await StoreSalesReturn.updateOne(
        { _id: createdReturn._id },
        { $set: {
          ...(journalId ? { journalId } : {}),
          profitShareAmount: shareTotals.profitShareAmount || 0,
          ...(preparedReturn ? { items: totals.items.map((line, index) => ({ ...line, lineProfitShare: adjustedItems[index]?.lineProfitShare || 0 })) } : {}),
        } },
        session ? { session } : {}
      );
      await StoreSalesInvoice.updateOne(
        { _id: invoice._id },
        {
          $set: {
            items: invoice.items,
            profitShareAdjustedAmount: r2((invoice.profitShareAdjustedAmount || 0) + (shareTotals.profitShareAmount || 0)),
          },
        },
        session ? { session } : {}
      );
    } else if (shouldMoveStock) {
      await returnStoreStock({
        returnDoc: returnObj,
        invoice,
        lines: totals.items,
        user,
      });
    }
  }

  if (returnDc) {
    await StoreDeliveryChallan.updateOne(
      { _id: returnDc._id },
      {
        $set: {
          purchaseReturnId: createdReturn._id,
          returnStockMoved: true,
          returnStockMovedAt: returnDc.returnStockMovedAt || new Date(),
        },
      },
      session ? { session } : {}
    );
  }

  return { salesReturn: returnObj, alreadyCreated: false };
}

/**
 * Accept a received Delivery Challan at its destination store:
 *  - For transfer DCs: requires linked Sales Invoice, reconciles existing stock, creates PurchaseInvoice idempotently.
 *  - For return DCs (received by Warehouse): moves return stock once (if not yet moved via Purchase Return) and creates/links Return record.
 */
export async function acceptInterStoreChallan({ challanId, businessId, locationId, user, session }) {
  const dc = await StoreDeliveryChallan.findById(challanId).session(session || null).lean();
  if (!dc || (dc.module && dc.module !== MODULE)) throw new InterStoreWorkflowError('Delivery Challan not found.', 404);
  if (String(dc.toLocationId || '') !== String(locationId || '')
    || (businessId && dc.toBusinessId && String(dc.toBusinessId) !== String(businessId))) {
    throw new InterStoreWorkflowError('Switch to the destination store to accept this Delivery Challan.', 403, 'FORBIDDEN_LOCATION');
  }
  if (dc.status === DC_STATUS.CANCELLED) {
    throw new InterStoreWorkflowError('A cancelled Delivery Challan cannot be accepted.', 409);
  }

  const currentRecStatus = deriveReceivingStatus(dc);
  if (currentRecStatus === 'rejected') {
    throw new InterStoreWorkflowError('This Delivery Challan was already rejected.', 409);
  }

  // Return DC received by Warehouse
  if (dc.dcType === 'return') {
    if (currentRecStatus === 'accepted') {
      const existingRet = dc.purchaseReturnId
        ? await StoreSalesReturn.findById(dc.purchaseReturnId).session(session || null).lean()
        : null;
      return { challan: dc, purchaseInvoice: null, purchaseReturn: existingRet, alreadyAccepted: true };
    }

    let salesReturn = null;
    let receivedItems;
    if (dc.returnDispatchMode === 'rdc') {
      receivedItems = await settleBarcodePurchaseReturn(dc, session, user, false);
    } else if (dc.returnDispatchMode === 'purchaseReturn') {
      const preparedReturn = await StoreSalesReturn.findOne({
        _id: dc.purchaseReturnId, businessId: dc.businessId, locationId: dc.locationId,
        returnDeliveryChallanId: dc._id, purchaseInvoiceId: dc.sourcePurchaseInvoiceId, status: 'pending_receipt',
      }).session(session || null).lean();
      if (!preparedReturn) throw new InterStoreWorkflowError('The Return DC is missing its pending Purchase Return.');
      receivedItems = await settleBarcodePurchaseReturn(dc, session, user);
      const res = await executeInterStorePurchaseReturn({
        businessId: dc.businessId, locationId: dc.locationId, finYear: dc.finYear,
        purchaseInvoiceId: dc.sourcePurchaseInvoiceId, returnDeliveryChallanId: dc._id, returnDate: preparedReturn.returnDate,
        preparedReturn: { ...preparedReturn, items: receivedItems }, session, user,
      });
      salesReturn = res.salesReturn;
    } else if (dc.unacceptedReturnInvoiceIds?.length) {
      if (!session) throw new InterStoreWorkflowError('Stock receiving requires a database transaction.', 503);
      const invoices = await StoreSalesInvoice.find({ _id: { $in: dc.unacceptedReturnInvoiceIds }, stockReceiptDeferred: true })
        .session(session).lean();
      if (invoices.length !== dc.unacceptedReturnInvoiceIds.length) {
        throw new InterStoreWorkflowError('The original Sales Invoices for this return could not be found.');
      }
      for (const invoice of invoices) {
        const lines = invoice.items.filter(line => String(line.challanId) === String(dc.sourceDeliveryChallanId));
        for (const line of lines) await reverseStoreInvoiceLine(invoice, line, session, user, null, dc);
      }
    } else if (!dc.purchaseReturnId && isValidObjectId(dc.sourcePurchaseInvoiceId)) {
      const res = await executeInterStorePurchaseReturn({
        businessId: dc.businessId,
        locationId: dc.locationId,
        finYear: dc.finYear,
        purchaseInvoiceId: dc.sourcePurchaseInvoiceId,
        returnDeliveryChallanId: dc._id,
        returnDate: new Date(),
        reason: dc.returnReason || dc.remarks || 'Accepted Return DC',
        items: dc.items || [],
        user,
        session,
      });
      salesReturn = res.salesReturn;
    } else if (dc.purchaseReturnId) {
      salesReturn = await StoreSalesReturn.findById(dc.purchaseReturnId).session(session || null).lean();
    }

    const now = new Date();
    const actor = String(user?.name || user?.email || '');
    const updatedDc = await StoreDeliveryChallan.findByIdAndUpdate(
      dc._id,
      {
        $set: {
          receivingStatus: RECEIVING_STATUS.ACCEPTED,
          status: DC_STATUS.RECEIVED,
          acceptedAt: now,
          acceptedBy: actor,
          acceptedUserId: String(user?.id || ''),
          receivedAt: dc.receivedAt || now,
          receivedBy: dc.receivedBy || actor,
          ...(salesReturn?._id ? { purchaseReturnId: salesReturn._id, returnStockMoved: true, returnStockMovedAt: now } : {}),
          ...(dc.returnDispatchMode === 'rdc' ? { returnStockMoved: true, returnStockMovedAt: now, financialStatus: dc.financialStatus || 'sales_return_pending' } : {}),
          ...(dc.unacceptedReturnInvoiceIds?.length ? { returnStockMoved: true, returnStockMovedAt: now } : {}),
          ...(receivedItems ? { items: receivedItems } : {}),
        },
      },
      { new: true, ...(session ? { session } : {}) }
    ).lean();

    return { challan: updatedDc, purchaseInvoice: null, purchaseReturn: salesReturn, alreadyAccepted: false };
  }

  // Standard Transfer DC received by destination business
  const candidates = await StoreSalesInvoice.find({
    status: { $ne: 'cancelled' },
    $or: [
      { deliveryChallanIds: dc._id },
      ...(dc.salesInvoiceId ? [{ _id: dc.salesInvoiceId }] : []),
    ],
  }).sort({ _id: 1 }).session(session || null).lean();
  const invoices = salesInvoicesForChallan(dc, candidates, dc.toBusinessId || businessId);

  if (!invoices.length) {
    throw new InterStoreWorkflowError(
      'Waiting for the sending business to generate the Sales Invoice before acceptance.',
      409,
      'AWAITING_SALES_INVOICE'
    );
  }

  if (currentRecStatus === 'accepted' && dc.purchaseInvoiceId
    && invoices.every(invoice => invoice.receivingStatus === RECEIVING_STATUS.ACCEPTED)) {
    const existingPi = await PurchaseInvoice.findById(dc.purchaseInvoiceId).session(session || null).lean();
    if (existingPi?.status === 'accepted' && interStorePurchaseReceiverMatches(existingPi, businessId, dc.toLocationId)) {
      return { challan: dc, purchaseInvoice: existingPi, purchaseReturn: null, alreadyAccepted: true };
    }
  }

  const now = new Date();
  const actor = String(user?.name || user?.email || '');
  let updatedDc = await StoreDeliveryChallan.findOneAndUpdate(
    { _id: dc._id, receivingStatus: { $ne: RECEIVING_STATUS.REJECTED } },
    {
      $set: {
        receivingStatus: RECEIVING_STATUS.ACCEPTED,
        acceptedAt: dc.acceptedAt || now,
        acceptedBy: dc.acceptedBy || actor,
        acceptedUserId: dc.acceptedUserId || String(user?.id || ''),
        receivedAt: dc.receivedAt || now,
        receivedBy: dc.receivedBy || actor,
      },
    },
    { new: true, ...(session ? { session } : {}) }
  ).lean();
  if (!updatedDc) throw new InterStoreWorkflowError('This Delivery Challan was already rejected.');

  let purchaseInvoice = null;
  let awaitingAllChallans = false;
  const pendingSiblingDcs = [];

  for (const inv of invoices) {
    await settleStoreReceipt({ invoice: inv, challan: dc, session, user });
    const billedDcIds = [...new Set((inv.items || []).map(line => line.challanId).filter(isValidObjectId).map(String))];
    const linkedIds = billedDcIds.length ? billedDcIds : (inv.deliveryChallanIds?.length ? inv.deliveryChallanIds : [dc._id]);
    const linkedDcs = await StoreDeliveryChallan.find({
      _id: { $in: linkedIds },
      status: { $ne: DC_STATUS.CANCELLED },
    }).session(session || null).lean();

    if (linkedDcs.length !== linkedIds.length || linkedDcs.some(sibling =>
      String(sibling.toLocationId || '') !== String(dc.toLocationId || '')
      || (sibling.toBusinessId && String(sibling.toBusinessId) !== String(dc.toBusinessId || businessId))
    )) {
      throw new InterStoreWorkflowError('The Sales Invoice contains an unavailable challan or a different receiving store.');
    }
    const allAccepted = linkedDcs.length > 0 && linkedDcs.every((d) => deriveReceivingStatus(d) === 'accepted');
    if (!allAccepted) {
      awaitingAllChallans = true;
      for (const d of linkedDcs) {
        if (deriveReceivingStatus(d) !== 'accepted') {
          pendingSiblingDcs.push(d.dcNo || String(d._id));
        }
      }
      await StoreSalesInvoice.updateOne(
        { _id: inv._id },
        { $set: { receivingStatus: 'partially_accepted' } },
        session ? { session } : {}
      );
      continue;
    }

    const pi = await createPurchaseInvoiceFromInvoice({ dc: updatedDc, invoice: inv, linkedDcs, user, session });
    if (!purchaseInvoice) purchaseInvoice = pi;

    await StoreSalesInvoice.updateOne(
      { _id: inv._id },
      {
        $set: {
          receivingStatus: RECEIVING_STATUS.ACCEPTED,
          acceptedAt: now,
          acceptedBy: actor,
          purchaseInvoiceId: pi._id,
        },
      },
      session ? { session } : {}
    );

    await StoreDeliveryChallan.updateMany(
      {
        _id: { $in: linkedDcs.map(d => d._id) },
        $or: [{ purchaseInvoiceId: null }, { salesInvoiceId: inv._id }],
      },
      { $set: { purchaseInvoiceId: pi._id } },
      session ? { session } : {}
    );
    if (!updatedDc.purchaseInvoiceId || String(updatedDc.salesInvoiceId) === String(inv._id)) {
      updatedDc = { ...updatedDc, purchaseInvoiceId: pi._id };
    }
  }

  return {
    challan: updatedDc,
    purchaseInvoice,
    purchaseReturn: null,
    alreadyAccepted: currentRecStatus === 'accepted',
    awaitingAllChallans,
    pendingSiblingDcs: [...new Set(pendingSiblingDcs)],
  };
}

/**
 * Reject a received Delivery Challan at its destination store with a mandatory reason.
 * Never silently deletes a generated Sales Invoice or triggers uncontrolled stock reversals.
 */
export async function rejectInterStoreChallan({ challanId, businessId, locationId, reason, user, session }) {
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    throw new InterStoreWorkflowError('Rejection reason is required.', 422, 'MISSING_REASON');
  }

  const dc = await StoreDeliveryChallan.findById(challanId).session(session || null).lean();
  if (!dc || (dc.module && dc.module !== MODULE)) throw new InterStoreWorkflowError('Delivery Challan not found.', 404);
  if (String(dc.toLocationId || '') !== String(locationId || '')
    || (businessId && dc.toBusinessId && String(dc.toBusinessId) !== String(businessId))) {
    throw new InterStoreWorkflowError('Switch to the destination store to reject this Delivery Challan.', 403, 'FORBIDDEN_LOCATION');
  }
  if (dc.status === DC_STATUS.CANCELLED) {
    throw new InterStoreWorkflowError('A cancelled Delivery Challan cannot be rejected.', 409);
  }

  const currentRecStatus = deriveReceivingStatus(dc);
  if (currentRecStatus === 'accepted') {
    throw new InterStoreWorkflowError(
      'This Delivery Challan has already been accepted. Use Purchase Return instead of rejecting.',
      409
    );
  }
  if (dc.unacceptedReturnInvoiceIds?.length) {
    throw new InterStoreWorkflowError('This return is awaiting physical receipt at the original warehouse.');
  }
  if (currentRecStatus === 'rejected') {
    throw new InterStoreWorkflowError('This Delivery Challan has already been rejected.', 409);
  }

  const invoices = dc.dcType === 'return'
    ? []
    : await StoreSalesInvoice.find({
      status: { $ne: 'cancelled' },
      $or: [
        { deliveryChallanIds: dc._id },
        ...(dc.salesInvoiceId ? [{ _id: dc.salesInvoiceId }] : []),
      ],
    }).session(session || null).lean();

  if (dc.dcType !== 'return' && !invoices.length) {
    throw new InterStoreWorkflowError(
      'Waiting for the sending business to generate the Sales Invoice before rejecting.',
      409,
      'AWAITING_SALES_INVOICE'
    );
  }

  const now = new Date();
  const actor = String(user?.name || user?.email || '');
  const updatedDc = await StoreDeliveryChallan.findOneAndUpdate(
    { _id: dc._id, receivingStatus: { $nin: [RECEIVING_STATUS.ACCEPTED, RECEIVING_STATUS.REJECTED] } },
    {
      $set: {
        receivingStatus: RECEIVING_STATUS.REJECTED,
        rejectedAt: now,
        rejectedBy: actor,
        rejectedUserId: String(user?.id || ''),
        rejectionReason: cleanReason,
      },
    },
    { new: true, ...(session ? { session } : {}) }
  ).lean();
  if (!updatedDc) throw new InterStoreWorkflowError('This Delivery Challan is no longer awaiting approval.');

  if (dc.returnDispatchMode === 'rdc') {
    await settleBarcodePurchaseReturn(updatedDc, session, user, true);
    await StoreDeliveryChallan.updateOne(
      { _id: dc._id },
      { $set: { financialStatus: 'cancelled' } },
      session ? { session } : {}
    );
    return { challan: { ...updatedDc, financialStatus: 'cancelled' }, invoices: [] };
  }

  if (dc.returnDispatchMode === 'purchaseReturn') {
    await settleBarcodePurchaseReturn(updatedDc, session, user, true);
    const cancelled = await StoreSalesReturn.updateOne({
      _id: dc.purchaseReturnId, returnDeliveryChallanId: dc._id, status: 'pending_receipt',
    }, { $set: { status: 'cancelled' } }, { session });
    if (!cancelled.modifiedCount) throw new InterStoreWorkflowError('The Purchase Return is no longer awaiting receipt.');
    return { challan: updatedDc, invoices: [] };
  }

  const returningInvoices = [];
  for (const inv of invoices) {
    if (inv.receivingStatus === RECEIVING_STATUS.ACCEPTED) continue;
    await settleStoreReceipt({ invoice: inv, challan: dc, session, user, returning: true });
    if (inv.stockReceiptDeferred) returningInvoices.push(inv);
    await PurchaseInvoice.updateOne({ salesInvoiceId: inv._id, sourceType: 'interStoreSell', status: 'pending' },
      { $set: { status: 'rejected' } }, { session });
    const linkedIds = inv.deliveryChallanIds?.length ? inv.deliveryChallanIds : [dc._id];
    const linkedDcs = await StoreDeliveryChallan.find({
      _id: { $in: linkedIds },
      status: { $ne: DC_STATUS.CANCELLED },
    }).session(session || null).lean();
    const anyAccepted = linkedDcs.some((d) => deriveReceivingStatus(d) === 'accepted');
    await StoreSalesInvoice.updateOne(
      { _id: inv._id },
      {
        $set: {
          receivingStatus: anyAccepted ? 'partially_accepted' : RECEIVING_STATUS.REJECTED,
          rejectedAt: now,
          rejectedBy: actor,
          rejectionReason: cleanReason,
        },
      },
      session ? { session } : {}
    );
  }

  if (returningInvoices.length) {
    const scope = { businessId: dc.toBusinessId || businessId, locationId: dc.toLocationId, finYear: dc.finYear || '' };
    const dcNo = await nextSeriesNumber(StoreDeliveryChallan, 'dcNo', 'ISDC/', { scope, pad: 4 }, session);
    const items = returningInvoices.flatMap(inv => inv.items
      .filter(line => String(line.challanId) === String(dc._id))
      .map(({ stockMoves, ...line }) => line));
    await StoreDeliveryChallan.create([{
      ...scope, module: MODULE, dcType: 'return', postingStage: 'invoice',
      fromBusinessId: scope.businessId, toBusinessId: dc.businessId, toLocationId: dc.locationId,
      stockPointId: dc.toStockPointId, toStockPointId: dc.stockPointId,
      sourceDeliveryChallanId: dc._id, sourceSalesInvoiceId: returningInvoices[0]._id,
      unacceptedReturnInvoiceIds: returningInvoices.map(inv => inv._id),
      status: DC_STATUS.DISPATCHED, receivingStatus: RECEIVING_STATUS.PENDING,
      dcNo, dcDate: now, dispatchedAt: now, returnReason: cleanReason, createdBy: actor,
      items, totalQty: r2(items.reduce((sum, line) => sum + line.qty, 0)),
    }], { session });
  }

  return { challan: updatedDc, invoices };
}

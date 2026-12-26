import { isValidObjectId } from 'mongoose';

const id = (v) => String(v || '').trim();
const normCode = (v) => String(v || '').trim().toUpperCase();

/**
 * Resolve barcode-wise original Sales Invoice number and date for a
 * StoreSalesReturn document using batched queries (zero N+1 queries).
 *
 * Resolution priority per line (never fabricating or blindly copying header):
 *   1. Direct item.salesInvoiceId -> StoreSalesInvoice
 *   2. Linked RDC item (matching lineId or unique barcodeNo) -> salesInvoiceId
 *   3. Original forward DC item/header (when unambiguous) -> salesInvoiceId
 *   4. Single-invoice legacy header ONLY when the line's lineId/barcodeNo is
 *      verified to exist on that invoice
 *
 * Strictly uses StoreSalesInvoice.invoiceNo and StoreSalesInvoice.invoiceDate
 * (never returnDate, dcDate, grcDate, or createdAt).
 */
export function resolveBarcodeInvoiceMap({ doc, rdcDocs = [], dcDocs = [], invoices = [] }) {
  const items = Array.isArray(doc?.items) ? doc.items : [];
  const invById = new Map(invoices.map((inv) => [id(inv._id), inv]));
  const rdcById = new Map(rdcDocs.map((dc) => [id(dc._id), dc]));
  const dcById = new Map(dcDocs.map((dc) => [id(dc._id), dc]));

  const docRdcIds = [...new Set([
    ...(doc?.returnDeliveryChallanId ? [id(doc.returnDeliveryChallanId)] : []),
    ...(Array.isArray(doc?.returnDeliveryChallanIds) ? doc.returnDeliveryChallanIds.map(id) : []),
  ].filter(Boolean))];

  const headerInvIds = [...new Set([
    ...(doc?.salesInvoiceId ? [id(doc.salesInvoiceId)] : []),
    ...(Array.isArray(doc?.salesInvoiceIds) ? doc.salesInvoiceIds.map(id) : []),
  ].filter(Boolean))];
  const singleHeaderInv = headerInvIds.length === 1 ? invById.get(headerInvIds[0]) : null;

  const findRdcLine = (rdc, line) => {
    const rdcLines = Array.isArray(rdc?.items) ? rdc.items : [];
    if (line?.lineId) {
      const byLineId = rdcLines.find((rl) => id(rl.lineId) === id(line.lineId));
      if (byLineId) return byLineId;
    }
    const targetBarcode = normCode(line?.barcodeNo);
    if (!targetBarcode) return null;
    const matches = rdcLines.filter((rl) => normCode(rl.barcodeNo) === targetBarcode);
    return matches.length === 1 ? matches[0] : null;
  };

  const invoiceContainsLine = (inv, line) => {
    if (!inv || !Array.isArray(inv.items)) return false;
    if (line?.lineId && inv.items.some((il) => id(il.lineId) === id(line.lineId))) return true;
    const targetBarcode = normCode(line?.barcodeNo);
    if (targetBarcode && inv.items.some((il) => normCode(il.barcodeNo) === targetBarcode)) return true;
    return false;
  };

  return items.map((line) => {
    let resolvedInvId = isValidObjectId(line?.salesInvoiceId) ? id(line.salesInvoiceId) : '';
    let resolvedRdcLine = null;

    if (!resolvedInvId) {
      const candidateRdcIds = isValidObjectId(line?.rdcId) ? [id(line.rdcId)] : docRdcIds;
      for (const rdcId of candidateRdcIds) {
        const rdc = rdcById.get(rdcId);
        if (!rdc) continue;
        const hit = findRdcLine(rdc, line);
        if (hit) {
          resolvedRdcLine = hit;
          if (isValidObjectId(hit.salesInvoiceId)) {
            resolvedInvId = id(hit.salesInvoiceId);
            break;
          }
        }
      }
    }

    if (!resolvedInvId) {
      const origDcId = isValidObjectId(line?.originalDcId || line?.challanId || resolvedRdcLine?.originalDcId)
        ? id(line?.originalDcId || line?.challanId || resolvedRdcLine?.originalDcId)
        : '';
      if (origDcId) {
        const origDc = dcById.get(origDcId);
        if (origDc && isValidObjectId(origDc.salesInvoiceId)) {
          resolvedInvId = id(origDc.salesInvoiceId);
        }
      }
    }

    if (!resolvedInvId && singleHeaderInv && invoiceContainsLine(singleHeaderInv, line)) {
      resolvedInvId = id(singleHeaderInv._id);
    }

    const inv = resolvedInvId ? invById.get(resolvedInvId) : null;
    const originalInvoiceNo = String(
      inv?.invoiceNo || line?.salesInvoiceNo || resolvedRdcLine?.salesInvoiceNo || ''
    ).trim();
    const originalInvoiceDate = inv?.invoiceDate || line?.salesInvoiceDate || null;

    return {
      ...line,
      originalInvoiceId: resolvedInvId || '',
      originalInvoiceNo,
      originalInvoiceDate,
    };
  });
}

export async function enrichSalesReturnItemsWithInvoices({
  doc,
  StoreDeliveryChallan,
  StoreSalesInvoice,
}) {
  const items = Array.isArray(doc?.items) ? doc.items : [];
  if (!items.length) return [];

  const needRdcFallback = items.some((l) => !isValidObjectId(l?.salesInvoiceId));
  const rdcIds = needRdcFallback
    ? [...new Set([
      ...items.map((l) => id(l?.rdcId)),
      ...(doc?.returnDeliveryChallanId ? [id(doc.returnDeliveryChallanId)] : []),
      ...(Array.isArray(doc?.returnDeliveryChallanIds) ? doc.returnDeliveryChallanIds.map(id) : []),
    ].filter(isValidObjectId))]
    : [];

  const rdcDocs = rdcIds.length
    ? await StoreDeliveryChallan.find({ _id: { $in: rdcIds } })
      .select('_id dcNo salesInvoiceId items.lineId items.barcodeNo items.salesInvoiceId items.salesInvoiceNo items.originalDcId')
      .lean()
    : [];

  const origDcIds = needRdcFallback
    ? [...new Set([
      ...items.map((l) => id(l?.originalDcId || l?.challanId)),
      ...rdcDocs.flatMap((d) => (d.items || []).map((rl) => id(rl?.originalDcId))),
    ].filter(isValidObjectId))]
    : [];

  const dcDocs = origDcIds.length
    ? await StoreDeliveryChallan.find({ _id: { $in: origDcIds } })
      .select('_id dcNo salesInvoiceId')
      .lean()
    : [];

  const headerInvIds = [...new Set([
    ...(doc?.salesInvoiceId ? [id(doc.salesInvoiceId)] : []),
    ...(Array.isArray(doc?.salesInvoiceIds) ? doc.salesInvoiceIds.map(id) : []),
  ].filter(isValidObjectId))];

  const invIds = [...new Set([
    ...items.map((l) => id(l?.salesInvoiceId)),
    ...rdcDocs.flatMap((d) => (d.items || []).map((rl) => id(rl?.salesInvoiceId))),
    ...dcDocs.map((d) => id(d?.salesInvoiceId)),
    ...headerInvIds,
  ].filter(isValidObjectId))];

  const needsItemVerify = needRdcFallback && headerInvIds.length === 1;
  const invoices = invIds.length
    ? await StoreSalesInvoice.find({ _id: { $in: invIds } })
      .select(needsItemVerify ? '_id invoiceNo invoiceDate items.lineId items.barcodeNo' : '_id invoiceNo invoiceDate')
      .lean()
    : [];

  return resolveBarcodeInvoiceMap({ doc, rdcDocs, dcDocs, invoices });
}

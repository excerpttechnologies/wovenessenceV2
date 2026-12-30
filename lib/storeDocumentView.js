import { cashierBarcode, cashierImage } from '@/lib/cashierData';
import { isValidObjectId } from 'mongoose';
import QRCode from 'qrcode';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import Item from '@/models/Item';
import Grc from '@/models/Grc';
import StockPoint from '@/models/StockPoint';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { imageUrl } from '@/lib/inventory';
import { resolveLineGst } from '@/lib/storeGst';

const byId = (rows) => new Map(rows.map(row => [String(row._id), row]));

export function storeInvoiceForDisplay({
  profitSharingPercent, profitShareAmount, profitShareAdjustedAmount, profitSharingAccounts,
  journalId, gstzen, einvoice, ewayBill, items, ...doc
}) {
  return {
    ...doc,
    items: (items || []).map(({ profitSharing, lineProfitShare, sharedAmountsAdjusted, ...line }) => line),
  };
}

export function barcodeRsp(barcode) {
  for (const value of [barcode?.retailPrice, barcode?.rsp]) {
    if (value == null || String(value).trim() === '') continue;
    const amount = Number(value);
    if (Number.isFinite(amount) && amount >= 0) return amount;
  }
  return null;
}

/* The Inter Store billing rate shown as RSP on the challan: the barcode's
   real retail price first, then the selling-price fallbacks. Server and
   lookup must agree, so both call this - the client-sent unitRate is never
   trusted on save. */
export function barcodeRate(barcode) {
  for (const value of [barcode?.retailPrice, barcode?.rsp, barcode?.offerPrice,
    barcode?.wspPrice, barcode?.wsp, barcode?.dpPrice, barcode?.dp]) {
    const amount = Number(value);
    if (Number.isFinite(amount) && amount > 0) return amount;
  }
  return 0;
}

/**
 * Resolve ONLY the explicit WSP (Wholesale Selling Price) from a barcode row.
 * Never falls back to RSP, offer price, DP, or cost price, and never computes
 * an arbitrary markup rate. Returns null when WSP is missing or zero.
 */
export function barcodeWspRate(barcode) {
  for (const value of [barcode?.wspPrice, barcode?.wsp]) {
    if (value == null || String(value).trim() === '') continue;
    const amount = Number(String(value).replace(/,/g, '').trim());
    if (Number.isFinite(amount) && amount > 0) return Math.round(amount * 100) / 100;
  }
  return null;
}

export async function storeLineMetadata(barcode) {
  const item = barcode.itemId && isValidObjectId(barcode.itemId)
    ? await Item.findById(barcode.itemId).select('itemCode name').lean()
    : null;
  return {
    itemId: barcode.itemId || null,
    itemCode: item?.itemCode || barcode.itemCode || '',
    itemName: item?.name || barcode.printDescription || barcode.supplierDescription || '',
    printDescription: barcode.printDescription?.trim() || '',
    rsp: barcodeRsp(barcode),
    image: imageUrl(barcode.imageUrl || barcode.filePath, barcode.barcodeNo, barcode.barcodeGenerated, barcode.oldBarcode),
  };
}

export async function gstSlabLabel(businessId, line) {
  const { gstPct, taxName, taxId } = await resolveLineGst({ businessId, line });
  return taxName || (taxId ? gstPct + '%' : '');
}

// Use the original barcode reference for older documents. There may be another
// stock row with the same printed barcode and different price or ownership.
export async function storeDisplayLines(doc, { challan = false, inwardSummary = false } = {}) {
  const lines = doc.items || [];
  const barcodeIdOf = line => line.barcodeId || line.stockMoves?.[0]?.barcodeId;
  const barcodeIds = lines.map(barcodeIdOf).filter(isValidObjectId);
  const barcodes = byId(barcodeIds.length ? await BarcodeLabel.find({ _id: { $in: barcodeIds } })
    .select('barcodeNo barcodeGenerated oldBarcode itemId itemCode retailPrice rsp imageUrl filePath grcId printDescription supplierDescription').lean() : []);
  const itemIds = lines.map(line => line.itemId || barcodes.get(String(barcodeIdOf(line)))?.itemId).filter(isValidObjectId);
  const grcIds = challan && !inwardSummary ? lines.flatMap(line => {
    const barcode = barcodes.get(String(barcodeIdOf(line)));
    return !line.printDescription?.trim() && !barcode?.printDescription?.trim() && isValidObjectId(barcode?.grcId)
      ? [barcode.grcId] : [];
  }) : [];
  const [itemRows, grcRows] = await Promise.all([
    itemIds.length ? Item.find({ _id: { $in: itemIds } }).select('itemCode name description').lean() : [],
    grcIds.length ? Grc.find({ _id: { $in: grcIds } })
      .select('grcItems.barcodeLabelId grcItems.barcodeNo grcItems.printDescription grcItems.supplierDescription').lean() : [],
  ]);
  const items = byId(itemRows);
  const grcs = byId(grcRows);
  return Promise.all(lines.map(async line => {
    const barcode = barcodes.get(String(barcodeIdOf(line)));
    const item = items.get(String(line.itemId || barcode?.itemId));
    const mapped = {
      ...line,
      barcodeNo: line.barcodeNo || barcode?.barcodeNo || barcode?.barcodeGenerated || '',
      itemId: line.itemId || barcode?.itemId || null,
      itemCode: (line.itemCode !== line.barcodeNo && line.itemCode) || item?.itemCode || barcode?.itemCode || '',
      itemName: line.itemName || item?.name || '',
      rsp: Object.hasOwn(line, 'rsp') ? line.rsp : barcodeRsp(barcode),
    };
    if (inwardSummary) return {
      barcodeNo: cashierBarcode(line.barcodeNo) || cashierBarcode(barcode?.barcodeNo),
      itemCode: cashierBarcode(mapped.itemCode),
      itemName: item?.name || line.printDescription || barcode?.printDescription || '',
      printDescription: line.printDescription?.trim() || barcode?.printDescription?.trim() || '',
      hsn: line.hsn || line.hsnCode || '',
      uom: line.uom || '',
      qty: line.qty,
      rsp: barcodeRsp(barcode) ?? barcodeRsp({ rsp: line.rsp }),
      image: cashierImage(imageUrl(line.image || barcode?.imageUrl || barcode?.filePath, cashierBarcode(line.barcodeNo) || barcode?.barcodeNo)),
      ...(doc.dcType === 'return' ? {
        returnReason: line.returnReason || '',
        otherReturnReason: line.otherReturnReason || '',
        remarks: line.remarks || '',
      } : {}),
    };
    if (!challan) return mapped;
    const originalNumber = line.barcodeNo || barcode?.barcodeNo || barcode?.barcodeGenerated || '';
    const receivedLines = grcs.get(String(barcode?.grcId))?.grcItems || [];
    const matchingNumbers = originalNumber ? receivedLines.filter(row => row.barcodeNo === originalNumber) : [];
    const receivedLine = receivedLines.find(row => String(row.barcodeLabelId) === String(barcode?._id))
      || (matchingNumbers.length === 1 ? matchingNumbers[0] : null);
    return {
      ...mapped,
      barcodeNo: originalNumber,
      printDescription: line.printDescription?.trim() || barcode?.printDescription?.trim() || receivedLine?.printDescription?.trim()
        || barcode?.supplierDescription?.trim() || receivedLine?.supplierDescription?.trim() || item?.description?.trim() || mapped.itemName,
      image: imageUrl(line.image || barcode?.imageUrl || barcode?.filePath, line.barcodeNo, barcode?.barcodeGenerated, barcode?.oldBarcode),
      gstSlab: line.gstSlab || line.slabName || await gstSlabLabel(doc.businessId, line) || (line.gstPct > 0 ? line.gstPct + '%' : ''),
    };
  }));
}

export async function storeDocumentParties(doc, { challan = false } = {}) {
  const locationIds = [doc.locationId, doc.toLocationId].filter(isValidObjectId);
  const locations = byId(await CompanyLocation.find({ _id: { $in: locationIds } })
    .select('name businessId addressLine1 addressLine2 city state zipCode mobile alternateContactNumber gstin').lean());
  const source = locations.get(String(doc.locationId));
  const destination = locations.get(String(doc.toLocationId));
  const businessIds = [doc.businessId, doc.toBusinessId || destination?.businessId].filter(isValidObjectId);
  const pointIds = [doc.stockPointId, doc.toStockPointId].filter(isValidObjectId);
  const [businessRows, pointRows] = await Promise.all([
    Business.find({ _id: { $in: businessIds } })
      .select('name businessPrintName addressLine1 addressLine2 city state zipCode mobile alternateContactNumber gstin').lean(),
    challan && pointIds.length ? StockPoint.find({ _id: { $in: pointIds } }).select('stockPoint').lean() : [],
  ]);
  const businesses = byId(businessRows);
  const points = byId(pointRows);
  return {
    source,
    destination,
    seller: businesses.get(String(doc.businessId)),
    buyer: businesses.get(String(doc.toBusinessId || destination?.businessId)),
    stockPoint: points.get(String(doc.stockPointId))?.stockPoint,
    destinationStockPoint: points.get(String(doc.toStockPointId))?.stockPoint,
  };
}

export async function storeInvoiceAcknowledgement(einvoice, environment) {
  if (einvoice?.status !== 'GENERATED' || !einvoice.irn || (!environment && einvoice.mode !== 'live')) return null;
  const { irn, ackNo, ackDate, signedQrCode } = einvoice;
  const qrCode = signedQrCode
    ? await QRCode.toDataURL(signedQrCode, { errorCorrectionLevel: 'M', margin: 4, scale: 6 }).catch(() => '')
    : '';
  return { irn, ackNo, ackDate, qrCode, sandbox: environment === 'sandbox' };
}

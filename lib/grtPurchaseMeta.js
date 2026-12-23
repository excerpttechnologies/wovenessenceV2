import { isValidObjectId } from 'mongoose';
import Grc from '@/models/Grc';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import { barcodeKey, grcNumberForBarcode, parseBarcodeValue } from '@/lib/barcodeValue';
import { computeFinalRate, round2 } from '@/lib/barcodePricing';

const clean = (value) => String(value ?? '').trim();
const unique = (values) => [...new Set(values.map(clean).filter(Boolean))];
const only = (rows) => rows.length === 1 ? rows[0] : undefined;
const sameBarcode = (row, code) => code && barcodeKey(row?.barcodeNo) === code;
const first = (...values) => values.map(clean).find(Boolean) || '';
const price = (...values) => values.filter((value) => clean(value) !== '').map(Number)
  .find((value) => Number.isFinite(value) && value >= 0);
const supplierSerial = (value) => /^[-–—]+$/.test(clean(value)) ? '' : clean(value);

export async function loadGrtPurchaseMetadata(labels, supplierId) {
  const grcIds = unique(labels.map((label) => label.grcId)).filter(isValidObjectId);
  const numbers = unique(labels.map((label) => label.grcNo || parseBarcodeValue(label.barcodeGenerated)?.grcNumber));
  const grcNumbers = unique(numbers.flatMap((number) => [number, grcNumberForBarcode(number), `GRC ${grcNumberForBarcode(number)}`]));
  const businesses = unique(labels.map((label) => label.businessId)).filter(isValidObjectId);
  const matches = [
    ...(grcIds.length ? [{ _id: { $in: grcIds } }] : []),
    ...(grcNumbers.length ? [{ grcNumber: { $in: grcNumbers } }] : []),
  ];
  const receipts = businesses.length && matches.length && isValidObjectId(supplierId) ? await Grc.find({
    businessId: { $in: businesses }, supplierId, $or: matches,
  }).select('businessId grcNumber purchaseInvoiceId vendorDocNo grcItems items').lean() : [];
  const invoiceIds = unique(receipts.map((receipt) => receipt.purchaseInvoiceId)).filter(isValidObjectId);
  const invoices = invoiceIds.length ? await PurchaseInvoice.find({ _id: { $in: invoiceIds }, supplierId })
    .select('businessId vendorDocNo purchaseInvoiceNo grcNumber items').lean() : [];
  const invoiceById = new Map(invoices.map((invoice) => [clean(invoice._id), invoice]));
  return new Map(labels.map((label) => {
    const storedReference = parseBarcodeValue(label.barcodeGenerated);
    const number = first(label.grcNo, storedReference?.grcNumber);
    const scoped = receipts.filter((receipt) => clean(receipt.businessId) === clean(label.businessId));
    const matchingReceipt = clean(label.supplierId) === clean(supplierId) ? only(scoped.filter((row) => (
      number && grcNumberForBarcode(row.grcNumber) === grcNumberForBarcode(number)
    ))) : undefined;
    const receipt = scoped.find((row) => clean(row._id) === clean(label.grcId)) || matchingReceipt;
    const invoice = invoiceById.get(clean(receipt?.purchaseInvoiceId));
    const barcode = barcodeKey(label.barcodeNo);
    const invoiceLine = only((invoice?.items || []).filter((row) => sameBarcode(row, barcode)));
    const receiptLines = Array.isArray(receipt?.grcItems) && receipt.grcItems.length ? receipt.grcItems : (receipt?.items || []);
    const exactLine = only(receiptLines.filter((row) => clean(row.barcodeLabelId || row.barcodeId) === clean(label._id)))
      || only(receiptLines.filter((row) => sameBarcode(row, barcode)));
    const parsedSerial = storedReference && storedReference.grcNumber === grcNumberForBarcode(receipt?.grcNumber)
      ? storedReference.billSlNo : '';
    const serial = first(...[label.billSlNo, exactLine?.billSlNo, invoiceLine?.billSlNo, parsedSerial].map(supplierSerial));
    const receiptLine = exactLine || only(receiptLines.filter((row) => serial && supplierSerial(row.billSlNo) === serial));
    const vendorNumber = [receipt?.vendorDocNo, invoice?.vendorDocNo].map(clean).find((value) => (
      value && ![receipt?.grcNumber, invoice?.purchaseInvoiceNo, invoice?.grcNumber].map(clean).includes(value)
    )) || '';
    const purchaseRate = price(label.purRate, receiptLine?.purRate, invoiceLine?.purRate, invoiceLine?.unitRate);
    const explicitNet = price(label.finalNet, receiptLine?.finalNet, invoiceLine?.finalNet);
    const discount = price(label.discount, label.disc, receiptLine?.discount, receiptLine?.disc, invoiceLine?.discountPct);
    const discountType = first(label.discountType, receiptLine?.discountType);
    const netRate = explicitNet ?? (purchaseRate !== undefined && discount !== undefined
      ? computeFinalRate(purchaseRate, discount, discountType) : purchaseRate);
    return [clean(label._id), {
      purchaseInvoiceId: clean(receipt?.purchaseInvoiceId),
      supplierInvoiceNo: vendorNumber,
      supplierInvoiceLineNo: serial,
      supplierDescription: first(label.supplierDescription, receiptLine?.supplierDescription, invoiceLine?.supplierDescription),
      originalPurchaseRate: purchaseRate ?? null,
      originalPurchaseDiscount: purchaseRate !== undefined && netRate !== undefined
        ? round2(Math.max(0, purchaseRate - netRate)) : null,
      originalNetRate: netRate ?? null,
    }];
  }));
}

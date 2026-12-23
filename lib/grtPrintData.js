import { isValidObjectId } from 'mongoose';
import Business from '@/models/Business';
import Grc from '@/models/Grc';
import Supplier from '@/models/Supplier';
import { CONTACT_MODEL_BY_KIND } from '@/lib/contacts';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { barcodeKey, parseBarcodeValue } from '@/lib/barcodeValue';
import { derivePricing } from '@/lib/barcodePricing';

const clean = (value) => String(value ?? '').trim();
const distinct = (values) => [...new Set(values.map(clean).filter(Boolean))];
const ids = (values) => distinct(values).filter((value) => isValidObjectId(value));
const byId = (rows) => new Map(rows.map((row) => [String(row._id), row]));
const only = (rows) => rows.length === 1 ? rows[0] : undefined;
const barcode = (row) => barcodeKey(row?.barcodeNo);
const savedPrice = (rows, field) => rows.map((row) => Number(row?.[field]))
  .find((price) => Number.isFinite(price) && price > 0) ?? 0;

export async function loadGrtPrintData(doc) {
  const items = Array.isArray(doc.items) ? doc.items : [];
  const labelIds = ids(items.map((item) => item._id));
  const barcodes = distinct(items.map((item) => item.barcodeNo));
  const businessId = clean(doc.businessId);
  const labelMatches = [
    ...(labelIds.length ? [{ _id: { $in: labelIds } }] : []),
    ...(barcodes.length ? [{ barcodeNo: { $in: barcodes } }] : []),
  ];
  const [business, labels] = await Promise.all([
    businessId ? Business.findById(businessId).select('name parentBusinessId addressLine1 addressLine2 city state zipCode mobile email gstin').lean() : null,
    businessId && labelMatches.length ? BarcodeLabel.find({ businessId, $or: labelMatches })
      .select('barcodeNo barcodeGenerated grcId grcNo supplierId billSlNo supplierDescription retailPrice offerPrice').lean() : [],
  ]);
  const labelById = byId(labels);
  const labelByBarcode = new Map();
  for (const label of labels) {
    const key = barcode(label);
    if (key) labelByBarcode.set(key, [...(labelByBarcode.get(key) || []), label]);
  }
  const sources = items.map((item) => {
    const key = barcode(item);
    const linked = labelById.get(clean(item._id));
    const label = linked && (!key || barcode(linked) === key)
      ? linked
      : only(labelByBarcode.get(key) || []);
    const storedReference = parseBarcodeValue(label?.barcodeGenerated || item.barcodeGenerated);
    return {
      item,
      label,
      storedReference,
      grcId: clean(label?.grcId || item.grcId),
      grcNumber: clean(label?.grcNo || item.grcNo || item.grcNumber || storedReference?.grcNumber),
      supplierId: clean(label?.supplierId || doc.supplierId),
    };
  });

  const grcIds = ids(sources.map((source) => source.grcId));
  const grcNumbers = distinct(sources.map((source) => source.grcNumber));
  const supplierIds = ids(sources.map((source) => source.supplierId));
  const grcMatches = [
    ...(grcIds.length ? [{ _id: { $in: grcIds } }] : []),
    ...(businessId && grcNumbers.length && supplierIds.length ? [{
      grcNumber: { $in: grcNumbers }, supplierId: { $in: supplierIds },
    }] : []),
  ];
  const grcs = businessId && grcMatches.length ? await Grc.find({ businessId, $or: grcMatches })
    .select('businessId grcNumber supplierId grcItems items').lean() : [];
  const grcById = byId(grcs);
  const resolved = sources.map((source) => ({
    ...source,
    grc: grcById.get(source.grcId) || only(grcs.filter((grc) => (
      grc.grcNumber === source.grcNumber && String(grc.supplierId) === source.supplierId
    ))),
  }));

  const SupplierModel = CONTACT_MODEL_BY_KIND?.Supplier || Supplier;
  const masterIds = ids([doc.supplierId, ...resolved.map(({ grc, supplierId }) => grc?.supplierId || supplierId)]);
  const [parent, contactSuppliers, legacySuppliers] = await Promise.all([
    business?.parentBusinessId ? Business.findById(business.parentBusinessId).select('name').lean() : null,
    masterIds.length ? SupplierModel.find({ _id: { $in: masterIds } })
      .select('contactId businessName firstName middleName lastName gstNo gstin').lean() : [],
    masterIds.length && SupplierModel !== Supplier ? Supplier.find({ _id: { $in: masterIds } })
      .select('contactId businessName firstName middleName lastName gstNo gstin').lean() : [],
  ]);
  const legacyById = byId(legacySuppliers);
  const suppliers = contactSuppliers.length ? contactSuppliers : legacySuppliers;
  const supplierById = byId(suppliers);
  const supplier = supplierById.get(clean(doc.supplierId))
    || only(suppliers);
  const legacySupplier = legacyById.get(clean(supplier?._id || doc.supplierId));
  const supplierName = clean(supplier?.businessName)
    || [supplier?.firstName, supplier?.middleName, supplier?.lastName].map(clean).filter(Boolean).join(' ');
  const vendorGstNo = clean(doc.vendorGstNo)
    || clean(supplier?.gstNo)
    || clean(supplier?.gstin)
    || clean(legacySupplier?.gstNo)
    || clean(legacySupplier?.gstin);

  return {
    business: business && { ...business, name: clean(parent?.name) || business.name },
    supplierName,
    supplierCode: clean(supplier?.contactId),
    vendorGstNo,
    lines: resolved.map(({ item, label, grc, grcNumber, supplierId, storedReference }) => {
      const number = clean(grc?.grcNumber) || grcNumber;
      const code = clean(supplierById.get(clean(grc?.supplierId) || supplierId)?.contactId);
      const storedBill = storedReference
        && (!number || storedReference.grcNumber === number)
        && (!code || storedReference.supplierCode === code) ? storedReference.billSlNo : '';
      const billSlNo = clean(label?.billSlNo) || clean(item.billSlNo) || storedBill;
      const receiptItems = Array.isArray(grc?.grcItems) && grc.grcItems.length
        ? grc.grcItems : (Array.isArray(grc?.items) ? grc.items : []);
      const key = barcode(item);
      const labelId = clean(label?._id || item._id);
      const barcodeReceiptItem = only(receiptItems.filter((line) => labelId && clean(line.barcodeLabelId) === labelId))
        || only(receiptItems.filter((line) => key && barcode(line) === key));
      const receiptItem = barcodeReceiptItem
        || only(receiptItems.filter((line) => billSlNo && clean(line.billSlNo) === billSlNo));
      const receiptBill = billSlNo || clean(receiptItem?.billSlNo);
      const qty = Number(item.qty);
      const priceSources = [item, barcodeReceiptItem, label];
      const retailPrice = savedPrice(priceSources, 'retailPrice');
      const offerPrice = savedPrice(priceSources, 'offerPrice');
      const { offerDiscountAmount } = derivePricing({ retailPrice, offerPrice });
      return {
        reference: `*${receiptBill || '—'}*${Number.isFinite(qty) && qty > 0 ? qty : '—'}`,
        supplierDescription: clean(label?.supplierDescription) || clean(receiptItem?.supplierDescription)
          || clean(item.supplierDescription),
        discount: Math.max(0, offerDiscountAmount),
        netPrice: offerPrice || retailPrice,
      };
    }),
  };
}

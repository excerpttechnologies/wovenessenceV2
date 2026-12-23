import { isValidObjectId } from 'mongoose';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import Grc from '@/models/Grc';
import Supplier from '@/models/Supplier';
import { CONTACT_MODEL_BY_KIND } from '@/lib/contacts';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { barcodeKey, parseBarcodeValue } from '@/lib/barcodeValue';
import { loadGrtPurchaseMetadata } from '@/lib/grtPurchaseMeta';

const clean = (value) => String(value ?? '').trim();
const distinct = (values) => [...new Set(values.map(clean).filter(Boolean))];
const ids = (values) => distinct(values).filter((value) => isValidObjectId(value));
const byId = (rows) => new Map(rows.map((row) => [String(row._id), row]));
const only = (rows) => rows.length === 1 ? rows[0] : undefined;
const barcode = (row) => barcodeKey(row?.barcodeNo);
const ADDRESS_FIELDS = 'addressLine1 addressLine2 city state zipCode mobile gstin';
const SUPPLIER_FIELDS = 'contactId businessName firstName middleName lastName gstNo gstin sameAsBilling '
  + ['shipping', 'billing'].map((prefix) => [
    'AddressLine1', 'AddressLine2', 'City', 'State', 'ZipCode', 'Mobile', 'AlternateContactNumber', 'Landline',
  ].map((field) => prefix + field).join(' ')).join(' ');

function recipientAddress(supplier, legacySupplier) {
  const masters = [supplier, legacySupplier].filter(Boolean);
  const hasBilling = (master) => clean(master?.billingAddressLine1) || clean(master?.billingAddressLine2);
  const hasShipping = (master) => clean(master?.shippingAddressLine1) || clean(master?.shippingAddressLine2);
  const master = masters.find((entry) => hasBilling(entry) || hasShipping(entry)) || supplier;
  const prefix = (!master?.sameAsBilling || !hasBilling(master)) && hasShipping(master) ? 'shipping' : 'billing';
  const address = (field) => clean(master?.[prefix + field]);
  return {
    addressLines: [address('AddressLine1'), address('AddressLine2')].filter(Boolean),
    city: address('City'),
    state: address('State'),
    zipCode: address('ZipCode'),
    phone: address('Mobile') || address('Landline') || address('AlternateContactNumber')
      || masters.map((entry) => clean(entry.billingMobile) || clean(entry.billingLandline)).find(Boolean) || '',
  };
}

export async function loadGrtPrintData(doc) {
  const items = Array.isArray(doc.items) ? doc.items : [];
  const labelIds = ids(items.map((item) => item._id));
  const barcodes = distinct(items.map((item) => item.barcodeNo));
  const businessId = clean(doc.businessId);
  const labelMatches = [
    ...(labelIds.length ? [{ _id: { $in: labelIds } }] : []),
    ...(barcodes.length ? [{ barcodeNo: { $in: barcodes } }] : []),
  ];
  const [business, location, labels] = await Promise.all([
    businessId ? Business.findById(businessId).select(`name parentBusinessId email ${ADDRESS_FIELDS}`).lean() : null,
    businessId && isValidObjectId(clean(doc.locationId)) ? CompanyLocation.findOne({
      _id: doc.locationId, businessId,
    }).select(ADDRESS_FIELDS).lean() : null,
    businessId && labelMatches.length ? BarcodeLabel.find({ $and: [
      { $or: labelMatches }, { $or: [{ businessId }, { currentBusinessId: businessId }] },
    ] }).select('businessId barcodeNo barcodeGenerated grcId grcNo supplierId billSlNo supplierDescription purRate finalNet disc discount discountType uom uomType').lean() : [],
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
    const matchingBarcode = (labelByBarcode.get(key) || []).filter((unit) => clean(unit.supplierId) === clean(doc.supplierId));
    const label = linked && (!key || barcode(linked) === key)
      ? linked
      : only(matchingBarcode);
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
  const [parent, contactSuppliers, legacySuppliers, purchaseMetadata] = await Promise.all([
    business?.parentBusinessId ? Business.findById(business.parentBusinessId).select('name').lean() : null,
    masterIds.length ? SupplierModel.find({ _id: { $in: masterIds } })
      .select(SUPPLIER_FIELDS).lean() : [],
    masterIds.length && SupplierModel !== Supplier ? Supplier.find({ _id: { $in: masterIds } })
      .select(SUPPLIER_FIELDS).lean() : [],
    loadGrtPurchaseMetadata(sources.map(({ item, label, grcId, grcNumber }, index) => ({
      ...(label || { businessId, supplierId: doc.supplierId, barcodeNo: item.barcodeNo, billSlNo: item.billSlNo, barcodeGenerated: item.barcodeGenerated }),
      _id: label?._id || item._id || `legacy-${index}`, grcId, grcNo: grcNumber,
    })), clean(doc.supplierId)),
  ]);
  const legacyById = byId(legacySuppliers);
  const suppliers = contactSuppliers.length ? contactSuppliers : legacySuppliers;
  const supplierById = byId(suppliers);
  const supplier = supplierById.get(clean(doc.supplierId)) || legacyById.get(clean(doc.supplierId))
    || only(suppliers);
  const legacySupplier = legacyById.get(clean(supplier?._id || doc.supplierId));
  const supplierName = clean(supplier?.businessName)
    || [supplier?.firstName, supplier?.middleName, supplier?.lastName].map(clean).filter(Boolean).join(' ');
  const supplierGstin = clean(supplier?.gstNo)
    || clean(supplier?.gstin)
    || clean(legacySupplier?.gstNo)
    || clean(legacySupplier?.gstin);
  const vendorGstNo = clean(doc.vendorGstNo) || supplierGstin;
  const companyName = clean(parent?.name) || clean(business?.name);
  const isTempleFabrics = companyName.toUpperCase() === 'TEMPLE FABRICS';
  const dispatch = clean(location?.addressLine1) || clean(location?.addressLine2) ? location : business;
  const dispatchText = (value) => isTempleFabrics
    ? clean(value).toLowerCase().replace(/\bkms\b|\b[a-z]/g, (word) => word.toUpperCase())
    : clean(value);
  const dispatchCity = clean(dispatch?.city);

  return {
    business: business && { ...business, name: companyName },
    supplierName,
    supplierCode: clean(supplier?.contactId),
    vendorGstNo,
    parcel: {
      recipient: {
        name: clean(legacySupplier?.businessName) || supplierName || clean(doc.supplierName) || clean(items[0]?.supplierName),
        ...recipientAddress(supplier, legacySupplier),
        gstin: supplierGstin || vendorGstNo,
      },
      sender: {
        name: isTempleFabrics ? 'Temple Fabrics' : companyName,
        addressLines: [dispatch?.addressLine1, dispatch?.addressLine2].map(dispatchText).filter(Boolean),
        city: isTempleFabrics && /^bangalore urban$/i.test(dispatchCity) ? 'Bengaluru' : dispatchCity,
        state: dispatchText(dispatch?.state),
        zipCode: clean(dispatch?.zipCode),
        phone: isTempleFabrics ? '9945158629' : clean(location?.mobile) || clean(business?.mobile),
        gstin: clean(location?.gstin) || clean(business?.gstin),
      },
    },
    lines: resolved.map(({ item, label, grc, grcNumber, supplierId, storedReference }, index) => {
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
      const purchase = purchaseMetadata.get(clean(label?._id || item._id || `legacy-${index}`));
      const singleItemVendorDoc = items.length === 1 && clean(doc.vendorDocNo) !== number ? clean(doc.vendorDocNo) : '';
      const supplierSerial = clean(item.supplierInvoiceLineNo) || purchase?.supplierInvoiceLineNo
        || clean(item.billSlNo) || clean(receiptItem?.billSlNo);
      return {
        supplierInvoiceNo: clean(item.supplierInvoiceNo) || purchase?.supplierInvoiceNo || singleItemVendorDoc,
        supplierInvoiceLineNo: /^[-–—]+$/.test(supplierSerial) ? '' : supplierSerial,
        supplierDescription: clean(item.supplierInvoiceNo) && clean(item.supplierDescription)
          || purchase?.supplierDescription || clean(item.supplierDescription),
        originalPurchaseRate: item.originalPurchaseRate ?? purchase?.originalPurchaseRate ?? item.purRate,
        originalPurchaseDiscount: item.originalPurchaseDiscount ?? purchase?.originalPurchaseDiscount ?? null,
        uom: clean(item.uom) || clean(label?.uom) || clean(receiptItem?.uom),
        uomType: clean(item.uomType) || clean(label?.uomType) || clean(receiptItem?.uomType),
      };
    }),
  };
}

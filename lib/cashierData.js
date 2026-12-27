import { isComposedBarcodeValue } from './barcodeValue.js';

export function cashierBarcode(value) {
  const code = String(value || '').trim();
  return isComposedBarcodeValue(code) ? '' : code;
}

export function cashierImage(value) {
  if (!value) return '';
  try {
    // Legacy photo paths sometimes use the composed label number as the filename.
    return decodeURIComponent(value).includes('*') ? '' : value;
  } catch {
    return '';
  }
}

function pickScalars(record, keys) {
  return Object.fromEntries(keys.split(' ').flatMap(key => {
    const value = record?.[key];
    if (value === undefined) return [];
    if (value?._bsontype === 'ObjectId') return [[key, String(value)]];
    if (value instanceof Date || value === null || ['string', 'number', 'boolean'].includes(typeof value)) return [[key, value]];
    return [];
  }));
}

export function cashierRegisterDocument(doc) {
  return pickScalars(doc, '_id businessId locationId finYear status openedAt closedAt openingBalance closingBalance openedBy closedBy note createdAt updatedAt');
}

export function cashierScanUnit(unit) {
  return {
    ...pickScalars(unit, '_id itemId itemCode printDescription groupName uom uomType batchType qty availableQty hsn gst rsp offerPrice status currentLocationId returnableQty'),
    barcodeNo: cashierBarcode(unit.barcodeNo),
    itemName: unit.printDescription || unit.itemCode || '',
    description: unit.printDescription || '',
    image: cashierImage(unit.image),
  };
}

export function cashierCustomerDocument(doc) {
  return {
    ...cashierCustomerSnapshot(doc),
    ...pickScalars(doc, '_id businessId createdLocationId typeId contactKind contactId businessType shortName prefix normalizedMobile billingAlternateContactNumber scope status loyaltyPointsApplicable loyaltyPointSchemeId createdAt updatedAt'),
  };
}

export function cashierCustomerSnapshot(snapshot) {
  return snapshot ? pickScalars(snapshot, 'firstName middleName lastName businessName billingMobile billingEmail billingAddressLine1 billingAddressLine2 billingCity billingDistrict billingTaluk billingState billingCountry billingZipCode shippingAddressLine1 shippingAddressLine2 shippingCity shippingDistrict shippingTaluk shippingState shippingCountry shippingZipCode shippingMobile gstNo') : null;
}

function cashierPosLine(line) {
  return {
    ...pickScalars(line, '_id id itemId originalItemId itemCode code itemName name description printDescription groupName uom uomType qty soldQty closing availableQty isReturn stockIssue stockAddition batchType hsn gst rsp price rate unitRate offerPrice discountPct discountAmt discountAmount discountPctDisplay gross netAmount lineTotal taxAmount taxableAmount cgst sgst igst cgstAmount sgstAmount igstAmount gstMode creditValue salesPerson salesPersonName'),
    barcodeNo: cashierBarcode(line?.barcodeNo || line?.barcode),
    image: cashierImage(line?.image),
  };
}

const PAYMENT_KEYS = 'mode method type amount paid paymentMethod paymentMethodId accountId account name reference ref cardNo chequeNo transactionId note date custom loyalty';

export function cashierPosDocument(doc) {
  const result = pickScalars(doc, '_id businessId locationId stockPointId finYear date invoiceNo counterId createdByUserId createdByName updatedByUserId updatedByName processedByUserId customerId customerContact customerCode exempted billingType paymentStatus salesChannel shipping roundOff totalAmount netAmount taxableValue taxableAmount taxAmount paid sellDue loyaltyPointsRedeemed loyaltyPointsEarned loyaltyAmount loyaltySchemeId loyaltySchemeName loyaltyPointsReturned loyaltyPointsRestored sellNote staffNote exchangeParentInvoiceId exchangeParentInvoiceNo exchangeReturnId exchangeReturnNo exchangeCreditAmount exchangeReplacementAmount exchangeSettlementAmount exchangeRefundAmount parentInvoice parentInvoiceId parentInvoiceDate parentLocationId parentCashierId parentCashierName parentCounterId processedCounterId exchangeInvoiceId exchangeInvoiceNo customerName refundAmount refundMode customerCreditAmount reason notes returnedQty returnedCount processedBy holdNo salesPerson totalQty amendedAt originalDate originalTotalAmount createdBy createdAt updatedAt');
  if (Array.isArray(doc.items)) result.items = doc.items.map(cashierPosLine);
  if (Array.isArray(doc.payments)) {
    result.payments = doc.payments.map(payment => pickScalars(payment, PAYMENT_KEYS));
  }
  if (Array.isArray(doc.refundPayments)) {
    result.refundPayments = doc.refundPayments.filter(row => row && typeof row === 'object').map(row => pickScalars(row, PAYMENT_KEYS));
  }
  if (Array.isArray(doc.exchangeRefundPayments)) {
    result.exchangeRefundPayments = doc.exchangeRefundPayments.filter(row => row && typeof row === 'object').map(row => pickScalars(row, PAYMENT_KEYS));
  }
  if (doc.customerSnapshot) result.customerSnapshot = cashierCustomerSnapshot(doc.customerSnapshot);
  if (doc.shippingDetails) {
    result.shippingDetails = pickScalars(doc.shippingDetails, 'enabled provider customProvider amount taxInclusive gstRate taxableAmount cgst sgst igst totalGst totalAmount');
  }
  return result;
}

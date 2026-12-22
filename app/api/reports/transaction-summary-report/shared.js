import { num, r2, scopeFilter, linesOf, lineQty, lineNet } from '@/lib/reports';
import { parseIstDate, excludedDocument } from '@/app/api/reports/customer-report/shared';

export const TRANSFER_IN_TYPES = ['TRANSFER_IN', 'TRANSFER_RETURN_IN'];
export const TRANSFER_OUT_TYPES = ['TRANSFER_OUT', 'TRANSFER_RETURN_OUT', 'ECOM_OUT'];

export { excludedDocument };

export function istDateQuery(field, fromDate, toDate, fallbackCreated = false) {
  if (!fromDate && !toDate) return {};
  const range = {};
  if (fromDate) range.$gte = parseIstDate(fromDate, false) || new Date(fromDate);
  if (toDate) range.$lte = parseIstDate(toDate, true) || new Date(`${toDate}T23:59:59.999`);
  if (!fallbackCreated) return { [field]: range };
  return {
    $or: [
      { [field]: range },
      { [field]: null, createdAt: range },
      { [field]: { $exists: false }, createdAt: range },
    ],
  };
}

export function validateDateParams(sp, { required = false } = {}) {
  const fromDate = sp.get('fromDate') || '';
  const toDate = sp.get('toDate') || '';
  if (required && (!fromDate || !toDate)) {
    return { error: 'Date From and Date To are required.' };
  }
  if ((fromDate && Number.isNaN(new Date(fromDate).getTime()))
    || (toDate && Number.isNaN(new Date(toDate).getTime()))) {
    return { error: 'Enter valid report dates.' };
  }
  if (fromDate && toDate && new Date(fromDate) > new Date(toDate)) {
    return { error: 'Date From cannot be after Date To.' };
  }
  return { fromDate, toDate };
}

export function buildDocFilter(scope, sp) {
  const filter = { ...scopeFilter(scope), ...excludedDocument };
  if (sp.get('allTime') === '1') delete filter.finYear;
  return filter;
}

export function grcRawLines(doc) {
  if (Array.isArray(doc?.items) && doc.items.length) return doc.items;
  if (Array.isArray(doc?.grcItems) && doc.grcItems.length) return doc.grcItems;
  return [];
}

function sumRawLineQty(lines) {
  return lines.reduce((sum, line) => sum + num(
    line?.qty ?? line?.Qty ?? line?.QTY ?? line?.Quantity ?? line?.['QTY/MTR']
  ), 0);
}

export const grcQty = (doc) => r2(
  num(doc.totalQuantity) || num(doc.totalQty) || num(doc.invoiceQty)
  || num(doc.qty) || sumRawLineQty(grcRawLines(doc))
);

export const grcValue = (doc) => r2(
  num(doc.netAmount) || num(doc.netValue) || num(doc.totalAmount)
  || num(doc.taxableValue) || num(doc.taxable)
  || grcRawLines(doc).reduce((sum, line) => sum + lineNet(line), 0)
);

export const grtQty = (doc) => r2(
  num(doc.qty) || num(doc.totalQuantity) || num(doc.totalQty) || sumRawLineQty(linesOf(doc))
);

export const grtValue = (doc) => r2(
  num(doc.netAmount) || num(doc.netValue) || num(doc.totalAmount)
  || num(doc.taxableValue) || num(doc.taxable)
  || linesOf(doc).reduce((sum, line) => sum + lineNet(line), 0)
);

export const saleQty = (doc) => r2(
  num(doc.totalQty) || linesOf(doc).reduce((sum, line) => sum + lineQty(line), 0)
);

export const saleValue = (doc) => r2(
  num(doc.netValue) || num(doc.totalAmount)
  || linesOf(doc).reduce((sum, line) => sum + lineNet(line), 0)
);

export const saleReturnQty = (doc) => r2(
  num(doc.returnedQty) || num(doc.totalQty)
  || linesOf(doc).reduce((sum, line) => sum + lineQty(line), 0)
);

export const saleReturnValue = (doc) => r2(
  num(doc.refundAmount) || num(doc.netValue) || num(doc.netAmount)
  || num(doc.totalAmount) || num(doc.taxableValue)
  || linesOf(doc).reduce((sum, line) => sum + lineNet(line), 0)
);

export function contactName(contact) {
  if (!contact) return '';
  return String(contact.businessName || '').trim()
    || [contact.firstName, contact.middleName, contact.lastName]
      .map((part) => String(part || '').trim()).filter(Boolean).join(' ');
}

/**
 * Ensure the detail lines for a single document sum to the exact same
 * quantity and value as the document header used by the summary report.
 */
export function reconcileDocumentLines(lines, docQtyTotal, docValueTotal, fallbackRow) {
  if (!lines.length) {
    return [{
      ...fallbackRow,
      qty: r2(docQtyTotal),
      rate: docQtyTotal ? r2(docValueTotal / docQtyTotal) : r2(docValueTotal),
      value: r2(docValueTotal),
    }];
  }

  const linesQty = r2(lines.reduce((sum, line) => sum + num(line.qty), 0));
  const linesValue = r2(lines.reduce((sum, line) => sum + num(line.value), 0));
  const qtyDiff = r2(docQtyTotal - linesQty);
  const valueDiff = r2(docValueTotal - linesValue);

  if (Math.abs(qtyDiff) < 0.01 && Math.abs(valueDiff) < 0.01) {
    return lines;
  }

  if (lines.length === 1 && Math.abs(qtyDiff) < 0.01) {
    const adjusted = { ...lines[0], value: r2(docValueTotal) };
    return [adjusted];
  }

  return [
    ...lines,
    {
      ...fallbackRow,
      _id: `${fallbackRow._id}-adj`,
      itemCode: 'TAX / CHARGES / ROUND OFF',
      itemName: 'Tax / Charges / Round Off',
      barcodeNo: '',
      qty: qtyDiff,
      rate: 0,
      value: valueDiff,
      imageUrl: '',
    },
  ];
}

export function stockMovementFilter(scope, sp, direction = 'both') {
  const { fromDate, toDate } = validateDateParams(sp);
  const movementDate = istDateQuery('at', fromDate, toDate, false);
  const filter = {
    businessId: scope.businessId,
    ...(sp.get('allTime') !== '1' && scope.finYear ? { finYear: scope.finYear } : {}),
    ...(movementDate.at ? { at: movementDate.at } : {}),
  };

  if (direction === 'in') {
    filter.type = { $in: TRANSFER_IN_TYPES };
    if (scope.locationFilter) filter.toLocationId = scope.locationFilter;
  } else if (direction === 'out') {
    filter.type = { $in: TRANSFER_OUT_TYPES };
    if (scope.locationFilter) filter.fromLocationId = scope.locationFilter;
  } else {
    if (scope.locationFilter) {
      filter.$or = [
        { type: { $in: TRANSFER_IN_TYPES }, toLocationId: scope.locationFilter },
        { type: { $in: TRANSFER_OUT_TYPES }, fromLocationId: scope.locationFilter },
      ];
    } else {
      filter.type = { $in: [...TRANSFER_IN_TYPES, ...TRANSFER_OUT_TYPES] };
    }
  }
  return filter;
}

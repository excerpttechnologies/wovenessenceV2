import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import SalesReturn from '@/models/SalesReturn';
import PosReturn from '@/models/PosReturn';
import { Customer, Supplier } from '@/lib/contacts';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import {
  json, num, r2, requireReportScope, lineQty, lineItemCode, lineItemName,
} from '@/lib/reports';
import { imageUrl } from '@/lib/inventory';
import {
  istDateQuery,
  validateDateParams,
  buildDocFilter,
  saleReturnQty,
  saleReturnValue,
  contactName,
  reconcileDocumentLines,
} from '../shared';

const lineRate = (item) => num(
  item.rsp ?? item.rate ?? item.sellingPrice ?? item.price ?? item['Rate']
);
const lineValue = (item, qty, rate) => r2(
  num(item.netAmount ?? item['Net Amount']) || num(item.amount ?? item.Amount) || qty * rate
);

function itemBarcode(item) {
  return String(item.barcodeNo ?? item.barcode ?? item.barcodeGenerated ?? '').trim();
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await requireReportScope(session, sp);
  if (!scope.ok) return scope.response;
  if (!scope.businessId) return json({ error: 'Select a business to view sale return lines.' }, 422);

  const dateCheck = validateDateParams(sp, { required: true });
  if (dateCheck.error) return json({ error: dateCheck.error }, 422);
  const { fromDate, toDate } = dateCheck;

  const filter = buildDocFilter(scope, sp);
  const [salesReturns, posReturns] = await Promise.all([
    SalesReturn.find({ ...filter, ...istDateQuery('returnDate', fromDate, toDate, true) })
      .sort({ returnDate: -1, createdAt: -1 }).lean(),
    PosReturn.find({ ...filter, ...istDateQuery('date', fromDate, toDate, true) })
      .sort({ date: -1, createdAt: -1 }).lean(),
  ]);
  const returns = [...salesReturns, ...posReturns];

  const customerIds = [...new Set(returns.map((doc) => String(doc.customerId || '')))]
    .filter(isValidObjectId);
  const customers = customerIds.length
    ? await Customer.find({ _id: { $in: customerIds } })
      .select('_id businessName firstName middleName lastName').lean()
    : [];
  const customerById = new Map(customers.map((c) => [String(c._id), contactName(c)]));

  const flattened = returns.flatMap((doc) => {
    const items = Array.isArray(doc.items) ? doc.items : [];
    const snapshot = doc.customerSnapshot || {};
    const number = doc.salesReturnNo || doc.invoiceNo || doc.invoiceNumber || '';
    const date = doc.returnDate || doc.date || doc.createdAt || null;
    const customer = customerById.get(String(doc.customerId || ''))
      || contactName(snapshot) || doc.customerName || 'Walk-in Customer';

    const mapped = items.map((item, index) => {
      const qty = lineQty(item);
      const rate = lineRate(item);
      return {
        _id: `${String(doc._id)}-${index}`,
        number,
        date,
        customer,
        supplier: '',
        supplierId: String(item.supplierId || ''),
        itemName: lineItemName(item),
        itemCode: lineItemCode(item) || String(item.code || '').trim(),
        barcodeNo: itemBarcode(item),
        qty: r2(qty),
        rate: r2(rate),
        value: lineValue(item, qty, rate),
        imageUrl: String(item.imageUrl ?? item.productImage ?? ''),
      };
    });

    return reconcileDocumentLines(mapped, saleReturnQty(doc), saleReturnValue(doc), {
      _id: String(doc._id),
      number,
      date,
      customer,
      supplier: '',
      supplierId: '',
      itemName: 'Round Off / Adjustment',
      itemCode: '-',
      barcodeNo: '',
      imageUrl: '',
    });
  });

  const itemCodes = [...new Set(flattened.map((line) => line.itemCode).filter((c) => c && c !== '-' && c !== 'TAX / CHARGES / ROUND OFF'))];
  const barcodes = [...new Set(flattened.map((line) => line.barcodeNo).filter(Boolean))];
  const labelRows = itemCodes.length || barcodes.length
    ? await BarcodeLabel.find({
      businessId: String(scope.businessId),
      $or: [
        ...(itemCodes.length ? [{ itemCode: { $in: itemCodes } }] : []),
        ...(barcodes.length ? [{ barcodeNo: { $in: barcodes } }] : []),
      ],
    }).select('itemCode barcodeNo supplierId imageUrl').lean()
    : [];

  const labelsByBarcode = new Map();
  const labelsByCode = new Map();
  labelRows.forEach((label) => {
    if (label.barcodeNo) labelsByBarcode.set(String(label.barcodeNo), label);
    if (label.itemCode && !labelsByCode.has(String(label.itemCode))) labelsByCode.set(String(label.itemCode), label);
  });

  const supplierIds = [...new Set([
    ...flattened.map((line) => line.supplierId),
    ...labelRows.map((label) => String(label.supplierId || '')),
  ])].filter(isValidObjectId);
  const suppliers = supplierIds.length
    ? await Supplier.find({ _id: { $in: supplierIds } })
      .select('_id businessName firstName middleName lastName').lean()
    : [];
  const supplierById = new Map(suppliers.map((s) => [String(s._id), contactName(s)]));

  const rows = flattened.map((line) => {
    const label = (line.barcodeNo && labelsByBarcode.get(line.barcodeNo))
      || labelsByCode.get(line.itemCode);
    return {
      ...line,
      supplier: supplierById.get(line.supplierId || String(label?.supplierId || '')) || '',
      imageUrl: imageUrl(line.imageUrl || label?.imageUrl || '', line.barcodeNo),
    };
  });
  const totals = rows.reduce((sum, line) => ({
    qty: sum.qty + line.qty,
    value: sum.value + line.value,
  }), { qty: 0, value: 0 });

  return json({
    rows,
    totals: {
      documents: returns.length,
      lines: rows.length,
      qty: r2(totals.qty),
      value: r2(totals.value),
    },
  });
}

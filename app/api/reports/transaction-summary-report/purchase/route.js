import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import Grc from '@/models/Grc';
import { Supplier } from '@/lib/contacts';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { json, num, r2, requireReportScope } from '@/lib/reports';
import { imageUrl } from '@/lib/inventory';
import {
  istDateQuery,
  validateDateParams,
  buildDocFilter,
  grcRawLines,
  grcQty,
  grcValue,
  contactName,
  reconcileDocumentLines,
} from '../shared';

function itemRate(item) {
  return num(
    item.purchaseRate ?? item.finalNet ?? item.purRate ?? item.finalPrice
    ?? item['Purchase Rate'] ?? item['Final Price']
  );
}

function itemValue(item, qty, rate) {
  const explicit = num(item.netAmount ?? item.amount ?? item.Amount);
  if (explicit) return r2(explicit);
  const gst = num(item.gst ?? item.gstPct ?? 0);
  const base = qty * rate;
  return r2(gst > 0 ? base * (1 + gst / 100) : base);
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await requireReportScope(session, sp);
  if (!scope.ok) return scope.response;
  if (!scope.businessId) return json({ error: 'Select a business to view purchase lines.' }, 422);

  const dateCheck = validateDateParams(sp, { required: true });
  if (dateCheck.error) return json({ error: dateCheck.error }, 422);
  const { fromDate, toDate } = dateCheck;

  const documents = await Grc.find({
    ...buildDocFilter(scope, sp),
    ...istDateQuery('grcDate', fromDate, toDate, true),
  })
    .select('grcNumber grcDate createdAt supplierId totalQuantity totalQty invoiceQty qty netAmount netValue totalAmount taxableValue taxable items grcItems')
    .sort({ grcDate: -1, grcNumber: 1 })
    .lean();

  const supplierIds = [...new Set(documents.map((doc) => String(doc.supplierId || '')))]
    .filter(isValidObjectId);
  const suppliers = supplierIds.length
    ? await Supplier.find({ _id: { $in: supplierIds } })
      .select('_id businessName firstName middleName lastName').lean()
    : [];
  const supplierById = new Map(suppliers.map((s) => [String(s._id), contactName(s)]));

  const lines = documents.flatMap((doc) => {
    const number = doc.grcNumber || '';
    const date = doc.grcDate || doc.createdAt || null;
    const party = supplierById.get(String(doc.supplierId || '')) || '';
    const rawLines = grcRawLines(doc);

    const mapped = rawLines.map((item, index) => {
      const qty = num(item.qty ?? item.Qty ?? item.QTY ?? item.Quantity ?? item['QTY/MTR']);
      const rate = itemRate(item);
      return {
        _id: `${String(doc._id)}-${index}`,
        number,
        date,
        party,
        barcodeNo: String(item.barcodeNo ?? item['Barcode No'] ?? ''),
        itemCode: String(item.itemCode ?? item.batchNo ?? item.BatchNO ?? item['Item Code'] ?? ''),
        qty: r2(qty),
        rate: r2(rate),
        value: itemValue(item, qty, rate),
        imageUrl: String(item.imageUrl ?? item.productImage ?? ''),
      };
    });

    return reconcileDocumentLines(mapped, grcQty(doc), grcValue(doc), {
      _id: String(doc._id),
      number,
      date,
      party,
      barcodeNo: '',
      itemCode: '-',
      imageUrl: '',
    });
  });

  const codes = [...new Set(lines.map((line) => line.itemCode).filter((c) => c && c !== '-'))];
  if (codes.length) {
    const images = await BarcodeLabel.find({
      businessId: String(scope.businessId),
      itemCode: { $in: codes },
      imageUrl: { $ne: '' },
    }).select('itemCode imageUrl').lean();
    const imageByCode = new Map();
    images.forEach((img) => {
      if (img.imageUrl && !imageByCode.has(img.itemCode)) imageByCode.set(img.itemCode, img.imageUrl);
    });
    lines.forEach((line) => {
      const raw = line.imageUrl || imageByCode.get(line.itemCode) || '';
      line.imageUrl = imageUrl(raw, line.barcodeNo);
    });
  } else {
    lines.forEach((line) => {
      line.imageUrl = imageUrl(line.imageUrl, line.barcodeNo);
    });
  }

  const totals = lines.reduce((sum, line) => ({
    qty: sum.qty + line.qty,
    value: sum.value + line.value,
  }), { qty: 0, value: 0 });

  return json({
    rows: lines,
    totals: {
      documents: documents.length,
      lines: lines.length,
      qty: r2(totals.qty),
      value: r2(totals.value),
    },
  });
}

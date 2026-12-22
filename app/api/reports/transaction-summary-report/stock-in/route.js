import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import CompanyLocation from '@/models/CompanyLocation';
import StockMovement from '@/models/StockMovement';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { json, num, r2, requireReportScope } from '@/lib/reports';
import { imageUrl } from '@/lib/inventory';
import { validateDateParams, stockMovementFilter } from '../shared';

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await requireReportScope(session, sp);
  if (!scope.ok) return scope.response;
  if (!scope.businessId) return json({ error: 'Select a business to view stock in lines.' }, 422);

  const dateCheck = validateDateParams(sp, { required: true });
  if (dateCheck.error) return json({ error: dateCheck.error }, 422);

  const movements = await StockMovement.find(stockMovementFilter(scope, sp, 'in'))
    .sort({ at: -1, refNo: 1 })
    .lean();

  const barcodeIds = [...new Set(movements.map((m) => String(m.barcodeId || '')))]
    .filter(isValidObjectId);
  const barcodeRows = barcodeIds.length
    ? await BarcodeLabel.find({ _id: { $in: barcodeIds } })
      .select('_id itemCode printDescription supplierId purRate finalNet imageUrl barcodeNo barcodeGenerated').lean()
    : [];
  const barcodeById = new Map(barcodeRows.map((b) => [String(b._id), b]));

  const sourceLocationIds = [...new Set(movements
    .map((m) => String(m.fromLocationId || ''))
    .filter(isValidObjectId))];
  const sourceLocations = sourceLocationIds.length
    ? await CompanyLocation.find({ _id: { $in: sourceLocationIds } })
      .select('_id name businessPrintName').lean()
    : [];
  const locationById = new Map(sourceLocations.map((l) => [
    String(l._id), l.name || l.businessPrintName || '',
  ]));

  const rows = movements.map((movement) => {
    const barcode = barcodeById.get(String(movement.barcodeId || ''));
    const qty = Math.abs(num(movement.qty));
    const rate = num(barcode?.finalNet) || num(barcode?.purRate);
    const fromLocationId = String(movement.fromLocationId || '');
    return {
      _id: String(movement._id),
      number: movement.refNo || '-',
      date: movement.at || movement.createdAt || null,
      party: locationById.get(fromLocationId) || movement.reason || 'Transfer',
      barcodeNo: barcode?.barcodeNo || barcode?.barcodeGenerated || movement.barcodeNo || '',
      itemCode: movement.itemCode || barcode?.itemCode || '',
      qty: r2(qty),
      rate: r2(rate),
      value: r2(qty * rate),
      imageUrl: imageUrl(barcode?.imageUrl || '', barcode?.barcodeNo || barcode?.barcodeGenerated || ''),
    };
  });

  const documentKeys = new Set(movements.map((movement) =>
    `${String(movement.toLocationId || '')}|${movement.refModel || ''}|${movement.refId || movement.refNo || movement._id}`
  ));
  const totals = rows.reduce((sum, row) => ({
    qty: sum.qty + row.qty,
    value: sum.value + row.value,
  }), { qty: 0, value: 0 });

  return json({
    rows,
    totals: {
      documents: documentKeys.size,
      lines: rows.length,
      qty: r2(totals.qty),
      value: r2(totals.value),
    },
  });
}

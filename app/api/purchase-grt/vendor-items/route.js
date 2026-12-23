import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import Grt from '@/models/Grt';
import { computeReturnableBreakdown, grtStockOwned, grtStockScope, loadReturnedQuantities } from '@/lib/grtReturnable';
import { loadGrtPurchaseMetadata } from '@/lib/grtPurchaseMeta';
import { grtPurchaseReturnCandidates, loadGrtPurchaseReturns } from '@/lib/grtPurchaseReturns';

const json = (body, status = 200) => Response.json(body, { status });

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  const qs = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await resolveAuthorizedScope(session, {
    businessId: qs.get('business'), locationId: qs.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);
  const { businessId, locationId } = scope;
  const supplierId = qs.get('supplier');
  const excludeGrtId = qs.get('excludeGrtId');
  if (![businessId, locationId, supplierId].every((id) => id && isValidObjectId(id))) {
    return json({ error: 'Select a business, stock location, and supplier.' }, 422);
  }
  if (excludeGrtId && (!isValidObjectId(excludeGrtId)
    || !await Grt.exists({ _id: excludeGrtId, businessId, locationId }))) {
    return json({ error: 'GRT not found at this stock location.' }, 404);
  }
  const denied = await screenDenial({ session, screen: SCREENS.GRT, label: 'GRT',
    action: excludeGrtId ? PERM.UPDATE : PERM.CREATE, businessId, locationId });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const criteria = { businessId, locationId, supplierId, excludeGrtId };
  const [returns, returnedMaps] = await Promise.all([
    loadGrtPurchaseReturns(criteria), loadReturnedQuantities(criteria),
  ]);
  const sourceLines = [...returns.values()].flat();
  const sourceBarcodes = new Set(sourceLines.map((line) => line.barcodeNo));
  const sourceIds = [...new Set(sourceLines.map((line) => line.sourceBarcodeId).filter(isValidObjectId))];
  const labels = await BarcodeLabel.find({ $or: [
    { supplierId, ...grtStockScope(criteria) },
    ...(sourceBarcodes.size ? [{ barcodeNo: { $in: [...sourceBarcodes] }, supplierId, businessId }] : []),
    ...(sourceIds.length ? [{ _id: { $in: sourceIds } }] : []),
  ] }).sort({ createdAt: -1 }).lean();
  const eligible = labels.filter((label) => label.barcodeNo && (sourceBarcodes.has(label.barcodeNo)
    || (grtStockOwned(label, criteria) && computeReturnableBreakdown(label, returnedMaps).returnableQty > 0)));
  const metadata = await loadGrtPurchaseMetadata(eligible, supplierId);
  const rows = [];
  for (const label of eligible) {
    const meta = metadata.get(String(label._id));
    const directQty = grtStockOwned(label, criteria) ? computeReturnableBreakdown(label, returnedMaps).returnableQty : 0;
    const sourceReturns = grtPurchaseReturnCandidates(label, meta, returns)
      .filter((source) => !source.warehouseReturnReceipt || directQty > 0).map((source) => ({
      id: source.id, lineId: source.lineId, returnNo: source.returnNo, remaining: source.remaining,
      returnReason: source.returnReason, otherReturnReason: source.otherReturnReason, remarks: source.remarks,
      warehouseReturnReceipt: Boolean(source.warehouseReturnReceipt),
      metadata: source.warehouseReturnReceipt ? meta : source.metadata,
      ...(source.warehouseReturnReceipt ? { remaining: Math.min(source.remaining, directQty) } : {}),
    }));
    const returnableQty = sourceReturns.length ? Math.max(...sourceReturns.map((entry) => entry.remaining)) : directQty;
    if (returnableQty <= 0) continue;
    const { _id, barcodeNo, barcodeGenerated, itemCode, itemName, printDescription, hsn, gst, uom, uomType, purRate,
      finalNet, grcId, grcNo, billSlNo, retailPrice, offerPrice } = label;
    rows.push({ _id, barcodeNo, barcodeGenerated, itemCode, itemName, printDescription, hsn, gst, uom, uomType, purRate,
      finalNet: finalNet || String(meta.originalNetRate ?? purRate ?? ''), grcId, grcNo, billSlNo, retailPrice, offerPrice, ...meta,
      sourceReturns, returnableQty, maximumQuantity: returnableQty });
  }
  return json({ rows });
}

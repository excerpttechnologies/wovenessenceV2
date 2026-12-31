import { isValidObjectId } from 'mongoose';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { barcodeKey, barcodeSpellings } from '@/lib/barcodeValue';
import { batchTypeOf, uomBucketOf } from '@/lib/barcodeUnits';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import { imageUrl } from '@/lib/inventory';
import { escapeRegex } from '@/lib/validate';
import { r2 } from '@/lib/storeSell';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import StockPoint from '@/models/StockPoint';
import StoreDeliveryChallan from '@/models/StoreDeliveryChallan';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import { unreservedStock } from '@/lib/deliveryChallanReservations';

const id = (value) => String(value || '');
const byId = (rows) => new Map(rows.map((row) => [id(row._id), row]));
const uniqueIds = (values) => [...new Set(values.map(id).filter(isValidObjectId))];
const lineKey = (line) => id(line.lineId || barcodeKey(line.barcodeNo));
export const purchaseReturnAllocationKey = (invoice, line) => JSON.stringify([id(invoice), lineKey(line)]);
const sum = (rows, getQty = (row) => row.qty) => r2(rows.reduce((total, row) => total + (Number(getQty(row)) || 0), 0));
const activePoints = { status: { $not: /^inactive$/i } };
const liveFlag = { $nin: ['pending', 'returning', 'returned', 'cancelled'] };
const isNumericRef = (value) => {
  const text = String(value || '').trim();
  return Boolean(text && /^[\d\s\-/.,#*]+$/.test(text));
};
export function resolveReturnProductDescription(first = {}, piLine = {}) {
  const candidates = [
    piLine?.printDescription,
    first?.printDescription,
    piLine?.itemName,
    first?.itemName,
    first?.supplierDescription,
    piLine?.itemCode,
    first?.itemCode,
  ];
  for (const val of candidates) {
    const text = String(val || '').trim();
    if (text && !isNumericRef(text)) return text;
  }
  return String(piLine?.itemName || piLine?.itemCode || first?.itemCode || '').trim();
}

export function matchReturnStock(row, invoice, salesLine, dc, incomingPointId) {
  if (barcodeKey(row.barcodeNo) !== barcodeKey(salesLine.barcodeNo)
    || id(row.storeChallanId) !== id(dc._id)
    || id(row.currentStockPointId || dc.toStockPointId) !== id(incomingPointId)) return null;
  if (row.storeInvoiceId && id(row.storeInvoiceId) !== id(invoice._id)) return null;
  const moves = salesLine.stockMoves || [];
  let move;
  if (moves.length) {
    move = moves.find((entry) => id(entry.destinationId) === id(row.storeReturnRestoredFromId || row._id)
      && id(entry.barcodeId) === id(row.sourceBarcodeId));
    if (!move) return null;
  } else {
    if (invoice.stockReceiptDeferred || !row.sourceBarcodeId) return null;
    const dcLine = (dc.items || []).find((line) => lineKey(line) === id(salesLine.challanLineId || lineKey(salesLine)));
    move = dcLine?.stockMoves?.find((entry) => id(entry.barcodeId) === id(row.sourceBarcodeId));
    if (!move) return null;
  }
  if (!isValidObjectId(move.barcodeId) || !Number.isFinite(Number(move.qty)) || Number(move.qty) <= 0) return null;
  return {
    stockId: id(row._id), originStockId: id(move.barcodeId),
    maxQty: r2(Math.min(Number(row.qtyNum), Number(move.qty))),
    qtyOnHand: Number(row.qtyNum),
  };
}

export async function loadReturnAllocations({
  businessId, locationId, stockPointId, barcode, search, codes, returnDcId, metadataOnly, includeDisplay = false, cashierDisplay = false, session,
}) {
  const scope = { businessId, locationId };
  const source = await CompanyLocation.findOne({ _id: locationId, businessId }).select('name').session(session || null).lean();
  if (!source) return { stockPoints: [], rows: [], returnChallans: [] };
  const pointRows = await StockPoint.find({ ...scope, ...activePoints }).select('stockPoint').session(session || null).lean();
  const pointId = id(stockPointId || (pointRows.length === 1 ? pointRows[0]._id : ''));
  const stockPoints = pointRows.map((point) => ({ id: id(point._id), name: point.stockPoint }));
  if (!stockPoints.some((point) => point.id === pointId)) return { stockPoints, rows: [], returnChallans: [] };

  const filter = {
    ...challanSourceFilter({ ...scope, stockPoint: pointId }),
    ...unreservedStock,
    status: BARCODE_STATUS.IN_STOCK, qtyNum: { $gt: 0 }, storeReceiptState: liveFlag,
    storeChallanId: { $type: 'string', $ne: '' },
  };
  if (barcode) {
    const rx = new RegExp('^\\s*' + escapeRegex(barcode.trim()) + '\\s*$', 'i');
    const spellings = barcodeSpellings(barcode);
    filter.$or = [{ barcodeNo: rx }, { barcodeNo: { $in: spellings } }, { barcodeGenerated: { $in: spellings } }, { oldBarcode: rx }, { itemCode: rx }];
  } else if (codes?.length) {
    filter.barcodeNo = { $in: codes };
  } else if (search) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    const searchFields = ['barcodeNo', 'itemCode', 'printDescription'];
    if (!cashierDisplay) searchFields.push('supplierDescription');
    filter.$or = searchFields.map((field) => ({ [field]: rx }));
  }
  const pending = await StoreDeliveryChallan.find({
    ...scope,
    dcType: 'return',
    $or: [
      { status: 'dispatched', receivingStatus: 'pending' },
      {
        returnDispatchMode: 'rdc',
        receivingStatus: 'accepted',
        financialStatus: { $nin: ['completed', 'cancelled'] },
      },
    ],
  }).select('dcNo stockPointId toStockPointId sourcePurchaseInvoiceId sourceSalesInvoiceId sourceDeliveryChallanId purchaseReturnId returnStockMoved returnDispatchMode returnReason receivingStatus financialStatus items').session(session || null).lean();
  const returnChallans = pending.filter((doc) => !doc.purchaseReturnId && !doc.returnStockMoved
    && !doc.returnDispatchMode && id(doc.stockPointId) === pointId && doc.sourcePurchaseInvoiceId)
    .map((doc) => ({
      id: id(doc._id), dcNo: doc.dcNo, purchaseInvoiceId: id(doc.sourcePurchaseInvoiceId),
      toStockPointId: id(doc.toStockPointId), originalDcId: id(doc.sourceDeliveryChallanId), reason: doc.returnReason,
      items: (doc.items || []).map(({ barcodeNo, qty, returnReason, otherReturnReason, remarks }) => ({
        barcodeNo, qty, returnReason, otherReturnReason, remarks,
      })),
    }));
  if (metadataOnly) return { stockPoints, pointId, rows: [], returnChallans };
  const linked = returnChallans.find((doc) => doc.id === returnDcId);
  if (linked && !barcode && !search && !codes?.length) filter.barcodeNo = { $in: linked.items.map((line) => line.barcodeNo) };
  const labels = await BarcodeLabel.find(filter).sort({ createdAt: 1, _id: 1 }).session(session || null).lean();
  if (!labels.length) return { stockPoints, pointId, rows: [], returnChallans };

  const dcIds = uniqueIds(labels.map((row) => row.storeChallanId));
  const invoiceIds = uniqueIds(labels.map((row) => row.storeInvoiceId));
  const challans = byId(await StoreDeliveryChallan.find({ _id: { $in: dcIds },
    toBusinessId: { $in: [businessId, null] },
    toLocationId: locationId, dcType: { $ne: 'return' }, status: { $ne: 'cancelled' },
    $or: [{ receivingStatus: 'accepted' }, { receivingStatus: { $in: [null, ''] }, receivedAt: { $type: 'date' } }],
  }).session(session || null).lean());
  const purchases = await PurchaseInvoice.find({ ...scope, sourceType: 'interStoreSell', status: 'accepted', $or: [
    { salesInvoiceId: { $in: invoiceIds } }, { deliveryChallanIds: { $in: dcIds } }, { deliveryChallanId: { $in: dcIds } },
  ] }).session(session || null).lean();
  const invoices = byId(await StoreSalesInvoice.find({
    _id: { $in: uniqueIds(purchases.map((pi) => pi.salesInvoiceId)) }, toLocationId: locationId,
    status: { $nin: ['cancelled', 'draft', 'rejected'] }, receivingStatus: { $nin: ['pending', 'partially_accepted', 'rejected'] },
  }).session(session || null).lean());
  const destinationPoints = await StockPoint.find({
    locationId: { $in: uniqueIds([...invoices.values()].map((inv) => inv.locationId)) }, ...activePoints,
  }).select('businessId locationId stockPoint').session(session || null).lean();
  const returnDocs = await StoreSalesReturn.find({
    ...scope, purchaseInvoiceId: { $in: purchases.map((pi) => pi._id) },
    status: 'confirmed', stockMoved: true,
  }).select('purchaseInvoiceId items').session(session || null).lean();
  const returnsByKey = new Map();
  for (const doc of returnDocs) {
    for (const line of doc.items || []) {
      const key = purchaseReturnAllocationKey(doc.purchaseInvoiceId, line);
      returnsByKey.set(key, r2((returnsByKey.get(key) || 0) + Number(line.qty || 0)));
    }
  }

  const byCode = new Map();
  for (const label of labels) {
    const key = barcodeKey(label.barcodeNo);
    if (key) byCode.set(key, [...(byCode.get(key) || []), label]);
  }
  const rows = [];
  for (const pi of purchases) {
    if (linked && linked.purchaseInvoiceId !== id(pi._id)) continue;
    const invoice = invoices.get(id(pi.salesInvoiceId));
    if (!invoice || (invoice.toBusinessId && id(invoice.toBusinessId) !== id(businessId))
      || (pi.fromBusinessId && id(pi.fromBusinessId) !== id(invoice.businessId))
      || (pi.fromLocationId && id(pi.fromLocationId) !== id(invoice.locationId))) continue;
    const points = destinationPoints.filter((point) => id(point.businessId) === id(invoice.businessId)
      && id(point.locationId) === id(invoice.locationId));
    if (!points.length) continue;
    for (const piLine of pi.items || []) {
      const code = barcodeKey(piLine.barcodeNo);
      const candidates = byCode.get(code) || [];
      if (!candidates.length) continue;
      const matches = (invoice.items || []).filter((line) => lineKey(line) === lineKey(piLine)
        && barcodeKey(line.barcodeNo) === code && (!piLine.challanId || id(line.challanId) === id(piLine.challanId)));
      if (matches.length !== 1 || (pi.items || []).filter((line) => lineKey(line) === lineKey(piLine)).length !== 1) continue;
      const salesLine = matches[0];
      const dc = challans.get(id(salesLine.challanId || piLine.challanId || pi.deliveryChallanId));
      if (!dc || id(dc.businessId) !== id(invoice.businessId) || id(dc.locationId) !== id(invoice.locationId)
        || (linked?.originalDcId && linked.originalDcId !== id(dc._id))) continue;
      const stock = candidates.map((label) => ({ label, match: matchReturnStock(label, invoice, salesLine, dc, pointId) }))
        .filter(({ match }) => match?.maxQty > 0);
      if (!stock.length) continue;
      const key = purchaseReturnAllocationKey(pi._id, piLine);
      const alreadyReturnedQty = r2(Math.max(Number(piLine.returnedQty) || 0, returnsByKey.get(key) || 0));
      const reserved = pending.filter((doc) => id(doc._id) !== id(returnDcId));
      const invoiceReservations = reserved.filter((doc) => (
        id(doc.sourcePurchaseInvoiceId) === id(pi._id)
        || (doc.returnDispatchMode === 'rdc' && (doc.items || []).some((line) => (
          id(line.purchaseInvoiceId) === id(pi._id)
        )))
      ));
      const pendingQty = sum(invoiceReservations.flatMap((doc) => (doc.items || []).filter((line) => (
        (doc.returnDispatchMode === 'rdc' && line.purchaseInvoiceId ? id(line.purchaseInvoiceId) === id(pi._id) : true)
        && (line.purchaseInvoiceLineId ? id(line.purchaseInvoiceLineId) === lineKey(piLine) : barcodeKey(line.barcodeNo) === code)
      ))));
      const liveReservations = reserved.filter((doc) => !doc.returnDispatchMode && (!doc.stockPointId || id(doc.stockPointId) === pointId));
      const pendingLiveQty = sum(liveReservations.flatMap((doc) => (doc.items || []).filter((line) => barcodeKey(line.barcodeNo) === code)));
      const availableStockQty = sum(stock, ({ match }) => match.qtyOnHand);
      const purchasedQty = r2(piLine.qty);
      const first = stock[0].label;
      const UOM = uomBucketOf({ uomType: piLine.uomType || first.uomType, uom: piLine.uom || first.uom });
      const uniquePc = UOM !== 'MTR' && batchTypeOf(first.batchType || first.batchUnique) === 'unique';
      const cap = r2(Math.min(purchasedQty - alreadyReturnedQty - pendingQty, sum(stock, ({ match }) => match.maxQty) - pendingLiveQty));
      const returnableQty = UOM === 'MTR' ? cap : Math.min(Math.floor(cap), uniquePc ? 1 : Infinity);
      if (returnableQty <= 0) continue;
      const originalPoint = id(dc.stockPointId);
      const preferredPoint = points.some((point) => id(point._id) === originalPoint) ? originalPoint : '';
      const rawSupplierRef = String(first.supplierDescription || '').trim();
      rows.push({
        key, barcodeNo: first.barcodeNo, itemCode: piLine.itemCode || first.itemCode,
        description: resolveReturnProductDescription(
          cashierDisplay ? { printDescription: first.printDescription, itemName: first.itemName, itemCode: first.itemCode } : first,
          piLine,
        ),
        supplierRef: rawSupplierRef && isNumericRef(rawSupplierRef) ? rawSupplierRef : '',
        hsn: piLine.hsn, uom: UOM === 'MTR' ? 'MTR' : piLine.uom || 'PC', uomType: UOM, uniquePc,
        unitRate: piLine.unitRate, gstPct: piLine.gstPct,
        purchaseInvoiceId: id(pi._id), purchaseInvoiceNo: pi.purchaseInvoiceNo, purchaseInvoiceLineId: lineKey(piLine),
        salesInvoiceId: id(invoice._id), salesInvoiceNo: invoice.invoiceNo,
        originalDcId: id(dc._id), originalDcNo: dc.dcNo,
        toBusinessId: id(invoice.businessId), toLocationId: id(invoice.locationId),
        toBusinessName: pi.fromBusinessName, toLocationName: pi.fromLocationName || dc.fromLocationName,
        defaultToStockPointId: points.length === 1 ? id(points[0]._id) : preferredPoint,
        toStockPoints: points.map((point) => ({ id: id(point._id), name: point.stockPoint })),
        purchasedQty, alreadyReturnedQty, availableStockQty, returnableQty,
        allocations: stock.map(({ match }) => match),
        ...(includeDisplay ? { image: imageUrl(first.imageUrl || first.filePath, first.barcodeNo, first.barcodeGenerated, first.oldBarcode) }
          : { invoice, pi, salesLine }),
      });
    }
  }
  if (includeDisplay && rows.length) {
    const names = byId(await CompanyLocation.find({ _id: { $in: uniqueIds(rows.map((row) => row.toLocationId)) } }).select('name').lean());
    const businesses = byId(await Business.find({ _id: { $in: uniqueIds(rows.map((row) => row.toBusinessId)) } }).select('name').lean());
    for (const row of rows) {
      row.toBusinessName = businesses.get(row.toBusinessId)?.name || row.toBusinessName;
      row.toLocationName = names.get(row.toLocationId)?.name || row.toLocationName;
    }
  }
  if (barcode) {
    const lookup = barcodeKey(barcode).toUpperCase();
    const exactRows = rows.filter((row) => barcodeKey(row.barcodeNo).toUpperCase() === lookup);
    if (exactRows.length) return { stockPoints, pointId, rows: exactRows, returnChallans };
  }
  return { stockPoints, pointId, rows, returnChallans };
}

import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import CompanyLocation from '@/models/CompanyLocation';
import Grc from '@/models/Grc';
import Grt from '@/models/Grt';
import SalesInvoice from '@/models/SalesInvoice';
import SalesReturn from '@/models/SalesReturn';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import StockMovement from '@/models/StockMovement';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { json, num, r2, requireReportScope } from '@/lib/reports';
import {
  TRANSFER_IN_TYPES,
  istDateQuery,
  validateDateParams,
  buildDocFilter,
  grcQty,
  grcValue,
  grtQty,
  grtValue,
  saleQty,
  saleValue,
  saleReturnQty,
  saleReturnValue,
  stockMovementFilter,
} from './shared';

const TRANSFER_IN = new Set(TRANSFER_IN_TYPES);
const DETAIL_CATEGORIES = new Set([
  'purchase', 'purchaseReturn', 'sale', 'saleReturn', 'stockIn', 'stockOut',
]);

function add(acc, locationId, category, qty, amount, docs = 1) {
  const key = String(locationId || 'unassigned');
  if (!acc.has(key)) {
    acc.set(key, {
      locationId: key === 'unassigned' ? '' : key,
      purchase: { qty: 0, value: 0, docs: 0 },
      purchaseReturn: { qty: 0, value: 0, docs: 0 },
      sale: { qty: 0, value: 0, docs: 0 },
      saleReturn: { qty: 0, value: 0, docs: 0 },
      stockIn: { qty: 0, value: 0, docs: 0 },
      stockOut: { qty: 0, value: 0, docs: 0 },
    });
  }
  const row = acc.get(key);
  row[category].qty += qty;
  row[category].value += amount;
  row[category].docs += docs;
  return row;
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await requireReportScope(session, sp, { allowAllLocations: true });
  if (!scope.ok) return scope.response;
  if (!scope.businessId) return json({ error: 'Select a business to run this report.' }, 422);

  const denied = await screenDenial({
    session,
    screen: SCREENS.TRANSACTION_SUMMARY_REPORT,
    action: PERM.READ,
    businessId: scope.businessId,
    label: 'the transaction summary report',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const dateCheck = validateDateParams(sp);
  if (dateCheck.error) return json({ error: dateCheck.error }, 422);
  const { fromDate, toDate } = dateCheck;

  const filter = buildDocFilter(scope, sp);
  const smFilter = stockMovementFilter(scope, sp, 'both');

  const [
    locations,
    purchases,
    purchaseReturns,
    salesInvoices,
    posInvoices,
    salesReturns,
    posReturns,
    movements,
  ] = await Promise.all([
    CompanyLocation.find({
      businessId: scope.businessId,
      ...(scope.locationFilter ? { _id: scope.locationFilter } : {}),
    }).select('name businessPrintName').sort({ name: 1 }).lean(),
    Grc.find({ ...filter, ...istDateQuery('grcDate', fromDate, toDate, true) })
      .select('locationId totalQuantity totalQty invoiceQty qty netAmount netValue totalAmount taxableValue taxable items grcItems')
      .lean(),
    Grt.find({ ...filter, ...istDateQuery('grtDate', fromDate, toDate, true) })
      .select('locationId qty totalQuantity totalQty netAmount netValue totalAmount taxableValue taxable items')
      .lean(),
    SalesInvoice.find({ ...filter, ...istDateQuery('createdAt', fromDate, toDate, false) })
      .select('locationId totalQty netValue totalAmount items')
      .lean(),
    PosInvoice.find({ ...filter, ...istDateQuery('date', fromDate, toDate, true) })
      .select('locationId totalQty netValue totalAmount items')
      .lean(),
    SalesReturn.find({ ...filter, ...istDateQuery('returnDate', fromDate, toDate, true) })
      .select('locationId totalQty returnedQty netValue netAmount totalAmount refundAmount taxableValue items')
      .lean(),
    PosReturn.find({ ...filter, ...istDateQuery('date', fromDate, toDate, true) })
      .select('locationId totalQty returnedQty netValue netAmount totalAmount refundAmount taxableValue items')
      .lean(),
    StockMovement.find(smFilter)
      .select('_id type qty barcodeId fromLocationId toLocationId refModel refId refNo')
      .lean(),
  ]);

  const grouped = new Map();
  locations.forEach((location) => add(grouped, location._id, 'purchase', 0, 0, 0));

  purchases.forEach((doc) => {
    add(grouped, doc.locationId, 'purchase', grcQty(doc), grcValue(doc));
  });
  purchaseReturns.forEach((doc) => {
    add(grouped, doc.locationId, 'purchaseReturn', grtQty(doc), grtValue(doc));
  });
  [...salesInvoices, ...posInvoices].forEach((doc) => {
    add(grouped, doc.locationId, 'sale', saleQty(doc), saleValue(doc));
  });
  [...salesReturns, ...posReturns].forEach((doc) => {
    add(grouped, doc.locationId, 'saleReturn', saleReturnQty(doc), saleReturnValue(doc));
  });

  const barcodeIds = [...new Set(movements.map((m) => String(m.barcodeId || '')))]
    .filter(isValidObjectId);
  const barcodeRows = barcodeIds.length
    ? await BarcodeLabel.find({ _id: { $in: barcodeIds } }).select('_id purRate finalNet').lean()
    : [];
  const costByBarcode = new Map(barcodeRows.map((b) => [
    String(b._id), num(b.finalNet) || num(b.purRate),
  ]));
  const movementDocs = new Map();

  movements.forEach((movement) => {
    const incoming = TRANSFER_IN.has(movement.type);
    const locationId = incoming ? movement.toLocationId : movement.fromLocationId;
    const category = incoming ? 'stockIn' : 'stockOut';
    const qty = Math.abs(num(movement.qty));
    const rate = costByBarcode.get(String(movement.barcodeId || '')) || 0;
    const amount = r2(qty * rate);
    const row = add(grouped, locationId, category, qty, amount, 0);
    const documentKey = `${row.locationId}|${category}|${movement.refModel || ''}|${movement.refId || movement.refNo || movement._id}`;
    movementDocs.set(documentKey, (movementDocs.get(documentKey) || 0) + 1);
  });

  movementDocs.forEach((_, key) => {
    const [locationId, category] = key.split('|');
    const row = grouped.get(locationId || 'unassigned');
    if (row) row[category].docs += 1;
  });

  const locationIds = [...new Set([...grouped.values()].map((r) => r.locationId).filter(isValidObjectId))];
  const resolvedLocations = locationIds.length
    ? await CompanyLocation.find({ _id: { $in: locationIds } }).select('name businessPrintName').lean()
    : [];
  const nameById = new Map(resolvedLocations.map((l) => [
    String(l._id), l.name || l.businessPrintName || '',
  ]));

  const round = (entry) => ({
    qty: r2(entry.qty),
    value: r2(entry.value),
    docs: entry.docs,
  });

  const rows = [...grouped.values()].map((row) => ({
    _id: row.locationId || 'unassigned',
    locationId: row.locationId,
    locationName: nameById.get(row.locationId) || (row.locationId ? '' : 'Unassigned Location'),
    purchase: round(row.purchase),
    purchaseReturn: round(row.purchaseReturn),
    sale: round(row.sale),
    saleReturn: round(row.saleReturn),
    stockIn: round(row.stockIn),
    stockOut: round(row.stockOut),
  }));

  const grandTotals = rows.reduce(
    (acc, r) => {
      for (const k of DETAIL_CATEGORIES) {
        acc[k].qty = r2(acc[k].qty + r[k].qty);
        acc[k].value = r2(acc[k].value + r[k].value);
        acc[k].docs += r[k].docs;
      }
      return acc;
    },
    {
      purchase: { qty: 0, value: 0, docs: 0 },
      purchaseReturn: { qty: 0, value: 0, docs: 0 },
      sale: { qty: 0, value: 0, docs: 0 },
      saleReturn: { qty: 0, value: 0, docs: 0 },
      stockIn: { qty: 0, value: 0, docs: 0 },
      stockOut: { qty: 0, value: 0, docs: 0 },
    }
  );

  return json({ rows, grandTotals });
}

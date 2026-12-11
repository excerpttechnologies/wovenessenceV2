import GrcBarcodeEntry from '@/models/GrcBarcodeEntry';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { resolveBarcodeType } from '@/lib/barcodeLabelPrint';
import { highestSeq } from '@/lib/barcodeValue';

function entrySummary(entry, rows) {
  const barcodeTypes = [...new Set(rows.map(resolveBarcodeType))];
  return {
    id: String(entry._id),
    grcId: String(entry.grcId),
    status: 'committed',
    barcodeType: barcodeTypes.length === 1 ? barcodeTypes[0] : 'MIXED',
    barcodeIds: rows.map((row) => String(row._id)),
    count: rows.length,
  };
}

export async function commitGrcBarcodeEntry(grcId, created, session) {
  if (!created.length) return null;
  const [entry] = await GrcBarcodeEntry.create([{
    grcId,
    businessId: created[0].businessId,
    locationId: created[0].locationId,
    lastSeq: highestSeq(created),
    barcodeIds: created.map((row) => row._id),
  }], session ? { session } : {});

  return {
    ...entrySummary(entry, created),
    quantities: created.map(({ _id, qty, qtyNum, uom }) => ({ id: String(_id), qty, qtyNum, uom })),
  };
}

export async function readGrcBarcodeEntry(grcId, scope, entryId = 'latest') {
  const filter = {
    grcId,
    ...(scope.businessFilter ? { businessId: scope.businessFilter } : {}),
    ...(scope.locationFilter ? { locationId: scope.locationFilter } : {}),
  };
  const entry = await GrcBarcodeEntry.findOne(entryId === 'latest' ? filter : { ...filter, _id: entryId })
    .sort({ lastSeq: -1, _id: -1 }).lean();
  if (!entry) return { entry: null, rows: [] };

  const rows = await BarcodeLabel.find({
    _id: { $in: entry.barcodeIds },
    grcId: String(grcId),
    businessId: entry.businessId,
    locationId: entry.locationId,
    status: { $ne: BARCODE_STATUS.VOID },
  }).lean();
  const byId = new Map(rows.map((row) => [String(row._id), row]));
  const ordered = entry.barcodeIds.map((id) => byId.get(String(id))).filter(Boolean);
  return {
    entry: ordered.length ? entrySummary(entry, ordered) : null,
    rows: ordered.map((row) => ({ ...row, _id: String(row._id) })),
  };
}

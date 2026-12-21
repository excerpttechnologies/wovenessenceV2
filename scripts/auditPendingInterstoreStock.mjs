/* Read-only. Run from the repository root with:
   node --env-file=.env scripts/auditPendingInterstoreStock.mjs outputs/interstore-pending-stock-audit.json */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { MongoClient, ObjectId } from 'mongodb';

const destination = process.argv[2];
if (!destination || !process.env.MONGODB_URI) throw new Error('Supply an output file and MONGODB_URI.');

const id = value => String(value || '');
const asOid = value => ObjectId.isValid(id(value)) ? new ObjectId(id(value)) : null;
const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
try {
  const db = client.db();
  const [challenges, companies, locations] = await Promise.all([
    db.collection('storedeliverychallan').find({
      postingStage: 'invoice', dcType: { $ne: 'return' },
      receivingStatus: { $ne: 'accepted' }, status: { $ne: 'cancelled' },
    }, { projection: { dcNo: 1, toLocationId: 1, toBusinessId: 1, businessId: 1, locationId: 1, salesInvoiceId: 1, status: 1, receivingStatus: 1 } }).toArray(),
    db.collection('business').find({}, { projection: { name: 1 } }).toArray(),
    db.collection('companylocation').find({}, { projection: { name: 1, businessId: 1 } }).toArray(),
  ]);
  const names = new Map([...companies, ...locations].map(row => [id(row._id), row.name]));
  const locationBy = new Map(locations.map(row => [id(row._id), row]));
  const report = { generatedAt: new Date().toISOString(), checkedChallans: challenges.length, affected: [], movedAfterCredit: [] };

  for (const dc of challenges) {
    const invoices = await db.collection('storesalesinvoice').find({
      $or: [{ deliveryChallanIds: dc._id }, ...(dc.salesInvoiceId ? [{ _id: dc.salesInvoiceId }] : [])],
    }, { projection: { invoiceNo: 1, items: 1, receivingStatus: 1, stockReceiptDeferred: 1 } }).toArray();
    for (const invoice of invoices) {
      if (invoice.receivingStatus === 'accepted' || invoice.stockReceiptDeferred) continue;
      const allocations = (invoice.items || []).filter(line => id(line.challanId) === id(dc._id))
        .flatMap(line => (line.stockMoves || []).map(move => ({ ...move, barcodeNo: line.barcodeNo })));
      const rows = await db.collection('barcodeLabel').find({
        $or: [
          { storeInvoiceId: id(invoice._id), storeChallanId: id(dc._id) },
          { _id: { $in: allocations.map(move => asOid(move.destinationId)).filter(Boolean) } },
        ],
      }, { projection: { barcodeNo: 1, qtyNum: 1, status: 1, storeReceiptState: 1, sales: 1,
        billingNo: 1, transferNo: 1, currentLocationId: 1, returnId: 1 } }).toArray();
      const barcodeIds = [...new Set([...rows.map(row => id(row._id)), ...allocations.map(move => id(move.destinationId))])].map(asOid).filter(Boolean);
      const [purchase, ledger] = await Promise.all([
        db.collection('purchaseinvoice').findOne({ salesInvoiceId: invoice._id, sourceType: 'interStoreSell' },
          { projection: { purchaseInvoiceNo: 1, status: 1 } }),
        db.collection('stockmovement').find({
          $or: [{ refModel: 'storeSalesInvoice', refId: invoice._id }, { barcodeId: { $in: barcodeIds } }],
        }, { projection: { type: 1, barcodeId: 1, qty: 1, at: 1, refModel: 1, refNo: 1, fromLocationId: 1, toLocationId: 1 } }).sort({ at: 1 }).toArray(),
      ]);
      const rowsById = new Map(rows.map(row => [id(row._id), row]));
      for (const barcodeId of barcodeIds) {
        const row = rowsById.get(id(barcodeId));
        const allocation = allocations.find(move => id(move.destinationId) === id(barcodeId));
        const history = ledger.filter(move => id(move.barcodeId) === id(barcodeId)
          || (allocation && id(move.barcodeId) === id(allocation.barcodeId) && id(move.toLocationId) === id(dc.toLocationId)));
        const credited = history.filter(move => move.type === 'TRANSFER_IN' && move.refModel === 'storeSalesInvoice'
          && id(move.barcodeId) === id(barcodeId)).reduce((sum, move) => sum + Number(move.qty || 0), 0);
        const incorrect = credited || (row?.status === 'IN_STOCK' && !row.storeReceiptState ? Number(allocation?.qty ?? row.qtyNum ?? 0) : 0);
        if (!(incorrect > 0)) continue;
        const touched = Boolean(row?.sales?.length || row?.billingNo || row?.transferNo || row?.returnId
          || (row?.currentLocationId && id(row.currentLocationId) !== id(dc.toLocationId))
          || history.some(move => /POS_OUT|TRANSFER_OUT|RETURN|ADJUST_OUT|SPLIT_OUT|MERGE_OUT/.test(move.type)
            && id(move.barcodeId) === id(barcodeId)));
        const location = locationBy.get(id(dc.toLocationId));
        const entry = {
          deliveryChallanNo: dc.dcNo, salesInvoiceNo: invoice.invoiceNo,
          purchaseInvoiceNo: purchase?.purchaseInvoiceNo || null,
          barcodeNo: row?.barcodeNo || allocation?.barcodeNo || '', barcodeId: id(barcodeId),
          sourceBusiness: names.get(id(dc.businessId)), sourceLocation: names.get(id(dc.locationId)),
          destinationBusiness: names.get(id(dc.toBusinessId || location?.businessId)), destinationLocation: location?.name,
          receivingStatus: dc.receivingStatus || dc.status,
          purchaseStatus: purchase?.status || 'missing',
          incorrectlyCreditedQty: Math.round(incorrect * 100) / 100,
          currentQty: row?.qtyNum ?? null, currentStatus: row?.status ?? 'missing',
          alreadySoldTransferredOrReturned: touched, stockMovements: history,
        };
        report.affected.push(entry);
        if (touched || !row) report.movedAfterCredit.push(entry);
      }
    }
  }

  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ checkedChallans: report.checkedChallans, affectedAllocations: report.affected.length,
    movedOrMissing: report.movedAfterCredit.length, destination }));
} finally {
  await client.close();
}

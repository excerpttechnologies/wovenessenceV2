import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import mongoose from 'mongoose';
import {
  interStoreIdVariants, loadInterStorePurchaseLinks, loadInterStoreSalesLinks,
  resolveInterStorePurchases, salesInvoicesForChallan,
} from '../lib/interStorePurchaseLinks.js';

const { BSON, MongoClient, ObjectId } = mongoose.mongo;
const { values } = parseArgs({ options: {
  plan: { type: 'string' },
  'apply-plan': { type: 'string' },
  backup: { type: 'string' },
} });
if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
if (values['apply-plan'] ? (!values.backup || values.plan) : Boolean(values.backup)) {
  throw new Error('Use --plan to save a dry run, or --apply-plan and --backup with an approved plan.');
}

const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
const db = client.db();
const challans = db.collection('storedeliverychallan');
const salesInvoices = db.collection('storesalesinvoice');
const purchaseInvoices = db.collection('purchaseinvoice');
const locations = db.collection('companylocation');
const key = value => String(value ?? '');
const target = { module: 'interStoreSell', status: 'invoiced', dcType: { $ne: 'return' }, purchaseInvoiceId: null };
const dcFields = {
  dcNo: 1, dcType: 1, status: 1, receivingStatus: 1, businessId: 1, locationId: 1,
  toBusinessId: 1, toLocationId: 1, finYear: 1, salesInvoiceId: 1, purchaseInvoiceId: 1,
};

async function inspect(rows, session) {
  if (!rows.length) return [];
  const sales = await loadInterStoreSalesLinks(rows, salesInvoices, session);
  const locationRows = await locations.find({ _id: { $in: interStoreIdVariants(rows.map(dc => dc.toLocationId)) } }, {
    projection: { businessId: 1 }, session,
  }).toArray();
  const locById = new Map(locationRows.map(location => [key(location._id), location]));
  const index = await loadInterStorePurchaseLinks({ challans: rows, sales, collection: purchaseInvoices, session });
  return rows.map(dc => {
    const businessId = locById.get(key(dc.toLocationId))?.businessId;
    const scopedSales = salesInvoicesForChallan(dc, sales, businessId);
    const links = businessId && (!dc.toBusinessId || key(businessId) === key(dc.toBusinessId))
      ? resolveInterStorePurchases(dc, businessId, scopedSales, index)
      : [];
    const accepted = links.filter(purchase => purchase.status === 'accepted'
      && scopedSales.some(invoice => key(invoice._id) === key(purchase.salesInvoiceId)
        && invoice.status !== 'cancelled'
        && (!dc.salesInvoiceId || key(dc.salesInvoiceId) === key(invoice._id))));
    const eligible = dc.receivingStatus === 'accepted' && accepted.length === 1;
    const proposed = eligible ? accepted[0] : null;
    return {
      dcId: key(dc._id), dcNo: dc.dcNo,
      businessId: key(businessId), locationId: key(dc.toLocationId),
      salesInvoiceId: key(dc.salesInvoiceId), salesInvoiceNos: scopedSales.map(invoice => invoice.invoiceNo),
      receivingStatus: dc.receivingStatus || '',
      currentPurchaseInvoiceId: key(dc.purchaseInvoiceId) || null,
      proposedPurchaseInvoiceId: key(proposed?._id) || null,
      proposedPurchaseInvoiceNo: proposed?.purchaseInvoiceNo || null,
      existingInvoices: links.map(purchase => ({ number: purchase.purchaseInvoiceNo, status: purchase.status })),
      result: eligible ? 'eligible' : 'review',
    };
  });
}

async function dryRun() {
  const results = [];
  let batch = [];
  for await (const dc of challans.find(target, { projection: dcFields }).batchSize(100)) {
    batch.push(dc);
    if (batch.length === 100) {
      results.push(...await inspect(batch));
      batch = [];
    }
  }
  results.push(...await inspect(batch));
  const proposals = results.filter(row => row.result === 'eligible');
  console.log(JSON.stringify({ mode: 'dry-run', database: db.databaseName, checked: results.length,
    eligible: proposals.length, review: results.length - proposals.length, rows: results }, null, 2));
  if (values.plan) {
    await writeFile(values.plan, JSON.stringify({ database: db.databaseName, proposals }, null, 2), { flag: 'wx' });
  }
}

async function applyApprovedPlan() {
  const plan = JSON.parse(await readFile(values['apply-plan'], 'utf8'));
  if (plan.database !== db.databaseName || !Array.isArray(plan.proposals)) throw new Error('Invalid approval plan.');
  const idSet = new Set();
  for (const row of plan.proposals) {
    if (!ObjectId.isValid(row.dcId) || !ObjectId.isValid(row.proposedPurchaseInvoiceId)
      || !ObjectId.isValid(row.businessId) || !ObjectId.isValid(row.locationId) || idSet.has(row.dcId)) {
      throw new Error('The approval plan has an invalid or duplicate reference.');
    }
    idSet.add(row.dcId);
  }
  const ids = interStoreIdVariants([...idSet]);
  if (!ids.length) return console.log('The approved plan has no records to repair.');
  const before = await challans.find({ _id: { $in: ids } }).toArray();
  await writeFile(values.backup, BSON.EJSON.stringify({ database: db.databaseName, challans: before }, null, 2), { flag: 'wx' });
  const backupById = new Map(before.map(dc => [key(dc._id), BSON.EJSON.stringify(dc)]));

  await client.withSession(async session => {
    const result = await session.withTransaction(async () => {
      const current = await challans.find({ _id: { $in: ids } }, { session }).toArray();
      if (current.length !== idSet.size) throw new Error('A Delivery Challan in the plan could not be found.');
      const currentById = new Map(current.map(dc => [key(dc._id), dc]));
      const verified = await inspect(current.filter(dc => !dc.purchaseInvoiceId), session);
      const byId = new Map(verified.map(row => [row.dcId, row]));
      const operations = [];
      for (const row of plan.proposals) {
        const dc = currentById.get(row.dcId);
        if (key(dc.purchaseInvoiceId) === row.proposedPurchaseInvoiceId) continue;
        const check = byId.get(row.dcId);
        if (BSON.EJSON.stringify(dc) !== backupById.get(row.dcId) || dc.purchaseInvoiceId
          || dc.module !== target.module || dc.status !== target.status || dc.dcType === 'return'
          || check?.proposedPurchaseInvoiceId !== row.proposedPurchaseInvoiceId
          || check.businessId !== row.businessId || check.locationId !== row.locationId
          || check.salesInvoiceId !== row.salesInvoiceId) {
          throw new Error(`Verification changed for ${row.dcNo}. Generate a new dry run before proceeding.`);
        }
        operations.push({ updateOne: {
          filter: { ...target, _id: dc._id, toLocationId: dc.toLocationId, receivingStatus: 'accepted' },
          update: { $set: { purchaseInvoiceId: new ObjectId(row.proposedPurchaseInvoiceId) } },
        } });
      }
      if (!operations.length) return 0;
      const write = await challans.bulkWrite(operations, { session });
      if (write.modifiedCount !== operations.length) throw new Error('The approval plan changed during the update.');
      return write.modifiedCount;
    });
    console.log(JSON.stringify({ mode: 'apply', updated: result, alreadyLinked: idSet.size - result }));
  });
}

try {
  await client.connect();
  if (values['apply-plan']) await applyApprovedPlan();
  else await dryRun();
} finally {
  await client.close();
}

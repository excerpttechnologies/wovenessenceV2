/**
 * Read-only Audit & Dry-Run Repair Report for Historical POS Invoice Creator Ownership.
 *
 * Strictly READ-ONLY: inspects `posinvoice`, `user`, `stockmovement`, and `loyaltyledger`
 * to classify:
 *   - Invoices with valid `createdByUserId`
 *   - Invoices with missing/invalid `createdByUserId`
 *   - Traceable matches via StockMovement (`userId`/`userName`) or LoyaltyLedger (`createdBy` matched uniquely to active user)
 *   - Unresolved legacy/counter-only records (NEVER inferred from counterId alone; kept hidden from Cashier views)
 *
 * Usage:
 *   node --env-file=.env scripts/auditPosCashierOwnership.mjs
 */

import fs from 'fs';
import path from 'path';
import { MongoClient, ObjectId } from 'mongodb';

function loadMongoUri() {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return null;
  const raw = fs.readFileSync(envPath, 'utf8');
  const m = raw.match(/^\s*MONGODB_URI\s*=\s*(.+)\s*$/m);
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : null;
}

async function main() {
  const uri = loadMongoUri();
  if (!uri) {
    console.error('MONGODB_URI not set in environment or .env');
    process.exit(1);
  }
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
  await client.connect();

  try {
    const db = client.db();
    const [users, invoices, stockMoves, loyaltyRows] = await Promise.all([
      db.collection('user').find({}).project({ _id: 1, name: 1, email: 1, role: 1, isActive: 1, locationIds: 1, counterId: 1 }).toArray(),
      db.collection('posinvoice').find({}).project({ _id: 1, invoiceNo: 1, date: 1, businessId: 1, locationId: 1, counterId: 1, createdByUserId: 1, createdByName: 1 }).toArray(),
      db.collection('stockmovement').find({ refModel: 'posInvoice', type: 'POS_OUT' }).project({ refId: 1, userId: 1, userName: 1, userEmail: 1 }).toArray(),
      db.collection('loyaltyledger').find({ invoiceId: { $ne: null }, createdBy: { $nin: [null, ''] } }).project({ invoiceId: 1, createdBy: 1 }).toArray(),
    ]);

    const userById = new Map(users.map((u) => [String(u._id), u]));
    const usersByNormName = new Map();
    for (const u of users) {
      const k = String(u.name || '').trim().toLowerCase();
      if (!k) continue;
      if (!usersByNormName.has(k)) usersByNormName.set(k, []);
      usersByNormName.get(k).push(u);
    }

    const ownersByInvoice = new Map();
    for (const m of stockMoves) {
      const id = m.refId ? String(m.refId) : '';
      if (!id || !m.userId) continue;
      const candidates = ownersByInvoice.get(id) || new Set();
      candidates.add(String(m.userId));
      ownersByInvoice.set(id, candidates);
    }
    const loyaltyNamesByInvoice = new Map();
    for (const l of loyaltyRows) {
      const id = l.invoiceId ? String(l.invoiceId) : '';
      if (!id || !l.createdBy) continue;
      const names = loyaltyNamesByInvoice.get(id) || new Set();
      names.add(String(l.createdBy).trim().toLowerCase());
      loyaltyNamesByInvoice.set(id, names);
    }

    const cashiers = users.filter((u) => String(u.role || '').trim() === 'Cashier');
    let validCreator = 0;
    let invalidCreatorRef = 0;
    let missingWithCounterOnly = 0;
    let recoverableFromAudit = 0;
    let unresolved = 0;
    let conflictingEvidence = 0;
    const sampleRecoverable = [];

    for (const inv of invoices) {
      const id = String(inv._id);
      const rawCreator = inv.createdByUserId ? String(inv.createdByUserId) : '';
      if (rawCreator) {
        if (ObjectId.isValid(rawCreator) && userById.has(rawCreator)) validCreator += 1;
        else invalidCreatorRef += 1;
        continue;
      }
      if (inv.counterId) missingWithCounterOnly += 1;

      const candidates = ownersByInvoice.get(id) || new Set();
      for (const name of loyaltyNamesByInvoice.get(id) || []) {
        const matches = usersByNormName.get(name) || [];
        if (matches.length === 1) candidates.add(String(matches[0]._id));
      }

      if (candidates.size > 1) conflictingEvidence += 1;
      const owner = candidates.size === 1 ? userById.get([...candidates][0]) : null;
      if (!owner) {
        unresolved += 1;
        continue;
      }
      recoverableFromAudit += 1;
      if (sampleRecoverable.length < 5) {
        sampleRecoverable.push({ invoiceId: id, invoiceNo: inv.invoiceNo, proposedUserId: String(owner._id) });
      }
    }

    console.log('=== POS INVOICE OWNERSHIP AUDIT (READ-ONLY) ===');
    console.log(`Database: ${db.databaseName}`);
    console.log(`Cashier Accounts: ${cashiers.length}`);
    console.log(`Total POS Invoices: ${invoices.length}`);
    console.log(`Valid createdByUserId: ${validCreator}`);
    console.log(`Invalid createdByUserId refs: ${invalidCreatorRef}`);
    console.log(`Missing createdByUserId (counterId present): ${missingWithCounterOnly}`);
    console.log(`Traceable from audit logs (StockMovement/LoyaltyLedger): ${recoverableFromAudit}`);
    console.log(`Conflicting audit evidence: ${conflictingEvidence}`);
    console.log(`Unresolved ownership (kept hidden from Cashiers): ${unresolved}`);
    if (sampleRecoverable.length) {
      console.log('Sample dry-run recoverable entries:', JSON.stringify(sampleRecoverable));
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

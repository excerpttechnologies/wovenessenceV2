/**
 * Migration Preview / Apply for Legacy Loyalty Point Schemes
 *
 * Inspects `loyaltypoint` documents that do not yet have `applicabilityConfigured: true`.
 * Preserves each legacy scheme's exact current effective behaviour by populating:
 *   applicableBusinessIds: [scheme.businessId] (if it has locations)
 *   applicableLocationIds: all current CompanyLocation IDs belonging to scheme.businessId
 *   applicabilityConfigured: true
 *
 * After migration, any explicitly empty selection (`applicableLocationIds: []`)
 * strictly means the scheme applies NOWHERE.
 *
 * Usage:
 *   node --env-file=.env scripts/migrate-loyalty-applicability.mjs --dry-run
 *   node --env-file=.env scripts/migrate-loyalty-applicability.mjs --apply
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const APPLY = process.argv.includes('--apply');

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
const db = mongoose.connection.db;

const lpCol = db.collection('loyaltypoint');
const bizCol = db.collection('business');
const locCol = db.collection('companylocation');

const [schemes, businesses, locations] = await Promise.all([
  lpCol.find({}).sort({ createdAt: 1 }).toArray(),
  bizCol.find({}).project({ _id: 1, name: 1 }).toArray(),
  locCol.find({}).project({ _id: 1, businessId: 1, name: 1 }).toArray(),
]);

const bizName = new Map(businesses.map((b) => [String(b._id), b.name || String(b._id)]));
const locsByBiz = new Map();
for (const l of locations) {
  const bId = String(l.businessId || '');
  if (!bId) continue;
  if (!locsByBiz.has(bId)) locsByBiz.set(bId, []);
  locsByBiz.get(bId).push(l);
}

const legacy = schemes.filter((s) => s.applicabilityConfigured !== true);
console.log(`Total schemes: ${schemes.length} | Already configured: ${schemes.length - legacy.length} | Legacy to migrate: ${legacy.length}`);

const plan = legacy.map((s) => {
  const bId = String(s.businessId || '');
  const bizLocs = locsByBiz.get(bId) || [];
  return {
    _id: s._id,
    name: s.loyaltyPointName || '',
    active: s.active || 'Yes',
    businessId: bId,
    businessName: bizName.get(bId) || bId || '(none)',
    applicableBusinessIds: bizLocs.length && mongoose.isValidObjectId(bId) ? [new mongoose.Types.ObjectId(bId)] : [],
    applicableLocationIds: bizLocs.map((l) => l._id),
    locationNames: bizLocs.map((l) => l.name),
  };
});

console.log('\n=== MIGRATION PREVIEW ===');
for (const p of plan) {
  console.log(`  ${p.name} | active=${p.active} | biz=${p.businessName} -> locations=[${p.locationNames.join(', ')}]`);
}

if (!APPLY) {
  console.log('\n[DRY-RUN ONLY — obtain admin approval before running --apply]');
  await mongoose.disconnect();
  process.exit(0);
}

if (!plan.length) {
  console.log('\nNothing to migrate.');
  await mongoose.disconnect();
  process.exit(0);
}

const bakDir = path.join(ROOT, 'backups', 'loyalty-applicability-migration');
fs.mkdirSync(bakDir, { recursive: true });
const ts = new Date().toISOString().replace(/[:.]/g, '-');
const bakPath = path.join(bakDir, `before_${ts}.json`);
fs.writeFileSync(bakPath, JSON.stringify({
  createdAt: new Date().toISOString(),
  schemes: legacy,
}, null, 2));

let modified = 0;
for (const p of plan) {
  const res = await lpCol.updateOne(
    { _id: p._id, applicabilityConfigured: { $ne: true } },
    {
      $set: {
        applicableBusinessIds: p.applicableBusinessIds,
        applicableLocationIds: p.applicableLocationIds,
        applicabilityConfigured: true,
      },
    }
  );
  modified += res.modifiedCount || 0;
}

console.log(`\n=== MIGRATION APPLIED === backup=${bakPath} modified=${modified}`);
await mongoose.disconnect();

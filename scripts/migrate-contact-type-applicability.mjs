/**
 * Read-Only Migration Report for Existing Contact Type Records & Duplicates
 *
 * Inspects `contacttype`, identifies duplicate (normalizedName + contactType)
 * groups, counts linked contacts across customer/supplier/agent collections,
 * shows prefixes, loyalty schemes, and business/location associations.
 *
 * NEVER merges or deletes incompatible records automatically!
 *
 * Usage:
 *   node --env-file=.env scripts/migrate-contact-type-applicability.mjs
 */

import mongoose from 'mongoose';

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
const db = mongoose.connection.db;

const [types, businesses, locations, schemes] = await Promise.all([
  db.collection('contacttype').find({}).sort({ contactType: 1, name: 1, createdAt: 1 }).toArray(),
  db.collection('business').find({}).project({ _id: 1, name: 1 }).toArray(),
  db.collection('companylocation').find({}).project({ _id: 1, businessId: 1, name: 1 }).toArray(),
  db.collection('loyaltypoint').find({}).project({ _id: 1, loyaltyPointName: 1, active: 1 }).toArray(),
]);

const bizMap = new Map(businesses.map((b) => [String(b._id), b.name]));
const locMap = new Map();
for (const l of locations) {
  const bId = String(l.businessId || '');
  if (!locMap.has(bId)) locMap.set(bId, []);
  locMap.get(bId).push(l.name);
}
const schemeMap = new Map(schemes.map((s) => [String(s._id), `${s.loyaltyPointName} (${s.active})`]));

const groups = new Map();
for (const t of types) {
  const key = `${t.contactType}|${String(t.name || '').trim().replace(/\s+/g, ' ').toUpperCase()}`;
  if (!groups.has(key)) groups.set(key, []);
  const custCount = await db.collection('contact').countDocuments({ typeId: t._id });
  groups.get(key).push({
    _id: String(t._id),
    name: t.name,
    contactType: t.contactType,
    prefix: t.prefix || '',
    status: t.status || '',
    business: bizMap.get(String(t.businessId || '')) || String(t.businessId || '(global)'),
    locations: locMap.get(String(t.businessId || '')) || [],
    loyaltyScheme: t.loyaltySchemeId ? (schemeMap.get(String(t.loyaltySchemeId)) || String(t.loyaltySchemeId)) : 'None',
    contactCount: custCount,
    applicabilityConfigured: t.applicabilityConfigured === true,
  });
}

console.log(`=== CONTACT TYPE READ-ONLY MIGRATION REPORT (${types.length} total docs) ===\n`);
let dupGroups = 0;
for (const [key, rows] of groups.entries()) {
  if (rows.length > 1) {
    dupGroups++;
    const prefixes = [...new Set(rows.map((r) => r.prefix))];
    const loyalties = [...new Set(rows.map((r) => r.loyaltyScheme))];
    const compatible = prefixes.length === 1 && loyalties.length === 1;
    console.log(`[DUPLICATE GROUP] ${key} (${rows.length} docs) | autoMergeSafe=${compatible ? 'REVIEW' : 'NO - differing prefix/loyalty'}`);
    for (const r of rows) {
      console.log(`  - ${r._id} | prefix="${r.prefix}" | contacts=${r.contactCount} | biz="${r.business}" | locs=[${r.locations.join(', ')}] | loyalty=${r.loyaltyScheme}`);
    }
    console.log('');
  }
}
console.log(`Total duplicate groups: ${dupGroups}`);
console.log('NOTE: No records were modified or deleted. Configure applicableBusinessIds / applicableLocationIds / locationPrefixes in /admin/contact/contact-type before retiring any duplicate.');
await mongoose.disconnect();

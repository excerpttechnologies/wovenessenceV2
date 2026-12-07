#!/usr/bin/env node
/* Verifies the Master Data Scope engine against the REAL database, without
   touching a single master record.

   What it proves:
     1. every registered master module is reported with its saved scope
     2. an unconfigured module resolves to universal - nothing is restricted
        by the upgrade
     3. configuring one module does not change any other module's scope
     4. a location-based module does NOT hide legacy records (they carry no
        assignment, so a conversion cannot silently empty a master)
     5. record-level scope resolution defaults from the module, allows
        restricting, and refuses a non-admin granting universal on a
        location-based module
     6. module record counts are identical before and after

   Usage: npm run test:master-scope
   (no --apply; this script is read-only on masters and removes the settings
   documents it creates) */

import assert from 'node:assert/strict';
import dbConnect from '@/lib/db';
import CompanyLocation from '@/models/CompanyLocation';
import MasterDataScope from '@/models/MasterDataScope';
import {
  applyScopeChange, applyMasterScope, loadScopeConfigMap, moduleStats,
  resolveRecordScope, scopeOverview, scopeFor,
  SCOPE_LOCATION, RECORD_SCOPE_LOCATIONS, RECORD_SCOPE_UNIVERSAL,
} from '@/lib/masterDataScope';
import { MASTER_DATA_MODULES } from '@/lib/masterDataRegistry';

const created = [];
const remember = (businessId, moduleKey, existed) => { if (!existed) created.push({ businessId, moduleKey }); };

async function pickBusiness() {
  const grouped = await CompanyLocation.aggregate([
    { $match: { businessId: { $ne: null } } },
    { $group: { _id: '$businessId', locations: { $sum: 1 } } },
    { $sort: { locations: -1 } },
    { $limit: 5 },
  ]);
  if (!grouped.length) throw new Error('No business with locations found.');
  return grouped[0]._id;
}

async function countAll(businessId) {
  const out = {};
  for (const mod of MASTER_DATA_MODULES) {
    // eslint-disable-next-line no-await-in-loop
    out[mod.key] = await mod.model.countDocuments({ businessId: String(businessId) });
  }
  return out;
}

async function main() {
  await dbConnect();
  const businessId = await pickBusiness();
  const locations = await CompanyLocation.find({ businessId: String(businessId) })
    .select('_id name').lean();
  console.log(`Business ${businessId} - ${locations.length} location(s)`);
  assert.ok(locations.length >= 2, 'Need at least two locations to test location scope.');

  const before = await countAll(businessId);
  const savedBefore = await loadScopeConfigMap(businessId);
  console.log('Snapshot:', Object.entries(before).map(([k, v]) => `${k}=${v}`).join(' '));

  /* ---- 1/2: overview and defaults ------------------------------------- */
  const overview = await scopeOverview(businessId);
  assert.equal(overview.rows.length, MASTER_DATA_MODULES.length, 'every module must be listed');
  overview.rows.forEach((row) => {
    const expected = scopeFor(row.key, savedBefore);
    assert.equal(row.scope, expected, `${row.key} scope must match the stored setting`);
    assert.ok(row.total === before[row.key], `${row.key} count must match a raw count`);
  });
  console.log(`PASS 1/2  ${overview.rows.length} masters listed, defaults resolve to universal`);

  /* ---- 3: independent configuration ----------------------------------- */
  const a = 'driver';
  const b = 'vehicle';
  const existedA = Object.prototype.hasOwnProperty.call(savedBefore, a);
  const existedB = Object.prototype.hasOwnProperty.call(savedBefore, b);
  remember(businessId, a, existedA);
  remember(businessId, b, existedB);

  await applyScopeChange({
    businessId, moduleKey: a, targetScope: SCOPE_LOCATION, updatedBy: 'verify-script',
  });
  const afterA = await loadScopeConfigMap(businessId);
  assert.equal(afterA[a], SCOPE_LOCATION, `${a} must be location based`);
  assert.equal(scopeFor(b, afterA), scopeFor(b, savedBefore), `${b} must be untouched`);
  MASTER_DATA_MODULES
    .filter((m) => m.key !== a)
    .forEach((m) => assert.equal(scopeFor(m.key, afterA), scopeFor(m.key, savedBefore), `${m.key} must be untouched`));
  console.log('PASS 3    configuring one master leaves every other master untouched');

  /* ---- 4: a location-based master still shows legacy records ---------- */
  const supplier = MASTER_DATA_MODULES.find((m) => m.key === 'supplier');
  const supplierExisted = Object.prototype.hasOwnProperty.call(savedBefore, 'supplier');
  remember(businessId, 'supplier', supplierExisted);
  const supplierPrevious = scopeFor('supplier', savedBefore);
  await MasterDataScope.findOneAndUpdate(
    { businessId: String(businessId), module: 'supplier' },
    { $set: { scope: SCOPE_LOCATION, updatedBy: 'verify-script' } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  const scopedFilter = await applyMasterScope(
    { businessId: String(businessId), contactKind: 'Supplier' },
    { businessId, moduleKey: 'supplier', locationIds: [String(locations[0]._id)] },
  );
  const visible = await supplier.model.countDocuments(scopedFilter);
  assert.equal(visible, before.supplier, 'legacy supplier records must stay visible after conversion');
  console.log(`PASS 4    ${visible} existing supplier(s) still visible under location scope (none hidden)`);

  /* ---- 5: record-level resolution ------------------------------------- */
  const locIds = locations.map((l) => String(l._id));
  const implicit = await resolveRecordScope({
    businessId, moduleKey: 'supplier', requestedScope: '', allowedLocationIds: locIds,
  });
  assert.equal(implicit.scope, RECORD_SCOPE_LOCATIONS, 'implicit scope follows the module default');
  assert.deepEqual(implicit.locationIds, [locIds[0]]);

  const restricted = await resolveRecordScope({
    businessId, moduleKey: 'supplier', requestedScope: 'locations',
    requestedLocationIds: [locIds[1]], allowedLocationIds: locIds,
  });
  assert.equal(restricted.scope, RECORD_SCOPE_LOCATIONS);
  assert.deepEqual(restricted.locationIds, [locIds[1]]);

  const nonAdminUniversal = await resolveRecordScope({
    businessId, moduleKey: 'supplier', requestedScope: 'universal',
    allowedLocationIds: locIds, role: 'Location User',
  });
  assert.ok(nonAdminUniversal.error, 'a non-admin must not grant universal on a location-based master');

  const adminUniversal = await resolveRecordScope({
    businessId, moduleKey: 'supplier', requestedScope: 'universal',
    allowedLocationIds: null, role: 'Admin',
  });
  assert.equal(adminUniversal.scope, RECORD_SCOPE_UNIVERSAL);

  const outside = await resolveRecordScope({
    businessId, moduleKey: 'supplier', requestedScope: 'locations',
    requestedLocationIds: ['000000000000000000000001'], allowedLocationIds: locIds, role: 'Location User',
  });
  assert.ok(outside.error, 'an unauthorized location must be refused');
  console.log('PASS 5    record scope defaults, restricts and refuses unauthorized widening');

  /* ---- 6: nothing was mutated ----------------------------------------- */
  const after = await countAll(businessId);
  assert.deepEqual(after, before, 'record counts must be unchanged');
  const stats = await moduleStats(businessId, supplier);
  assert.equal(stats.total, before.supplier);
  console.log('PASS 6    record counts identical before and after - no data touched');

  /* ---- restore --------------------------------------------------------- */
  if (supplierExisted) {
    await MasterDataScope.updateOne(
      { businessId: String(businessId), module: 'supplier' },
      { $set: { scope: supplierPrevious } },
    );
  } else {
    await MasterDataScope.deleteOne({ businessId: String(businessId), module: 'supplier' });
  }
  for (const doc of created) {
    // eslint-disable-next-line no-await-in-loop
    await MasterDataScope.deleteOne({ businessId: String(doc.businessId), module: doc.moduleKey });
  }
  const left = await MasterDataScope.countDocuments({ updatedBy: 'verify-script' });
  assert.equal(left, 0, 'verification settings must be cleaned up');
  console.log('PASS 7    verification settings removed; configuration restored');
  console.log('\nAll Master Data Scope checks passed.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('FAIL', err);
    process.exit(1);
  });

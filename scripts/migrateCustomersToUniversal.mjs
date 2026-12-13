/**
 * Migration Script: Set All Customers to Universal Availability
 *
 * This script migrates all existing customer records to have universal availability
 * across all businesses and locations. This is a mandatory business rule change.
 *
 * WHAT IT DOES:
 * - Sets scope to 'universal' for all customers
 * - Clears locationIds array for all customers
 * - Preserves all other customer data (names, contact info, GST, balances, etc.)
 * - Generates a dry-run report before applying changes
 *
 * RUN WITH DRY-RUN FIRST:
 *   node scripts/migrateCustomersToUniversal.mjs --dry-run
 *
 * APPLY CHANGES:
 *   node scripts/migrateCustomersToUniversal.mjs --apply
 *
 * NOTE: If the dry-run shows 0 customers need updating, the migration is not needed.
 */

import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/wovenessenceV2';

async function connect() {
  if (mongoose.connection.readyState === 1) return;
  await mongoose.connect(MONGODB_URI);
}

async function disconnect() {
  if (mongoose.connection.readyState === 1) {
    await mongoose.disconnect();
  }
}

async function generateDryRunReport() {
  console.log('\n=== CUSTOMER UNIVERSAL AVAILABILITY MIGRATION - DRY RUN ===\n');

  await connect();
  const db = mongoose.connection.db;
  
  // Check all collections to find where customer data actually is
  console.log('Checking database collections...');
  const collections = await db.listCollections().toArray();
  const collectionNames = collections.map(c => c.collectionName);
  console.log('Available collections:', collectionNames);
  
  // Try customer collection (lowercase - ERP customers)
  const customerCollection = db.collection('customer');
  const totalInCustomer = await customerCollection.countDocuments();
  console.log(`\nTotal documents in 'customer' collection (ERP): ${totalInCustomer}`);
  
  // Try customers collection (plural - e-commerce storefront)
  const customersCollection = db.collection('customers');
  const totalInCustomers = await customersCollection.countDocuments();
  console.log(`Total documents in 'customers' collection (e-commerce): ${totalInCustomers}`);
  
  // Try contact collection (legacy - might have customer data)
  const contactCollection = db.collection('contact');
  const totalInContact = await contactCollection.countDocuments();
  console.log(`Total documents in 'contact' collection (legacy): ${totalInContact}`);
  
  // Check which collection has contactKind field and Customer kind
  let targetCollection = null;
  let targetCount = 0;
  
  if (totalInCustomer > 0) {
    const sample = await customerCollection.findOne({}, { projection: { contactKind: 1 } });
    if (sample && sample.contactKind) {
      targetCollection = customerCollection;
      targetCount = await customerCollection.countDocuments({ contactKind: 'Customer' });
      console.log(`Using 'customer' collection with ${targetCount} Customer records`);
    }
  }
  
  if (!targetCollection && totalInContact > 0) {
    const sample = await contactCollection.findOne({}, { projection: { contactKind: 1 } });
    if (sample && sample.contactKind) {
      targetCollection = contactCollection;
      targetCount = await contactCollection.countDocuments({ contactKind: 'Customer' });
      console.log(`Using 'contact' collection with ${targetCount} Customer records`);
    }
  }
  
  if (!targetCollection) {
    console.log('\nWARNING: No Customer records found in any collection!');
    console.log('The 57,948 records in "customers" collection are e-commerce storefront accounts, not ERP customers.');
    console.log('ERP customer data may be in a different database or not migrated yet.');
    await disconnect();
    return;
  }

  // Continue with the rest of the dry-run logic using the target collection
  const totalCustomers = targetCount;
  console.log(`\nTotal customers in database: ${totalCustomers}`);

  // Count customers with non-universal scope (scope='locations' OR non-empty locationIds array)
  const nonUniversal = await targetCollection.countDocuments({
    contactKind: 'Customer',
    $or: [
      { scope: 'locations' },
      { locationIds: { $exists: true, $gt: [] } }  // locationIds array has items
    ]
  });
  console.log(`Customers with non-universal availability: ${nonUniversal}`);

  // Count customers with selected locations (non-empty locationIds array)
  const withLocations = await targetCollection.countDocuments({
    contactKind: 'Customer',
    locationIds: { $exists: true, $gt: [] }
  });
  console.log(`Customers with selected location IDs: ${withLocations}`);

  // Count customers already universal (scope='universal' OR scope=null with empty/null locationIds)
  const alreadyUniversal = await targetCollection.countDocuments({
    contactKind: 'Customer',
    $or: [
      { scope: 'universal' },
      { scope: null },
      { scope: { $exists: false } }
    ],
    $or: [
      { locationIds: { $exists: false } },
      { locationIds: [] },
      { locationIds: null }
    ]
  });
  console.log(`Customers already universal: ${alreadyUniversal}`);

  // Sample of customers that will be changed (only those with actual restrictions)
  const sampleChanges = await targetCollection.find({
    contactKind: 'Customer',
    $or: [
      { scope: 'locations' },
      { locationIds: { $exists: true, $gt: [] } }
    ]
  })
    .project({ _id: 1, contactId: 1, businessName: 1, firstName: 1, lastName: 1, billingMobile: 1, scope: 1, locationIds: 1, businessId: 1, createdLocationId: 1 })
    .limit(5)
    .toArray();

  if (sampleChanges.length > 0) {
    console.log('\nSample of customers that will be updated:');
    sampleChanges.forEach((c, i) => {
      console.log(`  ${i + 1}. ${c.contactId || c._id} - ${c.businessName || [c.firstName, c.lastName].filter(Boolean).join(' ')} (${c.billingMobile || 'no mobile'})`);
      console.log(`     Current scope: ${c.scope || 'null'}, locationIds: ${c.locationIds?.length || 0} locations`);
      console.log(`     Will be set to: scope: 'universal', locationIds: []`);
    });
  }

  console.log('\n=== DRY RUN SUMMARY ===');
  console.log(`Total customers: ${totalCustomers}`);
  console.log(`Customers to update: ${nonUniversal}`);
  console.log(`Customers already universal: ${alreadyUniversal}`);
  console.log('\nTo apply changes, run: node scripts/migrateCustomersToUniversal.mjs --apply\n');

  await disconnect();
}

async function applyMigration() {
  console.log('\n=== CUSTOMER UNIVERSAL AVAILABILITY MIGRATION - APPLY ===\n');

  await connect();
  const db = mongoose.connection.db;
  
  // Find the correct collection (same logic as dry-run)
  let targetCollection = null;
  const customerCollection = db.collection('customer');
  const contactCollection = db.collection('contact');
  
  const totalInCustomer = await customerCollection.countDocuments();
  const totalInContact = await contactCollection.countDocuments();
  
  if (totalInCustomer > 0) {
    const sample = await customerCollection.findOne({}, { projection: { contactKind: 1 } });
    if (sample && sample.contactKind) {
      targetCollection = customerCollection;
    }
  }
  
  if (!targetCollection && totalInContact > 0) {
    const sample = await contactCollection.findOne({}, { projection: { contactKind: 1 } });
    if (sample && sample.contactKind) {
      targetCollection = contactCollection;
    }
  }
  
  if (!targetCollection) {
    console.log('\nERROR: No Customer records found in any collection!');
    await disconnect();
    return;
  }

  const totalCustomers = await targetCollection.countDocuments({ contactKind: 'Customer' });
  console.log(`Total customers in database: ${totalCustomers}`);

  // Update all customers to universal
  const result = await targetCollection.updateMany(
    { contactKind: 'Customer' },
    {
      $set: {
        scope: 'universal',
        locationIds: []
      }
    }
  );

  console.log(`Updated ${result.modifiedCount} customers to universal availability`);

  // Verify the update
  const nonUniversalAfter = await targetCollection.countDocuments({
    contactKind: 'Customer',
    $or: [
      { scope: { $ne: 'universal', $ne: null, $exists: true } },
      { scope: 'locations' },
      { locationIds: { $exists: true, $ne: [], $ne: null } }
    ]
  });

  const universalAfter = await targetCollection.countDocuments({
    contactKind: 'Customer',
    scope: 'universal',
    locationIds: { $in: [[], null, { $size: 0 }] }
  });

  console.log(`Customers with non-universal availability after migration: ${nonUniversalAfter}`);
  console.log(`Customers with universal availability after migration: ${universalAfter}`);

  console.log('\n=== MIGRATION COMPLETE ===\n');

  await disconnect();
}

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const isApply = args.includes('--apply');

  if (!isDryRun && !isApply) {
    console.log('Usage:');
    console.log('  node scripts/migrateCustomersToUniversal.mjs --dry-run');
    console.log('  node scripts/migrateCustomersToUniversal.mjs --apply');
    process.exit(1);
  }

  if (isDryRun) {
    await generateDryRunReport();
  } else if (isApply) {
    await applyMigration();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});

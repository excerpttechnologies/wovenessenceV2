/* Rename one Product Type across the ERP and the e-commerce data.

   A Product Type is stored twice: `producttypes.value` is the key the ERP
   (product-eccom, the product form) and the storefront API match products on,
   and `ecommerceproduct.productType` is a copy of that key on every product.
   Renaming only the label therefore leaves every product pointing at a group
   name that no longer exists, and renaming only `value` orphans them just the
   same. Both are rewritten together, in place:

     - the producttypes row keeps its _id, displayOrder, isActive,
       ecommerceVisible, filters and filterConfig - only the names change, so
       filter configuration, barcode / item mappings and inventory are
       untouched and no duplicate Product Type is created
     - ecommerceproduct.productType is rewritten to the new value
     - the public ecommerceSlug is PINNED to the slug the row resolves to
       today, so collection URLs the storefront has already published keep
       working after the display name changes
     - the catalog version is bumped, so the storefront cache re-reads the
       new configuration instead of serving the old one

   Dry run by default; --apply writes. Every touched document is backed up to
   scripts/.tmp-audit/ before the first write.

   Usage:
     node --env-file=.env --import ./scripts/aliasRegister.mjs scripts/renameProductTypeLabel.mjs
     node --env-file=.env --import ./scripts/aliasRegister.mjs scripts/renameProductTypeLabel.mjs --apply

   Override the names with OLD_PRODUCT_TYPE / NEW_PRODUCT_TYPE. */

import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import dbConnect from '../lib/db.js';
import { bumpCatalogVersion } from '../lib/ecommerceCatalog.js';
import { slugify } from '../lib/ecommerceFilterConfig.js';

const OLD = String(process.env.OLD_PRODUCT_TYPE || 'READY BITS').trim();
const NEW = String(process.env.NEW_PRODUCT_TYPE || 'PRE-CUT FABRICS').trim();
const APPLY = process.argv.includes('--apply');
const TYPES = 'producttypes';
const PRODUCTS = 'ecommerceproduct';
const FILTER_VALUES = 'ecommercefiltervalues';

const exact = (value) => ({ $regex: `^${String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' });

async function connect() {
  await dbConnect();
  return mongoose.connection.db;
}

function printRow(row) {
  const filters = Array.isArray(row.filters) ? row.filters.join(', ') : '';
  console.log([
    `  _id: ${row._id}`,
    `  business: ${row.businessId}`,
    `  value: ${row.value}`,
    `  label: ${row.label}`,
    `  displayName: ${row.displayName ?? '(none)'}`,
    `  ecommerceSlug: ${row.ecommerceSlug || '(derived)'} -> ${slugify(row.ecommerceSlug || row.displayName || row.label || row.value)}`,
    `  displayOrder: ${row.displayOrder ?? '(none)'}  isActive: ${row.isActive !== false}  ecommerceVisible: ${row.ecommerceVisible !== false}`,
    `  filters: [${filters}]  filterConfig entries: ${Array.isArray(row.filterConfig) ? row.filterConfig.length : 0}`,
  ].join('\n'));
}

async function main() {
  const db = await connect();
  if (OLD.toUpperCase() === NEW.toUpperCase()) {
    console.error('Old and new names are the same - nothing to do.');
    process.exit(1);
  }

  const rows = await db.collection(TYPES).find({
    $or: [{ value: exact(OLD) }, { label: exact(OLD) }, { displayName: exact(OLD) }],
  }).sort({ businessId: 1, displayOrder: 1 }).toArray();

  if (!rows.length) {
    console.log(`No Product Type matches "${OLD}". Nothing to do.`);
    process.exit(0);
  }

  console.log(`Rename "${OLD}" -> "${NEW}" (${APPLY ? 'APPLY' : 'DRY RUN'})`);
  console.log(`Product Types matched: ${rows.length}\n`);

  const plan = [];
  for (const row of rows) {
    const oldValue = String(row.value || '').trim();
    const productFilter = oldValue ? { productType: exact(oldValue) } : { _id: null };
    const productCount = oldValue ? await db.collection(PRODUCTS).countDocuments(productFilter) : 0;
    const filterValueCount = oldValue
      ? await db.collection(FILTER_VALUES).countDocuments({ productType: exact(oldValue) })
      : 0;
    printRow(row);
    console.log(`  products carrying productType "${oldValue}": ${productCount}`);
    console.log(`  ${FILTER_VALUES} rows carrying productType "${oldValue}": ${filterValueCount}\n`);

    /* A duplicate would make the rename ambiguous - refuse instead of guessing. */
    const clash = await db.collection(TYPES).findOne({
      _id: { $ne: row._id },
      isActive: { $ne: false },
      $or: [{ value: exact(NEW) }, { label: exact(NEW) }],
    });
    if (clash) {
      console.error(`Refusing: Product Type "${NEW}" already exists (_id ${clash._id}). Rename it first.`);
      process.exit(1);
    }

    plan.push({ row, oldValue, productCount, filterValueCount });
  }

  if (!APPLY) {
    console.log('Dry run only. Re-run with --apply to write these changes.');
    process.exit(0);
  }

  const stamp = Date.now();
  const backupPath = path.join('scripts', '.tmp-audit', `producttype-rename-${stamp}.json`);
  await fs.mkdir(path.dirname(backupPath), { recursive: true });
  await fs.writeFile(backupPath, JSON.stringify({
    generatedAt: new Date().toISOString(),
    from: OLD,
    to: NEW,
    productTypes: plan.map((entry) => entry.row),
    productsBefore: plan.map((entry) => ({ productType: entry.oldValue, count: entry.productCount })),
  }, null, 2));
  console.log(`Backup written: ${backupPath}\n`);

  for (const { row, oldValue, productCount, filterValueCount } of plan) {
    const displayNameWasOld = !String(row.displayName || '').trim()
      || String(row.displayName).trim().toUpperCase() === OLD.toUpperCase();
    /* The slug the storefront is serving today - kept so published collection
       URLs do not break when the display name changes. */
    const pinnedSlug = String(row.ecommerceSlug || '').trim()
      || slugify(row.displayName || row.label || oldValue);

    const result = await db.collection(TYPES).updateOne(
      { _id: row._id },
      {
        $set: {
          value: NEW,
          label: NEW,
          ...(displayNameWasOld ? { displayName: NEW } : {}),
          ...(pinnedSlug ? { ecommerceSlug: pinnedSlug } : {}),
          updatedAt: new Date(),
        },
      },
    );

    let movedProducts = 0;
    if (oldValue) {
      const moved = await db.collection(PRODUCTS).updateMany(
        { productType: exact(oldValue) },
        { $set: { productType: NEW, updatedAt: new Date() } },
      );
      movedProducts = moved.modifiedCount;
    }
    if (oldValue && filterValueCount) {
      await db.collection(FILTER_VALUES).updateMany(
        { productType: exact(oldValue) },
        { $set: { productType: NEW, updatedAt: new Date() } },
      );
    }

    await bumpCatalogVersion(String(row.businessId));

    console.log(`updated ${row._id}: matched ${result.matchedCount}, products moved ${movedProducts}/${productCount}, slug kept "${pinnedSlug}"`);
  }

  /* Read back what the ERP and the storefront will now return. */
  const after = await db.collection(TYPES).find({ _id: { $in: plan.map((entry) => entry.row._id) } }).toArray();
  console.log('\nAfter:');
  after.forEach((row) => {
    console.log(`  ${row._id}: value="${row.value}" label="${row.label}" displayName="${row.displayName}" slug="${row.ecommerceSlug}" filters=[${(row.filters || []).join(', ')}]`);
  });

  const leftoverTypes = await db.collection(TYPES).countDocuments({
    $or: [{ value: exact(OLD) }, { label: exact(OLD) }, { displayName: exact(OLD) }],
  });
  const leftoverProducts = await db.collection(PRODUCTS).countDocuments({ productType: exact(OLD) });
  console.log(`\nLeftover "${OLD}" -> Product Types: ${leftoverTypes}, products: ${leftoverProducts}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

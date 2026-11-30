#!/usr/bin/env node
/**
 * Update Barcode 4A1085
 * Sets Group and Product Type to "MAGTA SHALYA"
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const envPath = resolve(__dirname, '../.env');

dotenv.config({ path: envPath });

const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  console.error('❌ MONGODB_URI not found in .env file');
  process.exit(1);
}

async function run() {
  console.log('🔄 Connecting to MongoDB...');
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  const db = mongoose.connection.db;
  
  // 1. Find the barcode label
  console.log('🔍 Looking for barcode 4A1085...');
  const barcodeLabel = await db.collection('barcodeLabel').findOne({
    $or: [
      { barcodeNo: { $regex: '^4A1085$', $options: 'i' } },
      { barcodeGenerated: { $regex: '^4A1085$', $options: 'i' } },
      { oldBarcode: { $regex: '^4A1085$', $options: 'i' } },
    ],
  });

  if (!barcodeLabel) {
    console.error('❌ Barcode 4A1085 not found');
    await mongoose.disconnect();
    process.exit(1);
  }

  console.log(`✅ Found barcode: ${barcodeLabel.barcodeNo || barcodeLabel.barcodeGenerated}`);
  console.log(`   Item ID: ${barcodeLabel.itemId}`);
  console.log(`   Item Code: ${barcodeLabel.itemCode}`);
  console.log(`   Business ID: ${barcodeLabel.businessId || barcodeLabel.currentBusinessId}\n`);

  const businessId = barcodeLabel.businessId || barcodeLabel.currentBusinessId;
  const itemId = barcodeLabel.itemId;

  // 2. Find or create "MAGTA SHALYA" group
  console.log('🔍 Looking for MAGTA SHALYA group...');
  let group = await db.collection('productgroup').findOne({
    businessId: businessId,
    name: { $regex: '^MAGTA SHALYA$', $options: 'i' },
  });

  if (!group) {
    console.log('⚠️  MAGTA SHALYA group not found. Creating...');
    const result = await db.collection('productgroup').insertOne({
      businessId: businessId,
      name: 'MAGTA SHALYA',
      description: '',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    group = { _id: result.insertedId, name: 'MAGTA SHALYA' };
    console.log(`✅ Created MAGTA SHALYA group with ID: ${group._id}`);
  } else {
    console.log(`✅ Found MAGTA SHALYA group: ${group._id}\n`);
  }

  // 3. Update item with new group
  if (itemId) {
    console.log('🔄 Updating item group...');
    const itemUpdate = await db.collection('item').updateOne(
      { _id: new mongoose.Types.ObjectId(itemId) },
      {
        $set: {
          subGroupId: group._id,
          updatedAt: new Date(),
        },
      }
    );
    if (itemUpdate.matchedCount > 0) {
      console.log(`✅ Item updated with MAGTA SHALYA group\n`);
    }
  }

  // 4. Update ecommerceproduct with Product Type
  console.log('🔄 Updating ecommerce product...');
  const ecommProduct = await db.collection('ecommerceproduct').findOne({
    businessId: businessId,
    itemId: itemId,
  });

  if (ecommProduct) {
    const productUpdate = await db.collection('ecommerceproduct').updateOne(
      { _id: ecommProduct._id },
      {
        $set: {
          productType: 'MAGTA SHALYA',
          updatedAt: new Date(),
        },
      }
    );
    if (productUpdate.matchedCount > 0) {
      console.log(`✅ Ecommerce product updated with Product Type: MAGTA SHALYA\n`);
    }
  } else {
    console.log('⚠️  No ecommerce product found for this item. Product Type will be set when product is added.\n');
  }

  // 5. Verify changes
  console.log('🔍 Verifying changes...\n');
  const updatedItem = await db.collection('item').findOne({ _id: new mongoose.Types.ObjectId(itemId) });
  const updatedGroup = await db.collection('productgroup').findOne({ _id: updatedItem?.subGroupId });
  const updatedProduct = await db.collection('ecommerceproduct').findOne({
    businessId: businessId,
    itemId: itemId,
  });

  console.log('📊 Final Status:');
  console.log('================');
  console.log(`Barcode: ${barcodeLabel.barcodeNo || barcodeLabel.barcodeGenerated}`);
  console.log(`Group: ${updatedGroup?.name || 'Not set'}`);
  console.log(`Product Type: ${updatedProduct?.productType || 'Not set'}`);
  console.log('================\n');

  await mongoose.disconnect();
  console.log('✅ Done!');
}

run().catch((error) => {
  console.error('❌ Error:', error);
  process.exit(1);
});

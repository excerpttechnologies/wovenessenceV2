#!/usr/bin/env node

/* MongoDB Migration Script: Rename READY BITS → PRE-CUT FABRICS
   
   This script updates the Product Type database to rename "READY BITS" to 
   "PRE-CUT FABRICS" across the ERP system while preserving all relationships,
   filter configurations, inventory, and product associations.
   
   Collections affected:
   - producttypes: Updates value, label, displayName
   - ecommerceproduct: Updates productType field references
   - items: May reference product type in descriptions/notes
   
   Usage:
   node scripts/rename-ready-bits-to-precut-fabrics.mjs
*/

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config({ path: join(__dirname, '..', '.env') });

const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  console.error('❌ MONGODB_URI not found in .env file');
  process.exit(1);
}

const OLD_VALUE = 'READY BITS';
const NEW_VALUE = 'PRE-CUT FABRICS';
const NEW_LABEL = 'PRE-CUT FABRICS';
const NEW_DISPLAY_NAME = 'PRE-CUT FABRICS';

async function main() {
  console.log('🔄 Connecting to MongoDB...');
  
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    
    const db = mongoose.connection.db;
    
    // Step 1: Find existing READY BITS product types
    console.log('\n📊 Step 1: Finding READY BITS product types...');
    const productTypes = db.collection('producttypes');
    const readyBitsTypes = await productTypes.find({ 
      value: { $regex: new RegExp(`^${OLD_VALUE}$`, 'i') }
    }).toArray();
    
    if (readyBitsTypes.length === 0) {
      console.log('⚠️  No READY BITS product types found in database');
      console.log('   Checking for PRE-CUT FABRICS...');
      
      const precutTypes = await productTypes.find({
        value: { $regex: new RegExp(`^${NEW_VALUE}$`, 'i') }
      }).toArray();
      
      if (precutTypes.length > 0) {
        console.log(`✅ Found ${precutTypes.length} PRE-CUT FABRICS product type(s) - already migrated`);
        await mongoose.disconnect();
        return;
      }
      
      console.log('❌ Neither READY BITS nor PRE-CUT FABRICS found');
      await mongoose.disconnect();
      return;
    }
    
    console.log(`   Found ${readyBitsTypes.length} READY BITS product type(s):`);
    readyBitsTypes.forEach((type, idx) => {
      console.log(`   ${idx + 1}. ID: ${type._id}`);
      console.log(`      Value: ${type.value}`);
      console.log(`      Label: ${type.label || '(none)'}`);
      console.log(`      Display Name: ${type.displayName || '(none)'}`);
      console.log(`      Business: ${type.businessId}`);
      console.log(`      Active: ${type.isActive !== false}`);
      console.log(`      Visible: ${type.ecommerceVisible !== false}`);
      console.log(`      Filters: ${JSON.stringify(type.filters || [])}`);
      console.log(`      Filter Config: ${type.filterConfig ? type.filterConfig.length + ' entries' : 'none'}`);
    });
    
    // Step 2: Count affected products
    console.log('\n📊 Step 2: Checking affected e-commerce products...');
    const ecommerceProduct = db.collection('ecommerceproduct');
    const affectedProducts = await ecommerceProduct.countDocuments({
      productType: { $regex: new RegExp(`^${OLD_VALUE}$`, 'i') }
    });
    console.log(`   Found ${affectedProducts} e-commerce product(s) with READY BITS product type`);
    
    // Step 3: Backup before migration
    console.log('\n💾 Step 3: Creating backup...');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = join(__dirname, '..', '.backups', `ready-bits-to-precut-migration-${timestamp}.json`);
    
    const backupData = {
      timestamp: new Date().toISOString(),
      productTypes: readyBitsTypes,
      affectedProductsCount: affectedProducts,
      sampleProducts: await ecommerceProduct.find({
        productType: { $regex: new RegExp(`^${OLD_VALUE}$`, 'i') }
      }).limit(10).toArray()
    };
    
    const fs = await import('fs');
    const backupDir = join(__dirname, '..', '.backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2));
    console.log(`   ✅ Backup saved to: ${backupFile}`);
    
    // Step 4: Confirm migration
    console.log('\n⚠️  MIGRATION PREVIEW:');
    console.log(`   • Will update ${readyBitsTypes.length} product type record(s)`);
    console.log(`   • Will update ${affectedProducts} e-commerce product(s)`);
    console.log(`   • Old value: "${OLD_VALUE}"`);
    console.log(`   • New value: "${NEW_VALUE}"`);
    console.log(`   • New label: "${NEW_LABEL}"`);
    console.log(`   • New display name: "${NEW_DISPLAY_NAME}"`);
    
    // Auto-proceed (remove this for manual confirmation in production)
    const proceed = true;
    
    if (!proceed) {
      console.log('\n❌ Migration cancelled');
      await mongoose.disconnect();
      return;
    }
    
    // Step 5: Update producttypes collection
    console.log('\n🔄 Step 5: Updating producttypes collection...');
    for (const type of readyBitsTypes) {
      const updateResult = await productTypes.updateOne(
        { _id: type._id },
        {
          $set: {
            value: NEW_VALUE,
            label: NEW_LABEL,
            displayName: NEW_DISPLAY_NAME,
            updatedAt: new Date()
          }
        }
      );
      console.log(`   ✅ Updated product type ${type._id}: matched=${updateResult.matchedCount}, modified=${updateResult.modifiedCount}`);
    }
    
    // Step 6: Update ecommerceproduct collection
    console.log('\n🔄 Step 6: Updating ecommerceproduct collection...');
    if (affectedProducts > 0) {
      const productUpdateResult = await ecommerceProduct.updateMany(
        { productType: { $regex: new RegExp(`^${OLD_VALUE}$`, 'i') } },
        {
          $set: {
            productType: NEW_VALUE,
            updatedAt: new Date()
          }
        }
      );
      console.log(`   ✅ Updated e-commerce products: matched=${productUpdateResult.matchedCount}, modified=${productUpdateResult.modifiedCount}`);
    } else {
      console.log('   ⏭️  No products to update');
    }
    
    // Step 7: Bump catalog version to invalidate cache
    console.log('\n🔄 Step 7: Bumping catalog version...');
    for (const type of readyBitsTypes) {
      const catalogVersion = db.collection('storefrontcatalogversion');
      const businessId = String(type.businessId);
      await catalogVersion.findOneAndUpdate(
        { _id: businessId },
        {
          $inc: { version: 1 },
          $set: { updatedAt: new Date() },
          $setOnInsert: { createdAt: new Date() }
        },
        { upsert: true }
      );
      console.log(`   ✅ Bumped catalog version for business ${businessId}`);
    }
    
    // Step 8: Verification
    console.log('\n✅ Step 8: Verifying migration...');
    const verifyTypes = await productTypes.find({
      value: { $regex: new RegExp(`^${NEW_VALUE}$`, 'i') }
    }).toArray();
    console.log(`   ✅ Found ${verifyTypes.length} PRE-CUT FABRICS product type(s)`);
    
    const verifyProducts = await ecommerceProduct.countDocuments({
      productType: { $regex: new RegExp(`^${NEW_VALUE}$`, 'i') }
    });
    console.log(`   ✅ Found ${verifyProducts} e-commerce product(s) with PRE-CUT FABRICS`);
    
    const remainingOld = await productTypes.countDocuments({
      value: { $regex: new RegExp(`^${OLD_VALUE}$`, 'i') }
    });
    if (remainingOld > 0) {
      console.log(`   ⚠️  Warning: ${remainingOld} READY BITS records still exist`);
    } else {
      console.log('   ✅ No READY BITS records remaining');
    }
    
    console.log('\n✅ Migration completed successfully!');
    console.log('\n📋 Next steps:');
    console.log('   1. Test the ERP Product Type page');
    console.log('   2. Test the E-Commerce Products page');
    console.log('   3. Test the public storefront category page');
    console.log('   4. Verify filter configurations are intact');
    
  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    throw error;
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});

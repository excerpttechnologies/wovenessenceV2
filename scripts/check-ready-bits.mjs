#!/usr/bin/env node

/* Quick Check: Does READY BITS exist in the database? */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '.env') });

const MONGODB_URI = process.env.MONGODB_URI;

async function check() {
  try {
    console.log('Connecting...');
    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000
    });
    console.log('Connected');
    
    const db = mongoose.connection.db;
    
    // Check for READY BITS
    const readyBits = await db.collection('producttypes').find({ 
      value: 'READY BITS'
    }).toArray();
    
    console.log('\nREADY BITS records:', readyBits.length);
    if (readyBits.length > 0) {
      readyBits.forEach(r => {
        console.log('  -', r.value, '|', r.label, '|', r.displayName);
      });
    }
    
    // Check for PRE-CUT FABRICS
    const precutTypes = await db.collection('producttypes').find({
      value: 'PRE-CUT FABRICS'
    }).toArray();
    
    console.log('\nPRE-CUT FABRICS records:', precutTypes.length);
    if (precutTypes.length > 0) {
      precutTypes.forEach(r => {
        console.log('  -', r.value, '|', r.label, '|', r.displayName);
      });
    }
    
    // Show all product types
    const all = await db.collection('producttypes').find({}).toArray();
    console.log('\nAll product types:', all.length);
    all.forEach(r => {
      console.log('  -', r.value, '|', r.label, '| Active:', r.isActive !== false);
    });
    
    await mongoose.disconnect();
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

check();

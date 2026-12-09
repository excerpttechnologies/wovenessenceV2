#!/usr/bin/env node
/* Backfills `normalizedMobile` & `normalizedAltMobile` and creates indexes across
   all Customer records WITHOUT overwriting `billingMobile`, `billingAlternateContactNumber`,
   `businessId`, `locationIds`, or merging/deleting any customer.

   Usage:
     node --env-file=.env --import ./scripts/aliasRegister.mjs scripts/backfillCustomerNormalizedMobile.mjs
     node --env-file=.env --import ./scripts/aliasRegister.mjs scripts/backfillCustomerNormalizedMobile.mjs --apply
*/

import fs from 'node:fs';
import path from 'node:path';
import dbConnect from '@/lib/db';
import { Customer } from '@/lib/contacts';
import { normalizePhone } from '@/lib/phone';

const APPLY = process.argv.includes('--apply');

async function main() {
  const conn = await dbConnect();
  const col = Customer.collection;

  console.log(`Connected to ${conn.connection.name}; collection=${col.collectionName}; mode=${APPLY ? 'APPLY' : 'DRY-RUN'}`);

  const total = await Customer.countDocuments({ contactKind: 'Customer' });
  console.log('Total Customer records:', total);

  if (APPLY) {
    const backupDir = path.join(process.cwd(), '.backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(backupDir, `customers-phone-backup-${stamp}.json`);
    const snapshot = await Customer.find({ contactKind: 'Customer' })
      .select('_id businessId contactId billingMobile billingAlternateContactNumber normalizedMobile normalizedAltMobile scope locationIds status')
      .lean();
    fs.writeFileSync(backupPath, JSON.stringify({ exportedAt: new Date().toISOString(), count: snapshot.length, records: snapshot }));
    console.log('Backup written:', backupPath);
  }

  const cursor = Customer.find({ contactKind: 'Customer' })
    .select('_id businessId contactId firstName businessName billingMobile billingAlternateContactNumber normalizedMobile normalizedAltMobile status')
    .lean()
    .cursor({ batchSize: 2000 });

  let scanned = 0;
  let needsUpdate = 0;
  let dirtyRaw = 0;
  const normGroups = new Map();
  let ops = [];

  for await (const doc of cursor) {
    scanned += 1;
    const rawM = String(doc.billingMobile || '');
    const rawAlt = String(doc.billingAlternateContactNumber || '');
    if (rawM !== rawM.trim() || /[^\d]/.test(rawM.trim())) dirtyRaw += 1;

    const normM = normalizePhone(rawM);
    const normAlt = normalizePhone(rawAlt);

    if (normM) {
      if (!normGroups.has(normM)) normGroups.set(normM, []);
      normGroups.get(normM).push({ id: String(doc._id), biz: String(doc.businessId || ''), code: doc.contactId || '' });
    }

    if ((doc.normalizedMobile || '') !== normM || (doc.normalizedAltMobile || '') !== normAlt) {
      needsUpdate += 1;
      if (APPLY) {
        ops.push({
          updateOne: {
            filter: { _id: doc._id },
            update: { $set: { normalizedMobile: normM, normalizedAltMobile: normAlt } },
          },
        });
        if (ops.length >= 2000) {
          await col.bulkWrite(ops, { ordered: false });
          ops = [];
        }
      }
    }
  }

  if (APPLY && ops.length) {
    await col.bulkWrite(ops, { ordered: false });
  }

  if (APPLY) {
    await Customer.createIndexes();
    console.log('Indexes synced on Customer model');
  }

  let dupGroups = 0;
  let dupRecords = 0;
  let crossBizDups = 0;
  for (const [, list] of normGroups) {
    if (list.length > 1) {
      dupGroups += 1;
      dupRecords += list.length;
      if (new Set(list.map((x) => x.biz)).size > 1) crossBizDups += 1;
    }
  }

  console.log(JSON.stringify({
    scanned,
    needsUpdate,
    dirtyFormattedMobiles: dirtyRaw,
    duplicateGroups: dupGroups,
    duplicateRecords: dupRecords,
    crossCompanyDuplicateGroups: crossBizDups,
    applied: APPLY,
  }, null, 2));

  await conn.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

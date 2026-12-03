import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Types } from 'mongoose';
import {
  clearImageProbeCache,
  resolveAndVerifyProductImage,
  syncEcommerceImageForTarget,
  syncEcommerceImagesBatch,
  verifyImageResource,
} from '@/lib/ecommerceImageSync';
import { UPLOAD_ROOT } from '@/lib/uploads';

let passed = 0;
async function check(name, fn) {
  clearImageProbeCache();
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

const fakeFetch = (statusMap) => async (url) => {
  const entry = statusMap[url] ?? { status: 404, type: 'text/html' };
  return {
    ok: entry.status >= 200 && entry.status < 300,
    status: entry.status,
    headers: {
      get: (k) => (k.toLowerCase() === 'content-type' ? entry.type : null),
    },
  };
};

await check('verifyImageResource rejects empty and broken remote URLs', async () => {
  const missing = await verifyImageResource('');
  assert.equal(missing.valid, false);
  assert.equal(missing.status, 'missing');

  const broken = await verifyImageResource('https://cdn.example.com/missing.jpg', {
    fetchImpl: fakeFetch({}),
  });
  assert.equal(broken.valid, false);
  assert.equal(broken.status, 'broken');

  const valid = await verifyImageResource('https://cdn.example.com/valid.jpg', {
    fetchImpl: fakeFetch({
      'https://cdn.example.com/valid.jpg': { status: 200, type: 'image/jpeg' },
    }),
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.status, 'valid');
});

await check('verifyImageResource verifies real disk presence for /api/files/... uploads', async () => {
  const missing = await verifyImageResource('/api/files/202612/' + 'a'.repeat(64) + '.jpg');
  assert.equal(missing.valid, false);
  assert.equal(missing.status, 'broken');

  const relDir = path.join(UPLOAD_ROOT, 'bb');
  const hashName = 'b'.repeat(64) + '.jpg';
  const fullPath = path.join(relDir, hashName);
  await fs.mkdir(relDir, { recursive: true });
  try {
    await fs.writeFile(fullPath, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]));
    const found = await verifyImageResource(`/api/files/bb/${hashName}`);
    assert.equal(found.valid, true);
    assert.equal(found.status, 'valid');
  } finally {
    await fs.rm(relDir, { recursive: true, force: true });
  }
});

await check('syncEcommerceImageForTarget matches stable itemId/barcode and preserves existing filters/data', async () => {
  const bId = new Types.ObjectId();
  const itemA = new Types.ObjectId();
  const itemB = new Types.ObjectId();
  const ecomDocs = [
    {
      _id: new Types.ObjectId(),
      businessId: bId,
      itemId: itemA,
      barcode: '8A1001',
      publishedBarcodes: ['8A1001'],
      byFabric: ['fab-silk'],
      image: '',
      isPublished: true,
    },
    {
      _id: new Types.ObjectId(),
      businessId: bId,
      itemId: itemB,
      barcode: '8A1002',
      publishedBarcodes: ['8A1002'],
      byFabric: ['fab-cotton'],
      image: 'https://cdn.example.com/8A1002.jpg',
      imageSyncedAt: new Date(Date.now() + 60_000),
      isPublished: true,
    },
  ];
  const fakeDb = {
    collection: (name) => {
      if (name === 'productimage') {
        return { find: () => ({ sort: () => ({ project: () => ({ limit: () => ({ toArray: async () => [] }) }) }) }) };
      }
      if (name === 'ecommerceproduct') {
        return {
          find: (query) => ({
            limit: () => ({
              toArray: async () => ecomDocs.filter((d) => {
                const or = query.$or || [];
                return or.some((clause) => {
                  if (clause.itemId) return clause.itemId.$in ? clause.itemId.$in.some((v) => String(v) === String(d.itemId)) : String(clause.itemId) === String(d.itemId);
                  if (clause.barcode) return new RegExp(clause.barcode.$regex, clause.barcode.$options || 'i').test(d.barcode);
                  return false;
                });
              }),
            }),
          }),
          updateOne: async ({ _id }, { $set }) => {
            const doc = ecomDocs.find((d) => String(d._id) === String(_id));
            if (doc) Object.assign(doc, $set);
            return { matchedCount: doc ? 1 : 0 };
          },
        };
      }
      return { find: () => ({ toArray: async () => [] }) };
    },
  };

  const syncRes = await syncEcommerceImageForTarget({
    database: fakeDb,
    businessId: String(bId),
    itemId: String(itemA),
    barcode: '8A1001',
    imageUrl: 'https://cdn.example.com/8A1001.jpg',
    revalidate: false,
    fetchImpl: fakeFetch({
      'https://cdn.example.com/8A1001.jpg': { status: 200, type: 'image/jpeg' },
    }),
  });
  assert.equal(syncRes.synced, true);
  assert.equal(ecomDocs[0].image, 'https://cdn.example.com/8A1001.jpg');
  assert.equal(ecomDocs[0].imageStatus, 'valid');
  assert.deepEqual(ecomDocs[0].byFabric, ['fab-silk']);
  // Ensure sibling product itemB was untouched
  assert.equal(ecomDocs[1].image, 'https://cdn.example.com/8A1002.jpg');
  assert.deepEqual(ecomDocs[1].byFabric, ['fab-cotton']);
});

await check('syncEcommerceImagesBatch updates outdated records in batches and supports retrying failedIds', async () => {
  const bId = new Types.ObjectId();
  const id1 = new Types.ObjectId();
  const id2 = new Types.ObjectId();
  const docs = [
    { _id: id1, businessId: bId, itemId: new Types.ObjectId(), barcode: '8A2001', image: '', updatedAt: new Date(1000) },
    { _id: id2, businessId: bId, itemId: new Types.ObjectId(), barcode: '8A2002', image: '', updatedAt: new Date(1000) },
  ];
  let failSecond = true;
  const fakeDb = {
    collection: (name) => {
      if (name === 'barcodeLabel') {
        return {
          find: () => ({
            project: () => ({
              toArray: async () => [
                { barcodeNo: '8A2001', imageUrl: 'https://cdn.example.com/8A2001.jpg', updatedAt: new Date(2000) },
                { barcodeNo: '8A2002', imageUrl: 'https://cdn.example.com/8A2002.jpg', updatedAt: new Date(2000) },
              ],
            }),
          }),
        };
      }
      if (name === 'productimage') {
        return { find: () => ({ sort: () => ({ project: () => ({ limit: () => ({ toArray: async () => [] }) }) }) }) };
      }
      if (name === 'ecommerceproduct') {
        return {
          find: (query) => {
            let list = [...docs];
            if (query._id?.$in) {
              const wanted = new Set(query._id.$in.map(String));
              list = list.filter((d) => wanted.has(String(d._id)));
            }
            return { sort: () => ({ limit: () => ({ toArray: async () => list }) }) };
          },
          updateOne: async ({ _id }, { $set }) => {
            if (failSecond && String(_id) === String(id2)) {
              throw new Error('Simulated transient write error');
            }
            const target = docs.find((d) => String(d._id) === String(_id));
            if (target) Object.assign(target, $set);
            return { matchedCount: target ? 1 : 0 };
          },
        };
      }
      return { find: () => ({ toArray: async () => [] }) };
    },
  };

  const fetchMock = fakeFetch({
    'https://cdn.example.com/8A2001.jpg': { status: 200, type: 'image/jpeg' },
    'https://cdn.example.com/8A2002.jpg': { status: 200, type: 'image/jpeg' },
  });

  const batch1 = await syncEcommerceImagesBatch({
    database: fakeDb,
    businessId: String(bId),
    revalidate: false,
    fetchImpl: fetchMock,
  });
  assert.equal(batch1.updated, 1);
  assert.equal(batch1.failed, 1);
  assert.equal(batch1.failedItems[0].id, String(id2));
  assert.equal(docs[0].image, 'https://cdn.example.com/8A2001.jpg');
  assert.equal(docs[1].image, '');

  failSecond = false;
  const retry = await syncEcommerceImagesBatch({
    database: fakeDb,
    businessId: String(bId),
    failedIds: [batch1.failedItems[0].id],
    revalidate: false,
    fetchImpl: fetchMock,
  });
  assert.equal(retry.updated, 1);
  assert.equal(retry.failed, 0);
  assert.equal(docs[1].image, 'https://cdn.example.com/8A2002.jpg');
});

console.log(`ALL ${passed} TESTS PASSED`);

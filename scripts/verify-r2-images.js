#!/usr/bin/env node
/* ==========================================================================
   R2 Public Image Verification Script (`scripts/verify-r2-images.js`)

   Public HTTP verification only — zero R2 write credentials required.

   Usage:
     node --env-file=.env --import ./scripts/aliasRegister.mjs scripts/verify-r2-images.js
     node --env-file=.env --import ./scripts/aliasRegister.mjs scripts/verify-r2-images.js --source=public --count=200
     node --env-file=.env --import ./scripts/aliasRegister.mjs scripts/verify-r2-images.js --file=paths.txt
   ========================================================================== */

import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { getImageConfig, getImageUrl } from '../lib/imageUrl.js';

const CONCURRENCY = 10;
const SAMPLE_SIZE = 200;
const REQUEST_TIMEOUT_MS = 10000;

const SPECIAL_FILES = [
  'images/august_8A_images/176973.jpg',
  'images/august_8A_images/PA12064.jpg',
  'august_8A_images/OT2895.jpg',
];

function parseArgs(argv) {
  const opts = { source: 'auto', count: SAMPLE_SIZE, concurrency: CONCURRENCY, file: '' };
  for (const arg of argv) {
    if (arg.startsWith('--source=')) opts.source = arg.slice('--source='.length).trim();
    else if (arg.startsWith('--count=')) opts.count = Math.max(1, Number(arg.slice('--count='.length)) || SAMPLE_SIZE);
    else if (arg.startsWith('--concurrency=')) opts.concurrency = Math.max(1, Number(arg.slice('--concurrency='.length)) || CONCURRENCY);
    else if (arg.startsWith('--file=')) opts.file = arg.slice('--file='.length).trim();
  }
  return opts;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function loadFromFile(filePath) {
  const raw = await fs.readFile(path.resolve(filePath), 'utf8');
  return raw.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
}

async function loadFromDb(limitCount) {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000, connectTimeoutMS: 4000 });
  try {
    const db = mongoose.connection.db;
    const collected = new Set();
    const pushIfCatalog = (val) => {
      if (typeof val !== 'string') return;
      const t = val.trim();
      if (!t || /^data:|^blob:|\/api\/files\/|\/api\/product-gallery\//i.test(t)) return;
      const resolved = getImageUrl(t, { forceRemote: true });
      if (!resolved || !/^https?:\/\//i.test(resolved)) return;
      collected.add(t);
    };

    const collections = [
      { name: 'barcodeLabel', fields: ['imageUrl', 'filePath'] },
      { name: 'ecommerceproduct', fields: ['image', 'additionalImages'] },
      { name: 'productImage', fields: ['imageUrl', 'filePath'] },
      { name: 'item', fields: ['image'] },
    ];
    for (const { name, fields } of collections) {
      const or = fields.map((f) => ({ [f]: { $exists: true, $nin: ['', null, []] } }));
      const docs = await db.collection(name)
        .find({ $or: or })
        .project(Object.fromEntries(fields.map((f) => [f, 1])))
        .limit(limitCount * 5)
        .toArray();
      for (const doc of docs) {
        for (const f of fields) {
          const val = doc[f];
          if (Array.isArray(val)) val.forEach(pushIfCatalog);
          else pushIfCatalog(val);
        }
      }
    }
    return [...collected];
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

async function loadFromPublicDir() {
  const out = [];
  const publicRoot = path.resolve(process.cwd(), 'public');
  const walk = async (dir, relBase) => {
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(full, rel);
      } else if (entry.isFile() && /\.(jpe?g|png|webp|avif)$/i.test(entry.name)) {
        out.push(rel);
      }
    }
  };
  await walk(path.join(publicRoot, 'images'), 'images');
  await walk(path.join(publicRoot, 'august_8A_images'), 'august_8A_images');
  return out;
}

async function headCheck(rawPath) {
  const url = getImageUrl(rawPath, { forceRemote: true });
  if (!url || !/^https?:\/\//i.test(url)) {
    return { rawPath, url, status: 0, error: 'Did not resolve to an HTTP(S) URL' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'HEAD', signal: controller.signal });
    return {
      rawPath,
      url,
      status: res.status,
      contentType: res.headers.get('content-type') || '',
      cacheControl: res.headers.get('cache-control') || '',
      error: '',
    };
  } catch (err) {
    return {
      rawPath,
      url,
      status: 0,
      contentType: '',
      cacheControl: '',
      error: String(err?.message || err || 'Network error'),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (true) {
      const idx = next;
      next += 1;
      if (idx >= items.length) return;
      results[idx] = await fn(items[idx], idx);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const cfg = getImageConfig();
  if (!cfg.imageBaseUrl) {
    console.error('ERROR: IMAGE_BASE_URL (or NEXT_PUBLIC_IMAGE_BASE_URL) is not configured.');
    process.exit(1);
  }

  let sourceUsed = opts.source;
  let pool = [];
  if (opts.file) {
    sourceUsed = `file:${opts.file}`;
    pool = await loadFromFile(opts.file);
  } else if (opts.source === 'db') {
    sourceUsed = 'mongodb';
    pool = await loadFromDb(opts.count);
  } else if (opts.source === 'public') {
    sourceUsed = 'public/';
    pool = await loadFromPublicDir();
  } else {
    try {
      pool = await loadFromDb(opts.count);
      sourceUsed = 'mongodb';
      if (!pool.length) {
        console.log('MongoDB returned 0 catalog paths; scanning local public/ fallback list...');
        pool = await loadFromPublicDir();
        sourceUsed = 'public/ (DB empty fallback)';
      }
    } catch (err) {
      console.log(`MongoDB unreachable (${err.message}); scanning local public/ image catalog...`);
      pool = await loadFromPublicDir();
      sourceUsed = 'public/ (DB unreachable fallback)';
    }
  }

  const sample = shuffle(pool).slice(0, opts.count);
  console.log(`\nChecking ${sample.length} random catalog images (pool: ${pool.length}, source: ${sourceUsed}, concurrency: ${opts.concurrency})`);
  console.log(`Configured IMAGE_BASE_URL: ${cfg.imageBaseUrl}\n`);

  const results = await runPool(sample, opts.concurrency, headCheck);

  const summary = { total: results.length, http200: 0, http403: 0, http404: 0, otherHttp: 0, networkErrors: 0 };
  const failures = [];
  let sampleHeader = null;

  for (const r of results) {
    if (r.status === 200) {
      summary.http200 += 1;
      if (!sampleHeader) sampleHeader = r;
    } else if (r.status === 403) {
      summary.http403 += 1;
      failures.push(r);
    } else if (r.status === 404) {
      summary.http404 += 1;
      failures.push(r);
    } else if (r.status > 0) {
      summary.otherHttp += 1;
      failures.push(r);
    } else {
      summary.networkErrors += 1;
      failures.push(r);
    }
  }

  if (failures.length) {
    console.log(`Failed image paths (${failures.length}):`);
    for (const f of failures.slice(0, 50)) {
      console.log(`  [${f.status || 'NET_ERR'}] ${f.rawPath} -> ${f.url}${f.error ? ` (${f.error})` : ''}`);
    }
    if (failures.length > 50) {
      console.log(`  ... and ${failures.length - 50} more failures`);
    }
    console.log('');
  }

  console.log('=== Random Sample Summary ===');
  console.log(`Total checked:  ${summary.total}`);
  console.log(`HTTP 200:       ${summary.http200}`);
  console.log(`HTTP 403:       ${summary.http403}`);
  console.log(`HTTP 404:       ${summary.http404}`);
  console.log(`Other HTTP:     ${summary.otherHttp}`);
  console.log(`Network errors: ${summary.networkErrors}`);

  if (sampleHeader) {
    console.log('\nSample HTTP 200 headers:');
    console.log(`  URL:           ${sampleHeader.url}`);
    console.log(`  Content-Type:  ${sampleHeader.contentType}`);
    console.log(`  Cache-Control: ${sampleHeader.cacheControl}`);
  }

  console.log('\n=== Special Files Verification ===');
  const specialResults = await Promise.all(SPECIAL_FILES.map(headCheck));
  for (const s of specialResults) {
    console.log(`  [${s.status || 'NET_ERR'}] ${s.rawPath} -> ${s.url} (Content-Type: ${s.contentType || '-'}, Cache-Control: ${s.cacheControl || '-'})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

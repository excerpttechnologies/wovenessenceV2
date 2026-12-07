/* Create the Atlas Vector Search index used by the AI knowledge base.

     npm run create-vector-index
     npm run create-vector-index -- --wait

   Safe to re-run: an index with the configured name is skipped, and the
   standard text index used by hybrid keyword search is created only when it is
   absent. Atlas builds a new vector index in the background, so use --wait to
   poll until it is queryable (usually one to two minutes).

   The same definition can be pasted into the Atlas UI. See AI_ASSISTANT.md.
   ========================================================================== */

import { MongoClient } from 'mongodb';
import aiConfig from '@/config/ai.config';
import {
  buildSearchIndexDescription,
  buildVectorIndexDefinition,
  vectorIndexStateMessage,
} from '@/lib/ai-assistant/vectorStore';

const args = new Set(process.argv.slice(2));
const shouldWait = args.has('--wait');
const isDryRun = args.has('--dry-run');

const vector = aiConfig.vector;
const knowledge = aiConfig.knowledge;
const keyword = aiConfig.keyword;

function printManualSteps() {
  const description = JSON.stringify(buildVectorIndexDefinition(), null, 2);
  console.log('\nManual fallback (Atlas UI):');
  console.log('  1. Open Atlas > Database > Search & Vector Search.');
  console.log(`  2. Click Create Search Index and choose JSON Editor for ${knowledge.collection}.`);
  console.log(`  3. Set the index name to "${vector.indexName}".`);
  console.log(`  4. Use "vectorSearch" as the index type (Atlas may label it Vector Search).`);
  console.log('  5. Paste this definition:\n');
  console.log(description);
  console.log('\nAtlas builds the index in the background. Wait for Status = Ready before asking knowledge questions.');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollIndex(collection, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    const indexes = await collection.listSearchIndexes(vector.indexName).toArray();
    last = indexes.find((entry) => entry?.name === vector.indexName) || null;
    if (last?.queryable || String(last?.status || '').toUpperCase() === 'READY') return last;
    if (String(last?.status || '').toUpperCase() === 'FAILED') return last;
    process.stdout.write('.');
    await sleep(3000);
  }
  process.stdout.write('\n');
  return last;
}

async function main() {
  const description = buildSearchIndexDescription();
  console.log(`Collection: ${knowledge.collection}`);
  console.log(`Vector index: ${vector.indexName} (${knowledge.embeddingDimensions} dims, ${vector.similarity})`);
  console.log(`Filter fields: ${vector.filterPaths.join(', ')}`);
  console.log(`Text index: ${keyword.indexName}`);

  if (isDryRun) {
    console.log('\nDry run - nothing was written. Index definition:\n');
    console.log(JSON.stringify(description, null, 2));
    printManualSteps();
    return;
  }

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not set. Add it to .env before running this script.');
  }

  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  try {
    await client.connect();
    const db = client.db();
    console.log(`Connected to database: ${db.databaseName}`);

    const exists = await db.listCollections({ name: knowledge.collection }, { nameOnly: true }).toArray();
    if (!exists.length) {
      await db.createCollection(knowledge.collection);
      console.log(`Created collection ${knowledge.collection}.`);
    }

    const collection = db.collection(knowledge.collection);
    const searchIndexes = await collection.listSearchIndexes().toArray();
    const existing = searchIndexes.find((entry) => entry?.name === vector.indexName);

    if (existing) {
      console.log(`Skipped vector index "${vector.indexName}" - it already exists (status: ${existing.status || 'unknown'}, queryable: ${existing.queryable ? 'yes' : 'no'}).`);
    } else {
      const created = await collection.createSearchIndex(description);
      console.log(`Created vector index "${created || vector.indexName}". Atlas is building it now.`);
    }

    /* Standard MongoDB text index. Atlas Vector Search runs separately from
       $text; both are needed for the hybrid retriever. */
    const normalIndexes = await collection.indexes();
    const textByName = normalIndexes.find((index) => index?.name === keyword.indexName);
    const otherTextIndex = normalIndexes.find((index) => Object.values(index?.key || {}).includes('text'));

    if (textByName) {
      console.log(`Skipped text index "${keyword.indexName}" - it already exists.`);
    } else if (otherTextIndex) {
      console.log(`Skipped text index creation - the collection already has a text index named "${otherTextIndex.name}".`);
      console.log('Hybrid keyword search will use it; set AI_TEXT_INDEX_NAME to that name so the status panel reports it correctly.');
    } else {
      await collection.createIndex(
        { text: 'text' },
        { name: keyword.indexName, default_language: keyword.language }
      );
      console.log(`Created text index "${keyword.indexName}" on the "text" field.`);
    }

    if (shouldWait) {
      console.log(`\nWaiting up to ${Math.round(vector.waitTimeoutMs / 1000)}s for the vector index to become queryable...`);
      const status = await pollIndex(collection, vector.waitTimeoutMs);
      process.stdout.write('\n');
      if (status?.queryable || String(status?.status || '').toUpperCase() === 'READY') {
        console.log(`Vector index "${vector.indexName}" is ready.`);
      } else {
        const raw = String(status?.status || 'MISSING').toUpperCase();
        const state = raw === 'FAILED'
          ? 'failed'
          : raw === 'PENDING' || raw === 'BUILDING'
            ? 'building'
            : 'missing';
        console.warn(`Vector index is not ready yet (status: ${raw.toLowerCase()}).`);
        console.warn(vectorIndexStateMessage(state, vector.indexName));
        console.warn('It will keep building; re-run with --wait or check Search & Vector Search in Atlas.');
      }
    } else if (!existing) {
      console.log('\nAtlas builds the index in the background. It is usually queryable in one to two minutes.');
      console.log('Run `npm run create-vector-index -- --wait` to wait for it, or check the Knowledge Base tab for status.');
    }

    printManualSteps();
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(`\nCould not create the knowledge vector index: ${err?.message || err}`);
  if (/not supported|unsupported|Search index|vectorSearch/i.test(String(err?.message || ''))) {
    console.error('Atlas Search commands require a MongoDB Atlas cluster; a local mongod does not provide them.');
  }
  process.exitCode = 1;
});

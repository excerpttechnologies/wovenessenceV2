/* MongoDB Atlas Vector Search knowledge store.

   The ERP database lives on Atlas, so retrieval uses the real `$vectorSearch`
   aggregation stage. There is deliberately no in-Node cosine-similarity
   fallback: running without an Atlas Search index would silently rank chunks
   differently from production, which is worse than a clear status message.

   Hybrid retrieval runs two independent reads and merges them with reciprocal
   rank fusion (RRF):

     vector   $vectorSearch on the configured embedding field
     keyword  $text on the `text` field, backed by a standard text index

   Both reads use the same optional metadata filter. Documents have the shape
   { text, embedding, metadata, hash, createdAt }, so module/source filters map
   to Atlas filter fields declared by scripts/createVectorIndex.mjs.
   ========================================================================== */

import mongoose from 'mongoose';
import dbConnect from '@/lib/db';
import aiConfig from '@/config/ai.config';

export const VECTOR_INDEX_STATE = Object.freeze({
  READY: 'ready',
  BUILDING: 'building',
  MISSING: 'missing',
  FAILED: 'failed',
  UNSUPPORTED: 'unsupported',
  ERROR: 'error',
});

/* Atlas returns READY / PENDING / BUILDING / FAILED / DOES_NOT_EXIST / STALE /
   DELETING. `queryable` is the field that actually decides whether a query
   works; BUILDING can still be queryable when an existing index is rebuilding. */
function normaliseState(status, queryable) {
  if (queryable) return VECTOR_INDEX_STATE.READY;
  const raw = String(status || '').trim().toUpperCase();
  if (raw === 'READY') return VECTOR_INDEX_STATE.READY;
  if (raw === 'PENDING' || raw === 'BUILDING') return VECTOR_INDEX_STATE.BUILDING;
  if (raw === 'FAILED') return VECTOR_INDEX_STATE.FAILED;
  if (raw === 'DOES_NOT_EXIST' || raw === 'MISSING') return VECTOR_INDEX_STATE.MISSING;
  if (raw === 'STALE') return VECTOR_INDEX_STATE.READY;
  return raw ? raw.toLowerCase() : VECTOR_INDEX_STATE.MISSING;
}

export function vectorIndexStateMessage(state, indexName = aiConfig.vector.indexName) {
  switch (state) {
    case VECTOR_INDEX_STATE.READY:
      return `The vector index "${indexName}" is ready.`;
    case VECTOR_INDEX_STATE.BUILDING:
      return `The vector index "${indexName}" is still building. Atlas usually takes one to two minutes after creation; knowledge answers will start using it as soon as it is ready.`;
    case VECTOR_INDEX_STATE.MISSING:
      return `No vector index named "${indexName}" exists yet. Run npm run create-vector-index, or create it in Atlas under Search & Vector Search > Create Search Index.`;
    case VECTOR_INDEX_STATE.FAILED:
      return `The vector index "${indexName}" failed to build. Check its definition in Atlas under Search & Vector Search; the embedding dimensions must match AI_EMBEDDING_DIMENSIONS.`;
    case VECTOR_INDEX_STATE.UNSUPPORTED:
      return 'This MongoDB deployment does not support Atlas Search and Vector Search indexes. Point MONGODB_URI at the Atlas cluster that hosts the ERP data.';
    default:
      return `The vector index "${indexName}" could not be inspected. Check the Atlas cluster and the index name in config/ai.config.js.`;
  }
}

/* The exact definition scripts/createVectorIndex.mjs sends to Atlas and the
   manual Atlas UI form expects. Kept here so the script and the docs cannot
   disagree. */
export function buildVectorIndexDefinition() {
  const vector = aiConfig.vector;
  return {
    fields: [
      {
        type: 'vector',
        path: vector.embeddingPath,
        numDimensions: aiConfig.knowledge.embeddingDimensions,
        similarity: vector.similarity,
      },
      ...vector.filterPaths.map((path) => ({ type: 'filter', path })),
    ],
  };
}

export function buildSearchIndexDescription() {
  return {
    name: aiConfig.vector.indexName,
    type: 'vectorSearch',
    definition: buildVectorIndexDefinition(),
  };
}

export async function knowledgeCollection() {
  await dbConnect();
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB is not connected.');
  return db.collection(aiConfig.knowledge.collection);
}

function errorText(err) {
  return String(err?.message || err || '');
}

function isUnsupportedSearchError(err) {
  return /not supported|unsupported|unrecognized|unknown field|no such command|CommandNotSupported|Atlas Search is not available/i
    .test(errorText(err));
}

function isNamespaceMissing(err) {
  return /ns not found|namespace .* not found|collection .* not found/i.test(errorText(err));
}

async function readSearchIndexes(collection) {
  try {
    return { supported: true, indexes: await collection.listSearchIndexes().toArray() };
  } catch (err) {
    if (isNamespaceMissing(err)) return { supported: true, indexes: [] };
    if (isUnsupportedSearchError(err)) return { supported: false, indexes: [], error: errorText(err) };
    throw err;
  }
}

async function readTextIndexReady(collection) {
  try {
    const indexes = await collection.indexes();
    return indexes.some((index) => index?.name === aiConfig.keyword.indexName);
  } catch (err) {
    if (isNamespaceMissing(err)) return false;
    return false;
  }
}

async function countChunks(collection) {
  try {
    return await collection.countDocuments({}, { maxTimeMS: 8000 });
  } catch (err) {
    if (isNamespaceMissing(err)) return 0;
    return 0;
  }
}

/* Status for the Knowledge Base tab. Never throws for the expected states -
   missing, building, failed or even a non-Atlas deployment - so the screen can
   render a message instead of an error page. */
export async function getKnowledgeStatus() {
  const collection = await knowledgeCollection();
  const vector = aiConfig.vector;

  const [searchIndexes, keywordReady, chunks] = await Promise.all([
    readSearchIndexes(collection),
    readTextIndexReady(collection),
    countChunks(collection),
  ]);

  if (!searchIndexes.supported) {
    return {
      ok: false,
      state: VECTOR_INDEX_STATE.UNSUPPORTED,
      message: vectorIndexStateMessage(VECTOR_INDEX_STATE.UNSUPPORTED),
      chunks,
      vector: {
        collection: aiConfig.knowledge.collection,
        indexName: vector.indexName,
        embeddingPath: vector.embeddingPath,
        dimensions: aiConfig.knowledge.embeddingDimensions,
        similarity: vector.similarity,
        numCandidates: vector.numCandidates,
        limit: vector.limit,
        filterPaths: vector.filterPaths,
        state: VECTOR_INDEX_STATE.UNSUPPORTED,
        queryable: false,
        rawStatus: null,
      },
      keyword: {
        indexName: aiConfig.keyword.indexName,
        ready: keywordReady,
      },
      checkedAt: new Date().toISOString(),
    };
  }

  const index = searchIndexes.indexes.find((entry) => entry?.name === vector.indexName) || null;
  const state = index
    ? normaliseState(index.status, index.queryable)
    : VECTOR_INDEX_STATE.MISSING;

  return {
    ok: state === VECTOR_INDEX_STATE.READY,
    state,
    message: vectorIndexStateMessage(state, vector.indexName),
    chunks,
    vector: {
      collection: aiConfig.knowledge.collection,
      indexName: vector.indexName,
      embeddingPath: vector.embeddingPath,
      dimensions: aiConfig.knowledge.embeddingDimensions,
      similarity: vector.similarity,
      numCandidates: vector.numCandidates,
      limit: vector.limit,
      filterPaths: vector.filterPaths,
      state,
      queryable: Boolean(index?.queryable),
      rawStatus: index?.status || null,
    },
    keyword: {
      indexName: aiConfig.keyword.indexName,
      ready: keywordReady,
    },
    checkedAt: new Date().toISOString(),
  };
}

/* Poll until the index is queryable or the configured timeout expires. Used by
   the creation script and by an admin "recheck" action. */
export async function waitForVectorIndex({ timeoutMs = aiConfig.vector.waitTimeoutMs, intervalMs = 3000 } = {}) {
  const deadline = Date.now() + Math.max(1000, timeoutMs);
  let last = await getKnowledgeStatus();
  while (last.state !== VECTOR_INDEX_STATE.READY && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, Math.max(500, intervalMs)));
    last = await getKnowledgeStatus();
  }
  return last;
}

function assertQueryVector(queryVector) {
  const dimensions = aiConfig.knowledge.embeddingDimensions;
  if (!Array.isArray(queryVector) || queryVector.length !== dimensions) {
    throw new Error(`The query vector must contain exactly ${dimensions} numbers.`);
  }
  if (!queryVector.every((value) => typeof value === 'number' && Number.isFinite(value))) {
    throw new Error('The query vector contains a non-numeric value.');
  }
}

/* Only the two declared metadata fields may be filtered. Keeping this builder
   narrow prevents a caller (or a future tool argument) from injecting an
   arbitrary Mongo operator into the vector stage. */
export function buildMetadataFilter({ module, source } = {}) {
  const clauses = [];
  if (module !== undefined && module !== null && String(module).trim()) {
    clauses.push({ 'metadata.module': { $eq: String(module).trim() } });
  }
  if (source !== undefined && source !== null && String(source).trim()) {
    clauses.push({ 'metadata.source': { $eq: String(source).trim() } });
  }
  if (!clauses.length) return undefined;
  return clauses.length === 1 ? clauses[0] : { $and: clauses };
}

export function isVectorIndexUnavailableError(err) {
  const message = errorText(err);
  if (Number(err?.code) === 27 && /index/i.test(message)) return true;
  return /search index|vectorSearch|vector search/i.test(message)
    && /not found|does not exist|not ready|not yet ready|still building|initial sync|is building|unavailable/i.test(message);
}

export async function searchByVector({
  queryVector,
  limit = aiConfig.vector.limit,
  numCandidates = aiConfig.vector.numCandidates,
  filter,
} = {}) {
  assertQueryVector(queryVector);
  const collection = await knowledgeCollection();
  const safeLimit = Math.max(1, Math.min(aiConfig.vector.limit * 5, Math.trunc(limit) || aiConfig.vector.limit));
  const stage = {
    index: aiConfig.vector.indexName,
    path: aiConfig.vector.embeddingPath,
    queryVector,
    numCandidates: Math.max(safeLimit, Math.trunc(numCandidates) || aiConfig.vector.numCandidates),
    limit: safeLimit,
  };
  if (filter) stage.filter = filter;

  return collection.aggregate([
    { $vectorSearch: stage },
    {
      $project: {
        _id: 1,
        text: 1,
        metadata: 1,
        hash: 1,
        createdAt: 1,
        score: { $meta: 'vectorSearchScore' },
      },
    },
  ]).toArray();
}

export async function searchByKeyword({
  query,
  limit = aiConfig.keyword.limit,
  filter,
} = {}) {
  const text = String(query || '').trim().slice(0, aiConfig.keyword.maxQueryLength);
  if (!text) return [];
  const collection = await knowledgeCollection();
  const safeLimit = Math.max(1, Math.min(aiConfig.keyword.limit * 5, Math.trunc(limit) || aiConfig.keyword.limit));
  /* Keep $text at the top level; a metadata filter may itself use $and. */
  const queryFilter = { $text: { $search: text }, ...(filter || {}) };

  try {
    return await collection
      .find(queryFilter, {
        projection: {
          text: 1,
          metadata: 1,
          hash: 1,
          createdAt: 1,
          score: { $meta: 'textScore' },
        },
      })
      .sort({ score: { $meta: 'textScore' } })
      .limit(safeLimit)
      .toArray();
  } catch (err) {
    /* A missing text index must not take vector retrieval down with it. */
    if (/text index required|no text index/i.test(errorText(err)) || Number(err?.code) === 27) return [];
    throw err;
  }
}

/* Reciprocal rank fusion: score = sum(1 / (k + rank)) across each list. Rows
   are keyed by _id so a chunk found by both retrievers gains both votes. */
export function reciprocalRankFusion(vectorRows = [], keywordRows = [], {
  k = aiConfig.rrfK,
  limit = aiConfig.vector.limit,
} = {}) {
  const fused = new Map();
  const addRows = (rows, source) => {
    rows.forEach((row, index) => {
      if (!row?._id) return;
      const key = String(row._id);
      const entry = fused.get(key) || { chunk: row, score: 0, retrieval: {} };
      entry.score += 1 / (k + index + 1);
      entry.retrieval[source] = {
        rank: index + 1,
        score: typeof row.score === 'number' ? row.score : null,
      };
      fused.set(key, entry);
    });
  };

  addRows(vectorRows, 'vector');
  addRows(keywordRows, 'keyword');

  return [...fused.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.trunc(limit) || aiConfig.vector.limit))
    .map(({ chunk, score, retrieval }) => ({
      ...chunk,
      rrfScore: score,
      retrieval,
    }));
}

/* Hybrid retrieval. A missing or still-building vector index degrades to
   keyword-only results with a warning rather than throwing, so the Knowledge
   Base screen can explain the state and chat can still answer from documents. */
export async function hybridSearch({
  query,
  queryVector,
  filter,
  limit = aiConfig.vector.limit,
  numCandidates = aiConfig.vector.numCandidates,
  keywordLimit = aiConfig.keyword.limit,
} = {}) {
  const queryText = String(query || '').trim();
  if (!queryText && !queryVector) {
    throw new Error('A search needs either query text or a query vector.');
  }
  if (queryVector) assertQueryVector(queryVector);

  const [vectorRead, keywordRead] = await Promise.allSettled([
    queryVector
      ? searchByVector({ queryVector, filter, limit, numCandidates })
      : Promise.resolve([]),
    queryText
      ? searchByKeyword({ query: queryText, filter, limit: keywordLimit })
      : Promise.resolve([]),
  ]);

  const vectorRows = vectorRead.status === 'fulfilled' ? vectorRead.value : [];
  const keywordRows = keywordRead.status === 'fulfilled' ? keywordRead.value : [];
  const vectorError = vectorRead.status === 'rejected' ? vectorRead.reason : null;
  const keywordError = keywordRead.status === 'rejected' ? keywordRead.reason : null;
  const vectorUnavailable = Boolean(vectorError && isVectorIndexUnavailableError(vectorError));

  if (vectorError && keywordError && !vectorUnavailable) {
    throw vectorError;
  }
  if (vectorError && keywordError && vectorUnavailable && !keywordRows.length) {
    const fallback = new Error(vectorIndexStateMessage(VECTOR_INDEX_STATE.MISSING, aiConfig.vector.indexName));
    fallback.code = 'KNOWLEDGE_INDEX_UNAVAILABLE';
    fallback.cause = vectorError;
    throw fallback;
  }

  return {
    results: reciprocalRankFusion(vectorRows, keywordRows, { limit }),
    vectorCount: vectorRows.length,
    keywordCount: keywordRows.length,
    degraded: Boolean(vectorUnavailable),
    indexNotReady: vectorUnavailable,
    warning: vectorUnavailable
      ? vectorIndexStateMessage(VECTOR_INDEX_STATE.BUILDING, aiConfig.vector.indexName)
      : '',
    errors: {
      vector: vectorError ? errorText(vectorError).slice(0, 300) : '',
      keyword: keywordError ? errorText(keywordError).slice(0, 300) : '',
    },
  };
}

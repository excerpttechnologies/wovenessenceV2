/* Knowledge ingestion: chunk documents, embed them and write them to Atlas.

   The collection document shape is fixed by the retrieval layer:

     { text, embedding, metadata, hash, createdAt }

   Ingestion is idempotent. Each chunk is hashed from its source path and text,
   so re-running the script only pays for chunks that actually changed and
   removes chunks that no longer exist in the document. A chunk that was already
   indexed keeps its original createdAt.

   Embeddings are written with input_type "passage" (see embeddings.js); query
   vectors use "query". The Atlas index and the text index for hybrid search are
   created separately by scripts/createVectorIndex.mjs.

   Chunking itself is pure and lives in knowledgeChunks.js, so the dry-run
   script can report chunk counts without opening a database connection.
   ========================================================================== */

import aiConfig from '@/config/ai.config';
import { chunkDocument, normaliseKnowledgeDocument } from './knowledgeChunks';
import { embedPassages, isEmbeddingConfigured } from './embeddings';
import { knowledgeCollection } from './vectorStore';

export {
  chunkDocument,
  normaliseDocumentText,
  normaliseKnowledgeDocument,
} from './knowledgeChunks';

/* Chunks are keyed by (source, hash). Re-reading the hashes already stored for
   a source is what makes a second run free: unchanged text is not sent to the
   embedding provider again. */
async function readExistingHashes(collection, source) {
  const rows = await collection
    .find({ 'metadata.source': source }, { projection: { hash: 1 } })
    .toArray();
  return new Set(rows.map((row) => row.hash).filter(Boolean));
}

async function embedChunks(chunks, batchSize) {
  const vectors = new Map();
  for (let index = 0; index < chunks.length; index += batchSize) {
    const batch = chunks.slice(index, index + batchSize);
    const embeddings = await embedPassages(batch.map((chunk) => chunk.text));
    if (embeddings.length !== batch.length) {
      throw new Error(
        `The embedding provider returned ${embeddings.length} vectors for ${batch.length} chunks; nothing was written.`
      );
    }
    batch.forEach((chunk, offset) => vectors.set(chunk.hash, embeddings[offset]));
  }
  return vectors;
}

async function writeChunks(collection, doc, chunks, vectors) {
  const now = new Date();
  const hashes = chunks.map((chunk) => chunk.hash);

  const operations = chunks.map((chunk) => {
    const embedding = vectors.get(chunk.hash);
    const update = {
      $set: {
        text: chunk.text,
        metadata: chunk.metadata,
      },
      $setOnInsert: {
        hash: chunk.hash,
        createdAt: now,
      },
    };
    /* Unchanged chunks are not re-embedded, so only new ones carry a vector. */
    if (embedding) update.$set.embedding = embedding;

    return {
      updateOne: {
        filter: { 'metadata.source': doc.source, hash: chunk.hash },
        update,
        upsert: true,
      },
    };
  });

  await collection.bulkWrite(operations, { ordered: true });

  const stale = await collection.deleteMany({
    'metadata.source': doc.source,
    hash: { $nin: hashes },
  });

  return stale.deletedCount || 0;
}

/* Ingest a batch of documents.

   apply=false plans only: chunk counts are reported and nothing is sent to
   NVIDIA or written to MongoDB, so the dry run works without credentials.
   apply=true embeds every new chunk before touching the collection, so a
   provider failure never deletes or half-rewrites an existing document. */
export async function ingestKnowledgeDocuments(documents = [], {
  apply = false,
  force = false,
  batchSize = aiConfig.knowledge.embedBatchSize,
  onProgress = null,
} = {}) {
  const prepared = (Array.isArray(documents) ? documents : []).map((document) => {
    const doc = normaliseKnowledgeDocument(document);
    return { doc, chunks: chunkDocument(doc) };
  });

  if (!prepared.length) throw new Error('No knowledge documents were supplied.');

  const seen = new Set();
  for (const { doc } of prepared) {
    if (seen.has(doc.source)) {
      throw new Error(`Two knowledge documents share the source path "${doc.source}".`);
    }
    seen.add(doc.source);
  }

  if (!apply) {
    return prepared.map(({ doc, chunks }) => ({
      source: doc.source,
      title: doc.title,
      module: doc.module,
      chunks: chunks.length,
      embedded: 0,
      reused: 0,
      deleted: 0,
      changed: chunks.length,
      applied: false,
    }));
  }

  if (!isEmbeddingConfigured()) {
    throw new Error(
      'NVIDIA_API_KEY is not configured. Ingestion needs it to create passage embeddings; '
      + 'retrieval can run keyword-only, but chunks cannot be stored without vectors.'
    );
  }

  const collection = await knowledgeCollection();
  const report = [];

  for (const { doc, chunks } of prepared) {
    const existing = force ? new Set() : await readExistingHashes(collection, doc.source);
    const pending = chunks.filter((chunk) => !existing.has(chunk.hash));
    const reused = chunks.length - pending.length;

    const vectors = pending.length
      ? await embedChunks(pending, Math.max(1, Math.trunc(batchSize) || 1))
      : new Map();

    const deleted = await writeChunks(collection, doc, chunks, vectors);

    const row = {
      source: doc.source,
      title: doc.title,
      module: doc.module,
      chunks: chunks.length,
      embedded: pending.length,
      reused,
      deleted,
      changed: pending.length,
      applied: true,
    };
    report.push(row);
    if (typeof onProgress === 'function') onProgress(row);
  }

  return report;
}

/* Central AI / RAG configuration.

   Every value that shapes retrieval lives here so the knowledge store, the
   ingestion scripts and the admin screen cannot drift apart. Anything that
   differs between installations is read from the environment; the defaults
   below match the Woven Essence NVIDIA setup and MongoDB Atlas.

   This module is imported by both Next.js and plain Node scripts, so it must
   stay dependency-free and side-effect-free.
   ========================================================================== */

function envText(name, fallback) {
  const value = String(process.env[name] || '').trim();
  return value || fallback;
}

function envInt(name, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  const parsed = Number(process.env[name]);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(parsed)));
}

function envBool(name, fallback) {
  const raw = String(process.env[name] || '').trim().toLowerCase();
  if (!raw) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw);
}

const similarity = (() => {
  const value = envText('AI_VECTOR_SIMILARITY', 'cosine').toLowerCase();
  return ['cosine', 'euclidean', 'dotproduct'].includes(value) ? value : 'cosine';
})();

const vectorLimit = envInt('AI_VECTOR_LIMIT', 8, { min: 1, max: 50 });
const numCandidates = envInt('AI_VECTOR_NUM_CANDIDATES', 150, { min: 1, max: 10000 });

export const aiConfig = Object.freeze({
  /* ------------------------------------------------------------- NVIDIA -- */
  nvidia: Object.freeze({
    apiKey: envText('NVIDIA_API_KEY', ''),
    baseUrl: envText('NVIDIA_BASE_URL', 'https://integrate.api.nvidia.com/v1'),
    chatModel: envText('AI_CHAT_MODEL', 'meta/llama-3.3-70b-instruct'),
    chatFallbackModel: envText('AI_CHAT_FALLBACK_MODEL', 'meta/llama-3.1-8b-instruct'),
    embeddingModel: envText('AI_EMBEDDING_MODEL', 'nvidia/nv-embedqa-e5-v5'),
    rerankModel: envText('AI_RERANK_MODEL', 'nv-rerankqa-mistral-4b-v3'),
    rerankEnabled: envBool('AI_RERANK_ENABLED', false),
    timeoutMs: envInt('NVIDIA_TIMEOUT_MS', 25000, { min: 3000, max: 120000 }),
  }),

  /* -------------------------------------------------- knowledge ingestion -- */
  knowledge: Object.freeze({
    collection: envText('AI_KNOWLEDGE_COLLECTION', 'ai_knowledge_chunks'),
    chunkSize: envInt('AI_KNOWLEDGE_CHUNK_SIZE', 1200, { min: 200, max: 8000 }),
    chunkOverlap: envInt('AI_KNOWLEDGE_CHUNK_OVERLAP', 200, { min: 0, max: 2000 }),
    embeddingDimensions: envInt('AI_EMBEDDING_DIMENSIONS', 1024, { min: 1, max: 8192 }),
    /* How many chunks one /embeddings request carries during ingestion. */
    embedBatchSize: envInt('AI_KNOWLEDGE_EMBED_BATCH', 16, { min: 1, max: 64 }),
    memoryMessages: envInt('AI_CONVERSATION_MEMORY', 10, { min: 2, max: 50 }),
  }),

  /* ------------------------------------------- Atlas Vector Search index -- */
  vector: Object.freeze({
    indexName: envText('AI_VECTOR_INDEX_NAME', 'ai_knowledge_vector_index'),
    embeddingPath: 'embedding',
    similarity,
    numCandidates: Math.max(numCandidates, vectorLimit),
    limit: vectorLimit,
    /* Filterable metadata fields, in the exact shape Atlas expects. */
    filterPaths: Object.freeze(['metadata.module', 'metadata.source']),
    /* A new Atlas index often takes one to two minutes to become queryable. */
    waitTimeoutMs: envInt('AI_VECTOR_INDEX_WAIT_MS', 180000, { min: 5000, max: 900000 }),
  }),

  /* -------------------------------------- keyword half of hybrid search -- */
  keyword: Object.freeze({
    indexName: envText('AI_TEXT_INDEX_NAME', 'ai_knowledge_text_index'),
    language: envText('AI_TEXT_INDEX_LANGUAGE', 'english'),
    limit: envInt('AI_KEYWORD_LIMIT', 8, { min: 1, max: 50 }),
    maxQueryLength: 400,
  }),

  /* Reciprocal rank fusion constant. 60 is the value from the original RRF
     paper and keeps a single first-place hit from dominating both lists. */
  rrfK: envInt('AI_RRF_K', 60, { min: 1, max: 1000 }),
});

export default aiConfig;

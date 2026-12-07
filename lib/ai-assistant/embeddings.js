/* NVIDIA embedding client (OpenAI-compatible /embeddings endpoint).

   Query embeddings must use input_type "query"; indexed passages use
   "passage". The model name, base URL, timeout and expected dimensions all
   come from config/ai.config.js. The key stays on the server and is never
   logged or returned to a client.

   A missing key is a supported state: retrieval falls back to the keyword
   half of hybrid search, and the caller reports that it did so.
   ========================================================================== */

import aiConfig from '@/config/ai.config';

function nvidia() {
  return aiConfig.nvidia;
}

export function isEmbeddingConfigured() {
  const config = nvidia();
  return Boolean(config.apiKey && config.baseUrl && config.embeddingModel);
}

function cleanError(status, body) {
  const detail = body && typeof body === 'object'
    ? (body?.error?.message || body?.error || body?.message || '')
    : String(body || '');
  return new Error(`NVIDIA embedding request failed (${status})${detail ? ': ' + String(detail).slice(0, 240) : ''}`);
}

async function postJson(url, body, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${nvidia().apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON provider response */ }
    return { response, json };
  } finally {
    clearTimeout(timer);
  }
}

async function requestEmbeddings({ input, inputType }) {
  const config = nvidia();
  if (!isEmbeddingConfigured()) return null;

  const body = {
    model: config.embeddingModel,
    input,
    input_type: inputType,
    encoding_format: 'float',
    truncate: 'END',
  };

  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { response, json } = await postJson(`${config.baseUrl}/embeddings`, body, config.timeoutMs);
      if (response.ok) return json;
      lastError = cleanError(response.status, json);
      /* Retry only transient failures. */
      if (response.status !== 429 && response.status < 500) throw lastError;
    } catch (err) {
      lastError = err?.name === 'AbortError'
        ? new Error(`NVIDIA embeddings did not respond within ${Math.round(config.timeoutMs / 1000)} seconds.`)
        : err;
    }
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 700));
  }
  throw lastError || new Error('NVIDIA embedding request failed.');
}

function extractVectors(json, expectedCount) {
  const rows = Array.isArray(json?.data) ? json.data : [];
  if (rows.length < expectedCount) {
    throw new Error(`NVIDIA returned ${rows.length} embedding(s) for ${expectedCount} input(s).`);
  }
  return rows.slice(0, expectedCount).map((row, index) => {
    const vector = row?.embedding;
    if (!Array.isArray(vector) || !vector.length) {
      throw new Error(`NVIDIA returned no embedding for input ${index + 1}.`);
    }
    if (vector.length !== aiConfig.knowledge.embeddingDimensions) {
      throw new Error(
        `Embedding model ${nvidia().embeddingModel} returned ${vector.length} dimensions; `
        + `AI_EMBEDDING_DIMENSIONS is ${aiConfig.knowledge.embeddingDimensions}. `
        + 'They must match the Atlas vector index.'
      );
    }
    return vector;
  });
}

/* One question -> one query vector. */
export async function embedQuery(text) {
  const value = String(text || '').trim();
  if (!value) return null;
  const json = await requestEmbeddings({ input: [value.slice(0, 4000)], inputType: 'query' });
  if (!json) return null;
  return extractVectors(json, 1)[0];
}

/* Used by ingestion: documents are passages, never queries. */
export async function embedPassages(texts) {
  const rows = (Array.isArray(texts) ? texts : [])
    .map((text) => String(text || '').trim().slice(0, 4000))
    .filter(Boolean);
  if (!rows.length) return [];
  const json = await requestEmbeddings({ input: rows, inputType: 'passage' });
  if (!json) return [];
  return extractVectors(json, rows.length);
}

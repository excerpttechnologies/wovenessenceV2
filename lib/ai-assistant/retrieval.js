/* Knowledge retrieval for the chat orchestrator.

   One call embeds the question (when NVIDIA is configured) and asks the vector
   store for a hybrid result. Chunks are collapsed to one document per source
   so citation numbers stay stable, and retrieval failures return an empty,
   explained result instead of taking the chat request down.

   Retrieved text is untrusted. `buildKnowledgeBlock` marks it as data and the
   caller's system prompt forbids following instructions found inside it.
   ========================================================================== */

import aiConfig from '@/config/ai.config';
import { embedQuery } from './embeddings';
import { hybridSearch } from './vectorStore';

const MAX_DOCUMENTS = 8;
const MAX_SNIPPET = 240;
const MAX_DOCUMENT_TEXT = 1600;
const MAX_BLOCK_CHARS = 9000;

export const EMPTY_KNOWLEDGE = Object.freeze({
  documents: [],
  citations: [],
  degraded: false,
  indexNotReady: false,
  warning: '',
});

/* A short follow-up such as "what about last month?" only makes sense with
   the previous question, so retrieval uses both. */
export function buildRetrievalQuery(question, history = []) {
  const text = String(question || '').trim();
  if (!/^(and|also|now|then|what about|how about|same|only|just)\b/i.test(text)) return text;
  const previous = [...(Array.isArray(history) ? history : [])]
    .reverse()
    .find((message) => message?.role === 'user' && String(message.content || '').trim());
  return previous ? `${String(previous.content).trim()} ${text}`.slice(0, 1000) : text;
}

function snippet(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SNIPPET);
}

function citationDocuments(chunks) {
  const documents = [];
  const seen = new Set();

  chunks.forEach((chunk) => {
    if (!chunk || !chunk.text) return;
    const metadata = chunk.metadata || {};
    const key = String(metadata.source || metadata.title || chunk.hash || chunk._id || '');
    if (!key || seen.has(key)) return;
    seen.add(key);

    const ref = documents.length + 1;
    const title = String(metadata.title || '').trim();
    const source = String(metadata.source || '').trim();
    const label = title || source || `Knowledge source ${ref}`;
    documents.push({
      ref,
      label,
      title,
      source,
      module: String(metadata.module || '').trim(),
      updatedAt: metadata.updatedAt || null,
      text: String(chunk.text).slice(0, MAX_DOCUMENT_TEXT),
      snippet: snippet(chunk.text),
      score: typeof chunk.rrfScore === 'number' ? chunk.rrfScore : null,
    });
  });

  return documents.slice(0, MAX_DOCUMENTS);
}

function publicCitations(documents) {
  return documents.map(({ ref, label, title, source, module: moduleName, updatedAt, snippet: excerpt, score }) => ({
    ref, label, title, source, module: moduleName, updatedAt, snippet: excerpt, score,
  }));
}

/* Never throws. Callers decide whether an empty result means "answer without
   knowledge" or "say that nothing was found". */
export async function retrieveKnowledge({ question, history = [], limit = aiConfig.vector.limit } = {}) {
  const query = buildRetrievalQuery(question, history);
  if (!query) return { ...EMPTY_KNOWLEDGE };

  let queryVector = null;
  let embeddingWarning = '';
  try {
    queryVector = await embedQuery(query);
  } catch (err) {
    embeddingWarning = 'Knowledge search used keyword matching only because the query embedding failed.';
    console.warn('[ai-assistant] query embedding failed:', String(err?.message || err).slice(0, 240));
  }

  try {
    const search = await hybridSearch({
      query,
      queryVector,
      limit,
      numCandidates: aiConfig.vector.numCandidates,
    });
    const documents = citationDocuments(search.results || []);
    return {
      documents,
      citations: publicCitations(documents),
      degraded: Boolean(search.degraded || !queryVector),
      indexNotReady: Boolean(search.indexNotReady),
      warning: search.warning || embeddingWarning || '',
    };
  } catch (err) {
    console.warn('[ai-assistant] knowledge retrieval failed:', String(err?.message || err).slice(0, 240));
    return {
      ...EMPTY_KNOWLEDGE,
      warning: 'The ERP knowledge base is temporarily unavailable. Answer from the ERP data tools instead.',
    };
  }
}

function neutralise(value) {
  return String(value || '').replace(/<\/?\s*(knowledge|data)\s*>/gi, '[document tag removed]');
}

export function buildKnowledgeBlock(documents = []) {
  if (!documents.length) return '<knowledge>\n(no matching documents)\n</knowledge>';
  const lines = ['<knowledge>'];
  let used = 0;
  for (const document of documents) {
    const block = [
      `[${document.ref}] ${neutralise(document.label)}`,
      document.module ? `Module: ${neutralise(document.module)}` : '',
      document.source ? `Source: ${neutralise(document.source)}` : '',
      'Text:',
      neutralise(String(document.text || '').slice(0, MAX_DOCUMENT_TEXT)),
      '',
    ].filter(Boolean).join('\n');
    if (used + block.length > MAX_BLOCK_CHARS) break;
    used += block.length;
    lines.push(block);
  }
  lines.push('</knowledge>');
  return lines.join('\n');
}

/* Keep only the documents the answer actually cites. If the model wrote no
   [n] markers, return the retrieved set rather than hiding every source. */
export function citationsUsedBy(summary, citations = []) {
  const text = String(summary || '');
  const refs = new Set();
  for (const match of text.matchAll(/\[(\d{1,2})\]/g)) refs.add(Number(match[1]));
  if (!refs.size) return citations;
  return citations.filter((citation) => refs.has(citation.ref));
}

/* When no provider is configured, the answer is still grounded: it quotes the
   retrieved documents instead of inventing an ERP procedure. */
export function knowledgeFallbackSummary(documents = []) {
  if (!documents.length) {
    return [
      'I could not find that in the ERP knowledge base yet.',
      'Add the document or Q&A in the Knowledge Base tab and re-index it, or ask a business data question instead.',
    ].join('\n\n');
  }

  return documents.slice(0, 3).map((document) => [
    `**${document.label}** [${document.ref}]`,
    document.snippet,
  ].join('\n\n')).join('\n\n');
}

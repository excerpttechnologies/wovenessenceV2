/* Pure markdown chunking for the ERP knowledge base.

   No database, network or Node filesystem access lives here, so the ingest
   script can show exactly what would be indexed without installing the app's
   dependencies or holding Atlas credentials.

   A chunk is a slice of one markdown section, addressed by its heading path.
   The heading is repeated at the top of the chunk so a retrieved passage still
   says which part of the document it came from, and so the keyword half of
   hybrid search has a useful phrase to match.
   ========================================================================== */

import { createHash } from 'node:crypto';
import aiConfig from '@/config/ai.config';

const MIN_CHUNK_CHARS = 40;

export function normaliseDocumentText(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function headingParts(line) {
  const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
  if (!match) return null;
  return { level: match[1].length, title: match[2].trim() };
}

/* Markdown is split at headings first, because a chunk should not mix two
   unrelated sections. The heading path is kept so the retrieved text still
   says where the instruction came from. */
function splitSections(text) {
  const sections = [];
  const stack = [];
  let body = [];

  const flush = () => {
    const value = body.join('\n').trim();
    if (value) sections.push({ heading: stack.filter(Boolean).join(' > '), body: value });
    body = [];
  };

  for (const line of text.split('\n')) {
    const heading = headingParts(line);
    if (heading) {
      flush();
      stack.length = heading.level - 1;
      stack[heading.level - 1] = heading.title;
    } else {
      body.push(line);
    }
  }
  flush();

  /* A document with no headings still has to produce a chunk. */
  if (!sections.length && text.trim()) {
    sections.push({ heading: '', body: text.trim() });
  }
  return sections;
}

/* Break an oversized block on a paragraph, sentence or word boundary, in that
   order, so a long table or list does not lose a row mid-line. */
function splitOversized(text, size) {
  const pieces = [];
  let rest = text.trim();
  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n', size);
    if (cut < size * 0.5) cut = rest.lastIndexOf('. ', size) + 1;
    if (cut < size * 0.5) cut = rest.lastIndexOf(' ', size);
    if (cut <= 0) cut = size;
    const head = rest.slice(0, cut).trim();
    if (head) pieces.push(head);
    rest = rest.slice(cut).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}

function overlapTail(text, overlap) {
  if (!overlap || text.length <= overlap) return '';
  const tail = text.slice(-overlap);
  const firstSpace = tail.search(/\s/);
  return (firstSpace > 0 ? tail.slice(firstSpace + 1) : tail).trim();
}

function packSection(body, chunkSize, chunkOverlap) {
  const pieces = body
    .split(/\n{2,}/)
    .flatMap((paragraph) => {
      const value = paragraph.trim();
      if (!value) return [];
      return value.length > chunkSize ? splitOversized(value, chunkSize) : [value];
    });

  const chunks = [];
  let current = '';

  const flush = () => {
    const value = current.trim();
    if (value) chunks.push(value);
    current = '';
  };

  for (const piece of pieces) {
    const candidate = current ? `${current}\n\n${piece}` : piece;
    if (candidate.length <= chunkSize) {
      current = candidate;
      continue;
    }
    const carry = overlapTail(current, chunkOverlap);
    flush();
    current = carry ? `${carry}\n\n${piece}` : piece;
    /* A single piece plus overlap can still exceed the limit. */
    if (current.length > chunkSize) {
      const parts = splitOversized(current, chunkSize);
      chunks.push(...parts.slice(0, -1));
      current = parts[parts.length - 1] || '';
    }
  }
  flush();
  return chunks;
}

export function normaliseKnowledgeDocument(document) {
  const source = String(document?.source || '').trim();
  const title = String(document?.title || '').trim();
  const moduleName = String(document?.module || '').trim().toLowerCase();
  const text = normaliseDocumentText(document?.text);

  if (!source) throw new Error('A knowledge document needs a source path.');
  if (!title) throw new Error(`The knowledge document "${source}" needs a title.`);
  if (!moduleName) throw new Error(`The knowledge document "${source}" needs a module.`);
  if (text.length < MIN_CHUNK_CHARS) {
    throw new Error(`The knowledge document "${source}" is too short to index (${text.length} characters).`);
  }

  const tags = (Array.isArray(document?.tags) ? document.tags : String(document?.tags || '').split(','))
    .map((tag) => String(tag || '').trim())
    .filter(Boolean);

  return {
    docId: String(document?.docId || source).trim(),
    title,
    module: moduleName,
    source,
    tags,
    updatedAt: document?.updatedAt ? new Date(document.updatedAt) : null,
    text,
  };
}

export function chunkDocument(document) {
  const doc = normaliseKnowledgeDocument(document);
  const { chunkSize, chunkOverlap } = aiConfig.knowledge;
  const labels = [];
  const seenHashes = new Set();

  for (const section of splitSections(doc.text)) {
    for (const body of packSection(section.body, chunkSize, chunkOverlap)) {
      const text = section.heading ? `${section.heading}\n\n${body}` : body;
      const hash = createHash('sha256').update(`${doc.source}\n${text}`).digest('hex');
      if (seenHashes.has(hash)) continue;
      seenHashes.add(hash);
      labels.push({ text, heading: section.heading, hash });
    }
  }

  if (!labels.length) {
    throw new Error(`The knowledge document "${doc.source}" produced no chunks.`);
  }

  return labels.map((chunk, index) => ({
    ...chunk,
    metadata: {
      docId: doc.docId,
      title: doc.title,
      module: doc.module,
      source: doc.source,
      heading: chunk.heading,
      tags: doc.tags,
      chunkIndex: index,
      chunkCount: labels.length,
      updatedAt: doc.updatedAt || null,
    },
  }));
}

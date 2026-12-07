/* Index the ERP knowledge documents into Atlas.

     npm run ingest:knowledge             # dry run: chunk counts only
     npm run ingest:knowledge:apply       # embed and write
     npm run ingest:knowledge:apply -- --force
     npm run ingest:knowledge:apply -- --source=inventory

   Documents are markdown files under content/knowledge. Front matter supplies
   the citation metadata:

     ---
     title: Purchase: GRC, purchase invoices, GRT and debit notes
     module: purchase
     source: content/knowledge/purchase.md
     tags: purchase, grc, purchase invoice
     ---

   The dry run is deliberately offline: it chunks every document, reports what
   would be embedded, and does not need node_modules, MONGODB_URI or
   NVIDIA_API_KEY. The apply run embeds all changed chunks before it touches the
   collection, so a provider failure leaves the existing index intact.

   Run `npm run create-vector-index` once before the first apply; the text index
   created there is the keyword half of hybrid retrieval.
   ========================================================================== */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import aiConfig from '@/config/ai.config';
import { chunkDocument } from '@/lib/ai-assistant/knowledgeChunks';
import { isEmbeddingConfigured } from '@/lib/ai-assistant/embeddings';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS_DIR = path.join(ROOT, 'content', 'knowledge');

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(`--${name}`);

function option(name) {
  const prefix = `--${name}=`;
  const inline = args.find((arg) => arg.startsWith(prefix));
  if (inline) return inline.slice(prefix.length).trim();
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? String(args[index + 1] || '').trim() : '';
}

const apply = hasFlag('apply');
const force = hasFlag('force');
const sourceFilter = option('source').toLowerCase();
let connected = false;

function fail(message) {
  throw new Error(message);
}

function parseFrontMatter(raw, file) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!match) fail(`${file} has no front matter block.`);

  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const separator = line.indexOf(':');
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, '');
    meta[key] = value;
  }

  const body = match[2].trim();
  if (!body) fail(`${file} has front matter but no body text.`);

  return {
    ...meta,
    tags: String(meta.tags || '').split(',').map((tag) => tag.trim()).filter(Boolean),
    text: body,
  };
}

async function loadDocuments() {
  const entries = await fs.readdir(DOCS_DIR, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.md'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  if (!files.length) fail(`No markdown documents found in ${DOCS_DIR}.`);

  const documents = [];
  for (const name of files) {
    const absolute = path.join(DOCS_DIR, name);
    const relative = `content/knowledge/${name}`;
    if (sourceFilter && !relative.toLowerCase().includes(sourceFilter)) continue;

    const raw = await fs.readFile(absolute, 'utf8');
    const meta = parseFrontMatter(raw, name);
    const stat = await fs.stat(absolute);

    if (!meta.title) fail(`${name} is missing the title front-matter field.`);
    if (!meta.module) fail(`${name} is missing the module front-matter field.`);
    if (meta.source && meta.source.replace(/\\/g, '/') !== relative) {
      fail(`${name} declares source "${meta.source}" but lives at "${relative}".`);
    }

    documents.push({
      docId: relative,
      title: meta.title,
      module: meta.module,
      /* The file path is the citation identity, so a renamed file cannot leave
         two sources claiming one path. Front matter must agree with it. */
      source: relative,
      tags: meta.tags,
      /* File modification time gives citations a useful "updated" value
         without asking authors to maintain one by hand. */
      updatedAt: stat.mtime.toISOString(),
      text: meta.text,
    });
  }

  if (!documents.length) {
    fail(`No knowledge document matched --source=${sourceFilter}.`);
  }
  return documents;
}

function printTable(rows) {
  const width = Math.max(8, ...rows.map((row) => row.source.length));
  for (const row of rows) {
    const suffix = row.applied
      ? `  (${row.embedded} embedded, ${row.reused} unchanged, ${row.deleted} stale removed)`
      : '';
    console.log(`  ${row.source.padEnd(width)}  ${String(row.chunks).padStart(3)} chunk${row.chunks === 1 ? ' ' : 's'}${suffix}`);
  }
}

async function main() {
  console.log('ERP knowledge ingestion');
  console.log(`  collection     ${aiConfig.knowledge.collection}`);
  console.log(`  chunk size     ${aiConfig.knowledge.chunkSize} chars (overlap ${aiConfig.knowledge.chunkOverlap})`);
  console.log(`  embedding      ${aiConfig.nvidia.embeddingModel} (${aiConfig.knowledge.embeddingDimensions} dims)`);
  console.log(`  mode           ${apply ? 'APPLY' : 'dry run'}`);
  if (force) console.log('  force          yes - every chunk will be embedded again');
  if (sourceFilter) console.log(`  filter         ${sourceFilter}`);
  console.log('');

  const documents = await loadDocuments();
  console.log(`Loaded ${documents.length} document(s) from ${path.relative(ROOT, DOCS_DIR).replace(/\\/g, '/')}:\n`);

  let report;
  if (apply) {
    if (!process.env.MONGODB_URI) {
      fail('MONGODB_URI is not set. Add it to .env before applying ingestion.');
    }
    if (!isEmbeddingConfigured()) {
      fail('NVIDIA_API_KEY is not set. Ingestion needs it to create passage embeddings.');
    }

    /* Loaded only when writing, so the dry run needs no installed packages. */
    const [{ default: dbConnect }, { ingestKnowledgeDocuments }] = await Promise.all([
      import('@/lib/db'),
      import('@/lib/ai-assistant/ingestion'),
    ]);
    await dbConnect();
    connected = true;

    report = await ingestKnowledgeDocuments(documents, {
      apply: true,
      force,
      onProgress: (row) => {
        console.log(`  indexed ${row.source}: ${row.chunks} chunk(s)`);
      },
    });
    console.log('');
  } else {
    report = documents.map((document) => ({
      source: document.source,
      title: document.title,
      module: document.module,
      chunks: chunkDocument(document).length,
      embedded: 0,
      reused: 0,
      deleted: 0,
      applied: false,
    }));
  }

  printTable(report);

  const totals = report.reduce((sum, row) => ({
    chunks: sum.chunks + row.chunks,
    embedded: sum.embedded + row.embedded,
    reused: sum.reused + row.reused,
    deleted: sum.deleted + row.deleted,
  }), { chunks: 0, embedded: 0, reused: 0, deleted: 0 });

  console.log('');
  console.log(`Total: ${totals.chunks} chunk(s)`);
  if (!apply) {
    console.log('Dry run - nothing was embedded or written.');
    console.log('Run `npm run ingest:knowledge:apply` to embed and store these chunks.');
    console.log('Run `npm run create-vector-index` first if the Atlas indexes do not exist yet.');
    return;
  }

  console.log(`  embedded ${totals.embedded}, reused ${totals.reused}, removed ${totals.deleted}`);

  const { getKnowledgeStatus } = await import('@/lib/ai-assistant/vectorStore');
  const status = await getKnowledgeStatus().catch((err) => ({
    state: 'error',
    message: String(err?.message || err),
    chunks: null,
    vector: {},
    keyword: {},
  }));

  console.log('');
  console.log(`Atlas vector index: ${status.state}${Number.isFinite(status.chunks) ? ` (${status.chunks} chunk(s) in the collection)` : ''}`);
  console.log(`  ${status.vector?.indexName || aiConfig.vector.indexName} / keyword index ${status.keyword?.indexName || aiConfig.keyword.indexName}${status.keyword?.ready ? '' : ' (missing)'}`);
  if (status.state !== 'ready') {
    console.log(`  ${status.message}`);
    if (status.state === 'missing') {
      console.log('  Create it with: npm run create-vector-index -- --wait');
    }
  }
  if (!status.keyword?.ready) {
    console.log('  The keyword half of hybrid search needs the text index; create it with npm run create-vector-index.');
  }
  console.log('  The Knowledge Base tab shows the same status at /admin/ai-assistant.');
}

main()
  .catch((err) => {
    console.error(`\nKnowledge ingestion failed: ${err?.message || err}`);
    if (/429|rate limit/i.test(String(err?.message || ''))) {
      console.error('The embedding provider is rate limiting requests; try again in a minute.');
    }
    if (/not supported|unsupported|Search index|vectorSearch/i.test(String(err?.message || ''))) {
      console.error('Atlas Search commands require a MongoDB Atlas cluster; a local mongod does not provide them.');
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    if (!connected) return;
    const { default: mongoose } = await import('mongoose');
    await mongoose.disconnect().catch(() => {});
  });

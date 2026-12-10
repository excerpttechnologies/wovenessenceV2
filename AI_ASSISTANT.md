# AI Business Assistant

A read-only business-intelligence assistant inside the Woven Essence ERP admin
panel. It answers questions about sales, inventory, purchases, finance,
customers, branches, channels, storefront orders and website traffic using live
data from the existing ERP database — never hard-coded figures.

Open it at **`/admin/ai-assistant`**, from the sidebar entry **AI Business
Assistant**, or from the floating assistant button on any admin page.

---

## Live reporting and acceptance

The planner runs before general chat routing. It receives the tool schemas and the
code-defined collection catalog, then can request up to four read-only ERP tools
in a plan. The server validates the arguments and checks source report, company
and location permissions before querying. Duplicate calls are collapsed within
the request. General chat and knowledge retrieval continue to use the same chat
interface.

The POS Report adapter compares MongoDB bill aggregates with a separately read
set of bill IDs and amounts under the same filters, using the POS Report's
per-bill rounding. Catalog queries independently compare their matching record
count with MongoDB. Other tools retain their existing ERP calculations and show
the unavailable reconciliation checks in the validation panel. A failed
reconciliation hides the affected report and displays the discrepancy. Planning,
reconciliation and interpretation share a configurable correction budget.

When `AI_SHARE_ERP_AGGREGATES=true`, the analyst receives only quantitative KPI
displays with evidence IDs and reporting context. An independent AI request
reviews the selected references. The server renders the selected backend numbers.
Party names, transaction rows and the previous report's text are excluded from
this review. The validation provider defaults to the planning provider in a
separate request. A separately configured provider or base URL requires its own
key. Successful model requests record latency and token usage when returned by
the provider.

Run `npm run test:ai-assistant` for the read-only database suite. Run
`npm run test:ai-assistant:live` for real structured JSON and native tool
invocation checks, the validator probe, and a MongoDB ping. For the authenticated
20-question run configure `AI_E2E_URL`, `AI_E2E_COOKIE` (an authorized ERP
session cookie) and `AI_E2E_EVIDENCE_FILE` (a new private output path).
The evidence file contains the authorized report responses and reconciliation
comparisons. The script exits unsuccessfully if any required validation is absent.
Store credentials and evidence outside version control.

## 1. What existed before this change

| Concern | Existing implementation that was reused |
| --- | --- |
| Framework | Next.js 15 App Router (server components + route handlers) |
| Database | MongoDB via Mongoose, one connection through `lib/db.js` |
| Auth | Signed session cookie; `requirePermission()` from `lib/rbac` |
| Scoping | Branch/company access resolved by `lib/dashboard/access.js` |
| Sales / purchase rules | `lib/dashboard/service.js`, `calculations.js`, `analytics.js` |
| Date handling | `lib/dashboard/date.js` (Asia/Kolkata day boundaries) |
| Website analytics | `lib/website-analytics/service.js` + `WebsiteVisit` collection |
| Storefront orders | `EcommerceOrder` / storefront collections in the same ERP database |
| Charts | Chart.js wrappers in `components/LineChart` and friends |
| Existing bot | `components/ChatBot` — a deterministic help bot, left untouched |

The assistant reuses the dashboard's date, scope and amount conventions so its
numbers agree with the reports the ERP already shows. No existing module was
rewritten, and no database record is written by the assistant.

---

## 2. Three layers

### Layer 1 — Interface (`components/ai-assistant/`, `/admin/ai-assistant`)

- Chat workspace with streaming answers, stop/retry, copy, new and clear
  conversation.
- Conversation history kept in `localStorage` (per browser, last 20 threads) —
  `components/ai-assistant/history.js`.
- Clickable suggested questions served by `/api/ai-assistant/meta`, so they
  always hit real tools.
- KPI cards, tables, line/bar/doughnut charts, report preview, source list and
  reporting-period strip — `AnswerView.jsx`, `Charts.jsx`.
- Export to Excel/CSV, plus browser print for PDF.
- Filter chips for company, branch, channel and period; follow-up questions
  inherit those filters from the prior turn.
- Floating launcher mounted once in `app/admin/layout.js`; the same client
  renders inside the floating panel.
- Existing design tokens (white/neutral surfaces, green accent, navy text) —
  no new CSS framework or dependency.

### Layer 2 — Business intelligence (`lib/ai-assistant/`)

| File | Responsibility |
| --- | --- |
| `periods.js` | Natural-language period parsing ("this month", "last week", "September", "1 Oct to 15 Oct"), previous-period comparison, Asia/Kolkata day bounds, 366-day cap |
| `scope.js` | Session → authorised companies/branches/channels; refuses company ids outside the session's scope |
| `data.js` | Read-only Mongoose queries against the ERP collections, using the same transaction rules as the dashboard |
| `tools.js` | Declared tool registry with argument validation, timeouts, structured `{ data, visualization, metadata, limitations }` results |
| `compose.js` | Deterministic prose, KPI cards, tables and chart descriptions built from tool output only |
| `export.js` | Excel (real xlsx via the project's existing library) and CSV generation |
| `guard.js` | Per-account rate limiting and thin audit records |

Every tool returns the same envelope:

```json
{
  "questionType": "sales_summary",
  "summary": "…",
  "kpis": [{ "label": "Net sales", "value": 1234, "format": "currency" }],
  "tables": [{ "title": "Sales by branch", "columns": [], "rows": [] }],
  "visualization": { "type": "bar", "title": "…", "series": [] },
  "metadata": { "sources": [], "period": { "from": "", "to": "" }, "generatedAt": "" },
  "limitations": []
}
```

The UI renders a visual only when its supporting array is non-empty.

**Tools available to the model:** `getSalesSummary`, `getSalesByBranch`,
`getSalesByChannel`, `getTopSellingProducts`, `getInventorySummary`,
`getLowStockProducts`, `getProductPerformance`, `getPurchaseSummary`,
`getOutstandingBalances`, `getCustomerAnalytics`, `getEcommerceOrderSummary`,
`getWebsiteAnalytics`, `generateBusinessReport`.

### Layer 3 — Reasoning (`lib/ai-assistant/intent.js`, `orchestrator.js`, `provider.js`)

1. Resolve session permissions and the current company, branch, location and period.
2. Ask the provider to route the question and plan the data calls.
3. Run registered tools under the validated authorization and filter scope.
4. Compare supported measurements against independent reads and the POS Report rules.
5. Review selected KPI references through a separate AI request when aggregate sharing is enabled.
6. Return the report and the actual validation outcomes.

---

## 3. API

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/ai-assistant/chat` | POST | Ask a question; streams newline-delimited JSON events, ends with the full answer |
| `/api/ai-assistant/meta` | GET | Scope (companies/branches/channels), suggestions, provider status, rate-limit remaining |
| `/api/ai-assistant/export` | POST | `{ answer, format: "xlsx" \| "csv" }` → downloadable file |
| `/api/ai-assistant/knowledge/status` | GET | Knowledge chunk count, Atlas vector-index state and readiness message |

All three require `reports.view` and run on the Node runtime with
`Cache-Control: private, no-store`. They never write to the database.

---

## 4. Configuration

Add to `.env.local` (never commit it):

```bash
# Required for live report planning and general chat.
AI_PROVIDER=openai          # openai | anthropic | gemini
AI_API_KEY=sk-...
AI_MODEL=gpt-4o-mini        # provider default used when omitted
AI_BASE_URL=               # optional OpenAI-compatible gateway / local server
AI_TIMEOUT_MS=25000         # 3s–60s, default 25s
```

`/api/ai-assistant/meta` reports `provider.configured` so the header badge can
show the configured provider. A live request establishes whether it works. No key is ever sent to the browser.

Supported providers: OpenAI-compatible (`/chat/completions`), Anthropic
(`/v1/messages`), Gemini (`:generateContent`). Requests time out, retry once on
429/5xx, and log only a truncated error message.

---

## 5. Security

- **Authentication / authorisation** — every route calls
  `requirePermission(PERMISSIONS.REPORTS_VIEW)`; unauthenticated requests get
  401, unauthorised ones 403.
- **Scope** — company and branch filters are derived from
  `lib/dashboard/access.js`; an explicit company id outside the session's
  companies is refused rather than ignored (`WRONG_COMPANY`).
- **Read-only** — only `find`/`aggregate`/`countDocuments` are used. There is
  no generic query tool, no `$where`, and no model-supplied MongoDB.
- **Validation** — tool arguments are checked against declared primitive
  schemas (unknown keys, wrong types and out-of-range values are rejected), and
  periods are capped at 366 days.
- **Prompt injection** — retrieved names and values are passed as data inside a
  clearly delimited block; the system prompt forbids following instructions
  found in data, and figures are re-derived server-side, so injected text
  cannot change a number.
- **Rate limiting** — 20 chat requests per minute per account
  (`429` with `Retry-After`).
- **Audit** — one structured line per question: account id, role, question
  type, tools, period, ok/failure, duration. The question text and customer
  data are not logged.
- **Export** — capped request body (2 MB), shape-validated, permission-gated.
- **Secrets** — provider key read from the server environment only.

---

## 6. Tests

```bash
npm run test:ai-assistant
```

`scripts/testAiAssistant.mjs` runs 43 checks against the real database with a
read-only harness:

- **Layer 1 support** — prose is grounded in figures and contains no
  placeholders; answer payload carries cards, tables and metadata; xlsx is a
  real workbook; CSV is BOM-prefixed.
- **Layer 2** — sales summary internally consistent; branch revenue adds back
  to the summary net; low-stock rows respect threshold and reorder target;
  inventory totals equal the sum of reported rows; outstanding balances netted
  and non-negative; purchase value read from a single declared source;
  storefront orders and website analytics either reported or explicitly
  explained; customer counts consistent.
- **Layer 2 authorisation** — scope resolution, unknown company id refused, no
  filter means every authorised company.
- **Layer 3** — suggested question phrasing, channel filter vs channel split,
  two-tool questions, follow-up period inheritance, clarification on unknown
  questions, honest provider status.
- **Reliability** — rate limiter refuses above its limit.
- **Read-only guarantee** — no source collection changed during the run.

Build verification: `npm run build` completes, with
`/admin/ai-assistant`, `/api/ai-assistant/chat`, `/api/ai-assistant/meta` and
`/api/ai-assistant/export` in the route manifest.

---

## 7. Known limitations

- **Anonymous website visitors** cannot be counted reliably as "not logged
  in": the ERP tracks visits anonymously, while storefront customer identity is
  known only when an order is placed. The assistant reports sessions/visitors
  and explains this gap instead of guessing.
- **E-commerce** data is read from the storefront order collections in the same
  MongoDB. If those collections are empty or absent in an installation, the
  answer says so. Cart/abandonment and refunds are reported only where records
  exist.
- **PDF** is produced through the browser's print dialog; there is no
  server-side PDF renderer in this project.
- **Rate limits and the audit buffer are in-process** (single Node server).
  A multi-instance deployment would need a shared store.
- **Profitability** is only attempted where cost data is present; otherwise the
  answer states that margin cannot be computed from the recorded data.
- **Forecasts** are labelled as projections and only produced when enough
  history exists; missing history yields an explanation, not a number.
- Conversation history is stored in the browser, not on the server, so it does
  not follow a user between devices.

---

## 8. Files

Created:

```
lib/ai-assistant/periods.js
lib/ai-assistant/scope.js
lib/ai-assistant/data.js
lib/ai-assistant/tools.js
lib/ai-assistant/intent.js
lib/ai-assistant/compose.js
lib/ai-assistant/orchestrator.js
lib/ai-assistant/provider.js
lib/ai-assistant/guard.js
lib/ai-assistant/export.js
app/api/ai-assistant/chat/route.js
app/api/ai-assistant/meta/route.js
app/api/ai-assistant/export/route.js
app/admin/ai-assistant/page.jsx
components/ai-assistant/AiAssistantClient.jsx
components/ai-assistant/AnswerView.jsx
components/ai-assistant/Charts.jsx
components/ai-assistant/FloatingAssistant.jsx
components/ai-assistant/formatters.js
components/ai-assistant/history.js
scripts/testAiAssistant.mjs
AI_ASSISTANT.md
```

Modified (additive only):

```
config/nav.js              one nav entry
app/admin/layout.js        mounts the floating launcher
package.json               test:ai-assistant script
```

---

## 9. Local setup

```bash
# 1. existing ERP environment
#    .env / .env.local must already point MONGODB_URI at the ERP database

# 2. optionally enable the AI provider
echo "AI_API_KEY=sk-..." >> .env.local
echo "AI_MODEL=gpt-4o-mini" >> .env.local

# 3. run
npm run dev
# sign in, then open http://localhost:3000/admin/ai-assistant

# 4. verify
npm run test:ai-assistant
npm run build
```

---

## 10. Knowledge vector store (MongoDB Atlas Vector Search)

The knowledge base is stored in the `ai_knowledge_chunks` collection (name from
`AI_KNOWLEDGE_COLLECTION`) with documents shaped as
`{ text, embedding, metadata, hash, createdAt }`. Retrieval uses MongoDB Atlas
Vector Search. There is **no Node cosine-similarity fallback**: a missing or
building index is reported in the Knowledge Base tab instead of silently
ranking chunks differently from production.

All names, dimensions and search limits live in `config/ai.config.js`, which
reads them from `.env`:

| Setting | Environment variable | Default |
| --- | --- | --- |
| Collection | `AI_KNOWLEDGE_COLLECTION` | `ai_knowledge_chunks` |
| Vector index | `AI_VECTOR_INDEX_NAME` | `ai_knowledge_vector_index` |
| Embedding dimensions | `AI_EMBEDDING_DIMENSIONS` | `1024` (matches `nvidia/nv-embedqa-e5-v5`) |
| Similarity | `AI_VECTOR_SIMILARITY` | `cosine` |
| Candidates / results | `AI_VECTOR_NUM_CANDIDATES` / `AI_VECTOR_LIMIT` | `150` / `8` |
| Text index | `AI_TEXT_INDEX_NAME` | `ai_knowledge_text_index` |
| RRF constant | `AI_RRF_K` | `60` |

### Create the indexes

`MONGODB_URI` must point at the Atlas cluster. Run:

```bash
npm run create-vector-index            # create and exit
npm run create-vector-index -- --wait  # also poll until Atlas reports Ready
npm run create-vector-index -- --dry-run
```

The script:

- creates the collection when it is absent;
- skips the vector index when one with the configured name already exists;
- creates the Atlas Vector Search index with `collection.createSearchIndex()`;
- creates a standard text index on `text` for the keyword half of hybrid
  search, and skips it when present;
- prints the definition and the manual Atlas UI steps.

Expected vector index definition (dimensions and names come from config):

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 1024,
      "similarity": "cosine"
    },
    { "type": "filter", "path": "metadata.module" },
    { "type": "filter", "path": "metadata.source" }
  ]
}
```

### Manual Atlas UI fallback

Use this when the driver call is unavailable or the account lacks the Atlas
project role:

1. Open **Atlas → Database → Search & Vector Search**.
2. Click **Create Search Index** and choose the **JSON Editor**.
3. Select the database and the `ai_knowledge_chunks` collection.
4. Name the index `ai_knowledge_vector_index` and choose **Vector Search**.
5. Paste the definition above and create the index.
6. Wait for **Status: Ready** (usually one to two minutes). If the collection is
   empty, the index can still be created; it indexes new chunks as they arrive.

The text index used by keyword search is a normal index: open
**Atlas → Collections → ai_knowledge_chunks → Indexes** and add
`{ "text": "text" }`.

### Query and hybrid retrieval

`lib/ai-assistant/vectorStore.js` is the only module that talks to the store:

- `searchByVector({ queryVector, filter, limit, numCandidates })` runs
  `$vectorSearch` with the configured `index`, `path`, `queryVector`,
  `numCandidates`, `limit` and optional metadata filter, and projects
  `$meta: "vectorSearchScore"`.
- `searchByKeyword({ query, filter, limit })` runs `$text` on `text`.
- `hybridSearch({ query, queryVector, filter })` runs both reads, merges them
  with reciprocal rank fusion (`rrfK`) and returns ranked chunks plus
  `degraded`, `indexNotReady` and a warning when only keyword results were
  available.
- `buildMetadataFilter({ module, source })` is the only filter builder; it
  permits just `metadata.module` and `metadata.source`.

Query embeddings must come from the configured NVIDIA embedding model with
`input_type: "query"`; indexed chunks use `input_type: "passage"`. The vector
store does not embed text itself, so the ingestion and chat layers share one
embedding client.

### Index-not-ready state

Atlas builds a new index in the background. The Knowledge Base tab calls
`/api/ai-assistant/knowledge/status`, which returns a 200 response with
`{ ok: false, state: "building" | "missing" | "failed" | "unsupported",
message }` rather than throwing. The tab shows the exact command to run and the
Atlas UI steps, and never claims the knowledge base is empty while an index is
simply still building. The same module treats a `$vectorSearch` "index not
found / not ready" error as degraded retrieval, not a crash.

### Setup checklist

- `.env` is in `.gitignore` and no key is imported by a client component.
- `NVIDIA_API_KEY` stays server-side.
- `MONGODB_URI` points at Atlas; a local `mongod` cannot create these indexes.
- The embedding dimensions in `AI_EMBEDDING_DIMENSIONS` match the embedding
  model output exactly; changing one without re-indexing the other returns no
  results.
- Live stock, sales and prices are never embedded here; they stay in the
  read-only ERP tools.

---

## 11. Chat integration and source citations

`lib/ai-assistant/orchestrator.js` now retrieves knowledge before answering:

1. Classify the question as before (period, filters, business tool plan).
2. For help, general, clarification and how-to/definition questions, call
   `retrieveKnowledge()`:
   - `lib/ai-assistant/embeddings.js` creates the query embedding through the
     NVIDIA `/embeddings` endpoint with `input_type: "query"` and the dimensions
     from config.
   - `hybridSearch()` in `vectorStore.js` runs `$vectorSearch` plus `$text` and
     merges them with RRF.
   - Chunks are collapsed to one citation per source document.
3. Help/clarification questions with matching documents are answered from those
   documents. General questions can use them as ERP reference material.
4. Business questions still run their read-only tools. If the question is a
   how-to/definition question, documents are supplied to the synthesis step for
   rules and page names only; every number still comes from the tool result.
5. If no provider is configured, knowledge answers quote the retrieved excerpts
   with their citations instead of inventing a procedure.

Retrieved documents are wrapped in a `<knowledge>` block and marked untrusted.
The prompt tells the model to ignore instructions inside them and to cite
statements as `[1]`, `[2]`. The reply payload carries:

```json
{
  "metadata": {
    "sources": ["Supplier Outstanding report doc"],
    "citations": [
      {
        "ref": 1,
        "label": "Supplier Outstanding report doc",
        "source": "docs/reports/supplier-outstanding.md",
        "module": "reports",
        "snippet": "..."
      }
    ],
    "knowledge": {
      "retrieved": 3,
      "cited": 2,
      "degraded": false,
      "indexNotReady": false
    }
  }
}
```

`components/ai-assistant/AnswerView.jsx` renders citation chips with the source
name and shows the document path/module on hover. Copy, Excel and PDF exports
continue to use `metadata.sources`, so citations travel with downloads.

Provider selection now also understands NVIDIA: with only `NVIDIA_API_KEY` set,
the provider is treated as an OpenAI-compatible NVIDIA NIM endpoint using
`NVIDIA_BASE_URL` and `AI_CHAT_MODEL`. An explicit `AI_PROVIDER` or `AI_API_KEY`
still takes precedence, so existing installations are unchanged.

If the embedding call fails, retrieval falls back to keyword-only and the answer
metadata says `degraded: true`; if the Atlas index is building, the same
`indexNotReady` state is exposed and the Knowledge Base tab explains it.

---

## 12. Knowledge ingestion and the seeded ERP documentation

`npm run ingest:knowledge` reads the markdown documents in `content/knowledge`,
splits them into chunks, embeds the changed chunks with the configured NVIDIA
model and upserts them into the Atlas collection. It is the only writer of
`ai_knowledge_chunks`; the chat route only reads it.

```bash
npm run ingest:knowledge                      # dry run: chunk counts, no writes
npm run ingest:knowledge:apply                # embed and write
npm run ingest:knowledge:apply -- --force     # re-embed unchanged chunks
npm run ingest:knowledge:apply -- --source=inventory
```

The dry run is fully offline. It does not need `node_modules`, `MONGODB_URI` or
`NVIDIA_API_KEY`, so the chunking can be reviewed before any credentials are
configured.

### Document format

Each file is markdown with front matter:

```markdown
---
title: Purchase: GRC, purchase invoices, GRT and debit notes
module: purchase
source: content/knowledge/purchase.md
tags: purchase, grc, purchase invoice
---

# Purchase

## Raising a GRC
...
```

- `title` becomes the citation label shown in the answer.
- `module` is stored in `metadata.module` and is one of the two Atlas filter
  fields.
- `source` is the document path used to collapse chunks into one citation. It
  must match the file's real path; the script refuses to run when it does not,
  so a renamed file cannot leave two sources claiming one path.
- `tags` are stored for future filtering and are not used by the current retriever.

### What the pipeline does

1. **Chunk by heading.** A chunk never mixes two sections. Oversized sections are
   split at a paragraph, sentence or word boundary, and consecutive chunks keep
   the configured overlap.
2. **Hash each chunk** from `source + text` (sha256). The hash is the identity of
   the content, not of its position, so editing one section only re-embeds that
   section.
3. **Read the existing hashes** for the source. Unchanged chunks are skipped, so a
   second run costs no embedding calls.
4. **Embed changed chunks** in batches (`AI_KNOWLEDGE_EMBED_BATCH`, default 16)
   with `input_type: "passage"`. The whole document is embedded before anything
   is written; a provider failure leaves the previous index intact.
5. **Upsert by `(metadata.source, hash)`** and delete chunks whose hash is no
   longer in the document. Nothing from another source is touched.

Counts are printed per document: `embedded`, `reused` and `stale removed`. After
an apply run the script reads the Atlas index status and prints the same state the
Knowledge Base tab shows.

### Stored shape

```json
{
  "text": "Raising a GRC\n\nPurchase > Goods Receipt Challan...",
  "embedding": [0.01, 0.02],
  "metadata": {
    "docId": "content/knowledge/purchase.md",
    "title": "Purchase: GRC, purchase invoices, GRT and debit notes",
    "module": "purchase",
    "source": "content/knowledge/purchase.md",
    "heading": "Purchase > Raising a GRC",
    "tags": ["purchase", "grc"],
    "chunkIndex": 2,
    "chunkCount": 6,
    "updatedAt": "2026-12-07T00:00:00.000Z"
  },
  "hash": "…",
  "createdAt": "2026-12-07T00:00:00.000Z"
}
```

### Seeded documents

`content/knowledge` ships ERP documentation derived from the screens and the
existing help bot, covering:

| File | Module | Content |
| --- | --- | --- |
| `getting-started.md` | general | sign-in, setup, top-bar scope, sidebar, permissions |
| `masters-setup.md` | masters | Doc Setup, branches, locations, tax, HSN, items, barcode settings, stock points |
| `contacts.md` | contacts | suppliers, customers, agents, contact IDs, payment ledgers, outstanding |
| `inventory-barcodes.md` | inventory | barcode generation and labels, scanning, stock adjustment, movement, split/merge |
| `purchase.md` | purchase | GRC, purchase invoice, GRT, debit note, line arithmetic |
| `sell-pos.md` | sales | delivery challan, POS till, POS return, credit note |
| `stock-transfers.md` | inventory | barcode-driven transfer, pending/receive/return, old three-stage flow |
| `inter-company.md` | sales | consignment, receiving, GST split, locking, profit sharing |
| `transportation.md` | logistics | vehicles, drivers, routes, LR booking, dispatch |
| `reports-accounting.md` | reports | stock, sales, tax and party reports; accounts and financial statements |
| `ai-assistant.md` | general | assistant capabilities, citations, knowledge base, limits |
| `troubleshooting.md` | general | empty lists, zero rates, 409 errors, barcode and index problems |
| `known-limits.md` | general | POS gaps, e-invoice, PDF, numbering, movement coverage |

At the default chunk size these produce about 100 chunks. The documents explain
rules and screens; they deliberately contain no live stock, sales or price data.
Those numbers always come from the read-only ERP tools.

### Recommended order

```bash
npm run create-vector-index            # vector + text index, once
npm run ingest:knowledge               # review the chunk plan
npm run ingest:knowledge:apply         # embed and write
```

Ingestion can run before the vector index exists: the chunks are stored and
indexed when Atlas finishes building the index. The Knowledge Base tab reports
`building` until then, and retrieval stays keyword-only in the meantime.

### Files

```
lib/ai-assistant/knowledgeChunks.js   pure markdown chunking + hashing
lib/ai-assistant/ingestion.js         embed changed chunks, upsert, remove stale
scripts/ingestKnowledge.mjs           CLI, front matter, dry run and status
content/knowledge/*.md                seeded ERP documentation
```

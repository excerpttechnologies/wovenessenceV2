---
title: Using the AI Business Assistant and its knowledge base
module: general
source: content/knowledge/ai-assistant.md
tags: ai, assistant, intelligence, knowledge base, citation, document, embedding, vector, help
---

# AI Business Assistant

## What it is

Open **AI Intelligence** in the sidebar or `/admin/ai-assistant`. The assistant
answers two kinds of question:

- **Business data questions** - sales, inventory, purchases, outstanding
  balances, customers, branches, channels, storefront orders and website
  analytics. These run read-only ERP tools against the live database, so the
  figures are current and scoped to the signed-in account.
- **ERP how-to and definition questions** - how a module works, what a document
  means, why a screen behaves a certain way. These use the knowledge base of ERP
  documents, with numbered citations to the source document.

The assistant never writes to the database. It cannot create, edit or delete an
item, document, order or ledger entry.

## Asking a question

Type in the composer, or use a suggested question. Follow-up questions such as
"what about last month?" inherit the period and filters of the previous turn when
they are clearly a continuation.

Every answer may include:

- a written explanation;
- KPI cards and tables;
- a chart when the supporting series is non-empty;
- a reporting-period strip;
- a **Sources** list, with citation chips such as `[1]` on document-backed
  statements.

Clicking a citation shows the source document name, its path and its module. Copy,
Excel and PDF exports carry the source list with the answer.

## Knowledge base tab

The **Knowledge Base** tab shows the state of the document store:

- whether the Atlas vector index is **ready**, **building**, **missing**,
  **failed** or unsupported by the deployment;
- the number of indexed chunks;
- the embedding dimensions, similarity, vector index name and text index name;
- the exact command to create the indexes when they are absent.

A building index is not an error. Atlas usually needs one to two minutes after a
new index is created. The tab says so and the assistant keeps working from the
keyword half of hybrid search until the vector half is available.

## How retrieval works

1. The question is embedded with the configured NVIDIA embedding model using
   `input_type: "query"`.
2. MongoDB Atlas Vector Search returns the nearest chunks with `$vectorSearch`.
3. A standard MongoDB text index returns keyword matches with `$text`.
4. The two ranked lists are merged with reciprocal rank fusion.
5. Chunks from the same source document are collapsed to one citation.

Atlas Vector Search is required for the vector half. There is no in-Node
cosine-similarity fallback. If the embedding call fails, retrieval degrades to
keyword-only and the answer metadata reports `degraded: true`; it does not
pretend to have used vectors.

## Managing documents

Documents are markdown files under `content/knowledge`, with front matter for
`title`, `module`, `source` and `tags`. To index them:

```bash
npm run ingest:knowledge               # dry run: chunk counts, no writes
npm run ingest:knowledge:apply         # embed and write to ai_knowledge_chunks
npm run create-vector-index             # create the Atlas indexes once
```

Ingestion is idempotent. Each chunk is hashed from its source and text, so a
re-run only embeds chunks that changed and deletes chunks that no longer exist in
the document. The chunk document shape is:

```json
{
  "text": "...",
  "embedding": [0.01, 0.02],
  "metadata": {
    "title": "Purchase: GRC, purchase invoices, GRT and debit notes",
    "module": "purchase",
    "source": "content/knowledge/purchase.md",
    "heading": "Raising a GRC",
    "tags": ["purchase", "grc"],
    "chunkIndex": 2,
    "chunkCount": 6
  },
  "hash": "sha256...",
  "createdAt": "2026-12-07T00:00:00.000Z"
}
```

Live stock, sales and prices are never embedded. A document may explain how a
report works, but the number in an answer always comes from the read-only ERP
tools.

## When the assistant cannot answer

- If no document matches, the assistant says the ERP knowledge base has no
  matching entry and suggests adding the document and re-indexing.
- If the knowledge index is missing or failed, the Knowledge Base tab explains
  how to create it.
- If no AI provider key is configured, the assistant still answers business
  questions from the deterministic layer, but knowledge questions are limited to
  quoting retrieved excerpts rather than writing an explanation. The header badge
  shows whether AI reasoning is configured.

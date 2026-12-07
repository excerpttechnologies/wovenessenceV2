'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatCount, formatDateTime } from './formatters';

/* Knowledge Base tab.

   This screen reads the Atlas index health, not the chunk contents. A newly
   created vector index is not queryable for a minute or two, so that state is
   shown as an amber explanation with the exact next step - never as an empty
   result or an unhandled error. The index and collection names come from the
   API, which reads config/ai.config.js. */

const STATE_TONE = {
  ready: {
    wrap: 'border-[#bfe3cd] bg-[#f1faf5]',
    dot: 'bg-brand',
    label: 'Ready',
    text: 'text-[#175c3a]',
  },
  building: {
    wrap: 'border-[#f0d9a8] bg-[#fdf8ec]',
    dot: 'bg-[#c69214]',
    label: 'Building',
    text: 'text-[#7a5710]',
  },
  failed: {
    wrap: 'border-[#f3c9c5] bg-[#fdf1f0]',
    dot: 'bg-danger',
    label: 'Failed',
    text: 'text-[#a12a22]',
  },
  unsupported: {
    wrap: 'border-[#f3c9c5] bg-[#fdf1f0]',
    dot: 'bg-danger',
    label: 'Unavailable',
    text: 'text-[#a12a22]',
  },
  error: {
    wrap: 'border-[#f3c9c5] bg-[#fdf1f0]',
    dot: 'bg-danger',
    label: 'Unavailable',
    text: 'text-[#a12a22]',
  },
  missing: {
    wrap: 'border-line bg-[#f7faf8]',
    dot: 'bg-inkmuted',
    label: 'Not created',
    text: 'text-cell',
  },
};

function toneFor(state) {
  return STATE_TONE[state] || STATE_TONE.missing;
}

function Stat({ label, value, detail = '' }) {
  return (
    <div className="rounded-xl border border-line bg-white px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-inkmuted">{label}</p>
      <p className="mt-1 truncate text-[15px] font-bold text-ink" title={String(value)}>{value}</p>
      {detail && <p className="mt-0.5 truncate text-[10.5px] text-inkmuted" title={detail}>{detail}</p>}
    </div>
  );
}

export default function KnowledgeBasePanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/ai-assistant/knowledge/status', { cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok && !payload.state) {
        throw new Error(payload.error || 'Could not read the knowledge index status.');
      }
      setData(payload);
    } catch (err) {
      setError(err.message || 'Could not read the knowledge index status.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading && !data) {
    return (
      <div className="flex min-h-[180px] items-center justify-center gap-2 rounded-xl border border-line bg-white text-[12.5px] text-inkmuted">
        <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand/30 border-t-brand" aria-hidden="true" />
        Checking the knowledge index...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-3 rounded-xl border border-[#f3c9c5] bg-[#fdf1f0] px-4 py-3 text-[12.5px] text-[#a12a22]">
        <p className="font-semibold">The knowledge index status is unavailable.</p>
        <p>{error}</p>
        <button
          type="button"
          onClick={load}
          className="rounded-md border border-[#e3a7a1] bg-white px-2.5 py-1 text-[11px] font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  const state = data?.state || 'missing';
  const tone = toneFor(state);
  const vector = data?.vector || {};
  const keyword = data?.keyword || {};
  const ready = state === 'ready';
  const building = state === 'building';

  return (
    <div className="space-y-3">
      <div className={'rounded-xl border px-4 py-3 ' + tone.wrap}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2">
            <span className={'mt-1.5 h-2 w-2 shrink-0 rounded-full ' + tone.dot} aria-hidden="true" />
            <div className="min-w-0">
              <p className={'text-[13px] font-bold ' + tone.text}>
                Knowledge vector index: {tone.label}
              </p>
              <p className={'mt-0.5 text-[12px] leading-relaxed ' + tone.text}>
                {data?.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="shrink-0 rounded-md border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-cell hover:border-brand hover:text-brand disabled:opacity-60"
          >
            {loading ? 'Checking...' : 'Refresh status'}
          </button>
        </div>
        {data?.checkedAt && (
          <p className="mt-2 pl-4 text-[10.5px] text-inkmuted">
            Last checked {formatDateTime(data.checkedAt)} (Asia/Kolkata)
          </p>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Chunks indexed" value={formatCount(data?.chunks || 0)} detail={vector.collection || ''} />
        <Stat
          label="Embedding dimensions"
          value={vector.dimensions ? `${vector.dimensions}` : '-'}
          detail={vector.similarity ? `${vector.similarity} similarity` : ''}
        />
        <Stat
          label="Vector index"
          value={vector.indexName || '-'}
          detail={vector.rawStatus ? `Atlas status: ${vector.rawStatus}` : 'Not reported by Atlas yet'}
        />
        <Stat
          label="Keyword (text) index"
          value={keyword.ready ? 'Ready' : 'Missing'}
          detail={keyword.indexName || ''}
        />
      </div>

      {!ready && (
        <div className="rounded-xl border border-line bg-white px-4 py-3 text-[12px] text-cell">
          <p className="text-[12.5px] font-bold text-ink">
            {building ? 'The index is building - no action needed' : 'Create the Atlas indexes'}
          </p>
          <p className="mt-1 leading-relaxed">
            Run this once from the project root, using the same MONGODB_URI as the ERP:
          </p>
          <code className="mt-2 block overflow-x-auto rounded-lg bg-[#0f172a] px-3 py-2 text-[11.5px] text-[#d7e7df]">
            npm run create-vector-index
          </code>
          <p className="mt-1 text-[10.5px] text-inkmuted">
            Add <code>-- --wait</code> to poll until Atlas reports Ready.
          </p>

          <p className="mt-3 font-semibold text-ink">Or create it in the Atlas UI</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 leading-relaxed">
            <li>Open Atlas &gt; Database &gt; Search &amp; Vector Search.</li>
            <li>Click Create Search Index and choose the JSON editor.</li>
            <li>
              Choose <span className="font-semibold">{vector.collection || 'the knowledge collection'}</span>,
              name the index <span className="font-semibold">{vector.indexName || 'as configured'}</span>,
              and use the Vector Search type.
            </li>
            <li>
              Index <span className="font-semibold">{vector.embeddingPath || 'embedding'}</span> with{' '}
              <span className="font-semibold">{vector.dimensions || '-'}</span> dimensions and{' '}
              <span className="font-semibold">{vector.similarity || 'cosine'}</span> similarity, and add filter
              fields for <span className="font-semibold">{(vector.filterPaths || []).join(', ') || 'the metadata fields'}</span>.
            </li>
          </ol>
        </div>
      )}

      <p className="px-1 text-[10.5px] leading-snug text-inkmuted">
        Retrieval runs on MongoDB Atlas Vector Search only. If the index is missing or building, the assistant
        says so instead of falling back to a different ranking method in Node. Live stock, sales and prices are
        never stored here; they are read through the read-only ERP tools.
      </p>
    </div>
  );
}

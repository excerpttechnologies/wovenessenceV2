import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { escapeRegex } from '@/lib/validate';

const DEFAULT_FIELDS = ['barcodeNo', 'barcodeGenerated'];
const IN_CHUNK_SIZE = 2000;
const CHUNK_CONCURRENCY = 4;
const REGEX_FALLBACK_LIMIT = 100;

const globalState = globalThis;

/**
 * Ensure BarcodeLabel indexes exist once per Node process so bulk `$in`
 * barcode lookups use B-tree indexes instead of scanning 38k+ documents.
 */
export async function ensureBarcodeIndexes() {
  if (!globalState._orbitBarcodeIndexesPromise) {
    globalState._orbitBarcodeIndexesPromise = BarcodeLabel.createIndexes().catch((err) => {
      globalState._orbitBarcodeIndexesPromise = null;
      throw err;
    });
  }
  return globalState._orbitBarcodeIndexesPromise;
}

export function barcodeBusinessScope(businessId) {
  if (!businessId) return {};
  const b = String(businessId);
  return {
    $or: [
      { businessId: b },
      { businessId: '' },
      { businessId: { $exists: false } },
    ],
  };
}

export function challanSourceFilter({ businessId, locationId, stockPoint }) {
  return {
    $expr: { $and: [
      { $eq: [{ $toString: { $ifNull: ['$currentBusinessId', '$businessId'] } }, String(businessId)] },
      { $eq: [{ $toString: { $ifNull: ['$currentLocationId', '$locationId'] } }, String(locationId)] },
      ...(stockPoint ? [{ $in: [{ $toString: '$currentStockPointId' }, [null, stockPoint]] }] : []),
    ] },
  };
}

function addMatchesToMap(docs, fields, byKey, seenIds) {
  for (const row of docs) {
    const id = String(row._id);
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const rowKeys = new Set();
    for (const field of fields) {
      const val = String(row?.[field] ?? '').trim().toLowerCase();
      if (val) rowKeys.add(val);
    }
    for (const k of rowKeys) {
      let list = byKey.get(k);
      if (!list) {
        list = [];
        byKey.set(k, list);
      }
      list.push(row);
    }
  }
}

/**
 * Fetch BarcodeLabel rows matching a list of barcode strings under a status
 * filter in parallel indexed `$in` chunks (with a bounded fallback for
 * mixed-case or whitespace-padded values), grouped by lowercase trimmed barcode
 * and sorted by `createdAt` ascending (FIFO).
 */
async function batchFindBarcodesByStatus({
  codes,
  businessId = null,
  fields = DEFAULT_FIELDS,
  projection = null,
  statusFilter = { status: BARCODE_STATUS.IN_STOCK },
} = {}) {
  await ensureBarcodeIndexes();

  const byKey = new Map();
  const seenIds = new Set();
  const targetByLower = new Map();

  for (const raw of Array.isArray(codes) ? codes : []) {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (!targetByLower.has(lower)) targetByLower.set(lower, trimmed);
  }

  if (targetByLower.size === 0) return byKey;

  const variants = new Set();
  for (const trimmed of targetByLower.values()) {
    variants.add(trimmed);
    const upper = trimmed.toUpperCase();
    const lower = trimmed.toLowerCase();
    if (upper !== trimmed) variants.add(upper);
    if (lower !== trimmed) variants.add(lower);
  }

  const scope = barcodeBusinessScope(businessId);
  const findOpts = projection ? { projection } : {};
  const allVariants = [...variants];
  const chunks = [];
  for (let i = 0; i < allVariants.length; i += IN_CHUNK_SIZE) {
    chunks.push(allVariants.slice(i, i + IN_CHUNK_SIZE));
  }

  for (let i = 0; i < chunks.length; i += CHUNK_CONCURRENCY) {
    const batch = chunks.slice(i, i + CHUNK_CONCURRENCY);
    const results = await Promise.all(
      batch.flatMap((chunk) =>
        fields.map((field) =>
          BarcodeLabel.collection
            .find({ [field]: { $in: chunk }, ...statusFilter, ...scope }, findOpts)
            .toArray(),
        ),
      ),
    );
    for (const docs of results) {
      addMatchesToMap(docs, fields, byKey, seenIds);
    }
  }

  // Fallback for mixed-case or DB values carrying leading/trailing whitespace
  const missingLower = [];
  for (const lower of targetByLower.keys()) {
    if (!byKey.has(lower)) missingLower.push(lower);
  }

  if (missingLower.length > 0 && missingLower.length <= REGEX_FALLBACK_LIMIT) {
    const regexes = missingLower.map(
      (k) => new RegExp('^\\s*' + escapeRegex(targetByLower.get(k)) + '\\s*$', 'i'),
    );
    const fallbackDocs = await BarcodeLabel.collection
      .find(
        {
          $and: [
            { $or: fields.map((f) => ({ [f]: { $in: regexes } })) },
            statusFilter,
            scope,
          ],
        },
        findOpts,
      )
      .toArray();
    addMatchesToMap(fallbackDocs, fields, byKey, seenIds);
  } else if (missingLower.length > REGEX_FALLBACK_LIMIT) {
    // Bound worst-case unmatched lookups to a single projected scan
    // instead of thousands of per-barcode regex comparisons.
    const missingSet = new Set(missingLower);
    const allMatching = await BarcodeLabel.collection
      .find({ ...statusFilter, ...scope }, findOpts)
      .toArray();
    const matched = [];
    for (const row of allMatching) {
      if (seenIds.has(String(row._id))) continue;
      const hits = fields.some((f) => missingSet.has(String(row?.[f] ?? '').trim().toLowerCase()));
      if (hits) matched.push(row);
    }
    addMatchesToMap(matched, fields, byKey, seenIds);
  }

  const timeOf = (r) => (r?.createdAt ? new Date(r.createdAt).getTime() : 0);
  for (const list of byKey.values()) {
    if (list.length > 1) list.sort((a, b) => timeOf(a) - timeOf(b));
  }

  return byKey;
}

/**
 * Fetch all IN_STOCK BarcodeLabel rows matching a list of barcode strings.
 */
export async function batchFindInStockBarcodes(options = {}) {
  return batchFindBarcodesByStatus({
    ...options,
    statusFilter: { status: BARCODE_STATUS.IN_STOCK },
  });
}

/**
 * Fetch non-IN_STOCK BarcodeLabel rows (e.g. IN_TRANSIT, SOLD) for diagnostic
 * reporting when an import barcode has no IN_STOCK balance at the source.
 */
export async function batchFindNonStockBarcodes(options = {}) {
  return batchFindBarcodesByStatus({
    ...options,
    statusFilter: { status: { $ne: BARCODE_STATUS.IN_STOCK } },
  });
}

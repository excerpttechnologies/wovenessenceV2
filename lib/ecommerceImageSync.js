import fs from 'fs/promises';
import path from 'path';
import { isValidObjectId, Types } from 'mongoose';
import { imageUrl, erpImageForBarcode } from '@/lib/inventory';
import { getLocalFallbackImageUrl } from '@/lib/imageUrl';
import { storedImageRef } from '@/lib/barcodeImage';
import { mimeForStoredName, resolveStored } from '@/lib/uploads';
import { triggerStorefrontRevalidation } from '@/lib/storefrontRevalidate';
import { escapeRegex } from '@/lib/validate';

const ECOMM_COLLECTION = 'ecommerceproduct';
const BARCODE_COLLECTION = 'barcodeLabel';
const PRODUCT_IMAGE_COLLECTION = 'productimage';
const DEFAULT_PROBE_TIMEOUT_MS = 4500;
const REMOTE_PROBE_TTL_MS = 5 * 60 * 1000;

const remoteProbeCache = new Map();

const idMatch = (id) => (
  isValidObjectId(String(id || ''))
    ? { $in: [String(id), new Types.ObjectId(String(id))] }
    : String(id || '')
);

const firstNonEmptyString = (values) => {
  for (const val of values) {
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (val && typeof val === 'object') {
      const nested = val.url || val.imageUrl || val.src || val.path || '';
      if (typeof nested === 'string' && nested.trim()) return nested.trim();
    }
  }
  return '';
};

const isImageMime = (contentType) => {
  const bare = String(contentType || '').toLowerCase().split(';')[0].trim();
  return !bare || bare.startsWith('image/') || bare === 'application/octet-stream';
};

async function probeRemoteUrl(url, fetchImpl = fetch, timeoutMs = DEFAULT_PROBE_TIMEOUT_MS) {
  const cached = remoteProbeCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.result;

  const attempt = async (method, headers = {}) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetchImpl(url, { method, headers, redirect: 'follow', signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  let result;
  try {
    let res = await attempt('HEAD');
    if (res.status === 405 || res.status === 403 || res.status === 501) {
      res = await attempt('GET', { Range: 'bytes=0-0' });
    }
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && isImageMime(contentType)) {
      result = { valid: true, status: res.status, reason: '' };
    } else if (res.status === 404 || res.status === 410 || (res.ok && !isImageMime(contentType))) {
      result = {
        valid: false,
        definitive: true,
        status: res.status,
        reason: res.ok ? `Unexpected content-type: ${contentType}` : `HTTP ${res.status}`,
      };
    } else {
      result = {
        valid: false,
        definitive: res.status >= 400 && res.status < 500,
        status: res.status,
        reason: `HTTP ${res.status}`,
      };
    }
  } catch (err) {
    result = {
      valid: false,
      definitive: false,
      status: 0,
      reason: String(err?.message || 'Image probe failed'),
    };
  }

  remoteProbeCache.set(url, { result, expiresAt: Date.now() + REMOTE_PROBE_TTL_MS });
  return result;
}

export function clearImageProbeCache() {
  remoteProbeCache.clear();
}

/**
 * Validates that an image URL or stored ERP path actually resolves to a readable image.
 * Local `/api/files/...` paths are verified on disk without HTTP round-trips.
 */
export async function verifyImageResource(rawUrl, options = {}) {
  const candidate = String(rawUrl || '').trim();
  if (!candidate || /^data:image\/[^;]+;base64,$/i.test(candidate)) {
    return { valid: false, status: 'missing', url: '', reason: 'No image URL provided' };
  }

  const normalized = imageUrl(candidate) || candidate;

  /* Check ERP local upload file directly via storedImageRef + uploads root */
  const ref = storedImageRef(normalized);
  if (ref) {
    const abs = resolveStored(ref.segments);
    if (!abs) {
      return { valid: false, status: 'broken', url: normalized, reason: 'Invalid stored file path' };
    }
    try {
      const stat = await fs.stat(abs);
      if (!stat.isFile() || stat.size <= 0) {
        return { valid: false, status: 'broken', url: normalized, reason: 'Stored image file is empty' };
      }
      const mime = mimeForStoredName(abs);
      if (!mime.startsWith('image/')) {
        return { valid: false, status: 'broken', url: normalized, reason: `Stored file is not an image (${mime})` };
      }
      return { valid: true, status: 'valid', url: normalized, reason: '' };
    } catch {
      return { valid: false, status: 'broken', url: normalized, reason: 'Stored image file is missing on disk' };
    }
  }

  /* Static public file path on ERP server, e.g. /images/... or /uploads/... */
  if (normalized.startsWith('/') && !normalized.startsWith('//')) {
    const safeRel = normalized.split('?')[0].replace(/^\/+/, '');
    const publicPath = path.resolve(process.cwd(), 'public', safeRel);
    const publicRoot = path.resolve(process.cwd(), 'public');
    if (publicPath.startsWith(publicRoot + path.sep)) {
      try {
        const stat = await fs.stat(publicPath);
        if (stat.isFile() && stat.size > 0) {
          return { valid: true, status: 'valid', url: normalized, reason: '' };
        }
      } catch {
        // Fall through: /images/... might live on ERP media origin rather than local public/
      }
    }
    const base = String(process.env.ERP_PUBLIC_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
    if (!base) {
      return { valid: false, status: 'broken', url: normalized, reason: 'Local image file not found' };
    }
    const remote = await probeRemoteUrl(`${base}${normalized}`, options.fetchImpl, options.timeoutMs);
    return {
      valid: remote.valid,
      status: remote.valid ? 'valid' : 'broken',
      url: normalized,
      reason: remote.reason,
      transient: !remote.valid && !remote.definitive,
    };
  }

  if (/^https?:\/\//i.test(normalized)) {
    const remote = await probeRemoteUrl(normalized, options.fetchImpl, options.timeoutMs);
    if (remote.valid) {
      return { valid: true, status: 'valid', url: normalized, reason: '' };
    }
    const localFallback = getLocalFallbackImageUrl(normalized);
    if (localFallback) {
      const safeRel = localFallback.split('?')[0].replace(/^\/+/, '');
      const publicPath = path.resolve(process.cwd(), 'public', safeRel);
      const publicRoot = path.resolve(process.cwd(), 'public');
      if (publicPath.startsWith(publicRoot + path.sep)) {
        try {
          const stat = await fs.stat(publicPath);
          if (stat.isFile() && stat.size > 0) {
            return { valid: true, status: 'valid', url: localFallback, reason: '' };
          }
        } catch {
          // Local fallback also missing
        }
      }
    }
    return {
      valid: false,
      status: 'broken',
      url: normalized,
      reason: remote.reason,
      transient: !remote.definitive,
    };
  }

  return { valid: false, status: 'broken', url: normalized, reason: 'Unsupported image URL format' };
}

/**
 * Resolves and verifies the best available image for a target ERP product / barcode pair.
 * Only validates candidate URLs linked via stable itemId/barcode/product records (never filename alone).
 */
export async function resolveAndVerifyProductImage({
  database,
  product = null,
  label = null,
  barcode = '',
  barcodes = [],
  explicitImage = '',
  explicitGallery = [],
  fetchImpl,
} = {}) {
  const allBarcodes = [...new Set([
    barcode,
    ...(Array.isArray(barcodes) ? barcodes : []),
    product?.barcode,
    ...(Array.isArray(product?.publishedBarcodes) ? product.publishedBarcodes : []),
    label?.barcodeNo,
    label?.barcodeGenerated,
    label?.oldBarcode,
  ].map((v) => String(v || '').trim()).filter(Boolean))];

  const candidates = [];
  const pushCandidate = (raw, source) => {
    const cleaned = String(raw || '').trim();
    if (!cleaned) return;
    const resolved = imageUrl(cleaned, ...allBarcodes) || cleaned;
    if (resolved && !candidates.some((c) => c.url === resolved)) {
      candidates.push({ url: resolved, raw: cleaned, source });
    }
  };

  if (explicitImage) pushCandidate(explicitImage, 'explicit');
  if (Array.isArray(explicitGallery)) {
    explicitGallery.forEach((g) => pushCandidate(g, 'explicitGallery'));
  }

  if (label) {
    pushCandidate(firstNonEmptyString([label.imageUrl, label.filePath, label.image]), 'barcodeLabel');
  }

  if (product) {
    pushCandidate(
      firstNonEmptyString([
        product.image,
        product.productImageUrl,
        product.primaryImage,
        product.imageUrl,
      ]),
      'ecommerceproduct',
    );
    const additional = Array.isArray(product.additionalImages)
      ? product.additionalImages
      : (Array.isArray(product.images) ? product.images : []);
    additional.forEach((img) => pushCandidate(firstNonEmptyString([img]), 'ecommerceproductAdditional'));
  }

  /* Check ProductImage records linked by barcode or itemCode (never by filename alone). */
  if (database && allBarcodes.length) {
    const orLookups = allBarcodes.map((code) => ({
      barcodeGenerated: { $regex: `^${escapeRegex(code)}$`, $options: 'i' },
    }));
    const itemCode = String(product?.ecommItemCode || label?.itemCode || '').trim();
    if (itemCode) {
      orLookups.push({ itemCode: { $regex: `^${escapeRegex(itemCode)}$`, $options: 'i' } });
    }
    const piDocs = await database.collection(PRODUCT_IMAGE_COLLECTION)
      .find({ $or: orLookups })
      .sort({ createdAt: -1 })
      .project({ imageUrl: 1, filePath: 1, barcodeGenerated: 1 })
      .limit(10)
      .toArray();
    for (const pi of piDocs) {
      pushCandidate(firstNonEmptyString([pi.imageUrl, pi.filePath]), 'productImage');
    }
  }

  for (const code of allBarcodes) {
    const legacy = erpImageForBarcode(code);
    if (legacy) pushCandidate(legacy, 'legacyPrefix');
  }

  if (!candidates.length) {
    return {
      valid: false,
      status: 'missing',
      image: '',
      validImages: [],
      checkedCount: 0,
      reason: 'No image configured for this product or barcode',
    };
  }

  const validImages = [];
  let lastReason = '';
  for (const candidate of candidates) {
    const check = await verifyImageResource(candidate.url, { fetchImpl });
    if (check.valid) {
      validImages.push({ ...candidate, verifiedUrl: check.url });
    } else if (!lastReason && check.reason) {
      lastReason = check.reason;
    }
  }

  if (validImages.length > 0) {
    return {
      valid: true,
      status: 'valid',
      image: validImages[0].verifiedUrl,
      source: validImages[0].source,
      validImages: validImages.map((v) => v.verifiedUrl),
      checkedCount: candidates.length,
      reason: '',
    };
  }

  return {
    valid: false,
    status: 'broken',
    image: '',
    validImages: [],
    checkedCount: candidates.length,
    reason: lastReason || 'Configured product image is missing or inaccessible',
  };
}

/**
 * Synchronizes an updated/uploaded ERP image into the linked ecommerceproduct document
 * using stable item/barcode relationships and refreshes image verification metadata.
 */
export async function syncEcommerceImageForTarget({
  database,
  businessId,
  itemId,
  itemCode = '',
  barcode = '',
  imageUrl: nextImage = '',
  galleryImages,
  sourceUpdatedAt = new Date(),
  session = null,
  revalidate = true,
  fetchImpl,
} = {}) {
  if (!database) return { synced: false, reason: 'No database connection' };

  const orClauses = [];
  if (itemId && isValidObjectId(String(itemId))) {
    orClauses.push({ itemId: idMatch(itemId) });
  }
  const cleanBarcode = String(barcode || '').trim();
  if (cleanBarcode) {
    const rx = { $regex: `^${escapeRegex(cleanBarcode)}$`, $options: 'i' };
    orClauses.push({ barcode: rx }, { barcodes: rx }, { publishedBarcodes: rx });
  }
  const cleanItemCode = String(itemCode || '').trim();
  if (cleanItemCode && !orClauses.length) {
    orClauses.push({ ecommItemCode: { $regex: `^${escapeRegex(cleanItemCode)}$`, $options: 'i' } });
  }
  if (!orClauses.length) return { synced: false, reason: 'No stable product identifier' };

  const col = database.collection(ECOMM_COLLECTION);
  const filter = {
    ...(businessId ? { businessId: idMatch(businessId) } : {}),
    $or: orClauses,
  };
  const findOpts = session ? { session } : {};
  const products = await col.find(filter, findOpts).limit(10).toArray();
  if (!products.length) return { synced: false, reason: 'No matching ecommerceproduct record' };

  const sourceTime = sourceUpdatedAt ? new Date(sourceUpdatedAt) : new Date();
  let updatedCount = 0;

  for (const product of products) {
    const currentTime = product.imageSyncedAt
      ? new Date(product.imageSyncedAt)
      : (product.updatedAt ? new Date(product.updatedAt) : null);
    const cleanNext = String(nextImage || '').trim();
    const isCleared = nextImage === '' || nextImage === null;

    /* Avoid overwriting a newer uploaded image unless this event targets the clearing/explicit upload */
    if (!isCleared && !cleanNext && currentTime && currentTime > sourceTime) {
      continue;
    }

    const labelDoc = cleanBarcode
      ? { barcodeNo: cleanBarcode, imageUrl: cleanNext }
      : null;

    const check = isCleared
      ? await resolveAndVerifyProductImage({ database, product, barcode: cleanBarcode, fetchImpl })
      : await resolveAndVerifyProductImage({
          database,
          product: {
            ...product,
            ...(cleanNext ? { image: cleanNext } : {}),
            ...(Array.isArray(galleryImages) ? { additionalImages: galleryImages } : {}),
          },
          label: labelDoc,
          barcode: cleanBarcode,
          explicitImage: cleanNext,
          explicitGallery: galleryImages,
          fetchImpl,
        });

    const now = new Date();
    const set = {
      imageStatus: check.status,
      imageCheckedAt: now,
      imageSyncedAt: now,
      imageVersion: now.getTime(),
      updatedAt: now,
    };

    if (cleanNext) {
      /* Only update primary image when product has no image, owns this barcode, or was cleared */
      const ownsBarcode = !product.barcode || !cleanBarcode
        || String(product.barcode).trim().toLowerCase() === cleanBarcode.toLowerCase();
      if (ownsBarcode || !product.image) {
        set.image = cleanNext;
      } else {
        const existingExtra = Array.isArray(product.additionalImages) ? product.additionalImages : [];
        if (!existingExtra.includes(cleanNext)) {
          set.additionalImages = [...existingExtra, cleanNext];
        }
      }
    } else if (isCleared && !check.valid) {
      set.image = '';
    }

    if (Array.isArray(galleryImages)) {
      set.additionalImages = galleryImages.map((u) => String(u || '').trim()).filter(Boolean);
    }

    const updateOpts = session ? { session } : {};
    await col.updateOne({ _id: product._id }, { $set: set }, updateOpts);
    updatedCount += 1;
  }

  if (updatedCount > 0 && revalidate) {
    triggerStorefrontRevalidation();
  }

  return { synced: updatedCount > 0, updatedCount };
}

/**
 * Safe batched synchronization of ERP images -> ecommerceproduct.
 * Updates only missing, outdated, or newly verified records without duplicating products.
 */
export async function syncEcommerceImagesBatch({
  database,
  businessId,
  batchSize = 50,
  cursorId = '',
  failedIds = [],
  onlyMissingOrOutdated = true,
  revalidate = true,
  fetchImpl,
} = {}) {
  const limit = Math.min(200, Math.max(1, Number(batchSize) || 50));
  const col = database.collection(ECOMM_COLLECTION);
  const query = {};
  if (businessId) query.businessId = idMatch(businessId);

  const retryObjectIds = (Array.isArray(failedIds) ? failedIds : [])
    .map((id) => String(id || '').trim())
    .filter((id) => isValidObjectId(id))
    .map((id) => new Types.ObjectId(id));

  if (retryObjectIds.length > 0) {
    query._id = { $in: retryObjectIds };
  } else if (cursorId && isValidObjectId(String(cursorId))) {
    query._id = { $gt: new Types.ObjectId(String(cursorId)) };
  }

  if (onlyMissingOrOutdated && retryObjectIds.length === 0) {
    query.$or = [
      { image: { $in: ['', null] } },
      { image: { $exists: false } },
      { imageStatus: { $in: ['missing', 'broken', null] } },
      { imageStatus: { $exists: false } },
      { imageCheckedAt: { $exists: false } },
    ];
  }

  const docs = await col.find(query).sort({ _id: 1 }).limit(limit + 1).toArray();
  const hasMore = docs.length > limit;
  const pageDocs = hasMore ? docs.slice(0, limit) : docs;
  const nextCursor = hasMore && pageDocs.length ? String(pageDocs[pageDocs.length - 1]._id) : null;

  /* Prefetch barcodeLabel images in one query for this batch */
  const batchBarcodes = [...new Set(pageDocs.flatMap((doc) => [
    doc.barcode,
    ...(Array.isArray(doc.barcodes) ? doc.barcodes : []),
    ...(Array.isArray(doc.publishedBarcodes) ? doc.publishedBarcodes : []),
  ]).map((v) => String(v || '').trim()).filter(Boolean))];
  const batchItemIds = pageDocs
    .map((d) => d.itemId)
    .filter((id) => isValidObjectId(String(id || '')))
    .map((id) => new Types.ObjectId(String(id)));

  const labels = (batchBarcodes.length || batchItemIds.length)
    ? await database.collection(BARCODE_COLLECTION).find({
        $or: [
          ...(batchBarcodes.length ? [
            { barcodeNo: { $in: batchBarcodes } },
            { barcodeGenerated: { $in: batchBarcodes } },
            { oldBarcode: { $in: batchBarcodes } },
          ] : []),
          ...(batchItemIds.length ? [{ itemId: { $in: batchItemIds } }] : []),
        ],
      }).project({
        barcodeNo: 1,
        barcodeGenerated: 1,
        oldBarcode: 1,
        itemId: 1,
        itemCode: 1,
        imageUrl: 1,
        filePath: 1,
        updatedAt: 1,
      }).toArray()
    : [];

  const labelByBarcode = new Map();
  const labelByItemId = new Map();
  for (const label of labels) {
    const img = firstNonEmptyString([label.imageUrl, label.filePath]);
    [label.barcodeNo, label.barcodeGenerated, label.oldBarcode]
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean)
      .forEach((code) => {
        if (!labelByBarcode.has(code) || (!labelByBarcode.get(code).imageUrl && img)) {
          labelByBarcode.set(code, label);
        }
      });
    const iKey = String(label.itemId || '').trim();
    if (iKey && (!labelByItemId.has(iKey) || (!labelByItemId.get(iKey).imageUrl && img))) {
      labelByItemId.set(iKey, label);
    }
  }

  let updated = 0;
  let unchanged = 0;
  let valid = 0;
  let broken = 0;
  let missing = 0;
  const failedItems = [];
  const logs = [];

  for (const doc of pageDocs) {
    try {
      const codes = [
        doc.barcode,
        ...(Array.isArray(doc.publishedBarcodes) ? doc.publishedBarcodes : []),
        ...(Array.isArray(doc.barcodes) ? doc.barcodes : []),
      ].map((v) => String(v || '').trim()).filter(Boolean);

      const matchedLabel = codes
        .map((c) => labelByBarcode.get(c.toLowerCase()))
        .find((l) => l && firstNonEmptyString([l.imageUrl, l.filePath]))
        || labelByItemId.get(String(doc.itemId || '').trim())
        || null;

      const labelImg = matchedLabel ? firstNonEmptyString([matchedLabel.imageUrl, matchedLabel.filePath]) : '';
      const currentImg = String(doc.image || '').trim();
      const labelTime = matchedLabel?.updatedAt ? new Date(matchedLabel.updatedAt) : null;
      const docImgTime = doc.imageSyncedAt ? new Date(doc.imageSyncedAt) : (doc.updatedAt ? new Date(doc.updatedAt) : null);

      /* Prefer newer barcode label image if product image is empty or older */
      const explicitImage = labelImg && (!currentImg || (labelTime && docImgTime && labelTime > docImgTime))
        ? labelImg
        : currentImg;

      const check = await resolveAndVerifyProductImage({
        database,
        product: doc,
        label: matchedLabel,
        barcodes: codes,
        explicitImage,
        fetchImpl,
      });

      if (check.valid) valid += 1;
      else if (check.status === 'broken') broken += 1;
      else missing += 1;

      const now = new Date();
      const nextImg = check.valid ? check.image : currentImg;
      const changed = nextImg !== currentImg || doc.imageStatus !== check.status;

      const updateFields = {
        imageStatus: check.status,
        imageCheckedAt: now,
      };
      if (nextImg && nextImg !== currentImg) {
        updateFields.image = nextImg;
        updateFields.imageSyncedAt = now;
        updateFields.imageVersion = now.getTime();
        updateFields.updatedAt = now;
      }

      if (changed || !doc.imageCheckedAt) {
        await col.updateOne({ _id: doc._id }, { $set: updateFields });
      }

      if (changed) {
        updated += 1;
        logs.push({
          id: String(doc._id),
          barcode: doc.barcode || '',
          status: check.status,
          action: 'updated',
          image: nextImg,
        });
      } else {
        unchanged += 1;
      }
    } catch (err) {
      failedItems.push({
        id: String(doc._id),
        barcode: doc.barcode || '',
        error: String(err?.message || err),
      });
      logs.push({
        id: String(doc._id),
        barcode: doc.barcode || '',
        action: 'failed',
        error: String(err?.message || err),
      });
    }
  }

  if (updated > 0 && revalidate) {
    triggerStorefrontRevalidation();
  }

  return {
    ok: failedItems.length === 0,
    processed: pageDocs.length,
    updated,
    unchanged,
    valid,
    broken,
    missing,
    failed: failedItems.length,
    failedItems,
    nextCursor,
    hasMore,
    logs: logs.slice(0, 100),
  };
}

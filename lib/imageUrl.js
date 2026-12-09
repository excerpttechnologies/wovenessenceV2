/* ==========================================================================
   Centralized Image URL Helper (`lib/imageUrl.js`)

   Single canonical resolver shared by backend API serializers, reporting
   pipelines, and browser fallback components.

   Environment variables:
     - IMAGE_BASE_URL / NEXT_PUBLIC_IMAGE_BASE_URL: Cloudflare R2 public origin
       (for example https://YOUR-R2-PUBLIC-DOMAIN, no trailing slash).
     - USE_LOCAL_IMAGES / NEXT_PUBLIC_USE_LOCAL_IMAGES:
         'true'  -> keep serving local `/images/...` and `/august_8A_images/...`
         'false' -> serve catalog paths from IMAGE_BASE_URL (default when valid
                    IMAGE_BASE_URL is configured; safely falls back to local if
                    IMAGE_BASE_URL is missing or invalid).
   ========================================================================== */

let envValidatedOnce = false;

function rawImageBaseUrl() {
  return String(
    process.env.IMAGE_BASE_URL
    || process.env.NEXT_PUBLIC_IMAGE_BASE_URL
    || process.env.ERP_MEDIA_ORIGIN
    || ''
  ).trim();
}

function rawUseLocalFlag() {
  if (process.env.USE_LOCAL_IMAGES !== undefined) {
    return String(process.env.USE_LOCAL_IMAGES).trim().toLowerCase();
  }
  if (process.env.NEXT_PUBLIC_USE_LOCAL_IMAGES !== undefined) {
    return String(process.env.NEXT_PUBLIC_USE_LOCAL_IMAGES).trim().toLowerCase();
  }
  return '';
}

export function parseValidOrigin(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  try {
    const u = new URL(value);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    const basePath = u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/+$/, '') : '';
    return `${u.origin}${basePath}`;
  } catch {
    return '';
  }
}

export function validateImageEnv({ quiet = false } = {}) {
  const rawBase = rawImageBaseUrl();
  const parsedBase = parseValidOrigin(rawBase);
  const flag = rawUseLocalFlag();
  const warnings = [];

  if (rawBase && !parsedBase) {
    warnings.push(
      `[imageUrl] Invalid IMAGE_BASE_URL "${rawBase}" — must be an http(s) origin. Falling back to local images.`
    );
  }
  if (flag === 'false' && !parsedBase) {
    warnings.push(
      '[imageUrl] USE_LOCAL_IMAGES=false but IMAGE_BASE_URL is missing/invalid. Falling back to local images.'
    );
  }

  if (!quiet && !envValidatedOnce && typeof console !== 'undefined') {
    envValidatedOnce = true;
    warnings.forEach((msg) => console.warn(msg));
  }

  return {
    ok: warnings.length === 0,
    imageBaseUrl: parsedBase,
    useLocalImages: flag === 'true' || !parsedBase,
    warnings,
  };
}

export function getImageConfig() {
  return validateImageEnv();
}

function extractRawString(input) {
  if (input === null || input === undefined) return '';
  if (typeof input === 'string') return input.trim();
  if (Array.isArray(input)) {
    for (const item of input) {
      const found = extractRawString(item);
      if (found) return found;
    }
    return '';
  }
  if (typeof input === 'object') {
    return extractRawString(
      input.url ?? input.imageUrl ?? input.src ?? input.path ?? ''
    );
  }
  return '';
}

function encodeSegmentSafe(segment) {
  if (!segment) return '';
  try {
    return encodeURIComponent(decodeURIComponent(segment));
  } catch {
    return encodeURIComponent(segment);
  }
}

function encodePathSegments(relPath) {
  return relPath
    .split('/')
    .filter(Boolean)
    .map(encodeSegmentSafe)
    .join('/');
}

const STORED_UPLOAD_KEY_RX = /^[0-9a-f]{2}\/[0-9a-f]{64}\.[a-z0-9]+$/i;
const STYLE_PREFIX_FILENAME_RX = /^(\d+[A-Za-z]+)[^/]*\.[A-Za-z0-9]+$/;
const SPECIAL_AUGUST_DIR_RX = /^(august_[^/]+_images)\/(.+)$/i;
const OS_LOCAL_FS_PATH_RX = /^(?:[A-Za-z]:[\\/]|\/?(?:home|Users|var|tmp|opt|usr|etc|mnt|root)\/)/i;
const ROOT_STATIC_ASSETS = new Set(['hero-graphic.png', 'industries-illustration.png', 'we-analytics.js']);

function legacyErpHosts() {
  const extra = String(process.env.LEGACY_MEDIA_ORIGINS || '')
    .split(',')
    .map((v) => v.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
    .filter(Boolean);
  return new Set(['erp.wovenessence.in', 'erp.orbiteerp.com', ...extra]);
}

function stripLegacySelfHostedOrigin(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const hosts = legacyErpHosts();
    if (hosts.has(u.hostname.toLowerCase()) && /^\/(?:images|august_[^/]+_images)\//i.test(u.pathname)) {
      return `${u.pathname}${u.search}${u.hash}`;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Classifies and normalizes an input image path/URL without picking the host.
 * Returns null for empty/invalid inputs, { passthrough } for external/API/data
 * URLs that must not be rewritten to R2, or { key, encodedPath, suffix } for
 * catalog image assets under `images/...` or `august_8A_images/...`.
 */
export function normalizeCatalogImagePath(pathOrFilename) {
  let raw = extractRawString(pathOrFilename);
  if (!raw || /^data:image\/[^;]+;base64,$/i.test(raw)) return null;

  if (/^(data:|blob:)/i.test(raw)) {
    return { passthrough: raw };
  }

  if (/^https?:\/\//i.test(raw)) {
    const legacyRel = stripLegacySelfHostedOrigin(raw);
    if (!legacyRel) return { passthrough: raw };
    raw = legacyRel;
  }

  if (OS_LOCAL_FS_PATH_RX.test(raw)) {
    return null;
  }

  /* Split optional ?query or #hash cleanly so path encoding never touches it */
  const suffixMatch = /^([^?#]*)(.*)$/.exec(raw);
  const pathPart = (suffixMatch?.[1] || '').replace(/\\+/g, '/').trim();
  const suffix = suffixMatch?.[2] || '';
  if (!pathPart) return null;

  const trimmedPath = pathPart
    .replace(/^(\.\/)+/, '')
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/');

  if (!trimmedPath) return null;

  /* App-internal endpoints (`uploads/` and gallery API routes) stay local */
  if (/^(api\/files|api\/product-gallery)\//i.test(trimmedPath)) {
    return { passthrough: '/' + encodePathSegments(trimmedPath) + suffix };
  }
  if (STORED_UPLOAD_KEY_RX.test(trimmedPath)) {
    return { passthrough: '/api/files/' + trimmedPath + suffix };
  }

  /* Strip leading `public/` if present */
  const cleanRel = trimmedPath.replace(/^public\//i, '').replace(/^\/+/, '');
  if (!cleanRel) return null;

  /* Static UI assets kept at public/ root */
  if (ROOT_STATIC_ASSETS.has(cleanRel.toLowerCase())) {
    return { passthrough: '/' + cleanRel + suffix };
  }

  /* 1. Special verified root folder (`august_8A_images/...`) */
  const specialMatch = SPECIAL_AUGUST_DIR_RX.exec(cleanRel);
  if (specialMatch) {
    const key = `${specialMatch[1]}/${specialMatch[2]}`;
    const encodedPath = encodePathSegments(key);
    return { key, encodedPath, suffix, localUrl: '/' + encodedPath + suffix };
  }

  /* 2. Already prefixed with `images/` (including `images/august_8A_images/...`) */
  if (/^images\//i.test(cleanRel)) {
    const rest = cleanRel.slice('images/'.length).replace(/^\/+/, '');
    if (!rest) return null;
    const key = `images/${rest}`;
    const encodedPath = encodePathSegments(key);
    return { key, encodedPath, suffix, localUrl: '/' + encodedPath + suffix };
  }

  /* 3. Relative path containing a folder (e.g. `11A/11A2466.jpg`) */
  if (cleanRel.includes('/')) {
    const key = `images/${cleanRel}`;
    const encodedPath = encodePathSegments(key);
    return { key, encodedPath, suffix, localUrl: '/' + encodedPath + suffix };
  }

  /* 4. Bare filename matching verified `<digits><letters>...` convention */
  const prefixMatch = STYLE_PREFIX_FILENAME_RX.exec(cleanRel);
  if (prefixMatch) {
    const key = `images/${prefixMatch[1].toUpperCase()}/${cleanRel}`;
    const encodedPath = encodePathSegments(key);
    return { key, encodedPath, suffix, localUrl: '/' + encodedPath + suffix };
  }

  /* Unverified bare filename (cannot tell `images/` vs `august_8A_images/` vs root):
     preserve as normalized root-relative path without fabricating an R2 key. */
  return { passthrough: '/' + encodeSegmentSafe(cleanRel) + suffix };
}

/**
 * Canonical image URL resolver used across server routes, serializers, and UI.
 */
export function getImageUrl(pathOrFilename, options = {}) {
  const parsed = normalizeCatalogImagePath(pathOrFilename);
  if (!parsed) return '';
  if ('passthrough' in parsed) return parsed.passthrough;

  const cfg = getImageConfig();
  if (!cfg.imageBaseUrl || options.forceLocal || (!options.forceRemote && cfg.useLocalImages)) {
    return parsed.localUrl;
  }
  return `${cfg.imageBaseUrl}/${parsed.encodedPath}${parsed.suffix}`;
}

/**
 * Resolves the local `/images/...` or `/august_8A_images/...` fallback path for
 * an R2 catalog image URL (used by client `<img onError>` fallback handlers).
 * Returns '' if the URL is already local or not a catalog image URL.
 */
export function getLocalFallbackImageUrl(url) {
  const raw = String(url || '').trim();
  if (!raw || !/^https?:\/\//i.test(raw)) return '';

  const cfg = getImageConfig();
  if (cfg.imageBaseUrl && raw.startsWith(cfg.imageBaseUrl + '/')) {
    const rel = raw.slice(cfg.imageBaseUrl.length);
    return rel.startsWith('/') ? rel : '/' + rel;
  }

  try {
    const u = new URL(raw);
    if (/^\/(images|august_[^/]+_images)\//i.test(u.pathname)) {
      return `${u.pathname}${u.search}${u.hash}`;
    }
  } catch {
    return '';
  }
  return '';
}

export function getImageUrlList(values, options = {}) {
  if (!Array.isArray(values)) return [];
  const out = [];
  const seen = new Set();
  for (const v of values) {
    const url = getImageUrl(v, options);
    if (url && !seen.has(url)) {
      seen.add(url);
      out.push(url);
    }
  }
  return out;
}

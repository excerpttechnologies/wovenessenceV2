'use client';

import { useEffect, useMemo, useState } from 'react';
import { getLocalFallbackImageUrl } from '@/lib/imageUrl';

/* Client-session cache of URLs that already failed so repeated renders/scrolls
   do not keep firing requests for known missing images. Capped to stay tiny. */
const KNOWN_BROKEN = new Set();
const WORKING_LOCAL_FALLBACK = new Map();
const MAX_CACHE_ENTRIES = 1000;

function rememberBroken(url) {
  if (!url || KNOWN_BROKEN.has(url)) return;
  if (KNOWN_BROKEN.size >= MAX_CACHE_ENTRIES) {
    const oldest = KNOWN_BROKEN.values().next().value;
    if (oldest) KNOWN_BROKEN.delete(oldest);
  }
  KNOWN_BROKEN.add(url);
}

function rememberWorkingFallback(primaryUrl, localUrl) {
  if (!primaryUrl || !localUrl) return;
  if (WORKING_LOCAL_FALLBACK.size >= MAX_CACHE_ENTRIES) {
    const oldest = WORKING_LOCAL_FALLBACK.keys().next().value;
    if (oldest) WORKING_LOCAL_FALLBACK.delete(oldest);
  }
  WORKING_LOCAL_FALLBACK.set(primaryUrl, localUrl);
}

/**
 * Shared client image fallback hook:
 *   1. Tries primary `src` (e.g., R2 URL).
 *   2. On error, tries local fallback path ONCE (if `src` is remote catalog URL),
 *      plus optional `secondarySrc` (e.g., item master fallback image).
 *   3. Avoids infinite retry loops and repeated fetches for known-missing URLs.
 */
export function useImageWithFallback(src, secondarySrc = '') {
  const candidates = useMemo(() => {
    const rawPrimary = String(src || '').trim();
    const rawSecondary = String(secondarySrc || '').trim();
    const primaryLocal = rawPrimary ? getLocalFallbackImageUrl(rawPrimary) : '';
    const secondaryLocal = rawSecondary ? getLocalFallbackImageUrl(rawSecondary) : '';

    const ordered = [];
    const pushUnique = (u) => {
      if (u && !ordered.includes(u)) ordered.push(u);
    };

    /* If primary already succeeded via local fallback earlier in this session,
       serve that working fallback immediately without re-requesting the 404. */
    const cachedFallback = rawPrimary ? WORKING_LOCAL_FALLBACK.get(rawPrimary) : '';
    if (cachedFallback && !KNOWN_BROKEN.has(cachedFallback)) {
      pushUnique(cachedFallback);
    }

    pushUnique(rawPrimary);
    pushUnique(primaryLocal);
    pushUnique(rawSecondary);
    pushUnique(secondaryLocal);

    return ordered.filter((u) => !KNOWN_BROKEN.has(u));
  }, [src, secondarySrc]);

  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [src, secondarySrc]);

  const activeSrc = index < candidates.length ? candidates[index] : '';
  const failed = !activeSrc;

  const onError = () => {
    if (!activeSrc) return;
    rememberBroken(activeSrc);
    setIndex((cur) => cur + 1);
  };

  const onLoad = () => {
    const rawPrimary = String(src || '').trim();
    const localFallback = rawPrimary ? getLocalFallbackImageUrl(rawPrimary) : '';
    if (rawPrimary && localFallback && activeSrc === localFallback) {
      rememberWorkingFallback(rawPrimary, activeSrc);
    }
  };

  return { src: activeSrc, failed, onError, onLoad };
}

export function clearImageFallbackCache() {
  KNOWN_BROKEN.clear();
  WORKING_LOCAL_FALLBACK.clear();
}

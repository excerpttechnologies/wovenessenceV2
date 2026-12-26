'use client';

import { useCallback, useEffect, useState } from 'react';

export const PRINT_ORIENTATION_KEY = 'erp_print_orientation';

export const PAGE_DIMENSIONS = {
  portrait: {
    value: 'portrait',
    label: 'A4 Portrait',
    widthMm: 210,
    heightMm: 297,
    marginMm: 9,
    contentWidthMm: 192,
    contentHeightMm: 279,
  },
  landscape: {
    value: 'landscape',
    label: 'A4 Landscape',
    widthMm: 297,
    heightMm: 210,
    marginMm: 9,
    contentWidthMm: 279,
    contentHeightMm: 192,
  },
};

export function normalizeOrientation(value) {
  return value === 'landscape' ? 'landscape' : 'portrait';
}

function readStoredOrientation(fallback = 'portrait') {
  if (typeof window === 'undefined') return normalizeOrientation(fallback);
  try {
    const saved = window.localStorage.getItem(PRINT_ORIENTATION_KEY);
    return saved === 'landscape' || saved === 'portrait' ? saved : normalizeOrientation(fallback);
  } catch {
    return normalizeOrientation(fallback);
  }
}

const STYLE_ID = 'erp-print-orientation-style';
const ORIENTATION_EVENT = 'erp-print-orientation-change';

function applyOrientationStyle(orientation) {
  if (typeof document === 'undefined') return;
  const safe = normalizeOrientation(orientation);
  document.body.dataset.printOrientation = safe;

  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  const margin = PAGE_DIMENSIONS[safe].marginMm;
  style.textContent = `
@media print {
  @page { size: A4 ${safe}; margin: ${margin}mm; }
  @page interstore-challan { size: A4 ${safe}; margin: ${margin}mm; }
  @page purchase-invoice { size: A4 ${safe}; margin: ${margin}mm; }
}
`;
}

/**
 * Shared hook that remembers print orientation across all DC-related print
 * views via localStorage and dynamically injects the active @page CSS rule
 * without reloading the page or touching database records.
 */
export function usePrintOrientation(defaultOrientation = 'portrait') {
  const [orientation, setOrientationState] = useState(() => normalizeOrientation(defaultOrientation));

  // Hydrate from localStorage on client mount
  useEffect(() => {
    const saved = readStoredOrientation(defaultOrientation);
    setOrientationState(saved);
    applyOrientationStyle(saved);

    const onSync = (event) => {
      const next = normalizeOrientation(event?.detail);
      setOrientationState(next);
      applyOrientationStyle(next);
    };
    const onStorage = (event) => {
      if (event.key === PRINT_ORIENTATION_KEY) {
        const next = normalizeOrientation(event.newValue);
        setOrientationState(next);
        applyOrientationStyle(next);
      }
    };
    window.addEventListener(ORIENTATION_EVENT, onSync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ORIENTATION_EVENT, onSync);
      window.removeEventListener('storage', onStorage);
      delete document.body.dataset.printOrientation;
      const style = document.getElementById(STYLE_ID);
      if (style) style.remove();
    };
  }, [defaultOrientation]);

  const setOrientation = useCallback((nextValue) => {
    const safe = normalizeOrientation(nextValue);
    setOrientationState(safe);
    applyOrientationStyle(safe);
    try {
      window.localStorage.setItem(PRINT_ORIENTATION_KEY, safe);
    } catch {
      // Ignore storage quota/privacy errors
    }
    try {
      window.dispatchEvent(new CustomEvent(ORIENTATION_EVENT, { detail: safe }));
    } catch {
      // Ignore older browser CustomEvent errors
    }
  }, []);

  return [orientation, setOrientation, PAGE_DIMENSIONS[orientation]];
}

/**
 * Compact orientation selector placed beside the existing Print / Download PDF button.
 */
export default function PrintOrientationControl({ value, onChange, className = '', id }) {
  const orientation = normalizeOrientation(value);
  return (
    <label
      htmlFor={id}
      className={`no-print print:hidden inline-flex items-center gap-1.5 text-[12px] font-semibold text-inkmuted ${className}`}
    >
      <span className="whitespace-nowrap">Print Orientation:</span>
      <select
        id={id}
        aria-label="Print Orientation"
        className="f-input !h-[34px] !w-auto !min-w-[132px] !py-0 !pl-2.5 !pr-7 text-[12.5px] font-semibold normal-case text-ink"
        value={orientation}
        onChange={(e) => onChange?.(normalizeOrientation(e.target.value))}
      >
        <option value="portrait">A4 Portrait</option>
        <option value="landscape">A4 Landscape</option>
      </select>
    </label>
  );
}

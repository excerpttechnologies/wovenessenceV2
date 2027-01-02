/* Shared calendar-date helpers (Asia/Kolkata, date-only) so GRC Age and
   date-range filters never drift across UTC midnight or freeze on stale snapshots. */

const TZ = 'Asia/Kolkata';
const DAY_MS = 24 * 60 * 60 * 1000;

export function istDateString(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const day = value.trim();
    const date = new Date(`${day}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day ? day : '';
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function utcDayNumber(value) {
  const ymd = istDateString(value);
  if (!ymd) return null;
  const calendarDay = new Date(`${ymd}T00:00:00.000Z`).getTime();
  return Number.isFinite(calendarDay) ? Math.floor(calendarDay / DAY_MS) : null;
}

/**
 * Elapsed calendar days between `startValue` (GRC/stock date) and `asOfValue`
 * (today IST by default, or selected report To Date). Returns null when `startValue`
 * has no valid date. Never negative (future dates clamp to 0).
 */
export function calendarAgeDays(startValue, asOfValue = new Date()) {
  const startDay = utcDayNumber(startValue);
  const asOfDay = utcDayNumber(asOfValue) ?? utcDayNumber(new Date());
  if (startDay === null || asOfDay === null) return null;
  return Math.max(0, asOfDay - startDay);
}

/**
 * Resolve elapsed age in days from the best available date first (`stockDate` /
 * `grcDate` / `createdAt`), falling back to `storedAge` ONLY when no date exists.
 */
export function resolveAgeDays({ stockDate, grcDate, createdAt, stockAge } = {}, asOfValue = new Date()) {
  const dateSource = stockAgeReference({ stockDate, grcDate, createdAt });
  const calculated = calendarAgeDays(dateSource, asOfValue);
  if (calculated !== null) return calculated;
  if (stockAge !== undefined && stockAge !== null && stockAge !== '') {
    const n = Number(stockAge);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
  }
  return null;
}

export function stockAgeReference({ stockDate, grcDate, createdAt } = {}) {
  return stockDate || grcDate || createdAt || null;
}

export function formatAgeLabel(days) {
  if (days === null || days === undefined || days === '') return '-';
  const n = Number(days);
  if (!Number.isFinite(n)) return '-';
  const whole = Math.max(0, Math.round(n));
  return whole === 1 ? '1 DAY' : `${whole} DAYS`;
}

/**
 * Convert YYYY-MM-DD bounds to inclusive Asia/Kolkata UTC instants.
 */
export function istDateRange(startYmd, endYmd) {
  const s = String(startYmd || '').trim();
  const e = String(endYmd || '').trim();
  return {
    start: s ? new Date(`${s}T00:00:00.000+05:30`) : null,
    end: e ? new Date(`${e}T23:59:59.999+05:30`) : null,
  };
}

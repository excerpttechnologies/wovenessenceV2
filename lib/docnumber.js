import DocSetup from '@/models/DocSetup';
import Counter, { counterKey, reserveSequence, ensureFloor, peekSequence } from '@/models/Counter';

/* ==========================================================================
   Document numbers, from the Doc Setup master:
   prefix + zero-padded running number, honouring Auto Number Length and
   Start From. Falls back to a plain sequence when no Doc Setup row exists,
   so a fresh install still saves.

   WHY THIS WAS REWRITTEN.

   The number used to be `start + countDocuments(matching prefix)`. Two
   separate failures came out of that:

     - Deleting a document reissued its number. With GRC/26/001 and
       GRC/26/002 on file, deleting 001 drops the count to 1 and the next GRC
       is issued 002 - a duplicate of a live document.
     - Two saves that overlap both read the same count and both get the same
       number. On a busy till or a shared warehouse screen that is not a
       remote possibility, it is a daily one.

   Numbers now come from an atomic counter (models/Counter.js): a single
   findOneAndUpdate with $inc, which the database serialises. Deleting a
   document no longer moves the counter, and two concurrent callers get two
   different numbers.

   MIGRATION IS AUTOMATIC. The first time a series is used after this change
   its counter does not exist, so the highest number already issued is read
   once and set as the floor. Numbering continues from there rather than
   restarting at 1. Nothing has to be run by hand.

   The scoping fixes from the previous version are kept: the series is per
   business and per financial year, and the Doc Setup lookup honours finYear.
   ========================================================================== */

export async function nextDocNumber(Model, field, docType, { businessId, locationId, finYear } = {}, session = null) {
  let prefix = '';
  let rawPrefix = '';
  let suffix = '';
  let pad = 4;
  let start = 1;
  let validity = 'Yearly';

  if (docType) {
    let setup = null;
    if (locationId) {
      setup = await DocSetup.findOne({
        documentType: docType,
        ...(businessId ? { $or: [{ businessId }, { companyId: businessId }] } : {}),
        locationId,
        ...(finYear ? { finYear } : {}),
        status: { $ne: false },
      }).lean().session(session ?? undefined);
    }

    if (!setup) {
      setup = await DocSetup.findOne({
        documentType: docType,
        ...(businessId ? { $or: [{ businessId }, { companyId: businessId }] } : {}),
        ...(finYear ? { finYear } : {}),
        /* an inactive setup is ignored - retiring a series should not silently
           keep issuing numbers from it */
        status: { $ne: false },
      }).lean().session(session ?? undefined);
    }

    if (setup) {
      rawPrefix = String(setup.prefix || '');
      prefix = expandTokens(rawPrefix, finYear);
      suffix = expandTokens(setup.suffix || '', finYear);
      pad = Number(setup.autoNumberLength) || 4;
      start = Number(setup.startFrom) || 1;
      validity = setup.validity || 'Yearly';
    }
  }

  /* ---- VALIDITY decides how often the running number restarts -----------

     The field has always been on the Doc Setup form (Never / Daily / Monthly
     / Yearly) but nothing read it: the counter key always carried finYear,
     so EVERY series reset each financial year regardless of what was
     configured - including the ones explicitly set to "Never".

     The period is part of the counter's identity, so a new period simply
     addresses a new counter and starts at `start`. Nothing has to run at
     midnight or at year end.

     A series that does not reset must not be scoped by finYear either, or
     "Never" would still restart in April. */
  const period = periodKey(validity, finYear);
  const scope = validity === 'Never'
    ? { businessId, locationId }
    : { businessId, locationId, finYear };

  /* the counter name carries the expanded prefix, so a Doc Setup change that
     alters the prefix mid-year starts that prefix's own series instead of
     continuing the old one's numbers under a new face */
  const name = 'doc:' + (docType || field) + ':' + (prefix || '-') + (period ? ':' + period : '');

  /* seedFloorOnce reads finYear off `scope`, which is exactly right here:
     a "Never" series has no finYear in its scope, so its floor is taken from
     the highest number ever issued under that prefix rather than from this
     year's alone. */
  await seedFloorOnce({ Model, field, prefix, rawPrefix, docType, validity, name, scope, start }, session);

  /* Start From raised on the Doc Setup master after the series has started
     (21-10-2026): seedFloorOnce only reads it when the counter is first
     created, so an edit later was ignored. $max lifts the counter to one below
     the new Start From when that is higher - the next document gets Start From.
     A LOWER Start From changes nothing, so no number is ever issued twice. */
  await ensureFloor(name, scope, Math.max(0, (Number(start) || 1) - 1), session);

  const seq = await reserveSequence(name, scope, 1, session);
  return prefix + String(seq).padStart(pad, '0') + suffix;
}

/* The slice of time a series restarts on.

     Never    - one continuous run, no period in the key
     Yearly   - the financial year already in the counter scope
     Monthly  - that year plus the calendar month
     Daily    - that year plus the date

    Monthly and Daily append to the financial year rather than replacing it,
    so two years' Januarys are different counters. */
function istDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const monthShort = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
  }).format(date);
  return { year, month, day, monthShort, ymd: `${year}-${month}-${day}`, ym: `${year}-${month}` };
}

function periodKey(validity, finYear) {
  const { ymd, ym } = istDateParts();
  switch (validity) {
    case 'Never': return '';
    case 'Daily': return String(finYear || '') + ':' + ymd;
    case 'Monthly': return String(finYear || '') + ':' + ym;
    case 'Yearly':
    default: return '';                 // finYear is already in the scope
  }
}

/* Next number in a prefixed series that does not come from Doc Setup - the
   GRT series, and anything else with a hard-coded prefix.

   Same guarantee as nextDocNumber: atomic, and seeded once from whatever is
   already on disk so an existing series continues rather than restarting. */
export async function nextSeriesNumber(Model, field, prefix, { scope = {}, pad = 3, start = 1 } = {}, session = null) {
  const name = 'series:' + prefix;
  const counterScope = { businessId: scope.businessId, locationId: scope.locationId, finYear: scope.finYear };

  await seedFloorOnce({ Model, field, prefix, name, scope: counterScope, start, extraFilter: scope }, session);

  const seq = await reserveSequence(name, counterScope, 1, session);
  return prefix + String(seq).padStart(pad, '0');
}

/* The number nextSeriesNumber WOULD issue, WITHOUT issuing it.

   Opening an Add dialog is not creating a document. The Delivery / LR screen
   used to fetch its Transaction No from nextSeriesNumber the moment the modal
   mounted, so every open - and every cancel - consumed a number: open, close,
   open again and the counter had walked LR/26/022 -> 023 -> 024 with nothing
   saved. A read has no business moving a sequence.

   This does the same arithmetic against the same counter but only reads:
   no $inc, no upsert, not even the migration seed. Two people previewing at
   once therefore see the same number, which is correct - a preview is a
   guess about the future, and the real number is reserved atomically at save
   time by nextSeriesNumber. Never store what this returns.

   Returns null when no series can be previewed. */
export async function previewSeriesNumber(Model, field, prefix, { scope = {}, pad = 3, start = 1 } = {}) {
  const counterScope = { businessId: scope.businessId, locationId: scope.locationId, finYear: scope.finYear };

  /* an un-seeded series has no counter yet, so fall back to the same floor
     seedFloorOnce would have written - read, not written */
  const seq = await peekSequence('series:' + prefix, counterScope)
    || await migrationFloor({ Model, field, prefix, scope: counterScope, start, extraFilter: scope });

  return prefix + String(seq + 1).padStart(pad, '0');
}

/* Lifts a series' counter so it can never reissue `value`.

   Needed because a document number typed by hand bypasses reserveSequence
   entirely. Save "LR/26/030" manually into a series sitting at 022 and,
   without this, auto-numbering would walk straight back up into it and
   collide. $max means it only ever moves forwards, so a manual number BELOW
   the counter changes nothing. */
export async function raiseSeriesFloor(prefix, { scope = {} } = {}, value = 0, session = null) {
  const n = Number(value) || 0;
  if (n <= 0) return;
  await ensureFloor('series:' + prefix, {
    businessId: scope.businessId, locationId: scope.locationId, finYear: scope.finYear,
  }, n, session);
}

/* Reserves a block of consecutive numbers in one call, for a screen that
   creates many documents at once. Returns an array of formatted numbers. */
export async function nextDocNumbers(Model, field, docType, scopeArgs = {}, count = 1, session = null) {
  const n = Math.max(1, Number(count) || 1);
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(await nextDocNumber(Model, field, docType, scopeArgs, session));
  return out;
}

/* ------------------------------------------------------------- internals -- */

/* Sets the counter's floor from the highest number already issued, but only
   the first time this series is seen. The check is a single indexed lookup on
   the counter, so the cost after migration is one small find per save. */
async function seedFloorOnce({ Model, field, prefix, rawPrefix = '', docType = '', validity = 'Yearly', name, scope, start, extraFilter = {} }, session = null) {
  const key = counterKey(name, scope);
  const existing = await Counter.findOne({ key }).select('_id').lean().session(session ?? undefined);
  if (existing) return;

  let floor = await migrationFloor({ Model, field, prefix, scope, start, extraFilter }, session);

  /* Continuous ("Never") series whose prefix carries a date token like [YY]:
     when the calendar year rolls over (e.g. 26/ -> 27/ on Jan 1), the new
     expanded counter key does not exist yet. Inherit the highest sequence from
     prior expanded counters and documents matching the same template so
     numbering continues seamlessly (26/0729 -> 27/0730) instead of falling
     back to Start From (27/0631). */
  if (validity === 'Never' && rawPrefix && rawPrefix !== prefix && docType) {
    const priorPrefixRx = '^' + escapeRegex('doc:' + docType + ':') + templatePrefixPattern(rawPrefix);
    const scopeTail = '|' + String(scope.businessId || '-') + '|' + String(scope.locationId || '-') + '|' + String(scope.finYear || '-');
    const priorCounters = await Counter.find({
      key: { $regex: priorPrefixRx + escapeRegex(scopeTail) + '$' },
    }).select('seq').lean().session(session ?? undefined);
    for (const c of priorCounters) {
      floor = Math.max(floor, Number(c?.seq) || 0);
    }

    const docRx = new RegExp('^' + templatePrefixPattern(rawPrefix) + '(\\d+)');
    const loc = extraFilter.locationId || scope.locationId;
    const priorDocs = await Model.find({
      [field]: { $regex: docRx.source },
      ...(scope.businessId ? { businessId: scope.businessId } : {}),
      ...(loc ? { locationId: loc } : {}),
    }).select(field).lean().session(session ?? undefined);
    for (const r of priorDocs) {
      const m = String(r[field] ?? '').match(docRx);
      const n = m ? parseInt(m[1], 10) : NaN;
      if (!Number.isNaN(n)) floor = Math.max(floor, n);
    }
  }

  await ensureFloor(name, scope, floor, session);
}

/* Converts a Doc Setup prefix template (e.g. "SF/[YY]/") into a regex matching
   any previously expanded version of that same template (e.g. "SF/\\d{2}/"). */
function templatePrefixPattern(template) {
  return String(template || '')
    .split(/(\[YYYY\]|\[YY\]|\[MMM\]|\[FYYYY\]|\[FYY\])/)
    .map((part) => {
      if (part === '[YYYY]') return '\\d{4}';
      if (part === '[YY]') return '\\d{2}';
      if (part === '[MMM]') return '[A-Za-z]{3}';
      if (part === '[FYYYY]') return '\\d{4}-\\d{4}';
      if (part === '[FYY]') return '\\d{2}-\\d{2}';
      return escapeRegex(part);
    })
    .join('');
}

/* Where an un-seeded series has to start from: the highest number already on
   disk, or one below Start From when nothing has been issued yet.

   Split out of seedFloorOnce so previewSeriesNumber can ask the same question
   without writing the answer down. */
async function migrationFloor({ Model, field, prefix, scope, start, extraFilter = {} }, session = null) {
  const loc = extraFilter.locationId || scope.locationId;
  const rows = await Model.find({
    [field]: { $regex: '^' + escapeRegex(prefix) },
    ...(scope.businessId ? { businessId: scope.businessId } : {}),
    ...(scope.finYear ? { finYear: scope.finYear } : {}),
    ...(loc ? { locationId: loc } : {}),
  }).select(field).lean().session(session ?? undefined);

  const highest = rows.reduce((max, r) => {
    /* strip the prefix, then take the leading digits - a suffix after the
       number ("GRC/26/001-A") must not turn the parse into NaN */
    const tail = String(r[field] ?? '').slice(prefix.length);
    const n = parseInt(tail.match(/^\d+/)?.[0] ?? '', 10);
    return Number.isNaN(n) ? max : Math.max(max, n);
  }, 0);

  /* Start From on the Doc Setup master is the number of the FIRST document,
     so the floor sits one below it. */
  return Math.max(highest, Math.max(0, (Number(start) || 1) - 1));
}

/* [MMM] [YY] [YYYY] [FYY] [FYYYY] as documented on the Doc Setup add form.
   Uses Asia/Kolkata (IST) calendar year for [YYYY] / [YY] (e.g. 2027 -> 27)
   and IST short month for [MMM]. For validity="Never", seedFloorOnce carries
   forward the highest prior sequence so Jan 1 rolls prefix 26/ -> 27/ while
   continuing the sequence uninterrupted (e.g. 26/0729 -> 27/0730). */
function expandTokens(prefix, finYear) {
  const { year: istYear, monthShort } = istDateParts();
  const fy = String(finYear || '').trim();
  const [fyStartRaw, fyEndRaw] = fy.split('-');
  const fyStart = /^\d{4}$/.test(fyStartRaw || '') ? fyStartRaw : '';
  const fyEnd = /^\d{4}$/.test(fyEndRaw || '') ? fyEndRaw : '';

  return prefix
    .replace(/\[MMM\]/g, monthShort)
    .replace(/\[YYYY\]/g, istYear)
    .replace(/\[YY\]/g, istYear.slice(2))
    .replace(/\[FYYYY\]/g, fy)
    .replace(/\[FYY\]/g, fyStart && fyEnd ? fyStart.slice(2) + '-' + fyEnd.slice(2) : fy);
}

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

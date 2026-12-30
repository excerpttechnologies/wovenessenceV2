/* ==========================================================================
   90x68 MM ZPL PRINTER CONFIGURATION & GENERATOR
   Reference Baseline: 90x68 PRN FILE (2).prn
   Target Printer: Box XP / BOXP BP 4304e (300 DPI) — ZPL compatible
   ========================================================================== */

import {
  formatLabelPrice,
  toLabelData,
  resolveLabelMode,
  LABEL_MODE,
  batchAvailableQty,
  createBatchSequenceLabel,
} from '@/lib/barcodeLabelPrint';
import { canonicalBarcodeValue, isComposedBarcodeValue } from '@/lib/barcodeValue';

export function mmToDots(mm, dpi = 300) {
  const safeMm = Math.max(10, Number(mm) || 0);
  const safeDpi = Math.max(150, Number(dpi) || 300);
  return Math.round((safeMm / 25.4) * safeDpi);
}

function signedMmToDots(mm, dpi = 300) {
  const safeMm = Number(mm) || 0;
  const safeDpi = Math.max(150, Number(dpi) || 300);
  return Math.round((safeMm / 25.4) * safeDpi);
}

export const REFERENCE_PRN_CONFIG = {
  labelWidthMm: 90,
  labelHeightMm: 68,
  labelGapMm: 2,
  dpi: 300,
  printWidth: mmToDots(90, 300), // ^PW1063 (90mm at 300 DPI — feed width)
  labelLength: mmToDots(68, 300), // ^LL803 (68mm at 300 DPI — feed length)
  horizontalOffsetMm: 0,
  verticalOffsetMm: 0,
  printDarkness: 10, // ^MD10 (crisp contrast without thermal bar bleed)
  printSpeed: 4, // ^PR4 (standard crisp thermal speed)
  barcodeType: 'Code 128',
  barcodeHeight: 112, // 112 dots (~9.5mm) — fits cleanly below top golden branding
  barcodeModuleWidth: 4, // ^BY4 (~13.3 mil open bars; auto-steps cleanly for composed values)
  barcodeOrientation: 'R', // 90° CW — matches physical preprinted sticker feed direction
  rateFontH: 50, // Large bold left-aligned RATE line
  rateFontW: 54,
  barcodeTextH: 38, // Bold barcode number line
  barcodeTextW: 42,
  idSpacing: 8, // mm — spacing between barcode number and reference
  printerModel: 'BOXP BP 4304e (300 dpi) - ZPL',
  connectionMode: 'browser_print', // 'browser_print' | 'download_prn' | 'visual_print'
  networkIp: '',
  networkPort: 9100,
  defaultCopies: 1,
  layoutMode: 'exact_prn', // Preprinted Woven Essence 90×68 sticker (bottom-right white area ONLY)
};

export const DEFAULT_BOXP_CONFIG = {
  ...REFERENCE_PRN_CONFIG,
  layoutMode: 'exact_prn',
  barcodeOrientation: 'R',
};

export const DEFAULT_TSC_SINGLE_CONFIG = {
  ...DEFAULT_BOXP_CONFIG,
  printerModel: 'TSC TE310',
};

export const DEFAULT_ZPL_CONFIG = {
  ...DEFAULT_BOXP_CONFIG,
};

const STORAGE_KEY = 'groo_zpl_printer_config_90x68';
const BOXP_STORAGE_KEY = 'groo_boxp_preprinted_config_90x68';
const TSC_SINGLE_STORAGE_KEY = 'groo_tsc_single_preprinted_config_90x68';

function normalizeZplConfig(raw, base = DEFAULT_ZPL_CONFIG) {
  const merged = { ...base, ...(raw || {}) };
  const dpi = Number(merged.dpi) || 300;
  const labelWidthMm = Math.max(25, Math.min(150, Number(merged.labelWidthMm) || 90));
  const labelHeightMm = Math.max(20, Math.min(150, Number(merged.labelHeightMm) || 68));
  const labelGapMm = Math.max(0, Math.min(10, Number(merged.labelGapMm ?? 2)));
  const expectedW = mmToDots(labelWidthMm, dpi);
  const expectedH = mmToDots(labelHeightMm, dpi);
  // Respect explicit printWidth only when it matches current dimensions within a reasonable band
  const rawPw = Number(merged.printWidth);
  const printWidth = Number.isFinite(rawPw) && rawPw >= Math.round(expectedW * 0.5) && rawPw <= Math.round(expectedW * 1.2)
    ? Math.round(rawPw)
    : expectedW;
  const rawLl = Number(merged.labelLength);
  const labelLength = Number.isFinite(rawLl) && rawLl >= Math.round(expectedH * 0.5) && rawLl <= Math.round(expectedH * 1.2)
    ? Math.round(rawLl)
    : expectedH;
  const layoutMode = ['preview_match', 'exact_prn', 'rotated_full'].includes(merged.layoutMode)
    ? merged.layoutMode
    : 'exact_prn';
  const barcodeOrientation = layoutMode === 'preview_match' ? 'N' : 'R';
  const printSpeed = merged.printSpeed ? Math.max(2, Math.min(6, Math.round(Number(merged.printSpeed) || 4))) : 4;
  return {
    ...merged,
    dpi,
    labelWidthMm,
    labelHeightMm,
    labelGapMm,
    printWidth,
    labelLength,
    horizontalOffsetMm: Math.max(-15, Math.min(15, Number(merged.horizontalOffsetMm) || 0)),
    verticalOffsetMm: Math.max(-15, Math.min(15, Number(merged.verticalOffsetMm) || 0)),
    printDarkness: Math.max(0, Math.min(30, Number(merged.printDarkness ?? 10))),
    printSpeed,
    barcodeModuleWidth: Math.max(1, Math.min(6, Math.round(Number(merged.barcodeModuleWidth) || 4))),
    barcodeHeight: Math.max(40, Math.min(200, Math.round(Number(merged.barcodeHeight) || 112))),
    layoutMode,
    barcodeOrientation,
  };
}

export function loadZplConfig() {
  if (typeof window === 'undefined') return { ...DEFAULT_ZPL_CONFIG };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ZPL_CONFIG };
    return normalizeZplConfig(JSON.parse(raw), DEFAULT_ZPL_CONFIG);
  } catch (e) {
    console.warn('Failed to load ZPL printer config from localStorage:', e);
    return { ...DEFAULT_ZPL_CONFIG };
  }
}

export function saveZplConfig(config) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeZplConfig(config, DEFAULT_ZPL_CONFIG)));
  } catch (e) {
    console.error('Failed to save ZPL printer config:', e);
  }
}

/**
 * Dedicated BOXP BP 4304e persistence — completely isolated from TSC and generic Zebra ZPL.
 */
export function loadBoxpZplConfig() {
  if (typeof window === 'undefined') return { ...DEFAULT_BOXP_CONFIG };
  try {
    const raw = localStorage.getItem(BOXP_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BOXP_CONFIG };
    return normalizeZplConfig(JSON.parse(raw), DEFAULT_BOXP_CONFIG);
  } catch (e) {
    console.warn('Failed to load BOXP printer config from localStorage:', e);
    return { ...DEFAULT_BOXP_CONFIG };
  }
}

export function saveBoxpZplConfig(config) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(BOXP_STORAGE_KEY, JSON.stringify(normalizeZplConfig(config, DEFAULT_BOXP_CONFIG)));
  } catch (e) {
    console.error('Failed to save BOXP printer config:', e);
  }
}

export function resetBoxpZplConfig() {
  saveBoxpZplConfig(DEFAULT_BOXP_CONFIG);
  return { ...DEFAULT_BOXP_CONFIG };
}

/**
 * Dedicated TSC Single Label (90×68 mm) persistence — isolated from BOXP,
 * generic Zebra ZPL, and TSC Dual-column (50×40 mm).
 */
export function loadTscSingleConfig() {
  if (typeof window === 'undefined') return { ...DEFAULT_TSC_SINGLE_CONFIG };
  try {
    const raw = localStorage.getItem(TSC_SINGLE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TSC_SINGLE_CONFIG };
    return normalizeZplConfig(JSON.parse(raw), DEFAULT_TSC_SINGLE_CONFIG);
  } catch (e) {
    console.warn('Failed to load TSC Single Label config from localStorage:', e);
    return { ...DEFAULT_TSC_SINGLE_CONFIG };
  }
}

export function saveTscSingleConfig(config) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TSC_SINGLE_STORAGE_KEY, JSON.stringify(normalizeZplConfig(config, DEFAULT_TSC_SINGLE_CONFIG)));
  } catch (e) {
    console.error('Failed to save TSC Single Label config:', e);
  }
}

export function resetTscSingleConfig() {
  saveTscSingleConfig(DEFAULT_TSC_SINGLE_CONFIG);
  return { ...DEFAULT_TSC_SINGLE_CONFIG };
}

export function resetZplConfigToPrnReference() {
  saveZplConfig(REFERENCE_PRN_CONFIG);
  return { ...REFERENCE_PRN_CONFIG };
}

export function resetZplConfigToOptimized() {
  saveZplConfig(DEFAULT_ZPL_CONFIG);
  return { ...DEFAULT_ZPL_CONFIG };
}

/**
 * Clean strings for safe ZPL output (^ and ~ are control characters in ZPL).
 */
export function zplClean(val, maxLen = 45) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/[\^~]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Dynamic-programming Code 128 subset B/C encoder for ZPL II (^BC).
 *
 * Uses Subset B by default (supports ALL printable ASCII: upper, lower, digits,
 * `*`, `-`, `.`, `/` without ever mutating case) and switches to Subset C (`>5`)
 * for digit pairs only when switching strictly saves modules, switching back
 * cleanly via `>6`. Starts in Subset C (`>9`) if starting with >=4 digits.
 *
 * Returns `{ zplData, modules }` where `modules` includes Start + Data +
 * Checksum + Stop (11*N + 2), so callers can verify label fit accurately.
 */
export function encodeCode128ForZpl(barcodeStr) {
  if (!barcodeStr) return { zplData: '', modules: 0 };
  const clean = String(barcodeStr)
    .replace(/[\^~\x00-\x1f\x7f-\uffff]/g, '')
    .trim();
  if (!clean) return { zplData: '', modules: 0 };

  const n = clean.length;
  const INF = 1e9;
  // State 0 = Subset B, State 1 = Subset C
  const dp = Array.from({ length: n + 1 }, () => [INF, INF]);
  const prev = Array.from({ length: n + 1 }, () => [null, null]);

  // Base cost at i=0 includes Start symbol (1 codeword each)
  dp[0][0] = 1; // Start B (default when no leading >9 prefix)
  dp[0][1] = 1; // Start C (>9 prefix)

  const isDigit = (ch) => ch >= '0' && ch <= '9';

  for (let i = 0; i < n; i++) {
    // Transitions from Subset B
    if (dp[i][0] < INF) {
      // Stay in Subset B (1 char = 1 codeword; ZPL literal '>' escapes as '>0')
      const nextB = dp[i][0] + 1;
      if (nextB < dp[i + 1][0]) {
        dp[i + 1][0] = nextB;
        prev[i + 1][0] = { fromState: 0, fromIdx: i, token: clean[i] === '>' ? '>0' : clean[i] };
      }
      // Switch B -> C for a 2-digit pair (+1 codeword for >5, +1 for pair)
      if (i + 1 < n && isDigit(clean[i]) && isDigit(clean[i + 1])) {
        const nextC = dp[i][0] + 2;
        if (nextC < dp[i + 2][1]) {
          dp[i + 2][1] = nextC;
          prev[i + 2][1] = { fromState: 0, fromIdx: i, token: `>5${clean.slice(i, i + 2)}` };
        }
      }
    }

    // Transitions from Subset C
    if (dp[i][1] < INF) {
      // Continue in Subset C for a 2-digit pair (+1 codeword)
      if (i + 1 < n && isDigit(clean[i]) && isDigit(clean[i + 1])) {
        const nextC = dp[i][1] + 1;
        if (nextC < dp[i + 2][1]) {
          dp[i + 2][1] = nextC;
          prev[i + 2][1] = { fromState: 1, fromIdx: i, token: clean.slice(i, i + 2) };
        }
      }
      // Switch C -> B for 1 char (+1 codeword for >6, +1 for char)
      const nextB = dp[i][1] + 2;
      if (nextB < dp[i + 1][0]) {
        dp[i + 1][0] = nextB;
        prev[i + 1][0] = { fromState: 1, fromIdx: i, token: `>6${clean[i] === '>' ? '>0' : clean[i]}` };
      }
    }
  }

  // Prefer Subset B on exact ties (avoids unnecessary >9 / >5 / >6 switches)
  let state = dp[n][1] < dp[n][0] ? 1 : 0;
  const codewords = dp[n][state];
  const tokens = [];
  let idx = n;
  while (idx > 0) {
    const step = prev[idx][state];
    tokens.push(step.token);
    state = step.fromState;
    idx = step.fromIdx;
  }
  tokens.reverse();
  if (state === 1) tokens.unshift('>9'); // Started in Subset C

  // Total modules = (Start + Data codewords + Checksum + Stop)*11 + Stop trailing 2
  const modules = (codewords + 2) * 11 + 2;
  return { zplData: tokens.join(''), modules };
}

export function formatCode128Zpl(barcodeStr) {
  return encodeCode128ForZpl(barcodeStr).zplData;
}

/**
 * Compute printable module width (^BY) and start coordinate along the bar axis
 * so the barcode + Code 128 check/stop + quiet zones NEVER overflow the physical
 * label edge (e.g. 68mm = 803 dots on BOXP BP 4304e at 300 DPI).
 */
function fitBarcodePlacement({
  modules,
  preferredModuleWidth = 4,
  preferredOrigin = 177,
  axisLimit = 803,
  minQuietDots = 36,
}) {
  const safeMods = Math.max(11, Number(modules) || 101);
  const startWidth = Math.min(6, Math.max(1, Number(preferredModuleWidth) || 3));
  let chosenW = 1;
  for (let w = startWidth; w >= 1; w--) {
    const quiet = Math.max(minQuietDots, 10 * w);
    if (safeMods * w <= axisLimit - 2 * quiet) {
      chosenW = w;
      break;
    }
  }

  const barDots = safeMods * chosenW;
  const quiet = Math.max(minQuietDots, 10 * chosenW);
  const maxEnd = axisLimit - quiet;
  let origin = preferredOrigin;

  if (origin + barDots > maxEnd) {
    // Shift upward/leftward to keep full barcode and symmetric quiet zones inside label
    const maxStart = Math.max(quiet, maxEnd - barDots);
    const centered = Math.max(quiet, Math.floor((axisLimit - barDots) / 2));
    origin = Math.min(maxStart, centered);
  }

  return { moduleWidth: chosenW, origin, barDots };
}

/**
 * Extract label data for the ZPL template from a barcode row.
 * Returns all the fields the ZPL templates need.
 */
function extractLabelFields(row, config) {
  const label = toLabelData(row);

  // Barcode number — the unit's own number, e.g. "11A1833" (never duplicate composed value here)
  const rawUnitNo = zplClean(
    label.barcodeNo || (!isComposedBarcodeValue(row.barcodeNo) ? row.barcodeNo : '') || '',
    120
  );

  // Barcode generated reference — canonical SUPPLIER*GRC*BILL*SERIAL (no extra spaces)
  let rawGenerated = canonicalBarcodeValue(label.barcodeGenerated || row.barcodeGenerated || '');
  if (!rawGenerated && isComposedBarcodeValue(row.barcodeNo)) {
    rawGenerated = canonicalBarcodeValue(row.barcodeNo);
  }
  if (rawGenerated.includes('*')) {
    const parts = rawGenerated.split('*').filter(Boolean);
    if (parts.length === 3) {
      const unitPart = String(row.qty || row.serialNo || row.billSlNo || row.seq || '1').trim();
      rawGenerated = canonicalBarcodeValue(`${parts[0]}*${parts[1]}*${parts[2]}*${unitPart}`);
    }
  }

  // Avoid printing the exact same composed string twice on ^FT295 and ^FT292
  const barcodeNo = rawUnitNo || zplClean(rawGenerated, 120);
  const barcodeGenerated = rawUnitNo && rawGenerated && rawGenerated !== barcodeNo
    ? zplClean(rawGenerated, 120)
    : '';

  // Barcode reference — the composed value for display under the barcode
  const barcodeReference = zplClean(
    canonicalBarcodeValue(label.barcodeReference || rawGenerated || ''),
    120
  );

  // Detail fields — normalize stray spaces around commas and trailing commas without altering DB
  const rawDescription = String(
    row.printDescription || row.supplierDescription || row.itemName || label.description || 'ITEM'
  )
    .replace(/\s+,/g, ',')
    .replace(/,\s*/g, ', ')
    .replace(/,\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const description = zplClean(rawDescription || 'ITEM', Math.max(84, rawDescription.length)).toUpperCase();
  const category = zplClean(row.subGroupName || row.groupName || row.category || '', 20);

  // Left column: HSN, with the Cost Code directly below it
  const hsn = zplClean(row.hsn || label.hsn || '', 14);
  const costCode = zplClean(
    row.encodedPurRate || row.encodedPurchaseRate || row.purRateCode || label.encodedCostPrice || '',
    12
  );

  // Middle column: Fabric Code (item code) with Quantity below - unchanged
  const itemCode = zplClean(row.itemCode || label.itemCode || '', 16);
  const qty = String(row.qty ?? label.quantity ?? 1);
  const uomRaw = String(row.uom || row.uomType || label.unit || 'PC').trim().toUpperCase();
  const uom = uomRaw === 'PC(S)' || uomRaw === 'PCS' ? 'PC' : uomRaw;
  const qtyText = zplClean(`${qty} ${uom}`, 16);

  // Right column: Offer Price only - no supplier code, no serial, no RSP text
  const offerPriceText = zplClean(
    row.offerPrice ? formatLabelPrice(row.offerPrice) : '',
    12
  );

  // RATE line - unchanged, never derived from the offer price
  const retailPrice = formatLabelPrice(row.retailPrice || row.rsp || label.retailPrice || 0);
  const rateText = `RATE:${retailPrice}/-`;

  // The barcode PAYLOAD — what the scanner reads.
  // Encode ONLY the unit's own barcodeNo (e.g. "10A1800"), or canonical
  // composed reference (e.g. "G1328*05201*1*4") when barcodeNo is absent.
  // Keeping extra cost/RSP segments out keeps Code 128 bars wide (^BY4 / ^BY3)
  // and uncongested so every 300 DPI thermal label scans cleanly.
  const payload = rawUnitNo || zplClean(rawGenerated, 120);
  const { zplData: barcodeData, modules: barcodeModules } = encodeCode128ForZpl(payload);

  return {
    barcodeNo, barcodeGenerated, barcodeReference, barcodeData, barcodeModules,
    description, category,
    hsn, costCode,
    itemCode, qtyText,
    offerPriceText,
    rateText,
  };
}

function buildZplSetupHeader(config) {
  const dpi = Number(config.dpi) || 300;
  const pw = Number(config.printWidth) || mmToDots(config.labelWidthMm || 90, dpi);
  const ll = Number(config.labelLength) || mmToDots(config.labelHeightMm || 68, dpi);
  const md = config.printDarkness !== undefined && config.printDarkness !== null && config.printDarkness !== ''
    ? Math.max(0, Math.min(30, Number(config.printDarkness) ?? 10))
    : 10;
  const speedLine = config.printSpeed ? `^PR${Math.max(2, Math.min(6, Number(config.printSpeed) || 4))}\n` : '';
  return `^XA
^SZ2^JMA
^MCY^PMN
^PW${pw}^LL${ll}^MTT
^MNM^MMT
^MD${md}
${speedLine}^JZY
^LH0,0^LRN
^XZ`;
}

/**
 * Word-wrap text into as many lines as needed so ZERO characters are ever
 * truncated. Hard-splits only a single token longer than `maxCharsPerLine`,
 * carrying its full remainder onto subsequent lines.
 */
function wrapDescriptionText(text, maxCharsPerLine = 32) {
  const clean = String(text || '').trim();
  const limit = Math.max(6, Math.floor(Number(maxCharsPerLine) || 32));
  if (!clean) return [''];
  if (clean.length <= limit) return [clean];

  const words = clean.split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    let remaining = word;
    while (remaining.length > limit) {
      if (current) {
        lines.push(current);
        current = '';
      }
      lines.push(remaining.slice(0, limit));
      remaining = remaining.slice(limit);
    }
    if (!remaining) continue;
    const candidate = current ? `${current} ${remaining}` : remaining;
    if (candidate.length <= limit) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = remaining;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [clean];
}

/**
 * Pick the largest bold font (<= baseH × baseW) whose complete wrapped lines
 * fit cleanly inside `availW × bandHeight` with ZERO truncation and ZERO
 * overlap against adjacent label rows.
 */
function fitDescriptionLines(text, availW, bandHeight, {
  baseH = 30,
  baseW = 31,
  minH = 12,
  minW = 12,
  lineGap = 4,
  charWidthFactor = 0.68,
} = {}) {
  const aspect = baseH > 0 ? baseW / baseH : 1;
  let best = null;
  for (let h = Math.round(baseH); h >= minH; h -= 1) {
    const w = Math.max(minW, Math.round(h * aspect));
    const gap = h >= 26 ? lineGap : h >= 18 ? Math.max(2, lineGap - 1) : 1;
    const maxChars = Math.max(6, Math.floor(availW / (w * charWidthFactor)));
    const lines = wrapDescriptionText(text, maxChars);
    const totalHeight = lines.length * h + Math.max(0, lines.length - 1) * gap;
    best = { lines, fontH: h, fontW: w, lineGap: gap, totalHeight };
    if (totalHeight <= bandHeight) return best;
  }
  return best || { lines: [''], fontH: minH, fontW: minW, lineGap: 1, totalHeight: minH };
}

/**
 * Generate ZPL commands for one label.
 *
 * Layout modes:
 *   exact_prn      — DEFAULT for BOXP BP 4304e preprinted 90×68mm sticker.
 *                    90° CW rotated (^BCR / ^A0R). Leaves the top preprinted
 *                    golden branding area (X >= 490) and left vertical strip
 *                    (Y < 177) completely BLANK. Prints all 8 rows inside the
 *                    bottom-right white area (X: 22..486, Y: 177..782) with
 *                    guaranteed non-overlapping coordinates across all labels.
 *   rotated_full   — Legacy 90° rotated layout across full width (plain stock).
 *   preview_match  — Upright 0° layout across full 90×68mm (plain stock only).
 */
export function generateSingleLabelZpl(row, cfg = DEFAULT_ZPL_CONFIG, copies = 1) {
  const config = normalizeZplConfig(cfg, DEFAULT_ZPL_CONFIG);
  const f = extractLabelFields(row, config);
  const numCopies = Math.max(1, Number(copies) || Number(row.copies) || config.defaultCopies || 1);
  const mode = config.layoutMode || 'exact_prn';
  const dpi = config.dpi;
  const pw = config.printWidth;
  const ll = config.labelLength;
  const offX = signedMmToDots(config.horizontalOffsetMm, dpi);
  const offY = signedMmToDots(config.verticalOffsetMm, dpi);
  const clampX = (x) => Math.max(0, Math.min(pw - 1, Math.round(x + offX)));
  const clampY = (y) => Math.max(0, Math.min(ll - 1, Math.round(y + offY)));

  // ── 1. PREPRINTED WOVEN ESSENCE 90×68 STICKER (DEFAULT) ─────────────────
  // Physical upright sticker: 68mm wide (Y: 0..803) × 90mm tall (X: 1063..0).
  //   Section A (TOP golden branding):   X = 490..1063  -> BLANK
  //   Section B (LEFT vertical strip):   Y = 0..177     -> BLANK
  //   Section C (WHITE printable box):   X = 22..486, Y = 177..782
  //
  // All 8 rows use fixed ^FO / ^FT coordinates so consecutive labels
  // (e.g. 12A5075–12A5079) print with 100% identical alignment and ZERO overlap.
  if (mode === 'exact_prn') {
    const sx = pw / 1063;
    const sy = ll / 803;
    const px = (v) => Math.round(v * sx);
    const py = (v) => Math.round(v * sy);
    const pf = (v, min = 18) => Math.max(min, Math.round(v * Math.min(sx, sy)));

    // Left boundary of white printable box (clears preprinted left vertical strip)
    const leftY = py(177);
    const rightLimitY = Math.max(leftY + 200, ll - py(21)); // ~782 at 300 DPI
    const availW = rightLimitY - leftY; // ~605 dots (51.2 mm)

    // ROW 1 — Code 128 Barcode (left-aligned inside white box, below golden strip)
    const bcHeight = Math.max(60, Math.min(px(116), Math.round((Number(config.barcodeHeight) || 112) * sx)));
    const bcX = clampX(px(486) - bcHeight); // top of bars always stays at X <= 486 (below golden strip)
    const bcFit = fitBarcodePlacement({
      modules: f.barcodeModules,
      preferredModuleWidth: config.barcodeModuleWidth || 4,
      preferredOrigin: leftY,
      axisLimit: ll,
      minQuietDots: py(21),
    });
    const bcY = clampY(Math.max(leftY, Math.min(bcFit.origin, rightLimitY - bcFit.barDots)));

    // ROW 2 — Barcode Number (large bold, left) + Generated Reference (bold, right on same row)
    const idFontH = pf(Math.min(40, config.barcodeTextH || 38), 22);
    const idFontW = pf(Math.min(44, config.barcodeTextW || 42), 20);
    const refFontH = pf(27, 18);
    const refFontW = pf(29, 18);
    const idBaselineX = clampX(px(316)); // top = 316+38 = 354, >= 20 dots clear below barcode (374)
    const estNoW = Math.round(f.barcodeNo.length * idFontW * 0.65);
    const estRefW = Math.round(f.barcodeGenerated.length * refFontW * 0.58);
    const refY = clampY(
      Math.max(
        leftY + estNoW + py(32),
        rightLimitY - estRefW
      )
    );

    // ROW 4 — HSN (left) | Item Code (mid, bold)
    const detailFontH = pf(27, 18);
    const detailFontW = pf(29, 18);
    const row4X = clampX(px(196));
    const midColY = clampY(leftY + Math.round(availW * 0.40)); // ~419

    // ROW 3 — Product Description (uppercase, bold, ~12% smaller base font,
    // dynamic multi-line fit — prints EVERY character inside reserved band
    // between ROW 2 baseline (idBaselineX) and ROW 4 top (row4X + detailFontH))
    const descBandTop = idBaselineX - px(4);
    const descBandBottom = row4X + detailFontH + px(4);
    const descBandH = Math.max(px(40), descBandTop - descBandBottom);
    const descFit = fitDescriptionLines(f.description, availW, descBandH, {
      baseH: pf(30, 14),
      baseW: pf(31, 14),
      minH: pf(12, 10),
      minW: pf(12, 10),
      lineGap: Math.max(2, px(4)),
      charWidthFactor: 0.68,
    });
    const descTopPad = Math.max(0, Math.floor((descBandH - descFit.totalHeight) / 2));
    const descFirstBaselineX = clampX(descBandTop - descTopPad - descFit.fontH);

    // ROW 5 — Cost Code (left) | Qty/UOM (mid, bold) | Offer Price (right)
    const row5X = clampX(px(156));
    const rightColY = clampY(leftY + Math.round(availW * 0.77)); // ~643

    // ROW 6 — RATE (LARGE, BOLD, LEFT-ALIGNED — matches physical reference sticker)
    const rateFontH = pf(Math.min(52, config.rateFontH || 50), 28);
    const rateFontW = pf(Math.min(58, config.rateFontW || 54), 26);
    const rateX = clampX(px(92)); // top = 92+50 = 142, clear below row 5 (156)

    // ROW 7 — (Inclusive all taxes) (left) | DRY WASH ONLY (right)
    const footerFontH = pf(24, 16);
    const footerFontW = pf(26, 16);
    const row7X = clampX(px(55));
    const washY = clampY(rightLimitY - Math.round('DRY WASH ONLY'.length * footerFontW * 0.62));

    // ROW 8 — Disclaimer (left)
    const row8X = clampX(px(22));
    const discFontH = pf(22, 16);
    const discFontW = pf(23, 16);

    const out = [
      '^XA',
      `^PW${pw}^LL${ll}^LH0,0^CI0`,
      `^FO${bcX},${bcY}`,
      `^BY${bcFit.moduleWidth}^BCR,${bcHeight},N,N^FD${f.barcodeData}^FS`,
      `^FT${idBaselineX},${clampY(leftY)}`,
      `^A0R,${idFontH},${idFontW}^FD${f.barcodeNo}^FS`,
    ];

    if (f.barcodeGenerated) {
      out.push(`^FT${idBaselineX},${refY}`);
      out.push(`^A0R,${refFontH},${refFontW}^FD${f.barcodeGenerated}^FS`);
    }

    descFit.lines.forEach((line, i) => {
      const lineX = clampX(descFirstBaselineX - i * (descFit.fontH + descFit.lineGap));
      out.push(`^FT${lineX},${clampY(leftY)}`);
      out.push(`^A0R,${descFit.fontH},${descFit.fontW}^FD${line}^FS`);
    });

    out.push(
      `^FT${row4X},${clampY(leftY)}`,
      `^A0R,${detailFontH},${detailFontW}^FD${f.hsn}^FS`,
      `^FT${row4X},${midColY}`,
      `^A0R,${detailFontH},${detailFontW}^FD${f.itemCode}^FS`,
      `^FT${row5X},${clampY(leftY)}`,
      `^A0R,${detailFontH},${detailFontW}^FD${f.costCode}^FS`,
      `^FT${row5X},${midColY}`,
      `^A0R,${detailFontH},${detailFontW}^FD${f.qtyText}^FS`
    );

    if (f.offerPriceText) {
      out.push(`^FT${row5X},${rightColY}`);
      out.push(`^A0R,${detailFontH},${detailFontW}^FD${f.offerPriceText}^FS`);
    }

    out.push(
      `^FT${rateX},${clampY(leftY)}`,
      `^A0R,${rateFontH},${rateFontW}^FD${f.rateText}^FS`,
      `^FT${row7X},${clampY(leftY)}`,
      `^A0R,${footerFontH},${footerFontW}^FD(Inclusive all taxes)^FS`,
      `^FT${row7X},${washY}`,
      `^A0R,${footerFontH},${footerFontW}^FDDRY WASH ONLY^FS`,
      `^FT${row8X},${clampY(leftY)}`,
      `^A0R,${discFontH},${discFontW}^FDNo exchange, No Guarantee, No Return^FS`,
      `^PQ${numCopies},0,1,Y`,
      '^XZ'
    );

    return out.join('\n');
  }

  // ── 2. LEGACY ROTATED FULL MODE (90° Rotated, opt-in only) ──────────────
  if (mode === 'rotated_full') {
    const bcFit = fitBarcodePlacement({
      modules: f.barcodeModules,
      preferredModuleWidth: config.barcodeModuleWidth || 4,
      preferredOrigin: 120,
      axisLimit: ll,
    });
    const bcHeight = Math.min(140, Number(config.barcodeHeight) || 120);
    const bcX = Math.max(820, pw - bcHeight - 48);
    const idX = bcX - 58;
    const idGapDots = Math.max(36, Math.round(f.barcodeNo.length * 32) + 48);
    const refY = Math.min(Math.max(440, 64 + idGapDots), Math.max(64, ll - 320));
    const descMaxW = Math.max(200, ll - 128);
    const rotDescBandTop = idX - 4;
    const rotDescBandBottom = 570 + 26 + 6;
    const rotDescBandH = Math.max(60, rotDescBandTop - rotDescBandBottom);
    const rotDescFit = fitDescriptionLines(f.description, descMaxW, rotDescBandH, {
      baseH: 34,
      baseW: 32,
      minH: 12,
      minW: 12,
      lineGap: 3,
      charWidthFactor: 0.68,
    });
    const rotDescTopPad = Math.max(0, Math.floor((rotDescBandH - rotDescFit.totalHeight) / 2));
    const rotDescFirstX = rotDescBandTop - rotDescTopPad - rotDescFit.fontH;
    const rotDescBlock = rotDescFit.lines
      .map((line, i) => `^FT${clampX(rotDescFirstX - i * (rotDescFit.fontH + rotDescFit.lineGap))},${clampY(64)}^A0R,${rotDescFit.fontH},${rotDescFit.fontW}^FD${line}^FS`)
      .join('\n');
    return `^XA
^PW${pw}
^LL${ll}
^LH0,0
^CI0
^FO${clampX(bcX)},${clampY(bcFit.origin)}^BY${bcFit.moduleWidth}^BCR,${bcHeight},N,N^FD${f.barcodeData}^FS
^FT${clampX(idX)},${clampY(64)}^A0R,${config.barcodeTextH || 38},${config.barcodeTextW || 36}^FD${f.barcodeNo}^FS
^FT${clampX(idX)},${clampY(refY)}^A0R,28,28^FD${f.barcodeGenerated}^FS
${rotDescBlock}
^FT${clampX(570)},${clampY(64)}^A0R,26,28^FD${f.category}^FS
^FT${clampX(490)},${clampY(64)}^A0R,28,28^FD${f.hsn}^FS
^FT${clampX(490)},${clampY(380)}^A0R,28,28^FD${f.itemCode}^FS
^FT${clampX(410)},${clampY(64)}^A0R,28,28^FD${f.costCode}^FS
^FT${clampX(410)},${clampY(380)}^A0R,28,28^FD${f.qtyText}^FS
^FT${clampX(410)},${clampY(620)}^A0R,28,28^FD${f.offerPriceText}^FS
^FT${clampX(270)},${clampY(64)}^A0R,${config.rateFontH || 52},${config.rateFontW || 48}^FD${f.rateText}^FS
^FT${clampX(185)},${clampY(64)}^A0R,24,24^FD(Inclusive all taxes)^FS
^FT${clampX(185)},${clampY(480)}^A0R,24,24^FDDRY WASH ONLY^FS
^FT${clampX(95)},${clampY(64)}^A0R,24,24^FDNo exchange, No Guarantee, No Return^FS
^PQ${numCopies},0,1,Y
^XZ`;
  }

  // ── 3. UPRIGHT HORIZONTAL LAYOUT (DEFAULT FOR BOXP BP 4304e) ────────────
  // Orientation N (0°). Every band has dedicated non-overlapping Y coordinates,
  // scales proportionally to any labelWidthMm x labelHeightMm @ dpi, applies
  // optional H/V offsets, wraps long descriptions inside a 2-line ^FB block,
  // and keeps Code 128 bars + quiet zones strictly inside the printable area.
  const sx = pw / 1063;
  const sy = ll / 803;
  const px = (v) => Math.round(v * sx);
  const py = (v) => Math.round(v * sy);
  const pf = (v, min = 16) => Math.max(min, Math.round(v * Math.min(sx, sy)));

  const marginX = Math.max(24, px(36));
  const usableW = Math.max(120, pw - marginX * 2);

  // 1. Code 128 Barcode — centered at top with generous quiet zone
  const rawBcY = py(36);
  const bcHeight = Math.max(60, Math.min(py(160), Math.round((Number(config.barcodeHeight) || 144) * sy)));
  const bcY = clampY(rawBcY);
  const bcFitH = fitBarcodePlacement({
    modules: f.barcodeModules,
    preferredModuleWidth: config.barcodeModuleWidth || 4,
    preferredOrigin: marginX,
    axisLimit: pw,
    minQuietDots: marginX,
  });
  // Center the fitted barcode cleanly across the full label width
  const bcOriginX = clampX(Math.max(marginX, Math.floor((pw - bcFitH.barDots) / 2)));

  // 2. Identifier Row — barcodeNo (left) + generated reference (right), zero overlap
  const idRowY = clampY(rawBcY + bcHeight + py(26)); // clear gap below bars
  const idFontH = pf(config.barcodeTextH || 40, 20);
  const idFontW = pf(config.barcodeTextW || 36, 18);
  const refFontH = pf(Math.max(24, Math.round((config.barcodeTextH || 40) * 0.78)), 18);
  const refFontW = pf(Math.max(22, Math.round((config.barcodeTextW || 36) * 0.78)), 16);
  const idGap = Math.max(16, px(Math.round((Number(config.idSpacing) || 8) * (dpi / 25.4) * 0.25)));
  const hasRef = Boolean(f.barcodeGenerated);
  const idLeftW = hasRef ? Math.round(usableW * 0.42) : usableW;
  const idRightW = hasRef ? Math.max(100, usableW - idLeftW - idGap) : 0;

  // 3. Description Block — dynamic multi-line centered block (uppercase, bold, ~12% smaller, zero truncation)
  const descBandTopY = py(270);
  const descBandBottomY = py(368);
  const descBandH = Math.max(py(40), descBandBottomY - descBandTopY);
  const pmDescFit = fitDescriptionLines(f.description, usableW, descBandH, {
    baseH: pf(40, 14),
    baseW: pf(37, 14),
    minH: pf(12, 10),
    minW: pf(12, 10),
    lineGap: Math.max(2, py(5)),
    charWidthFactor: 0.68,
  });
  const pmDescStartY = descBandTopY + Math.max(0, Math.floor((descBandH - pmDescFit.totalHeight) / 2));

  // 4. Divider 1
  const div1Y = clampY(py(376));

  // 5. Detail Rows — 3 aligned columns: Left (HSN / Cost Code) | Mid (Item Code / Qty) | Right (Category / Offer Price)
  const colL = Math.round(usableW * 0.30);
  const colM = Math.round(usableW * 0.40);
  const colR = Math.max(80, usableW - colL - colM);
  const colMX = clampX(marginX + colL);
  const colRX = clampX(marginX + colL + colM);

  const row1Y = clampY(py(396));
  const row2Y = clampY(py(448));
  const detailFontH = pf(32, 18);
  const detailFontW = pf(30, 16);

  // 6. Divider 2
  const div2Y = clampY(py(498));

  // 7. RATE line — bold & centered
  const rateY = clampY(py(524));
  const rateFontH = pf(config.rateFontH || 62, 26);
  const rateFontW = pf(config.rateFontW || 54, 24);

  // 8. Divider 3
  const div3Y = clampY(py(614));

  // 9. Tax & Wash Row
  const taxWashY = clampY(py(638));
  const footerFontH = pf(28, 16);
  const footerFontW = pf(26, 15);
  const taxW = Math.round(usableW * 0.56);
  const washW = Math.max(80, usableW - taxW - px(16));

  // 10. Disclaimer
  const discY = clampY(py(696));

  const lines = [
    '^XA',
    `^PW${pw}`,
    `^LL${ll}`,
    '^LH0,0',
    '^CI0',
    `^FO${bcOriginX},${bcY}^BY${bcFitH.moduleWidth}^BCN,${bcHeight},N,N,N^FD${f.barcodeData}^FS`,
    hasRef
      ? `^FO${clampX(marginX)},${idRowY}^FB${idLeftW},1,0,L^A0N,${idFontH},${idFontW}^FD${f.barcodeNo}^FS`
      : `^FO${clampX(marginX)},${idRowY}^FB${usableW},1,0,C^A0N,${idFontH},${idFontW}^FD${f.barcodeNo}^FS`,
  ];

  if (hasRef) {
    lines.push(`^FO${clampX(marginX + idLeftW + idGap)},${idRowY}^FB${idRightW},1,0,R^A0N,${refFontH},${refFontW}^FD${f.barcodeGenerated}^FS`);
  }

  pmDescFit.lines.forEach((line, i) => {
    const y = clampY(pmDescStartY + i * (pmDescFit.fontH + pmDescFit.lineGap));
    lines.push(`^FO${clampX(marginX)},${y}^FB${usableW},1,0,C^A0N,${pmDescFit.fontH},${pmDescFit.fontW}^FD${line}^FS`);
  });
  lines.push(
    `^FO${clampX(marginX)},${div1Y}^GB${usableW},2,2^FS`,
    `^FO${clampX(marginX)},${row1Y}^FB${colL},1,0,L^A0N,${detailFontH},${detailFontW}^FD${f.hsn}^FS`,
    `^FO${colMX},${row1Y}^FB${colM},1,0,C^A0N,${detailFontH},${detailFontW}^FD${f.itemCode}^FS`,
  );

  if (f.category) {
    lines.push(`^FO${colRX},${row1Y}^FB${colR},1,0,R^A0N,${detailFontH},${detailFontW}^FD${f.category}^FS`);
  }

  lines.push(
    `^FO${clampX(marginX)},${row2Y}^FB${colL},1,0,L^A0N,${detailFontH},${detailFontW}^FD${f.costCode}^FS`,
    `^FO${colMX},${row2Y}^FB${colM},1,0,C^A0N,${detailFontH},${detailFontW}^FD${f.qtyText}^FS`,
  );

  if (f.offerPriceText) {
    lines.push(`^FO${colRX},${row2Y}^FB${colR},1,0,R^A0N,${detailFontH},${detailFontW}^FD${f.offerPriceText}^FS`);
  }

  lines.push(
    `^FO${clampX(marginX)},${div2Y}^GB${usableW},3,3^FS`,
    `^FO${clampX(marginX)},${rateY}^FB${usableW},1,0,C^A0N,${rateFontH},${rateFontW}^FD${f.rateText}^FS`,
    `^FO${clampX(marginX)},${div3Y}^GB${usableW},2,2^FS`,
    `^FO${clampX(marginX)},${taxWashY}^FB${taxW},1,0,L^A0N,${footerFontH},${footerFontW}^FD(Inclusive all taxes)^FS`,
    `^FO${clampX(marginX + taxW + px(16))},${taxWashY}^FB${washW},1,0,R^A0N,${footerFontH},${footerFontW}^FDDRY WASH ONLY^FS`,
    `^FO${clampX(marginX)},${discY}^FB${usableW},1,0,C^A0N,${footerFontH},${footerFontW}^FDNo exchange, No Guarantee, No Return^FS`,
    `^PQ${numCopies},0,1,Y`,
    '^XZ'
  );

  return lines.join('\n');
}

/**
 * Generate a complete ZPL string for a single label including the setup header.
 * Used for single label preview rendering so Labelary or printer knows the width (^PW1033).
 */
export function getSingleLabelZplWithHeader(row, cfg = DEFAULT_ZPL_CONFIG) {
  const config = { ...DEFAULT_ZPL_CONFIG, ...cfg };
  const headerBlock = buildZplSetupHeader(config);
  const label = generateSingleLabelZpl(row, config, 1);
  return `${headerBlock}\n${label}`;
}

/**
 * Generate complete ZPL stream with header configuration and multiple labels.
 */
export function generateBatchZpl90x68(rows, cfg = DEFAULT_ZPL_CONFIG, options = {}) {
  const config = { ...DEFAULT_ZPL_CONFIG, ...cfg };
  const list = Array.isArray(rows) ? rows : [rows];
  if (!list.length) return '';

  const headerBlock = buildZplSetupHeader(config);

  const labelsBlocks = [];
  list.forEach((row) => {
    const isBatch = resolveLabelMode(row).mode === LABEL_MODE.BATCH;
    const copies = options.copiesMap?.[row.barcodeNo || row._id] || row.copies || (isBatch ? batchAvailableQty(row) : (config.defaultCopies || 1));
    const numCopies = Math.max(1, Number(copies) || 1);
    const alreadyExpanded = Boolean(row.copyIndex);

    if (isBatch && !alreadyExpanded) {
      // For batch barcodes: generate numCopies discrete sequential labels (1 to numCopies)
      for (let seq = 1; seq <= numCopies; seq++) {
        const batchItem = createBatchSequenceLabel(row, seq, numCopies);
        labelsBlocks.push(generateSingleLabelZpl(batchItem, config, 1));
      }
    } else {
      labelsBlocks.push(generateSingleLabelZpl(row, config, numCopies));
    }
  });

  return `${headerBlock}\n${labelsBlocks.join('\n')}\n`;
}

/**
 * Trigger client-side browser download of .prn / .zpl file.
 */
export function downloadPrnFile(zplContent, filename = '90x68_barcode_labels.prn') {
  if (typeof window === 'undefined') return;
  const blob = new Blob([zplContent], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.prn') || filename.endsWith('.zpl') ? filename : `${filename}.prn`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Send raw ZPL to the printer.
 * 1. First tries the local Windows Spooler API (/api/zpl/print) which writes directly
 *    to the connected USB printer (e.g. "BOXP BP 4304e (300 dpi) - ZPL" on USB004).
 * 2. Falls back to Zebra Browser Print service (Port 9100 / 9101) if available.
 */
export async function sendToZebraBrowserPrint(zplContent, targetPrinter = null) {
  if (typeof window === 'undefined') return { success: false, error: 'Browser only' };

  let localSpoolerErr = '';
  const isLocalHost =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '0.0.0.0';

  // 1. Direct print via Windows Spooler API (ONLY when running on local Windows machine)
  if (isLocalHost) {
    try {
      const config = loadZplConfig();
      const printerToUse = targetPrinter || config.printerModel || 'BOXP BP 4304e (300 dpi) - ZPL';

      const res = await fetch('/api/zpl/print', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          zpl: zplContent,
          printerName: printerToUse,
        }),
      });

      const d = await res.json().catch(() => ({}));
      if (res.ok && d.success) {
        return { success: true, printerName: d.printerName || printerToUse, method: 'windows_spooler' };
      }
      if (d && d.error) {
        localSpoolerErr = d.error;
      }
    } catch (err) {
      localSpoolerErr = err.message || '';
      console.warn('Local print API failed, trying Zebra daemon:', err);
    }
  }

  // 2. Fallback: Zebra Browser Print Daemon on localhost:9100 / 9101 (HTTP & HTTPS)
  const tryEndpoint = async (baseUrl) => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);

      const defaultRes = await fetch(`${baseUrl}/default?type=printer`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!defaultRes.ok) throw new Error('No default printer found');
      const printer = await defaultRes.json();
      if (!printer || !printer.name) throw new Error('Invalid printer object');

      const printRes = await fetch(`${baseUrl}/write`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({
          device: printer,
          data: zplContent,
        }),
      });

      if (!printRes.ok) throw new Error(`Status ${printRes.status}`);
      return { success: true, printerName: printer.name, method: 'zebra_browser_print' };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const endpoints = [
    'http://127.0.0.1:9100',
    'https://127.0.0.1:9101',
    'http://localhost:9100',
    'https://localhost:9101',
  ];

  for (const ep of endpoints) {
    const result = await tryEndpoint(ep);
    if (result.success) {
      return result;
    }
  }

  // 3. Fallback error message - clean, clear and actionable:
  let finalErr = 'Direct print is unavailable.';
  if (localSpoolerErr.includes('not physically connected') || localSpoolerErr.includes('Offline')) {
    finalErr = localSpoolerErr;
  } else if (localSpoolerErr.includes('not installed')) {
    finalErr = localSpoolerErr;
  } else if (localSpoolerErr && !localSpoolerErr.includes('ENOENT') && !localSpoolerErr.includes('powershell') && !localSpoolerErr.includes('Windows Print Spooler is only available')) {
    finalErr = localSpoolerErr;
  } else if (!isLocalHost) {
    finalErr = 'Direct RAW printing from a hosted Linux server requires Zebra Browser Print running on your PC. Alternatively, use "Print (90×68 mm)" for instant browser printing or "Download .PRN File".';
  } else {
    finalErr = 'Direct print service is unavailable. (Tip: Ensure Zebra Browser Print is running, or use "Download .PRN File")';
  }

  return { success: false, error: finalErr, canDownloadPrn: true };
}

export const sendDirectZplPrint = sendToZebraBrowserPrint;

/**
 * Generate a sample PRN string for testing.
 */
export function generateTestPrn(count = 1, cfg = DEFAULT_ZPL_CONFIG) {
  const sampleItems = [
    {
      barcodeNo: 'AAB123456',
      barcodeGenerated: 'G126*4595*1*99',
      printDescription: '(SM)PURE SILK CREPE WITH ZARI DETAIL',
      subGroupName: 'SAREE',
      hsn: '601',
      itemCode: '15 PCRP',
      purRateCode: 'HIWBB',
      supplierCode: 'AMTFT',
      qty: 1,
      uom: 'PC(S)',
      retailPrice: 29450,
      serialNo: '26532',
      copies: 1,
    },
    {
      barcodeNo: 'AAB123457',
      barcodeGenerated: 'G126*4595*1*2302',
      printDescription: 'KANJIVARAM SILK SAREE EMBROIDERY',
      subGroupName: 'SAREE',
      hsn: '50072090',
      itemCode: '16-KNJV',
      purRateCode: 'HJXCC',
      supplierCode: 'AMTFT',
      qty: 1,
      uom: 'PC(S)',
      retailPrice: 34500,
      serialNo: '26533',
      copies: 1,
    },
  ];

  const rows = [];
  for (let i = 0; i < count; i++) {
    const base = sampleItems[i % sampleItems.length];
    rows.push({
      ...base,
      barcodeNo: `AAB${String(123456 + i).padStart(6, '0')}`,
      barcodeGenerated: i === 0 ? 'G126*4595*1*99' : `G126*4595*1*${2301 + i}`,
      serialNo: String(26532 + i),
    });
  }

  return generateBatchZpl90x68(rows, cfg);
}

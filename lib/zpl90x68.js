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

export const REFERENCE_PRN_CONFIG = {
  labelWidthMm: 90,
  labelHeightMm: 68,
  dpi: 300,
  printWidth: 1033, // ^PW1033 (printable width on 90mm label at 300 DPI)
  labelLength: 803, // ^LL803 (68mm at 300 DPI)
  printDarkness: 10, // ^MD10 (crisp contrast without thermal bar bleed)
  printSpeed: null,
  barcodeType: 'Code 128',
  barcodeHeight: 120, // 120 dots (~10.2mm) — tall sweep target within clear band
  barcodeModuleWidth: 4, // ^BY4 (~13.3 mil open bars; auto-steps cleanly to ^BY3 for composed values)
  barcodeOrientation: 'R', // 90° Rotated clockwise — from master_file.prn
  rateFontH: 50, // ^A0R,50,54 — from master_file.prn
  rateFontW: 54,
  barcodeTextH: 38, // ^A0R,38,51 — from master_file.prn
  barcodeTextW: 51,
  idSpacing: 8, // mm — horizontal spacing between barcode number and reference
  printerModel: 'BOXP BP 4304e (300 dpi) - ZPL',
  connectionMode: 'browser_print', // 'browser_print' | 'download_prn' | 'visual_print'
  networkIp: '192.168.1.100',
  networkPort: 9100,
  defaultCopies: 1,
  layoutMode: 'exact_prn', // default to the reference PRN layout
};

export const DEFAULT_ZPL_CONFIG = {
  ...REFERENCE_PRN_CONFIG,
  layoutMode: 'exact_prn',
};

const STORAGE_KEY = 'groo_zpl_printer_config_90x68';

export function loadZplConfig() {
  if (typeof window === 'undefined') return { ...DEFAULT_ZPL_CONFIG };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ZPL_CONFIG };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_ZPL_CONFIG, ...parsed };
  } catch (e) {
    console.warn('Failed to load ZPL printer config from localStorage:', e);
    return { ...DEFAULT_ZPL_CONFIG };
  }
}

export function saveZplConfig(config) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (e) {
    console.error('Failed to save ZPL printer config:', e);
  }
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

  // Detail fields
  const description = zplClean(
    row.printDescription || row.supplierDescription || row.itemName || label.description || 'ITEM',
    42
  );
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
  const uom = String(row.uom || row.uomType || label.unit || 'PC(S)').toUpperCase();
  const qtyText = zplClean(`${qty} ${uom}`, 14);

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
  const pw = Number(config.printWidth) || 1033;
  const ll = Number(config.labelLength) || 803;
  const md = config.printDarkness !== undefined && config.printDarkness !== null && config.printDarkness !== ''
    ? Math.max(0, Math.min(30, Number(config.printDarkness) ?? 10))
    : 10;
  const speedLine = config.printSpeed ? `^PR${config.printSpeed}\n` : '';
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
 * Generate ZPL commands for one label.
 *
 * Layout modes:
 *   exact_prn      — matches the reference PRN file coordinates (rotated 90°)
 *                    with safe 68mm quiet-zone + module-width fitting
 *   rotated_full   — rotated 90° with coordinates distributed across full width
 *   preview_match  — horizontal layout matching the browser preview
 */
export function generateSingleLabelZpl(row, cfg = DEFAULT_ZPL_CONFIG, copies = 1) {
  const config = { ...DEFAULT_ZPL_CONFIG, ...cfg };
  const f = extractLabelFields(row, config);
  const numCopies = Math.max(1, Number(copies) || Number(row.copies) || config.defaultCopies || 1);
  const mode = config.layoutMode || 'exact_prn';
  const pw = Number(config.printWidth) || 1033;
  const ll = Number(config.labelLength) || 803;

  // ── 1. EXACT PRN FILE BASELINE ──────────────────────────────────────────
  // Preserves text coordinates from "master_file.prn" while fitting the
  // rotated ^BCR barcode strictly inside [48 .. labelLength - 48] so check
  // character, stop pattern, and quiet zones are never clipped on 68mm media.
  if (mode === 'exact_prn') {
    const bcFit = fitBarcodePlacement({
      modules: f.barcodeModules,
      preferredModuleWidth: config.barcodeModuleWidth || 4,
      preferredOrigin: 177,
      axisLimit: ll,
    });
    const bcHeight = Number(config.barcodeHeight) || 120;
    return `^XA
^PW${pw}^LL${ll}^LH0,0^CI0
^FO340,${bcFit.origin}
^BY${bcFit.moduleWidth}^BCR,${bcHeight},N,N^FD${f.barcodeData}^FS
^FT295,177
^A0R,${config.barcodeTextH || 38},${config.barcodeTextW || 51}^FD${f.barcodeNo}^FS
^FT239,177
^A0R,33,35^FD${f.description}^FS
^FT206,177
^A0R,29,39^FD${f.category}^FS
^FT171,177
^A0R,29,39^FD${f.hsn}^FS
^FT135,177
^A0R,29,39^FD${f.costCode}^FS
^FT46,177
^A0R,25,34^FD(Inclusive all taxes)^FS
^FT10,177
^A0R,25,38^FDNo exchange,No Guarantee,No Return^FS
^FT135,401
^A0R,29,39^FD${f.qtyText}^FS
^FT171,401
^A0R,29,39^FD${f.itemCode}^FS
^FT135,626
^A0R,29,39^FD${f.offerPriceText}^FS
^FT77,177
^A0R,${config.rateFontH || 50},${config.rateFontW || 54}^FD${f.rateText}^FS
^FT41,496
^A0R,29,39^FDDRY WASH ONLY ^FS
^FT292,${Math.max(472, 177 + f.barcodeNo.length * 32)}
^A0R,25,34^FD${f.barcodeGenerated}^FS
^PQ${numCopies},0,1,Y
^XZ`;
  }

  // ── 2. ROTATED FULL MODE ────────────────────────────────────────────────
  // Rotated 90° with coordinates distributed across full width
  if (mode === 'rotated_full') {
    const bcFit = fitBarcodePlacement({
      modules: f.barcodeModules,
      preferredModuleWidth: config.barcodeModuleWidth || 4,
      preferredOrigin: 177,
      axisLimit: ll,
    });
    const bcHeight = Number(config.barcodeHeight) || 120;
    const bcX = Math.max(890, pw - bcHeight - 40);
    return `^XA
^PW${pw}
^LL${ll}
^LH0,0
^CI0
^FT${bcX - 70},532^A0R,38,48^FD${f.barcodeGenerated}^FS
^FO${bcX},${bcFit.origin}^BY${bcFit.moduleWidth}^BCR,${bcHeight},N,N^FD${f.barcodeData}^FS
^FT${bcX - 70},177^A0R,${config.barcodeTextH || 42},${config.barcodeTextW || 57}^FD${f.barcodeNo}^FS
^FT690,177^A0R,28,36^FD${f.description}^FS
^FT600,177^A0R,26,34^FD${f.category}^FS
^FT500,177^A0R,26,34^FD${f.hsn}^FS
^FT410,177^A0R,26,34^FD${f.costCode}^FS
^FT410,461^A0R,26,34^FD${f.qtyText}^FS
^FT500,437^A0R,26,34^FD${f.itemCode}^FS
^FT410,673^A0R,26,34^FD${f.offerPriceText}^FS
^FT270,177^A0R,${config.rateFontH || 50},${config.rateFontW || 68}^FD${f.rateText}^FS
^FT200,177^A0R,26,34^FD(Inclusive all taxes)^FS
^FT190,485^A0R,29,39^FDDRY WASH ONLY^FS
^FT90,177^A0R,33,35^FDNo exchange,No Guarantee,No Return^FS
^PQ${numCopies},0,1,Y
^XZ`;
  }

  // ── 3. HORIZONTAL / PREVIEW MATCH MODE ──────────────────────────────────
  // Orientation N (0°), matches horizontal preview with full quiet zones
  const idFontH = config.barcodeTextH || 42;
  const idFontW = config.barcodeTextW || 57;
  const noFontH = idFontH + 8;
  const noFontW = idFontW + 8;
  const bcFitH = fitBarcodePlacement({
    modules: f.barcodeModules,
    preferredModuleWidth: config.barcodeModuleWidth || 3,
    preferredOrigin: Math.max(48, Math.floor((pw - f.barcodeModules * (config.barcodeModuleWidth || 3)) / 2)),
    axisLimit: pw,
  });
  return `^XA
^PW${pw}
^LL${ll}
^LH0,0
^CI0
^FO860,40^A0N,22,22^FD90x68MM^FS
^FO${bcFitH.origin},85^BY${bcFitH.moduleWidth}^BCN,${config.barcodeHeight || 120},N,N,N^FD${f.barcodeData}^FS
^FO35,225^FB993,1,0,C^A0N,${idFontH},${idFontW}^FD${f.itemCode}^FS
^FO35,282^FB993,1,0,C^A0N,${noFontH},${noFontW}^FD${f.barcodeNo}^FS
^FO35,338^FB993,1,0,C^A0N,${idFontH},${idFontW}^FD${f.barcodeReference}^FS
^FO35,394^GB993,1,1^FS
^FO35,406^FB993,1,0,L^A0N,32,32^FD${f.description}^FS
^FO35,446^FB993,1,0,L^A0N,28,28^FD${f.category}^FS
^FO35,486^A0N,28,28^FD${f.hsn}^FS
^FO380,486^FB300,1,0,C^A0N,28,28^FD${f.itemCode}^FS
^FO35,524^A0N,28,28^FD${f.costCode}^FS
^FO380,524^FB300,1,0,C^A0N,28,28^FD${f.qtyText}^FS
^FO750,524^FB275,1,0,R^A0N,28,28^FD${f.offerPriceText}^FS
^FO35,554^GB993,3,3^FS
^FO35,572^A0N,${config.rateFontH || 50},${config.rateFontW || 68}^FD${f.rateText}^FS
^FO650,604^FB375,1,0,R^A0N,26,26^FD(Inclusive all taxes)^FS
^FO35,658^GB993,3,3^FS
^FO35,682^A0N,28,28^FDDRY WASH ONLY^FS
^FO400,682^FB625,1,0,R^A0N,26,26^FDNo exchange,No Guarantee,No Return^FS
^PQ${numCopies},0,1,Y
^XZ`;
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

import JsBarcode from 'jsbarcode';
import { BAR_PROFILES, LABEL_SECTIONS, SECTION_ORDER, barsBox, labelGeometry, QUIET_ZONE_MODULES } from './barcodeLabelGeometry.js';
import { LABEL_MODE, createBatchSequenceLabel, formatLabelPrice, resolveLabelMode, toLabelData } from './barcodeLabelPrint.js';

// Media measurements are starting values until the roll is measured.
export const DEFAULT_TSC_SETTINGS = Object.freeze({
  dpi: 203, labelWidth: 50, labelHeight: 40,
  horizontalGap: 2, verticalGap: 2, leftMargin: 0, rightMargin: 0,
  xOffset: 0, yOffset: 0, rightAdjustment: 0, padding: 2,
});

const STORAGE_KEY = 'grc.tsc-label-settings';
const PRINTER_HEADS = { 203: { dotsPerMm: 8, maxWidth: 108 }, 300: { dotsPerMm: 12, maxWidth: 105.7 } };
const TEST_LABEL_COUNT = 6;

export function tscLayout(settings = {}) {
  const config = Object.fromEntries(Object.entries(DEFAULT_TSC_SETTINGS).map(([key, fallback]) => {
    const value = settings[key] ?? fallback;
    if (String(value).trim() === '' || !Number.isFinite(Number(value))) throw new Error('Enter a number for each calibration field.');
    return [key, Number(value)];
  }));
  const { dpi, labelWidth, labelHeight, horizontalGap, verticalGap, leftMargin, rightMargin,
    xOffset, yOffset, rightAdjustment, padding } = config;
  const head = PRINTER_HEADS[dpi];
  if (!head) throw new Error('Select the DPI printed on the TSC printer specification.');
  if (labelWidth < 35 || labelHeight < 25 || labelHeight > 100 || padding < 2
    || [horizontalGap, verticalGap, leftMargin, rightMargin].some((value) => value < 0)
    || verticalGap > 20 || [xOffset, yOffset, rightAdjustment].some((value) => Math.abs(value) > 5)) {
    throw new Error('Check the stock dimensions, margins, and gap. Padding must be at least 2 mm and offsets must stay within ±5 mm.');
  }
  const widthMm = Number((leftMargin + labelWidth * 2 + horizontalGap + rightMargin).toFixed(3));
  if (widthMm > head.maxWidth) {
    throw new Error(`The measured roll is ${widthMm} mm wide. The ${dpi} DPI profile supports up to ${head.maxWidth} mm.`);
  }

  const dots = (mm) => Math.round(mm * head.dotsPerMm);
  const columns = [leftMargin, leftMargin + labelWidth + horizontalGap].map((start, index) => {
    const dx = xOffset + (index === 1 ? rightAdjustment : 0);
    const minLeft = start + padding;
    const maxRight = start + labelWidth - padding;
    const leftInset = padding + (index === 1 ? 2.5 : 0.5);
    const rightInset = padding + (index === 0 ? 2 : 1);
    const x0 = Math.ceil(Math.max(minLeft, start + leftInset + dx) * head.dotsPerMm);
    const x1 = Math.floor(Math.min(maxRight, start + labelWidth - rightInset + dx) * head.dotsPerMm);
    const y0 = Math.ceil(Math.max(padding, padding + yOffset) * head.dotsPerMm);
    const y1 = Math.floor(Math.min(labelHeight - padding, labelHeight - padding + yOffset) * head.dotsPerMm);
    if (x1 - x0 < dots(24) || y1 - y0 < dots(20)) throw new Error('Calibration leaves too little printable space inside each sticker.');
    return { start, x0, x1, y0, y1, center: dots(start + labelWidth / 2 + dx) };
  });

  // Round the raw raster width down to a complete byte so the TSPL bitmap
  // never extends beyond the head. The discarded fraction is blank liner.
  const width = Math.floor(dots(widthMm) / 8) * 8;
  if (columns.some(({ x1 }) => x1 > width)) throw new Error('The calibrated labels exceed the printable width.');
  return { config, columns, widthMm, heightMm: labelHeight, width, height: dots(labelHeight), dots };
}

export function loadTscSettings() {
  try {
    return tscLayout(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')).config;
  } catch {
    return DEFAULT_TSC_SETTINGS;
  }
}

export function saveTscSettings(settings) {
  const { config } = tscLayout(settings);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  return config;
}

export function tscLabelRows(rows) {
  return rows.flatMap((row) => {
    const count = Math.max(0, Math.trunc(Number(row.copies ?? 1) || 0));
    const batch = resolveLabelMode(row).mode === LABEL_MODE.BATCH && !row.copyIndex;
    return Array.from({ length: count }, (_, i) => batch ? createBatchSequenceLabel(row, i + 1, count) : row);
  });
}

export function tscTestRows(count = TEST_LABEL_COUNT) {
  return Array.from({ length: count }, (_, i) => ({
    barcodeNo: `12A100${i + 1}`,
    barcodeGenerated: `G893*05410*1*${i + 1}`,
    itemName: 'FAUX, FANCY SAREE',
    hsn: '540710', supplierCode: 'G893', encodedPurRate: 'G893 BJJJ', itemCode: '15-SA',
    qty: '1', uom: 'PC', offerPrice: 3200, retailPrice: 3580,
  }));
}

function wrapDescription(ctx, value, width) {
  const lines = [];
  let line = '';
  for (const word of value.trim().split(/\s+/)) {
    if (ctx.measureText([line, word].filter(Boolean).join(' ')).width <= width) {
      line = [line, word].filter(Boolean).join(' ');
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (line && ctx.measureText(line + char).width > width) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
  }
  return [...lines, line];
}

function drawText(ctx, value, box, { size, align = 'center', weight = 400, description = false, center } = {}) {
  if (!value) return;
  const anchor = align === 'left' ? box.x0 + 1 : align === 'right' ? box.x1 - 1 : center ?? (box.x0 + box.x1) / 2;
  const width = align === 'center' ? 2 * Math.min(anchor - box.x0, box.x1 - anchor) : box.x1 - box.x0;
  for (let px = Math.max(5, Math.floor(size)); px >= 5; px -= 1) {
    ctx.font = `${weight} ${px}px Arial, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    const lines = description ? wrapDescription(ctx, String(value), width - 2) : [String(value)];
    if (lines.length > 3) continue;
    const metrics = lines.map((line) => ctx.measureText(line));
    const ascent = Math.ceil(Math.max(...metrics.map((metric) => metric.actualBoundingBoxAscent)));
    const descent = Math.ceil(Math.max(...metrics.map((metric) => metric.actualBoundingBoxDescent)));
    const lineHeight = ascent + descent + 1;
    const height = lines.length * lineHeight - 1;
    if (height > box.y1 - box.y0 || metrics.some((metric) =>
      anchor - Math.ceil(metric.actualBoundingBoxLeft) < box.x0
      || anchor + Math.ceil(metric.actualBoundingBoxRight) > box.x1)) continue;
    const baseline = Math.floor((box.y0 + box.y1 - height) / 2) + ascent;
    lines.forEach((line, i) => ctx.fillText(line, anchor, baseline + i * lineHeight));
    return;
  }
  throw new Error(`A label field is too long to fit the selected stock: ${String(value).slice(0, 50)}`);
}

function tscCostCode(row, reference) {
  const prefixes = [reference, row.supplierCode, row.grcNo, row.grcNumber, ...reference.split('*').slice(0, 2)]
    .map((value) => String(value ?? '').trim().toUpperCase())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const raw of [row.encodedPurRate, row.encodedPurchaseRate, row.purRateCode]) {
    let code = String(raw ?? '').trim();
    let prefix;
    while ((prefix = prefixes.find((value) => code.toUpperCase().startsWith(value) && /^\s/.test(code.slice(value.length))))) {
      code = code.slice(prefix.length).trimStart();
    }
    // Legacy mappings can leave zero unencoded. A usable code still needs a
    // substituted character and cannot contain any other plain digit.
    if (!/[1-9]/.test(code) && /[^\d.,\s+\-\p{Sc}]/u.test(code)) return code;
  }
  return '';
}

function drawSticker(ctx, row, layout, column, profile) {
  const { dots, config } = layout;
  const data = toLabelData(row);
  const legacyGeometry = labelGeometry(
    { labelSize: `${config.labelWidth} x ${config.labelHeight} mm`, pageSize: `${config.labelWidth * 2} x ${config.labelHeight} mm`, stickerInRow: 2 },
    { onStock: true, gapMm: 0 }, BAR_PROFILES[profile] || null,
  );
  const bands = {};
  let fraction = 0;
  for (const key of SECTION_ORDER) {
    const y0 = column.y0 + Math.round((column.y1 - column.y0) * fraction);
    fraction += LABEL_SECTIONS[key].share;
    const y1 = column.y0 + Math.round((column.y1 - column.y0) * fraction);
    bands[key] = { ...column, y0, y1, size: (y1 - y0) * (LABEL_SECTIONS[key].font || 0) };
  }

  const encoded = {};
  JsBarcode(encoded, data.barcode, { format: 'CODE128', displayValue: false });
  const pattern = encoded.encodings.map(({ data: bits }) => bits).join('');
  const previous = barsBox(legacyGeometry, data.barcode);
  const moduleDots = Math.max(2, dots(previous.x));
  const quiet = QUIET_ZONE_MODULES * moduleDots;
  const symbol = pattern.length * moduleDots;
  const x = column.center - Math.floor(symbol / 2);
  const barHeight = dots(previous.h);
  const y = bands.barcode.y1 - dots(0.5) - barHeight;
  if (x - quiet < column.x0 || x + symbol + quiet > column.x1 || y < bands.barcode.y0) {
    throw new Error(`Barcode ${data.barcode} and its quiet zones do not fit at the selected size. Check the TSC stock measurements and offsets.`);
  }
  for (let i = 0; i < pattern.length; i += 1) {
    if (pattern[i] === '1') ctx.fillRect(x + i * moduleDots, y, moduleDots, barHeight);
  }

  const centered = (key, value, options = {}) => drawText(ctx, value, bands[key], {
    size: bands[key].size, center: column.center, ...options,
  });
  const cells = (key, values, widths, styles = []) => {
    const band = bands[key];
    const gap = dots(0.7);
    let cursor = band.x0;
    const available = band.x1 - band.x0 - gap * (values.length - 1);
    values.forEach((value, i) => {
      const x0 = cursor;
      const x1 = i === values.length - 1 ? band.x1 : cursor + Math.floor(available * widths[i]);
      const { scale = 1, weight } = styles[i] ?? {};
      drawText(ctx, value, { ...band, x0, x1 }, {
        size: Math.round(Math.floor(band.size) * scale),
        align: i === 0 ? 'left' : i === values.length - 1 ? 'right' : 'center',
        weight,
      });
      cursor = x1 + gap;
    });
  };
  const rate = formatLabelPrice(data.retailPrice || data.sellingPrice);
  const offer = formatLabelPrice(data.offerPrice);
  const hasOffer = offer !== '' && Number(offer) > 0 && rate !== '' && Number(offer) !== Number(rate);
  const qty = String(row.qty ?? '').trim() || (data.quantity ? String(data.quantity) : '');
  const reference = data.barcodeReference || data.barcodeGenerated;
  const costCode = tscCostCode(row, reference);
  const detail2Right = hasOffer ? offer : data.serialNo;

  cells('identifier', [data.barcodeNo, reference], [0.31, 0.69], [
    { scale: 1.28, weight: 700 }, { scale: 1.23, weight: 700 },
  ]);
  centered('description', data.description.toUpperCase(), { description: true });
  cells('detailRow1', [data.hsn, data.itemCode, [qty, data.unit].filter(Boolean).join(' ')], [0.3, 0.4, 0.3], [
    { scale: 1 }, { scale: 1 }, { scale: 1, weight: 700 },
  ]);
  cells('detailRow2', [costCode, '', detail2Right], [0.58, 0.08, 0.34], [{ scale: 1.18, weight: 700 }]);
  centered('rate', `RATE : ₹${rate}/-`, { weight: 800 });
  cells('taxWash', ['(Inclusive all taxes)', 'DRY WASH ONLY'], [0.56, 0.44]);
  centered('disclaimer', 'No exchange, no guarantee, No Return');
  return { value: data.barcode, x, y, moduleDots, barHeight, symbol, quiet };
}

// TSPL expects zero bits for ink, starting at the most significant bit.
export function tscBitmap(image) {
  const bytesPerRow = Math.ceil(image.width / 8);
  const bytes = new Uint8Array(bytesPerRow * image.height).fill(255);
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const pixel = (y * image.width + x) * 4;
      const ink = image.data[pixel] < 160;
      if (ink) bytes[y * bytesPerRow + (x >> 3)] &= ~(128 >> (x & 7));
      image.data.fill(ink ? 0 : 255, pixel, pixel + 3);
    }
  }
  return bytes;
}

export function renderTscPage(rows, layout, profile = 'standard', canvas = document.createElement('canvas')) {
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, layout.width, layout.height);
  ctx.fillStyle = '#000';
  const symbols = rows.map((row, index) => drawSticker(ctx, row, layout, layout.columns[index], profile));
  const image = ctx.getImageData(0, 0, layout.width, layout.height);
  const bitmap = tscBitmap(image);
  ctx.putImageData(image, 0, 0);
  return { bitmap, symbols, src: canvas.toDataURL('image/png') };
}

export function renderTscRun(rows, layout, profile) {
  const pages = [];
  const canvas = document.createElement('canvas');
  for (let index = 0; index < rows.length; index += 2) {
    pages.push(renderTscPage(rows.slice(index, index + 2), layout, profile, canvas));
  }
  return pages;
}

export function tscPrn(pages, layout) {
  const encode = (text) => new TextEncoder().encode(text);
  const { width, height, widthMm, heightMm, config } = layout;
  return new Blob([
    encode(`SIZE ${widthMm} mm,${heightMm} mm\r\nGAP ${config.verticalGap} mm,0 mm\r\nDIRECTION 0\r\nREFERENCE 0,0\r\nOFFSET 0 mm\r\n`),
    ...pages.flatMap(({ bitmap }) => [
      encode(`CLS\r\nBITMAP 0,0,${width / 8},${height},0,`),
      bitmap,
      encode('\r\nPRINT 1,1\r\n'),
    ]),
  ], { type: 'application/octet-stream' });
}

export function downloadTscPrn(pages, layout, filename) {
  const url = URL.createObjectURL(tscPrn(pages, layout));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function printTscPages(pages, layout) {
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px;';
  document.body.append(iframe);
  const { widthMm, heightMm, width, dots } = layout;
  const { contentDocument: doc, contentWindow: win } = iframe;
  try {
    const style = doc.createElement('style');
    style.textContent = `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
      html,body { margin:0; padding:0; }
      section { width:${widthMm}mm; height:${heightMm}mm; break-after:page; overflow:hidden; }
      section:last-child { break-after:auto; }
      img { display:block; width:${width / dots(1)}mm; height:${heightMm}mm; image-rendering:pixelated; }`;
    doc.head.append(style);
    const images = pages.map(({ src }) => {
      const section = doc.createElement('section');
      const img = doc.createElement('img');
      img.src = src;
      section.append(img);
      doc.body.append(section);
      return img;
    });
    await Promise.all(images.map((img) => img.decode()));
    win.addEventListener('afterprint', () => iframe.remove(), { once: true });
    win.focus();
    win.print();
    setTimeout(() => iframe.remove(), 120000);
  } catch (error) {
    iframe.remove();
    throw error;
  }
}

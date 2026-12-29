'use client';
import { useEffect, useRef, useState, useMemo } from 'react';
import JsBarcode from 'jsbarcode';
import Icon from './Icon';
import { getSingleLabelZplWithHeader, DEFAULT_BOXP_CONFIG } from '@/lib/zpl90x68';

function decodeZplCode128Text(rawData) {
  let out = '';
  const src = String(rawData || '').trim();
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '>' && i + 1 < src.length) {
      const next = src[i + 1];
      if (next === '0') {
        out += '>';
        i += 1;
        continue;
      }
      if (/[1-9:;<=]/.test(next)) {
        i += 1;
        continue;
      }
    }
    out += src[i];
  }
  return out;
}

/**
 * Wrap text into at most `maxLines` lines fitting inside `maxWidth` (in scaled canvas px).
 */
function wrapTextLines(ctx, text, maxWidth, maxLines = 1) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  if (maxLines <= 1 || !maxWidth || maxWidth <= 0) return [clean];

  const words = clean.split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      // Single long word — hard break inside maxWidth
      let chunk = '';
      for (const ch of word) {
        if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
          lines.push(chunk);
          if (lines.length >= maxLines) return lines;
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      current = chunk;
    } else {
      lines.push(current);
      if (lines.length >= maxLines) {
        return lines;
      }
      current = word;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Deterministic 300-DPI Local ZPL Canvas Renderer.
 *
 * Parses each ZPL field independently (split on ^FS) so coordinates, ^FB
 * multi-line wrapping boxes, ^GB dividers, and ^BY/^BC barcodes can never
 * bleed across consecutive fields or consecutive labels.
 *
 * Used directly for BOTH on-screen preview AND browser/PDF print so every
 * label (e.g. 12A5075, 12A5076, ... 12A5125) renders identically with zero
 * external network variance.
 */
function renderZplToCanvas(canvas, zplStr, onReady) {
  if (!canvas || !zplStr) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const pwMatch = /\^PW(\d+)/.exec(zplStr);
  const llMatch = /\^LL(\d+)/.exec(zplStr);
  const width = pwMatch ? parseInt(pwMatch[1], 10) : 1063;
  const height = llMatch ? parseInt(llMatch[1], 10) : 803;
  canvas.width = width;
  canvas.height = height;

  // Crisp pure white background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Extract the label block (last ^XA...^XZ containing ^FD or ^PQ)
  const blocks = [...zplStr.matchAll(/\^XA([\s\S]*?)\^XZ/g)].map((m) => m[1]);
  const labelBlock = [...blocks].reverse().find((b) => /\^(?:FD|BC|GB)/.test(b)) || zplStr;

  // Parse label-level fields separated by ^FS
  const rawSegments = labelBlock.split('^FS');
  const fields = [];
  let barcodeField = null;

  for (const rawSeg of rawSegments) {
    const seg = rawSeg.replace(/\r?\n/g, '').trim();
    if (!seg) continue;

    const originMatch = /\^(FT|FO)(\d+),(\d+)/.exec(seg);
    if (!originMatch) continue;

    const originType = originMatch[1]; // 'FO' or 'FT'
    const x = parseInt(originMatch[2], 10);
    const y = parseInt(originMatch[3], 10);

    // Graphic Box (^GBw,h,t)
    const gbMatch = /\^GB(\d+),(\d+),(\d+)/.exec(seg);
    if (gbMatch && !seg.includes('^FD')) {
      fields.push({
        type: 'box',
        x,
        y,
        w: parseInt(gbMatch[1], 10),
        h: Math.max(1, parseInt(gbMatch[2], 10)),
      });
      continue;
    }

    // Barcode (^BYw ... ^BC[RN],h ... ^FDdata)
    const bcMatch = /\^BC([RN]),(\d+)[^^]*\^FD([\s\S]*)/.exec(seg);
    if (bcMatch) {
      const byMatch = /\^BY(\d+)/.exec(seg);
      barcodeField = {
        x,
        y,
        originType,
        moduleWidth: byMatch ? Math.max(1, parseInt(byMatch[1], 10)) : 3,
        orient: bcMatch[1],
        height: parseInt(bcMatch[2], 10) || 120,
        data: decodeZplCode128Text(bcMatch[3]),
      };
      continue;
    }

    // Text (^A0[RN],h,w ... optional ^FBw,lines,space,align ... ^FDtext)
    const fontMatch = /\^A0([RN]),(\d+),(\d+)/.exec(seg);
    const fdMatch = /\^FD([\s\S]*)/.exec(seg);
    if (fontMatch && fdMatch) {
      const fbMatch = /\^FB(\d+),(\d+),(-?\d+),([LCR])/.exec(seg);
      const text = fdMatch[1];
      if (!text) continue;
      fields.push({
        type: 'text',
        originType,
        x,
        y,
        orient: fontMatch[1],
        fontH: parseInt(fontMatch[2], 10),
        fontW: parseInt(fontMatch[3], 10),
        fbWidth: fbMatch ? parseInt(fbMatch[1], 10) : 0,
        fbLines: fbMatch ? Math.max(1, parseInt(fbMatch[2], 10)) : 1,
        fbSpace: fbMatch ? parseInt(fbMatch[3], 10) : 0,
        fbAlign: fbMatch ? fbMatch[4] : 'L',
        text,
      });
    }
  }

  // 1. Draw graphic divider lines
  ctx.fillStyle = '#000000';
  for (const field of fields) {
    if (field.type === 'box') {
      ctx.fillRect(field.x, field.y, field.w, field.h);
    }
  }

  // 2. Draw text fields using Zebra Font 0 proportional metrics
  for (const f of fields) {
    if (f.type !== 'text') continue;

    ctx.save();
    ctx.fillStyle = '#000000';
    // Match Zebra Font 0 weight & aspect ratio (Arial Bold scaled horizontally)
    const fontH = Math.max(10, f.fontH);
    const fontW = Math.max(10, f.fontW);
    const isBoldField = fontH >= 38 || /^RATE:/i.test(f.text);
    const weight = isBoldField ? 800 : 700;
    const face = '"Helvetica Neue", Arial, Helvetica, sans-serif';
    // Zebra Font 0 is slightly narrower than Arial, ~0.88 natural ratio
    const baseScaleX = Math.max(0.6, Math.min(1.25, (fontW / fontH) * 0.90));

    ctx.font = `${weight} ${fontH}px ${face}`;

    if (f.orient === 'R') {
      // In ZPL II: ^FTx,y places the baseline at x (glyphs span [x, x+fontH]),
      // ^FOx,y places the top-left of the box at x (glyphs span [x, x+fontH]).
      // After rotate(+90°), local +Y points along label -X, so shifting origin
      // by +fontH for ^FO aligns both ^FT and ^FO identically with Zebra/BOXP.
      const shiftX = f.originType === 'FO' ? fontH : 0;
      ctx.translate(f.x + shiftX, f.y);
      ctx.rotate(Math.PI / 2);
      ctx.scale(baseScaleX, 1);
      ctx.textBaseline = f.originType === 'FT' ? 'alphabetic' : 'top';
      const maxW = f.fbWidth > 0 ? f.fbWidth / baseScaleX : 0;
      const lines = f.fbLines > 1 && maxW > 0
        ? wrapTextLines(ctx, f.text, maxW, f.fbLines)
        : [f.text];
      const lineStep = fontH + f.fbSpace;
      lines.forEach((line, idx) => {
        ctx.fillText(line, 0, idx * lineStep);
      });
    } else {
      ctx.textBaseline = f.originType === 'FT' ? 'alphabetic' : 'top';
      const effectiveW = f.fbWidth > 0 ? f.fbWidth / baseScaleX : 0;
      const lines = f.fbWidth > 0
        ? wrapTextLines(ctx, f.text, effectiveW, f.fbLines)
        : [f.text];

      // If single-line field slightly overflows its ^FB box, auto-shrink horizontally to avoid clipping
      let scaleX = baseScaleX;
      if (f.fbWidth > 0 && f.fbLines === 1 && lines.length === 1) {
        const rawTextW = ctx.measureText(lines[0]).width * baseScaleX;
        if (rawTextW > f.fbWidth && rawTextW > 0) {
          scaleX = Math.max(0.55, baseScaleX * ((f.fbWidth - 2) / rawTextW));
        }
      }

      const scaledMaxW = f.fbWidth > 0 ? f.fbWidth / scaleX : 0;
      let anchorX = f.x;
      if (f.fbWidth > 0) {
        if (f.fbAlign === 'C') {
          ctx.textAlign = 'center';
          anchorX = f.x + f.fbWidth / 2;
        } else if (f.fbAlign === 'R') {
          ctx.textAlign = 'right';
          anchorX = f.x + f.fbWidth;
        } else {
          ctx.textAlign = 'left';
        }
      } else {
        ctx.textAlign = 'left';
      }

      const lineStep = fontH + f.fbSpace;
      lines.forEach((line, idx) => {
        ctx.save();
        ctx.translate(anchorX, f.y + idx * lineStep);
        ctx.scale(scaleX, 1);
        ctx.fillText(line, 0, 0, scaledMaxW > 0 ? scaledMaxW : undefined);
        ctx.restore();
      });
    }
    ctx.restore();
  }

  // 3. Draw Code 128 barcode synchronously via SVG -> Image
  if (barcodeField && barcodeField.data) {
    try {
      const tempSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      JsBarcode(tempSvg, barcodeField.data, {
        format: 'CODE128',
        width: barcodeField.moduleWidth,
        height: barcodeField.height,
        displayValue: false,
        margin: 0,
        background: '#ffffff',
        lineColor: '#000000',
      });

      const xml = new XMLSerializer().serializeToString(tempSvg);
      const svg64 = btoa(unescape(encodeURIComponent(xml)));
      const img = new Image();
      img.onload = () => {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (barcodeField.orient === 'R') {
          // CRITICAL FIX: In ZPL II, ^FOx,y^BCR,h occupies label X ∈ [x, x+h]
          // and Y ∈ [y, y+barLen]. Canvas rotate(+90°) maps local +Y to label -X,
          // so we MUST translate to (x + h, y) before rotating — otherwise the
          // barcode renders h dots (≈10mm) too low right over barcodeNo & description!
          ctx.translate(barcodeField.x + barcodeField.height, barcodeField.y);
          ctx.rotate(Math.PI / 2);
        } else {
          ctx.translate(barcodeField.x, barcodeField.y);
        }
        ctx.drawImage(img, 0, 0);
        ctx.restore();
        if (typeof onReady === 'function') {
          try {
            onReady(canvas.toDataURL('image/png'));
          } catch {
            // ignore canvas export errors
          }
        }
      };
      img.onerror = () => {
        if (typeof onReady === 'function') {
          try { onReady(canvas.toDataURL('image/png')); } catch {}
        }
      };
      img.src = 'data:image/svg+xml;base64,' + svg64;
      return;
    } catch (e) {
      console.warn('Canvas barcode render failed:', e);
    }
  }

  if (typeof onReady === 'function') {
    try {
      onReady(canvas.toDataURL('image/png'));
    } catch {
      // ignore canvas export errors
    }
  }
}

/**
 * Universal BOXP / 90×68 ZPL Label Preview Component.
 *
 * Uses the EXACT same ZPL generated for the thermal printer so on-screen
 * preview, browser print / PDF download, and raw BOXP output stay 100% aligned.
 */
export default function GrcZplLabelPreview({
  row,
  zpl: directZpl = null,
  config = DEFAULT_BOXP_CONFIG,
  isPrint = false,
  showControls = true,
}) {
  const [readingView, setReadingView] = useState(true);
  const [showZpl, setShowZpl] = useState(false);
  const [canvasDataUrl, setCanvasDataUrl] = useState(null);
  const canvasRef = useRef(null);

  const labelWidthMm = Math.max(25, Number(config?.labelWidthMm) || 90);
  const labelHeightMm = Math.max(20, Number(config?.labelHeightMm) || 68);

  // Compute the single source of truth ZPL
  const activeZpl = useMemo(() => {
    if (directZpl) return directZpl.trim();
    if (!row) return '';
    return getSingleLabelZplWithHeader(row, config).trim();
  }, [directZpl, row, config]);

  // Detect whether this ZPL actually uses 90° rotated fields (^BCR / ^A0R)
  const isRotatedZpl = useMemo(() => /\^(?:BC|A0)R\b/.test(activeZpl), [activeZpl]);

  useEffect(() => {
    if (!activeZpl) return;
    let cancelled = false;
    setCanvasDataUrl(null);
    const targetCanvas = canvasRef.current || (typeof document !== 'undefined' ? document.createElement('canvas') : null);
    if (targetCanvas) {
      renderZplToCanvas(targetCanvas, activeZpl, (url) => {
        if (!cancelled) setCanvasDataUrl(url);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [activeZpl]);

  if (!activeZpl) {
    return <div className="p-4 text-center text-xs text-slate-500">No label data available</div>;
  }

  // Print / PDF surface — exact physical mm dimensions, zero margins, zero rotation mismatch
  if (isPrint) {
    return (
      <div
        className="zpl-print-label"
        style={{
          width: `${labelWidthMm}mm`,
          height: `${labelHeightMm}mm`,
          maxWidth: `${labelWidthMm}mm`,
          maxHeight: `${labelHeightMm}mm`,
          boxSizing: 'border-box',
          margin: 0,
          padding: 0,
          overflow: 'hidden',
          display: 'block',
          background: '#fff',
        }}
      >
        {canvasDataUrl ? (
          <img
            data-zpl-barcode="1"
            src={canvasDataUrl}
            alt="BOXP Barcode Label"
            style={{
              width: `${labelWidthMm}mm`,
              height: `${labelHeightMm}mm`,
              objectFit: 'fill',
              display: 'block',
              margin: 0,
              padding: 0,
              imageRendering: 'crisp-edges',
            }}
          />
        ) : (
          <canvas
            ref={canvasRef}
            style={{
              width: `${labelWidthMm}mm`,
              height: `${labelHeightMm}mm`,
              display: 'block',
            }}
          />
        )}
      </div>
    );
  }

  const rotateForReading = isRotatedZpl && readingView;

  return (
    <div className="zpl-preview-card flex flex-col items-center select-none">
      {/* Header Controls */}
      {showControls && (
        <div className="mb-3 flex w-full max-w-[500px] flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 text-[12px]">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-white">
              {labelWidthMm} × {labelHeightMm} MM ZPL
            </span>
            <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Exact 300 DPI Preview
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {isRotatedZpl && (
              <button
                type="button"
                onClick={() => setReadingView((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11.5px] font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                title="Toggle between Reading Orientation and Roll Feed Orientation"
              >
                <Icon name="refresh" size={12} />
                {readingView ? 'View: Reading' : 'View: Printhead'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowZpl((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11.5px] font-medium shadow-sm ${
                showZpl
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon name="file" size={12} />
              {showZpl ? 'Hide ZPL' : 'View ZPL'}
            </button>
          </div>
        </div>
      )}

      {/* Visual Label Frame — exact aspect ratio, upright with zero accidental rotation */}
      <div className="relative flex items-center justify-center p-2">
        <div
          className="relative rounded-md bg-white shadow-lg border border-slate-300 overflow-hidden"
          style={
            rotateForReading
              ? {
                  width: `${labelHeightMm}mm`,
                  height: `${labelWidthMm}mm`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }
              : {
                  width: `${labelWidthMm}mm`,
                  height: `${labelHeightMm}mm`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }
          }
        >
          <div
            style={{
              width: `${labelWidthMm}mm`,
              height: `${labelHeightMm}mm`,
              transform: rotateForReading ? 'rotate(270deg)' : 'none',
              transformOrigin: 'center center',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
            }}
          >
            {canvasDataUrl ? (
              <img
                src={canvasDataUrl}
                alt="Exact BOXP ZPL Preview"
                className="pointer-events-none"
                style={{
                  width: `${labelWidthMm}mm`,
                  height: `${labelHeightMm}mm`,
                  objectFit: 'fill',
                  display: 'block',
                  imageRendering: 'crisp-edges',
                }}
              />
            ) : (
              <canvas
                ref={canvasRef}
                style={{
                  width: `${labelWidthMm}mm`,
                  height: `${labelHeightMm}mm`,
                  display: 'block',
                }}
              />
            )}
            {/* Screen-only guide showing the preprinted Woven Essence zones (NEVER printed) */}
            {isRotatedZpl && config?.layoutMode !== 'rotated_full' && (
              <>
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: 0,
                    right: 0,
                    bottom: 0,
                    width: '53.5%',
                    background: 'rgba(217, 174, 84, 0.14)',
                    borderLeft: '1px dashed rgba(180, 120, 20, 0.55)',
                    pointerEvents: 'none',
                  }}
                />
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '46.5%',
                    height: '22%',
                    background: 'rgba(100, 116, 139, 0.10)',
                    borderBottom: '1px dashed rgba(100, 116, 139, 0.5)',
                    pointerEvents: 'none',
                  }}
                />
              </>
            )}
          </div>
        </div>
      </div>

      {/* Orientation Helper Subtitle */}
      {showControls && (
        <div className="mt-1 text-[11px] text-slate-500 text-center">
          {isRotatedZpl
            ? (readingView
                ? 'Upright reading view of preprinted 68×90 mm sticker. Shaded zones are preprinted (left blank in PDF & ZPL).'
                : 'Physical feed orientation (90×68 mm). Shaded golden/grey zones remain blank on printer output.')
            : `Plain upright 0° layout (${labelWidthMm}×${labelHeightMm} mm @ ${config?.dpi || 300} DPI).`}
        </div>
      )}

      {/* Raw ZPL Inspector Drawer */}
      {showZpl && (
        <div className="mt-3 w-full max-w-[500px] rounded-lg border border-slate-300 bg-slate-900 p-3 text-left shadow-inner">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-mono font-bold text-slate-300">Generated ZPL (Source of Truth)</span>
            <button
              type="button"
              className="text-xs text-brand hover:underline"
              onClick={() => navigator.clipboard?.writeText(activeZpl)}
            >
              Copy ZPL
            </button>
          </div>
          <pre className="max-h-48 overflow-auto font-mono text-[11px] leading-relaxed text-emerald-400 select-all">
            {activeZpl}
          </pre>
        </div>
      )}
    </div>
  );
}

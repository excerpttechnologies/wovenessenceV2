'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_TSC_SETTINGS, downloadTscPrn, loadTscSettings, printTscPages,
  renderTscPage, renderTscRun, saveTscSettings, tscLabelRows, tscLayout, tscTestRows,
} from '@/lib/tscLabelPrint';

const fields = [
  ['labelWidth', 'Sticker width'], ['labelHeight', 'Sticker height'],
  ['horizontalGap', 'Gap between stickers'], ['verticalGap', 'Feed gap between rows'],
  ['leftMargin', 'Left liner margin'], ['rightMargin', 'Right liner margin'],
  ['xOffset', 'Global X offset'], ['yOffset', 'Global Y offset'],
  ['rightAdjustment', 'Right sticker X adjustment'], ['padding', 'Minimum padding'],
];

export default function TscLabelPanel({ rows, profile = 'standard', pendingCount = 0 }) {
  const [settings, setSettings] = useState(DEFAULT_TSC_SETTINGS);
  const [draft, setDraft] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [rowIndex, setRowIndex] = useState(0);
  const labels = useMemo(() => tscLabelRows(rows), [rows]);
  const layout = useMemo(() => tscLayout(settings), [settings]);
  const rowCount = Math.ceil(labels.length / 2);
  const index = Math.min(rowIndex, Math.max(0, rowCount - 1));

  useEffect(() => setSettings(loadTscSettings()), []);
  useEffect(() => {
    setPreview(null);
    setPreviewError('');
    if (!labels.length) return;
    try {
      setPreview(renderTscPage(labels.slice(index * 2, index * 2 + 2), layout, profile));
    } catch (err) {
      setPreviewError(err.message);
    }
  }, [labels, index, layout, profile]);

  async function output(mode, test = false) {
    if (busy || (!test && (!labels.length || pendingCount))) return;
    setBusy(true);
    setError('');
    try {
      const current = test && draft ? tscLayout(draft) : layout;
      const pages = renderTscRun(test ? tscTestRows(2) : labels, current, profile);
      if (mode === 'prn') downloadTscPrn(pages, current, test ? 'tsc-calibration.prn' : 'tsc-grc-labels.prn');
      else await printTscPages(pages, current);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-xs text-slate-700">
          TSC {layout.config.labelWidth} × {layout.heightMm} mm stickers · {layout.widthMm} mm stock · {layout.config.dpi} DPI
        </span>
        <button type="button" className="btn" onClick={() => { setError(''); setDraft(draft ? null : { ...settings }); }}>
          {draft ? 'Close calibration' : 'TSC calibration'}
        </button>
        <button type="button" className="btn" disabled={busy || !labels.length || pendingCount > 0} onClick={() => output('prn')}>
          Download TSC PRN
        </button>
        <button type="button" className="btn bg-brand text-white" disabled={busy || !labels.length || pendingCount > 0} onClick={() => output('print')}>
          Print to TSC
        </button>
      </div>
      {draft && (
        <form className="space-y-3 rounded border border-slate-200 p-3" onSubmit={(event) => {
          event.preventDefault();
          setError('');
          try { setSettings(saveTscSettings(draft)); setDraft(null); }
          catch (err) { setError(err.message); }
        }}>
          <p className="text-xs text-slate-600">Measure the sticker, both gaps and the liner before printing. Choose a matching paper size in the TSC driver and print at 100% scale.</p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <label className="text-xs">Printer resolution
              <select className="f-input" value={draft.dpi} onChange={(event) => setDraft({ ...draft, dpi: event.target.value })}>
                <option value={203}>203 DPI (TTP-244 Pro)</option>
                <option value={300}>300 DPI (TE310)</option>
              </select>
            </label>
            {fields.map(([key, label]) => (
              <label key={key} className="text-xs">{label} (mm)
                <input className="f-input" type="number" step="0.1" required value={draft[key]}
                  onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn bg-brand text-white">Save Settings</button>
            <button type="button" className="btn" onClick={() => { setError(''); setDraft({ ...DEFAULT_TSC_SETTINGS }); }}>Reset to Default</button>
            <button type="button" className="btn" disabled={busy} onClick={() => output('print', true)}>Print Test Label</button>
            <button type="button" className="btn" disabled={busy} onClick={() => output('prn', true)}>Download Test PRN</button>
          </div>
        </form>
      )}
      {pendingCount > 0 && <p className="text-xs text-amber-800">Set a valid count for every selected batch before printing.</p>}
      {(error || previewError) && <p role="alert" className="text-xs text-red-700">{error || previewError}</p>}
      {preview && (
        <div className="overflow-auto rounded border border-slate-200 bg-slate-100 p-2">
          <div className="relative bg-white" style={{ width: `${layout.widthMm}mm`, height: `${layout.heightMm}mm` }}>
            <img src={preview.src} alt={preview.symbols.map(({ value }) => value).join(', ')} className="absolute left-0 top-0 h-full max-w-none"
              style={{ width: `${layout.width / layout.dots(1)}mm`, imageRendering: 'pixelated' }} />
            {layout.columns.map(({ start }) => (
              <div key={start} aria-hidden="true" className="pointer-events-none absolute top-0 h-full border border-dashed border-slate-400"
                style={{ left: `${start}mm`, width: `${layout.config.labelWidth}mm` }} />
            ))}
          </div>
        </div>
      )}
      {rowCount > 1 && (
        <div className="flex items-center gap-2 text-xs">
          <button type="button" className="btn" disabled={index === 0} onClick={() => setRowIndex(index - 1)}>Previous row</button>
          <span>Row {index + 1} of {rowCount}</span>
          <button type="button" className="btn" disabled={index + 1 === rowCount} onClick={() => setRowIndex(index + 1)}>Next row</button>
        </div>
      )}
    </div>
  );
}

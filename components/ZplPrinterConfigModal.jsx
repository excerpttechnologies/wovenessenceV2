'use client';
import { useState, useEffect } from 'react';
import Icon from './Icon';
import BoxpTransportSettings from './BoxpTransportSettings';
import GrcZplLabelPreview from './GrcZplLabelPreview';
import {
  DEFAULT_ZPL_CONFIG,
  DEFAULT_BOXP_CONFIG,
  DEFAULT_TSC_SINGLE_CONFIG,
  loadZplConfig,
  saveZplConfig,
  loadBoxpZplConfig,
  saveBoxpZplConfig,
  resetBoxpZplConfig,
  loadTscSingleConfig,
  saveTscSingleConfig,
  resetTscSingleConfig,
  resetZplConfigToPrnReference,
  resetZplConfigToOptimized,
  mmToDots,
  generateTestPrn,
  downloadPrnFile,
  sendToZebraBrowserPrint,
} from '@/lib/zpl90x68';

const SAMPLE_PREVIEW_ROW = {
  barcodeNo: '12A5076',
  barcodeGenerated: 'G567*05492*1*2',
  printDescription: 'FANCY, REAL BANDHANI TIE & DIE SAREE',
  hsn: '520811',
  itemCode: '15-S-CTN',
  encodedPurRate: 'MAOT',
  qty: 1,
  uom: 'PC',
  offerPrice: '2230',
  retailPrice: '2480',
};

export default function ZplPrinterConfigModal({ open, onClose, onSave, boxp = false, tscSingle = false }) {
  const defaultCfg = boxp ? DEFAULT_BOXP_CONFIG : (tscSingle ? DEFAULT_TSC_SINGLE_CONFIG : DEFAULT_ZPL_CONFIG);
  const [cfg, setCfg] = useState(defaultCfg);
  const [testStatus, setTestStatus] = useState('');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [installedPrinters, setInstalledPrinters] = useState([]);
  const [loadingPrinters, setLoadingPrinters] = useState(false);

  useEffect(() => {
    if (open) {
      const loaded = boxp
        ? loadBoxpZplConfig()
        : (tscSingle ? loadTscSingleConfig() : loadZplConfig());
      setCfg(boxp ? { ...loaded, dpi: loaded.dpi || 300 } : loaded);
      setTestStatus('');
      setSavedSuccess(false);
      setShowPreview(false);

      if (boxp) return;

      // Query installed Windows printers for TSC Single Label / generic ZPL modes
      setLoadingPrinters(true);
      fetch('/api/zpl/printers')
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.printers)) {
            setInstalledPrinters(d.printers);
            if (tscSingle) {
              const tscMatch = d.printers.find((p) => /TSC/i.test(`${p.Name} ${p.DriverName || ''}`));
              if (tscMatch && (!loaded.printerModel || !/TSC/i.test(loaded.printerModel))) {
                setCfg((prev) => ({ ...prev, printerModel: tscMatch.Name }));
              }
            } else if (!loaded.printerModel || loaded.printerModel.includes('Zebra Thermal')) {
              if (d.recommended) {
                setCfg((prev) => ({ ...prev, printerModel: d.recommended }));
              }
            }
          }
        })
        .catch(() => {})
        .finally(() => setLoadingPrinters(false));
    }
  }, [open, boxp, tscSingle]);

  if (!open) return null;

  const handleChange = (field, val) => {
    setCfg((prev) => ({ ...prev, [field]: val }));
    setSavedSuccess(false);
  };

  const handleDimensionChange = (field, rawVal) => {
    const num = Number(rawVal);
    setCfg((prev) => {
      const next = { ...prev, [field]: rawVal === '' ? '' : num };
      const dpi = Number(next.dpi) || 300;
      const w = Number(next.labelWidthMm) || 90;
      const h = Number(next.labelHeightMm) || 68;
      if (field === 'labelWidthMm' || field === 'dpi') next.printWidth = mmToDots(w, dpi);
      if (field === 'labelHeightMm' || field === 'dpi') next.labelLength = mmToDots(h, dpi);
      return next;
    });
    setSavedSuccess(false);
  };

  const handleSave = () => {
    const normalized = {
      ...cfg,
      labelWidthMm: Math.max(25, Math.min(150, Number(cfg.labelWidthMm) || 90)),
      labelHeightMm: Math.max(20, Math.min(150, Number(cfg.labelHeightMm) || 68)),
      labelGapMm: Math.max(0, Math.min(10, Number(cfg.labelGapMm ?? 2))),
      dpi: Number(cfg.dpi) || 300,
    };
    normalized.printWidth = mmToDots(normalized.labelWidthMm, normalized.dpi);
    normalized.labelLength = mmToDots(normalized.labelHeightMm, normalized.dpi);
    if (boxp) saveBoxpZplConfig(normalized);
    else if (tscSingle) saveTscSingleConfig(normalized);
    else saveZplConfig(normalized);
    setCfg(normalized);
    setSavedSuccess(true);
    if (onSave) onSave(normalized);
    setTimeout(() => {
      onClose();
    }, 350);
  };

  const handleResetToDefault = () => {
    const fresh = boxp
      ? resetBoxpZplConfig()
      : (tscSingle ? resetTscSingleConfig() : resetZplConfigToOptimized());
    setCfg(fresh);
    setTestStatus('Reset to recommended upright defaults.');
    if (onSave) onSave(fresh);
  };

  const handleResetToPrn = () => {
    const ref = (boxp || tscSingle)
      ? { ...(tscSingle ? DEFAULT_TSC_SINGLE_CONFIG : DEFAULT_BOXP_CONFIG), layoutMode: 'preview_match', barcodeOrientation: 'N' }
      : resetZplConfigToPrnReference();
    if (boxp) saveBoxpZplConfig(ref);
    else if (tscSingle) saveTscSingleConfig(ref);
    setCfg(ref);
    setTestStatus('Loaded plain upright 0° layout.');
    if (onSave) onSave(ref);
  };

  const handleDownloadTestPrn = (count = 1) => {
    const zpl = generateTestPrn(count, cfg);
    const prefix = tscSingle ? 'tsc_single' : (boxp ? 'boxp' : 'test');
    downloadPrnFile(zpl, `${prefix}_${count}_labels_${cfg.labelWidthMm}x${cfg.labelHeightMm}.prn`);
    setTestStatus(`Downloaded ${count} label test PRN file.`);
  };

  const handleDirectTestPrint = async (count = 1) => {
    const targetName = cfg.printerModel || (tscSingle ? 'TSC TE310' : 'BOXP BP 4304e (300 dpi) - ZPL');
    setTestStatus(`Connecting to ${targetName} for ${count} test label...`);
    const zpl = generateTestPrn(count, cfg);
    const res = await sendToZebraBrowserPrint(zpl, targetName);
    if (res.success) {
      setTestStatus(`Sent to printer "${res.printerName}" successfully!`);
    } else {
      const errText = res.error || 'Printer is offline or not connected.';
      const formatted = errText.includes('(Tip:')
        ? errText
        : `${errText} (Tip: Ensure Zebra Browser Print is running, or use "Download .PRN File")`;
      setTestStatus(`Direct print failed: ${formatted}`);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[92vh] w-full max-w-[700px] flex-col rounded-xl bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded bg-brand/10 text-brand">
              <Icon name="printer" size={16} />
            </span>
            <div>
              <h3 className="text-[16px] font-bold text-slate-900">
                {boxp
                  ? 'BOXP BP 4304e Calibration Settings'
                  : (tscSingle
                      ? 'TSC Single Label Calibration Settings (90×68 mm)'
                      : '90×68 MM ZPL Printer Configuration')}
              </h3>
              {(boxp || tscSingle) && (
                <p className="text-[11px] text-slate-500">
                  {boxp
                    ? 'Saved separately for BOXP — does not affect TSC printer settings.'
                    : 'Saved separately for TSC Single Label — does not affect BOXP or TSC Dual-column settings.'}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700"
            aria-label="Close"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-[13px]">
          {savedSuccess && (
            <div className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-emerald-800">
              {boxp
                ? 'BOXP settings saved successfully!'
                : (tscSingle
                    ? 'TSC Single Label settings saved successfully!'
                    : 'Printer configuration saved successfully!')}
            </div>
          )}

          {/* Section 1: Media & Dimensions */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
            <h4 className="font-semibold text-slate-800 mb-2.5">
              1. Physical Label Dimensions &amp; Calibration
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Label Width (mm)
                </label>
                <input
                  type="number"
                  min="25"
                  max="150"
                  step="0.5"
                  value={cfg.labelWidthMm}
                  onChange={(e) => handleDimensionChange('labelWidthMm', e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Label Height (mm)
                </label>
                <input
                  type="number"
                  min="20"
                  max="150"
                  step="0.5"
                  value={cfg.labelHeightMm}
                  onChange={(e) => handleDimensionChange('labelHeightMm', e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Label Gap (mm)
                </label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="0.5"
                  value={cfg.labelGapMm ?? 2}
                  onChange={(e) => handleChange('labelGapMm', Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  DPI
                </label>
                <select
                  value={cfg.dpi}
                  onChange={(e) => handleDimensionChange('dpi', e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-800"
                >
                  <option value={300}>300 DPI ({tscSingle ? 'TSC TE310' : 'BP 4304e'})</option>
                  <option value={203}>203 DPI{tscSingle ? ' (TSC TTP-244)' : ''}</option>
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Horizontal Offset (mm)
                </label>
                <input
                  type="number"
                  min="-15"
                  max="15"
                  step="0.5"
                  value={cfg.horizontalOffsetMm ?? 0}
                  onChange={(e) => handleChange('horizontalOffsetMm', Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Vertical Offset (mm)
                </label>
                <input
                  type="number"
                  min="-15"
                  max="15"
                  step="0.5"
                  value={cfg.verticalOffsetMm ?? 0}
                  onChange={(e) => handleChange('verticalOffsetMm', Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Print Width (^PW dots)
                </label>
                <input
                  type="number"
                  value={mmToDots(cfg.labelWidthMm || 90, cfg.dpi || 300)}
                  readOnly
                  className="w-full rounded border border-slate-300 bg-slate-100 px-2.5 py-1.5 font-mono text-slate-600"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Print Darkness (^MD 0-30)
                </label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={cfg.printDarkness ?? 10}
                  onChange={(e) => handleChange('printDarkness', Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Print Speed (^PR ips)
                </label>
                <select
                  value={cfg.printSpeed || 4}
                  onChange={(e) => handleChange('printSpeed', Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-800"
                >
                  <option value={2}>2 ips (High Quality)</option>
                  <option value={3}>3 ips</option>
                  <option value={4}>4 ips (Standard)</option>
                  <option value={5}>5 ips</option>
                  <option value={6}>6 ips (Fast)</option>
                </select>
              </div>
            </div>
            <div className="mt-2 text-[11px] text-slate-500">
              Calculated dots: <span className="font-mono font-semibold text-slate-700">{mmToDots(cfg.labelWidthMm || 90, cfg.dpi || 300)} × {mmToDots(cfg.labelHeightMm || 68, cfg.dpi || 300)}</span> ({cfg.dpi || 300} DPI, <code>(mm / 25.4) × DPI</code>)
            </div>
          </div>

          {/* Section 2: Barcode & Orientation */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
            <h4 className="font-semibold text-slate-800 mb-2.5">
              2. Barcode Sizing &amp; Orientation
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Barcode Type
                </label>
                <input
                  type="text"
                  value={cfg.barcodeType || 'Code 128'}
                  readOnly
                  className="w-full rounded border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-slate-700 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Barcode Width (^BY)
                </label>
                <input
                  type="number"
                  min="1"
                  max="6"
                  value={cfg.barcodeModuleWidth ?? 4}
                  onChange={(e) => handleChange('barcodeModuleWidth', Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Barcode Height (dots)
                </label>
                <input
                  type="number"
                  min="60"
                  max="220"
                  value={cfg.barcodeHeight ?? 112}
                  onChange={(e) => handleChange('barcodeHeight', Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Orientation
                </label>
                <select
                  value={cfg.layoutMode || 'exact_prn'}
                  onChange={(e) => {
                    const mode = e.target.value;
                    const barcodeOrientation = mode === 'preview_match' ? 'N' : 'R';
                    setCfg((prev) => ({ ...prev, layoutMode: mode, barcodeOrientation }));
                    setSavedSuccess(false);
                  }}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-800"
                >
                  <option value="exact_prn">Preprinted 90×68 Sticker (90° CW, White Area Only) - Recommended</option>
                  <option value="rotated_full">Full 90° Rotated (Plain Stock)</option>
                  <option value="preview_match">Full Upright 0° (Plain Stock)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  RATE Font Height
                </label>
                <input
                  type="number"
                  value={cfg.rateFontH ?? 50}
                  onChange={(e) => handleChange('rateFontH', Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  RATE Font Width
                </label>
                <input
                  type="number"
                  value={cfg.rateFontW ?? 54}
                  onChange={(e) => handleChange('rateFontW', Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Code Text Font H
                </label>
                <input
                  type="number"
                  value={cfg.barcodeTextH ?? 38}
                  onChange={(e) => handleChange('barcodeTextH', Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  Code Text Font W
                </label>
                <input
                  type="number"
                  value={cfg.barcodeTextW ?? 42}
                  onChange={(e) => handleChange('barcodeTextW', Number(e.target.value))}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Printer Model & Connection Method */}
          {boxp ? <BoxpTransportSettings labelConfig={cfg} /> : (
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5">
              <h4 className="font-semibold text-slate-800 mb-2.5">
                3. Printer Model &amp; Communication Method
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                    Target Windows Printer {loadingPrinters ? '(Detecting...)' : ''}
                  </label>
                  {installedPrinters.length > 0 ? (
                    <select
                      value={cfg.printerModel}
                      onChange={(e) => handleChange('printerModel', e.target.value)}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800"
                    >
                      {installedPrinters.map((p) => (
                        <option key={p.Name} value={p.Name}>
                          {p.Name} {p.PortName ? `(${p.PortName})` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={cfg.printerModel}
                      onChange={(e) => handleChange('printerModel', e.target.value)}
                      placeholder={tscSingle ? 'e.g. TSC TE310' : 'e.g. BOXP BP 4304e (300 dpi) - ZPL'}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                    Default Print Method
                  </label>
                  <select
                    value={cfg.connectionMode}
                    onChange={(e) => handleChange('connectionMode', e.target.value)}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-800"
                  >
                    <option value="browser_print">Direct Print to USB Spooler (Recommended)</option>
                    <option value="download_prn">Download .PRN File</option>
                    <option value="visual_print">Visual 90×68 mm High-Res PDF Print</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Section 4: Testing, Preview & Presets */}
          <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h4 className="font-semibold text-amber-900">
                4. Test Label &amp; Preview
              </h4>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleResetToDefault}
                  className="text-[11.5px] text-brand font-medium underline hover:text-brand-dark"
                >
                  Reset to Default
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={handleResetToPrn}
                  className="text-[11.5px] text-slate-600 underline hover:text-slate-900"
                >
                  Plain Upright 0°
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              <button
                type="button"
                onClick={() => setShowPreview((p) => !p)}
                className="btn btn-sm bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                {showPreview ? 'Hide Preview' : 'Print Preview'}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTestPrn(1)}
                className="btn btn-sm bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                Download Test PRN (1)
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTestPrn(2)}
                className="btn btn-sm bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                Download Test PRN (2)
              </button>
              {!boxp && (
                <button
                  type="button"
                  onClick={() => handleDirectTestPrint(1)}
                  className="btn btn-sm border-brand text-brand bg-brand/5 hover:bg-brand hover:text-white"
                >
                  Print Test Label
                </button>
              )}
            </div>

            {showPreview && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 overflow-auto">
                <GrcZplLabelPreview row={SAMPLE_PREVIEW_ROW} config={cfg} showControls={true} />
              </div>
            )}

            {testStatus && (
              <div className="mt-2.5 text-[12px] font-medium text-slate-700 bg-white/80 p-2 rounded border border-amber-200">
                {testStatus}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-200 px-5 py-3 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="btn bg-white border-slate-300 text-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="btn btn-primary px-5"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}

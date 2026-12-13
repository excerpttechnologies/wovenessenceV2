'use client';

import { useOptions } from './useOptions';
import { useEffect, useMemo, useState } from 'react';
import {
  LuArrowLeft, LuArrowRight, LuCheck, LuDownload, LuFileSpreadsheet, LuRefreshCw, LuUpload, LuX,
} from 'react-icons/lu';
import Icon from './Icon';
import ImportProgressPanel from './ImportProgressPanel';
import { useScope } from './ScopeContext';

/* ==========================================================================
   DC EXCEL IMPORT - Inter Company Delivery Challan from Excel.

   The operator selects source and destination, uploads an Excel file with
   barcodes and quantities, and the system analyses barcode patterns against
   the actual database to validate stock before creating a DC.

   This is an ALTERNATIVE way of creating a DC - it uses the same DC creation
   API and database structure as manual DC creation.
   ========================================================================== */

const STEPS = [
  { key: 'source', label: 'Source' },
  { key: 'destination', label: 'Destination' },
  { key: 'upload', label: 'Upload' },
  { key: 'analyse', label: 'Analyse' },
  { key: 'preview', label: 'Preview' },
  { key: 'confirm', label: 'Confirm' },
  { key: 'result', label: 'Result' },
];

function Modal({ title, onClose, children, footer, busy, wide }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
      <div className={'flex max-h-[calc(100vh-2rem)] w-full flex-col rounded-lg bg-white shadow-xl ' + (wide ? 'max-w-[1400px]' : 'max-w-[1240px]')}>
        <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3">
          <span className="text-[15px] font-bold uppercase tracking-wide">{title}</span>
          <button type="button" onClick={onClose} disabled={busy} className="text-2xl leading-none text-inkmuted disabled:opacity-50" aria-label="Close">
            <LuX size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

function Stat({ label, value, tone = 'text-ink' }) {
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-inkmuted">{label}</div>
      <div className={'mt-0.5 text-[18px] font-bold ' + tone}>{value}</div>
    </div>
  );
}

function num(value) {
  return Number(value || 0).toLocaleString();
}

export default function DcExcelImport() {
  const { business: scopeBusiness, businesses, location: scopeLocation, locations, finYear: scopeFinYear } = useScope();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState('source');

  // Source selection
  const [sourceBusiness, setSourceBusiness] = useState(scopeBusiness || '');
  const [sourceLocation, setSourceLocation] = useState(scopeLocation || '');
  const [sourceStockPoint, setSourceStockPoint] = useState('');

  // Destination selection
  const [destBusiness, setDestBusiness] = useState('');
  const [destLocation, setDestLocation] = useState('');
  const [toStockPointId, setToStockPointId] = useState('');
  const destinationPoints = useOptions('stockpoint', '', !!destLocation && open, { business: destBusiness, location: destLocation, transferTarget: '1' });
  useEffect(() => setToStockPointId(''), [destLocation]);

  // Upload state
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(null);

  // Analysis state
  const [analysis, setAnalysis] = useState(null);
  const [columnMapping, setColumnMapping] = useState({});

  // Preview state
  const [previewFilter, setPreviewFilter] = useState('all');
  const [preview, setPreview] = useState({ rows: [], page: 1, pages: 1, total: 0, counts: {} });
  const [confirmed, setConfirmed] = useState(false);

  // Result state
  const [result, setResult] = useState(null);

  // Options for destination
  const [destBusinesses, setDestBusinesses] = useState([]);
  const [destLocations, setDestLocations] = useState([]);
  const [stockPoints, setStockPoints] = useState([]);
  const [sourceLocations, setSourceLocations] = useState([]);
  const [loadingSourceLocations, setLoadingSourceLocations] = useState(false);

  // Load destination businesses
  useEffect(() => {
    if (!open) return;
    fetch('/api/options?ref=business')
      .then((r) => r.json())
      .then((d) => setDestBusinesses(d.options || []))
      .catch(() => setDestBusinesses([]));
  }, [open]);

  // Load destination locations when dest business changes
  useEffect(() => {
    if (!destBusiness) {
      setDestLocations([]);
      return;
    }
    fetch('/api/options?ref=companylocations&transferTarget=1&business=' + destBusiness)
      .then((r) => r.json())
      .then((d) => setDestLocations(d.options || []))
      .catch(() => setDestLocations([]));
  }, [destBusiness]);

  // Load stock points for source location
  useEffect(() => {
    if (!sourceLocation) {
      setStockPoints([]);
      return;
    }
    fetch('/api/options?ref=stockpoint&location=' + sourceLocation + '&business=' + sourceBusiness)
      .then((r) => r.json())
      .then((d) => setStockPoints(d.options || []))
      .catch(() => setStockPoints([]));
  }, [sourceLocation, sourceBusiness]);

  // Load source locations when source business changes
  useEffect(() => {
    if (!sourceBusiness) {
      setSourceLocations([]);
      setSourceLocation('');
      setSourceStockPoint('');
      return;
    }
    setLoadingSourceLocations(true);
    setSourceLocation('');
    setSourceStockPoint('');
    fetch('/api/options?ref=companylocations&transferTarget=1&business=' + sourceBusiness)
      .then((r) => r.json())
      .then((d) => {
        const options = d.options || [];
        setSourceLocations(options);
        // Auto-select first location if only one exists
        if (options.length === 1) {
          setSourceLocation(options[0].value);
        }
      })
      .catch(() => setSourceLocations([]))
      .finally(() => setLoadingSourceLocations(false));
  }, [sourceBusiness]);

  function reset() {
    setStep('source');
    setSourceBusiness(scopeBusiness || '');
    setSourceLocation(scopeLocation || '');
    setSourceStockPoint('');
    setDestBusiness('');
    setDestLocation('');
    setFile(null);
    setError('');
    setProgress(null);
    setAnalysis(null);
    setColumnMapping({});
    setPreviewFilter('all');
    setPreview({ rows: [], page: 1, pages: 1, total: 0, counts: {} });
    setConfirmed(false);
    setResult(null);
  }

  function start() {
    reset();
    setOpen(true);
  }

  function close() {
    if (busy) return;
    setOpen(false);
  }

  const canProceedSource = sourceBusiness && sourceLocation;
  const canProceedDest = destBusiness && destLocation && toStockPointId;
  const canProceedUpload = file && canProceedSource && canProceedDest;

  async function runAnalysis() {
    if (!file) {
      setError('Please select an Excel file.');
      return;
    }
    if (!canProceedSource) {
      setError('Please select source business and location.');
      return;
    }
    if (!canProceedDest) {
      setError('Select the destination business, location and stock point.');
      return;
    }

    setBusy(true);
    setError('');
    setProgress({
      step: 'analysis',
      done: 0,
      total: 0,
      status: 'active',
      message: 'Analysing Excel file and barcode patterns...',
    });

    try {
      const form = new FormData();
      form.append('file', file);
      form.append('sourceBusiness', sourceBusiness);
      form.append('sourceLocation', sourceLocation);
      form.append('sourceStockPoint', sourceStockPoint);
      form.append('destBusiness', destBusiness);
      form.append('destLocation', destLocation);
      form.append('finYear', scopeFinYear || '');

      const response = await fetch('/api/dc-excel-import/analyze', {
        method: 'POST',
        body: form,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Analysis failed.');

      setAnalysis(data);
      setColumnMapping(data.columnMapping || {});
      setStep('analyse');
      setProgress(null);
    } catch (e) {
      setError(e.message);
      setProgress(null);
    } finally {
      setBusy(false);
    }
  }

  async function loadPreview(page = 1, nextFilter = previewFilter) {
    if (!analysis?.token) return;

    setBusy(true);
    setError('');
    setPreviewFilter(nextFilter);

    try {
      const response = await fetch('/api/dc-excel-import/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: analysis.token,
          filter: nextFilter,
          page,
          pageSize: 50,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Failed to load preview.');

      setPreview({
        rows: data.rows || [],
        page: data.page || 1,
        pages: data.pages || 1,
        total: data.total || 0,
        counts: data.counts || {},
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function executeImport() {
    if (!analysis?.token || !confirmed) return;

    setBusy(true);
    setError('');
    setProgress({
      step: 'execute',
      done: 0,
      total: 0,
      status: 'active',
      message: 'Creating Delivery Challan...',
    });

    try {
      /* the execute endpoint answers plain JSON, not the NDJSON progress
         stream the item-wise import uses - read it directly so real API
         errors (validation, stock, routing) reach the operator verbatim */
      const response = await fetch('/api/dc-excel-import/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: analysis.token,
          confirm: true, toStockPointId,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        throw new Error(data.error || 'The Delivery Challan could not be created.');
      }

      setResult(data);
      setStep('result');
      setProgress(null);
    } catch (e) {
      setError(e.message);
      setProgress(null);
    } finally {
      setBusy(false);
    }
  }

  const analysisSummary = analysis?.summary || {};
  const patternSummary = analysis?.patternSummary || {};
  const invalidBreakdown = analysis?.invalidBreakdown || [];
  const previewCounts = preview.counts || {};

  function defaultPreviewFilter() {
    if ((analysisSummary.validRows || 0) === 0 && (analysisSummary.invalidRows || 0) > 0) return 'invalid';
    if ((analysisSummary.validRows || 0) === 0 && (analysisSummary.alreadyInDestRows || 0) > 0) return 'already_in_dest';
    return 'all';
  }

  return (
    <>
      <button type="button" className="btn btn-primary" onClick={start}>
        <LuFileSpreadsheet size={15} /> DC Excel Import
      </button>

      {open && (
        <Modal
          title="DC Excel Import - Inter Company Delivery Challan"
          onClose={close}
          busy={busy}
          wide={step === 'preview' || step === 'confirm' || step === 'result'}
          footer={
            <>
              {step === 'source' && (
                <>
                  <button type="button" className="btn" onClick={close} disabled={busy}>Cancel</button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setStep('destination')}
                    disabled={!canProceedSource}
                  >
                    Next <LuArrowRight size={14} />
                  </button>
                </>
              )}
              {step === 'destination' && (
                <>
                  <button type="button" className="btn" onClick={() => setStep('source')} disabled={busy}>
                    <LuArrowLeft size={14} /> Back
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setStep('upload')}
                    disabled={!canProceedDest}
                  >
                    Next <LuArrowRight size={14} />
                  </button>
                </>
              )}
              {step === 'upload' && (
                <>
                  <button type="button" className="btn" onClick={() => setStep('destination')} disabled={busy}>
                    <LuArrowLeft size={14} /> Back
                  </button>
                  <button type="button" className="btn btn-primary" onClick={runAnalysis} disabled={busy || !canProceedUpload}>
                    {busy ? <span className="spin" /> : <LuUpload size={14} />} Analyse Excel
                  </button>
                </>
              )}
              {step === 'analyse' && (
                <>
                  <button type="button" className="btn" onClick={() => setStep('upload')} disabled={busy}>
                    <LuArrowLeft size={14} /> Back
                  </button>
                  <button type="button" className="btn" onClick={runAnalysis} disabled={busy || !file}>
                    <LuRefreshCw size={14} /> Re-analyse
                  </button>
                  {analysis?.token && (analysisSummary.invalidRows || 0) > 0 && (
                    <a
                      className="btn"
                      href={`/api/dc-excel-import/error-report?token=${encodeURIComponent(analysis.token)}&filter=invalid`}
                    >
                      <LuDownload size={14} /> Not-Importing Report
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      const nextFilter = defaultPreviewFilter();
                      setStep('preview');
                      loadPreview(1, nextFilter);
                    }}
                    disabled={busy || (analysisSummary.totalRows || 0) === 0}
                  >
                    Preview <LuArrowRight size={14} />
                  </button>
                </>
              )}
              {step === 'preview' && (
                <>
                  <button type="button" className="btn" onClick={() => setStep('analyse')} disabled={busy}>
                    <LuArrowLeft size={14} /> Back
                  </button>
                  {analysis?.token && (
                    <a
                      className="btn"
                      href={`/api/dc-excel-import/error-report?token=${encodeURIComponent(analysis.token)}&filter=${encodeURIComponent(previewFilter)}`}
                    >
                      <LuDownload size={14} /> Validation Report
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setStep('confirm')}
                    disabled={busy || analysisSummary.validRows === 0}
                  >
                    Confirm <LuArrowRight size={14} />
                  </button>
                </>
              )}
              {step === 'confirm' && (
                <>
                  <button type="button" className="btn" onClick={() => setStep('preview')} disabled={busy}>
                    <LuArrowLeft size={14} /> Back
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={executeImport}
                    disabled={busy || !confirmed}
                  >
                    {busy ? <span className="spin" /> : <LuCheck size={14} />} Create DC
                  </button>
                </>
              )}
              {step === 'result' && (
                <>
                  {result?.dcId && (
                    <a className="btn" href={`/admin/transaction/intercompanysell/deliverychallan/${result.dcId}`}>
                      View DC
                    </a>
                  )}
                  <button type="button" className="btn btn-primary" onClick={close}>Done</button>
                </>
              )}
            </>
          }
        >
          <div className="mb-4 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-inkmuted">
            {STEPS.map((entry, index) => {
              const active = entry.key === step;
              const passed = STEPS.findIndex((s) => s.key === step) > index;
              return (
                <span key={entry.key} className="flex items-center gap-2">
                  <span className={
                    'flex h-5 w-5 items-center justify-center rounded-full text-[11px] ' +
                    (active ? 'bg-brand text-white' : passed ? 'bg-okgreenbg text-okgreen' : 'bg-[#eef2f8] text-inkmuted')
                  }>
                    {passed ? '✓' : index + 1}
                  </span>
                  {entry.label}
                  {index < STEPS.length - 1 && <span className="text-line">—</span>}
                </span>
              );
            })}
          </div>

          {error && <div className="flash flash-err">{error}</div>}
          {progress && <ImportProgressPanel progress={progress} />}

          {/* Step 1: Source Selection */}
          {step === 'source' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-line bg-[#f7f9fc] p-4">
                <h3 className="mb-3 text-[14px] font-semibold">Select Source (From)</h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block">
                    <span className="mb-1 block text-[13px] text-ink">Source Business <span className="f-req">*</span></span>
                    <select
                      className="f-input w-full"
                      value={sourceBusiness}
                      onChange={(e) => {
                        setSourceBusiness(e.target.value);
                        setSourceLocation('');
                        setSourceStockPoint('');
                      }}
                      disabled={busy}
                    >
                      <option value="">Select business</option>
                      {(businesses || []).map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[13px] text-ink">Source Location <span className="f-req">*</span></span>
                    <select
                      className="f-input w-full"
                      value={sourceLocation}
                      onChange={(e) => {
                        setSourceLocation(e.target.value);
                        setSourceStockPoint('');
                      }}
                      disabled={!sourceBusiness || busy || loadingSourceLocations}
                    >
                      <option value="">
                        {loadingSourceLocations ? 'Loading locations...' : sourceLocations.length === 0 ? 'No locations available' : 'Select location'}
                      </option>
                      {sourceLocations.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                    {sourceLocations.length === 0 && !loadingSourceLocations && sourceBusiness && (
                      <div className="mt-1 text-[11px] text-danger">No locations found for this business</div>
                    )}
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[13px] text-ink">Stock Point</span>
                    <select
                      className="f-input w-full"
                      value={sourceStockPoint}
                      onChange={(e) => setSourceStockPoint(e.target.value)}
                      disabled={!sourceLocation || busy}
                    >
                      <option value="">Select stock point (optional)</option>
                      {stockPoints.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Destination Selection */}
          {step === 'destination' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-line bg-[#f7f9fc] p-4">
                <h3 className="mb-3 text-[14px] font-semibold">Select Destination (To)</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-[13px] text-ink">Destination Business <span className="f-req">*</span></span>
                    <select
                      className="f-input w-full"
                      value={destBusiness}
                      onChange={(e) => {
                        setDestBusiness(e.target.value);
                        setDestLocation('');
                      }}
                      disabled={busy}
                    >
                      <option value="">Select business</option>
                      {destBusinesses
                        .filter((b) => b.value !== sourceBusiness)
                        .map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[13px] text-ink">Destination Location <span className="f-req">*</span></span>
                    <select
                      className="f-input w-full"
                      value={destLocation}
                      onChange={(e) => setDestLocation(e.target.value)}
                      disabled={!destBusiness || busy}
                    >
                      <option value="">Select location</option>
                      {destLocations.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>Destination Stock Point *<select className="f-input" value={toStockPointId} onChange={e => setToStockPointId(e.target.value)}>
                    <option value="">Select stock point</option>{destinationPoints.options.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select></label>

                </div>
              </div>
            </div>
          )}

          {/* Step 3: Upload Excel */}
          {step === 'upload' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-line bg-[#f7f9fc] p-4">
                <h3 className="mb-3 text-[14px] font-semibold">Upload Excel File</h3>
                <div className="mb-3 text-[12px] text-inkmuted">
                  <p>Upload an Excel file containing barcode and quantity data.</p>
                  <p className="mt-1">Required columns: Barcode (or Barcode No, Generated Barcode) and Quantity (or Qty).</p>
                  <p className="mt-1">Optional columns: Item Code, Item Name, UOM, Bill SL No, Reference Number.</p>
                </div>
                <label className="block">
                  <span className="mb-1 block text-[13px] text-ink">Excel File <span className="f-req">*</span></span>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    className="f-input w-full"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    disabled={busy}
                  />
                </label>
                <div className="mt-3 flex gap-2">
                  <a
                    href="/api/dc-excel-import/template"
                    className="btn"
                    download
                  >
                    <LuDownload size={14} /> Download Template
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Analysis Results */}
          {step === 'analyse' && analysis && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                <Stat label="Total Rows" value={num(analysisSummary.totalRows)} />
                <Stat label="Valid Rows" value={num(analysisSummary.validRows)} tone="text-okgreen" />
                <Stat label="Already in Dest" value={num(analysisSummary.alreadyInDestRows)} tone="text-[#0369a1]" />
                <Stat label="Invalid / Not Importing" value={num(analysisSummary.invalidRows)} tone="text-danger" />
                <Stat label="Duplicate Rows" value={num(analysisSummary.duplicateRows)} tone="text-[#9a6400]" />
              </div>

              {(analysisSummary.invalidRows || 0) > 0 && (
                <div className="rounded-lg border border-[#f0b4b4] bg-[#fff7f7] p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[13px] font-semibold text-danger">
                      {num(analysisSummary.invalidRows)} barcode row{analysisSummary.invalidRows === 1 ? '' : 's'} will NOT be imported in this DC
                    </div>
                    <button
                      type="button"
                      className="btn h-7 px-2.5 text-[12px]"
                      onClick={() => {
                        setStep('preview');
                        loadPreview(1, 'invalid');
                      }}
                    >
                      Preview Invalid Rows →
                    </button>
                  </div>
                  {invalidBreakdown.length > 0 && (
                    <ul className="space-y-1 text-[12px] text-ink">
                      {invalidBreakdown.map((item) => (
                        <li key={item.code} className="flex items-center justify-between gap-4 border-t border-[#f0b4b4]/40 pt-1">
                          <span>{item.label}</span>
                          <span className="font-mono font-semibold text-danger">{num(item.count)} rows</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {patternSummary && Object.keys(patternSummary).length > 0 && (
                <div className="rounded-lg border border-line">
                  <div className="border-b border-line px-3 py-2 text-[13px] font-semibold">Barcode Pattern Analysis</div>
                  <div className="max-h-[300px] overflow-y-auto">
                    <table className="w-full text-[12px]">
                      <thead>
                        <tr className="border-b border-line bg-[#f7f9fc]">
                          <th className="px-3 py-2 text-left">Pattern</th>
                          <th className="px-3 py-2 text-left">Type</th>
                          <th className="px-3 py-2 text-right">Rows</th>
                          <th className="px-3 py-2 text-left">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(patternSummary).map(([pattern, data]) => (
                          <tr key={pattern} className="border-b border-line/60">
                            <td className="px-3 py-2 font-mono">{pattern}</td>
                            <td className="px-3 py-2">{data.type}</td>
                            <td className="px-3 py-2 text-right">{num(data.count)}</td>
                            <td className="px-3 py-2">
                              <span className={
                                'inline-block rounded px-2 py-0.5 text-[11px] font-semibold ' +
                                (data.status === 'valid' ? 'bg-okgreenbg text-okgreen' :
                                 data.status === 'already_in_dest' ? 'bg-[#e0f2fe] text-[#0369a1]' :
                                 data.status === 'partial' ? 'bg-[#fff4df] text-[#9a6400]' :
                                 'bg-[#fdecec] text-danger')
                              }>
                                {data.status === 'already_in_dest' ? 'Already in destination' : data.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {analysis.warnings && analysis.warnings.length > 0 && (
                <div className="rounded-lg border border-[#f59e0b] bg-[#fffbeb] p-3">
                  <div className="mb-1 text-[13px] font-semibold text-[#92400e]">Warnings</div>
                  <ul className="list-disc pl-5 text-[12px] text-[#92400e]">
                    {analysis.warnings.map((warning, i) => (
                      <li key={i}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Step 5: Preview */}
          {step === 'preview' && (
            <div className="space-y-3">
              {(analysisSummary.invalidRows || 0) > 0 && (
                <div className="rounded-lg border border-[#f0b4b4] bg-[#fff7f7] px-3 py-2 text-[12px] font-semibold text-danger">
                  {num(analysisSummary.invalidRows)} barcode row{analysisSummary.invalidRows === 1 ? '' : 's'} are NOT importing in this DC. See exact reasons below or download the Validation Report.
                </div>
              )}
              {(analysisSummary.validRows || 0) === 0 && (analysisSummary.alreadyInDestRows || 0) > 0 && (analysisSummary.invalidRows || 0) === 0 && (
                <div className="rounded-lg border border-[#7dd3fc] bg-[#f0f9ff] px-3 py-2 text-[12px] text-[#0369a1]">
                  All matching rows already exist at the destination with the same quantity. Nothing new needs to be transferred.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: 'all', label: 'All', count: previewCounts.all ?? analysisSummary.totalRows },
                    { key: 'valid', label: 'Valid', count: previewCounts.valid ?? analysisSummary.validRows },
                    { key: 'already_in_dest', label: 'Already in Dest', count: previewCounts.already_in_dest ?? analysisSummary.alreadyInDestRows },
                    { key: 'invalid', label: 'Not Importing', count: previewCounts.invalid ?? analysisSummary.invalidRows },
                    { key: 'duplicate', label: 'Duplicate', count: previewCounts.duplicate ?? analysisSummary.duplicateRows },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      className={'btn h-8 px-2.5 text-[12px] ' + (previewFilter === tab.key ? 'btn-dark' : '')}
                      onClick={() => loadPreview(1, tab.key)}
                      disabled={busy}
                    >
                      {tab.label} ({num(tab.count)})
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[12px] text-inkmuted">
                    Page {preview.page} / {Math.max(1, preview.pages)} · Showing {preview.rows.length} of {num(preview.total)}
                  </span>
                  <button
                    type="button"
                    className="btn h-8 px-2.5 text-[12px]"
                    onClick={() => loadPreview(preview.page - 1, previewFilter)}
                    disabled={busy || preview.page <= 1}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="btn h-8 px-2.5 text-[12px]"
                    onClick={() => loadPreview(preview.page + 1, previewFilter)}
                    disabled={busy || preview.page >= preview.pages}
                  >
                    Next
                  </button>
                </div>
              </div>

              <div className="max-h-[46vh] overflow-auto rounded-lg border border-line">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-[#f7f9fc]">
                    <tr className="border-b border-line">
                      <th className="px-2 py-2 text-left">Row</th>
                      <th className="px-2 py-2 text-left">Status</th>
                      <th className="px-2 py-2 text-left">Barcode</th>
                      <th className="px-2 py-2 text-left">Item</th>
                      <th className="px-2 py-2 text-left">UOM</th>
                      <th className="px-2 py-2 text-right">Source Avail</th>
                      <th className="px-2 py-2 text-right">Dest Qty</th>
                      <th className="px-2 py-2 text-right">Excel Qty</th>
                      <th className="px-2 py-2 text-right">Transfer Qty</th>
                      <th className="px-2 py-2 text-left">Exact Reason / Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.rowNumber} className={
                        'border-b border-line/60 ' +
                        (row.status === 'error' ? 'bg-[#fdecec]' :
                         row.status === 'already_in_dest' ? 'bg-[#f0f9ff]' :
                         row.status === 'warning' ? 'bg-[#fffbeb]' : '')
                      }>
                        <td className="px-2 py-1.5">{row.rowNumber}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap">
                          <span
                            className={
                              'inline-block rounded px-2 py-0.5 text-[11px] font-semibold ' +
                              (row.status === 'valid' ? 'bg-okgreenbg text-okgreen' :
                               row.status === 'already_in_dest' ? 'bg-[#e0f2fe] text-[#0369a1]' :
                               row.status === 'warning' ? 'bg-[#fff4df] text-[#9a6400]' :
                               'bg-[#fdecec] text-danger')
                            }
                          >
                            {row.status === 'already_in_dest'
                              ? 'Already in dest'
                              : row.status === 'error'
                                ? 'Not Importing'
                                : row.status === 'warning'
                                  ? 'Duplicate'
                                  : 'Valid'}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 font-mono">{row.barcode}</td>
                        <td className="px-2 py-1.5">
                          {row.itemCode || '—'}
                          {row.itemName ? <span className="text-inkmuted"> · {row.itemName}</span> : null}
                        </td>
                        <td className="px-2 py-1.5">{row.uom || '—'}</td>
                        <td className="px-2 py-1.5 text-right">{num(row.availableQty)}</td>
                        <td className="px-2 py-1.5 text-right">{num(row.destAvailableQty)}</td>
                        <td className="px-2 py-1.5 text-right">{num(row.excelQty)}</td>
                        <td className="px-2 py-1.5 text-right font-medium">{num(row.transferQty)}</td>
                        <td className={'px-2 py-1.5 ' + (row.status === 'error' ? 'text-danger' : 'text-inkmuted')}>
                          {row.error || row.note || 'Ready to transfer'}
                        </td>
                      </tr>
                    ))}
                    {!preview.rows.length && (
                      <tr>
                        <td colSpan={10} className="px-3 py-6 text-center text-inkmuted">
                          No rows in this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Step 6: Confirmation */}
          {step === 'confirm' && analysis && (
            <div className="space-y-4">
              <div className="rounded-lg border border-line bg-[#f7f9fc] p-4">
                <h3 className="mb-3 text-[14px] font-semibold">Confirm Delivery Challan Creation</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-2 text-[12px] font-semibold text-inkmuted">Source</div>
                    <div className="text-[13px]">
                      <div>Business: {businesses.find(b => b.value === sourceBusiness)?.label || sourceBusiness}</div>
                      <div>Location: {locations.find(l => l.value === sourceLocation)?.label || sourceLocation}</div>
                      {sourceStockPoint && <div>Stock Point: {stockPoints.find(s => s.value === sourceStockPoint)?.label || sourceStockPoint}</div>}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 text-[12px] font-semibold text-inkmuted">Destination</div>
                    <div className="text-[13px]">
                      <div>Business: {destBusinesses.find(b => b.value === destBusiness)?.label || destBusiness}</div>
                      <div>Location: {destLocations.find(l => l.value === destLocation)?.label || destLocation}</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat label="Total Rows" value={num(analysisSummary.totalRows)} />
                <Stat label="Valid Rows" value={num(analysisSummary.validRows)} tone="text-okgreen" />
                <Stat label="Total Qty" value={num(analysisSummary.totalQty)} />
                <Stat label="Unique Barcodes" value={num(analysisSummary.uniqueCount || 0)} />
              </div>
              <div className="text-[12px] text-inkmuted">
                Batch barcode rows: {num(analysisSummary.batchCount || 0)}
              </div>

              <div className="rounded-lg border border-line p-4">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    disabled={busy}
                    className="mt-1"
                  />
                  <span className="text-[13px]">
                    I confirm that I want to create a Delivery Challan with the validated data above.
                    This will deduct stock from the source location and create a pending DC for the destination.
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* Step 7: Result */}
          {step === 'result' && result && (
            <div className="space-y-4">
              <div className="rounded-lg border border-okgreen bg-okgreenbg p-4">
                <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold text-okgreen">
                  <LuCheck size={18} /> Delivery Challan Created Successfully
                </div>
                <div className="grid gap-2 text-[13px] sm:grid-cols-2">
                  <div><span className="text-inkmuted">DC Number:</span> <strong>{result.dcNo}</strong></div>
                  <div><span className="text-inkmuted">Total Items:</span> {num(result.totalItems)}</div>
                  <div><span className="text-inkmuted">Total Quantity:</span> {num(result.totalQty)}</div>
                  <div><span className="text-inkmuted">Status:</span> {result.status}</div>
                </div>
              </div>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

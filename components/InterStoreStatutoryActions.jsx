'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { storeInvoicePresentation } from '@/lib/storeInvoiceDisplay';
import { InvoiceSheet } from './StoreTradeDocument';
import styles from './StoreTradeDocument.module.css';

const TRANSPORT_FIELDS = [
  ['mode', 'Transport Mode'],
  ['distance', 'Distance (km)'],
  ['vehicleNo', 'Vehicle Number'],
  ['vehicleType', 'Vehicle Type'],
  ['transporterId', 'Transporter ID'],
  ['transporterName', 'Transporter Name'],
  ['documentNo', 'Transport Doc No'],
  ['documentDate', 'Transport Doc Date'],
];

const moneyFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
const qtyFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const fmtDateTime = (value) => (value ? new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—');
const fmtDate = (value) => (value ? new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '—');

function buttonStyle(status, { hasDoc = false, queued = false, compact = false } = {}) {
  const base = compact
    ? 'inline-flex h-7 items-center justify-center whitespace-nowrap rounded border px-2 text-[11px] font-semibold transition-colors'
    : 'inline-flex h-9 items-center justify-center whitespace-nowrap rounded border px-3 text-[13px] font-semibold transition-colors';
  if (hasDoc || status === 'GENERATED') return `${base} border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`;
  if (status === 'FAILED' || status === 'RECONCILIATION_REQUIRED') return `${base} border-rose-500 bg-rose-50 text-rose-700 hover:bg-rose-100`;
  if (queued || status === 'PENDING') return `${base} border-amber-500 bg-amber-50 text-amber-800 hover:bg-amber-100`;
  return `${base} border-line bg-white text-ink hover:bg-slate-50`;
}

export default function InterStoreStatutoryActions({ id, initialSummary = null, compact = false, onPrintInvoice = null, onChange }) {
  const [mounted, setMounted] = useState(false);
  const [summary, setSummary] = useState(initialSummary);
  const [modal, setModal] = useState(''); // '' | 'einvoice' | 'ewayBill'
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gstData, setGstData] = useState(null);
  const [docView, setDocView] = useState(null);
  const [message, setMessage] = useState('');
  const [transport, setTransport] = useState({});
  const [reason, setReason] = useState('');
  const [recovery, setRecovery] = useState({});
  const [showRounding, setShowRounding] = useState(false);
  const [cancelMode, setCancelMode] = useState('');
  const [printingSheet, setPrintingSheet] = useState(false);
  const printSheetRef = useRef(null);
  const ewbFrameRef = useRef(null);

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => { setSummary(initialSummary); }, [initialSummary]);

  const einvState = gstData?.einvoice || summary?.einvoice || {};
  const ewbState = gstData?.ewayBill || summary?.ewayBill || {};
  const queued = Boolean(gstData?.queued ?? summary?.queued);

  const model = useMemo(
    () => (docView?.doc ? storeInvoicePresentation(docView.doc) : null),
    [docView]
  );

  async function refreshData({ withDocument = false } = {}) {
    setLoading(true);
    setMessage('');
    try {
      const [gstRes, docRes] = await Promise.all([
        fetch(`/api/gstzen/interstore/${id}`, { cache: 'no-store' }),
        withDocument ? fetch(`/api/is-sales-invoice/${id}?documentView=1`, { cache: 'no-store' }) : Promise.resolve(null),
      ]);
      const gstJson = await gstRes.json().catch(() => ({}));
      if (!gstRes.ok) throw new Error(gstJson.error || 'Could not load statutory status.');
      setGstData(gstJson);
      setSummary({ einvoice: gstJson.einvoice, ewayBill: gstJson.ewayBill, queued: gstJson.queued });
      setTransport(gstJson.transport || {});
      setShowRounding(false);
      setCancelMode('');
      setReason('');
      setRecovery({});

      if (docRes) {
        const docJson = await docRes.json().catch(() => ({}));
        if (docRes.ok && docJson.doc) setDocView(docJson);
      }
    } catch (err) {
      setMessage(err?.message || 'Unable to load statutory details.');
    } finally {
      setLoading(false);
    }
  }

  function openModal(target) {
    setModal(target);
    refreshData({ withDocument: target === 'einvoice' || target === 'ewayBill' });
  }

  async function submitAction(action, extra = {}) {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(`/api/gstzen/interstore/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          transport,
          reason,
          recovery,
          ...(action === 'applyGstRounding' ? { updatedAt: gstData?.gstRounding?.updatedAt } : {}),
          ...extra,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Operation failed.');
      await refreshData({ withDocument: true });
      onChange?.();
    } catch (err) {
      setMessage(err?.message || 'Operation failed.');
      await refreshData({ withDocument: modal === 'einvoice' }).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  async function printEinvoice() {
    if (onPrintInvoice) {
      await onPrintInvoice();
      return;
    }
    if (!docView?.doc) return;
    setPrintingSheet(true);
    const cleanup = () => setPrintingSheet(false);
    window.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(async () => {
      try {
        const imgs = Array.from(printSheetRef.current?.querySelectorAll('img') || []);
        if (imgs.length) {
          await Promise.race([
            Promise.allSettled(imgs.map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => {})))),
            new Promise((resolve) => setTimeout(resolve, 1200)),
          ]);
        }
        window.print();
      } finally {
        setTimeout(cleanup, 600);
      }
    }, 60);
  }

  function printEwayBill() {
    try {
      const win = ewbFrameRef.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
        return;
      }
    } catch { /* fallback below */ }
    window.open(`/api/gstzen/interstore/${id}?pdf=1`, '_blank', 'noopener');
  }

  const blockedReason = gstData?.readiness?.blockedReason || '';
  const ack = gstData?.acknowledgement || docView?.acknowledgement;
  const einvRegistered = einvState?.status === 'GENERATED' || Boolean(einvState?.irn);
  const ewbRegistered = ewbState?.status === 'GENERATED' && Boolean(ewbState?.ewbNo);

  const modalContent = modal ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={modal === 'einvoice' ? 'E-Invoice Viewer' : 'E-Way Bill Viewer'}
      onClick={(e) => { if (e.target === e.currentTarget) setModal(''); }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-line bg-white shadow-xl">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <h2 className="text-[15px] font-bold">
            {modal === 'einvoice' ? 'E-Invoice' : 'E-Way Bill'}
            {docView?.doc?.invoiceNo ? ` · ${docView.doc.invoiceNo}` : ''}
          </h2>
          {gstData?.environment === 'sandbox' && (
            <span className="pill pill-yellow">SANDBOX</span>
          )}
          <span className="flex-1" />
          {modal === 'einvoice' && einvRegistered && docView?.doc && (
            <>
              <button type="button" className="btn btn-primary" onClick={printEinvoice}>Print</button>
              <a
                className="btn btn-outline"
                href={`/admin/transaction/interstoresell/salesinvoice/print/${id}`}
                target="_blank"
                rel="noreferrer"
              >
                Open Print Sheet
              </a>
            </>
          )}
          {modal === 'ewayBill' && ewbRegistered && (
            <>
              <button type="button" className="btn btn-primary" onClick={printEwayBill}>Print</button>
              <a
                className="btn btn-outline"
                href={`/api/gstzen/interstore/${id}?pdf=1&download=1`}
                download={`ewb-${String(ewbState.ewbNo).replace(/\D/g, '')}.pdf`}
              >
                Download PDF
              </a>
            </>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => setModal('')}>Close</button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-[13px]">
          {loading && <p className="text-inkmuted">Loading statutory details…</p>}
          {message && <div role="alert" className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-rose-800">{message}</div>}

          {/* ------------------------------------------------ E-INVOICE MODAL -- */}
          {modal === 'einvoice' && !loading && einvRegistered && docView?.doc && model && (
            <div className="space-y-3">
              <InvoiceSheet
                doc={docView.doc}
                parties={docView.parties}
                acknowledgement={ack}
                statutory={gstData || docView.statutory}
                model={model}
              />

              {gstData?.canManage && !['GENERATED', 'RECONCILIATION_REQUIRED'].includes(ewbState?.status) && (
                <details className="rounded border border-line/70 px-3 py-2">
                  <summary className="cursor-pointer text-[12px] font-medium text-inkmuted">Statutory Cancellation</summary>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input className="f-input max-w-sm" placeholder="Cancellation reason (min 3 chars)" maxLength={100} value={reason} onChange={(e) => setReason(e.target.value)} />
                    <button type="button" className="btn btn-outline text-danger" disabled={busy || reason.trim().length < 3} onClick={() => submitAction('cancelInvoice')}>
                      Cancel E-Invoice
                    </button>
                  </div>
                </details>
              )}
            </div>
          )}

          {modal === 'einvoice' && !loading && !einvRegistered && (
            <div className="space-y-3">
              <div className="rounded border border-line bg-slate-50 p-3 space-y-1">
                <div><b>E-Invoice Status:</b> {einvState?.status || 'PENDING'}</div>
                {docView?.doc && (
                  <div className="text-[12px] text-inkmuted">
                    Invoice <b>{docView.doc.invoiceNo}</b> · {fmtDate(docView.doc.invoiceDate)} · Net Amount <b>{moneyFmt.format(docView.doc.netValue || 0)}</b>
                  </div>
                )}
                {!einvState?.errorMessage && !blockedReason && (
                  <div className="text-ink">
                    Confirm if you want to generate and register this E-Invoice (IRN) with GSTZen.
                  </div>
                )}
                {einvState?.errorMessage && <div className="mt-1 text-rose-700"><b>Reason:</b> {einvState.errorMessage}</div>}
                {blockedReason && <div className="mt-1 text-amber-800">{blockedReason}</div>}
                {gstData?.gstRoundingBlockedReason && <div className="mt-1 text-amber-800">{gstData.gstRoundingBlockedReason}</div>}
              </div>

              {gstData?.canManage && gstData?.gstRounding && (
                <div className="space-y-2 rounded border border-amber-300 bg-amber-50/50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">GST Rounding Correction Available</span>
                    {!showRounding && (
                      <button type="button" className="btn btn-outline" onClick={() => setShowRounding(true)}>Review Rounding</button>
                    )}
                  </div>
                  {showRounding && (
                    <div className="space-y-2">
                      <table className="dt w-full">
                        <thead><tr><th>Field</th><th className="!text-right">Saved</th><th className="!text-right">Corrected</th></tr></thead>
                        <tbody>
                          {[['taxableValue', 'Assessable Value'], ['cgst', 'CGST'], ['sgst', 'SGST'], ['roundOff', 'Round Off']].map(([k, lbl]) => (
                            <tr key={k}>
                              <td>{lbl}</td>
                              <td className="!text-right">{moneyFmt.format(gstData.gstRounding.before[k])}</td>
                              <td className="!text-right font-semibold">{moneyFmt.format(gstData.gstRounding.after[k])}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => submitAction('applyGstRounding')}>
                        Apply Rounding Correction
                      </button>
                    </div>
                  )}
                </div>
              )}

              {gstData?.canManage && einvState?.status === 'RECONCILIATION_REQUIRED' && (
                <div className="space-y-2 rounded border border-line p-3">
                  <div className="font-semibold">Reconcile Active IRN from GSTZen</div>
                  <label className="block">Signed Invoice JSON/Text
                    <textarea className="f-input mt-1 w-full" rows={2} maxLength={250000} value={recovery.SignedInvoice || ''} onChange={(e) => setRecovery((r) => ({ ...r, SignedInvoice: e.target.value.trim() }))} />
                  </label>
                  <label className="block">Signed QR Payload
                    <textarea className="f-input mt-1 w-full" rows={2} maxLength={250000} value={recovery.SignedQRCode || ''} onChange={(e) => setRecovery((r) => ({ ...r, SignedQRCode: e.target.value.trim() }))} />
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={Boolean(recovery.active)} onChange={(e) => setRecovery((r) => ({ ...r, active: e.target.checked }))} />
                    Verified active in GSTZen
                  </label>
                  <div>
                    <button type="button" className="btn btn-primary" disabled={busy || !recovery.active} onClick={() => submitAction('reconcileInvoice')}>
                      Verify and Save IRN
                    </button>
                  </div>
                </div>
              )}

              {gstData?.canManage && (!einvState?.status || ['PENDING', 'FAILED'].includes(einvState.status)) && (
                <div className="flex justify-end gap-2">
                  <button type="button" className="btn btn-outline" onClick={() => setModal('')}>Cancel</button>
                  <button type="button" className="btn btn-primary" disabled={busy || Boolean(blockedReason)} onClick={() => submitAction('invoice')}>
                    {busy ? 'Generating…' : einvState?.status === 'FAILED' ? 'Retry E-Invoice' : 'Generate E-Invoice'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ----------------------------------------------- E-WAY BILL MODAL -- */}
          {modal === 'ewayBill' && !loading && ewbRegistered && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-emerald-200 bg-emerald-50/60 px-3 py-2">
                <div className="flex flex-wrap gap-x-5 gap-y-1">
                  <span><b>E-Way Bill No:</b> <span className="font-mono font-semibold">{ewbState.ewbNo}</span></span>
                  <span><b>Valid Till:</b> {fmtDateTime(ewbState.validTill)}</span>
                  {docView?.doc && <span><b>Invoice:</b> {docView.doc.invoiceNo} ({fmtDate(docView.doc.invoiceDate)})</span>}
                </div>
              </div>

              {model && (
                <div className="overflow-x-auto rounded border border-line">
                  <table className="dt w-full">
                    <thead>
                      <tr>
                        <th>HSN</th><th>Item Description</th><th className="!text-right">Qty</th><th>UOM</th>
                        <th className="!text-right">Taxable</th><th className="!text-right">Tax %</th><th className="!text-right">Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {model.rows.map((r, i) => (
                        <tr key={r.key || i}>
                          <td>{r.hsn || '—'}</td>
                          <td>{r.itemName || '—'}</td>
                          <td className="!text-right">{qtyFmt.format(r.qty)}</td>
                          <td>{r.uom || '—'}</td>
                          <td className="!text-right">{moneyFmt.format(r.beforeTax)}</td>
                          <td className="!text-right">{r.gstPct}%</td>
                          <td className="!text-right font-semibold">{moneyFmt.format(r.netAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <iframe
                ref={ewbFrameRef}
                src={`/api/gstzen/interstore/${id}?pdf=1`}
                title="Official E-Way Bill PDF"
                className="h-[58vh] w-full rounded border border-line bg-slate-100"
              />

              {gstData?.canManage && (
                <details className="rounded border border-line/70 px-3 py-2">
                  <summary className="cursor-pointer text-[12px] font-medium text-inkmuted">Manage E-Way Bill</summary>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button type="button" className="btn btn-outline" disabled={busy} onClick={() => submitAction('refreshEwb')}>
                      Reconcile E-Way Bill
                    </button>
                    {cancelMode !== 'cancelEwb' ? (
                      <button type="button" className="btn btn-outline text-danger" onClick={() => setCancelMode('cancelEwb')}>
                        Cancel E-Way Bill
                      </button>
                    ) : (
                      <>
                        <input className="f-input max-w-sm" placeholder="Cancellation reason (min 3 chars)" maxLength={100} value={reason} onChange={(e) => setReason(e.target.value)} />
                        <button type="button" className="btn btn-outline text-danger" disabled={busy || reason.trim().length < 3} onClick={() => submitAction('cancelEwb')}>
                          Confirm Cancel
                        </button>
                      </>
                    )}
                  </div>
                </details>
              )}
            </div>
          )}

          {modal === 'ewayBill' && !loading && !ewbRegistered && (
            <div className="space-y-3">
              <div className="rounded border border-line bg-slate-50 p-3">
                <div><b>E-Way Bill Status:</b> {ewbState?.status || 'PENDING'}</div>
                {ewbState?.errorMessage && <div className="mt-1 text-rose-700"><b>Reason:</b> {ewbState.errorMessage}</div>}
              </div>

              {ewbState?.status === 'NOT_APPLICABLE' && !gstData?.ewayBillNeedsReview && (
                <p className="text-inkmuted">E-Way Bill is marked as not applicable under statutory value or rule thresholds for this invoice.</p>
              )}

              {gstData?.canManage && gstData?.ewayBillNeedsReview && (
                <div className="space-y-2 rounded border border-line p-3">
                  <div className="font-semibold">Review E-Way Bill Applicability</div>
                  <input className="f-input w-full" placeholder="Reason for applicability decision (min 3 chars)" maxLength={100} value={reason} onChange={(e) => setReason(e.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-primary" disabled={busy || reason.trim().length < 3} onClick={() => submitAction('reviewEwb', { ewayBillDecision: true })}>
                      E-Way Bill Required
                    </button>
                    <button type="button" className="btn btn-outline" disabled={busy || reason.trim().length < 3} onClick={() => submitAction('reviewEwb', { ewayBillDecision: false })}>
                      Not Applicable
                    </button>
                  </div>
                </div>
              )}

              {gstData?.canManage && ewbState?.status === 'RECONCILIATION_REQUIRED' && (
                <div className="flex flex-wrap items-end gap-2 rounded border border-line p-3">
                  <label className="flex-1">GSTZen E-Way Bill Number
                    <input className="f-input mt-1" maxLength={12} value={recovery.ewbNo || ''} onChange={(e) => setRecovery((r) => ({ ...r, ewbNo: e.target.value }))} />
                  </label>
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => submitAction('refreshEwb')}>
                    Verify &amp; Save
                  </button>
                </div>
              )}

              {gstData?.canManage && !gstData?.ewayBillNeedsReview && ewbState?.required && ['PENDING', 'FAILED'].includes(ewbState.status) && (
                <>
                  {einvState?.required && !einvRegistered ? (
                    <div className="rounded border border-amber-300 bg-amber-50 p-3 text-amber-800">
                      Generate or reconcile the E-Invoice first before generating the E-Way Bill.
                    </div>
                  ) : (
                    <div className="space-y-3 rounded border border-line p-3">
                      <div className="font-semibold">Enter Missing Transportation Details</div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {TRANSPORT_FIELDS.map(([key, label]) => (
                          <label key={key} className="block">
                            <span className="f-label">{label}</span>
                            {key === 'mode' || key === 'vehicleType' ? (
                              <select className="f-input" value={transport[key] || ''} onChange={(e) => setTransport((t) => ({ ...t, [key]: e.target.value }))}>
                                <option value="">Select</option>
                                {(key === 'mode' ? [['1', 'Road'], ['2', 'Rail'], ['3', 'Air'], ['4', 'Ship']] : [['R', 'Regular'], ['O', 'Over-dimensional']])
                                  .map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
                              </select>
                            ) : (
                              <input
                                className="f-input"
                                type={key === 'documentDate' ? 'date' : key === 'distance' ? 'number' : 'text'}
                                value={transport[key] || ''}
                                onChange={(e) => setTransport((t) => ({ ...t, [key]: e.target.value }))}
                              />
                            )}
                          </label>
                        ))}
                      </div>
                      <div className="flex justify-end">
                        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => submitAction('ewayBill')}>
                          {busy ? 'Generating…' : ewbState?.status === 'FAILED' ? 'Retry E-Way Bill' : 'Generate E-Way Bill'}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className="inline-flex flex-nowrap items-center gap-1.5 print:hidden" role="group" aria-label="E-Invoice and E-Way Bill actions">
        <button
          type="button"
          className={buttonStyle(einvState?.status, { hasDoc: Boolean(einvState?.irn), queued, compact })}
          title={`E-Invoice: ${einvState?.status || (queued ? 'PENDING' : 'View / Manage')}`}
          onClick={() => openModal('einvoice')}
        >
          E-Invoice
        </button>
        <button
          type="button"
          className={buttonStyle(ewbState?.status, { hasDoc: Boolean(ewbState?.ewbNo), queued, compact })}
          title={`E-Way Bill: ${ewbState?.ewbNo || ewbState?.status || 'View / Generate'}`}
          onClick={() => openModal('ewayBill')}
        >
          E-Way Bill
        </button>
      </div>
      {mounted && modalContent && createPortal(modalContent, document.body)}
      {mounted && printingSheet && docView?.doc && model && createPortal(
        <div className={'print-doc ' + styles.printCopy} ref={printSheetRef}>
          <InvoiceSheet
            doc={docView.doc}
            parties={docView.parties}
            acknowledgement={ack}
            statutory={gstData || docView.statutory}
            model={model}
          />
        </div>,
        document.body
      )}
    </>
  );
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { storeInvoicePresentation } from '@/lib/storeInvoiceDisplay';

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
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function buttonStyle(status, { hasDoc = false, queued = false, compact = false } = {}) {
  const base = compact
    ? 'inline-flex h-7 items-center justify-center whitespace-nowrap rounded border px-2 text-[11px] font-semibold transition-colors'
    : 'inline-flex h-9 items-center justify-center whitespace-nowrap rounded border px-3 text-[13px] font-semibold transition-colors';
  if (hasDoc || status === 'GENERATED') return `${base} border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`;
  if (status === 'FAILED' || status === 'RECONCILIATION_REQUIRED') return `${base} border-rose-500 bg-rose-50 text-rose-700 hover:bg-rose-100`;
  if (queued || status === 'PENDING') return `${base} border-amber-500 bg-amber-50 text-amber-800 hover:bg-amber-100`;
  return `${base} border-line bg-white text-ink hover:bg-slate-50`;
}

function partyHtml(business, location, billingAddress, gstin) {
  const title = esc(business?.businessPrintName || business?.name || '');
  const loc = esc(location?.name || '');
  const addr = esc(billingAddress || [location?.addressLine1, location?.addressLine2, location?.city, location?.state].filter(Boolean).join(', ')
    || [business?.addressLine1, business?.addressLine2, business?.city, business?.state].filter(Boolean).join(', '));
  const pin = location?.zipCode || business?.zipCode;
  const gst = gstin || location?.gstin || business?.gstin || '';
  return `<div style="font-weight:700">${title}</div><div>${loc}</div><div>${addr}</div>${pin ? `<div>PIN ${esc(pin)}</div>` : ''}${gst ? `<div>GSTIN ${esc(gst)}</div>` : ''}`;
}

function buildEinvoiceHtml({ doc, parties, acknowledgement, statutory, model }) {
  const showLocal = model?.showLocal;
  const showIgst = model?.showIgst;
  const taxHead = `${showLocal ? '<th>CGST</th><th>SGST</th>' : ''}${showIgst ? '<th>IGST</th>' : ''}`;
  const rowsHtml = (model?.rows || []).map((row, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td>${esc(row.hsn || '—')}</td>
      <td>${esc(row.itemName || '—')}</td>
      <td style="text-align:right">${qtyFmt.format(row.qty || 0)}</td>
      <td>${esc(row.uom || '—')}</td>
      <td style="text-align:right">${esc(moneyFmt.format(row.unitRate || 0))}</td>
      <td style="text-align:right">${esc(moneyFmt.format(row.beforeTax || 0))}</td>
      <td style="text-align:right">${Number(row.gstPct || 0)}%</td>
      ${showLocal ? `<td style="text-align:right">${esc(moneyFmt.format(row.cgst || 0))}</td><td style="text-align:right">${esc(moneyFmt.format(row.sgst || 0))}</td>` : ''}
      ${showIgst ? `<td style="text-align:right">${esc(moneyFmt.format(row.igst || 0))}</td>` : ''}
      <td style="text-align:right">${esc(moneyFmt.format(row.netAmount || 0))}</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>E-Invoice ${esc(doc?.invoiceNo || '')}</title>
<style>
  @page { size: A4; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #111827; font-size: 11px; margin: 0; }
  .box { border: 1px solid #d1d5db; padding: 10px; }
  .hdr { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; border: 1px solid #d1d5db; border-top: 0; padding: 10px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #d1d5db; padding: 5px 6px; font-size: 10.5px; }
  th { background: #f3f4f6; text-align: left; }
  .tot { margin-top: 8px; display: flex; justify-content: flex-end; }
  .tot table { width: 280px; }
</style>
</head>
<body>
  <div class="box hdr">
    <div>
      <h2 style="margin:0 0 4px 0;font-size:15px;">REGISTERED E-INVOICE (TAX INVOICE)</h2>
      ${statutory?.environment === 'sandbox' ? '<div style="font-weight:700;color:#b45309">SANDBOX TEST DOCUMENT</div>' : ''}
      ${partyHtml(parties?.seller, parties?.source)}
    </div>
    ${acknowledgement?.qrCode ? `<img src="${esc(acknowledgement.qrCode)}" width="132" height="132" alt="QR Code" style="image-rendering:pixelated;border:1px solid #e5e7eb;" />` : ''}
  </div>
  <div class="grid">
    <div>
      <div style="font-weight:700;margin-bottom:4px;">BILL TO</div>
      ${partyHtml(parties?.buyer, parties?.destination || { name: doc?.toLocationName }, doc?.customerAddress, doc?.customerGstn)}
    </div>
    <div>
      <div><b>Invoice No:</b> ${esc(doc?.invoiceNo || '—')}</div>
      <div><b>Invoice Date:</b> ${esc(fmtDate(doc?.invoiceDate))}</div>
      <div><b>DC Reference:</b> ${esc((doc?.deliveryChallanNos || []).join(', ') || '—')}</div>
      <div><b>IRN:</b> <span style="word-break:break-all">${esc(acknowledgement?.irn || statutory?.einvoice?.irn || '—')}</span></div>
      <div><b>Ack No:</b> ${esc(acknowledgement?.ackNo || statutory?.einvoice?.ackNo || '—')}</div>
      <div><b>Ack Date:</b> ${esc(fmtDateTime(acknowledgement?.ackDate || statutory?.einvoice?.ackDate))}</div>
      ${statutory?.ewayBill?.ewbNo ? `<div><b>E-Way Bill No:</b> ${esc(statutory.ewayBill.ewbNo)}</div>` : ''}
    </div>
  </div>
  <table>
    <thead><tr><th>Sl</th><th>HSN</th><th>Item Description</th><th>Qty</th><th>UOM</th><th>Rate</th><th>Taxable</th><th>GST%</th>${taxHead}<th>Amount</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="tot">
    <table>
      <tr><td>Taxable Value</td><td style="text-align:right">${esc(moneyFmt.format(doc?.taxableValue || 0))}</td></tr>
      ${showLocal ? `<tr><td>CGST</td><td style="text-align:right">${esc(moneyFmt.format(doc?.cgstTotal || 0))}</td></tr><tr><td>SGST</td><td style="text-align:right">${esc(moneyFmt.format(doc?.sgstTotal || 0))}</td></tr>` : ''}
      ${showIgst ? `<tr><td>IGST</td><td style="text-align:right">${esc(moneyFmt.format(doc?.igstTotal || 0))}</td></tr>` : ''}
      <tr><td>Round Off</td><td style="text-align:right">${esc(moneyFmt.format(doc?.roundOff || 0))}</td></tr>
      <tr><th>Net Amount</th><th style="text-align:right">${esc(moneyFmt.format(doc?.netValue || 0))}</th></tr>
    </table>
  </div>
</body>
</html>`;
}

export default function InterStoreStatutoryActions({ id, initialSummary = null, compact = false, onChange }) {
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

  function printEinvoice() {
    if (!docView?.doc) return;
    const html = buildEinvoiceHtml({
      doc: docView.doc,
      parties: docView.parties,
      acknowledgement: gstData?.acknowledgement || docView.acknowledgement,
      statutory: gstData || docView.statutory,
      model,
    });
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const cleanup = () => { setTimeout(() => iframe.remove(), 1000); };
    iframe.onload = () => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } finally {
        cleanup();
      }
    };
    iframe.srcdoc = html;
  }

  function downloadEinvoice() {
    if (!docView?.doc) return;
    const html = buildEinvoiceHtml({
      doc: docView.doc,
      parties: docView.parties,
      acknowledgement: gstData?.acknowledgement || docView.acknowledgement,
      statutory: gstData || docView.statutory,
      model,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `einvoice-${String(docView.doc.invoiceNo || id).replace(/[^\w.-]+/g, '_')}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-line bg-white shadow-xl">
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
              <button type="button" className="btn btn-outline" onClick={downloadEinvoice}>Download</button>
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
          {modal === 'einvoice' && !loading && einvRegistered && docView?.doc && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-4 rounded border border-emerald-200 bg-emerald-50/60 p-3">
                <div className="space-y-1">
                  <div><b>Status:</b> <span className="pill pill-green">{einvState.status || 'GENERATED'}</span></div>
                  <div><b>IRN:</b> <span className="break-all font-mono text-[12px]">{ack?.irn || einvState.irn}</span></div>
                  <div><b>Ack No:</b> {ack?.ackNo || einvState.ackNo || '—'} · <b>Ack Date:</b> {fmtDateTime(ack?.ackDate || einvState.ackDate)}</div>
                  <div><b>DC Reference:</b> {(docView.doc.deliveryChallanNos || []).join(', ') || '—'}</div>
                </div>
                {ack?.qrCode && (
                  <img src={ack.qrCode} width="128" height="128" alt="Signed E-Invoice QR Code" className="size-[128px] border border-line bg-white [image-rendering:pixelated]" />
                )}
              </div>

              {model && (
                <div className="overflow-x-auto rounded border border-line">
                  <table className="dt w-full">
                    <thead>
                      <tr>
                        <th>Sl</th><th>HSN</th><th>Item Name</th>
                        <th className="!text-right">Qty</th><th>UOM</th>
                        <th className="!text-right">Rate</th><th className="!text-right">Taxable</th>
                        <th className="!text-right">GST %</th>
                        {model.showLocal && <><th className="!text-right">CGST</th><th className="!text-right">SGST</th></>}
                        {model.showIgst && <th className="!text-right">IGST</th>}
                        <th className="!text-right">Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {model.rows.map((r, i) => (
                        <tr key={r.key || i}>
                          <td>{i + 1}</td>
                          <td>{r.hsn || '—'}</td>
                          <td>{r.itemName || '—'}</td>
                          <td className="!text-right">{qtyFmt.format(r.qty)}</td>
                          <td>{r.uom || '—'}</td>
                          <td className="!text-right">{moneyFmt.format(r.unitRate)}</td>
                          <td className="!text-right">{moneyFmt.format(r.beforeTax)}</td>
                          <td className="!text-right">{r.gstPct}%</td>
                          {model.showLocal && <><td className="!text-right">{moneyFmt.format(r.cgst)}</td><td className="!text-right">{moneyFmt.format(r.sgst)}</td></>}
                          {model.showIgst && <td className="!text-right">{moneyFmt.format(r.igst)}</td>}
                          <td className="!text-right font-semibold">{moneyFmt.format(r.netAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-2 rounded border border-line bg-slate-50 px-3 py-2 text-[12px]">
                <span><b>Taxable:</b> {moneyFmt.format(docView.doc.taxableValue || 0)}</span>
                {model?.showLocal && <span><b>CGST:</b> {moneyFmt.format(docView.doc.cgstTotal || 0)} · <b>SGST:</b> {moneyFmt.format(docView.doc.sgstTotal || 0)}</span>}
                {model?.showIgst && <span><b>IGST:</b> {moneyFmt.format(docView.doc.igstTotal || 0)}</span>}
                <span><b>Round Off:</b> {moneyFmt.format(docView.doc.roundOff || 0)}</span>
                <span className="font-bold">Net Amount: {moneyFmt.format(docView.doc.netValue || 0)}</span>
              </div>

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
              <div className="rounded border border-line bg-slate-50 p-3">
                <div><b>E-Invoice Status:</b> {einvState?.status || (queued ? 'PENDING' : 'NOT GENERATED')}</div>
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
                <div className="flex justify-end">
                  <button type="button" className="btn btn-primary" disabled={busy || Boolean(blockedReason)} onClick={() => submitAction('invoice')}>
                    {busy ? 'Submitting…' : einvState?.status === 'FAILED' ? 'Retry E-Invoice' : 'Generate E-Invoice'}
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
    </>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import EWayBillSheet from './EWayBillSheet';
import StoreSalesReturnSheet from './StoreSalesReturnSheet';
import { usePrintOrientation } from './PrintOrientationControl';
import styles from './StoreTradeDocument.module.css';

const PRINT_SCOPE = '@media print { body > .print-doc:not(.sr-ewb-print-target) { display: none !important; } }';
const moneyFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
const fmtDate = (value) => (value ? new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '—');
const CANCEL_REASONS = [
  ['1', 'Duplicate'],
  ['2', 'Order Cancelled'],
  ['3', 'Data Entry Mistake'],
  ['4', 'Others'],
];

function Field({ label, children }) {
  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-inkmuted">{label}</div>
      <div className="break-words font-medium">{children || '—'}</div>
    </div>
  );
}

function AddressEditor({ title, value, onChange, note }) {
  const addr = value || {};
  const set = (key, val) => onChange({ ...addr, [key]: val });
  return (
    <div className="rounded border border-line bg-slate-50/70 p-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-bold uppercase text-ink">{title}</span>
        {note && <span className="text-[10.5px] text-inkmuted">{note}</span>}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="f-label">Address Line 1</span>
          <input className="f-input" value={addr.addressLine1 || ''} onChange={(e) => set('addressLine1', e.target.value)} />
        </label>
        <label className="block">
          <span className="f-label">City</span>
          <input className="f-input" value={addr.city || ''} onChange={(e) => set('city', e.target.value)} />
        </label>
        <label className="block">
          <span className="f-label">PIN Code</span>
          <input className="f-input" maxLength={6} value={addr.zipCode || ''} onChange={(e) => set('zipCode', e.target.value)} />
        </label>
      </div>
    </div>
  );
}

export default function SalesReturnEwayBillDialog({ id, returnNo = '', onClose, onChange }) {
  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [transport, setTransport] = useState({ mode: '1', vehicleType: 'R' });
  const [dispatchFrom, setDispatchFrom] = useState({});
  const [shipTo, setShipTo] = useState({});
  const [showAddressEdit, setShowAddressEdit] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReasonCode, setCancelReasonCode] = useState('2');
  const [cancelReason, setCancelReason] = useState('');
  const [reconcileNo, setReconcileNo] = useState('');
  const [printing, setPrinting] = useState(false);
  const [printingBoth, setPrintingBoth] = useState(false);
  const [printBothData, setPrintBothData] = useState(null);
  const [viewMode, setViewMode] = useState('summary');
  const [orientation, setOrientation] = usePrintOrientation();
  const printRef = useRef(null);
  const bothPrintRef = useRef(null);

  const url = `/api/is-sales-return/${id}/ewaybill`;

  useEffect(() => { setMounted(true); }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(url, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not load E-Way Bill details.');
      setData(json);
      const t = json.transport || {};
      setTransport({
        mode: t.mode || '1',
        distance: t.distance || '',
        transporterId: t.transporterId || '',
        transporterName: t.transporterName || '',
        vehicleNo: t.vehicleNo || '',
        vehicleType: t.vehicleType || 'R',
        documentNo: t.documentNo || '',
        documentDate: t.documentDate || '',
      });
      setDispatchFrom(t.dispatchFrom || json.dispatchFromDefault || {});
      setShipTo(t.shipTo || json.shipToDefault || {});
      if (json.ewayBill?.ewbNo) setReconcileNo(String(json.ewayBill.ewbNo));
      // Fetch full Sales Return doc read-only for Item Summary / Detailed View & Totals
      if (json.ewayBill?.status === 'GENERATED' && json.ewayBill?.ewbNo) {
        fetch(`/api/is-sales-return/${id}`, { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((full) => { if (full?.doc) setPrintBothData(full); })
          .catch(() => {});
      }
    } catch (err) {
      setError(err?.message || 'Unable to load E-Way Bill details.');
    } finally {
      setLoading(false);
    }
  }, [url, id]);

  useEffect(() => { refresh(); }, [refresh]);

  async function submitAction(action, extra = {}) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          transport: { ...transport, dispatchFrom, shipTo },
          dispatchFrom,
          shipTo,
          ...extra,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'E-Way Bill operation failed.');
      setCancelOpen(false);
      setCancelReason('');
      setNotice(
        action === 'cancelEwb'
          ? 'E-Way Bill cancelled successfully.'
          : action === 'refreshEwb'
            ? 'E-Way Bill status reconciled with GSTZen.'
            : action === 'linkRdcEwb'
              ? 'Linked existing RDC E-Way Bill reference.'
              : 'Sales Return E-Way Bill generated successfully.'
      );
      await refresh();
      onChange?.(json);
    } catch (err) {
      setError(err?.message || 'E-Way Bill operation failed.');
      await refresh().catch(() => {});
      onChange?.();
    } finally {
      setBusy(false);
    }
  }

  function triggerPortalPrint(ref, onDone) {
    const cleanup = () => onDone();
    window.addEventListener('afterprint', cleanup, { once: true });
    const imgs = Array.from(ref.current?.querySelectorAll('img') || []);
    Promise.race([
      Promise.allSettled(imgs.map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => {})))),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]).finally(() => {
      window.print();
      setTimeout(cleanup, 600);
    });
  }

  function printSheet() {
    setPrinting(true);
    setTimeout(() => triggerPortalPrint(printRef, () => setPrinting(false)), 60);
  }

  /* Combined print (same flow as InterStoreStatutoryActions.printCombined):
     Page 1+: Sales Return with E-Invoice QR & IRN, followed by a page break
     and the barcode-wise E-Way Bill sheet — one single browser print dialog,
     never regenerating any statutory document. */
  async function printBoth() {
    if (busy || !generated) return;
    setBusy(true);
    setError('');
    try {
      let fullDoc = printBothData;
      if (!fullDoc?.doc) {
        const res = await fetch(`/api/is-sales-return/${id}`, { cache: 'no-store' });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || 'Could not load Sales Return for combined printing.');
        fullDoc = json;
        setPrintBothData(json);
      }
      setPrintingBoth(true);
      setTimeout(() => triggerPortalPrint(bothPrintRef, () => setPrintingBoth(false)), 80);
    } catch (err) {
      setError(err?.message || 'Unable to load documents for combined printing.');
    } finally {
      setBusy(false);
    }
  }

  const ewb = data?.ewayBill;
  const generated = ewb?.status === 'GENERATED' && Boolean(ewb?.ewbNo);
  const blockedReason = data?.readiness?.blockedReason || data?.contextError || '';
  const app = data?.applicability || {};
  const existingRdcEwbs = data?.existingRdcEwayBills || [];
  const canGenerate = Boolean(data?.canGenerate && !generated && ewb?.status !== 'RECONCILIATION_REQUIRED' && app.physicalMovement !== false && existingRdcEwbs.length === 0);
  const within24h = Boolean(ewb?.generatedAt && Date.now() - Date.parse(ewb.generatedAt) < 86400000);
  const doc = data?.doc;
  const isRoad = String(transport.mode || '1') === '1';
  const isLandscape = orientation === 'landscape';
  const pageRule = `${PRINT_SCOPE} @media print { @page { size: A4 ${orientation}; margin: 9mm; } }`;

  const sheetProps = {
    doc: {
      invoiceNo: doc?.returnNo,
      invoiceDate: doc?.returnDate,
      netValue: doc?.netValue,
      customerGstn: data?.parties?.destination?.gstin,
    },
    parties: data?.parties,
    itemRows: data?.itemRows || [],
    ewayBill: ewb,
    transport: data?.transport || {},
    generatedBy: ewb?.generatedBy || '',
    qrSrc: ewb?.hasQr ? `${url}?qr=1` : '',
    environment: data?.environment || '',
    docTypeLabel: 'Delivery Challan (Sales Return · CHL)',
    itemSummaryTitle: 'Returned Item Summary',
    itemColumnLabel: 'Barcode',
    showBarcode: true,
    orientation,
    salesReturnDoc: printBothData?.doc || null,
    viewMode,
  };

  const modal = mounted ? createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Sales Return E-Way Bill"
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
    >
      <div className={`flex max-h-[94vh] w-full flex-col overflow-hidden rounded-lg border border-line bg-white shadow-xl transition-[max-width] duration-150 ${isLandscape ? 'max-w-[96vw]' : 'max-w-4xl'}`}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <h2 className="text-[15px] font-bold">
            E-Way Bill · Sales Return {doc?.returnNo || returnNo}
          </h2>
          {data?.readiness?.environment === 'sandbox' && (
            <span className="pill pill-yellow">SANDBOX</span>
          )}
          {generated && <span className="pill pill-green">E-Way Bill Generated</span>}
          {ewb?.status === 'CANCELLED' && <span className="pill pill-grey">Cancelled</span>}
          {ewb?.status === 'FAILED' && <span className="pill pill-red">Failed</span>}
          {ewb?.status === 'RECONCILIATION_REQUIRED' && <span className="pill pill-red">Reconcile</span>}
          <span className="flex-1" />
          {generated && (
            <>
              <div className="inline-flex overflow-hidden rounded border border-line" role="group" aria-label="View Mode">
                <button
                  type="button"
                  aria-pressed={viewMode === 'summary'}
                  className={`px-2.5 py-1 text-[12px] font-semibold ${viewMode === 'summary' ? 'bg-brand text-white' : 'bg-white text-ink hover:bg-slate-50'}`}
                  onClick={() => setViewMode('summary')}
                >
                  Item Summary
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'barcodes'}
                  className={`border-l border-line px-2.5 py-1 text-[12px] font-semibold ${viewMode === 'barcodes' ? 'bg-brand text-white' : 'bg-white text-ink hover:bg-slate-50'}`}
                  onClick={() => setViewMode('barcodes')}
                >
                  Detailed View
                </button>
              </div>
              <div className="inline-flex overflow-hidden rounded border border-line" role="group" aria-label="Print Orientation">
                <button
                  type="button"
                  aria-pressed={!isLandscape}
                  className={`px-2.5 py-1 text-[12px] font-semibold ${!isLandscape ? 'bg-brand text-white' : 'bg-white text-ink hover:bg-slate-50'}`}
                  onClick={() => setOrientation('portrait')}
                >
                  Portrait
                </button>
                <button
                  type="button"
                  aria-pressed={isLandscape}
                  className={`border-l border-line px-2.5 py-1 text-[12px] font-semibold ${isLandscape ? 'bg-brand text-white' : 'bg-white text-ink hover:bg-slate-50'}`}
                  onClick={() => setOrientation('landscape')}
                >
                  Landscape
                </button>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={printSheet} disabled={busy}>
                Print E-Way Bill
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={printBoth} disabled={busy}>
                {busy && !printing ? 'Loading…' : 'Print Both'}
              </button>
              {ewb?.hasPdf && (
                <a
                  className="btn btn-outline btn-sm"
                  href={`${url}?pdf=1&download=1`}
                  download={`ewb-${String(ewb.ewbNo).replace(/\D/g, '')}.pdf`}
                >
                  Download PDF
                </a>
              )}
            </>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>Close</button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-[13px]">
          {loading && <p className="text-inkmuted">Loading E-Way Bill details…</p>}
          {notice && <div role="status" className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">{notice}</div>}
          {error && <div role="alert" className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-rose-800">{error}</div>}
          {ewb?.errorMessage && !error && (
            <div role="status" className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
              <b>Last Error:</b> {ewb.errorMessage}
            </div>
          )}

          {!loading && doc && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded border border-line bg-slate-50 p-3 sm:grid-cols-4">
              <Field label="Sales Return No">{doc.returnNo}</Field>
              <Field label="Return Date">{fmtDate(doc.returnDate)}</Field>
              <Field label="Physical Movement">Inward (I) · Sales Return (7) · CHL</Field>
              <Field label="Consignment Value">{moneyFmt.format(Number(doc.netValue) || 0)}</Field>
              <Field label="Dispatch From (Branch)">
                {data?.parties?.source?.name || '—'}
                {data?.parties?.source?.gstin ? ` (${data.parties.source.gstin})` : ''}
              </Field>
              <Field label="Ship To (Warehouse)">
                {data?.parties?.destination?.name || '—'}
                {data?.parties?.destination?.gstin ? ` (${data.parties.destination.gstin})` : ''}
              </Field>
              <Field label="Linked RDC(s)">{data?.rdcNos?.join(', ') || 'None'}</Field>
              <Field label="Taxable / GST">
                {moneyFmt.format(Number(doc.taxableValue) || 0)} / {moneyFmt.format(Number((doc.cgstTotal || 0) + (doc.sgstTotal || 0) + (doc.igstTotal || 0)))}
              </Field>
            </div>
          )}

          {!loading && app.reason && !generated && (
            <div
              role="status"
              className={`rounded border px-3 py-2 text-[12.5px] ${
                app.required
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-slate-200 bg-slate-50 text-inkmuted'
              }`}
            >
              <b>Applicability:</b> {app.reason}
            </div>
          )}

          {!loading && data?.multipleRdcs && !generated && (
            <div role="status" className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
              <b>Multiple RDCs detected ({data.rdcNos.join(', ')}):</b> Generate one combined E-Way Bill only if all goods moved physically together in the same consignment and vehicle.
            </div>
          )}

          {!loading && existingRdcEwbs.length > 0 && !generated && (
            <div className="space-y-2 rounded border border-emerald-300 bg-emerald-50 p-3 text-[12.5px] text-emerald-900">
              <div className="font-semibold">Existing RDC E-Way Bill Found</div>
              <p>A linked RDC already has an active E-Way Bill covering this physical return movement. Reuse it instead of creating a duplicate:</p>
              <ul className="space-y-1">
                {existingRdcEwbs.map((x) => (
                  <li key={x.ewbNo} className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold">{x.dcNo}: {x.ewbNo}</span>
                    {data?.canGenerate && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busy}
                        onClick={() => submitAction('linkRdcEwb', { ewbNo: x.ewbNo })}
                      >
                        Link &amp; Reuse {x.ewbNo}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!loading && generated && data?.parties && (
            <div className="space-y-2">
              {ewb?.reusedFromRdcNo && (
                <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[12px] text-emerald-800">
                  Reused from linked RDC <b>{ewb.reusedFromRdcNo}</b>.
                </p>
              )}
              <div className="overflow-x-auto bg-slate-100/70 p-3">
                <EWayBillSheet {...sheetProps} />
              </div>
              {data?.canGenerate && !ewb?.reusedFromRdcNo && within24h && !cancelOpen && (
                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => submitAction('refreshEwb')}>
                    Reconcile Status
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setCancelOpen(true)}>
                    Cancel E-Way Bill
                  </button>
                </div>
              )}
            </div>
          )}

          {!loading && cancelOpen && (
            <div className="space-y-2 rounded border border-rose-200 bg-rose-50/50 p-3">
              <div className="font-semibold text-rose-900">Cancel E-Way Bill {ewb?.ewbNo}</div>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="f-label">Reason Code *</span>
                  <select className="f-input" value={cancelReasonCode} onChange={(e) => setCancelReasonCode(e.target.value)}>
                    {CANCEL_REASONS.map(([val, lbl]) => <option key={val} value={val}>{val} - {lbl}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="f-label">Cancellation Remarks *</span>
                  <input
                    className="f-input"
                    maxLength={100}
                    placeholder="Enter reason (min 3 chars)"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setCancelOpen(false); setCancelReason(''); }}>
                  Close
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={busy || cancelReason.trim().length < 3}
                  onClick={() => submitAction('cancelEwb', { cancelReasonCode: Number(cancelReasonCode), reason: cancelReason })}
                >
                  {busy ? 'Cancelling…' : 'Confirm E-Way Bill Cancellation'}
                </button>
              </div>
            </div>
          )}

          {!loading && data?.canGenerate && ewb?.status === 'RECONCILIATION_REQUIRED' && (
            <div className="space-y-2 rounded border border-amber-300 bg-amber-50 p-3">
              <div className="font-semibold text-amber-900">Reconcile E-Way Bill Status</div>
              <p className="text-[12px] text-amber-800">Enter the 12-digit E-Way Bill number from GSTZen to verify and sync without generating a duplicate.</p>
              <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-[200px] flex-1">
                  <span className="f-label">E-Way Bill Number</span>
                  <input className="f-input" maxLength={12} value={reconcileNo} onChange={(e) => setReconcileNo(e.target.value.replace(/\D/g, ''))} />
                </label>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy || !/^\d{12}$/.test(reconcileNo)}
                  onClick={() => submitAction('refreshEwb', { ewbNo: reconcileNo })}
                >
                  Verify &amp; Sync
                </button>
              </div>
            </div>
          )}

          {!loading && canGenerate && (
            <div className="space-y-3 rounded border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Transport Details (Returning Branch → Warehouse)</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowAddressEdit((v) => !v)}
                >
                  {showAddressEdit ? 'Hide Dispatch/Ship Addresses' : 'Edit Dispatch/Ship Addresses'}
                </button>
              </div>
              {blockedReason && (
                <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-amber-800">{blockedReason}</div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="f-label">Transport Mode *</span>
                  <select className="f-input" value={transport.mode || '1'} onChange={(e) => setTransport((t) => ({ ...t, mode: e.target.value }))}>
                    <option value="1">Road</option>
                    <option value="2">Rail</option>
                    <option value="3">Air</option>
                    <option value="4">Ship</option>
                  </select>
                </label>
                <label className="block">
                  <span className="f-label">Approximate Distance (km) *</span>
                  <input
                    className="f-input"
                    type="number"
                    min="1"
                    max="4000"
                    placeholder="1 to 4000"
                    value={transport.distance || ''}
                    onChange={(e) => setTransport((t) => ({ ...t, distance: e.target.value }))}
                  />
                </label>
                {isRoad && (
                  <>
                    <label className="block">
                      <span className="f-label">Vehicle Number *</span>
                      <input
                        className="f-input uppercase"
                        placeholder="e.g. KA01AB1234"
                        value={transport.vehicleNo || ''}
                        onChange={(e) => setTransport((t) => ({ ...t, vehicleNo: e.target.value.toUpperCase() }))}
                      />
                    </label>
                    <label className="block">
                      <span className="f-label">Vehicle Type *</span>
                      <select className="f-input" value={transport.vehicleType || 'R'} onChange={(e) => setTransport((t) => ({ ...t, vehicleType: e.target.value }))}>
                        <option value="R">Regular</option>
                        <option value="O">Over-dimensional</option>
                      </select>
                    </label>
                  </>
                )}
                <label className="block">
                  <span className="f-label">Transporter Name</span>
                  <input
                    className="f-input"
                    value={transport.transporterName || ''}
                    onChange={(e) => setTransport((t) => ({ ...t, transporterName: e.target.value }))}
                  />
                </label>
                <label className="block">
                  <span className="f-label">Transporter ID / GSTIN</span>
                  <input
                    className="f-input uppercase"
                    value={transport.transporterId || ''}
                    onChange={(e) => setTransport((t) => ({ ...t, transporterId: e.target.value.toUpperCase() }))}
                  />
                </label>
                <label className="block">
                  <span className="f-label">Transport Document No {!isRoad ? '*' : ''}</span>
                  <input
                    className="f-input"
                    maxLength={15}
                    value={transport.documentNo || ''}
                    onChange={(e) => setTransport((t) => ({ ...t, documentNo: e.target.value }))}
                  />
                </label>
                <label className="block">
                  <span className="f-label">Transport Document Date {!isRoad ? '*' : ''}</span>
                  <input
                    className="f-input"
                    type="date"
                    value={transport.documentDate || ''}
                    onChange={(e) => setTransport((t) => ({ ...t, documentDate: e.target.value }))}
                  />
                </label>
              </div>

              {showAddressEdit && (
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <AddressEditor
                    title="Dispatch From Address"
                    note="Returning branch"
                    value={dispatchFrom}
                    onChange={setDispatchFrom}
                  />
                  <AddressEditor
                    title="Ship To Address"
                    note="Warehouse"
                    value={shipTo}
                    onChange={setShipTo}
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || Boolean(blockedReason)}
                  onClick={() => submitAction('generate')}
                >
                  {busy ? 'Generating…' : ewb?.status === 'FAILED' ? 'Retry E-Way Bill' : 'Generate E-Way Bill'}
                </button>
              </div>
            </div>
          )}

          {!loading && !data?.canGenerate && !generated && (
            <p className="text-inkmuted">You do not have permission to generate an E-Way Bill for this Sales Return.</p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  ) : null;

  return (
    <>
      {modal}
      {mounted && printing && data?.parties && createPortal(
        <div className={'print-doc sr-ewb-print-target ' + styles.printCopy} ref={printRef}>
          <style>{pageRule}</style>
          <EWayBillSheet {...sheetProps} />
        </div>,
        document.body,
      )}
      {mounted && printingBoth && printBothData?.doc && data?.parties && createPortal(
        <div className={'print-doc sr-ewb-print-target ' + styles.printCopy} ref={bothPrintRef}>
          <style>{pageRule}</style>
          <StoreSalesReturnSheet
            doc={printBothData.doc}
            parties={printBothData.parties}
            acknowledgement={printBothData.acknowledgement}
            einvoiceEnvironment={printBothData.einvoiceEnvironment}
            ewayBill={ewb}
            transport={data?.transport || printBothData.transport}
            orientation={orientation}
            viewMode={viewMode}
          />
          <div style={{ breakBefore: 'page', pageBreakBefore: 'always' }}>
            <EWayBillSheet {...sheetProps} />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

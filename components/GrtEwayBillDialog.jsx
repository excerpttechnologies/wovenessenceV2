'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import EWayBillSheet from './EWayBillSheet';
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

const PRINT_SCOPE = '@media print { body > .print-doc:not(.gst-print-target) { display: none !important; } }';
const moneyFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
const fmtDate = (value) => (value ? new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '—');

function Field({ label, children }) {
  return <div>
    <div className="text-[10px] font-semibold uppercase tracking-wide text-inkmuted">{label}</div>
    <div className="font-medium">{children || '—'}</div>
  </div>;
}

/* Goods Return Note -> standalone E-Way Bill (purchase return to supplier).
   Everything shown comes from GET /api/purchase-grt/<id>/ewaybill; generation
   is the only mutation and it is refused server-side once a bill exists. */
export default function GrtEwayBillDialog({ row, onClose }) {
  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [transport, setTransport] = useState({});
  const [printing, setPrinting] = useState(false);
  const printRef = useRef(null);

  useEffect(() => { setMounted(true); }, []);

  async function refresh({ preserveMessage = false, preserveTransport = false } = {}) {
    if (!preserveMessage) setLoading(true);
    if (!preserveMessage) setMessage('');
    try {
      const res = await fetch(`/api/purchase-grt/${row._id}/ewaybill`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not load E-Way Bill details.');
      setData(json);
      if (!preserveTransport) setTransport(json.transport || {});
    } catch (err) {
      if (!preserveMessage) setMessage(err?.message || 'Unable to load E-Way Bill details.');
    } finally {
      if (!preserveMessage) setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, [row._id]); // eslint-disable-line react-hooks/exhaustive-deps

  function validateTransportForm(t) {
    const mode = String(t?.mode || '');
    if (!['1', '2', '3', '4'].includes(mode)) return 'Select a Transport Mode (Road, Rail, Air, or Ship).';
    const dist = Number(t?.distance);
    if (!Number.isInteger(dist) || dist < 1 || dist > 4000) return 'Enter a valid Distance (1 to 4000 km).';
    if (mode === '1') {
      const veh = String(t?.vehicleNo || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!/^[A-Z0-9]{6,12}$/.test(veh) || !['R', 'O'].includes(String(t?.vehicleType || ''))) {
        return 'Enter a valid Road Vehicle Number (6–12 letters/digits) and Vehicle Type.';
      }
    }
    const docNo = String(t?.documentNo || '').trim();
    const docDate = String(t?.documentDate || '');
    if ((mode !== '1' || docNo || docDate) && (!docNo || docNo.length > 15 || !/^\d{4}-\d{2}-\d{2}$/.test(docDate))) {
      return 'Enter a valid Transport Doc No (max 15 chars) and Transport Doc Date.';
    }
    return '';
  }

  async function generate() {
    const validationError = validateTransportForm(transport);
    if (validationError) {
      setMessage(validationError);
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(`/api/purchase-grt/${row._id}/ewaybill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', transport }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'E-Way Bill generation failed.');
      await refresh();
    } catch (err) {
      setMessage(err?.message || 'E-Way Bill generation failed.');
      await refresh({ preserveMessage: true, preserveTransport: true }).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  function printSheet() {
    setPrinting(true);
    setTimeout(() => {
      const cleanup = () => setPrinting(false);
      window.addEventListener('afterprint', cleanup, { once: true });
      const imgs = Array.from(printRef.current?.querySelectorAll('img') || []);
      Promise.allSettled(imgs.map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => {}))))
        .finally(() => { window.print(); setTimeout(cleanup, 600); });
    }, 60);
  }

  const ewb = data?.ewayBill;
  const generated = ewb?.status === 'GENERATED' && Boolean(ewb?.ewbNo);
  const blockedReason = data?.readiness?.blockedReason || data?.contextError || '';
  const canGenerate = Boolean(data?.canManage && !generated);
  const doc = data?.doc;
  const sheetProps = {
    doc: { invoiceNo: doc?.grtNo, invoiceDate: doc?.grtDate, netValue: doc?.netAmount, customerGstn: data?.parties?.destination?.gstin },
    parties: data?.parties,
    itemRows: data?.itemRows || [],
    ewayBill: ewb,
    transport: data?.transport || {},
    generatedBy: ewb?.generatedBy || '',
    qrSrc: ewb?.hasQr ? `/api/purchase-grt/${row._id}/ewaybill?qr=1` : '',
    environment: data?.environment || '',
    docTypeLabel: 'Delivery Challan',
    itemSummaryTitle: 'Return Item Summary',
  };

  const modal = mounted ? createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 print:hidden"
      role="dialog" aria-modal="true" aria-label="GRT E-Way Bill"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-line bg-white shadow-xl">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <h2 className="text-[15px] font-bold">E-Way Bill · GRT {doc?.grtNo || row.grtNo || ''}</h2>
          {data?.environment === 'sandbox' && <span className="pill pill-yellow">SANDBOX</span>}
          <span className="flex-1" />
          {generated && (
            <>
              <button type="button" className="btn btn-primary" onClick={printSheet} disabled={busy}>Print</button>
              <a className="btn btn-outline" href={`/api/purchase-grt/${row._id}/ewaybill?pdf=1&download=1`} download={`ewb-${String(ewb.ewbNo).replace(/\D/g, '')}.pdf`}>
                Download PDF
              </a>
            </>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-[13px]">
          {loading && <p className="text-inkmuted">Loading E-Way Bill details…</p>}
          {message && <div role="alert" className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-rose-800">{message}</div>}

          {!loading && doc && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded border border-line bg-slate-50 p-3 sm:grid-cols-4">
              <Field label="GRT No">{doc.grtNo}</Field>
              <Field label="GRT Date">{fmtDate(doc.grtDate)}</Field>
              <Field label="Supplier">{doc.supplierName || data?.parties?.destination?.name || '—'}</Field>
              <Field label="Supplier GSTIN">{data?.parties?.destination?.gstin || doc.vendorGstNo || 'URP'}</Field>
              <Field label="Total Quantity">{doc.qty}</Field>
              <Field label="Items">{doc.itemCount}</Field>
              <Field label="Taxable Amount">{moneyFmt.format(Number(doc.taxable) || 0)}</Field>
              <Field label="GST Amount">{moneyFmt.format(Number(doc.gst) || 0)}</Field>
              <Field label="Total Document Value">{moneyFmt.format(Number(doc.netAmount) || 0)}</Field>
            </div>
          )}

          {!loading && generated && data?.parties && (
            <div className="mx-auto max-w-3xl">
              <EWayBillSheet {...sheetProps} />
            </div>
          )}

          {!loading && !generated && ewb?.status && ewb.status !== 'NOT_APPLICABLE' && (
            <div className="rounded border border-line bg-slate-50 p-3">
              <div><b>E-Way Bill Status:</b> {ewb.status}</div>
              {ewb.errorMessage && <div className="mt-1 text-rose-700"><b>Reason:</b> {ewb.errorMessage}</div>}
            </div>
          )}

          {!loading && canGenerate && (
            <div className="space-y-3 rounded border border-line p-3">
              <div className="font-semibold">Transportation Details</div>
              {blockedReason && <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-amber-800">{blockedReason}</div>}
              <div className="grid gap-3 sm:grid-cols-2">
                {TRANSPORT_FIELDS.map(([key, label]) => {
                  if (key === 'vehicleNo' || key === 'vehicleType') {
                    if (String(transport.mode || '') !== '1') return null;
                  }
                  return (
                    <label key={key} className="block">
                      <span className="f-label">{label}{key === 'mode' || key === 'distance' ? ' *' : ''}</span>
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
                  );
                })}
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
                <button type="button" className="btn btn-primary" disabled={busy || Boolean(blockedReason)} onClick={generate}>
                  {busy ? 'Generating…' : ewb?.status === 'FAILED' || ewb?.status === 'PENDING' ? 'Retry E-Way Bill' : 'Generate E-Way Bill'}
                </button>
              </div>
            </div>
          )}

          {!loading && !data?.canManage && !generated && (
            <p className="text-inkmuted">You do not have permission to generate an E-Way Bill for this GRT.</p>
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
        <div className={'print-doc gst-print-target ' + styles.printCopy} ref={printRef}>
          <style>{PRINT_SCOPE}</style>
          <EWayBillSheet {...sheetProps} />
        </div>,
        document.body,
      )}
    </>
  );
}

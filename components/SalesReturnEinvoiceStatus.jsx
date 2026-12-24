'use client';

import { useCallback, useEffect, useState } from 'react';
import Icon from '@/components/Icon';

const timestamp = (value) => (value ? new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '');

const STATUS_TONES = {
  GENERATED: 'pill pill-green',
  PROCESSING: 'pill pill-blue',
  PENDING: 'pill pill-blue',
  FAILED: 'pill pill-red',
  RECONCILIATION_REQUIRED: 'pill pill-red',
  CANCELLED: 'pill pill-grey',
};

const STATUS_LABELS = {
  GENERATED: 'IRN Generated',
  PROCESSING: 'Processing',
  PENDING: 'Pending',
  FAILED: 'Failed',
  RECONCILIATION_REQUIRED: 'Reconciliation Required',
  CANCELLED: 'Cancelled',
};

export default function SalesReturnEinvoiceStatus({ id, onChange }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [recovery, setRecovery] = useState(null);

  const url = `/api/is-sales-return/${id}/einvoice`;

  const load = useCallback(async () => {
    const r = await fetch(url, { cache: 'no-store' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Could not load E-Invoice status.');
    setData(d);
    return d;
  }, [url]);

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [load]);

  async function submit(action) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason, recovery }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'E-Invoice operation failed.');
      setCancelOpen(false);
      setReason('');
      setRecovery(null);
      setNotice(
        action === 'cancelInvoice'
          ? 'Credit Note E-Invoice cancelled.'
          : action === 'reconcileInvoice'
            ? 'Credit Note E-Invoice reconciled and saved.'
            : 'Credit Note E-Invoice (CRN) generated successfully.',
      );
      setData((cur) => ({ ...(cur || {}), ...d }));
      onChange?.(d);
    } catch (err) {
      setError(err.message || 'E-Invoice operation failed.');
      await load().catch(() => {});
      onChange?.();
    } finally {
      setBusy(false);
    }
  }

  if (!data && !error) return null;

  const einvoice = data?.einvoice;
  const status = einvoice?.status || '';
  const hasIrn = Boolean(einvoice?.irn);
  const canGenerate = Boolean(data?.canGenerate);
  const blockedReason = data?.readiness?.blockedReason || '';
  const sandbox = data?.environment === 'sandbox' || data?.readiness?.environment === 'sandbox';
  const ack = data?.acknowledgement;
  const within24h = Boolean(einvoice?.generatedAt && Date.now() - Date.parse(einvoice.generatedAt) < 86400000);

  return (
    <section
      id="einvoice"
      className="mb-4 rounded-lg border border-line bg-[#fafbfd] p-3.5 print:hidden"
      aria-label="Credit Note E-Invoice (GSTZen)"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[13.5px] font-bold text-ink">
          E-Invoice (Credit Note · CRN)
          {sandbox && <span className="ml-2 text-[11px] font-semibold uppercase text-amber-700">{hasIrn ? '· Test Document' : '· Sandbox'}</span>}
        </h3>
        <span className={STATUS_TONES[status] || 'pill pill-grey'}>
          {STATUS_LABELS[status] || (data?.processing ? 'Processing' : 'Not Generated')}
        </span>
        <span className="flex-1" />
        <div className="flex flex-wrap items-center gap-2">
          {canGenerate && !hasIrn && (!status || ['PENDING', 'FAILED'].includes(status)) && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || Boolean(blockedReason)}
              onClick={() => submit('invoice')}
              title={blockedReason || 'Generate Credit Note E-Invoice via GSTZen'}
            >
              {busy ? <span className="spin" /> : <Icon name="check" size={13} />}
              {status === 'FAILED' ? 'Retry E-Invoice' : 'Generate E-Invoice'}
            </button>
          )}
          {canGenerate && status === 'RECONCILIATION_REQUIRED' && !recovery && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={busy}
              onClick={() => setRecovery({ SignedInvoice: '', SignedQRCode: '', active: false })}
            >
              Reconcile E-Invoice
            </button>
          )}
          {canGenerate && status === 'GENERATED' && within24h && !cancelOpen && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={busy}
              onClick={() => setCancelOpen(true)}
            >
              Cancel E-Invoice
            </button>
          )}
        </div>
      </div>

      {notice && <div role="status" className="mt-2 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[12px] text-emerald-800">{notice}</div>}
      {error && <div role="alert" className="mt-2 rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[12px] text-rose-800">{error}</div>}
      {einvoice?.errorMessage && !error && (
        <div role="status" className="mt-2 rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[12px] text-rose-800">
          {einvoice.errorMessage}
        </div>
      )}
      {blockedReason && !hasIrn && (
        <p role="status" className="mt-2 text-[12px] text-amber-700">{blockedReason}</p>
      )}

      {(hasIrn || einvoice?.ackNo || ack?.qrCode) && (
        <div className="mt-3 flex flex-wrap items-start gap-4 border-t border-line pt-3 text-[12.5px]">
          <dl className="grid min-w-[260px] flex-1 gap-1.5">
            {einvoice?.irn && (
              <div className="grid grid-cols-[150px_1fr] gap-2">
                <dt className="font-semibold text-inkmuted">IRN</dt>
                <dd className="break-all font-mono text-[11.5px] text-ink">{einvoice.irn}</dd>
              </div>
            )}
            {einvoice?.ackNo && (
              <div className="grid grid-cols-[150px_1fr] gap-2">
                <dt className="font-semibold text-inkmuted">Acknowledgement No</dt>
                <dd className="font-semibold text-ink">{einvoice.ackNo}</dd>
              </div>
            )}
            {einvoice?.ackDate && (
              <div className="grid grid-cols-[150px_1fr] gap-2">
                <dt className="font-semibold text-inkmuted">Acknowledgement Date</dt>
                <dd className="text-ink">{timestamp(einvoice.ackDate)}</dd>
              </div>
            )}
            {einvoice?.generatedBy && (
              <div className="grid grid-cols-[150px_1fr] gap-2">
                <dt className="font-semibold text-inkmuted">Generated By</dt>
                <dd className="text-ink">{einvoice.generatedBy}</dd>
              </div>
            )}
            {einvoice?.cancelledAt && (
              <div className="grid grid-cols-[150px_1fr] gap-2">
                <dt className="font-semibold text-inkmuted">Cancelled At</dt>
                <dd className="text-ink">{timestamp(einvoice.cancelledAt)}</dd>
              </div>
            )}
          </dl>
          {ack?.qrCode && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={ack.qrCode}
              width={132}
              height={132}
              alt="Signed Credit Note E-Invoice QR code"
              className="size-[132px] shrink-0 rounded border border-line bg-white p-1 [image-rendering:pixelated]"
            />
          )}
        </div>
      )}

      {cancelOpen && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <label className="min-w-[240px] flex-1 text-[12px] font-medium text-ink">
            Cancellation reason
            <input
              className="f-input mt-1"
              maxLength={100}
              value={reason}
              placeholder="Enter reason for cancelling IRN"
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={busy || reason.trim().length < 3}
            onClick={() => submit('cancelInvoice')}
          >
            {busy ? <span className="spin" /> : null} Confirm Cancellation
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setCancelOpen(false); setReason(''); }}>
            Close
          </button>
        </div>
      )}

      {recovery && (
        <div className="mt-3 space-y-2 border-t border-line pt-3 text-[12px]">
          <p className="text-inkmuted">
            Paste the signed invoice and signed QR payload from GSTZen after confirming the Credit Note IRN exists.
          </p>
          <label className="block font-medium text-ink">
            Signed Invoice
            <textarea
              className="f-input mt-1 block w-full"
              rows={2}
              maxLength={250000}
              value={recovery.SignedInvoice || ''}
              onChange={(e) => setRecovery((r) => ({ ...r, SignedInvoice: e.target.value.trim() }))}
            />
          </label>
          <label className="block font-medium text-ink">
            Signed QR Payload
            <textarea
              className="f-input mt-1 block w-full"
              rows={2}
              maxLength={250000}
              value={recovery.SignedQRCode || ''}
              onChange={(e) => setRecovery((r) => ({ ...r, SignedQRCode: e.target.value.trim() }))}
            />
          </label>
          <label className="flex items-center gap-2 text-ink">
            <input
              type="checkbox"
              checked={Boolean(recovery.active)}
              onChange={(e) => setRecovery((r) => ({ ...r, active: e.target.checked }))}
            />
            I verified that this Credit Note IRN is active in GSTZen.
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || !recovery.active}
              onClick={() => submit('reconcileInvoice')}
            >
              Verify and Save
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRecovery(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

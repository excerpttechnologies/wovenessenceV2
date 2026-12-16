'use client';

import { useEffect, useState } from 'react';

const transportFields = [['mode', 'Transport mode'], ['distance', 'Distance (km)'], ['transporterId', 'Transporter ID'],
  ['transporterName', 'Transporter name'], ['vehicleNo', 'Vehicle number'], ['vehicleType', 'Vehicle type'],
  ['documentNo', 'Transport document number'], ['documentDate', 'Transport document date']];
const timestamp = value => value ? new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '';
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
export const invoiceStatusColumns = [
  { k: 'gstzenIrnStatus', t: 'E-Invoice Status', value: row => row.statutory?.einvoice?.status || (row.statutory?.queued ? 'PENDING' : '—') },
  { k: 'gstzenIrn', t: 'IRN', value: row => row.statutory?.einvoice?.irn },
  { k: 'gstzenAckNo', t: 'Ack No', value: row => row.statutory?.einvoice?.ackNo },
  { k: 'gstzenAckDate', t: 'Ack Date', value: row => timestamp(row.statutory?.einvoice?.ackDate) },
  { k: 'gstzenEwbNo', t: 'E-Way Bill', value: row => row.statutory?.ewayBill?.ewbNo || row.statutory?.ewayBill?.status || '—' },
  { k: 'gstzenEwbValidTill', t: 'E-Way Bill Validity', value: row => timestamp(row.statutory?.ewayBill?.validTill) },
  { k: 'gstzenLastAttempt', t: 'Last GSTZen Attempt', value: row => timestamp(row.statutory?.lastAttemptAt) },
  { k: 'gstzenError', t: 'Statutory Error', value: row => row.statutory?.einvoice?.errorMessage || row.statutory?.ewayBill?.errorMessage },
];

export default function GstzenInvoiceStatus({ kind, id, onChange }) {
  const [data, setData] = useState(null);
  const [transport, setTransport] = useState(null);
  const [cancel, setCancel] = useState('');
  const [reason, setReason] = useState('');
  const [recovery, setRecovery] = useState(null);
  const [review, setReview] = useState(false);
  const [gstRounding, setGstRounding] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const url = '/api/gstzen/' + kind + '/' + id;

  async function load() {
    const r = await fetch(url, { cache: 'no-store' });
    const result = await r.json();
    if (!r.ok) throw new Error(result.error);
    setData(result);
  }
  useEffect(() => { load().catch(error => setMessage(error.message)); }, [url]);
  useEffect(() => {
    if (!data?.queued) return;
    const timer = setTimeout(() => load().catch(error => setMessage(error.message)), 5000);
    return () => clearTimeout(timer);
  }, [data, url]);

  async function submit(action, ewayBillDecision) {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, transport, reason, recovery, ewayBillDecision,
          ...(action === 'applyGstRounding' ? { updatedAt: gstRounding?.updatedAt } : {}) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setTransport(null);
      setCancel('');
      setReason('');
      setRecovery(null);
      setReview(false);
      setGstRounding(null);
    } catch (error) {
      setMessage(error.message);
    } finally {
      await load().catch(error => setMessage(error.message));
      onChange?.();
      setBusy(false);
    }
  }

  if (!data && !message) return null;
  const { einvoice, ewayBill, acknowledgement, canManage, queued, environment, lastAttemptAt, readiness } = data || {};
  const blockedReason = readiness?.blockedReason || '';
  const rows = [
    ['E-Invoice', einvoice?.status || (queued ? 'PENDING' : '—')], ['IRN', einvoice?.irn],
    ['Acknowledgement', einvoice?.ackNo], ['Acknowledged at', timestamp(einvoice?.ackDate)],
    ['E-Way Bill', ewayBill?.status], ['E-Way Bill number', ewayBill?.ewbNo],
    ['Valid until', timestamp(ewayBill?.validTill)], ['Last GSTZen request', timestamp(lastAttemptAt)],
  ];
  return <section className="my-3 rounded border border-line p-3 print:hidden" aria-label="GSTZen registration">
    <h3 className="font-semibold">GSTZen registration {environment === 'sandbox' && (einvoice?.irn || ewayBill?.ewbNo)
      ? '· TEST DOCUMENT' : readiness?.environment === 'sandbox' ? '· Sandbox mode' : ''}</h3>
    <dl className="grid gap-1 text-sm">
      {rows.filter(([, value]) => value).map(([label, value]) => <div key={label} className="flex gap-2">
        <dt className="font-medium">{label}</dt><dd className="break-all">{value}</dd>
      </div>)}
    </dl>
    {kind === 'sales' && acknowledgement?.qrCode && <img src={acknowledgement.qrCode} width="155" height="155" alt="Signed e-invoice QR code" />}
    {einvoice?.errorMessage && <p role="status">E-Invoice · {einvoice.errorMessage}</p>}
    {ewayBill?.errorMessage && <p role="status">E-Way Bill · {ewayBill.errorMessage}</p>}
    {blockedReason && !einvoice?.irn && <p role="status" className="mt-1 text-amber-700">{blockedReason}</p>}
    {data?.gstRoundingBlockedReason && <p role="status">{data.gstRoundingBlockedReason}</p>}
    {message && <p role="alert">{message}</p>}
    <div className="mt-2 flex flex-wrap gap-2">
      {canManage && data?.gstRounding && !gstRounding &&
        <button disabled={busy} className="btn btn-outline" type="button" onClick={() => setGstRounding(data.gstRounding)}>Review GST rounding</button>}
      {canManage && !einvoice?.irn && (!einvoice?.status || ['PENDING', 'FAILED'].includes(einvoice.status)) &&
        <button disabled={busy || Boolean(blockedReason)} className="btn btn-outline" type="button" onClick={() => submit('invoice')}>{einvoice?.status === 'FAILED' ? 'Retry E-Invoice' : 'Generate E-Invoice'}</button>}
      {canManage && data?.ewayBillNeedsReview &&
        <button disabled={busy} className="btn btn-outline" type="button" onClick={() => setReview(true)}>Review E-Way Bill applicability</button>}
      {canManage && !data?.ewayBillNeedsReview && ewayBill?.required && ['PENDING', 'FAILED'].includes(ewayBill.status) && (!einvoice?.required || einvoice.status === 'GENERATED') &&
        <button disabled={busy} className="btn btn-outline" type="button" onClick={() => setTransport(data.transport || {})}>Generate E-Way Bill</button>}
      {ewayBill?.status === 'GENERATED' && ewayBill.ewbNo &&
        <a className="btn btn-outline" href={url + '?pdf=1'} target="_blank" rel="noreferrer">View / Download E-Way Bill</a>}
      {canManage && ewayBill?.ewbNo &&
        <button disabled={busy} className="btn btn-outline" type="button" onClick={() => submit('refreshEwb')}>Reconcile E-Way Bill</button>}
      {canManage && !ewayBill?.ewbNo && ewayBill?.status === 'RECONCILIATION_REQUIRED' &&
        <button disabled={busy} className="btn btn-outline" type="button" onClick={() => setRecovery({ action: 'refreshEwb' })}>Reconcile E-Way Bill</button>}
      {canManage && einvoice?.status === 'RECONCILIATION_REQUIRED' &&
        <button disabled={busy} className="btn btn-outline" type="button" onClick={() => setRecovery({ action: 'reconcileInvoice' })}>Reconcile E-Invoice</button>}
      {canManage && einvoice?.status === 'GENERATED' && !['GENERATED', 'RECONCILIATION_REQUIRED'].includes(ewayBill?.status) &&
        <button disabled={busy} className="btn btn-outline" type="button" onClick={() => setCancel('cancelInvoice')}>Cancel E-Invoice</button>}
      {canManage && einvoice?.irn && ewayBill?.status === 'GENERATED' &&
        <button disabled={busy} className="btn btn-outline" type="button" onClick={() => setCancel('cancelEwb')}>Cancel E-Way Bill</button>}
    </div>
    {canManage && gstRounding && <div className="mt-3">
      {gstRounding.lineCount > 0 && <p>{gstRounding.lineCount} {gstRounding.lineCount === 1 ? 'line needs' : 'lines need'} a GST rounding correction.</p>}
      <p>Invoice total remains {money.format(gstRounding.netValue)}.</p>
      <table className="mt-2 text-sm">
        <thead><tr><th scope="col" className="pr-4">Amount</th><th scope="col" className="pr-4">Saved</th><th scope="col">Corrected</th></tr></thead>
        <tbody>{[['taxableValue', 'Assessable Value'], ['cgst', 'CGST'], ['sgst', 'SGST'], ['roundOff', 'Round Off']].map(([key, label]) =>
          <tr key={key}><th scope="row" className="pr-4 text-left font-normal">{label}</th>
            <td className="pr-4 text-right">{money.format(gstRounding.before[key])}</td>
            <td className="text-right">{money.format(gstRounding.after[key])}</td></tr>
        )}</tbody>
      </table>
      <div className="mt-2 flex flex-wrap gap-2">
        <button disabled={busy} className="btn btn-primary" type="button" onClick={() => submit('applyGstRounding')}>Apply rounding correction</button>
        <button disabled={busy} className="btn btn-outline" type="button" onClick={() => setGstRounding(null)}>Close review</button>
      </div>
    </div>}
    {review && <div className="mt-2 flex flex-wrap gap-2">
      <label>Basis for decision <input className="input" value={reason} maxLength={100} onChange={event => setReason(event.target.value)} /></label>
      <button disabled={busy || reason.trim().length < 3} className="btn btn-outline" type="button" onClick={() => submit('reviewEwb', true)}>E-Way Bill required</button>
      <button disabled={busy || reason.trim().length < 3} className="btn btn-outline" type="button" onClick={() => submit('reviewEwb', false)}>E-Way Bill not applicable</button>
    </div>}
    {cancel && <div className="mt-2 flex gap-2">
      <label>Cancellation reason <input className="input" value={reason} maxLength={100} onChange={event => setReason(event.target.value)} /></label>
      <button disabled={busy || reason.trim().length < 3} className="btn btn-outline" type="button" onClick={() => submit(cancel)}>Confirm cancellation</button>
    </div>}
    {recovery && <div className="mt-2 space-y-2">
      {recovery.action === 'refreshEwb'
        ? <label>GSTZen E-Way Bill number <input className="input" maxLength={12} value={recovery.ewbNo || ''}
          onChange={event => setRecovery({ ...recovery, ewbNo: event.target.value })} /></label>
        : <>
          {[['SignedInvoice', 'Signed invoice'], ['SignedQRCode', 'Signed QR payload']].map(([key, label]) =>
            <label className="block" key={key}>{label}<textarea className="input block w-full" maxLength={250000}
              value={recovery[key] || ''} onChange={event => setRecovery({ ...recovery, [key]: event.target.value.trim() })} /></label>)}
          <label className="block"><input type="checkbox" checked={Boolean(recovery.active)}
            onChange={event => setRecovery({ ...recovery, active: event.target.checked })} /> I verified that this IRN is active in GSTZen.</label>
        </>}
      <button disabled={busy || (recovery.action === 'reconcileInvoice' && !recovery.active)} className="btn btn-outline" type="button"
        onClick={() => submit(recovery.action)}>Verify and save</button>
    </div>}
    {transport && <div className="mt-2 grid gap-2 sm:grid-cols-2">
      {transportFields.map(([key, label]) => <label key={key}>{label}
        {key === 'mode' || key === 'vehicleType'
          ? <select className="input block" value={transport[key] || ''} onChange={event => setTransport({ ...transport, [key]: event.target.value })}>
            <option value="">Select</option>
            {(key === 'mode' ? [['1', 'Road'], ['2', 'Rail'], ['3', 'Air'], ['4', 'Ship']] : [['R', 'Regular'], ['O', 'Over-dimensional']])
              .map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
          : <input className="input block" type={key === 'documentDate' ? 'date' : key === 'distance' ? 'number' : 'text'} value={transport[key] || ''}
            onChange={event => setTransport({ ...transport, [key]: event.target.value })} />}
      </label>)}
      <button disabled={busy} className="btn btn-primary" type="button" onClick={() => submit('ewayBill')}>Submit transport details</button>
    </div>}
  </section>;
}

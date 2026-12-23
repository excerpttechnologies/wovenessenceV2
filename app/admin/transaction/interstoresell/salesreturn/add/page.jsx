'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Icon from '@/components/Icon';
import { useScope } from '@/components/ScopeContext';
import { returnReasonLabel, savedReturnReason } from '@/lib/purchaseReturnReasons';
import { fmt } from '@/lib/format';

const SCREEN = '/admin/transaction/interstoresell/salesreturn';
const inr = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(v || 0));

function SalesReturnAddInner() {
  const sp = useSearchParams();
  const initialRdcId = sp.get('rdcId') || '';
  const { business, location, finYear, businessReady, locationReady } = useScope();
  const scopePending = !businessReady || !locationReady;

  const [acceptedRdcs, setAcceptedRdcs] = useState([]);
  const [selectedRdcId, setSelectedRdcId] = useState(initialRdcId);
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const loadRdcs = useCallback(async () => {
    if (scopePending || !business || !location) return;
    const qs = new URLSearchParams({ mode: 'acceptedRdcs', business, location, includeCompleted: '0' });
    const res = await fetch('/api/is-sales-return?' + qs, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setAcceptedRdcs(data.rows || []);
  }, [scopePending, business, location]);

  useEffect(() => { loadRdcs(); }, [loadRdcs]);

  useEffect(() => {
    if (initialRdcId) setSelectedRdcId(initialRdcId);
  }, [initialRdcId]);

  useEffect(() => {
    if (scopePending || !business || !location || !selectedRdcId) {
      setPreview(null);
      return;
    }
    setLoading(true);
    setError('');
    setResult(null);
    const qs = new URLSearchParams({ previewRdc: selectedRdcId, business, location });
    fetch('/api/is-sales-return?' + qs, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Could not load RDC details.');
        setPreview(d);
      })
      .catch((err) => { setPreview(null); setError(err.message); })
      .finally(() => setLoading(false));
  }, [scopePending, business, location, selectedRdcId]);

  async function finalize() {
    if (!selectedRdcId || saving) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/is-sales-return', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business,
          location,
          finYear,
          data: { rdcId: selectedRdcId, returnDate },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not generate Sales Return.');
      setResult(data);
      loadRdcs();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const allCompleted = preview?.groups?.length > 0 && preview.groups.every((g) => g.existingSalesReturn && g.existingPurchaseReturn);

  return (
    <div className="card">
      <div className="card-head flex-wrap gap-2">
        <span className="card-title">Generate Warehouse Sales Return (Against Accepted RDC)</span>
        <span className="flex-1" />
        <Link className="btn btn-ghost" href={SCREEN}><Icon name="back" size={14} /> Back</Link>
      </div>

      <div className="card-body space-y-4">
        {error && <div role="alert" className="flash flash-err">{error}</div>}

        {result && (
          <div role="status" className="flash flash-ok space-y-2">
            <div className="font-semibold">
              {result.alreadyCreated
                ? `Returns already generated for ${result.rdcNo}.`
                : `Sales Return & Automatic Branch Purchase Return generated successfully for ${result.rdcNo}!`}
            </div>
            <div className="text-xs">No duplicate stock movement was created — physical receipt was already completed when the RDC was accepted.</div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 text-sm">
              <div>
                <strong>Warehouse Sales Return(s):</strong>
                <ul className="list-disc pl-5">
                  {(result.salesReturns || []).map((sr) => (
                    <li key={sr.id}>
                      <Link className="underline" href={`${SCREEN}/${sr.id}`}>{sr.returnNo}</Link>
                      {' '}(Inv: {sr.salesInvoiceNo}) — {inr(sr.netValue)}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <strong>Auto-generated Branch Purchase Return(s):</strong>
                <ul className="list-disc pl-5">
                  {(result.purchaseReturns || []).map((pr) => (
                    <li key={pr.id}>
                      <Link className="underline" href={`/admin/transaction/interstoresell/purchasereturn/${pr.id}`}>{pr.returnNo}</Link>
                      {' '}(PI: {pr.purchaseInvoiceNo}) — {inr(pr.netValue)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        <div className="form-grid-4">
          <label className="md:col-span-2">
            <span className="f-label">Select Accepted Return Delivery Challan (RDC) *</span>
            <select
              className="f-input"
              value={selectedRdcId}
              disabled={saving}
              onChange={(e) => setSelectedRdcId(e.target.value)}
            >
              <option value="">-- Select Accepted RDC --</option>
              {acceptedRdcs.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.dcNo} — {r.fromLocationName} ({fmt('date', r.dcDate)}) · Qty: {r.totalQty}
                </option>
              ))}
              {initialRdcId && !acceptedRdcs.some((r) => r._id === initialRdcId) && preview?.rdc && (
                <option value={preview.rdc._id}>{preview.rdc.dcNo} — {preview.parties?.returningLocation?.name}</option>
              )}
            </select>
          </label>
          <label>
            <span className="f-label">Sales Return Date *</span>
            <input
              type="date"
              className="f-input"
              value={returnDate}
              disabled={saving}
              onChange={(e) => setReturnDate(e.target.value)}
            />
          </label>
        </div>

        {loading && <p className="text-sm text-inkmuted">Loading accepted RDC details & original invoice pricing…</p>}

        {preview && !loading && (
          <div className="space-y-4">
            <div className="rounded border border-line bg-surface-2/40 p-3 text-sm">
              <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                <div><strong>RDC No.:</strong> {preview.rdc.dcNo}</div>
                <div><strong>Returning Branch:</strong> {preview.parties?.returningLocation?.name || '—'}</div>
                <div><strong>Financial Status:</strong> {preview.rdc.financialStatus}</div>
              </div>
              <div className="mt-1 text-xs text-inkmuted">
                Rates, discounts, HSN, and GST are fetched automatically from the original Warehouse Sales Invoice.
                Finalizing this Sales Return will also automatically generate the matching Purchase Return at the returning branch without repeating any stock movement.
              </div>
            </div>

            {preview.groups.map((g) => (
              <div key={g.salesInvoiceId + g.purchaseInvoiceId} className="rounded border border-line">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/30 px-3 py-2 text-xs">
                  <div>
                    <strong>Original Sales Invoice:</strong> {g.salesInvoiceNo}
                    {' · '}<strong>Branch Purchase Invoice:</strong> {g.purchaseInvoiceNo}
                    {' · '}<strong>GST Mode:</strong> {g.gstMode === 'igst' ? 'IGST' : 'CGST + SGST'}
                  </div>
                  {(g.existingSalesReturn || g.existingPurchaseReturn) && (
                    <div className="flex gap-2">
                      {g.existingSalesReturn && <span className="pill pill-green">SR: {g.existingSalesReturn.returnNo}</span>}
                      {g.existingPurchaseReturn && <span className="pill pill-green">PR: {g.existingPurchaseReturn.returnNo}</span>}
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="dt dt-nowrap-head w-full">
                    <thead>
                      <tr>
                        <th>Sl</th>
                        <th>Barcode</th>
                        <th>Description</th>
                        <th>Orig DC</th>
                        <th>HSN</th>
                        <th>Qty</th>
                        <th>UOM</th>
                        <th>Rate</th>
                        <th>Disc %</th>
                        <th>Taxable</th>
                        <th>GST %</th>
                        {g.gstMode === 'igst' ? <th>IGST</th> : <><th>CGST</th><th>SGST</th></>}
                        <th>Net</th>
                        <th>Reason / Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.lines.map((l, i) => (
                        <tr key={l.barcodeNo + i}>
                          <td>{i + 1}</td>
                          <td className="font-semibold">{l.barcodeNo}</td>
                          <td className="max-w-[200px] whitespace-normal">{l.printDescription}</td>
                          <td>{l.originalDcNo || '—'}</td>
                          <td>{l.hsn}</td>
                          <td className="text-right">{l.qty}</td>
                          <td>{l.uom}</td>
                          <td className="text-right">{inr(l.unitRate)}</td>
                          <td className="text-right">{l.discountPct || 0}%</td>
                          <td className="text-right">{inr(l.beforeTax)}</td>
                          <td className="text-right">{l.gstPct}%</td>
                          {g.gstMode === 'igst'
                            ? <td className="text-right">{inr(l.igst)}</td>
                            : <>
                              <td className="text-right">{inr(l.cgst)}</td>
                              <td className="text-right">{inr(l.sgst)}</td>
                            </>}
                          <td className="text-right font-semibold">{inr(l.netAmount)}</td>
                          <td className="max-w-[180px] whitespace-normal text-xs">
                            <div>{returnReasonLabel(savedReturnReason(l, preview.rdc.returnReason)) || '—'}</div>
                            {l.remarks && <div className="text-inkmuted">{l.remarks}</div>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap justify-end gap-6 border-t border-line px-3 py-2 text-xs font-semibold">
                  <span>Taxable: {inr(g.taxableValue)}</span>
                  {g.gstMode === 'igst'
                    ? <span>IGST: {inr(g.igstTotal)}</span>
                    : <><span>CGST: {inr(g.cgstTotal)}</span><span>SGST: {inr(g.sgstTotal)}</span></>}
                  <span>Round Off: {inr(g.roundOff)}</span>
                  <span className="text-sm">Net Return: {inr(g.netValue)}</span>
                </div>
              </div>
            ))}

            <div className="flex justify-end gap-2">
              <Link className="btn btn-ghost" href={SCREEN}>Cancel</Link>
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving || allCompleted || Boolean(result)}
                onClick={finalize}
              >
                {saving
                  ? 'Generating Sales Return & Purchase Return…'
                  : allCompleted
                    ? 'Already Generated'
                    : 'Finalize Sales Return & Auto-Generate Purchase Return'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function StoreSalesReturnAddPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-inkmuted">Loading Sales Return form…</div>}>
      <SalesReturnAddInner />
    </Suspense>
  );
}

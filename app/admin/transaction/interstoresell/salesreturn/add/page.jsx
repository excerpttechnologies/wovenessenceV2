'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Icon from '@/components/Icon';
import ProductImage from '@/components/ProductImage';
import StoreReturnChallanImport from '@/components/StoreReturnChallanImport';
import { useScope } from '@/components/ScopeContext';
import { returnReasonLabel, savedReturnReason } from '@/lib/purchaseReturnReasons';

const SCREEN = '/admin/transaction/interstoresell/salesreturn';
const inr = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(v || 0));

function SalesReturnAddInner() {
  const sp = useSearchParams();
  const initialRdcId = sp.get('rdcId') || '';
  const { business, location, finYear, businessReady, locationReady, perms } = useScope();
  const scopePending = !businessReady || !locationReady;
  const isWarehouse = perms?.capabilities?.interStoreMenuMode === 'warehouse_group';

  const [acceptedRdcs, setAcceptedRdcs] = useState([]);
  const [rdcOptions, setRdcOptions] = useState(null);
  const [pendingInfo, setPendingInfo] = useState({ count: 0, byLocation: [] });
  const [listError, setListError] = useState('');
  const [selectedRdcIds, setSelectedRdcIds] = useState([]);
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [preview, setPreview] = useState(null);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const initialLoadedRef = useRef('');

  const loadRdcs = useCallback(async () => {
    if (scopePending || !business || !location || !isWarehouse) return;
    setLoadingList(true);
    setListError('');
    try {
      const qs = new URLSearchParams({ mode: 'acceptedRdcs', business, location, includeCompleted: '0' });
      const res = await fetch('/api/is-sales-return?' + qs, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAcceptedRdcs([]);
        setListError(data.error || 'Could not load eligible Return Delivery Challans.');
        return;
      }
      setAcceptedRdcs(data.rows || []);
      if (data.options) setRdcOptions(data.options);
      setPendingInfo({
        count: Number(data.pendingAcceptanceCount) || 0,
        byLocation: Array.isArray(data.pendingAcceptanceByLocation) ? data.pendingAcceptanceByLocation : [],
      });
    } catch {
      setAcceptedRdcs([]);
      setListError('Could not reach the server to load eligible Return Delivery Challans.');
    } finally {
      setLoadingList(false);
    }
  }, [scopePending, business, location, isWarehouse]);

  useEffect(() => { loadRdcs(); }, [loadRdcs]);

  // Auto-import when navigated via ?rdcId=... from Warehouse Receive DC
  useEffect(() => {
    if (!initialRdcId || scopePending || !business || !location || !isWarehouse) return;
    if (initialLoadedRef.current === initialRdcId) return;
    initialLoadedRef.current = initialRdcId;
    setSelectedRdcIds([initialRdcId]);
  }, [initialRdcId, scopePending, business, location, isWarehouse]);

  // Reset selections when top-bar business/location changes
  useEffect(() => {
    if (!initialRdcId) {
      setSelectedRdcIds([]);
      setPreview(null);
      setResult(null);
    }
  }, [business, location, initialRdcId]);

  useEffect(() => {
    if (scopePending || !business || !location || !isWarehouse || !selectedRdcIds.length) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setLoadingPreview(true);
    setError('');
    setResult(null);
    const qs = new URLSearchParams({
      previewRdcs: selectedRdcIds.join(','),
      business,
      location,
    });
    fetch('/api/is-sales-return?' + qs, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Could not load selected RDC details.');
        if (!cancelled) setPreview(d);
      })
      .catch((err) => {
        if (!cancelled) {
          setPreview(null);
          setError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => { cancelled = true; };
  }, [scopePending, business, location, isWarehouse, selectedRdcIds]);

  const importedNumbers = useMemo(
    () => (preview?.rdcs || []).map((r) => r.dcNo).join(', '),
    [preview]
  );

  const grandTotals = useMemo(() => {
    const groups = preview?.groups || [];
    return groups.reduce(
      (acc, g) => ({
        taxable: acc.taxable + Number(g.taxableValue || 0),
        igst: acc.igst + Number(g.igstTotal || 0),
        cgst: acc.cgst + Number(g.cgstTotal || 0),
        sgst: acc.sgst + Number(g.sgstTotal || 0),
        roundOff: acc.roundOff + Number(g.roundOff || 0),
        net: acc.net + Number(g.netValue || 0),
        lines: acc.lines + (g.lines || []).length,
      }),
      { taxable: 0, igst: 0, cgst: 0, sgst: 0, roundOff: 0, net: 0, lines: 0 }
    );
  }, [preview]);

  async function postSalesReturn() {
    if (!selectedRdcIds.length || saving) return;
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
          data: { rdcIds: selectedRdcIds, returnDate },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not post Sales Return.');
      setResult(data);
      loadRdcs();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function removeRdc(rdcId) {
    setSelectedRdcIds((cur) => cur.filter((id) => id !== String(rdcId)));
  }

  if (!scopePending && !isWarehouse) {
    return (
      <div className="card p-6">
        <div className="flash flash-err">
          Warehouse Sales Return creation is available only for authorized Warehouse locations.
          Switch to Temple Fabrics Warehouse in the top bar.
        </div>
      </div>
    );
  }

  const allCompleted = preview?.groups?.length > 0 && preview.groups.every((g) => g.existingSalesReturn && g.existingPurchaseReturn);

  return (
    <div className="card">
      <div className="card-head flex-wrap gap-2">
        <span className="card-title">Add Inter Store Sales Return</span>
        <span className="flex-1" />
        <Link className="btn btn-ghost" href={SCREEN}><Icon name="back" size={14} /> Back</Link>
      </div>

      <div className="card-body space-y-4">
        {error && <div role="alert" className="flash flash-err">{error}</div>}

        {result && (
          <div role="status" className="flash flash-ok space-y-2">
            <div className="font-semibold">
              {result.alreadyCreated
                ? `Sales Return already generated for ${result.rdcNo}.`
                : `Sales Return & Automatic Branch Purchase Return posted for ${result.rdcNo}!`}
            </div>
            <div className="text-xs">
              No duplicate stock movement was created — physical receipt was already completed when each RDC was accepted.
            </div>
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

        <div className="form-grid-4 items-end">
          <div className="md:col-span-2">
            <span className="f-label">Return Delivery Challans (RDC) *</span>
            <div className="flex flex-wrap items-center gap-2">
              <StoreReturnChallanImport
                rows={acceptedRdcs}
                business={business}
                location={location}
                options={rdcOptions}
                pendingAcceptanceCount={pendingInfo.count}
                pendingAcceptanceByLocation={pendingInfo.byLocation}
                loadError={listError}
                disabled={saving || loadingList || Boolean(result)}
                importedIds={selectedRdcIds}
                importedNumbers={importedNumbers}
                onImport={(ids) => setSelectedRdcIds(ids)}
              />
              {loadingList && <span className="text-xs text-inkmuted">Loading accepted RDCs…</span>}
            </div>
          </div>

          <label>
            <span className="f-label">Sales Return Date *</span>
            <input
              type="date"
              className="f-input"
              value={returnDate}
              disabled={saving || Boolean(result)}
              onChange={(e) => setReturnDate(e.target.value)}
            />
          </label>
        </div>

        {(preview?.rdcs || []).length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-inkmuted">Imported RDCs:</span>
            {preview.rdcs.map((r) => (
              <span key={r._id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-xs font-semibold">
                {r.dcNo}
                {!result && !saving && (
                  <button
                    type="button"
                    aria-label={`Remove ${r.dcNo}`}
                    className="text-inkmuted hover:text-danger"
                    onClick={() => removeRdc(r._id)}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
        )}

        {loadingPreview && (
          <p className="text-sm text-inkmuted">Loading selected RDC items & original Sales Invoice pricing…</p>
        )}

        {!loadingPreview && !preview && !error && (
          <div className="rounded border border-dashed border-line p-6 text-center text-sm text-inkmuted">
            Click <strong>Select Return DCs</strong> to choose one or more accepted Return Delivery Challans.
          </div>
        )}

        {preview && !loadingPreview && (
          <div className="space-y-4">
            <div className="rounded border border-line bg-surface-2/40 p-3 text-sm">
              <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                <div><strong>Returning Branch:</strong> {preview.parties?.returningLocation?.name || '—'}</div>
                <div><strong>Selected RDCs:</strong> {preview.rdcs.length}</div>
                <div><strong>Sales Returns to Generate:</strong> 1 Consolidated Document</div>
              </div>
              <div className="mt-1 text-xs text-inkmuted">
                All compatible selected RDCs are consolidated into <strong>ONE Sales Return</strong> (and <strong>ONE auto-generated Branch Purchase Return</strong>),
                even when items reference multiple original Sales Invoices. Rates, discounts, HSN, and GST are fetched automatically from each original Sales Invoice
                with document-level round off applied once and zero duplicate stock movements.
              </div>
            </div>

            {preview.groups.map((g, gIdx) => (
              <div key={g.salesInvoiceId || gIdx} className="rounded border border-line">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/30 px-3 py-2 text-xs">
                  <div>
                    <strong>Original Sales Invoice(s):</strong> {(g.salesInvoiceNos || [g.salesInvoiceNo]).filter(Boolean).join(', ') || '—'}
                    {' · '}<strong>Branch Purchase Invoice(s):</strong> {(g.purchaseInvoiceNos || [g.purchaseInvoiceNo]).filter(Boolean).join(', ') || '—'}
                    {' · '}<strong>RDC(s):</strong> {(g.rdcNos || []).join(', ')}
                    {' · '}<strong>GST Mode:</strong> {g.gstMode === 'igst' ? 'IGST' : 'CGST + SGST'}
                  </div>
                  {(g.existingSalesReturn || g.existingPurchaseReturn) && (
                    <div className="flex gap-2">
                      {g.existingSalesReturn && <span className="pill pill-green">SR: {g.existingSalesReturn.returnNo}</span>}
                      {g.existingPurchaseReturn && <span className="pill pill-green">PR: {g.existingPurchaseReturn.returnNo}</span>}
                    </div>
                  )}
                </div>
                {Array.isArray(g.warnings) && g.warnings.length > 0 && (
                  <div role="alert" className="border-b border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                    {g.warnings.map((w, wi) => <div key={wi}>{w}</div>)}
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="dt dt-nowrap-head w-full">
                    <thead>
                      <tr>
                        <th>SL No.</th>
                        <th>Barcode</th>
                        <th>RDC No.</th>
                        <th>Item</th>
                        <th>HSN</th>
                        <th>UOM</th>
                        <th>Qty</th>
                        <th>Rate</th>
                        <th>Disc %</th>
                        <th>GST %</th>
                        <th>Taxable</th>
                        <th>IGST</th>
                        <th>CGST</th>
                        <th>SGST</th>
                        <th>Net</th>
                        <th>Reason</th>
                        <th>Remarks</th>
                        <th>Image</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.lines.map((l, i) => (
                        <tr key={`${l.rdcId}-${l.barcodeNo}-${i}`}>
                          <td>{i + 1}</td>
                          <td className="font-semibold">{l.barcodeNo}</td>
                          <td>{l.rdcNo}</td>
                          <td className="max-w-[220px] whitespace-normal">{l.printDescription}</td>
                          <td>{l.hsn}</td>
                          <td>{l.uom}</td>
                          <td className="text-right">{l.qty}</td>
                          <td className="text-right">{inr(l.unitRate)}</td>
                          <td className="text-right">{l.discountPct || 0}%</td>
                          <td className="text-right">{l.gstPct}%</td>
                          <td className="text-right">{inr(l.beforeTax)}</td>
                          <td className="text-right">{inr(l.igst)}</td>
                          <td className="text-right">{inr(l.cgst)}</td>
                          <td className="text-right">{inr(l.sgst)}</td>
                          <td className="text-right font-semibold">{inr(l.netAmount)}</td>
                          <td className="max-w-[160px] whitespace-normal text-xs">
                            {returnReasonLabel(savedReturnReason(l, preview.rdc?.returnReason)) || '—'}
                          </td>
                          <td className="max-w-[160px] whitespace-normal text-xs">{l.remarks || '—'}</td>
                          <td>
                            {l.image ? <ProductImage src={l.image} alt={l.printDescription} size={28} /> : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap justify-end gap-6 border-t border-line px-3 py-2 text-xs font-semibold">
                  <span>Taxable: {inr(g.taxableValue)}</span>
                  <span>IGST: {inr(g.igstTotal)}</span>
                  <span>CGST: {inr(g.cgstTotal)}</span>
                  <span>SGST: {inr(g.sgstTotal)}</span>
                  <span>Round Off: {inr(g.roundOff)}</span>
                  <span className="text-sm">Net Return: {inr(g.netValue)}</span>
                </div>
              </div>
            ))}

            {preview.groups.length > 1 && (
              <div className="flex flex-wrap justify-end gap-6 rounded border border-line bg-surface-2/40 px-4 py-2 text-xs font-semibold">
                <span>Combined Lines: {grandTotals.lines}</span>
                <span>Total Taxable: {inr(grandTotals.taxable)}</span>
                <span>IGST: {inr(grandTotals.igst)}</span>
                <span>CGST: {inr(grandTotals.cgst)}</span>
                <span>SGST: {inr(grandTotals.sgst)}</span>
                <span className="text-sm">Total Net Return: {inr(grandTotals.net)}</span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Link className="btn btn-ghost" href={SCREEN}>Cancel</Link>
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving || allCompleted || Boolean(result) || preview.groups.some((g) => g.warnings?.length)}
                onClick={postSalesReturn}
              >
                {saving
                  ? 'Posting Sales Return…'
                  : allCompleted
                    ? 'Already Posted'
                    : 'Post Sales Return'}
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

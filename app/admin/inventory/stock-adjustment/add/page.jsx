'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { useScope } from '@/components/ScopeContext';
import {
  CORRECTION_REASONS,
  STOCK_CORRECTION_MTR_THRESHOLD,
  evaluateCorrectionLines,
  formatSignedQty,
} from '@/lib/stockCorrection';

const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export default function AddStockCorrectionPage() {
  const router = useRouter();
  const { business, location, finYear } = useScope();

  const [salesPersons, setSalesPersons] = useState([]);
  const [stockPoints, setStockPoints] = useState([]);

  const [salesPersonId, setSalesPersonId] = useState('');
  const [adjustmentReason, setAdjustmentReason] = useState('Physical stock mismatch');
  const [adjustmentDate, setAdjustmentDate] = useState(todayIso());
  const [stockPointId, setStockPointId] = useState('');
  const [remarks, setRemarks] = useState('');

  const [scanQuery, setScanQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [lines, setLines] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [previewImg, setPreviewImg] = useState('');

  useEffect(() => {
    if (!business) return;
    const qs = new URLSearchParams({ business, location: location || '' });
    fetch('/api/options?ref=salesperson&' + qs, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setSalesPersons(Array.isArray(d.options) ? d.options : []))
      .catch(() => setSalesPersons([]));
    fetch('/api/options?ref=stockpoint&' + qs, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setStockPoints(Array.isArray(d.options) ? d.options : []))
      .catch(() => setStockPoints([]));
  }, [business, location]);

  const searchBarcodes = useCallback(async (q) => {
    const term = String(q || '').trim();
    if (!term || !business) { setSearchResults([]); return; }
    setSearching(true);
    setErr('');
    try {
      const qs = new URLSearchParams({ q: term, business, location: location || '' });
      const res = await fetch('/api/stock-adjustment/barcode-lookup?' + qs, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Barcode lookup failed.');
      setSearchResults(data.rows || []);
    } catch (e) {
      setErr(e.message || 'Could not search barcodes.');
    } finally {
      setSearching(false);
    }
  }, [business, location]);

  const addBarcodeLine = (row) => {
    const spId = stockPointId || row.stockPointId || '';
    const dup = lines.some(
      (l) => l.barcodeNo.toUpperCase() === String(row.barcodeNo).toUpperCase() && String(l.stockPointId || '') === String(spId)
    );
    if (dup) {
      setErr(`Duplicate barcode "${row.barcodeNo}" is already added for this stock point.`);
      return;
    }
    setErr('');
    setLines((prev) => [...prev, {
      barcodeId: row.barcodeId,
      barcodeNo: row.barcodeNo,
      itemId: row.itemId,
      itemCode: row.itemCode,
      itemName: row.itemName,
      printDescription: row.printDescription,
      imageUrl: row.imageUrl,
      hsn: row.hsn,
      gst: row.gst,
      uom: row.uom,
      uomType: row.uomType,
      stockPointId: spId,
      originalStock: row.currentStock,
      physicalStock: String(row.currentStock),
      rate: row.rate,
      purRate: row.purRate,
      recentCorrections24h: row.recentCorrections24h || 0,
    }]);
    setScanQuery('');
    setSearchResults([]);
  };

  const evalResult = useMemo(() => (lines.length ? evaluateCorrectionLines(lines) : null), [lines]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setErr('');
    setOkMsg('');

    if (!business || !location) return setErr('Select a business and location in the top bar first.');
    if (!salesPersonId) return setErr('Please select a Salesperson.');
    if (!adjustmentReason) return setErr('Please select a Correction Reason.');
    if (!lines.length) return setErr('Scan or add at least one barcode.');
    if (!evalResult?.ok) return setErr(evalResult?.errors?.[0] || 'Check barcode rows.');
    if (!evalResult?.hasAnyDiff) return setErr('Enter a physical stock different from current stock.');

    setSubmitting(true);
    try {
      const res = await fetch('/api/stock-adjustment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business,
          location,
          finYear,
          data: {
            salesPersonId,
            adjustmentReason,
            adjustmentDate,
            stockPointId,
            remarks,
            items: lines.map((l) => ({
              barcodeId: l.barcodeId,
              barcodeNo: l.barcodeNo,
              stockPointId: l.stockPointId,
              originalStock: l.originalStock,
              physicalStock: Number(l.physicalStock),
            })),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save Stock Correction.');
      setOkMsg(
        data.approvalRequired
          ? `${data.adjustmentNo} submitted for Admin approval (Pending Approval). Inventory is unchanged until accepted.`
          : `${data.adjustmentNo} completed and applied to inventory.`
      );
      setTimeout(() => router.push('/admin/inventory/stock-adjustment'), 1200);
    } catch (e) {
      setErr(e.message || 'Submit failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="card">
        <div className="card-head flex-wrap gap-2">
          <span className="card-title">Add Stock Correction</span>
          <span className="flex-1" />
          <Link href="/admin/inventory/stock-adjustment" className="btn btn-ghost">Back</Link>
        </div>

        <div className="card-body space-y-4">
          {err && <div role="alert" className="flash flash-err">{err}</div>}
          {okMsg && <div role="status" className="rounded border border-green-300 bg-green-50 px-4 py-2.5 text-sm text-green-900">{okMsg}</div>}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Salesperson *</label>
              <select className="inp w-full" value={salesPersonId} onChange={(e) => setSalesPersonId(e.target.value)} required>
                <option value="">-- Select Salesperson --</option>
                {salesPersons.map((sp) => (
                  <option key={sp.value} value={sp.value}>{sp.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Correction Reason *</label>
              <select className="inp w-full" value={adjustmentReason} onChange={(e) => setAdjustmentReason(e.target.value)} required>
                {CORRECTION_REASONS.map((r) => (
                  <option key={r.v} value={r.v}>{r.l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Correction Date *</label>
              <input type="date" className="inp w-full" value={adjustmentDate} onChange={(e) => setAdjustmentDate(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Stock Point</label>
              <select className="inp w-full" value={stockPointId} onChange={(e) => setStockPointId(e.target.value)}>
                <option value="">Default Stock Point</option>
                {stockPoints.map((sp) => (
                  <option key={sp.value} value={sp.value}>{sp.label}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="mb-1 block text-xs font-semibold">Remarks</label>
              <input type="text" className="inp w-full" placeholder="Optional remarks..." value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <span className="card-title">Scan / Search Barcode</span>
        </div>
        <div className="card-body space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              className="inp min-w-[260px] flex-1"
              placeholder="Scan or type Barcode No, Item Code, or Item Name..."
              value={scanQuery}
              onChange={(e) => setScanQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  searchBarcodes(scanQuery);
                }
              }}
            />
            <button type="button" className="btn btn-primary" disabled={searching} onClick={() => searchBarcodes(scanQuery)}>
              <Icon name="search" size={14} /> {searching ? 'Searching...' : 'Search'}
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className="overflow-x-auto rounded border border-line">
              <table className="dt w-full">
                <thead>
                  <tr>
                    <th>Image</th>
                    <th>Barcode</th>
                    <th>Item Code</th>
                    <th>Print Description</th>
                    <th>UOM</th>
                    <th className="text-right">Available Stock</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {searchResults.map((r) => (
                    <tr key={r.barcodeId}>
                      <td>
                        {r.imageUrl ? (
                          <img src={r.imageUrl} alt={r.barcodeNo} className="h-9 w-9 rounded border border-line object-cover" />
                        ) : (
                          <span className="flex h-9 w-9 items-center justify-center rounded border border-line bg-[#f4f6fa] text-[9px] text-inkmuted">N/A</span>
                        )}
                      </td>
                      <td className="font-semibold text-brand-link">
                        {r.barcodeNo}
                        {r.recentCorrections24h > 0 && (
                          <span className="ml-1.5 pill pill-yellow text-[10px]">
                            {r.recentCorrections24h} in 24h
                          </span>
                        )}
                      </td>
                      <td>{r.itemCode}</td>
                      <td>{r.printDescription}</td>
                      <td>{r.uom}</td>
                      <td className="text-right font-semibold">{Number(r.currentStock).toFixed(2)}</td>
                      <td>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => addBarcodeLine(r)}>
                          Add
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {evalResult?.approvalRequired && (
            <div role="status" className="rounded border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
              <strong>Admin Acceptance Required:</strong> Combined absolute MTR correction is{' '}
              <strong>{evalResult.totals.combinedAbsMtr.toFixed(2)} MTR</strong> (exceeds the{' '}
              {STOCK_CORRECTION_MTR_THRESHOLD.toFixed(2)} MTR threshold). This request will be saved as{' '}
              <strong>Pending Approval</strong> and inventory will update only after Admin/Super Admin accepts it.
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="dt min-w-[1050px]">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Image</th>
                  <th>Barcode</th>
                  <th>Item Code</th>
                  <th>Print Description</th>
                  <th>UOM</th>
                  <th className="text-right">Current Stock</th>
                  <th className="text-right">Physical Stock *</th>
                  <th className="text-right">Added Qty</th>
                  <th className="text-right">Reduced Qty</th>
                  <th className="text-right">Diff</th>
                  <th>Approval</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 && (
                  <tr><td colSpan={13} className="dt-empty">Scan or search a barcode above to add correction lines.</td></tr>
                )}
                {lines.map((line, idx) => {
                  const ev = evalResult?.lines?.[idx];
                  return (
                    <tr key={line.barcodeNo + '-' + idx}>
                      <td>{idx + 1}</td>
                      <td>
                        {line.imageUrl ? (
                          <button type="button" onClick={() => setPreviewImg(line.imageUrl)} className="block h-10 w-10 overflow-hidden rounded border border-line">
                            <img src={line.imageUrl} alt={line.barcodeNo} className="h-full w-full object-cover" />
                          </button>
                        ) : (
                          <span className="flex h-10 w-10 items-center justify-center rounded border border-line bg-[#f4f6fa] text-[9px] text-inkmuted">N/A</span>
                        )}
                      </td>
                      <td className="font-semibold text-brand-link">{line.barcodeNo}</td>
                      <td>{line.itemCode}</td>
                      <td>{line.printDescription}</td>
                      <td>{line.uom}</td>
                      <td className="text-right">{Number(line.originalStock).toFixed(2)}</td>
                      <td className="text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="inp w-24 text-right"
                          value={line.physicalStock}
                          onChange={(e) => setLines((prev) => prev.map((it, i) => (i === idx ? { ...it, physicalStock: e.target.value } : it)))}
                        />
                      </td>
                      <td className="text-right font-semibold text-okgreen">
                        {ev?.addedQuantity > 0 ? `+${ev.addedQuantity.toFixed(2)}` : '0.00'}
                      </td>
                      <td className="text-right font-semibold text-danger">
                        {ev?.reducedQuantity > 0 ? `−${ev.reducedQuantity.toFixed(2)}` : '0.00'}
                      </td>
                      <td className={'text-right font-semibold ' + (ev?.correctionDifference > 0 ? 'text-okgreen' : ev?.correctionDifference < 0 ? 'text-danger' : '')}>
                        {ev ? formatSignedQty(ev.correctionDifference) : '0.00'}
                      </td>
                      <td>
                        {ev?.approvalRequired
                          ? <span className="pill pill-yellow">Approval Required</span>
                          : <span className="pill pill-green">Direct</span>}
                      </td>
                      <td>
                        <button type="button" className="act-btn bg-danger" title="Remove" onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}>
                          <Icon name="x" size={12} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <div className="text-xs text-inkmuted">
              MTR Threshold: <strong>{STOCK_CORRECTION_MTR_THRESHOLD.toFixed(2)} MTR</strong> (additions or reductions above 0.24 MTR require Admin acceptance).
            </div>
            <button type="submit" className="btn btn-primary" disabled={submitting || !lines.length}>
              {submitting ? 'Submitting...' : evalResult?.approvalRequired ? 'Submit for Approval' : 'Apply Stock Correction'}
            </button>
          </div>
        </div>
      </div>

      {previewImg && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" onMouseDown={() => setPreviewImg('')}>
          <img src={previewImg} alt="Product preview" className="max-h-[85vh] max-w-[90vw] rounded bg-white p-1 shadow-2xl" />
        </div>
      )}
    </form>
  );
}

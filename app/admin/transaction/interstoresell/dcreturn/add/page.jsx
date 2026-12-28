'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import ProductImage from '@/components/ProductImage';
import PurchaseReturnReasonFields from '@/components/PurchaseReturnReasonFields';
import StoreBarcodeEntry from '@/components/StoreBarcodeEntry';
import { useScope } from '@/components/ScopeContext';
import { isCashierRole } from '@/lib/roles';
import { returnReasonError } from '@/lib/purchaseReturnReasons';
import { returnQuantityError } from '@/lib/purchaseReturnItems';

const SCREEN = '/admin/transaction/interstoresell/dcreturn';
const qtyText = (v) => Number(v || 0).toFixed(2).replace(/\.?0+$/, '');

function PointOptions({ points }) {
  return (
    <>
      <option value="">Select stock point</option>
      {points.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </>
  );
}

function AddRdcForm({ scope }) {
  const router = useRouter();
  const { business, location, finYear, perms, user, can } = scope;
  const mayPrint = !isCashierRole(user?.role) || can(SCREEN, 'download');
  const isWarehouse = perms?.capabilities?.interStoreMenuMode === 'warehouse_group';

  const [stockPoints, setStockPoints] = useState([]);
  const [stockPoint, setStockPoint] = useState('');
  const [dcDate, setDcDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [narration, setNarration] = useState('');
  const [barcode, setBarcode] = useState('');
  const [rows, setRows] = useState([]);
  const [destPoints, setDestPoints] = useState({});

  const [picker, setPicker] = useState(false);
  const [scanChoices, setScanChoices] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [results, setResults] = useState({ rows: [], totalPages: 1 });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const scanRequest = useRef(0);
  const dispatchRequest = useRef(null);

  const lookup = useCallback(async (params, signal) => {
    const query = new URLSearchParams({ mode: 'barcodes', business, location, stockPoint, ...params });
    const response = await fetch('/api/is-dc-return?' + query, { cache: 'no-store', signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not load returnable stock.');
    return result;
  }, [business, location, stockPoint]);

  useEffect(() => {
    const controller = new AbortController();
    lookup({ metadataOnly: '1' }, controller.signal)
      .then((res) => {
        setStockPoints(res.stockPoints || []);
        if (!stockPoint && res.stockPointId) setStockPoint(res.stockPointId);
      })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [lookup, stockPoint]);

  useEffect(() => {
    if (!picker || scanChoices) return undefined;
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      lookup({ search, page: String(page) }, controller.signal)
        .then(setResults)
        .catch((err) => { if (!controller.signal.aborted) setError(err.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [lookup, picker, scanChoices, search, page]);

  // Group selected lines by destination supplying Warehouse
  const destGroups = useMemo(() => {
    const map = new Map();
    for (const row of rows) {
      const k = `${row.toBusinessId}|${row.toLocationId}`;
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          toBusinessId: row.toBusinessId,
          toBusinessName: row.toBusinessName || '',
          toLocationId: row.toLocationId,
          toLocationName: row.toLocationName || '',
          toStockPoints: row.toStockPoints || [],
          defaultToStockPointId: row.defaultToStockPointId || '',
        });
      }
    }
    return [...map.values()];
  }, [rows]);

  const totals = useMemo(() => {
    let pcs = 0;
    let mtr = 0;
    for (const r of rows) {
      const q = Number(r.qty) || 0;
      if (r.uomType === 'MTR') mtr += q;
      else pcs += q;
    }
    return {
      pcs: Math.round(pcs * 100) / 100,
      mtr: Math.round(mtr * 100) / 100,
      count: rows.length,
    };
  }, [rows]);

  function resetStockPoint(value) {
    scanRequest.current++;
    setStockPoint(value);
    setRows([]);
    setDestPoints({});
    setError('');
  }

  function add(row) {
    setRows((cur) => (
      cur.some((item) => item.key === row.key)
        ? cur
        : [...cur, { ...row, qty: row.uomType === 'MTR' ? row.returnableQty : 1, returnReason: '', otherReturnReason: '', remarks: '' }]
    ));
    setError('');
  }

  function patchRow(key, patch) {
    setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  async function scan() {
    if (!barcode.trim() || !stockPoint || busy) return;
    const token = ++scanRequest.current;
    setError('');
    try {
      const data = await lookup({ barcode: barcode.trim() });
      if (token !== scanRequest.current) return;
      if (!data.rows?.length) {
        throw new Error('No eligible received stock found for this barcode at the selected stock point.');
      }
      if (data.rows.length === 1) add(data.rows[0]);
      else { setScanChoices(data.rows); setPicker(true); }
      setBarcode('');
    } catch (err) {
      if (token === scanRequest.current) setError(err.message);
    }
  }

  async function submit(andPrint = false) {
    if (busy) return;
    if (!rows.length || !dcDate) {
      setError('Select at least one barcode item and an RDC date.');
      return;
    }
    for (const row of rows) {
      const prob = returnQuantityError(row, row.qty) || returnReasonError(row);
      if (prob) {
        setError(`${row.barcodeNo}: ${prob}`);
        return;
      }
      const dKey = `${row.toBusinessId}|${row.toLocationId}`;
      const targetSp = destPoints[dKey] || row.defaultToStockPointId;
      if (!targetSp) {
        setError(`Select the destination Warehouse stock point for ${row.toLocationName || row.barcodeNo}.`);
        return;
      }
    }

    setBusy(true);
    setError('');
    const items = rows.map((r) => ({
      key: r.key,
      barcodeNo: r.barcodeNo,
      qty: Number(r.qty),
      toStockPointId: destPoints[`${r.toBusinessId}|${r.toLocationId}`] || r.defaultToStockPointId,
      returnReason: r.returnReason,
      otherReturnReason: r.otherReturnReason || '',
      remarks: r.remarks || '',
    }));
    const payload = { stockPointId: stockPoint, dcDate, narration, items };
    const fp = JSON.stringify(payload);
    if (dispatchRequest.current?.fp !== fp) {
      dispatchRequest.current = { requestId: crypto.randomUUID(), fp };
    }

    try {
      const res = await fetch('/api/is-dc-return', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business,
          location,
          finYear,
          data: { ...payload, requestId: dispatchRequest.current.requestId },
        }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || 'Could not dispatch Return Delivery Challan.');
      const targetId = result.id || result.rdcs?.[0]?.id;
      router.push(andPrint && mayPrint ? `${SCREEN}/${targetId}?print=1` : `${SCREEN}/${targetId}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  if (isWarehouse) {
    return (
      <div className="card p-6">
        <div className="flash flash-err">
          DC Return (RDC) creation is available only for non-Warehouse branches. Switch to HSR, OM SHREE FABS, or SUVARNA FABRICS in the top bar.
        </div>
      </div>
    );
  }

  const fromBusinessName = scope.businesses.find((o) => o.value === business)?.label || '';
  const fromLocationName = scope.locations.find((o) => o.value === location)?.label || '';
  const showPicker = scanChoices || results.rows || [];
  const closePicker = () => { setPicker(false); setScanChoices(null); };

  return (
    <div className="card">
      <div className="card-head">
        <span className="card-title">ADD RETURN DELIVERY CHALLAN</span>
        <span className="flex-1" />
        <Link className="btn btn-ghost" href={SCREEN}><Icon name="back" size={14} /> Back</Link>
      </div>

      <div className="card-body space-y-4">
        {error && <div className="flash flash-err" role="alert">{error}</div>}

        <div className="form-grid-4">
          <label>
            <span className="f-label">From Business</span>
            <input className="f-input" value={fromBusinessName} readOnly />
          </label>
          <label>
            <span className="f-label">From Location</span>
            <input className="f-input" value={fromLocationName} readOnly />
          </label>
          <label>
            <span className="f-label">From Stock Point *</span>
            <select
              className="f-input"
              value={stockPoint}
              disabled={busy}
              onChange={(e) => resetStockPoint(e.target.value)}
            >
              <PointOptions points={stockPoints} />
            </select>
          </label>
          <label>
            <span className="f-label">Return Date *</span>
            <input
              type="date"
              className="f-input"
              value={dcDate}
              disabled={busy}
              onChange={(e) => setDcDate(e.target.value)}
            />
          </label>
        </div>

        {/* Auto-resolved destination Warehouse(s) */}
        {destGroups.length > 0 && (
          <div className="space-y-2">
            {destGroups.map((g) => (
              <div key={g.key} className="rounded border border-line bg-surface-2/40 p-3">
                <div className="form-grid-4">
                  <label>
                    <span className="f-label">To Business</span>
                    <input className="f-input" value={g.toBusinessName} readOnly />
                  </label>
                  <label>
                    <span className="f-label">To Location (Warehouse)</span>
                    <input className="f-input" value={g.toLocationName} readOnly />
                  </label>
                  <label>
                    <span className="f-label">To Stock Point *</span>
                    <select
                      className="f-input"
                      value={destPoints[g.key] || g.defaultToStockPointId}
                      disabled={busy}
                      onChange={(e) => setDestPoints((cur) => ({ ...cur, [g.key]: e.target.value }))}
                    >
                      <PointOptions points={g.toStockPoints} />
                    </select>
                  </label>
                  <label>
                    <span className="f-label">Narration / Overall Notes</span>
                    <input
                      className="f-input"
                      value={narration}
                      disabled={busy}
                      onChange={(e) => setNarration(e.target.value)}
                      placeholder="Optional dispatch notes..."
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}

        <StoreBarcodeEntry barcode={barcode} onChange={setBarcode} onScan={scan} disabled={!stockPoint || busy}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!stockPoint || busy}
            onClick={() => {
              setSearch('');
              setPage(1);
              setScanChoices(null);
              setResults({ rows: [], totalPages: 1 });
              setPicker(true);
            }}
          >
            Select Items
          </button>
        </StoreBarcodeEntry>

        {/* Clean DC-style selected items table (no financial rate/GST columns) */}
        <div className="overflow-x-auto">
          <table className="dt dt-nowrap-head min-w-[1250px]">
            <thead>
              <tr>
                <th>Action</th>
                <th>SL No.</th>
                <th>Image</th>
                <th>Barcode</th>
                <th>Item Code</th>
                <th>Item Description</th>
                <th>HSN</th>
                <th>UOM</th>
                <th>Available Qty</th>
                <th>Return Qty</th>
                <th>Reason for Return *</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {!rows.length && (
                <tr>
                  <td colSpan={12} className="dt-empty">
                    Scan a barcode or click Select Items to add eligible return stock.
                  </td>
                </tr>
              )}
              {rows.map((row, idx) => (
                <tr key={row.key}>
                  <td>
                    <button
                      type="button"
                      className="act-btn act-red"
                      disabled={busy}
                      aria-label={`Remove ${row.barcodeNo}`}
                      onClick={() => setRows((cur) => cur.filter((i) => i.key !== row.key))}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </td>
                  <td>{idx + 1}</td>
                  <td>
                    {row.image ? <ProductImage src={row.image} alt={row.description || row.itemCode} size={28} /> : '—'}
                  </td>
                  <td className="font-semibold">
                    <div>{row.barcodeNo}</div>
                    <div className="text-[10.5px] font-normal text-inkmuted">
                      DC: {row.originalDcNo || '—'} · PI: {row.purchaseInvoiceNo || '—'}
                    </div>
                  </td>
                  <td>{row.itemCode}</td>
                  <td className="max-w-[240px] whitespace-normal">
                    <div>{row.description}</div>
                    {row.supplierRef && (
                      <div className="text-[10.5px] text-inkmuted">Ref: {row.supplierRef}</div>
                    )}
                  </td>
                  <td>{row.hsn}</td>
                  <td>{row.uom}</td>
                  <td>{qtyText(row.returnableQty)}</td>
                  <td>
                    <input
                      type="number"
                      className="f-input w-24"
                      aria-label={`Return quantity for ${row.barcodeNo}`}
                      min={row.uomType === 'MTR' ? '0.01' : '1'}
                      step={row.uomType === 'MTR' ? '0.01' : '1'}
                      max={row.returnableQty}
                      value={row.qty}
                      readOnly={row.uniquePc || busy}
                      onChange={(e) => patchRow(row.key, { qty: e.target.value })}
                    />
                  </td>
                  <td>
                    <PurchaseReturnReasonFields
                      item={row}
                      barcode={row.barcodeNo}
                      disabled={busy}
                      onChange={(patch) => patchRow(row.key, patch)}
                    />
                  </td>
                  <td>
                    <textarea
                      className="f-input min-w-44"
                      rows={2}
                      disabled={busy}
                      aria-label={`Remarks for ${row.barcodeNo}`}
                      value={row.remarks}
                      onChange={(e) => patchRow(row.key, { remarks: e.target.value })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <div className="flex flex-wrap gap-4 text-sm font-semibold">
            <span>Total Barcodes: {totals.count}</span>
            <span>Total PC: {totals.pcs}</span>
            <span>Total MTR: {qtyText(totals.mtr)}</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy || !rows.length}
              onClick={() => submit(false)}
            >
              {busy ? 'Submitting…' : 'Submit'}
            </button>
            {mayPrint && <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !rows.length}
              onClick={() => submit(true)}
            >
              <Icon name="file" size={14} /> {busy ? 'Submitting…' : 'Submit & Print'}
            </button>}
          </div>
        </div>
      </div>

      {/* Reuses exact Select Return Items modal layout with image thumbnail */}
      <Modal
        open={picker}
        title={scanChoices ? 'Select Original Purchase Receipt' : 'Select Return Items'}
        size="lg"
        onClose={closePicker}
        footer={<button type="button" className="btn btn-primary" onClick={closePicker}>Done</button>}
      >
        {!scanChoices && (
          <input
            className="f-input mb-3"
            placeholder="Search barcode, item code or description"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
        )}
        {error && <div className="flash flash-err mb-2">{error}</div>}
        {loading && !scanChoices ? (
          <p className="py-4 text-sm text-inkmuted">Loading eligible stock…</p>
        ) : (
          <div className="max-h-[50vh] overflow-auto">
            <table className="dt dt-nowrap-head">
              <thead>
                <tr>
                  <th>Image</th>
                  <th>Barcode</th>
                  <th>Description</th>
                  <th>Original DC No.</th>
                  <th>Purchase Invoice No.</th>
                  <th>Returnable Qty</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {showPicker.map((row) => {
                  const added = rows.some((i) => i.key === row.key);
                  return (
                    <tr key={row.key}>
                      <td>
                        {row.image ? <ProductImage src={row.image} alt={row.description} size={28} /> : '—'}
                      </td>
                      <td className="font-semibold">{row.barcodeNo}</td>
                      <td>
                        <div>{row.description}</div>
                        {row.supplierRef && <div className="text-[10.5px] text-inkmuted">Ref: {row.supplierRef}</div>}
                      </td>
                      <td>{row.originalDcNo}</td>
                      <td>{row.purchaseInvoiceNo}</td>
                      <td>{qtyText(row.returnableQty)} {row.uom}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={added}
                          onClick={() => { add(row); if (scanChoices) closePicker(); }}
                        >
                          {added ? 'Added' : 'Add'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!showPicker.length && (
                  <tr><td colSpan={7} className="dt-empty">No eligible return stock found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        {!scanChoices && results.totalPages > 1 && (
          <div className="mt-3 flex items-center justify-end gap-2">
            <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span className="text-xs">{page} / {results.totalPages}</span>
            <button type="button" className="btn btn-sm" disabled={page >= results.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function AddDcReturnPage() {
  const scope = useScope();
  if (!scope.businessReady || !scope.locationReady) return <p className="p-4 text-sm">Loading branch…</p>;
  if (!scope.business || !scope.location) return <p className="p-4 text-sm">Select the returning business and location in the top bar.</p>;
  return <AddRdcForm key={JSON.stringify([scope.business, scope.location, scope.finYear])} scope={scope} />;
}

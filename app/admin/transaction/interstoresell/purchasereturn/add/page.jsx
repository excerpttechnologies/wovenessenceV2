'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';
import ProductImage from '@/components/ProductImage';
import PurchaseReturnReasonFields from '@/components/PurchaseReturnReasonFields';
import StoreBarcodeEntry from '@/components/StoreBarcodeEntry';
import { useScope } from '@/components/ScopeContext';
import { returnReasonError, savedReturnReason } from '@/lib/purchaseReturnReasons';
import { purchaseReturnGroupKey, returnQuantityError } from '@/lib/purchaseReturnItems';
import { quantityByUom } from '@/lib/storeInvoiceDisplay';

const screen = '/admin/transaction/interstoresell/purchasereturn';
const challanScreen = '/admin/transaction/interstoresell/deliverychallan';
const qtyText = (value) => Number(value || 0).toFixed(2).replace(/\.?0+$/, '');
const money = (value) => value == null ? '—' : Number(value).toFixed(2);

function PointOptions({ points }) {
  return <><option value="">Select stock point</option>{points.map((point) => <option key={point.id} value={point.id}>{point.name}</option>)}</>;
}

function Totals({ rows }) {
  return quantityByUom(rows).map(({ uom, qty }) => <span className="mr-3" key={uom}>{qtyText(qty)} {uom}</span>);
}

function PurchaseReturnForm({ scope }) {
  const { business, location, finYear } = scope;
  const [stockPoints, setStockPoints] = useState([]);
  const [stockPoint, setStockPoint] = useState('');
  const [returnChallans, setReturnChallans] = useState([]);
  const [linked, setLinked] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [barcode, setBarcode] = useState('');
  const [rows, setRows] = useState([]);
  const [destinations, setDestinations] = useState({});
  const [picker, setPicker] = useState(false);
  const [scanChoices, setScanChoices] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [results, setResults] = useState({ rows: [], totalPages: 1 });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');
  const scanRequest = useRef(0);
  const dispatchRequest = useRef(null);
  const locked = Boolean(saved || busy);
  const groups = new Map();
  for (const row of rows) {
    const key = purchaseReturnGroupKey(row);
    const group = groups.get(key) || { row, items: [] };
    group.items.push(row);
    groups.set(key, group);
  }

  const lookup = useCallback(async (params, signal) => {
    const query = new URLSearchParams({ mode: 'barcodes', business, location, stockPoint, ...params });
    const response = await fetch('/api/is-purchase-return?' + query, { cache: 'no-store', signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not load returnable stock.');
    return result;
  }, [business, location, stockPoint]);

  useEffect(() => {
    const controller = new AbortController();
    lookup({ metadataOnly: '1' }, controller.signal).then((result) => {
      setStockPoints(result.stockPoints);
      setReturnChallans(result.returnChallans);
      if (!stockPoint && result.stockPointId) setStockPoint(result.stockPointId);
    }).catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [lookup, stockPoint]);

  useEffect(() => {
    if (!picker || scanChoices) return undefined;
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      lookup({ search, page: String(page) }, controller.signal).then(setResults)
        .catch((err) => { if (!controller.signal.aborted) setError(err.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [lookup, picker, scanChoices, search, page]);

  function resetStockPoint(value) {
    scanRequest.current++;
    setStockPoint(value);
    setRows([]);
    setLinked('');
    setDestinations({});
    setError('');
  }

  function add(row) {
    setRows((current) => current.some((item) => item.key === row.key)
      ? current : [...current, { ...row, qty: row.uomType === 'MTR' ? row.returnableQty : 1, returnReason: '', remarks: '' }]);
    setError('');
  }

  function patchRow(key, patch) {
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...patch } : row));
  }

  async function scan() {
    if (!barcode.trim() || !stockPoint || linked || locked) return;
    const token = ++scanRequest.current;
    setError('');
    try {
      const data = await lookup({ barcode: barcode.trim() });
      if (token !== scanRequest.current) return;
      if (!data.rows.length) throw new Error('No eligible received stock found for this barcode at the selected stock point.');
      if (data.rows.length === 1) add(data.rows[0]);
      else { setScanChoices(data.rows); setPicker(true); }
      setBarcode('');
    } catch (err) {
      if (token === scanRequest.current) setError(err.message);
    }
  }

  async function linkChallan(value) {
    const token = ++scanRequest.current;
    setError('');
    if (!value) { setLinked(''); setRows([]); setDestinations({}); return; }
    try {
      const result = await lookup({ returnDcId: value });
      if (token !== scanRequest.current) return;
      const doc = result.linkedDc;
      const selected = doc.items.map((line) => {
        const matches = result.rows.filter((row) => row.barcodeNo === line.barcodeNo);
        if (matches.length !== 1 || returnQuantityError(matches[0], line.qty)) {
          throw new Error('The Return DC does not resolve to eligible stock for ' + line.barcodeNo + '.');
        }
        return { ...matches[0], qty: line.qty, ...savedReturnReason(line, doc.reason), remarks: line.remarks || '' };
      });
      setRows(selected);
      setDestinations(Object.fromEntries(selected.map((row) => [purchaseReturnGroupKey(row), doc.toStockPointId])));
      setLinked(value);
    } catch (err) { if (token === scanRequest.current) setError(err.message); }
  }

  function review() {
    if (!rows.length || !date) { setError('Select at least one barcode and a return date.'); return; }
    for (const row of rows) {
      const problem = returnQuantityError(row, row.qty) || returnReasonError(row);
      if (problem) { setError(row.barcodeNo + ': ' + problem); return; }
      if (!(destinations[purchaseReturnGroupKey(row)] || row.defaultToStockPointId)) {
        setError('Select the original destination stock point for ' + row.barcodeNo + '.'); return;
      }
    }
    setError('');
    setConfirm(true);
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setError('');
    const items = rows.map((row) => ({
      key: row.key, barcodeNo: row.barcodeNo, qty: Number(row.qty),
      toStockPointId: destinations[purchaseReturnGroupKey(row)] || row.defaultToStockPointId,
      returnReason: row.returnReason, otherReturnReason: row.otherReturnReason, remarks: row.remarks,
    }));
    const data = { stockPointId: stockPoint, returnDate: date, returnDeliveryChallanId: linked || null, items };
    const fingerprint = JSON.stringify(data);
    if (dispatchRequest.current?.fingerprint !== fingerprint) dispatchRequest.current = { requestId: crypto.randomUUID(), fingerprint };
    try {
      const response = await fetch('/api/is-purchase-return', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business, location, finYear, data: { ...data, requestId: dispatchRequest.current.requestId } }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save Purchase Return.');
      setSaved(result.returns);
      setConfirm(false);
    } catch (err) {
      setError(err.message);
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }

  const fromBusinessName = scope.businesses.find((option) => option.value === business)?.label || '';
  const fromLocationName = scope.locations.find((option) => option.value === location)?.label || '';
  const canEnter = stockPoint && !linked && !locked;
  const showPicker = scanChoices || results.rows;
  function closePicker() { setPicker(false); setScanChoices(null); }

  return (
    <div className="card">
      <div className="card-head"><span className="card-title">Add Interstore Purchase Return</span><span className="flex-1" />
        <Link className="btn btn-ghost" href={screen}><Icon name="back" size={14} /> Back</Link>
      </div>
      <div className="card-body space-y-4">
        {error && <div className="flash flash-err" role="alert">{error}</div>}
        {saved && <div className="flash flash-ok">
          <div>Purchase Returns dispatched and awaiting receipt.</div>
          {saved.map((doc) => <div key={doc.id} className="flex flex-wrap gap-3">
            <Link className="underline" href={screen + '/' + doc.id}>{doc.returnNo}</Link>
            <Link className="underline" href={challanScreen + '/' + doc.dcId}>{doc.dcNo}</Link>
          </div>)}
        </div>}
        <div className="form-grid-4">
          <label><span className="f-label">From Business</span><input className="f-input" value={fromBusinessName} readOnly /></label>
          <label><span className="f-label">From Location</span><input className="f-input" value={fromLocationName} readOnly /></label>
          <label><span className="f-label">From Stock Point *</span><select className="f-input" value={stockPoint}
            disabled={locked} onChange={(event) => resetStockPoint(event.target.value)}><PointOptions points={stockPoints} /></select></label>
          <label><span className="f-label">Return Date *</span><input type="date" className="f-input" value={date}
            disabled={locked} onChange={(event) => setDate(event.target.value)} /></label>
          {returnChallans.length > 0 && <label><span className="f-label">Existing Return DC (optional)</span>
            <select className="f-input" value={linked} disabled={locked} onChange={(event) => linkChallan(event.target.value)}>
              <option value="">Create Return DC at dispatch</option>
              {returnChallans.map((doc) => <option key={doc.id} value={doc.id}>{doc.dcNo}</option>)}
            </select>
          </label>}
        </div>
        <StoreBarcodeEntry barcode={barcode} onChange={setBarcode} onScan={scan} disabled={!canEnter}>
          <button type="button" className="btn btn-primary" disabled={!canEnter}
            onClick={() => { setSearch(''); setPage(1); setScanChoices(null); setResults({ rows: [], totalPages: 1 }); setPicker(true); }}>
            Select Items
          </button>
        </StoreBarcodeEntry>
        {[...groups].map(([key, { row }]) => (
          <div key={key} className="rounded border border-line p-3">
            <div className="mb-2 text-xs font-semibold">{row.purchaseInvoiceNo} · {row.originalDcNo}</div>
            <div className="form-grid-4">
              <label><span className="f-label">To Business</span><input className="f-input" value={row.toBusinessName || ''} readOnly /></label>
              <label><span className="f-label">To Location</span><input className="f-input" value={row.toLocationName || ''} readOnly /></label>
              <label><span className="f-label">To Stock Point *</span><select className="f-input"
                value={destinations[key] || row.defaultToStockPointId} disabled={Boolean(linked) || locked}
                onChange={(event) => setDestinations((current) => ({ ...current, [key]: event.target.value }))}>
                <PointOptions points={row.toStockPoints} />
              </select></label>
            </div>
          </div>
        ))}
        <div className="overflow-x-auto">
          <table className="dt dt-nowrap-head min-w-[1670px]">
            <thead><tr>{['Action', 'SL No.', 'Image', 'Barcode', 'Item Code', 'Description', 'Original DC No.', 'Purchase Invoice No.',
              'HSN', 'UOM', 'Purchase Rate', 'GST %', 'Purchased Qty', 'Already Returned', 'Available Stock', 'Returnable Qty',
              'Return Qty', 'Reason for Return *', 'Remarks'].map((label) => <th key={label}>{label}</th>)}</tr></thead>
            <tbody>
              {!rows.length && <tr><td colSpan={19} className="dt-empty">Scan a barcode or select items from this stock point.</td></tr>}
              {rows.map((row, index) => (
                <tr key={row.key}>
                  <td><button type="button" className="act-btn act-red" aria-label={'Remove ' + row.barcodeNo} disabled={Boolean(linked) || locked}
                    onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}><Icon name="trash" size={14} /></button></td>
                  <td>{index + 1}</td><td>{row.image && <ProductImage src={row.image} alt={row.description || row.itemCode} size={28} />}</td>
                  <td className="font-semibold">{row.barcodeNo}</td><td>{row.itemCode}</td><td>{row.description}</td>
                  <td>{row.originalDcNo}</td><td>{row.purchaseInvoiceNo}</td><td>{row.hsn}</td><td>{row.uom}</td>
                  <td className="text-right">{money(row.unitRate)}</td><td className="text-right">{row.gstPct}%</td>
                  <td>{qtyText(row.purchasedQty)}</td><td>{qtyText(row.alreadyReturnedQty)}</td>
                  <td>{qtyText(row.availableStockQty)}</td><td>{qtyText(row.returnableQty)}</td>
                  <td><input className="f-input w-24" aria-label={'Return quantity for ' + row.barcodeNo} type="number"
                    min={row.uomType === 'MTR' ? '0.01' : '1'} step={row.uomType === 'MTR' ? '0.01' : '1'}
                    max={row.returnableQty} value={row.qty} readOnly={Boolean(linked) || row.uniquePc || locked}
                    onChange={(event) => patchRow(row.key, { qty: event.target.value })} /></td>
                  <td><PurchaseReturnReasonFields item={row} barcode={row.barcodeNo} disabled={locked} onChange={(patch) => patchRow(row.key, patch)} /></td>
                  <td><textarea className="f-input min-w-48" rows={2} aria-label={'Remarks for ' + row.barcodeNo} value={row.remarks}
                    disabled={locked} onChange={(event) => patchRow(row.key, { remarks: event.target.value })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold">Total Return Quantity <Totals rows={rows} />{!rows.length && '0'}</div>
          <button type="button" className="btn btn-primary" disabled={locked || !rows.length} onClick={review}>Save Purchase Return</button>
        </div>
      </div>

      <Modal open={picker} title={scanChoices ? 'Select Original Purchase Receipt' : 'Select Return Items'} size="lg" onClose={closePicker}
        footer={<button type="button" className="btn btn-primary" onClick={closePicker}>Done</button>}>
        {!scanChoices && <input className="f-input mb-3" placeholder="Search barcode, item code or description" value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1); }} />}
        {error && <div className="flash flash-err">{error}</div>}
        {loading && !scanChoices ? <p>Loading eligible stock…</p> : <div className="max-h-[50vh] overflow-auto"><table className="dt dt-nowrap-head">
          <thead><tr><th>Barcode</th><th>Description</th><th>Original DC No.</th><th>Purchase Invoice No.</th><th>Returnable Qty</th><th /></tr></thead>
          <tbody>{showPicker.map((row) => {
            const added = rows.some((item) => item.key === row.key);
            return <tr key={row.key}><td>{row.barcodeNo}</td><td>{row.description}</td><td>{row.originalDcNo}</td>
              <td>{row.purchaseInvoiceNo}</td><td>{qtyText(row.returnableQty)} {row.uom}</td>
              <td><button type="button" className="btn btn-sm" disabled={added}
                onClick={() => { add(row); if (scanChoices) closePicker(); }}>{added ? 'Added' : 'Add'}</button></td>
            </tr>;
          })}{!showPicker.length && <tr><td colSpan={6} className="dt-empty">No eligible stock found.</td></tr>}</tbody>
        </table></div>}
        {!scanChoices && results.totalPages > 1 && <div className="mt-3 flex items-center justify-end gap-2">
          <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>{page} / {results.totalPages}</span>
          <button type="button" className="btn btn-sm" disabled={page >= results.totalPages} onClick={() => setPage(page + 1)}>Next</button>
        </div>}
      </Modal>

      <Modal open={confirm} title="Confirm Purchase Return Dispatch" onClose={() => { if (!busy) setConfirm(false); }} closeOnBackdrop={!busy}
        footer={<button type="button" className="btn btn-primary" disabled={busy} onClick={save}>{busy ? 'Dispatching…' : 'Confirm Dispatch'}</button>}>
        <p className="mb-2">{groups.size} Purchase Return {groups.size === 1 ? 'document' : 'documents'} will be dispatched.</p>
        {[...groups].map(([key, { row, items }]) => <div className="border-t border-line py-2" key={key}>
          <strong>{row.purchaseInvoiceNo} · {row.originalDcNo}</strong>
          <div>{[row.toBusinessName, row.toLocationName, row.toStockPoints.find(
            (point) => point.id === (destinations[key] || row.defaultToStockPointId))?.name].filter(Boolean).join(' · ')}</div>
          <Totals rows={items} />
        </div>)}
      </Modal>
    </div>
  );
}

export default function AddInterStorePurchaseReturnPage() {
  const scope = useScope();
  if (!scope.businessReady || !scope.locationReady) return <p>Loading branch…</p>;
  if (!scope.business || !scope.location) return <p>Select the receiving business and location in the top bar.</p>;
  return <PurchaseReturnForm key={JSON.stringify([scope.business, scope.location, scope.finYear])} scope={scope} />;
}

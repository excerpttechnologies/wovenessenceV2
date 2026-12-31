'use client';

import { use, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import ProductImage from '@/components/ProductImage';
import { num, r2 } from '@/lib/storeSell';
import { uomBucketOf, uomTypeOf } from '@/lib/barcodeUnits';

/* Inter Store Sell > Delivery Challan > Edit

   Lines are editable while the challan is still invoice-stage and unbilled:
   barcodes can be scanned in, removed and re-quantified. Once a Sales
   Invoice claims it (or the destination receives it) everything locks -
   the API enforces the same rule, this page only mirrors it. Stock never
   moves here; it moves when the Sales Invoice posts. */

const money = (v) => Number(v || 0).toFixed(2);
const qtyText = (v) => String(Math.round((Number(v) || 0) * 100) / 100);
const day = (v) => (v ? new Date(v).toLocaleDateString('en-GB') : '-');

export default function StoreDeliveryChallanEditPage({ params }) {
  const { id } = use(params);
  const router = useRouter();

  const [doc, setDoc] = useState(null);
  const [lines, setLines] = useState([]);
  const [remarks, setRemarks] = useState('');
  const [stockPointId, setStockPointId] = useState('');
  const [stockPoints, setStockPoints] = useState([]);
  const [flash, setFlash] = useState(null);
  const [busy, setBusy] = useState(false);
  const [barcode, setBarcode] = useState('');
  const [scanBusy, setScanBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);   // index pending removal

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const r = await fetch('/api/is-delivery-challan/' + id, { cache: 'no-store' });
        const d = await r.json();
        if (off) return;
        if (!r.ok || !d.doc) { setFlash({ type: 'err', msg: d.error || 'Challan not found.' }); return; }

        setDoc(d.doc);
        setLines((d.doc.items || []).map((l) => ({ ...l, qty: num(l.qty) })));
        setRemarks(d.doc.remarks || '');
        setStockPointId(d.doc.stockPointId ? String(d.doc.stockPointId) : '');

        if (d.doc.businessId) {
          const or = await fetch(
            '/api/options?ref=stockpoint&business=' + d.doc.businessId + '&location=' + d.doc.locationId,
            { cache: 'no-store' }
          );
          if (or.ok && !off) {
            setStockPoints(((await or.json()).options || []).map((o) => [String(o.value), o.label]));
          }
        }
      } catch {
        if (!off) setFlash({ type: 'err', msg: 'Could not reach the server.' });
      }
    })();
    return () => { off = true; };
  }, [id]);

  /* -------------------------------------------------------- barcode --- */

  async function scan() {
    const code = barcode.trim();
    if (!code || !doc || scanBusy) return;
    if (lines.some((l) => String(l.barcodeNo).toLowerCase() === code.toLowerCase())) {
      setFlash({ type: 'err', msg: 'That barcode is already on the challan.' });
      return;
    }
    setScanBusy(true);
    setFlash(null);
    try {
      const qs = new URLSearchParams({
        business: doc.businessId, location: doc.locationId,
        stockPoint: stockPointId || doc.stockPointId || '', barcode: code, dcId: doc._id,
      });
      const r = await fetch('/api/is-delivery-challan/item-lookup?' + qs, { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok) { setFlash({ type: 'err', msg: d.error || 'Lookup failed.' }); return; }
      if (!d.found) { setFlash({ type: 'err', msg: 'No stock for barcode ' + code + ' at this store.' }); return; }

      /* MTR barcodes default to the FULL closing quantity, editable after;
         everything else starts at 1 - identical to the Add screen. */
      const isMeter = String(d.found.uomType || '').toUpperCase() === 'MTR'
        || uomTypeOf(d.found.uom || '') === 'MTR';
      const line = {
        lineId: '',
        barcodeNo: d.found.barcodeNo,
        itemCode: d.found.itemCode,
        itemName: d.found.itemName,
        hsn: d.found.hsn,
        uom: d.found.uom,
        uomType: d.found.uomType || '',
        qty: isMeter ? num(d.found.availableQty) : 1,
        maxQty: d.found.availableQty,
        unitRate: d.found.unitRate,
        printDescription: d.found.printDescription || '',
        image: d.found.image || '',
        discountPct: 0,
        roffDiscount: 0,
        gstPct: 0,
        remarks: '',
      };
      /* newest scan on top */
      setLines((cur) => [line, ...cur]);
      setBarcode('');
    } catch {
      setFlash({ type: 'err', msg: 'Could not reach the server.' });
    } finally {
      setScanBusy(false);
    }
  }

  const setLine = (i, key, value) => setLines((cur) => cur.map((l, n) => (
    n === i ? { ...l, [key]: value } : l
  )));

  const removeLine = (i) => setLines((cur) => cur.filter((_, n) => n !== i));

  const qtyByUom = useMemo(() => {
    const map = new Map();
    for (const l of lines) {
      const key = uomBucketOf(l);
      map.set(key, r2((map.get(key) || 0) + num(l.qty)));
    }
    const rank = (k) => (k === 'PCS' ? 0 : k === 'MTR' ? 1 : 2);
    return [...map.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
  }, [lines]);

  async function save() {
    if (busy) return;
    setBusy(true);
    setFlash(null);
    try {
      const r = await fetch('/api/is-delivery-challan/' + id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            remarks,
            stockPointId,
            /* the line list is only sent while it is actually editable - a
               legacy dispatched challan keeps its header-only save */
            ...(linesEditable ? {
              items: lines.map((l) => ({
                lineId: l.lineId || '',
                barcodeNo: l.barcodeNo,
                qty: num(l.qty),
                remarks: l.remarks || '',
              })),
            } : {}),
          },
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        const first = d.errors ? Object.values(d.errors)[0] : null;
        setFlash({ type: 'err', msg: first || d.error || 'Could not save.' });
        return;
      }
      router.push('/admin/transaction/interstoresell/deliverychallan');
    } catch {
      setFlash({ type: 'err', msg: 'Could not reach the server.' });
    } finally {
      setBusy(false);
    }
  }

  if (!doc) {
    return (
      <div className="card p-4">
        {flash ? <div className="flash flash-err">{flash.msg}</div> : 'Loading...'}
      </div>
    );
  }

  const locked = Boolean(doc.receivedAt || doc.salesInvoiceId || doc.status === 'cancelled' || doc.status === 'invoiced');
  /* barcode lines may change only on an invoice-stage challan that is still
     completely unbilled - a dispatched/received one already has stockMoves
     written against its lines, and a partially invoiced one has billedQty
     claimed by a Sales Invoice */
  const linesEditable = !locked && doc.postingStage === 'invoice' && doc.status === 'pending_invoice';

  return (
    <div className="card">
      <div className="card-head">
        <span className="card-title">Edit Delivery Challan {doc.dcNo || ''}</span>
        {doc.reservationStatus && <span className={'pill pill-' + (doc.status === 'invoiced' ? 'green' : 'amber')}>
          {doc.reservationStatus}
        </span>}
        <span className="flex-1" />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => router.push('/admin/transaction/interstoresell/deliverychallan')}
        >
          <Icon name="back" size={14} /> Back
        </button>
      </div>

      <div className="card-body space-y-4">
        {flash && <div className="flash flash-err">{flash.msg}</div>}

        {locked && (
          <div className="flash flash-err">
            {doc.status === 'cancelled' ? 'This challan is cancelled.'
              : doc.salesInvoiceId || doc.status === 'invoiced'
                ? 'This Delivery Challan has already been invoiced. Barcode items cannot be modified.'
                : 'The destination store has received this challan - it can no longer be edited.'}
          </div>
        )}
        {!locked && !linesEditable && doc.status !== 'pending_invoice' && (
          <div className="flash flash-err">This Delivery Challan has already been invoiced. Barcode items cannot be modified.</div>
        )}
        {!locked && !linesEditable && doc.status === 'pending_invoice' && (
          <div className="flash flash-err">Barcode items on this challan can no longer be edited.</div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="field-label">DC No</span>
            <input className="f-input" readOnly value={doc.dcNo || ''} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="field-label">DC Date</span>
            <input className="f-input" readOnly value={day(doc.dcDate)} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="field-label">Destination Store</span>
            <input className="f-input" readOnly value={doc.toLocationName || ''} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="field-label">Stock Point</span>
            <select
              className="f-input"
              disabled={locked}
              value={stockPointId}
              onChange={(e) => setStockPointId(e.target.value)}
            >
              <option value="">Select...</option>
              {stockPoints.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 md:col-span-2">
            <span className="field-label">Remarks</span>
            <input
              className="f-input"
              disabled={locked}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </label>
        </div>

        {linesEditable && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-[260px] flex-1 flex-col gap-1">
              <span className="field-label">Barcode</span>
              <input
                className="f-input"
                placeholder="Enter a barcode or item code"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); scan(); } }}
              />
            </label>
            <button type="button" className="btn btn-dark" disabled={scanBusy} onClick={scan}>
              {scanBusy ? <span className="spin" /> : <Icon name="barcode" size={14} />} Add Item
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="dt dt-nowrap-head">
            <thead>
              <tr>
                <th style={{ width: 44 }}>Sl</th>
                <th style={{ width: 56 }}>Image</th>
                <th style={{ width: 120 }}>Barcode</th>
                <th>Item</th>
                <th style={{ width: 90 }}>HSN</th>
                <th style={{ width: 60 }}>UOM</th>
                <th className="!text-right" style={{ width: 90 }}>Qty</th>
                <th className="!text-right" style={{ width: 105 }}>RSP</th>
                <th style={{ width: 220 }}>Print Description</th>
                <th style={{ width: 180 }}>Narration</th>
                {linesEditable && <th style={{ width: 50 }}>Del</th>}
              </tr>
            </thead>
            <tbody>
              {!lines.length && (
                <tr><td colSpan={linesEditable ? 11 : 10} className="dt-empty">No barcode lines on this challan.</td></tr>
              )}
              {lines.map((l, i) => (
                <tr key={l.lineId || l.barcodeNo || i}>
                  <td className="text-center">{i + 1}</td>
                  <td>
                    {l.image ? <ProductImage src={l.image} alt={l.itemName || l.itemCode} size={28} /> : '-'}
                  </td>
                  <td className="font-mono text-[12px]">{l.barcodeNo || '-'}</td>
                  <td>{l.itemName || l.itemCode || '-'}</td>
                  <td>{l.hsn || '-'}</td>
                  <td>{l.uom || '-'}</td>
                  <td className="!text-right">
                    {linesEditable ? (
                      <>
                        <input
                          className="f-input !w-[80px] !text-right"
                          type="number"
                          min="0"
                          step="0.01"
                          max={l.maxQty ?? undefined}
                          value={l.qty}
                          onChange={(e) => setLine(i, 'qty', e.target.value)}
                        />
                        {l.maxQty !== undefined && (
                          <div className="text-[11px] text-inkmuted">Max: {qtyText(l.maxQty)}</div>
                        )}
                      </>
                    ) : qtyText(l.qty)}
                  </td>
                  <td className="!text-right font-semibold">{money(l.unitRate)}</td>
                  <td className="text-[12px]">{l.printDescription || l.itemName || '-'}</td>
                  <td>
                    {linesEditable ? (
                      <input
                        className="f-input !w-[170px]"
                        type="text"
                        placeholder="Narration"
                        maxLength={200}
                        value={l.remarks || ''}
                        onChange={(e) => setLine(i, 'remarks', e.target.value)}
                      />
                    ) : (l.remarks || '-')}
                  </td>
                  {linesEditable && (
                    <td>
                      <button type="button" className="act-btn act-red" title="Remove" onClick={() => setConfirmDel(i)}>
                        <Icon name="trash" size={12} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
          <button type="button" className="btn btn-primary" disabled={busy || locked || !lines.length} onClick={save}>
            {busy ? <span className="spin" /> : <Icon name="save" size={14} />} Save
          </button>
          <span className="text-[13px] text-inkmuted">
            {lines.length ? (
              <>
                {qtyByUom.map(([uom, qty], i) => (
                  <span key={uom}>{i ? ' | ' : ''}Total {uom}: <span className="font-bold text-ink">{qtyText(qty)}</span></span>
                ))}
                {' | '}Total Lines: <span className="font-bold text-ink">{lines.length}</span>.
              </>
            ) : 'No lines yet.'}
            {' '}Stock moves when the Sales Invoice is posted.
          </span>
        </div>

        <div className="flex gap-2">
          {['pending_invoice', 'partially_invoiced', 'received'].includes(doc.status) && (
            <a className="btn btn-outline" href={'/admin/transaction/interstoresell/salesinvoice/add?dc=' + id}>Generate Sales Invoice</a>
          )}
          {doc.salesInvoiceId && <a className="btn btn-outline" href={'/admin/transaction/interstoresell/salesinvoice/print/' + doc.salesInvoiceId}>View linked Sales Invoice</a>}
          <a className="btn btn-outline" href={'/admin/transaction/interstoresell/deliverychallan/print/' + id}>Print DC</a>
        </div>
      </div>

      {confirmDel !== null && lines[confirmDel] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-5 shadow-pop">
            <p className="text-[14px] font-semibold">Are you sure you want to remove this barcode from the Delivery Challan?</p>
            <p className="mt-1 font-mono text-[12px] text-inkmuted">{lines[confirmDel].barcodeNo}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn btn-outline" onClick={() => setConfirmDel(null)}>Cancel</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => { removeLine(confirmDel); setConfirmDel(null); }}
              >
                Remove Barcode
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

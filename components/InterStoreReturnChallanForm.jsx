'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import { useScope } from '@/components/ScopeContext';

const RETURN_REASONS = [
  'Defective item',
  'Damaged item',
  'Quality issue',
  'Wrong item received',
  'Excess quantity',
  'Other',
];

export default function InterStoreReturnChallanForm() {
  const router = useRouter();
  const { business, location, finYear } = useScope();

  const [purchaseInvoices, setPurchaseInvoices] = useState([]);
  const [selectedPiId, setSelectedPiId] = useState('');
  const [piInfo, setPiInfo] = useState(null);
  const [eligibleItems, setEligibleItems] = useState([]);
  const [selectedQty, setSelectedQty] = useState({});

  const [destinations, setDestinations] = useState([]);
  const [toLocationId, setToLocationId] = useState('');
  const [stockPointId, setStockPointId] = useState('');
  const [toStockPointId, setToStockPointId] = useState('');
  const [sourcePoints, setSourcePoints] = useState([]);
  const [destPoints, setDestPoints] = useState([]);

  const [dcDate, setDcDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [returnReason, setReturnReason] = useState(RETURN_REASONS[0]);
  const [remarks, setRemarks] = useState('');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState(null);

  useEffect(() => {
    if (!business || !location) return;
    const qs = new URLSearchParams({ business, location, finYear: finYear || '', perPage: '100' });
    fetch('/api/is-purchases?' + qs.toString(), { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setPurchaseInvoices(d.rows || []))
      .catch(() => setPurchaseInvoices([]));

    fetch(`/api/is-delivery-challan?destinations=1&business=${encodeURIComponent(business)}&location=${encodeURIComponent(location)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setDestinations(d.options || []))
      .catch(() => setDestinations([]));

    fetch(`/api/options?ref=stockpoint&business=${encodeURIComponent(business)}&location=${encodeURIComponent(location)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        const opts = d.options || [];
        setSourcePoints(opts);
        if (opts.length === 1) setStockPointId(String(opts[0].value));
      })
      .catch(() => setSourcePoints([]));
  }, [business, location, finYear]);

  useEffect(() => {
    if (!selectedPiId || !business || !location) {
      setPiInfo(null);
      setEligibleItems([]);
      setSelectedQty({});
      return;
    }
    setLoading(true);
    setFlash(null);
    fetch(`/api/is-purchase-return?eligibleFor=${encodeURIComponent(selectedPiId)}&business=${encodeURIComponent(business)}&location=${encodeURIComponent(location)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (!d.purchaseInvoice) {
          setFlash({ type: 'err', msg: d.error || 'Could not load Purchase Invoice items.' });
          return;
        }
        setPiInfo(d.purchaseInvoice);
        setEligibleItems(d.items || []);
        setSelectedQty({});
        if (d.purchaseInvoice.fromLocationId) {
          setToLocationId(String(d.purchaseInvoice.fromLocationId));
        }
      })
      .catch(() => setFlash({ type: 'err', msg: 'Could not load Purchase Invoice details.' }))
      .finally(() => setLoading(false));
  }, [selectedPiId, business, location]);

  useEffect(() => {
    if (!toLocationId) {
      setDestPoints([]);
      setToStockPointId('');
      return;
    }
    const target = destinations.find((d) => String(d.value) === String(toLocationId));
    const targetBiz = target?.businessId || piInfo?.fromBusinessId || '';
    if (!targetBiz) return;
    fetch(`/api/options?ref=stockpoint&business=${encodeURIComponent(targetBiz)}&location=${encodeURIComponent(toLocationId)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        const opts = d.options || [];
        setDestPoints(opts);
        if (opts.length === 1) setToStockPointId(String(opts[0].value));
      })
      .catch(() => setDestPoints([]));
  }, [toLocationId, destinations, piInfo]);

  async function submit(e) {
    e.preventDefault();
    if (saving) return;
    setFlash(null);

    if (!selectedPiId) { setFlash({ type: 'err', msg: 'Select an accepted Purchase Invoice.' }); return; }
    if (!toLocationId || !stockPointId || !toStockPointId) {
      setFlash({ type: 'err', msg: 'Select destination warehouse and stock points.' });
      return;
    }
    if (!returnReason) { setFlash({ type: 'err', msg: 'Select a return reason.' }); return; }

    const picked = eligibleItems
      .filter((item) => Number(selectedQty[item.barcodeNo] || 0) > 0)
      .map((item) => ({
        barcodeNo: item.barcodeNo,
        qty: Number(selectedQty[item.barcodeNo]),
        remarks: returnReason,
      }));

    if (!picked.length) {
      setFlash({ type: 'err', msg: 'Enter return quantity on at least one eligible barcode.' });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/is-delivery-challan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business,
          location,
          finYear,
          data: {
            dcType: 'return',
            sourcePurchaseInvoiceId: selectedPiId,
            toLocationId,
            stockPointId,
            toStockPointId,
            dcDate,
            returnReason,
            remarks,
            items: picked,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const firstErr = data.errors ? Object.values(data.errors)[0] : data.error;
        throw new Error(firstErr || 'Could not create return Delivery Challan.');
      }
      router.push('/admin/transaction/interstoresell/deliverychallan/print/' + data.id);
    } catch (err) {
      setFlash({ type: 'err', msg: err.message || 'Could not save return Delivery Challan.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {flash && (
        <div className={'flash ' + (flash.type === 'err' ? 'flash-err' : 'flash-ok')}>{flash.msg}</div>
      )}

      <div className="form-grid-4">
        <div>
          <label className="f-label">Accepted Purchase Invoice *</label>
          <select
            className="f-input"
            value={selectedPiId}
            onChange={(e) => setSelectedPiId(e.target.value)}
          >
            <option value="">-- Select Purchase Invoice --</option>
            {purchaseInvoices.map((pi) => (
              <option key={pi._id} value={pi._id}>
                {pi.purchaseInvoiceNo} (Inv: {pi.vendorDocNo || '—'}, DC: {pi.deliveryChallanNo || '—'})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="f-label">Destination Warehouse / Store *</label>
          <select
            className="f-input"
            value={toLocationId}
            onChange={(e) => { setToLocationId(e.target.value); setToStockPointId(''); }}
          >
            <option value="">-- Select Destination --</option>
            {destinations.map((d) => (
              <option key={d.value} value={d.value}>{d.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="f-label">Source Stock Point *</label>
          <select className="f-input" value={stockPointId} onChange={(e) => setStockPointId(e.target.value)}>
            <option value="">-- Select --</option>
            {sourcePoints.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        <div>
          <label className="f-label">Destination Stock Point *</label>
          <select className="f-input" value={toStockPointId} onChange={(e) => setToStockPointId(e.target.value)}>
            <option value="">-- Select --</option>
            {destPoints.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        <div>
          <label className="f-label">DC Date *</label>
          <input type="date" className="f-input" value={dcDate} onChange={(e) => setDcDate(e.target.value)} />
        </div>

        <div>
          <label className="f-label">Return Reason *</label>
          <select className="f-input" value={returnReason} onChange={(e) => setReturnReason(e.target.value)}>
            {RETURN_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="f-label">Remarks</label>
          <input className="f-input" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional return notes..." />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="dt dt-nowrap-head w-full">
          <thead>
            <tr>
              <th>Barcode</th>
              <th>Item Code</th>
              <th>Description</th>
              <th>HSN</th>
              <th>UOM</th>
              <th>Purchased Qty</th>
              <th>Already Returned / Pending DC</th>
              <th>Available Stock</th>
              <th>Max Returnable</th>
              <th>Return Qty</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={10} className="dt-empty"><span className="spin" /></td></tr>
            )}
            {!loading && eligibleItems.length === 0 && (
              <tr><td colSpan={10} className="dt-empty">Select a Purchase Invoice to load returnable barcodes.</td></tr>
            )}
            {!loading && eligibleItems.map((item) => (
              <tr key={item.barcodeNo + (item.lineId || '')}>
                <td className="font-semibold">{item.barcodeNo}</td>
                <td>{item.itemCode}</td>
                <td>{item.printDescription || item.itemName}</td>
                <td>{item.hsn}</td>
                <td>{item.uom}</td>
                <td>{item.purchasedQty}</td>
                <td>{item.alreadyReturnedQty + item.pendingReturnDcQty}</td>
                <td>{item.availableStockQty}</td>
                <td className="font-semibold text-brand">{item.returnableQty}</td>
                <td>
                  <input
                    type="number"
                    min="0"
                    max={item.returnableQty}
                    step="0.01"
                    className="inp w-24"
                    disabled={item.returnableQty <= 0}
                    value={selectedQty[item.barcodeNo] ?? ''}
                    onChange={(e) => setSelectedQty((cur) => ({ ...cur, [item.barcodeNo]: e.target.value }))}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => router.push('/admin/transaction/interstoresell/deliverychallan')}
        >
          <Icon name="back" size={14} /> Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving || !selectedPiId}>
          {saving ? 'Generating Return DC...' : 'Generate Return Delivery Challan'}
        </button>
      </div>
    </form>
  );
}

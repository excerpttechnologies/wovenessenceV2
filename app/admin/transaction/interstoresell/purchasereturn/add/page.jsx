'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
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

export default function AddInterStorePurchaseReturnPage() {
  const router = useRouter();
  const { business, location, finYear } = useScope();

  const [purchaseInvoices, setPurchaseInvoices] = useState([]);
  const [selectedPiId, setSelectedPiId] = useState('');
  const [returnChallans, setReturnChallans] = useState([]);
  const [selectedReturnDcId, setSelectedReturnDcId] = useState('');
  const [eligibleItems, setEligibleItems] = useState([]);
  const [qtyByBarcode, setQtyByBarcode] = useState({});

  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState(RETURN_REASONS[0]);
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
  }, [business, location, finYear]);

  useEffect(() => {
    if (!selectedPiId || !business || !location) {
      setReturnChallans([]);
      setSelectedReturnDcId('');
      setEligibleItems([]);
      setQtyByBarcode({});
      return;
    }
    setLoading(true);
    setFlash(null);
    fetch(`/api/is-purchase-return?eligibleFor=${encodeURIComponent(selectedPiId)}&business=${encodeURIComponent(business)}&location=${encodeURIComponent(location)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setEligibleItems(d.items || []);
        setReturnChallans(d.returnChallans || []);
        setSelectedReturnDcId('');
        setQtyByBarcode({});
      })
      .catch(() => setFlash({ type: 'err', msg: 'Could not load Purchase Invoice items.' }))
      .finally(() => setLoading(false));
  }, [selectedPiId, business, location]);

  function onSelectReturnDc(dcId) {
    setSelectedReturnDcId(dcId);
    if (!dcId) {
      setQtyByBarcode({});
      return;
    }
    const dc = returnChallans.find((c) => String(c._id) === String(dcId));
    if (!dc) return;
    if (dc.returnReason) setReason(dc.returnReason);
    const nextQty = {};
    for (const item of dc.items || []) {
      if (item.barcodeNo) nextQty[item.barcodeNo] = String(item.qty);
    }
    setQtyByBarcode(nextQty);
  }

  async function submit(e) {
    e.preventDefault();
    if (saving) return;
    setFlash(null);

    if (!selectedPiId) { setFlash({ type: 'err', msg: 'Select an accepted Purchase Invoice.' }); return; }
    if (!reason.trim()) { setFlash({ type: 'err', msg: 'Return reason is required.' }); return; }

    const picked = eligibleItems
      .filter((item) => Number(qtyByBarcode[item.barcodeNo] || 0) > 0)
      .map((item) => ({
        barcodeNo: item.barcodeNo,
        qty: Number(qtyByBarcode[item.barcodeNo]),
        remarks: reason.trim(),
      }));

    if (!picked.length) {
      setFlash({ type: 'err', msg: 'Enter return quantity on at least one item.' });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/is-purchase-return', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business,
          location,
          finYear,
          data: {
            purchaseInvoiceId: selectedPiId,
            returnDeliveryChallanId: selectedReturnDcId || null,
            returnDate,
            reason: reason.trim(),
            items: picked,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save Purchase Return.');
      router.push('/admin/transaction/interstoresell/purchasereturn/' + data.id);
    } catch (err) {
      setFlash({ type: 'err', msg: err.message || 'Could not save Purchase Return.' });
    } finally {
      setSaving(false);
    }
  }

  const linkedDc = returnChallans.find((c) => String(c._id) === String(selectedReturnDcId));

  return (
    <div className="card">
      <div className="card-head">
        <span className="card-title">Add Interstore Purchase Return</span>
        <span className="flex-1" />
        <Link className="btn btn-ghost" href="/admin/transaction/interstoresell/purchasereturn">
          <Icon name="back" size={14} /> Back
        </Link>
      </div>

      <form onSubmit={submit} className="card-body space-y-4">
        {flash && (
          <div className={'flash ' + (flash.type === 'err' ? 'flash-err' : 'flash-ok')}>{flash.msg}</div>
        )}

        <div className="form-grid-4">
          <div>
            <label className="f-label">Purchase Invoice *</label>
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
            <label className="f-label">Link Return Delivery Challan (Optional)</label>
            <select
              className="f-input"
              value={selectedReturnDcId}
              disabled={!selectedPiId}
              onChange={(e) => onSelectReturnDc(e.target.value)}
            >
              <option value="">-- None (Direct Return) --</option>
              {returnChallans.map((dc) => (
                <option key={dc._id} value={dc._id}>
                  {dc.dcNo} (Qty: {dc.totalQty}, {dc.receivingStatus})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="f-label">Return Date *</label>
            <input type="date" className="f-input" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
          </div>

          <div>
            <label className="f-label">Return Reason *</label>
            <select className="f-input" value={reason} onChange={(e) => setReason(e.target.value)}>
              {RETURN_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
        </div>

        {linkedDc?.returnStockMoved && (
          <div className="rounded border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
            Linked Return DC <strong>{linkedDc.dcNo}</strong> already reconciled stock on warehouse acceptance. Creating this Purchase Return will link the record without deducting stock twice.
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="dt dt-nowrap-head w-full">
            <thead>
              <tr>
                <th>Barcode</th>
                <th>Item Code</th>
                <th>Description</th>
                <th>HSN</th>
                <th>UOM</th>
                <th>Rate</th>
                <th>GST %</th>
                <th>Purchased Qty</th>
                <th>Already Returned</th>
                <th>Returnable Qty</th>
                <th>Return Qty</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={11} className="dt-empty"><span className="spin" /></td></tr>
              )}
              {!loading && eligibleItems.length === 0 && (
                <tr><td colSpan={11} className="dt-empty">Select a Purchase Invoice to load returnable items.</td></tr>
              )}
              {!loading && eligibleItems.map((item) => {
                const maxQty = linkedDc?.returnStockMoved
                  ? Math.max(0, Number(item.purchasedQty) - Number(item.alreadyReturnedQty))
                  : Number(item.returnableQty);
                return (
                  <tr key={item.barcodeNo + (item.lineId || '')}>
                    <td className="font-semibold">{item.barcodeNo}</td>
                    <td>{item.itemCode}</td>
                    <td>{item.printDescription || item.itemName}</td>
                    <td>{item.hsn}</td>
                    <td>{item.uom}</td>
                    <td>{item.unitRate}</td>
                    <td>{item.gstPct}%</td>
                    <td>{item.purchasedQty}</td>
                    <td>{item.alreadyReturnedQty}</td>
                    <td className="font-semibold text-brand">{maxQty}</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        max={maxQty}
                        step="0.01"
                        className="inp w-24"
                        disabled={Boolean(selectedReturnDcId) || maxQty <= 0}
                        value={qtyByBarcode[item.barcodeNo] ?? ''}
                        onChange={(e) => setQtyByBarcode((cur) => ({ ...cur, [item.barcodeNo]: e.target.value }))}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end gap-2">
          <button type="submit" className="btn btn-primary" disabled={saving || !selectedPiId}>
            {saving ? 'Saving Purchase Return...' : 'Save Purchase Return'}
          </button>
        </div>
      </form>
    </div>
  );
}

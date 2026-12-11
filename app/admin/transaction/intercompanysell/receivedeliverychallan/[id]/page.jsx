'use client';
import { use, useEffect, useState } from 'react';
import { useScope } from '@/components/ScopeContext';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';

/* Edit Received Delivery Challan.

   This page allows editing a received delivery challan. Only safe fields can
   be edited - fields that do not affect stock allocation or downstream
   transactions. Stock-sensitive fields like items and quantities are
   restricted if the received stock has been consumed downstream. */

const money = (v) => Number(v || 0).toFixed(2);
const day = (v) => (v ? new Date(v).toISOString().slice(0, 10) : '');

export default function EditReceivedDeliveryChallanPage({ params }) {
  const { id } = use(params);
  const scope = useScope();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [doc, setDoc] = useState(null);
  const [labels, setLabels] = useState({});
  const [flash, setFlash] = useState(null);

  useEffect(() => {
    if (!id) return;
    async function load() {
      setLoading(true);
      try {
        const r = await fetch(`/api/ic-delivery-challan/${id}`);
        const d = await r.json();
        if (!r.ok) {
          setFlash({ type: 'err', msg: d.error || 'Could not load the delivery challan.' });
          return;
        }
        setDoc(d.doc);
        
        // Load reference labels
        const businesses = await fetch('/api/businesses?perPage=1000');
        const locations = await fetch('/api/locations?perPage=1000');
        const bData = await businesses.json();
        const lData = await locations.json();
        
        const lbls = {};
        (bData.rows || []).forEach(b => lbls[String(b._id)] = b.name);
        (lData.rows || []).forEach(l => lbls[String(l._id)] = l.name);
        setLabels(lbls);
      } catch (err) {
        setFlash({ type: 'err', msg: 'Could not load the delivery challan.' });
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  async function handleSave() {
    if (!doc) return;
    setSaving(true);
    setFlash(null);
    
    try {
      const r = await fetch(`/api/ic-receive-delivery-challan/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business: scope.business,
          location: scope.location,
          data: {
            remarks: doc.remarks,
            transportDetails: doc.transportDetails,
            vehicleNo: doc.vehicleNo,
            driverName: doc.driverName,
            driverContact: doc.driverContact,
          },
        }),
      });
      const d = await r.json();
      if (!r.ok) {
        setFlash({ type: 'err', msg: d.error || 'Could not update the received delivery challan.' });
        return;
      }
      setFlash({ type: 'ok', msg: d.message || 'Receive Delivery Challan updated successfully.' });
      setTimeout(() => {
        router.push('/admin/transaction/intercompanysell/receivedeliverychallan');
      }, 1500);
    } catch (err) {
      setFlash({ type: 'err', msg: 'Could not update the received delivery challan.' });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="card p-4">
        <div className="text-center text-inkmuted">Loading...</div>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="card p-4">
        <div className="text-center text-danger">
          {flash?.msg || 'Delivery Challan not found'}
        </div>
      </div>
    );
  }

  const label = (id) => labels[String(id)] || '-';

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center border-b border-line pb-2">
        <span className="card-title">Edit Received Delivery Challan</span>
        <span className="flex-1" />
        <button
          type="button"
          className="btn"
          onClick={() => router.back()}
        >
          <Icon name="arrow-left" size={14} /> Back
        </button>
      </div>

      {flash && (
        <div
          className={'mb-3 rounded border px-3 py-2 text-[13px] '
            + (flash.type === 'ok'
              ? 'border-green-300 bg-green-50 text-green-800'
              : 'border-danger bg-[#fdf1f1] text-danger')}
        >
          {flash.msg}
        </div>
      )}

      <div className="mb-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="f-label">DC Number</label>
            <input
              type="text"
              className="f-input"
              value={doc.dcNo || ''}
              disabled
            />
          </div>
          <div>
            <label className="f-label">DC Date</label>
            <input
              type="date"
              className="f-input"
              value={day(doc.dcDate)}
              disabled
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="f-label">From Business</label>
            <input
              type="text"
              className="f-input"
              value={label(doc.businessId)}
              disabled
            />
          </div>
          <div>
            <label className="f-label">From Location</label>
            <input
              type="text"
              className="f-input"
              value={label(doc.locationId)}
              disabled
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="f-label">To Business</label>
            <input
              type="text"
              className="f-input"
              value={label(doc.toBusinessId)}
              disabled
            />
          </div>
          <div>
            <label className="f-label">To Location</label>
            <input
              type="text"
              className="f-input"
              value={label(doc.toLocationId)}
              disabled
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="f-label">Total Quantity</label>
            <input
              type="text"
              className="f-input"
              value={money(doc.totalQty)}
              disabled
            />
          </div>
          <div>
            <label className="f-label">Net Value</label>
            <input
              type="text"
              className="f-input"
              value={money(doc.netValue)}
              disabled
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="f-label">Received On</label>
            <input
              type="date"
              className="f-input"
              value={day(doc.receivedAt)}
              disabled
            />
          </div>
        </div>

        <div className="border-t border-line pt-3">
          <h3 className="mb-2 text-sm font-semibold">Editable Fields</h3>
          
          <div className="mb-3">
            <label className="f-label">Vehicle Number</label>
            <input
              type="text"
              className="f-input"
              value={doc.vehicleNo || ''}
              onChange={(e) => setDoc({ ...doc, vehicleNo: e.target.value })}
              placeholder="Enter vehicle number"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="f-label">Driver Name</label>
              <input
                type="text"
                className="f-input"
                value={doc.driverName || ''}
                onChange={(e) => setDoc({ ...doc, driverName: e.target.value })}
                placeholder="Enter driver name"
              />
            </div>
            <div>
              <label className="f-label">Driver Contact</label>
              <input
                type="text"
                className="f-input"
                value={doc.driverContact || ''}
                onChange={(e) => setDoc({ ...doc, driverContact: e.target.value })}
                placeholder="Enter driver contact"
              />
            </div>
          </div>

          <div className="mb-3">
            <label className="f-label">Transport Details</label>
            <textarea
              className="f-input"
              rows="2"
              value={doc.transportDetails || ''}
              onChange={(e) => setDoc({ ...doc, transportDetails: e.target.value })}
              placeholder="Enter transport details"
            />
          </div>

          <div>
            <label className="f-label">Remarks</label>
            <textarea
              className="f-input"
              rows="3"
              value={doc.remarks || ''}
              onChange={(e) => setDoc({ ...doc, remarks: e.target.value })}
              placeholder="Enter remarks"
            />
          </div>
        </div>
      </div>

      <div className="mb-4 border-t border-line pt-3">
        <h3 className="mb-2 text-sm font-semibold">Items ({(doc.items || []).length})</h3>
        <div className="overflow-x-auto">
          <table className="dt dt-nowrap-head">
            <thead>
              <tr>
                <th>#</th>
                <th>Barcode</th>
                <th>Item Name</th>
                <th className="text-right">Qty</th>
                <th>UOM</th>
                <th className="text-right">Rate</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {!(doc.items || []).length && (
                <tr>
                  <td colSpan={7} className="dt-empty">No items</td>
                </tr>
              )}
              {(doc.items || []).map((line, i) => (
                <tr key={i}>
                  <td className="text-center">{i + 1}</td>
                  <td>{line.barcodeNo || '-'}</td>
                  <td>{line.itemName || '-'}</td>
                  <td className="text-right">{money(line.qty)}</td>
                  <td>{line.uom || '-'}</td>
                  <td className="text-right">{money(line.unitRate)}</td>
                  <td className="text-right">{money(Number(line.qty || 0) * Number(line.unitRate || 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 rounded bg-[#f8f9fa] p-2 text-[12px] text-inkmuted">
          Note: Items and quantities cannot be edited after receiving. If you need to modify stock, please create a return request or delete and recreate the challan.
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          className="btn"
          onClick={() => router.back()}
          disabled={saving}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? 'Updating...' : 'Update'}
        </button>
      </div>
    </div>
  );
}

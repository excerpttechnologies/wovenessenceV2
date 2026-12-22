'use client';
import { useState } from 'react';
import Icon from './Icon';
import { useScope } from './ScopeContext';
import { formatSignedQty, isApproverRole, isSameUser } from '@/lib/stockCorrection';

const qty = (v) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n.toFixed(2) : '0.00';
};
const text = (v) => {
  const s = String(v ?? '').trim();
  return s === '' ? '-' : s;
};
const dateTime = (v) => {
  if (!v) return '-';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

const statusPill = (status) => {
  switch (status) {
    case 'Pending Approval': return 'pill-yellow';
    case 'Rejected': return 'pill-red';
    case 'Cancelled': return 'pill-grey';
    case 'Draft': return 'pill-blue';
    default: return 'pill-green';
  }
};

const typePill = (type) => {
  const v = String(type || '').toLowerCase();
  if (v === 'mixed') return { label: 'Mixed', tone: 'pill-blue' };
  if (v.includes('add')) return { label: 'Addition', tone: 'pill-green' };
  if (v.includes('sub') || v.includes('issue')) return { label: 'Reduction', tone: 'pill-red' };
  return { label: text(type), tone: 'pill-grey' };
};

function Cell({ label, children }) {
  return (
    <div className="px-4 py-2.5">
      <div className="text-[11px] uppercase tracking-wide text-inkmuted">{label}</div>
      <div className="mt-0.5 text-[13.5px] text-ink">{children}</div>
    </div>
  );
}

export default function StockAdjustmentView({ row, labels = {}, onClose, onUpdated }) {
  const { user } = useScope();
  const [previewImg, setPreviewImg] = useState('');
  const [mode, setMode] = useState(''); // '' | 'accept' | 'reject'
  const [remarks, setRemarks] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const items = Array.isArray(row?.items) ? row.items : [];
  const status = row?.status || 'Completed';
  const kind = typePill(row?.type);
  const audit = Array.isArray(row?.auditLog) ? row.auditLog : [];

  const mayAct = status === 'Pending Approval'
    && isApproverRole(user?.role)
    && !isSameUser(row?.createdByUserId, user?.id);

  async function submitAccept() {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`/api/stock-adjustment/${encodeURIComponent(row._id)}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remarks }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not accept stock correction.');
      setMode('');
      onUpdated?.(data);
      onClose?.();
    } catch (e) {
      setErr(e.message || 'Accept failed.');
    } finally {
      setBusy(false);
    }
  }

  async function submitReject() {
    if (busy) return;
    if (!rejectReason.trim()) {
      setErr('Rejection reason is required.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`/api/stock-adjustment/${encodeURIComponent(row._id)}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not reject stock correction.');
      setMode('');
      onUpdated?.(data);
      onClose?.();
    } catch (e) {
      setErr(e.message || 'Reject failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg bg-white shadow-xl">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
        <span className="card-title">View Stock Correction</span>
        <span className={'pill ' + statusPill(status)}>{status}</span>
        <span className="flex-1" />
        {mayAct && !mode && (
          <>
            <button
              type="button"
              className="btn btn-sm bg-green-600 text-white hover:bg-green-700"
              onClick={() => { setErr(''); setMode('accept'); }}
            >
              <Icon name="check" size={13} /> Accept
            </button>
            <button
              type="button"
              className="btn btn-sm bg-red-600 text-white hover:bg-red-700"
              onClick={() => { setErr(''); setMode('reject'); }}
            >
              <Icon name="x" size={13} /> Reject
            </button>
          </>
        )}
        <button type="button" className="act-btn bg-danger" title="Close" onClick={onClose}>
          <Icon name="x" size={12} />
        </button>
      </div>

      <div className="space-y-4 p-5">
        {err && <div role="alert" className="flash flash-err">{err}</div>}

        <div className="grid grid-cols-1 divide-y divide-line rounded border border-line bg-[#f7f9fc] sm:grid-cols-4 sm:divide-y-0">
          <Cell label="Correction Number">
            <span className="font-semibold text-brand-link">{text(row.adjustmentNo)}</span>
          </Cell>
          <Cell label="Correction Type">
            <span className={'pill ' + kind.tone}>{kind.label}</span>
          </Cell>
          <Cell label="Correction Date">{dateTime(row.adjustmentDate || row.createdAt)}</Cell>
          <Cell label="Approval Status">{text(row.approvalStatus || 'Not Required')}</Cell>
          <Cell label="Correction Reason">{text(row.adjustmentReason)}</Cell>
          <Cell label="Salesperson">{text(row.salesPersonName)}</Cell>
          <Cell label="Created By">{text(row.createdBy)}</Cell>
          <Cell label="Location">{text(labels?.locationId?.[String(row.locationId)] || row.locationName || '')}</Cell>
          {row.acceptedBy && <Cell label="Accepted By">{row.acceptedBy} ({dateTime(row.acceptedAt)})</Cell>}
          {row.rejectedBy && <Cell label="Rejected By">{row.rejectedBy} ({dateTime(row.rejectedAt)})</Cell>}
          {row.rejectionReason && (
            <div className="sm:col-span-2 px-4 py-2.5">
              <div className="text-[11px] uppercase tracking-wide text-danger">Rejection Reason</div>
              <div className="mt-0.5 text-[13.5px] text-danger">{row.rejectionReason}</div>
            </div>
          )}
        </div>

        {row.remarks ? (
          <div className="rounded border border-line px-4 py-2.5">
            <div className="text-[11px] uppercase tracking-wide text-inkmuted">Remarks</div>
            <div className="mt-0.5 text-[13.5px] text-ink">{text(row.remarks)}</div>
          </div>
        ) : null}

        {mode === 'accept' && (
          <div className="rounded border border-green-300 bg-green-50 p-4 space-y-2.5">
            <div className="text-sm font-semibold text-green-900">Confirm Accept Stock Correction ({row.adjustmentNo})</div>
            <p className="text-xs text-green-800">
              Latest available stock will be verified against original stock before updating inventory and recording Stock Movement entries.
            </p>
            <input
              type="text"
              className="inp w-full"
              placeholder="Optional acceptance remarks..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setMode('')}>Cancel</button>
              <button type="button" className="btn bg-green-600 text-white hover:bg-green-700" disabled={busy} onClick={submitAccept}>
                {busy ? 'Accepting...' : 'Confirm Accept'}
              </button>
            </div>
          </div>
        )}

        {mode === 'reject' && (
          <div className="rounded border border-red-300 bg-red-50 p-4 space-y-2.5">
            <div className="text-sm font-semibold text-red-900">Confirm Reject Stock Correction ({row.adjustmentNo})</div>
            <p className="text-xs text-red-800">Inventory will remain unchanged. A rejection reason is mandatory.</p>
            <textarea
              className="inp w-full"
              rows={2}
              placeholder="Enter mandatory rejection reason..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setMode('')}>Cancel</button>
              <button type="button" className="btn bg-red-600 text-white hover:bg-red-700" disabled={busy} onClick={submitReject}>
                {busy ? 'Rejecting...' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="dt min-w-[1000px]">
            <thead>
              <tr>
                <th>#</th>
                <th>Image</th>
                <th>Barcode</th>
                <th>Item Code</th>
                <th>Print Description</th>
                <th>UOM</th>
                <th className="text-right">Original Stock</th>
                <th className="text-right">Physical / Corrected</th>
                <th className="text-right">Added Qty</th>
                <th className="text-right">Reduced Qty</th>
                <th className="text-right">Difference</th>
              </tr>
            </thead>
            <tbody>
              {!items.length && (
                <tr><td colSpan={11} className="dt-empty">No items on this stock correction.</td></tr>
              )}
              {items.map((item, idx) => {
                const orig = item.originalStock ?? item.currentStock ?? null;
                const phys = item.physicalStock ?? item.correctedStock ?? null;
                const added = Number(item.addedQuantity ?? 0);
                const reduced = Number(item.reducedQuantity ?? 0);
                const diff = item.correctionDifference ?? (String(row.type || '').toLowerCase().startsWith('sub') ? -Number(item.qty || 0) : Number(item.qty || 0));
                const bc = text(item.barcodeNo || item.barcode || item['Barcode No']);
                const img = item.imageUrl || item.image || '';
                return (
                  <tr key={bc + '-' + idx}>
                    <td>{idx + 1}</td>
                    <td>
                      {img ? (
                        <button type="button" onClick={() => setPreviewImg(img)} className="block h-10 w-10 overflow-hidden rounded border border-line">
                          <img src={img} alt={bc} className="h-full w-full object-cover" />
                        </button>
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center rounded border border-line bg-[#f4f6fa] text-[10px] text-inkmuted">N/A</span>
                      )}
                    </td>
                    <td className="font-semibold text-brand-link">{bc}</td>
                    <td>{text(item.itemCode || item.code || item['Item Code'])}</td>
                    <td>{text(item.printDescription || item.description || item.itemName || item['Item Name'])}</td>
                    <td>{text(item.uom || item.UOM)}</td>
                    <td className="text-right">{orig !== null ? qty(orig) : '-'}</td>
                    <td className="text-right font-semibold">{phys !== null ? qty(phys) : qty(item.qty)}</td>
                    <td className="text-right font-semibold text-okgreen">{added > 0 ? `+${qty(added)}` : '0.00'}</td>
                    <td className="text-right font-semibold text-danger">{reduced > 0 ? `−${qty(reduced)}` : '0.00'}</td>
                    <td className={'text-right font-semibold ' + (Number(diff) > 0 ? 'text-okgreen' : Number(diff) < 0 ? 'text-danger' : '')}>
                      {formatSignedQty(diff)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {audit.length > 0 && (
          <div className="rounded border border-line p-3">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-inkmuted">Audit History</div>
            <div className="space-y-1.5 text-xs">
              {audit.map((a, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 border-b border-line pb-1 last:border-0">
                  <span className="font-semibold">{a.action}</span>
                  <span className="text-inkmuted">by {a.by || '-'} · {dateTime(a.at)}</span>
                  {a.previousStatus && a.updatedStatus && (
                    <span className="rounded bg-[#eef2f7] px-1.5 py-0.5">{a.previousStatus} → {a.updatedStatus}</span>
                  )}
                  {a.note && <span className="text-inkmuted">— {a.note}</span>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {previewImg && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" onMouseDown={() => setPreviewImg('')}>
          <img src={previewImg} alt="Product preview" className="max-h-[85vh] max-w-[90vw] rounded bg-white p-1 shadow-2xl" />
        </div>
      )}
    </div>
  );
}

'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import NumberedPager from '@/components/NumberedPager';
import StockAdjustmentView from '@/components/StockAdjustmentView';
import { useScope } from '@/components/ScopeContext';
import { isApproverRole, isSameUser } from '@/lib/stockCorrection';

const qty = (v) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n.toFixed(2) : '0.00';
};
const dateTime = (v) => {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

const STATUS_PILL = {
  'Pending Approval': 'pill-yellow',
  Completed: 'pill-green',
  Rejected: 'pill-red',
  Cancelled: 'pill-grey',
  Draft: 'pill-blue',
};

export default function StockCorrectionListPage() {
  const { business, location, finYear, businessReady, locationReady, user } = useScope();
  const scopePending = !businessReady || !locationReady;
  const approver = isApproverRole(user?.role);

  const [rows, setRows] = useState([]);
  const [labels, setLabels] = useState({});
  const [summary, setSummary] = useState({
    totalCorrections: 0, completedCorrections: 0, pendingApprovals: 0, rejectedCorrections: 0,
    addedMtr: 0, reducedMtr: 0, addedPc: 0, reducedPc: 0,
  });
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [pages, setPages] = useState(1);

  const [search, setSearch] = useState('');
  const [barcode, setBarcode] = useState('');
  const [status, setStatus] = useState('');
  const [direction, setDirection] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [viewRow, setViewRow] = useState(null);
  const [previewImg, setPreviewImg] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = useCallback((tone, msg) => {
    setToast({ tone, msg });
    setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 5000);
  }, []);

  const load = useCallback(async () => {
    if (scopePending || !business) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        business: business || '',
        location: location || '',
        finYear: finYear || '',
        page: String(page),
        perPage: String(perPage),
      });
      if (search.trim()) qs.set('search', search.trim());
      if (barcode.trim()) qs.set('barcode', barcode.trim());
      if (status) qs.set('status', status);
      if (direction) qs.set('direction', direction);
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);

      const res = await fetch('/api/stock-adjustment?' + qs.toString(), { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load stock corrections.');
      setRows(data.rows || []);
      setLabels(data.labels || {});
      if (data.summary) setSummary(data.summary);
      setTotal(Number(data.total || 0));
      setPages(Number(data.pages || 1));
    } catch (err) {
      showToast('err', err.message || 'Could not load stock corrections.');
    } finally {
      setLoading(false);
    }
  }, [scopePending, business, location, finYear, page, perPage, search, barcode, status, direction, startDate, endDate, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const tiles = [
    { label: 'Total Corrections', value: summary.totalCorrections, cls: 'bg-[#e0f2fe] text-[#0c4a6e]' },
    { label: 'Completed', value: summary.completedCorrections, cls: 'bg-[#dcfce7] text-[#166534]' },
    { label: 'Pending Approvals', value: summary.pendingApprovals, cls: 'bg-[#fef3c7] text-[#92400e]' },
    { label: 'Rejected', value: summary.rejectedCorrections, cls: 'bg-[#fee2e2] text-[#991b1b]' },
    { label: 'Added (MTR)', value: `+${qty(summary.addedMtr)}`, cls: 'bg-[#d1fae5] text-[#065f46]' },
    { label: 'Reduced (MTR)', value: `−${qty(summary.reducedMtr)}`, cls: 'bg-[#ffe4e6] text-[#9f1239]' },
    { label: 'Added (PC)', value: `+${qty(summary.addedPc)}`, cls: 'bg-[#ecfdf5] text-[#047857]' },
    { label: 'Reduced (PC)', value: `−${qty(summary.reducedPc)}`, cls: 'bg-[#fef2f2] text-[#b91c1c]' },
  ];

  return (
    <div className="space-y-4">
      {toast && (
        <div role="alert" className={'rounded border px-4 py-2.5 text-sm font-medium ' + (toast.tone === 'err' ? 'border-red-300 bg-red-50 text-red-900' : 'border-green-300 bg-green-50 text-green-900')}>
          {toast.msg}
        </div>
      )}

      {/* Summary Cards (PC and MTR separated) */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        {tiles.map((t) => (
          <div key={t.label} className={'rounded-lg border border-line px-3 py-2.5 ' + t.cls}>
            <div className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{t.label}</div>
            <div className="mt-1 text-lg font-bold">{t.value}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-head flex-wrap gap-2">
          <span className="card-title">Stock Correction</span>
          <span className="flex-1" />
          <button type="button" className="btn btn-ghost" onClick={load}>
            <Icon name="refresh" size={14} /> Refresh
          </button>
          <Link href="/admin/inventory/stock-adjustment/add" className="btn btn-primary">
            <Icon name="plus" size={14} /> Add Stock Correction
          </Link>
        </div>

        <div className="card-body space-y-3">
          <div className="grid grid-cols-1 gap-2 md:grid-cols-7">
            <input
              type="text"
              className="inp"
              placeholder="Search Correction No, Reason, Salesperson..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            <input
              type="text"
              className="inp"
              placeholder="Barcode No..."
              value={barcode}
              onChange={(e) => { setBarcode(e.target.value); setPage(1); }}
            />
            <select className="inp" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">All Statuses</option>
              <option value="Pending Approval">Pending Approval</option>
              <option value="Completed">Completed</option>
              <option value="Rejected">Rejected</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <select className="inp" value={direction} onChange={(e) => { setDirection(e.target.value); setPage(1); }}>
              <option value="">All Types</option>
              <option value="Addition">Stock Addition</option>
              <option value="Subtraction">Stock Reduction</option>
              <option value="Mixed">Mixed</option>
            </select>
            <input type="date" className="inp" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} />
            <input type="date" className="inp" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} />
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => { setSearch(''); setBarcode(''); setStatus(''); setDirection(''); setStartDate(''); setEndDate(''); setPage(1); }}
            >
              Reset
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="dt dt-nowrap-head w-full">
              <thead>
                <tr>
                  <th>Actions</th>
                  <th>Correction No</th>
                  <th>Date & Time</th>
                  <th>Location</th>
                  <th>Image</th>
                  <th>Barcode</th>
                  <th>Item Code</th>
                  <th>Salesperson</th>
                  <th className="text-right">Original</th>
                  <th className="text-right">Corrected</th>
                  <th className="text-right">Added</th>
                  <th className="text-right">Reduced</th>
                  <th>UOM</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Created By</th>
                  <th>Accepted / Rejected By</th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colSpan={17} className="dt-empty"><span className="spin" /></td></tr>}
                {!loading && rows.length === 0 && (
                  <tr><td colSpan={17} className="dt-empty">NO STOCK CORRECTIONS FOUND.</td></tr>
                )}
                {!loading && rows.map((row) => {
                  const items = Array.isArray(row.items) ? row.items : [];
                  const first = items[0] || {};
                  const extraCount = Math.max(0, items.length - 1);
                  const canReview = approver && row.status === 'Pending Approval' && !isSameUser(row.createdByUserId, user?.id);
                  const img = first.imageUrl || '';
                  const bc = first.barcodeNo || first.barcode || '—';
                  const orig = first.originalStock ?? null;
                  const phys = first.physicalStock ?? first.correctedStock ?? null;
                  const added = Number(row.totalAddedMtr || 0) + Number(row.totalAddedPc || 0) || Number(first.addedQuantity || 0);
                  const reduced = Number(row.totalReducedMtr || 0) + Number(row.totalReducedPc || 0) || Number(first.reducedQuantity || 0);

                  return (
                    <tr key={row._id}>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <button type="button" className="act-btn act-blue" title="View Correction" onClick={() => setViewRow(row)}>
                            <Icon name="eye" size={12} />
                          </button>
                          {canReview && (
                            <button
                              type="button"
                              className="btn btn-sm bg-green-600 text-white hover:bg-green-700"
                              onClick={() => setViewRow(row)}
                            >
                              Review
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="font-semibold text-brand-link">{row.adjustmentNo || '—'}</td>
                      <td className="whitespace-nowrap">{dateTime(row.adjustmentDate || row.createdAt)}</td>
                      <td>{labels?.locationId?.[String(row.locationId)] || '—'}</td>
                      <td>
                        {img ? (
                          <button type="button" onClick={() => setPreviewImg(img)} className="block h-9 w-9 overflow-hidden rounded border border-line">
                            <img src={img} alt={bc} className="h-full w-full object-cover" />
                          </button>
                        ) : (
                          <span className="flex h-9 w-9 items-center justify-center rounded border border-line bg-[#f4f6fa] text-[9px] text-inkmuted">N/A</span>
                        )}
                      </td>
                      <td className="font-semibold">
                        {bc}
                        {extraCount > 0 && <span className="ml-1 pill pill-grey text-[10px]">+{extraCount}</span>}
                      </td>
                      <td>{first.itemCode || '—'}</td>
                      <td>{row.salesPersonName || '—'}</td>
                      <td className="text-right">{orig !== null ? qty(orig) : '—'}</td>
                      <td className="text-right font-semibold">{phys !== null ? qty(phys) : '—'}</td>
                      <td className="text-right font-semibold text-okgreen">{added > 0 ? `+${qty(added)}` : '0.00'}</td>
                      <td className="text-right font-semibold text-danger">{reduced > 0 ? `−${qty(reduced)}` : '0.00'}</td>
                      <td>{first.uom || '—'}</td>
                      <td>{row.adjustmentReason || '—'}</td>
                      <td>
                        <span className={'pill ' + (STATUS_PILL[row.status] || 'pill-grey')}>{row.status}</span>
                      </td>
                      <td>{row.createdBy || '—'}</td>
                      <td>{row.acceptedBy || row.rejectedBy || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <NumberedPager
            page={page}
            pages={pages}
            total={total}
            shown={rows.length}
            perPage={perPage}
            onPage={setPage}
            onPerPage={(n) => { setPerPage(n); setPage(1); }}
          />
        </div>
      </div>

      {viewRow && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onMouseDown={() => setViewRow(null)}>
          <div className="my-4 w-full max-w-6xl" onMouseDown={(e) => e.stopPropagation()}>
            <StockAdjustmentView
              row={viewRow}
              labels={labels}
              onClose={() => setViewRow(null)}
              onUpdated={(res) => {
                showToast('ok', `Stock Correction ${res.adjustmentNo || ''} ${res.status === 'Rejected' ? 'rejected' : 'accepted and applied'}.`);
                load();
              }}
            />
          </div>
        </div>
      )}

      {previewImg && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" onMouseDown={() => setPreviewImg('')}>
          <img src={previewImg} alt="Product preview" className="max-h-[85vh] max-w-[90vw] rounded bg-white p-1 shadow-2xl" />
        </div>
      )}
    </div>
  );
}

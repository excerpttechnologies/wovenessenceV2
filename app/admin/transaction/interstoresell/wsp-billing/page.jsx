'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import StoreTradeDocument from '@/components/StoreTradeDocument';
import InterStoreStatutoryActions from '@/components/InterStoreStatutoryActions';
import { useScope } from '@/components/ScopeContext';

const SCREEN = '/admin/transaction/interstoresell/wsp-billing';
const money = (v) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('en-GB') : '-');

export default function WspBillingListPage() {
  const router = useRouter();
  const scope = useScope();
  const { can } = scope;

  const canCreate = can(SCREEN, 'create');
  const canDelete = can(SCREEN, 'delete');
  const canDownload = can(SCREEN, 'download');

  const [rows, setRows] = useState([]);
  const [labels, setLabels] = useState({});
  const [summary, setSummary] = useState({ count: 0, totalQty: 0, taxableValue: 0, gstTotal: 0, netValue: 0 });
  const [drafts, setDrafts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [viewDocId, setViewDocId] = useState('');

  const [filters, setFilters] = useState({
    sourceBusinessId: '',
    fromLocationId: '',
    toBusinessId: '',
    toLocationId: '',
    startDate: '',
    endDate: '',
    search: '',
    status: '',
  });
  const [applied, setApplied] = useState(filters);
  const [allLocations, setAllLocations] = useState([]);

  useEffect(() => {
    if (!scope.business) return;
    fetch(`/api/options?ref=companylocations&business=${encodeURIComponent(scope.business)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setAllLocations(d.options || []))
      .catch(() => setAllLocations([]));
  }, [scope.business]);

  const loadBills = useCallback(async () => {
    if (!scope.business) return;
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        business: scope.business,
        page: String(page),
        perPage: '20',
      });
      if (scope.location) qs.set('location', scope.location);
      if (scope.finYear) qs.set('finYear', scope.finYear);
      Object.entries(applied).forEach(([k, v]) => {
        if (v) qs.set(k, v);
      });
      const [billRes, draftRes] = await Promise.all([
        fetch('/api/is-wsp-billing?' + qs, { cache: 'no-store' }),
        fetch('/api/is-wsp-billing?drafts=1&business=' + encodeURIComponent(scope.business) + '&location=' + encodeURIComponent(scope.location || ''), { cache: 'no-store' }),
      ]);
      const data = await billRes.json().catch(() => ({}));
      if (!billRes.ok) {
        setError(data.error || 'Could not load WSP Bills.');
        setRows([]);
        return;
      }
      setRows(data.rows || []);
      setLabels(data.labels || {});
      setSummary(data.summary || { count: 0, totalQty: 0, taxableValue: 0, gstTotal: 0, netValue: 0 });
      setPages(data.pages || 1);
      if (draftRes.ok) {
        const dd = await draftRes.json().catch(() => ({}));
        setDrafts(dd.drafts || []);
      }
    } catch {
      setError('Could not reach the server.');
    } finally {
      setLoading(false);
    }
  }, [scope.business, scope.location, scope.finYear, page, applied]);

  useEffect(() => {
    loadBills();
  }, [loadBills]);

  const refLabel = (id) => (id && labels[String(id)]) || '-';

  async function handleDelete(row) {
    if (!window.confirm(`Delete WSP Bill ${row.wspBillNo || row.invoiceNo}? This will reverse stock and cancel its linked pending DC.`)) return;
    setError('');
    setNotice('');
    try {
      const r = await fetch('/api/is-wsp-billing/' + row._id, { method: 'DELETE' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || 'Could not delete WSP Bill.');
        return;
      }
      setNotice(`Deleted WSP Bill ${row.wspBillNo || row.invoiceNo}.`);
      loadBills();
    } catch {
      setError('Could not reach the server.');
    }
  }

  async function handleDeleteDraft(draftId) {
    if (!window.confirm('Delete this saved WSP draft?')) return;
    await fetch('/api/is-wsp-billing/' + encodeURIComponent(draftId), { method: 'DELETE' });
    loadBills();
  }

  const canDeleteRow = (row) => {
    if (!canDelete) return false;
    const einv = row?.statutory?.einvoice?.status || '';
    const ewb = row?.statutory?.ewayBill?.status || '';
    return !['accepted', 'partially_accepted'].includes(row?.receivingStatus)
      && !row?.statutory?.einvoice?.irn
      && !row?.statutory?.ewayBill?.ewbNo
      && !['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(einv)
      && !['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(ewb);
  };

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="stat-card"><div className="stat-label">Total WSP Bills</div><div className="stat-val">{summary.count}</div></div>
        <div className="stat-card"><div className="stat-label">Total Qty</div><div className="stat-val">{summary.totalQty}</div></div>
        <div className="stat-card"><div className="stat-label">Taxable Value</div><div className="stat-val">₹{money(summary.taxableValue)}</div></div>
        <div className="stat-card"><div className="stat-label">GST Amount</div><div className="stat-val">₹{money(summary.gstTotal)}</div></div>
        <div className="stat-card"><div className="stat-label">Grand Total</div><div className="stat-val text-brand">₹{money(summary.netValue)}</div></div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="card-head">
          <span className="card-title"><Icon name="filter" size={14} className="inline mr-1" /> Filter WSP Bills</span>
        </div>
        <div className="card-body">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="f-label">Source Company</label>
              <select className="f-input" value={filters.sourceBusinessId} onChange={(e) => setFilters((f) => ({ ...f, sourceBusinessId: e.target.value }))}>
                <option value="">All Companies</option>
                {(scope.businesses || []).map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </div>
            <div>
              <label className="f-label">Source Location</label>
              <select className="f-input" value={filters.fromLocationId} onChange={(e) => setFilters((f) => ({ ...f, fromLocationId: e.target.value }))}>
                <option value="">All Locations</option>
                {allLocations.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </div>
            <div>
              <label className="f-label">Destination Company</label>
              <select className="f-input" value={filters.toBusinessId} onChange={(e) => setFilters((f) => ({ ...f, toBusinessId: e.target.value }))}>
                <option value="">All Companies</option>
                {(scope.businesses || []).map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </div>
            <div>
              <label className="f-label">Destination Location</label>
              <select className="f-input" value={filters.toLocationId} onChange={(e) => setFilters((f) => ({ ...f, toLocationId: e.target.value }))}>
                <option value="">All Locations</option>
                {allLocations.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </div>
            <div>
              <label className="f-label">From Date</label>
              <input type="date" className="f-input" value={filters.startDate} onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))} />
            </div>
            <div>
              <label className="f-label">To Date</label>
              <input type="date" className="f-input" value={filters.endDate} onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))} />
            </div>
            <div>
              <label className="f-label">Bill No / DC No / Barcode</label>
              <input className="f-input" placeholder="Search bill, DC, barcode..." value={filters.search} onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))} />
            </div>
            <div>
              <label className="f-label">Status</label>
              <select className="f-input" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
                <option value="">All Statuses</option>
                <option value="confirmed">Confirmed</option>
                <option value="debited">Debited</option>
                <option value="returned">Returned</option>
              </select>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => { setPage(1); setApplied({ ...filters }); }}>
              Search
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                const empty = { sourceBusinessId: '', fromLocationId: '', toBusinessId: '', toLocationId: '', startDate: '', endDate: '', search: '', status: '' };
                setFilters(empty);
                setApplied(empty);
                setPage(1);
              }}
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Saved Drafts Banner */}
      {drafts.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-amber-900">Saved WSP Drafts ({drafts.length})</div>
          <div className="flex flex-wrap gap-2">
            {drafts.map((dr) => (
              <div key={dr._id} className="inline-flex items-center gap-2 rounded border border-amber-300 bg-white px-2.5 py-1 text-xs">
                <span className="font-medium text-slate-700">
                  {fmtDate(dr.invoiceDate)} · {(dr.items || []).length} item(s)
                </span>
                <Link className="font-semibold text-brand hover:underline" href={`/admin/transaction/interstoresell/wsp-billing/add?draft=${encodeURIComponent(dr._id)}`}>
                  Resume
                </Link>
                {canDelete && (
                  <button type="button" className="text-red-600 hover:underline" onClick={() => handleDeleteDraft(dr._id)}>
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Listing Table */}
      <div className="card">
        <div className="card-head">
          <span className="card-title">Inter Store WSP Billing</span>
          <span className="flex-1" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadBills}>Refresh</button>
          {canCreate && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => router.push('/admin/transaction/interstoresell/wsp-billing/add')}
            >
              + Add WSP Bill
            </button>
          )}
        </div>

        <div className="card-body">
          {error && <div className="flash flash-err mb-3">{error}</div>}
          {notice && <div className="flash flash-ok mb-3">{notice}</div>}

          <div className="overflow-x-auto">
            <table className="dt">
              <thead>
                <tr className="whitespace-nowrap">
                  <th>Action</th>
                  <th>Statutory Docs</th>
                  <th>Bill Number</th>
                  <th>Bill Date</th>
                  <th>Source Company</th>
                  <th>Source Location</th>
                  <th>Destination Company</th>
                  <th>Destination Location</th>
                  <th>Linked DC No</th>
                  <th>Linked Sales Inv No</th>
                  <th>Linked Purchase Inv No</th>
                  <th className="text-right">Total Items</th>
                  <th className="text-right">Total Qty</th>
                  <th className="text-right">Taxable Amt</th>
                  <th className="text-right">GST Amt</th>
                  <th className="text-right">Grand Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr><td colSpan={17} className="py-8 text-center text-inkmuted">Loading WSP bills...</td></tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr><td colSpan={17} className="py-8 text-center text-inkmuted">No WSP bills found for these filters.</td></tr>
                )}
                {!loading && rows.map((row) => (
                  <tr key={row._id} className="whitespace-nowrap">
                    <td>
                      <div className="flex items-center gap-1">
                        <button type="button" className="ico-btn" title="View WSP Bill" onClick={() => setViewDocId(row._id)}>
                          <Icon name="eye" size={14} />
                        </button>
                        {canDownload && (
                          <Link
                            className="ico-btn"
                            title="Print WSP Bill / Sales Invoice"
                            href={`/admin/transaction/interstoresell/salesinvoice/print/${row._id}`}
                          >
                            <Icon name="printer" size={14} />
                          </Link>
                        )}
                        {canDownload && row.linkedDcId && (
                          <Link
                            className="ico-btn"
                            title="Print Linked Delivery Challan"
                            href={`/admin/transaction/interstoresell/deliverychallan/print/${row.linkedDcId}`}
                          >
                            <Icon name="file" size={14} />
                          </Link>
                        )}
                        {canDeleteRow(row) && (
                          <button type="button" className="ico-btn text-red-600" title="Delete WSP Bill" onClick={() => handleDelete(row)}>
                            <Icon name="trash" size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                    <td>
                      <InterStoreStatutoryActions id={row._id} initialSummary={row.statutory} compact />
                    </td>
                    <td className="font-semibold">{row.wspBillNo || row.invoiceNo}</td>
                    <td>{fmtDate(row.invoiceDate)}</td>
                    <td>{row.sourceBusinessName || '-'}</td>
                    <td>{refLabel(row.locationId)}</td>
                    <td>{row.toBusinessName || '-'}</td>
                    <td>{row.toLocationName || refLabel(row.toLocationId)}</td>
                    <td>
                      {row.linkedDcId ? (
                        <Link className="text-brand hover:underline" href={`/admin/transaction/interstoresell/deliverychallan/${row.linkedDcId}`}>
                          {row.linkedDcNo || '-'}
                        </Link>
                      ) : (row.linkedDcNo || '-')}
                    </td>
                    <td>{row.invoiceNo || '-'}</td>
                    <td>{row.purchaseInvoiceNo || (row.purchaseInvoiceId ? 'Pending' : '-')}</td>
                    <td className="text-right">{row.itemCount}</td>
                    <td className="text-right">{row.totalQty}</td>
                    <td className="text-right">{money(row.taxableValue)}</td>
                    <td className="text-right">{money(row.gstAmount)}</td>
                    <td className="text-right font-semibold">{money(row.netValue)}</td>
                    <td>
                      <span className={`badge ${row.receivingStatus === 'accepted' ? 'badge-ok' : 'badge-warn'}`}>
                        {row.receivingStatus === 'accepted' ? 'Accepted' : (row.status || 'Confirmed')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pages > 1 && (
            <div className="mt-3 flex items-center justify-end gap-2 text-xs">
              <button type="button" className="btn btn-sm btn-outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
              <span>Page {page} of {pages}</span>
              <button type="button" className="btn btn-sm btn-outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          )}
        </div>
      </div>

      {/* Reuse existing Inter Store Sales Invoice view/print modal */}
      {viewDocId && (
        <StoreTradeDocument kind="invoice" id={viewDocId} onClose={() => setViewDocId('')} />
      )}
    </div>
  );
}

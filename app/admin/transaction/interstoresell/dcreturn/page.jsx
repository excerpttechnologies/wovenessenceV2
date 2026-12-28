'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import NumberedPager from '@/components/NumberedPager';
import { useScope } from '@/components/ScopeContext';
import { isCashierRole } from '@/lib/roles';
import { fmt } from '@/lib/format';

const SCREEN = '/admin/transaction/interstoresell/dcreturn';

const PHYSICAL_STATUS_META = {
  pending: { label: 'Pending Receipt', tone: 'yellow' },
  accepted: { label: 'Accepted', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
  cancelled: { label: 'Cancelled', tone: 'grey' },
};

const FIN_STATUS_META = {
  sales_return_pending: { label: 'Sales Return Pending', tone: 'yellow' },
  sales_return_generated: { label: 'Sales Return Generated', tone: 'blue' },
  purchase_return_generated: { label: 'PR Generated', tone: 'blue' },
  completed: { label: 'Completed', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'grey' },
};

export default function DcReturnListPage() {
  const router = useRouter();
  const { business, location, finYear, businessReady, locationReady, perms, can, user } = useScope();
  const scopePending = !businessReady || !locationReady;
  const isWarehouse = perms?.capabilities?.interStoreMenuMode === 'warehouse_group';
  const mayCreate = !isWarehouse && can(SCREEN, 'create');
  const mayDelete = can(SCREEN, 'delete');
  const cashier = isCashierRole(user?.role);
  const mayPrint = !cashier || can(SCREEN, 'download');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [pages, setPages] = useState(1);

  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState('');
  const [financialStatus, setFinancialStatus] = useState('');

  const load = useCallback(async () => {
    if (scopePending || !business) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        business: business || '',
        location: location || '',
        finYear: finYear || '',
        page: String(page),
        perPage: String(perPage),
      });
      if (search.trim()) qs.set('search', search.trim());
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      if (status) qs.set('status', status);
      if (financialStatus) qs.set('financialStatus', financialStatus);

      const res = await fetch('/api/is-dc-return?' + qs.toString(), { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load Return Delivery Challans.');
      setRows(data.rows || []);
      setTotal(Number(data.total || 0));
      setPages(Number(data.totalPages || 1));
    } catch (err) {
      setError(err.message || 'Could not load Return Delivery Challans.');
    } finally {
      setLoading(false);
    }
  }, [scopePending, business, location, finYear, page, perPage, search, startDate, endDate, status, financialStatus]);

  useEffect(() => { load(); }, [load]);

  async function cancelRdc(row) {
    if (!window.confirm(`Cancel RDC ${row.dcNo} and restore stock back to ${row.fromLocationName}?`)) return;
    setError('');
    setToast('');
    try {
      const res = await fetch(`/api/is-dc-return/${row._id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not cancel RDC.');
      setToast(`Cancelled ${row.dcNo} and restored stock.`);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="flash flash-err">{error}</div>}
      {toast && <div role="status" className="flash flash-ok">{toast}</div>}

      <div className="card">
        <div className="card-head flex-wrap gap-2">
          <span className="card-title">RETURN DELIVERY CHALLANS</span>
          <span className="flex-1" />
          <button type="button" className="btn btn-ghost" onClick={load}>
            <Icon name="refresh" size={14} /> Refresh
          </button>
          {mayCreate && (
            <button type="button" className="btn btn-primary" onClick={() => router.push(SCREEN + '/add')}>
              <Icon name="plus" size={14} /> Add DC Return
            </button>
          )}
        </div>

        <div className="card-body space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
            <input
              type="text"
              className="inp"
              placeholder="Search RDC No, Barcode, Original DC..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            <input
              type="date"
              className="inp"
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
            />
            <input
              type="date"
              className="inp"
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
            />
            <select
              className="inp"
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            >
              <option value="">All Physical Statuses</option>
              <option value="pending">Pending Receipt</option>
              <option value="accepted">Accepted</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select
              className="inp"
              value={financialStatus}
              onChange={(e) => { setFinancialStatus(e.target.value); setPage(1); }}
            >
              <option value="">All Financial Statuses</option>
              <option value="sales_return_pending">Sales Return Pending</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setSearch(''); setStartDate(''); setEndDate('');
                setStatus(''); setFinancialStatus(''); setPage(1);
              }}
            >
              Reset Filters
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="dt dt-nowrap-head w-full">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>RDC No.</th>
                  <th>RDC Date</th>
                  <th>Original DC No.</th>
                  <th>From Location</th>
                  <th>To Location</th>
                  <th>Total PC</th>
                  <th>Total MTR</th>
                  <th>Physical Status</th>
                  <th>Financial Status</th>
                  <th>Sales Return No.</th>
                  <th>Purchase Return No.</th>
                  <th>Created By</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr><td colSpan={13} className="dt-empty"><span className="spin" /></td></tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr><td colSpan={13} className="dt-empty">NO RETURN DELIVERY CHALLANS FOUND.</td></tr>
                )}
                {!loading && rows.map((row) => {
                  const phys = PHYSICAL_STATUS_META[row.status] || { label: row.status, tone: 'grey' };
                  const fin = FIN_STATUS_META[row.financialStatus] || { label: row.financialStatus || 'Pending', tone: 'grey' };
                  return (
                    <tr key={row._id}>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            className="act-btn act-blue"
                            title="View RDC"
                            onClick={() => router.push(`${SCREEN}/${row._id}`)}
                          >
                            <Icon name="eye" size={12} />
                          </button>
                          {mayPrint && <button
                            type="button"
                            className="btn btn-sm"
                            title="Print RDC"
                            onClick={() => router.push(`${SCREEN}/${row._id}?print=1`)}
                          >
                            <Icon name="file" size={13} /> Print
                          </button>}
                          {mayDelete && row.canCancel && (
                            <button
                              type="button"
                              className="act-btn act-red"
                              title="Cancel RDC"
                              onClick={() => cancelRdc(row)}
                            >
                              <Icon name="trash" size={12} />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="font-semibold">{row.dcNo}</td>
                      <td>{fmt('date', row.dcDate)}</td>
                      <td>{(row.originalDcNos || []).join(', ') || '—'}</td>
                      <td>{row.fromLocationName || '—'}</td>
                      <td>{row.toLocationName || '—'}</td>
                      <td className="text-right">{row.totalPcs || 0}</td>
                      <td className="text-right">{Number(row.totalMtr || 0).toFixed(2).replace(/\.?0+$/, '') || 0}</td>
                      <td>
                        <span className={'pill pill-' + phys.tone}>{phys.label}</span>
                        {row.rejectionReason && (
                          <div className="mt-0.5 max-w-[160px] truncate text-[11px] text-danger" title={row.rejectionReason}>
                            {row.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td><span className={'pill pill-' + fin.tone}>{fin.label}</span></td>
                      <td>
                        {!cashier && row.salesReturnId
                          ? <Link className="text-brand underline" href={`/admin/transaction/interstoresell/salesreturn/print/${row.salesReturnId}`}>{row.salesReturnNo}</Link>
                          : (row.salesReturnNo || '—')}
                      </td>
                      <td>
                        {!cashier && row.purchaseReturnId
                          ? <Link className="text-brand underline" href={`/admin/transaction/interstoresell/purchasereturn/${row.purchaseReturnId}`}>{row.purchaseReturnNo}</Link>
                          : (row.purchaseReturnNo || '—')}
                      </td>
                      <td>{row.createdBy || '—'}</td>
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
    </div>
  );
}

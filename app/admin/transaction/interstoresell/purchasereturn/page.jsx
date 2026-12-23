'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import NumberedPager from '@/components/NumberedPager';
import { useScope } from '@/components/ScopeContext';
import { fmt } from '@/lib/format';

const SCREEN = '/admin/transaction/interstoresell/purchasereturn';

export default function InterStorePurchaseReturnListPage() {
  const router = useRouter();
  const { business, location, finYear, businessReady, locationReady, can } = useScope();
  const scopePending = !businessReady || !locationReady;
  const mayCreate = can(SCREEN, 'create');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [pages, setPages] = useState(1);

  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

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

      const res = await fetch('/api/is-purchase-return?' + qs.toString(), { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load Purchase Returns.');
      setRows(data.rows || []);
      setTotal(Number(data.total || 0));
      setPages(Number(data.totalPages || 1));
    } catch (err) {
      setError(err.message || 'Could not load Purchase Returns.');
    } finally {
      setLoading(false);
    }
  }, [scopePending, business, location, finYear, page, perPage, search, startDate, endDate]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-900">
          {error}
        </div>
      )}

      <div className="card">
        <div className="card-head flex-wrap gap-2">
          <span className="card-title">Interstore Purchase Returns</span>
          <span className="flex-1" />
          <button type="button" className="btn btn-ghost" onClick={load}>
            <Icon name="refresh" size={14} /> Refresh
          </button>
          {mayCreate && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => router.push('/admin/transaction/interstoresell/purchasereturn/add')}
            >
              <Icon name="plus" size={14} /> Add Purchase Return
            </button>
          )}
        </div>

        <div className="card-body space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <input
              type="text"
              className="inp"
              placeholder="Search Return No, Purchase Invoice, Return DC..."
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
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => { setSearch(''); setStartDate(''); setEndDate(''); setPage(1); }}
            >
              Reset Filters
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="dt dt-nowrap-head w-full">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Return No</th>
                  <th>Return Date</th>
                  <th>Purchase Invoice No</th>
                  <th>Supplier Invoice No</th>
                  <th>RDC / Return DC No</th>
                  <th>Sales Return Ref</th>
                  <th>Status</th>
                  <th>Supplier Business</th>
                  <th>Total Qty</th>
                  <th>Taxable Amount</th>
                  <th>GST Amount</th>
                  <th>Net Value</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr><td colSpan={14} className="dt-empty"><span className="spin" /></td></tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr><td colSpan={14} className="dt-empty">NO INTERSTORE PURCHASE RETURNS FOUND.</td></tr>
                )}
                {!loading && rows.map((row) => (
                  <tr key={row._id}>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          className="act-btn act-blue"
                          title="View Purchase Return"
                          onClick={() => router.push('/admin/transaction/interstoresell/purchasereturn/' + row._id)}
                        >
                          <Icon name="eye" size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          title="Print Purchase Return"
                          onClick={() => router.push('/admin/transaction/interstoresell/purchasereturn/' + row._id + '?print=1')}
                        >
                          <Icon name="file" size={14} /> Print
                        </button>
                      </div>
                    </td>
                    <td className="font-semibold">
                      <div>{row.returnNo}</div>
                      {row.autoGeneratedFromSalesReturn && (
                        <div className="mt-0.5 text-[10px] font-medium text-brand">
                          Auto-generated from Warehouse Sales Return
                        </div>
                      )}
                    </td>
                    <td>{fmt('date', row.returnDate)}</td>
                    <td>{row.purchaseInvoiceNo || '—'}</td>
                    <td>{row.supplierInvoiceNo || '—'}</td>
                    <td>{row.returnDeliveryChallanNo || '—'}</td>
                    <td>{row.linkedSalesReturnNo || '—'}</td>
                    <td>{({ pending_receipt: 'Awaiting Receipt', confirmed: 'Confirmed', cancelled: 'Cancelled' })[row.status] || row.status}</td>
                    <td>{row.fromBusinessName || '—'}</td>
                    <td>{row.totalQty}</td>
                    <td>{fmt('amount', row.taxableValue)}</td>
                    <td>{fmt('amount', row.gstAmount)}</td>
                    <td className="font-semibold">{fmt('amount', row.netValue)}</td>
                    <td className="max-w-[200px] truncate" title={row.reason}>{row.reason || '—'}</td>
                  </tr>
                ))}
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

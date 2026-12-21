'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import NumberedPager from '@/components/NumberedPager';
import { useScope } from '@/components/ScopeContext';
import { fmt } from '@/lib/format';

export default function InterStorePurchasesPage() {
  const router = useRouter();
  const { business, location, finYear, businessReady, locationReady } = useScope();
  const scopePending = !businessReady || !locationReady;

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

      const res = await fetch('/api/is-purchases?' + qs.toString(), { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load Interstore Purchases.');
      setRows(data.rows || []);
      setTotal(Number(data.total || 0));
      setPages(Number(data.totalPages || 1));
    } catch (err) {
      setError(err.message || 'Could not load Interstore Purchases.');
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
          <span className="card-title">Interstore Purchases</span>
          <span className="flex-1" />
          <button type="button" className="btn btn-ghost" onClick={load}>
            <Icon name="refresh" size={14} /> Refresh
          </button>
        </div>

        <div className="card-body space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <input
              type="text"
              className="inp"
              placeholder="Search Purchase No, Supplier Invoice, DC No..."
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
                  <th>Purchase Invoice No</th>
                  <th>Supplier Invoice No</th>
                  <th>Supplier Business</th>
                  <th>Delivery Challan No</th>
                  <th>Invoice Date</th>
                  <th>Total Qty</th>
                  <th>Taxable Amount</th>
                  <th>GST Amount</th>
                  <th>Net Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr><td colSpan={11} className="dt-empty"><span className="spin" /></td></tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr><td colSpan={11} className="dt-empty">NO INTERSTORE PURCHASE RECORDS FOUND.</td></tr>
                )}
                {!loading && rows.map((row) => (
                  <tr key={row._id}>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          className="act-btn act-blue"
                          title="View Purchase Invoice"
                          onClick={() => router.push('/admin/transaction/interstoresell/purchases/' + row._id)}
                        >
                          <Icon name="eye" size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          title="Print Purchase Invoice"
                          onClick={() => router.push('/admin/transaction/interstoresell/purchases/' + row._id + '?print=1')}
                        >
                          <Icon name="file" size={14} /> Print
                        </button>
                      </div>
                    </td>
                    <td className="font-semibold">{row.purchaseInvoiceNo}</td>
                    <td>{row.vendorDocNo || '—'}</td>
                    <td>
                      <div>{row.fromBusinessName || '—'}</div>
                      {row.fromLocationName && <div className="text-[11px] text-inkmuted">{row.fromLocationName}</div>}
                    </td>
                    <td>{row.deliveryChallanNo || '—'}</td>
                    <td>{fmt('date', row.purchaseDate)}</td>
                    <td>{row.totalQuantity}</td>
                    <td>{fmt('amount', row.taxableValue)}</td>
                    <td>{fmt('amount', row.gstAmount)}</td>
                    <td className="font-semibold">{fmt('amount', row.netAmount)}</td>
                    <td>
                      <span className={'pill ' + (row.status === 'accepted' ? 'pill-green' : 'pill-grey')}>
                        {row.status === 'accepted' ? 'Accepted' : row.status === 'pending' ? 'Pending acceptance' : row.status}
                      </span>
                    </td>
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

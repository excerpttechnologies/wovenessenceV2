'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import NumberedPager from '@/components/NumberedPager';
import { useScope } from '@/components/ScopeContext';
import { fmt } from '@/lib/format';

const SCREEN = '/admin/transaction/interstoresell/salesreturn';

export default function StoreSalesReturnListPage() {
  const router = useRouter();
  const { business, location, finYear, businessReady, locationReady, can } = useScope();
  const scopePending = !businessReady || !locationReady;
  const mayCreate = can(SCREEN, 'create');
  const mayGenerateEinvoice = can(SCREEN, 'generateEinvoice');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [einvoiceBusyId, setEinvoiceBusyId] = useState('');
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

      const res = await fetch('/api/is-sales-return?' + qs.toString(), { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load Sales Returns.');
      setRows(data.rows || []);
      setTotal(Number(data.total || 0));
      setPages(Number(data.totalPages || 1));
    } catch (err) {
      setError(err.message || 'Could not load Sales Returns.');
    } finally {
      setLoading(false);
    }
  }, [scopePending, business, location, finYear, page, perPage, search, startDate, endDate]);

  useEffect(() => { load(); }, [load]);

  async function generateEinvoice(row) {
    if (einvoiceBusyId) return;
    setEinvoiceBusyId(row._id);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/is-sales-return/${row._id}/einvoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'invoice' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not generate Credit Note E-Invoice.');
      setNotice(`E-Invoice IRN generated for ${row.returnNo}.`);
      await load();
    } catch (err) {
      setError(err.message || 'Could not generate Credit Note E-Invoice.');
      await load();
    } finally {
      setEinvoiceBusyId('');
    }
  }

  return (
    <div className="space-y-4">
      {notice && <div role="status" className="flash flash-ok">{notice}</div>}
      {error && <div role="alert" className="flash flash-err">{error}</div>}

      <div className="card">
        <div className="card-head flex-wrap gap-2">
          <span className="card-title">Inter Store Sales Returns</span>
          <span className="flex-1" />
          <button type="button" className="btn btn-ghost" onClick={load}>
            <Icon name="refresh" size={14} /> Refresh
          </button>
          {mayCreate && (
            <button type="button" className="btn btn-primary" onClick={() => router.push(SCREEN + '/add')}>
              <Icon name="plus" size={14} /> Generate Sales Return
            </button>
          )}
        </div>

        <div className="card-body space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <input
              type="text"
              className="inp"
              placeholder="Search SR No, RDC No, Sales Invoice, PR No..."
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
                  <th>Sales Return No.</th>
                  <th>Return Date</th>
                  <th>RDC No.</th>
                  <th>Returning Branch</th>
                  <th>Original Sales Invoice No.</th>
                  <th>Taxable Amount</th>
                  <th>GST Amount</th>
                  <th>Net Return Amount</th>
                  <th>Linked Purchase Return No.</th>
                  <th>E-Invoice</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr><td colSpan={12} className="dt-empty"><span className="spin" /></td></tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr><td colSpan={12} className="dt-empty">NO INTER STORE SALES RETURNS FOUND.</td></tr>
                )}
                {!loading && rows.map((row) => {
                  const gstAmt = Number(((row.igstTotal || 0) + (row.cgstTotal || 0) + (row.sgstTotal || 0)).toFixed(2));
                  const ei = row.einvoiceSummary || {};
                  const eiStatus = ei.status || '';
                  const hasIrn = Boolean(ei.irn);
                  const canGenRow = mayGenerateEinvoice
                    && row.status === 'confirmed'
                    && row.sourceType !== 'purchaseReturn'
                    && !hasIrn
                    && (!eiStatus || ['PENDING', 'FAILED'].includes(eiStatus));
                  const busyThis = einvoiceBusyId === row._id;
                  return (
                    <tr key={row._id}>
                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            className="act-btn act-blue"
                            title="View Sales Return"
                            onClick={() => router.push(`${SCREEN}/${row._id}`)}
                          >
                            <Icon name="eye" size={12} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title="Print Sales Return"
                            onClick={() => router.push(`${SCREEN}/print/${row._id}`)}
                          >
                            <Icon name="file" size={13} /> Print
                          </button>
                          {hasIrn ? (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              title="View E-Invoice IRN and QR Code"
                              onClick={() => router.push(`${SCREEN}/${row._id}#einvoice`)}
                            >
                              View E-Invoice
                            </button>
                          ) : canGenRow ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={Boolean(einvoiceBusyId)}
                              title={eiStatus === 'FAILED' ? (ei.errorMessage || 'Retry E-Invoice') : 'Generate Credit Note E-Invoice'}
                              onClick={() => generateEinvoice(row)}
                            >
                              {busyThis ? <span className="spin" /> : null}
                              {eiStatus === 'FAILED' ? 'Retry E-Invoice' : 'Generate E-Invoice'}
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td className="font-semibold">{row.returnNo}</td>
                      <td>{fmt('date', row.returnDate)}</td>
                      <td>
                        {row.returnDeliveryChallanId
                          ? <Link className="text-brand underline" href={`/admin/transaction/interstoresell/dcreturn/${row.returnDeliveryChallanId}`}>{row.returnDeliveryChallanNo}</Link>
                          : (row.returnDeliveryChallanNo || '—')}
                      </td>
                      <td>{row.fromLocationId || '—'}</td>
                      <td>{row.salesInvoiceNo || '—'}</td>
                      <td className="text-right">{fmt('amount', row.taxableValue)}</td>
                      <td className="text-right">{fmt('amount', gstAmt)}</td>
                      <td className="text-right font-semibold">{fmt('amount', row.netValue)}</td>
                      <td>
                        {row.linkedPurchaseReturnId
                          ? <Link className="text-brand underline" href={`/admin/transaction/interstoresell/purchasereturn/${row.linkedPurchaseReturnId}`}>{row.linkedPurchaseReturnNo}</Link>
                          : (row.linkedPurchaseReturnNo || '—')}
                      </td>
                      <td>
                        {hasIrn && eiStatus === 'GENERATED' ? (
                          <span className="pill pill-green">IRN Generated</span>
                        ) : eiStatus === 'FAILED' ? (
                          <span className="pill pill-red" title={ei.errorMessage || ''}>Failed</span>
                        ) : eiStatus === 'RECONCILIATION_REQUIRED' ? (
                          <span className="pill pill-red" title={ei.errorMessage || ''}>Reconcile</span>
                        ) : eiStatus === 'CANCELLED' ? (
                          <span className="pill pill-grey">Cancelled</span>
                        ) : eiStatus === 'PROCESSING' || ei.processing ? (
                          <span className="pill pill-blue">Processing</span>
                        ) : (
                          <span className="text-[11.5px] text-inkmuted">—</span>
                        )}
                      </td>
                      <td>
                        <span className="pill pill-green">{row.status || 'Confirmed'}</span>
                      </td>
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

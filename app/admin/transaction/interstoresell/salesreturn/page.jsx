'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import NumberedPager from '@/components/NumberedPager';
import SalesReturnEwayBillDialog from '@/components/SalesReturnEwayBillDialog';
import { useScope } from '@/components/ScopeContext';
import { fmt } from '@/lib/format';

const SCREEN = '/admin/transaction/interstoresell/salesreturn';

export default function StoreSalesReturnListPage() {
  const router = useRouter();
  const { business, location, finYear, businessReady, locationReady, can } = useScope();
  const scopePending = !businessReady || !locationReady;
  const mayCreate = can(SCREEN, 'create');
  const mayDelete = can(SCREEN, 'delete');
  const mayGenerateEinvoice = can(SCREEN, 'generateEinvoice');
  const mayGenerateEwayBill = can(SCREEN, 'generateEwayBill');

  const [rows, setRows] = useState([]);
  const [labels, setLabels] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [einvoiceBusyId, setEinvoiceBusyId] = useState('');
  const [ewbDialogRow, setEwbDialogRow] = useState(null);
  const [cancelBusyId, setCancelBusyId] = useState('');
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
      setLabels(data.labels || {});
      setTotal(Number(data.total || 0));
      setPages(Number(data.pages || data.totalPages || 1));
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

  async function cancelReturn(row) {
    if (cancelBusyId) return;
    const rdcList = (Array.isArray(row.returnDeliveryChallanNos) && row.returnDeliveryChallanNos.length)
      ? row.returnDeliveryChallanNos.join(', ')
      : (row.returnDeliveryChallanNo || 'linked RDC(s)');
    const ok = window.confirm(
      `Cancel Sales Return ${row.returnNo}?\n\n`
      + `• Releases ${rdcList} back to pending so you can reconsolidate them.\n`
      + `• Cancels linked auto Purchase Return ${row.linkedPurchaseReturnNo || ''}.\n`
      + `• Does NOT reverse physical stock (moved on RDC acceptance).\n`
      + `• Document number ${row.returnNo} will NOT be reused.`
    );
    if (!ok) return;
    setCancelBusyId(row._id);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/is-sales-return/${row._id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Cancelled from Sales Return list for reconsolidation' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not cancel Sales Return.');
      setNotice(
        `Cancelled ${row.returnNo}`
        + (data.cancelledPurchaseReturnNo ? ` and ${data.cancelledPurchaseReturnNo}` : '')
        + (data.releasedRdcNos?.length ? `. Released RDC(s): ${data.releasedRdcNos.join(', ')}.` : '.')
      );
      await load();
    } catch (err) {
      setError(err.message || 'Could not cancel Sales Return.');
    } finally {
      setCancelBusyId('');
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
                  <th>E-Way Bill</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr><td colSpan={13} className="dt-empty"><span className="spin" /></td></tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr><td colSpan={13} className="dt-empty">NO INTER STORE SALES RETURNS FOUND.</td></tr>
                )}
                {!loading && rows.map((row) => {
                  const gstAmt = Number(((row.igstTotal || 0) + (row.cgstTotal || 0) + (row.sgstTotal || 0)).toFixed(2));
                  const ei = row.einvoiceSummary || {};
                  const eiStatus = ei.status || '';
                  const hasIrn = Boolean(ei.irn);
                  const ewb = row.ewayBillSummary || {};
                  const ewbStatus = ewb.status || '';
                  const hasEwb = Boolean(ewb.ewbNo && ewbStatus === 'GENERATED');
                  const isCancelled = row.status === 'cancelled';
                  const irnBlocksDelete = hasIrn || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(eiStatus);
                  const ewbBlocksDelete = Boolean(ewb.ewbNo) || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(ewbStatus);
                  const statutoryBlocksDelete = irnBlocksDelete || ewbBlocksDelete;
                  const canGenRow = mayGenerateEinvoice
                    && !isCancelled
                    && row.status === 'confirmed'
                    && row.sourceType !== 'purchaseReturn'
                    && !hasIrn
                    && (!eiStatus || ['PENDING', 'FAILED'].includes(eiStatus));
                  const canGenEwbRow = mayGenerateEwayBill
                    && !isCancelled
                    && row.status === 'confirmed'
                    && row.sourceType !== 'purchaseReturn';
                  const canCancelRow = mayDelete
                    && !isCancelled
                    && row.sourceType !== 'purchaseReturn'
                    && Boolean(row.physicalStockViaRdc);
                  const busyThis = einvoiceBusyId === row._id;
                  const cancelBusyThis = cancelBusyId === row._id;
                  const invNosText = Array.isArray(row.salesInvoiceNos) && row.salesInvoiceNos.length
                    ? row.salesInvoiceNos.join(', ')
                    : (row.salesInvoiceNo || '—');
                  return (
                    <tr key={row._id} className={isCancelled ? 'opacity-65' : undefined}>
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
                              className="btn btn-outline btn-sm border-emerald-300 bg-emerald-50 text-emerald-800"
                              title="View E-Invoice IRN and QR Code"
                              onClick={() => router.push(`${SCREEN}/${row._id}#einvoice`)}
                            >
                              E-Invoice Generated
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
                          {hasEwb ? (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm border-emerald-300 bg-emerald-50 text-emerald-800"
                              title={`View / Print E-Way Bill ${ewb.ewbNo}`}
                              onClick={() => setEwbDialogRow(row)}
                            >
                              E-Way Bill Generated
                            </button>
                          ) : canGenEwbRow ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              title={ewbStatus === 'FAILED' ? (ewb.errorMessage || 'Retry E-Way Bill') : 'Generate Sales Return E-Way Bill'}
                              onClick={() => setEwbDialogRow(row)}
                            >
                              {ewbStatus === 'FAILED' ? 'Retry E-Way Bill' : 'Generate E-Way Bill'}
                            </button>
                          ) : null}
                          {canCancelRow && (
                            <button
                              type="button"
                              className="act-btn act-red"
                              disabled={Boolean(cancelBusyId) || statutoryBlocksDelete}
                              title={irnBlocksDelete
                                ? 'Cannot cancel/delete: an E-Invoice IRN exists for this Sales Return.'
                                : ewbBlocksDelete
                                  ? 'Cannot cancel/delete: an E-Way Bill exists for this Sales Return.'
                                  : 'Cancel Sales Return and release linked RDC(s)'}
                              onClick={() => cancelReturn(row)}
                            >
                              {cancelBusyThis ? <span className="spin" /> : <Icon name="trash" size={12} />}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="font-semibold">{row.returnNo}</td>
                      <td>{fmt('date', row.returnDate)}</td>
                      <td>
                        {(() => {
                          const rdcIds = Array.isArray(row.returnDeliveryChallanIds) && row.returnDeliveryChallanIds.length
                            ? row.returnDeliveryChallanIds
                            : (row.returnDeliveryChallanId ? [row.returnDeliveryChallanId] : []);
                          const rdcNos = Array.isArray(row.returnDeliveryChallanNos) && row.returnDeliveryChallanNos.length
                            ? row.returnDeliveryChallanNos
                            : String(row.returnDeliveryChallanNo || '').split(',').map((s) => s.trim()).filter(Boolean);
                          if (!rdcNos.length) return '—';
                          return (
                            <div className="flex flex-wrap gap-1">
                              {rdcNos.map((no, idx) => {
                                const id = rdcIds[idx] || (rdcNos.length === 1 ? row.returnDeliveryChallanId : '');
                                return id ? (
                                  <Link
                                    key={`${id}-${no}`}
                                    className="text-brand underline"
                                    href={`/admin/transaction/interstoresell/dcreturn/${id}`}
                                  >
                                    {no}{idx < rdcNos.length - 1 ? ',' : ''}
                                  </Link>
                                ) : (
                                  <span key={`${idx}-${no}`}>{no}{idx < rdcNos.length - 1 ? ',' : ''}</span>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </td>
                      <td>{labels[String(row.fromLocationId || '')] || row.fromLocationId || '—'}</td>
                      <td className="max-w-[200px] whitespace-normal">{invNosText}</td>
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
                        {hasEwb ? (
                          <span className="pill pill-green" title={ewb.ewbNo}>EWB Generated</span>
                        ) : ewbStatus === 'FAILED' ? (
                          <span className="pill pill-red" title={ewb.errorMessage || ''}>Failed</span>
                        ) : ewbStatus === 'RECONCILIATION_REQUIRED' ? (
                          <span className="pill pill-red" title={ewb.errorMessage || ''}>Reconcile</span>
                        ) : ewbStatus === 'CANCELLED' ? (
                          <span className="pill pill-grey">Cancelled</span>
                        ) : ewbStatus === 'PROCESSING' ? (
                          <span className="pill pill-blue">Processing</span>
                        ) : (
                          <span className="text-[11.5px] text-inkmuted">—</span>
                        )}
                      </td>
                      <td>
                        <span className={isCancelled ? 'pill pill-grey' : 'pill pill-green'}>
                          {isCancelled ? 'Cancelled' : (row.status || 'Confirmed')}
                        </span>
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

      {ewbDialogRow && (
        <SalesReturnEwayBillDialog
          id={ewbDialogRow._id}
          returnNo={ewbDialogRow.returnNo || ''}
          onClose={() => setEwbDialogRow(null)}
          onChange={load}
        />
      )}
    </div>
  );
}

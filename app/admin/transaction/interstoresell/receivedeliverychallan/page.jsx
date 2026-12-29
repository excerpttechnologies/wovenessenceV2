'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/Icon';
import NumberedPager from '@/components/NumberedPager';
import StoreTradeDocument from '@/components/StoreTradeDocument';
import { useScope } from '@/components/ScopeContext';
import { isCashierRole } from '@/lib/roles';
import { fmt } from '@/lib/format';

const SCREEN = '/admin/transaction/interstoresell/receivedeliverychallan';

const INVOICE_STATUS_LABELS = {
  awaiting_sales_invoice: { label: 'Awaiting Sales Invoice', tone: 'yellow' },
  partially_invoiced: { label: 'Partially Invoiced', tone: 'blue' },
  invoiced: { label: 'Invoiced', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'red' },
  return_challan: { label: 'Return Challan', tone: 'grey' },
};

const RECEIVING_STATUS_LABELS = {
  pending: { label: 'Pending', tone: 'yellow' },
  accepted: { label: 'Accepted', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
};

export default function DeliveryChallanReceivedPage() {
  const { business, location, finYear, businessReady, locationReady, can, user } = useScope();
  const cashier = isCashierRole(user?.role);
  const scopePending = !businessReady || !locationReady;

  const mayAccept = can(SCREEN, 'accept');
  const mayReject = can(SCREEN, 'reject');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [pages, setPages] = useState(1);

  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [receivingStatus, setReceivingStatus] = useState('');
  const [invoiceStatus, setInvoiceStatus] = useState('');

  const [toast, setToast] = useState(null);
  const [viewRow, setViewRow] = useState(null);
  const [acceptTarget, setAcceptTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [acting, setActing] = useState(false);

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
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      if (receivingStatus) qs.set('receivingStatus', receivingStatus);
      if (invoiceStatus) qs.set('invoiceStatus', invoiceStatus);

      const res = await fetch('/api/is-delivery-challan/received?' + qs.toString(), { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load received Delivery Challans.');
      setRows(data.rows || []);
      setTotal(Number(data.total || 0));
      setPages(Number(data.totalPages || 1));
    } catch (err) {
      showToast('err', err.message || 'Could not load received Delivery Challans.');
    } finally {
      setLoading(false);
    }
  }, [scopePending, business, location, finYear, page, perPage, search, startDate, endDate, receivingStatus, invoiceStatus, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  async function confirmAccept() {
    if (!acceptTarget || acting) return;
    setActing(true);
    try {
      const res = await fetch(`/api/is-delivery-challan/${acceptTarget._id}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business, location }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not accept Delivery Challan.');
      const msg = data.purchaseInvoice?.purchaseInvoiceNo
        ? `Accepted ${acceptTarget.dcNo}. Purchase Invoice ${data.purchaseInvoice.purchaseInvoiceNo} is ready.`
        : data.awaitingAllChallans && data.pendingSiblingDcs?.length
          ? `Accepted ${acceptTarget.dcNo}. Consolidated Purchase Invoice will finalize once ${data.pendingSiblingDcs.join(', ')} are accepted.`
          : data.purchaseReturn?.returnNo
            ? `Accepted return ${acceptTarget.dcNo}. Return ${data.purchaseReturn.returnNo} linked.`
            : acceptTarget.returnDispatchMode === 'rdc'
              ? `Accepted Return DC ${acceptTarget.dcNo}. Physical stock received into Warehouse. Click "Generate Sales Return" to finalize financial returns.`
              : `Accepted ${acceptTarget.dcNo}.`;
      showToast('ok', msg);
      setAcceptTarget(null);
      setViewRow(null);
      await load();
    } catch (err) {
      showToast('err', err.message || 'Accept failed.');
    } finally {
      setActing(false);
    }
  }

  async function confirmReject() {
    if (!rejectTarget || acting) return;
    if (!rejectReason.trim()) {
      showToast('err', 'Please enter a rejection reason.');
      return;
    }
    setActing(true);
    try {
      const res = await fetch(`/api/is-delivery-challan/${rejectTarget._id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business, location, reason: rejectReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not reject Delivery Challan.');
      showToast('ok', `Rejected ${rejectTarget.dcNo}. Reason recorded for the sending business.`);
      setRejectTarget(null);
      setRejectReason('');
      setViewRow(null);
      await load();
    } catch (err) {
      showToast('err', err.message || 'Reject failed.');
    } finally {
      setActing(false);
    }
  }

  return (
    <div className="space-y-4">
      {toast && (
        <div
          role="alert"
          className={
            'rounded border px-4 py-2.5 text-sm font-medium ' +
            (toast.tone === 'err'
              ? 'border-red-300 bg-red-50 text-red-900'
              : 'border-green-300 bg-green-50 text-green-900')
          }
        >
          {toast.msg}
        </div>
      )}

      <div className="card">
        <div className="card-head flex-wrap gap-2">
          <span className="card-title">Delivery Challan Received</span>
          <span className="flex-1" />
          <button type="button" className="btn btn-ghost" onClick={load}>
            <Icon name="refresh" size={14} /> Refresh
          </button>
        </div>

        <div className="card-body space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
            <input
              type="text"
              className="inp"
              placeholder="Search DC No, Sales Invoice No, Remarks..."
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
              value={invoiceStatus}
              onChange={(e) => { setInvoiceStatus(e.target.value); setPage(1); }}
            >
              <option value="">All Invoice Statuses</option>
              <option value="awaiting_sales_invoice">Awaiting Sales Invoice</option>
              <option value="partially_invoiced">Partially Invoiced</option>
              <option value="invoiced">Invoiced</option>
              <option value="return_challan">Return Challan</option>
            </select>
            <select
              className="inp"
              value={receivingStatus}
              onChange={(e) => { setReceivingStatus(e.target.value); setPage(1); }}
            >
              <option value="">All Receiving Statuses</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="rejected">Rejected</option>
            </select>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setSearch(''); setStartDate(''); setEndDate('');
                setReceivingStatus(''); setInvoiceStatus(''); setPage(1);
              }}
            >
              Reset Filters
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="dt dt-nowrap-head w-full">
              <thead>
                <tr>
                  <th>Actions</th>
                  <th>DC Number</th>
                  <th>DC Date</th>
                  <th>Sending Business</th>
                  <th>Sending Location</th>
                  <th>Receiving Business</th>
                  <th>Receiving Location</th>
                  <th>Total Items</th>
                  <th>Total Qty</th>
                  <th>Sales Invoice No</th>
                  <th>Invoice Status</th>
                  <th>Receiving Status</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr><td colSpan={12} className="dt-empty"><span className="spin" /></td></tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr><td colSpan={12} className="dt-empty">NO RECEIVED DELIVERY CHALLANS FOUND.</td></tr>
                )}
                {!loading && rows.map((row) => {
                  const invMeta = INVOICE_STATUS_LABELS[row.invoiceStatus] || { label: row.invoiceStatus, tone: 'grey' };
                  const recMeta = RECEIVING_STATUS_LABELS[row.receivingStatus] || { label: row.receivingStatus, tone: 'grey' };
                  return (
                    <tr key={row._id}>
                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            className="act-btn act-blue"
                            title="View Delivery Challan"
                            onClick={() => setViewRow(row)}
                          >
                            <Icon name="eye" size={12} />
                          </button>

                          {row.receivingStatus === 'pending' && mayAccept && (
                            <button
                              type="button"
                              className="btn btn-sm bg-green-600 text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                              disabled={!row.canAct || acting}
                              title={row.waitingMessage || 'Accept Delivery Challan'}
                              onClick={() => setAcceptTarget(row)}
                            >
                              Accept
                            </button>
                          )}

                          {row.receivingStatus === 'pending' && mayReject && !row.warehouseReturnReceipt && (
                            <button
                              type="button"
                              className="btn btn-sm bg-red-600 text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                              disabled={!row.canAct || acting}
                              title={row.waitingMessage || (row.dcType === 'return' ? 'Reject Delivery Challan' : 'Return Delivery Challan')}
                              onClick={() => { setRejectTarget(row); setRejectReason(''); }}
                            >
                              {row.dcType === 'return' ? 'Reject' : 'Return'}
                            </button>
                          )}

                          {row.dcType === 'return' && row.returnDispatchMode === 'rdc' && (
                            <Link
                              href={'/admin/transaction/interstoresell/dcreturn/' + row._id + '?print=1'}
                              className="btn btn-sm"
                              title="Print Return DC"
                            >
                              <Icon name="file" size={12} /> Print
                            </Link>
                          )}

                          {row.dcType === 'return'
                            && row.returnDispatchMode === 'rdc'
                            && row.receivingStatus === 'accepted'
                            && row.financialStatus !== 'completed'
                            && !cashier && (
                              <Link
                                href={'/admin/transaction/interstoresell/salesreturn/add?rdcId=' + row._id}
                                className="btn btn-sm btn-primary"
                              >
                                Generate Sales Return
                              </Link>
                            )}

                          {row.salesReturnId && !cashier && (
                            <Link
                              href={'/admin/transaction/interstoresell/salesreturn/' + row.salesReturnId}
                              className="text-xs font-semibold text-brand underline"
                            >
                              SR: {row.salesReturnNo}
                            </Link>
                          )}

                        </div>
                        {!cashier && row.purchaseInvoices?.map(invoice => (
                          <div key={invoice.id} className="mt-1 whitespace-nowrap text-xs">
                            <Link
                              href={'/admin/transaction/interstoresell/purchases/' + invoice.id}
                              className="font-semibold text-brand underline"
                            >
                              {invoice.number}
                            </Link>
                            {['pending', 'rejected'].includes(invoice.status) && (
                              <span className="ml-1 capitalize text-inkmuted">({invoice.status})</span>
                            )}
                          </div>
                        ))}
                        {!cashier && row.purchaseInvoiceLinkMissing && (
                          <div className="mt-1 text-[11px] text-amber-700">Purchase invoice link missing</div>
                        )}
                        {row.waitingMessage && row.receivingStatus === 'pending' && (
                          <div className="mt-1 text-[11px] text-amber-700">{row.waitingMessage}</div>
                        )}
                      </td>
                      <td className="font-semibold">
                        <div>{row.dcNo}</div>
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {row.dcType === 'return' ? (
                            <span className="pill pill-yellow text-[10px]">Return DC (RDC)</span>
                          ) : (
                            <span className="pill pill-blue text-[10px]">Normal DC</span>
                          )}
                        </div>
                        {row.dcType === 'return' && row.originalDcNos?.length > 0 && (
                          <div className="mt-0.5 text-[10.5px] font-normal text-inkmuted">
                            Orig DC: {row.originalDcNos.join(', ')}
                          </div>
                        )}
                        {row.dcType === 'return' && row.returnReason && (
                          <div className="mt-0.5 max-w-[200px] truncate text-[10.5px] font-normal text-inkmuted" title={row.returnReason}>
                            Reason: {row.returnReason}
                          </div>
                        )}
                      </td>
                      <td>{fmt('date', row.dcDate)}</td>
                      <td>{row.fromBusinessName || '—'}</td>
                      <td>{row.fromLocationName || '—'}</td>
                      <td>{row.toBusinessName || '—'}</td>
                      <td>{row.toLocationName || '—'}</td>
                      <td>{row.itemCount}</td>
                      <td>{row.totalQty}</td>
                      <td>{row.salesInvoiceNo || '—'}</td>
                      <td>
                        <span className={'pill pill-' + invMeta.tone}>{invMeta.label}</span>
                      </td>
                      <td>
                        <div className="flex flex-col gap-0.5">
                          <span className={'pill pill-' + recMeta.tone}>{recMeta.label}</span>
                          {row.rejectionReason && (
                            <span className="max-w-[180px] truncate text-[11px] text-danger" title={row.rejectionReason}>
                              {row.rejectionReason}
                            </span>
                          )}
                        </div>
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

      {/* View Delivery Challan Modal */}
      {viewRow && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onMouseDown={() => setViewRow(null)}
        >
          <div className="my-4 w-full max-w-6xl space-y-3" onMouseDown={(e) => e.stopPropagation()}>
            <StoreTradeDocument kind="challan" id={viewRow._id} onClose={() => setViewRow(null)} />
            {viewRow.receivingStatus === 'pending' && (
              <div className="card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="text-sm text-inkmuted">
                  {viewRow.waitingMessage || 'Review items and linked Sales Invoice before accepting or rejecting.'}
                </div>
                <div className="flex items-center gap-2">
                  {viewRow.dcType === 'return' && viewRow.returnDispatchMode === 'rdc' && (
                    <Link className="btn btn-outline" href={'/admin/transaction/interstoresell/dcreturn/' + viewRow._id + '?print=1'}>
                      Print RDC
                    </Link>
                  )}
                  {mayReject && !viewRow.warehouseReturnReceipt && (
                    <button
                      type="button"
                      className="btn bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                      disabled={!viewRow.canAct || acting}
                      onClick={() => { setRejectTarget(viewRow); setRejectReason(''); }}
                    >
                      {viewRow.dcType === 'return' ? 'Reject' : 'Return'}
                    </button>
                  )}
                  {mayAccept && (
                    <button
                      type="button"
                      className="btn bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                      disabled={!viewRow.canAct || acting}
                      onClick={() => setAcceptTarget(viewRow)}
                    >
                      Accept
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Accept Confirmation Modal */}
      {acceptTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={() => !acting && setAcceptTarget(null)}
        >
          <div className="card w-full max-w-md" onMouseDown={(e) => e.stopPropagation()}>
            <div className="card-head">
              <span className="card-title">Accept Delivery Challan</span>
            </div>
            <div className="card-body space-y-3 text-sm">
              <p>
                Accept <strong>{acceptTarget.dcNo}</strong>
                {acceptTarget.salesInvoiceNo ? <> against Sales Invoice <strong>{acceptTarget.salesInvoiceNo}</strong></> : null}?
              </p>
              <p className="text-xs text-inkmuted">
                {cashier ? 'Confirm receipt at this location.' : acceptTarget.dcType === 'return'
                  ? 'Accepting this return Delivery Challan reconciles the returned goods back into warehouse stock without duplicate entries.'
                  : 'Acceptance makes the received quantities available at this location and updates the linked Purchase Invoice.'}
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn btn-ghost" disabled={acting} onClick={() => setAcceptTarget(null)}>
                  Cancel
                </button>
                <button type="button" className="btn bg-green-600 text-white hover:bg-green-700" disabled={acting} onClick={confirmAccept}>
                  {acting ? 'Accepting...' : 'Confirm Accept'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Confirmation Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={() => !acting && setRejectTarget(null)}
        >
          <div className="card w-full max-w-md" onMouseDown={(e) => e.stopPropagation()}>
            <div className="card-head">
              <span className="card-title">{rejectTarget.dcType === 'return' ? 'Reject' : 'Return'} Delivery Challan ({rejectTarget.dcNo})</span>
            </div>
            <div className="card-body space-y-3 text-sm">
              <p className="text-xs text-inkmuted">
                Rejecting records your reason for the sending business so authorized reversal or return steps can be taken cleanly.
              </p>
              <div>
                <label className="mb-1 block text-xs font-semibold">Rejection Reason *</label>
                <textarea
                  className="inp w-full"
                  rows={3}
                  placeholder="Enter reason for rejection..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" className="btn btn-ghost" disabled={acting} onClick={() => setRejectTarget(null)}>
                  Cancel
                </button>
                <button type="button" className="btn bg-red-600 text-white hover:bg-red-700" disabled={acting} onClick={confirmReject}>
                  {acting ? 'Saving...' : rejectTarget.dcType === 'return' ? 'Confirm Reject' : 'Confirm Return'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

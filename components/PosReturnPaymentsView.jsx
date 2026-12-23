'use client';
import { useEffect, useState } from 'react';
import { isPosCreditMode } from '@/lib/posFinancials';
import { round2 } from '@/lib/posRounding';

/* POS Return Payments - the refund and exchange settlement of one POS return.

   Opened in a popup from the View Payments button on a POS Return row. It
   reads the return itself from /api/sell-pos-return/<id>, never the original
   sale, so the refund rows and exchange settlement shown here belong to the
   selected credit note.

   Read-only: there is no Edit Payment, no PUT and no payment dialog. Refunds
   and exchange settlements are immutable once the return is raised. */

const money = (value) => {
  const n = round2(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};

const dateTime = (value) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleString('en-GB', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
  });
};

const methodSum = (rows, match) => round2((rows || [])
  .filter((row) => match(String(row?.method || '').toLowerCase()))
  .reduce((total, row) => total + round2(row.amount), 0));

export default function PosReturnPaymentsView({ id, onBack, backLabel = 'Close' }) {
  const [doc, setDoc] = useState(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setDoc(null);
    setLoadError('');
    if (!id) {
      setLoadError('Missing POS return ID.');
      return () => controller.abort();
    }
    fetch('/api/sell-pos-return/' + encodeURIComponent(id), { cache: 'no-store', signal: controller.signal })
      .then(async (r) => {
        const data = await r.json().catch(() => null);
        if (!r.ok) throw new Error(data?.error || (r.status === 404 ? 'POS return not found.' : `Failed to load POS return (${r.status}).`));
        if (!data?.doc) throw new Error('POS return not found.');
        setDoc(data.doc);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setLoadError(err?.message || 'Failed to load POS return payments.');
      });
    return () => controller.abort();
  }, [id]);

  if (loadError) {
    return (
      <div className="p-6 space-y-3">
        <div className="text-sm font-medium text-danger">{loadError}</div>
        {onBack && <button type="button" className="btn" onClick={onBack}>{backLabel}</button>}
      </div>
    );
  }
  if (!doc) return <div className="p-6">Loading return payments...</div>;

  const details = doc.details || {};
  const summary = doc.refundSummary || {};
  const returnDate = doc.date || doc.createdAt;
  const creditMode = summary.creditMode ?? isPosCreditMode(doc.refundMode);
  const totalAmount = round2(summary.totalReturnAmount ?? doc.totalAmount);
  const refundedAmount = round2(summary.refundedAmount ?? (creditMode ? 0 : doc.refundAmount));
  const remainingRefund = round2(summary.remainingRefund ?? 0);
  const customerCredit = round2(summary.customerCreditAmount ?? doc.customerCreditAmount);
  const exchangeAdjustment = round2(summary.exchangeAdjustmentAmount ?? 0);
  const exchangeCollected = round2(summary.exchangeAdditionalCollected ?? 0);
  const exchangeRefundAmount = round2(summary.exchangeRefundAmount ?? 0);
  const refundStatus = summary.refundStatus || doc.paymentStatus || '-';
  const exchange = doc.exchangeInvoice || null;

  const refundRows = (Array.isArray(doc.refundPayments) ? doc.refundPayments : [])
    .filter((row) => Number(row?.amount || 0) > 0);
  const exchangePayments = (Array.isArray(exchange?.payments) ? exchange.payments : [])
    .filter((row) => Number(row?.amount || 0) > 0);
  const exchangeRefundRows = (Array.isArray(doc.exchangeRefundPayments) ? doc.exchangeRefundPayments : [])
    .filter((row) => Number(row?.amount || 0) > 0);

  const cashRefund = methodSum(refundRows, (m) => m.includes('cash'));
  const upiRefund = methodSum(refundRows, (m) => m.includes('upi') || m.includes('gpay') || m.includes('phonepe') || m.includes('paytm'));
  const cardRefund = methodSum(refundRows, (m) => m.includes('card'));
  const otherRefund = round2(Math.max(0, refundRows.reduce((total, row) => total + round2(row.amount), 0) - cashRefund - upiRefund - cardRefund));
  const refundModeText = [...new Set(refundRows.map((row) => String(row.method || '').trim()).filter(Boolean))].join(', ')
    || doc.refundMode || '-';
  const referenceText = [...new Set(refundRows.map((row) => String(row.reference || '').trim()).filter(Boolean))].join(', ') || '-';

  // The API already merges any exchange-side refund into refundPayments once,
  // so the main table reads only that list and never counts a refund twice.
  const allSettlementRows = refundRows.map((row) => ({ ...row, kind: 'Refund' }));

  return (
    <div className="bg-[#e8edf6] p-4 md:p-6">
      <div className="mb-5 flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">POS Return Payments</h1>
        <div className="flex items-center gap-2">
          {onBack && <button type="button" className="btn" onClick={onBack}>{backLabel}</button>}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <section className="card p-4">
          <h2 className="border-b border-line pb-3 font-semibold">Return Info</h2>
          <div className="space-y-1 pt-3 text-[13px]">
            <div><b>Business:</b> {details.businessName || '-'}</div>
            <div><b>Location:</b> {details.locationName || '-'}</div>
            <div><b>Return Invoice:</b> {doc.invoiceNo || '-'}</div>
            <div><b>Original Invoice:</b> {doc.parentInvoice || details.parentInvoice || '-'}</div>
            <div><b>Transaction Date &amp; Time:</b> {dateTime(returnDate)}</div>
            <div><b>Processed By:</b> {details.processedBy || doc.processedBy || '-'}</div>
            <div><b>Refund Status:</b> {refundStatus}</div>
          </div>
        </section>

        <section className="card p-4">
          <h2 className="border-b border-line pb-3 font-semibold">Refund Info</h2>
          <div className="space-y-1 pt-3 text-[13px]">
            <div><b>Total Return Amount:</b> ₹{money(totalAmount)}</div>
            <div><b>Refunded Amount:</b> ₹{money(refundedAmount)}</div>
            <div><b>Refund Payment Method:</b> {refundModeText}</div>
            {cashRefund > 0 && <div><b>Cash Refund:</b> ₹{money(cashRefund)}</div>}
            {upiRefund > 0 && <div><b>UPI Refund:</b> ₹{money(upiRefund)}</div>}
            {cardRefund > 0 && <div><b>Card Refund:</b> ₹{money(cardRefund)}</div>}
            {otherRefund > 0 && <div><b>Other Refund:</b> ₹{money(otherRefund)}</div>}
            {customerCredit > 0 && <div><b>Customer Credit / Credit Note:</b> ₹{money(customerCredit)}</div>}
            {exchangeAdjustment > 0 && <div><b>Exchange Adjustment:</b> ₹{money(exchangeAdjustment)}</div>}
            {exchangeCollected > 0 && <div><b>Additional Collected in Exchange:</b> ₹{money(exchangeCollected)}</div>}
            {exchangeRefundAmount > 0 && <div><b>Exchange Refund Amount:</b> ₹{money(exchangeRefundAmount)}</div>}
            {remainingRefund > 0 && <div className="text-danger"><b>Remaining Refund:</b> ₹{money(remainingRefund)}</div>}
            <div><b>Payment Reference:</b> {referenceText}</div>
            <div><b>Status:</b> {refundStatus}</div>
          </div>
        </section>

        <section className="card p-4">
          <h2 className="border-b border-line pb-3 font-semibold">Customer Info</h2>
          <div className="space-y-1 pt-3 text-[13px]">
            <div><b>Name:</b> {details.customerName || doc.customerName || 'Walk-in Customer'}</div>
            <div><b>Contact:</b> {details.customerContact || doc.customerContact || '-'}</div>
            <div><b>Email:</b> {details.customerEmail || '-'}</div>
            <div><b>Address:</b> {details.customerAddress || '-'}</div>
          </div>
        </section>
      </div>

      <div className="card mt-5 overflow-x-auto p-0">
        <table className="dt">
          <thead>
            <tr>
              {['Sl No', 'Date', 'Type', 'Reference', 'Amount', 'Refund Method', 'Payment Note', 'Return Invoice'].map((x) => <th key={x}>{x}</th>)}
            </tr>
          </thead>
          <tbody>
            {allSettlementRows.length ? allSettlementRows.map((row, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{dateTime(row.date || returnDate)}</td>
                <td>{row.kind}</td>
                <td>{row.reference || '-'}</td>
                <td>₹{money(row.amount)}</td>
                <td>{row.method || '-'}</td>
                <td>{row.note || '-'}</td>
                <td>{doc.invoiceNo || '-'}</td>
              </tr>
            )) : <tr><td colSpan="8" className="dt-empty">No refund payments recorded.</td></tr>}
          </tbody>
          {allSettlementRows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan="4" className="text-right font-bold">Total Refunded</td>
                <td className="font-bold">₹{money(refundedAmount)}</td>
                <td colSpan="3" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {(exchange || details.exchangeInvoiceNo || doc.exchangeInvoiceNo) && (
        <>
          <div className="card mt-5 p-4">
            <h2 className="border-b border-line pb-3 font-semibold">Exchange Settlement</h2>
            <div className="grid gap-1 pt-3 text-[13px] md:grid-cols-2">
              <div><b>Exchange Invoice:</b> {exchange?.invoiceNo || details.exchangeInvoiceNo || doc.exchangeInvoiceNo || '-'}</div>
              {exchange?.date || exchange?.createdAt ? <div><b>Exchange Date:</b> {dateTime(exchange.date || exchange.createdAt)}</div> : null}
              {exchange && Number(exchange.exchangeReplacementAmount || 0) > 0 && <div><b>Replacement Amount:</b> ₹{money(exchange.exchangeReplacementAmount)}</div>}
              {exchangeAdjustment > 0 && <div><b>Exchange Credit Applied:</b> ₹{money(exchangeAdjustment)}</div>}
              {exchangeCollected > 0 && <div><b>Additional Amount Collected:</b> ₹{money(exchangeCollected)}</div>}
              {exchangeRefundAmount > 0 && <div><b>Exchange Refund Amount:</b> ₹{money(exchangeRefundAmount)}</div>}
              {exchange?.paymentStatus ? <div><b>Exchange Payment Status:</b> {exchange.paymentStatus}</div> : null}
            </div>
          </div>

          {exchange && (
            <div className="card mt-5 overflow-x-auto p-0">
              <table className="dt">
                <thead>
                  <tr>
                    {['Sl No', 'Date', 'Type', 'Reference', 'Amount', 'Payment Method', 'Payment Note', 'Exchange Invoice'].map((x) => <th key={x}>{x}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {[...exchangePayments.map((row) => ({ ...row, kind: 'Collected' })), ...exchangeRefundRows.map((row) => ({ ...row, kind: 'Refund' }))].length ? (
                    [...exchangePayments.map((row) => ({ ...row, kind: 'Collected' })), ...exchangeRefundRows.map((row) => ({ ...row, kind: 'Refund' }))].map((row, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td>{dateTime(row.date || exchange.date || exchange.createdAt)}</td>
                        <td>{row.kind}</td>
                        <td>{row.reference || '-'}</td>
                        <td>₹{money(row.amount)}</td>
                        <td>{row.method || '-'}</td>
                        <td>{row.note || '-'}</td>
                        <td>{exchange.invoiceNo || '-'}</td>
                      </tr>
                    ))
                  ) : <tr><td colSpan="8" className="dt-empty">No exchange payments recorded.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <div className="mt-4 text-[11px] text-inkmuted">Read-only return payments. Refund and payment details cannot be modified from this view.</div>
    </div>
  );
}

'use client';
import { useEffect, useState } from 'react';
import BarcodeSvg from '@/components/BarcodeSvg';
import Icon from '@/components/Icon';
import ProductImage from '@/components/ProductImage';
import { returnInvoiceTax } from '@/lib/posReturnInvoice';
import { isPosCreditMode } from '@/lib/posFinancials';
import { round2 } from '@/lib/posRounding';

/* View POS Return - the read-only body of one POS credit note.

   Shared by the popup the POS list opens from its View Bill button for a
   return row. It reads the return itself from /api/sell-pos-return/<id>, never
   the original sale, so the returned lines, refund settlement and linked
   exchange shown here belong to the selected credit note.

   Read-only: there is no edit, delete or payment action, only Close and Print
   (the existing return print preview in a new tab). */

const money = (value) => {
  const n = round2(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};
const money2 = (value) => round2(value).toFixed(2);
const gstPct = (value) => String(Math.round(Number(value || 0) * 100) / 100);

const dateTime = (value) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleString('en-GB', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
  });
};

export default function PosReturnView({ id, onBack, backLabel = 'Close' }) {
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
        setLoadError(err?.message || 'Failed to load POS return.');
      });
    return () => controller.abort();
  }, [id]);

  if (loadError) {
    return (
      <div className="p-6 space-y-3">
        <div className="text-sm font-medium text-red-600">{loadError}</div>
        {onBack && <button type="button" className="btn" onClick={onBack}>{backLabel}</button>}
      </div>
    );
  }
  if (!doc) return <div className="p-6">Loading POS return...</div>;

  const details = doc.details || {};
  const summary = doc.refundSummary || {};
  const items = Array.isArray(doc.items) ? doc.items : [];
  const refundRows = Array.isArray(doc.refundPayments) ? doc.refundPayments : [];
  const exchange = doc.exchangeInvoice || null;
  const exchangePayments = Array.isArray(exchange?.payments) ? exchange.payments : [];
  const exchangeRefunds = Array.isArray(exchange?.exchangeRefundPayments) ? exchange.exchangeRefundPayments : [];
  const creditMode = summary.creditMode ?? isPosCreditMode(doc.refundMode);
  const totalAmount = round2(summary.totalReturnAmount ?? doc.totalAmount);
  const refundedAmount = round2(summary.refundedAmount ?? (creditMode ? 0 : doc.refundAmount));
  const customerCredit = round2(summary.customerCreditAmount ?? doc.customerCreditAmount);
  const remainingRefund = round2(summary.remainingRefund ?? 0);
  const exchangeAdjustment = round2(summary.exchangeAdjustmentAmount ?? 0);
  const exchangeCollected = round2(summary.exchangeAdditionalCollected ?? 0);
  const exchangeRefundAmount = round2(summary.exchangeRefundAmount ?? 0);
  const totalQty = Math.round(items.reduce((sum, item) => sum + Math.abs(Number(item?.qty || 0)), 0) * 1000) / 1000;
  const tax = returnInvoiceTax(doc);
  const returnDate = doc.date || doc.createdAt;

  const lineAmount = (item) => {
    const stored = Number(item?.netAmount ?? item?.lineTotal ?? NaN);
    return Number.isFinite(stored) ? stored : Number(item?.rsp || 0) * Number(item?.qty || 0) * (1 - Number(item?.discountPct || 0) / 100);
  };
  const lineTax = (item) => {
    const saved = Number(item?.taxAmount ?? NaN);
    if (Number.isFinite(saved)) return saved;
    const net = lineAmount(item);
    return net - net / (1 + Number(item?.gst || 0) / 100);
  };

  return (
    <div className="p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-lg font-bold">View POS Return</h1>
        <div className="flex items-center gap-4">
          {doc.invoiceNo && (
            <div className="text-center">
              <BarcodeSvg value={doc.invoiceNo} height={38} displayValue className="block h-[50px] w-[180px]" />
              <div className="text-[10px] text-inkmuted">Return invoice number</div>
            </div>
          )}
          <button
            type="button"
            title="Print return bill"
            aria-label="Print return bill"
            className="flex h-9 w-9 items-center justify-center rounded bg-[#4b5563] text-white hover:bg-[#374151]"
            onClick={() => window.open('/admin/transaction/sell/pos-return/print/' + encodeURIComponent(id) + '?source=pos', '_blank')}
          >
            <Icon name="printer" size={18} />
          </button>
          {onBack && <button type="button" className="btn" onClick={onBack}>{backLabel}</button>}
        </div>
      </div>

      <div className="grid gap-2 border-b border-line pb-4 text-[13px] md:grid-cols-2">
        <div><b>Return Invoice No:</b> {doc.invoiceNo || '-'}</div>
        <div><b>Original Invoice No:</b> {doc.parentInvoice || details.parentInvoice || '-'}</div>
        <div><b>Return Date:</b> {dateTime(returnDate)}</div>
        <div><b>Payment Status:</b> {summary.refundStatus || doc.paymentStatus || '-'}</div>
        <div><b>Business:</b> {details.businessName || '-'}</div>
        <div><b>Location:</b> {details.locationName || '-'}</div>
        <div><b>Customer:</b> {details.customerName || doc.customerName || 'Walk-in Customer'}</div>
        <div><b>Customer Contact:</b> {details.customerContact || doc.customerContact || '-'}</div>
        <div><b>Customer Email:</b> {details.customerEmail || '-'}</div>
        <div><b>Customer Code:</b> {details.customerCode || '-'}</div>
        <div className="md:col-span-2"><b>Customer Address:</b> {details.customerAddress || '-'}</div>
        <div><b>Processed By:</b> {details.processedBy || doc.processedBy || '-'}</div>
        <div><b>Reason:</b> {doc.reason || '-'}</div>
        {(details.exchangeInvoiceNo || doc.exchangeInvoiceNo) && (
          <div><b>Exchange Invoice:</b> {details.exchangeInvoiceNo || exchange?.invoiceNo || doc.exchangeInvoiceNo || '-'}</div>
        )}
        {doc.notes && <div className="md:col-span-2"><b>Notes:</b> {doc.notes}</div>}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 text-[12px]">
        <span className="rounded border border-line bg-[#eef1f7] px-2 py-1 font-semibold">{items.length} Item{items.length === 1 ? '' : 's'}</span>
        <span className="rounded border border-line bg-[#eef1f7] px-2 py-1">Total Qty: <b>{totalQty}</b></span>
        <span className="rounded border border-line bg-[#eef1f7] px-2 py-1">Total Return: <b>₹{money(totalAmount)}</b></span>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="dt">
          <thead>
            <tr>
              {['Image', 'Barcode No / Item Name', 'Item Code', 'HSN', 'GST (%)', 'Quantity', 'Rate', 'Discount', 'Taxable', 'Tax Amount', 'Subtotal'].map((x) => (
                <th key={x}>{x === 'Barcode No / Item Name' ? <>Barcode No<br />/ Item Name</> : x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.length ? items.map((item, i) => {
              const net = lineAmount(item);
              const taxLine = lineTax(item);
              const taxable = item.taxableAmount != null ? Number(item.taxableAmount) : net - taxLine;
              const discount = item.discountAmount ?? item.discountAmt ?? (Number(item.rsp || 0) * Number(item.qty || 0) * Number(item.discountPct || 0) / 100);
              return (
                <tr key={i}>
                  <td><ProductImage src={item.image} alt={item.itemName || item.name || item.itemCode} size={52} /></td>
                  <td>
                    <div className="font-mono text-[12px] font-semibold text-red-700">{item.barcodeNo || item.barcode || '-'}</div>
                    <div className="text-[12px] text-inkmuted">{item.itemName || item.name || item.description || '-'}</div>
                  </td>
                  <td>{item.code || item.itemCode || '-'}</td>
                  <td>{item.hsn || '-'}</td>
                  <td>{gstPct(item.gst)}</td>
                  <td className="font-semibold text-red-700">{item.qty ?? '-'} {item.uom || item.uomType || ''}</td>
                  <td>{money(item.rate ?? item.unitRate ?? item.rsp)}</td>
                  <td>
                    {item.discountPct != null && item.discountPct !== '' ? gstPct(item.discountPct) + '%' : '-'}
                    {Number(discount || 0) > 0 && <div className="text-[11px] text-inkmuted">₹{money2(discount)}</div>}
                  </td>
                  <td>{money2(taxable)}</td>
                  <td>{money2(taxLine)}</td>
                  <td className="font-semibold text-red-700">{money2(net)}</td>
                </tr>
              );
            }) : <tr><td colSpan="11" className="dt-empty">No returned items recorded.</td></tr>}
          </tbody>
          <tfoot>
            <tr><td colSpan="10" className="text-right font-bold">Total Return Amount</td><td className="font-bold">₹{money2(totalAmount)}</td></tr>
          </tfoot>
        </table>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="overflow-x-auto">
          <h2 className="mb-2 flex items-center justify-between font-semibold">
            Refund &amp; Exchange Settlement
            <span className="rounded border border-line bg-[#eef1f7] px-2 py-0.5 text-[11px] font-semibold">{summary.refundStatus || doc.paymentStatus || '-'}</span>
          </h2>
          <table className="dt">
            <tbody>
              <tr><td>Total Return Amount</td><td className="text-right">₹{money2(totalAmount)}</td></tr>
              <tr><td>Actual Refunded Amount</td><td className="text-right">₹{money2(refundedAmount)}</td></tr>
              {customerCredit > 0 && <tr><td>Customer Credit / Credit Note</td><td className="text-right">₹{money2(customerCredit)}</td></tr>}
              <tr><td>Refund Payment Mode</td><td className="text-right">{doc.refundMode || '-'}</td></tr>
              <tr><td>Refund Status</td><td className="text-right">{summary.refundStatus || doc.paymentStatus || '-'}</td></tr>
              {remainingRefund > 0 && <tr className="font-semibold text-red-700"><td>Remaining Refund</td><td className="text-right">₹{money2(remainingRefund)}</td></tr>}
              {exchangeAdjustment > 0 && <tr><td>Exchange Adjustment (Credit Applied)</td><td className="text-right">₹{money2(exchangeAdjustment)}</td></tr>}
              {exchangeCollected > 0 && <tr><td>Additional Amount Collected in Exchange</td><td className="text-right">₹{money2(exchangeCollected)}</td></tr>}
              {exchangeRefundAmount > 0 && <tr><td>Exchange Refund Amount</td><td className="text-right">₹{money2(exchangeRefundAmount)}</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto">
          <h2 className="mb-2 flex items-center justify-between font-semibold">
            Refund Payments
            <span className="rounded border border-line bg-[#eef1f7] px-2 py-0.5 text-[11px] font-semibold">{refundRows.length} Entr{refundRows.length === 1 ? 'y' : 'ies'}</span>
          </h2>
          <table className="dt">
            <thead><tr>{['Date', 'Amount', 'Refund Method', 'Reference', 'Note'].map((x) => <th key={x}>{x}</th>)}</tr></thead>
            <tbody>
              {refundRows.length ? refundRows.map((row, i) => (
                <tr key={i}>
                  <td>{dateTime(row.date || returnDate)}</td>
                  <td>₹{money2(row.amount)}</td>
                  <td>{row.method || '-'}</td>
                  <td>{row.reference || '-'}</td>
                  <td>{row.note || '-'}</td>
                </tr>
              )) : <tr><td colSpan="5" className="dt-empty">No cash refund payments recorded.</td></tr>}
            </tbody>
            {refundRows.length > 0 && (
              <tfoot><tr><td className="text-right font-bold">Total Refunded</td><td className="font-bold">₹{money2(refundedAmount)}</td><td colSpan="3" /></tr></tfoot>
            )}
          </table>
        </div>
      </div>

      {exchange && (
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <div className="overflow-x-auto">
            <h2 className="mb-2 flex items-center justify-between font-semibold">
              Exchange Invoice
              <span className="rounded border border-line bg-[#eef1f7] px-2 py-0.5 text-[11px] font-semibold">{exchange.invoiceNo || '-'}</span>
            </h2>
            <table className="dt">
              <tbody>
                <tr><td>Exchange Invoice No</td><td className="text-right">{exchange.invoiceNo || '-'}</td></tr>
                <tr><td>Exchange Date</td><td className="text-right">{dateTime(exchange.date || exchange.createdAt)}</td></tr>
                <tr><td>Replacement Amount</td><td className="text-right">{Number(exchange.exchangeReplacementAmount || 0) > 0 ? '₹' + money2(exchange.exchangeReplacementAmount) : '-'}</td></tr>
                <tr><td>Exchange Credit Applied</td><td className="text-right">₹{money2(exchange.exchangeCreditAmount)}</td></tr>
                <tr><td>Additional Amount Collected</td><td className="text-right">₹{money2(exchangeCollected)}</td></tr>
                <tr><td>Exchange Payment Status</td><td className="text-right">{exchange.paymentStatus || '-'}</td></tr>
              </tbody>
            </table>
          </div>
          <div className="overflow-x-auto">
            <h2 className="mb-2 flex items-center justify-between font-semibold">
              Exchange Payments
              <span className="rounded border border-line bg-[#eef1f7] px-2 py-0.5 text-[11px] font-semibold">{exchangePayments.length + exchangeRefunds.length} Entr{(exchangePayments.length + exchangeRefunds.length) === 1 ? 'y' : 'ies'}</span>
            </h2>
            <table className="dt">
              <thead><tr>{['Type', 'Date', 'Amount', 'Method', 'Reference', 'Note'].map((x) => <th key={x}>{x}</th>)}</tr></thead>
              <tbody>
                {[...exchangePayments.map((row) => ({ ...row, kind: 'Collected' })), ...exchangeRefunds.map((row) => ({ ...row, kind: 'Refund' }))].length ? (
                  [...exchangePayments.map((row) => ({ ...row, kind: 'Collected' })), ...exchangeRefunds.map((row) => ({ ...row, kind: 'Refund' }))].map((row, i) => (
                    <tr key={i}>
                      <td>{row.kind}</td>
                      <td>{dateTime(row.date || exchange.date || exchange.createdAt)}</td>
                      <td>₹{money2(row.amount)}</td>
                      <td>{row.method || '-'}</td>
                      <td>{row.reference || '-'}</td>
                      <td>{row.note || '-'}</td>
                    </tr>
                  ))
                ) : <tr><td colSpan="6" className="dt-empty">No exchange payments recorded.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="overflow-x-auto">
          <h2 className="mb-2 flex items-center justify-between font-semibold">
            Tax Summary
            <span className="rounded border border-line bg-[#eef1f7] px-2 py-0.5 text-[11px] font-semibold">{doc.invoiceNo || '-'}</span>
          </h2>
          <table className="dt">
            <thead>
              <tr>
                <th>HSN</th>
                <th className="text-right">GST %</th>
                <th className="text-right">Taxable</th>
                <th className="text-right">CGST</th>
                <th className="text-right">SGST</th>
                {tax.hasIgst && <th className="text-right">IGST</th>}
                <th className="text-right">Total Tax</th>
              </tr>
            </thead>
            <tbody>
              {tax.rows.length ? tax.rows.map((row) => (
                <tr key={row.key}>
                  <td>{row.hsn}</td>
                  <td className="text-right">{row.rate == null ? '-' : gstPct(row.rate)}</td>
                  <td className="text-right">{row.taxable == null ? '-' : '₹' + money2(row.taxable)}</td>
                  <td className="text-right">{row.cgst == null ? '-' : '₹' + money2(row.cgst)}</td>
                  <td className="text-right">{row.sgst == null ? '-' : '₹' + money2(row.sgst)}</td>
                  {tax.hasIgst && <td className="text-right">{row.igst == null ? '-' : '₹' + money2(row.igst)}</td>}
                  <td className="text-right">{row.tax == null ? '-' : '₹' + money2(row.tax)}</td>
                </tr>
              )) : <tr><td colSpan={tax.hasIgst ? 7 : 6} className="dt-empty">No tax lines recorded.</td></tr>}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan="2" className="text-right font-bold">Totals</td>
                <td className="text-right font-bold">{tax.totals.taxable == null ? '-' : '₹' + money2(tax.totals.taxable)}</td>
                <td className="text-right">{tax.totals.cgst == null ? '-' : '₹' + money2(tax.totals.cgst)}</td>
                <td className="text-right">{tax.totals.sgst == null ? '-' : '₹' + money2(tax.totals.sgst)}</td>
                {tax.hasIgst && <td className="text-right">{tax.totals.igst == null ? '-' : '₹' + money2(tax.totals.igst)}</td>}
                <td className="text-right font-bold">{tax.totals.tax == null ? '-' : '₹' + money2(tax.totals.tax)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div>
          <h2 className="mb-2 font-semibold">Amount Summary</h2>
          <table className="dt">
            <tbody>
              <tr><td>Taxable Amount</td><td className="text-right">₹{money2(tax.totals.taxable ?? doc.taxableAmount)}</td></tr>
              <tr><td>Total Tax</td><td className="text-right">₹{money2(tax.totals.tax ?? doc.taxAmount)}</td></tr>
              <tr><td>Total Return Amount</td><td className="text-right">₹{money2(totalAmount)}</td></tr>
              <tr><td>Actual Refunded Amount</td><td className="text-right">₹{money2(refundedAmount)}</td></tr>
              {customerCredit > 0 && <tr><td>Customer Credit</td><td className="text-right">₹{money2(customerCredit)}</td></tr>}
              <tr className="bg-[#e7f6ec]"><td className="font-bold">Refund Status</td><td className="text-right font-bold">{summary.refundStatus || doc.paymentStatus || '-'}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <div className="mt-4 text-[11px] text-inkmuted">Read-only return bill. Refund and payment details cannot be modified from this view.</div>
    </div>
  );
}

'use client';
import { useEffect, useRef, useState } from 'react';
import ProductImage, { FallbackImg } from '@/components/ProductImage';
import BarcodeSvg from '@/components/BarcodeSvg';
import Icon from '@/components/Icon';
import { returnInvoiceTax } from '@/lib/posReturnInvoice';
import { isPosCreditMode } from '@/lib/posFinancials';
import { round2 } from '@/lib/posRounding';

/* View POS Return - the read-only body of one POS credit note.

   Shared by the popup the POS list opens from its View Bill button for a
   return row and the popup the POS Returns list opens from its View Bill
   button, so both screens show the same document.

   It mirrors the POS Sale View layout (components/PosInvoiceView.jsx): the
   header carries the return's own details and a scannable barcode, the item
   table shows the returned photo, barcode, returned qty and the original
   invoice pricing / discount, the refund methods sit beside the Tax & Return
   Amount Summary, and the loyalty figures stored on the return are shown
   read-only. Nothing here recalculates a balance or touches the customer's
   loyalty account. */

const money = (value) => {
  const n = round2(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};
const money2 = (value) => round2(value).toFixed(2);
const gstPct = (value) => String(Math.round(Number(value || 0) * 100) / 100);
const qtyText = (value) => String(Math.round(Number(value || 0) * 1000) / 1000);

const formatDate = (value) => {
  if (!value) return '-';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '-' : parsed.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' });
};
const formatTime = (value) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase();
};
const dateTime = (value) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleString('en-GB', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
    timeZone: 'Asia/Kolkata',
  });
};

const positiveRows = (rows) => (Array.isArray(rows) ? rows : []).filter((row) => row && Number(row?.amount || 0) > 0);

export default function PosReturnView({ id, onBack, backLabel = 'Close', source = 'pos' }) {
  const [doc, setDoc] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [shareNote, setShareNote] = useState(null);   // { error } | { notice }
  const [emailBox, setEmailBox] = useState(null);     // { to, error } | null
  const [emailSending, setEmailSending] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const viewRef = useRef(null);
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
  const exchange = doc.exchangeInvoice || null;
  const exchangePayments = positiveRows(exchange?.payments);
  const exchangeRefunds = positiveRows(doc.exchangeRefundPayments ?? exchange?.exchangeRefundPayments);
  const creditMode = summary.creditMode ?? isPosCreditMode(doc.refundMode);
  const totalAmount = round2(summary.totalReturnAmount ?? doc.totalAmount);
  const refundedAmount = round2(summary.refundedAmount ?? (creditMode ? 0 : doc.refundAmount));
  const customerCredit = round2(summary.customerCreditAmount ?? doc.customerCreditAmount);
  const remainingRefund = round2(summary.remainingRefund ?? 0);
  const exchangeAdjustment = round2(summary.exchangeAdjustmentAmount ?? 0);
  const exchangeCollected = round2(summary.exchangeAdditionalCollected ?? 0);
  const refundStatus = summary.refundStatus || doc.paymentStatus || '-';
  const returnWhen = doc.date || doc.createdAt;
  const refundRows = positiveRows(doc.refundPayments);

  /* Stored per-line values only - the return lines carry the original invoice
     pricing (rsp / rate), discount, tax and net; nothing is recalculated into
     the database. */
  const lineQty = (item) => Math.abs(Number(item?.qty || 0));
  const lineRsp = (item) => Math.abs(Number(item?.rsp ?? item?.rate ?? item?.unitRate ?? 0) || 0);
  const lineNet = (item) => {
    const stored = Number(item?.netAmount ?? item?.lineTotal ?? NaN);
    if (Number.isFinite(stored)) return Math.abs(stored);
    return Math.abs(lineRsp(item) * lineQty(item) * (1 - Number(item?.discountPct || 0) / 100));
  };
  const lineTax = (item) => {
    const saved = Number(item?.taxAmount ?? NaN);
    if (Number.isFinite(saved)) return saved;
    const net = lineNet(item);
    return net - net / (1 + Number(item?.gst || 0) / 100);
  };
  const lineTaxable = (item) => {
    const saved = Number(item?.taxableAmount ?? NaN);
    return Number.isFinite(saved) ? saved : lineNet(item) - lineTax(item);
  };
  const lineDiscount = (item) => {
    const saved = Number(item?.discountAmt ?? item?.discountAmount ?? NaN);
    if (Number.isFinite(saved)) return saved;
    return Math.max(0, lineRsp(item) * lineQty(item) - lineNet(item));
  };

  const totalQty = Math.round(items.reduce((sum, item) => sum + lineQty(item), 0) * 1000) / 1000;
  const netSum = round2(items.reduce((sum, item) => sum + lineNet(item), 0));
  const discountTotal = round2(items.reduce((sum, item) => sum + lineDiscount(item), 0));
  const tax = returnInvoiceTax(doc);
  const taxableTotal = tax.totals.taxable != null ? round2(tax.totals.taxable) : round2(items.reduce((sum, item) => sum + lineTaxable(item), 0));
  const taxTotal = tax.totals.tax != null ? round2(tax.totals.tax) : round2(items.reduce((sum, item) => sum + lineTax(item), 0));
  const cgstTotal = tax.totals.cgst != null ? round2(tax.totals.cgst) : 0;
  const sgstTotal = tax.totals.sgst != null ? round2(tax.totals.sgst) : 0;
  const igstTotal = tax.totals.igst != null ? round2(tax.totals.igst) : 0;
  const hasIgst = Boolean(tax.hasIgst) || igstTotal > 0;
  const roundOff = round2(totalAmount - taxableTotal - taxTotal);

  /* Loyalty snapshot stored on the return at processing time - view only. */
  const loyalty = doc.loyalty || {};
  const pointsReturned = Math.max(0, Math.floor(Number(loyalty.pointsReturned ?? doc.loyaltyPointsReturned) || 0));
  const pointsRestored = Math.max(0, Math.floor(Number(loyalty.pointsRestored ?? doc.loyaltyPointsRestored) || 0));
  const originalPointsEarned = Math.max(0, Math.floor(Number(loyalty.originalPointsEarned) || 0));
  const exchangePointsEarned = Math.max(0, Math.floor(Number(loyalty.exchangePointsEarned) || 0));
  const showReturnedLoyalty = pointsReturned > 0 || originalPointsEarned > 0;
  const showLoyalty = showReturnedLoyalty || pointsRestored > 0 || exchangePointsEarned > 0;

  /* this View screen as a PDF - identical shape to the POS sale View */
  async function viewPdf() {
    const html2pdf = (await import('html2pdf.js')).default;
    const element = viewRef.current;
    if (!element) throw new Error('Return invoice not found on the page.');
    const pxToMm = (px) => (px * 25.4) / 96;
    const wMm = pxToMm(element.scrollWidth);
    const hMm = pxToMm(element.scrollHeight) + 2;
    const pdfName = 'Return_' + String(doc.invoiceNo || id).replace(/[^\w-]+/g, '_') + '.pdf';
    const blob = await html2pdf().set({
      margin: 0,
      filename: pdfName,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format: [wMm, hMm], orientation: hMm >= wMm ? 'portrait' : 'landscape' },
    }).from(element).outputPdf('blob');
    return { blob, pdfName };
  }

  async function downloadViewPdf() {
    if (downloading) return;
    setDownloading(true);
    setShareNote(null);
    try {
      const { blob } = await viewPdf();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'View_Return_' + String(doc.invoiceNo || id).replace(/[^\w-]+/g, '_') + '.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      setShareNote({ error: (e && e.message) || 'Could not make the PDF.' });
    } finally {
      setDownloading(false);
    }
  }

  async function sendViewEmail() {
    const to = String(emailBox?.to || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { setEmailBox((b) => ({ ...b, error: 'Enter a valid email address.' })); return; }
    setEmailSending(true);
    setEmailBox((b) => ({ ...b, error: '' }));
    try {
      const { blob, pdfName } = await viewPdf();
      const form = new FormData();
      form.append('to', to);
      form.append('invoiceId', String(doc._id || id));
      form.append('documentType', 'return');
      form.append('file', new File([blob], pdfName, { type: 'application/pdf' }));
      const r = await fetch('/api/invoice-email', { method: 'POST', body: form });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not send the email.');
      setEmailBox(null);
      setShareNote({ notice: 'Return invoice emailed to ' + to + ' with the PDF attached.' });
    } catch (e) {
      setEmailBox((b) => (b ? { ...b, error: (e && e.message) || 'Could not send the email.' } : b));
    } finally {
      setEmailSending(false);
    }
  }

  return (
    <div className="p-5" ref={viewRef}>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-bold">VIEW POS RETURN</h1>
        <div className="flex items-center gap-4">
          {doc.invoiceNo && (
            <div className="text-center">
              <BarcodeSvg value={doc.invoiceNo} height={38} displayValue className="block h-[50px] w-[180px]" />
              <div className="text-[10px] text-inkmuted">Scan to find this return</div>
            </div>
          )}
          <div className="flex flex-col items-end gap-1" data-html2canvas-ignore="true">
            <div className="flex items-center gap-1.5">
              <button type="button" title="Download the return PDF" aria-label="Download the return PDF" disabled={downloading} className="flex h-9 w-9 items-center justify-center rounded bg-[#0d9488] text-white hover:bg-[#0b7c72] disabled:opacity-60" onClick={downloadViewPdf}>
                {downloading ? <span className="spin" /> : <Icon name="download" size={18} />}
              </button>
              <button type="button" title="Email the return PDF" aria-label="Email the return PDF" className="flex h-9 w-9 items-center justify-center rounded bg-brand text-white hover:opacity-90" onClick={() => { setShareNote(null); setEmailBox({ to: details.customerEmail || doc.customerEmail || '', error: '' }); }}>
                <Icon name="mail" size={18} />
              </button>
              <button type="button" title="Print return invoice" aria-label="Print return invoice" className="flex h-9 w-9 items-center justify-center rounded bg-[#4b5563] text-white hover:bg-[#374151]" onClick={() => window.open('/admin/transaction/sell/pos-return/print/' + encodeURIComponent(id) + '?source=' + source, '_blank')}>
                <Icon name="printer" size={18} />
              </button>
            </div>
            {shareNote && (shareNote.error || shareNote.notice) && (
              <div className={'max-w-[320px] text-right text-[11px] ' + (shareNote.error ? 'text-danger' : 'text-inkmuted')}>
                {shareNote.error || shareNote.notice}
              </div>
            )}
          </div>
          {onBack && <button type="button" className="btn" data-html2canvas-ignore="true" onClick={onBack}>{backLabel}</button>}
        </div>
      </div>

      <div className="grid gap-2 border-b border-line pb-4 text-[13px] md:grid-cols-2">
        <div><b>Return Invoice No:</b> {doc.invoiceNo || '-'}</div>
        <div><b>Original Invoice No:</b> {doc.parentInvoice || details.parentInvoice || '-'}</div>
        <div><b>Return Date:</b> {details.returnDate || formatDate(returnWhen)}</div>
        <div><b>Return Time:</b> {details.returnTime || formatTime(returnWhen)}</div>
        <div><b>Return Status:</b> {details.returnStatus || 'Completed'}</div>
        <div><b>Payment Status:</b> {refundStatus}</div>
        <div><b>Business:</b> {details.businessName || '-'}</div>
        <div><b>Location:</b> {details.locationName || '-'}</div>
        <div><b>Counter:</b> {details.counterName || '-'}</div>
        <div><b>Salesperson:</b> {details.salesPerson || '-'}</div>
        <div><b>Customer Name:</b> {details.customerName || doc.customerName || 'Walk-in Customer'}</div>
        <div><b>Customer Contact:</b> {details.customerContact || doc.customerContact || '-'}</div>
        <div><b>Customer Email:</b> {details.customerEmail || '-'}</div>
        <div><b>Customer Address:</b> {details.customerAddress || '-'}</div>
        <div><b>Return Reason:</b> {doc.reason || details.reason || '-'}</div>
        <div><b>Processed By:</b> {details.processedBy || doc.processedBy || '-'}</div>
        {(details.exchangeInvoiceNo || exchange?.invoiceNo || doc.exchangeInvoiceNo) && (
          <div><b>Exchange Invoice:</b> {details.exchangeInvoiceNo || exchange?.invoiceNo || doc.exchangeInvoiceNo}</div>
        )}
        {doc.notes && <div className="md:col-span-2"><b>Notes:</b> {doc.notes}</div>}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 text-[12px]">
        <span className="rounded border border-line bg-[#eef1f7] px-2 py-1 font-semibold">{items.length} Item{items.length === 1 ? '' : 's'}</span>
        <span className="rounded border border-line bg-[#eef1f7] px-2 py-1">Total Returned Qty: <b>{qtyText(totalQty)}</b></span>
        <span className="rounded border border-line bg-[#eef1f7] px-2 py-1">Net Return Amount: <b>₹{money(totalAmount)}</b></span>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="dt">
          <thead>
            <tr>
              {['Image', 'Barcode No. / Item Description', 'Item Code', 'HSN', 'GST (%)', 'Returned Qty', 'RSP', 'Discount', 'Tax', 'Tax Amount', 'Price (Inc. Tax)', 'Return Amount'].map((x) => (
                <th key={x}>{x === 'Barcode No. / Item Description' ? <>Barcode No.<br />/ Item Description</> : x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.length ? items.map((item, i) => {
              const qty = lineQty(item);
              const net = lineNet(item);
              const taxLine = lineTax(item);
              const taxable = lineTaxable(item);
              const discount = lineDiscount(item);
              const uom = item.uom || item.uomType || '';
              return (
                <tr key={i}>
                  <td
                    onMouseEnter={() => item.image && setPreviewImage({ src: item.image, alt: item.itemName || item.name || item.itemCode, hover: true })}
                    onMouseLeave={() => setPreviewImage((p) => (p && p.hover ? null : p))}
                  >
                    <ProductImage
                      src={item.image}
                      alt={item.itemName || item.name || item.itemCode}
                      size={52}
                      onOpen={item.image ? () => setPreviewImage({ src: item.image, alt: item.itemName || item.name || item.itemCode, hover: false }) : undefined}
                    />
                  </td>
                  <td>
                    <div className="font-mono text-[12px] font-semibold text-red-700">{item.barcodeNo || item.barcode || '-'}</div>
                    <div className="text-[12px] text-inkmuted">{item.itemName || item.name || item.description || '-'}</div>
                  </td>
                  <td>{item.code || item.itemCode || '-'}</td>
                  <td>{item.hsn || '-'}</td>
                  <td>{gstPct(item.gst)}</td>
                  <td className="font-semibold text-red-700">{[qtyText(qty), uom].filter(Boolean).join(' ')}</td>
                  <td>{money(lineRsp(item))}</td>
                  <td>
                    {item.discountPct != null && item.discountPct !== '' ? gstPct(item.discountPct) + '%' : '-'}
                    {discount > 0 && <div className="text-[11px] text-inkmuted">₹{money2(discount)}</div>}
                  </td>
                  <td>{money2(taxable)}</td>
                  <td>{money2(taxLine)}</td>
                  <td className="font-semibold text-red-700">{money2(net)}</td>
                  <td className="font-semibold text-red-700">{money2(net)}</td>
                </tr>
              );
            }) : <tr><td colSpan="12" className="dt-empty">No returned items recorded.</td></tr>}
          </tbody>
          <tfoot>
            <tr><td colSpan="11" className="text-right font-bold">Total Return Amount</td><td className="font-bold">₹{money2(totalAmount)}</td></tr>
          </tfoot>
        </table>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="overflow-x-auto">
          <h2 className="mb-2 flex items-center justify-between font-semibold">
            Refund Payment Methods
            <span className="rounded border border-line bg-[#eef1f7] px-2 py-0.5 text-[11px] font-semibold">{refundRows.length} Entr{refundRows.length === 1 ? 'y' : 'ies'}</span>
          </h2>
          <table className="dt">
            <thead>
              <tr>{['Date', 'Refund Amount', 'Refund Payment Method', 'Payment Note / Reference'].map((x) => <th key={x}>{x}</th>)}</tr>
            </thead>
            <tbody>
              {refundRows.length ? refundRows.map((row, i) => (
                <tr key={i}>
                  <td>{formatDate(row.date || returnWhen)}</td>
                  <td>₹{money2(row.amount)}</td>
                  <td>{row.method || '-'}</td>
                  <td>{[row.note, row.reference].filter(Boolean).join(' · ') || '-'}</td>
                </tr>
              )) : <tr><td colSpan="4" className="dt-empty">No refund payments recorded.</td></tr>}
            </tbody>
            {refundRows.length > 0 && (
              <tfoot>
                <tr><td className="text-right font-bold">Total Actual Refunded</td><td className="font-bold">₹{money2(refundedAmount)}</td><td colSpan="2" /></tr>
              </tfoot>
            )}
          </table>
          {exchangeAdjustment > 0 && <div className="mt-2 text-[12px]"><b>Exchange Credit:</b> ₹{money2(exchangeAdjustment)}</div>}
          {customerCredit > 0 && <div className="mt-1 text-[12px]"><b>Customer Credit:</b> ₹{money2(customerCredit)}</div>}
        </div>

        <div>
          <h2 className="mb-2 flex items-center justify-between font-semibold">
            Tax &amp; Return Amount Summary
            <span className="rounded border border-line bg-[#eef1f7] px-2 py-0.5 text-[11px] font-semibold">{doc.invoiceNo || '-'}</span>
          </h2>
          <table className="dt">
            <tbody>
              <tr><td>Returned Product Subtotal</td><td className="text-right">₹{money2(netSum)}</td></tr>
              <tr><td>Discount Amount</td><td className="text-right">₹{money2(discountTotal)}</td></tr>
              <tr><td>Taxable Amount</td><td className="text-right">₹{money2(taxableTotal)}</td></tr>
              <tr><td>CGST</td><td className="text-right">₹{money2(cgstTotal)}</td></tr>
              <tr><td>SGST</td><td className="text-right">₹{money2(sgstTotal)}</td></tr>
              {hasIgst && <tr><td>IGST</td><td className="text-right">₹{money2(igstTotal)}</td></tr>}
              <tr><td>Round Off</td><td className="text-right">₹{money2(roundOff)}</td></tr>
              <tr className="font-semibold"><td>Total Return Amount</td><td className="text-right">₹{money2(totalAmount)}</td></tr>
              <tr><td>Actual Refunded Amount</td><td className="text-right">₹{money2(refundedAmount)}</td></tr>
              {exchangeAdjustment > 0 && <tr><td>Exchange Adjustment</td><td className="text-right">₹{money2(exchangeAdjustment)}</td></tr>}
              {exchangeCollected > 0 && <tr><td>Additional Amount Collected in Exchange</td><td className="text-right">₹{money2(exchangeCollected)}</td></tr>}
              {customerCredit > 0 && <tr><td>Customer Credit</td><td className="text-right">₹{money2(customerCredit)}</td></tr>}
              <tr><td>Remaining Refund Amount</td><td className="text-right">₹{money2(remainingRefund)}</td></tr>
              <tr className="bg-[#e7f6ec]"><td className="font-bold">Payment Status</td><td className="text-right font-bold">{refundStatus}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      {showLoyalty && (
        <div className="mt-5">
          <h2 className="mb-2 flex items-center justify-between font-semibold">
            Loyalty Information
            {loyalty.schemeName && <span className="rounded border border-line bg-[#eef1f7] px-2 py-0.5 text-[11px] font-semibold">{loyalty.schemeName}</span>}
          </h2>
          <table className="dt">
            <tbody>
              {showReturnedLoyalty && <tr className="font-semibold text-red-700"><td>Loyalty Points Returned</td><td className="text-right">{pointsReturned}</td></tr>}
              {pointsRestored > 0 && <tr className="font-semibold text-okgreen"><td>Loyalty Points Restored</td><td className="text-right">{pointsRestored}</td></tr>}
              {exchangePointsEarned > 0 && (
                <tr className="font-semibold">
                  <td>Loyalty Points Earned on Exchange Purchase{loyalty.exchangeSchemeName ? ' (' + loyalty.exchangeSchemeName + ')' : ''}</td>
                  <td className="text-right">{exchangePointsEarned}</td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="mt-1 text-[11px] text-inkmuted">Stored on this return when it was processed. Viewing or printing does not change the customer's points.</div>
        </div>
      )}

      {tax.rows.length > 0 && (
        <div className="mt-5 overflow-x-auto">
          <h2 className="mb-2 flex items-center justify-between font-semibold">
            Tax Summary (HSN wise)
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
                {hasIgst && <th className="text-right">IGST</th>}
                <th className="text-right">Total Tax</th>
              </tr>
            </thead>
            <tbody>
              {tax.rows.map((row) => (
                <tr key={row.key}>
                  <td>{row.hsn}</td>
                  <td className="text-right">{row.rate == null ? '-' : gstPct(row.rate)}</td>
                  <td className="text-right">{row.taxable == null ? '-' : '₹' + money2(row.taxable)}</td>
                  <td className="text-right">{row.cgst == null ? '-' : '₹' + money2(row.cgst)}</td>
                  <td className="text-right">{row.sgst == null ? '-' : '₹' + money2(row.sgst)}</td>
                  {hasIgst && <td className="text-right">{row.igst == null ? '-' : '₹' + money2(row.igst)}</td>}
                  <td className="text-right">{row.tax == null ? '-' : '₹' + money2(row.tax)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan="2" className="text-right font-bold">Totals</td>
                <td className="text-right font-bold">{tax.totals.taxable == null ? '-' : '₹' + money2(tax.totals.taxable)}</td>
                <td className="text-right">{tax.totals.cgst == null ? '-' : '₹' + money2(tax.totals.cgst)}</td>
                <td className="text-right">{tax.totals.sgst == null ? '-' : '₹' + money2(tax.totals.sgst)}</td>
                {hasIgst && <td className="text-right">{tax.totals.igst == null ? '-' : '₹' + money2(tax.totals.igst)}</td>}
                <td className="text-right font-bold">{tax.totals.tax == null ? '-' : '₹' + money2(tax.totals.tax)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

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

      <div className="mt-4 text-[11px] text-inkmuted">Read-only return bill. Refund and payment details cannot be modified from this view.</div>

      {emailBox && (
        <div data-html2canvas-ignore="true" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!emailSending) setEmailBox(null); }}>
          <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-1 text-[15px] font-bold">Email return invoice {doc.invoiceNo || ''}</div>
            <div className="mb-3 text-[12px] text-inkmuted">The return invoice PDF is sent straight to this address as an attachment.</div>
            <label className="f-label">Customer email</label>
            <input
              type="email"
              className="f-input w-full"
              placeholder="customer@example.com"
              autoFocus
              value={emailBox.to}
              disabled={emailSending}
              onChange={(e) => setEmailBox((b) => ({ ...b, to: e.target.value, error: '' }))}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendViewEmail(); } }}
            />
            {emailBox.error && <div className="f-err mt-1">{emailBox.error}</div>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn" disabled={emailSending} onClick={() => setEmailBox(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={emailSending} onClick={sendViewEmail}>
                {emailSending ? 'Sending...' : <><Icon name="mail" size={14} /> Send</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewImage && (
        <div
          className={'fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-6' + (previewImage.hover ? ' pointer-events-none' : '')}
          onClick={() => setPreviewImage(null)}
        >
          <div className="relative max-h-[70vh] max-w-2xl rounded bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {!previewImage.hover && (
              <button type="button" aria-label="Close image preview" className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white" onClick={() => setPreviewImage(null)}>&times;</button>
            )}
            <FallbackImg src={previewImage.src} alt={previewImage.alt} className="max-h-[65vh] max-w-[60vw] object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}

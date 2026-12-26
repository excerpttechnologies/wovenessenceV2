'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import PrintOrientationControl, { usePrintOrientation } from './PrintOrientationControl';
import { amountInWords } from '@/lib/amountWords';
import { downloadPurchaseInvoicePdf, printPurchaseInvoice } from '@/lib/purchaseInvoicePdf';
import './purchaseInvoicePrint.css';

const num = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const money = (value) => num(value).toFixed(2);
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata',
});
const date = (value) => value && !Number.isNaN(new Date(value).getTime())
  ? dateFormat.format(new Date(value)).replaceAll('/', '-') : '—';
const taxTypes = ['igst', 'cgst', 'sgst'];

function hsnSummary(items) {
  const groups = new Map();
  const total = { taxable: 0, igst: 0, cgst: 0, sgst: 0 };
  for (const item of items) {
    const taxable = num(item.beforeTax);
    const amounts = taxTypes.map((tax) => num(item[tax + 'Amount']));
    const rates = taxTypes.map((tax, i) => {
      if (item[tax + 'Pct'] != null && item[tax + 'Pct'] !== '') return num(item[tax + 'Pct']);
      return taxable ? Math.round(amounts[i] / taxable * 10000) / 100 : 0;
    });
    const hsn = item.hsn || '—';
    const key = JSON.stringify([hsn, rates]);
    if (!groups.has(key)) groups.set(key, { key, hsn, rates, taxable: 0, igst: 0, cgst: 0, sgst: 0 });
    const group = groups.get(key);
    group.taxable += taxable;
    total.taxable += taxable;
    taxTypes.forEach((tax, i) => {
      group[tax] += amounts[i];
      total[tax] += amounts[i];
    });
  }
  return { rows: [...groups.values()], total };
}

function Money({ label, value, strong = false }) {
  return (
    <div className={'pi-money-row' + (strong ? ' font-bold' : '')}>
      <span>{label}</span><span>{value}</span>
    </div>
  );
}

function InvoiceDocument({ data, paperRef, orientation = 'portrait' }) {
  const { business: b, supplier: s, invoice, totals, items } = data;
  const hsn = hsnSummary(items);
  const headDiscount = totals.taxableValue * (totals.discountPercent / 100);
  const subtotal = totals.taxableValue - headDiscount - totals.roundOffDiscount;
  return (
    <article className={'pi-paper' + (orientation === 'landscape' ? ' pi-landscape' : '')} ref={paperRef}>
      <h2 className="pi-title">PURCHASE INVOICE</h2>
      <header className="pi-letterhead">
        <div className="pi-company">{b?.locationName || b?.printName || b?.name}</div>
        {b?.addressLine1 && <div>{b.addressLine1}</div>}
        {b?.addressLine2 && <div>{b.addressLine2}</div>}
        <div>{[b?.city, b?.state].filter(Boolean).join(', ')}{b?.zipCode ? ' - ' + b.zipCode : ''}</div>
        {b?.mobile && <div>Tel: {b.mobile}</div>}
        {b?.gstin && <strong>GSTIN: {b.gstin}</strong>}
      </header>

      <section className="pi-parties">
        <div>
          <div className="pi-supplier">{s?.name}</div>
          {s?.addressLine1 && <div>{s.addressLine1}</div>}
          {s?.addressLine2 && <div>{s.addressLine2}</div>}
          <div>{[s?.city, s?.state].filter(Boolean).join(', ')}</div>
          {s?.zipCode && <div>PIN - {s.zipCode}</div>}
          {s?.mobile && <div>Tel: {s.mobile}</div>}
          {s?.gstin && <strong>GSTIN: {s.gstin}</strong>}
        </div>
        <div>
          <div>Invoice No.: <b>{invoice.purchaseInvoiceNo}</b></div>
          <div>Date: <b>{date(invoice.purchaseDate)}</b></div>
          <div>GRC No: <b>{invoice.grcNumber || '—'}</b></div>
          <div>Sup. Inv No: <b>{invoice.vendorDocNo || '—'}</b></div>
          <div>Sup. Inv Date: <b>{date(invoice.vendorDocDate)}</b></div>
        </div>
      </section>

      <section className="pi-items">
        <table className="pi-table">
          <colgroup>{[7.5, 12, 13, 11.5, 11, 5, 9, 10, 11.5, 9.5].map((width, index) =>
            <col key={index} style={{ width: width + '%' }} />
          )}</colgroup>
          <thead>
            <tr>{['Sl No.', 'Item Code', 'Barcode No', 'Bill Sl No.', 'HSN', 'Qty', 'Rate', 'Discount', 'Final Rate', 'Amount']
              .map((heading) => <th key={heading}>{heading}</th>)}</tr>
          </thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan={10}>This invoice has no line items.</td></tr>}
            {items.map((line, index) => (
              <tr key={index}>
                <td>{index + 1}</td><td>{line.itemCode}</td><td>{line.barcodeNo || '—'}</td>
                <td>{line.billSlNo ?? index + 1}</td><td>{line.hsn}</td><td>{line.qty ?? '—'}</td>
                <td className="pi-number">{money(line.purchaseRate)}</td>
                <td className="pi-number">{money(line.discount)}</td>
                <td className="pi-number">{money(line.finalRate)}</td>
                <td className="pi-number">{money(line.beforeTax)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="pi-end">
        <section className="pi-summary">
          <div>
            <div className="pi-quantity">Total Qty: {totals.totalQuantity}</div>
            <table className="pi-table pi-taxes">
              <colgroup>{[15, 21, 11, 12, 12, 8, 11, 10].map((width, index) =>
                <col key={index} style={{ width: width + '%' }} />
              )}</colgroup>
              <thead>
                <tr>
                  <th>HSN</th><th>Taxable<br />Amount</th>
                  <th>IGST<br />%</th><th>Amt</th>
                  <th>CGST<br />%</th><th>Amt</th>
                  <th>SGST<br />%</th><th>Amt</th>
                </tr>
              </thead>
              <tbody>
                {hsn.rows.map((row) => (
                  <tr key={row.key}>
                    <td>{row.hsn}</td><td className="pi-number">{money(row.taxable)}</td>
                    {taxTypes.flatMap((tax, i) => [
                      <td key={tax + '-rate'}>{row.rates[i] || ''}</td>,
                      <td key={tax} className="pi-number">{row[tax] ? money(row[tax]) : ''}</td>,
                    ])}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold">
                  <td>Total</td><td className="pi-number">{money(hsn.total.taxable)}</td>
                  {taxTypes.flatMap((tax) => [
                    <td key={tax + '-rate'} />,
                    <td key={tax} className="pi-number">{hsn.total[tax] ? money(hsn.total[tax]) : ''}</td>,
                  ])}
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="pi-money">
            <Money label="Gross Total :" value={money(totals.taxableValue)} />
            <Money label="Discount :" value={money(headDiscount)} />
            <div className="h-3" />
            <Money label="Sub Total :" value={money(subtotal)} />
            {taxTypes.map((tax) => totals[tax + 'Total'] ? (
              <Money key={tax} label={tax.toUpperCase() + ' :'} value={money(totals[tax + 'Total'])} />
            ) : null)}
            <Money label="Freight charges BEFORE GST :" value={(totals.freightBeforeGst >= 0 ? '+' : '') + money(totals.freightBeforeGst)} />
            <Money label="Round Off :" value={money(totals.roundOff)} />
            <Money label="Net Purchase Amount :" value={money(totals.netPurchaseAmt)} strong />
          </div>
        </section>
        <footer className="pi-footer">
          <div><b>Amt In Words:</b> {amountInWords(totals.netPurchaseAmt)}</div>
          <div className="pi-authorization">For {b?.printName || b?.name}</div>
        </footer>
      </div>
    </article>
  );
}

export default function PurchaseInvoicePrintView({ id, onClose }) {
  const paper = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [orientation, setOrientation] = usePrintOrientation();

  useEffect(() => {
    if (!id) return;
    const channel = new AbortController();
    fetch('/api/purchase-invoice/' + encodeURIComponent(id) + '/print', { signal: channel.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Could not load the invoice.');
        return response.json();
      })
      .then(setData)
      .catch((failure) => { if (!channel.signal.aborted) setError(failure.message); });
    return () => channel.abort();
  }, [id]);

  useEffect(() => {
    const key = (event) => { if (event.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);

  useEffect(() => {
    document.body.classList.add('printing-purchase-invoice');
    return () => document.body.classList.remove('printing-purchase-invoice');
  }, []);

  async function output(download) {
    if (!paper.current || downloading) return;
    setError('');
    setDownloading(true);
    try {
      await document.fonts.ready;
      if (!paper.current) return;
      if (download) await downloadPurchaseInvoicePdf(paper.current, data.invoice.purchaseInvoiceNo, orientation);
      else printPurchaseInvoice(paper.current, orientation);
    } catch (failure) {
      setError(failure.message || 'Could not prepare the invoice.');
    } finally {
      setDownloading(false);
    }
  }

  return createPortal((
    <div role="dialog" aria-modal="true" aria-label="Purchase Invoice preview"
      className="pi-print-root pi-preview print-doc-wrapper fixed inset-0 z-[80] overflow-auto bg-white">
      <div className="no-print sticky top-0 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-5 py-3">
        <span className="text-[15px] font-semibold">Purchase Invoice {data?.invoice.purchaseInvoiceNo}</span>
        <div className="flex flex-wrap items-center gap-2">
          <PrintOrientationControl value={orientation} onChange={setOrientation} />
          <button type="button" className="btn" onClick={() => output(false)} disabled={!data || downloading}>
            <Icon name="printer" size={15} /> Print
          </button>
          <button type="button" className="btn" onClick={() => output(true)} disabled={!data || downloading}>
            <Icon name="download" size={15} /> Download PDF
          </button>
          <button type="button" className="btn" onClick={onClose}>Close</button>
        </div>
      </div>
      <div className="pi-screen-padding overflow-x-auto px-5 py-4">
        {error && <div role="alert" className="no-print flash flash-err">{error}</div>}
        {!data && !error && <div className="py-10 text-center"><span className="spin" /></div>}
        {data && <InvoiceDocument data={data} paperRef={paper} orientation={orientation} />}
      </div>
    </div>
  ), document.body);
}

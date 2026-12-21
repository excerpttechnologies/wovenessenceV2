'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useRouter } from 'next/navigation';
import BarcodeSvg from '@/components/BarcodeSvg';
import Icon from '@/components/Icon';
import { isPosCreditMode } from '@/lib/posFinancials';
import { round2 } from '@/lib/posRounding';
import logo from '@/bill-template/posinvoice-temp.png';

const LIST = '/admin/transaction/sell/pos-return';
const PAPER = {
  receipt: { label: 'Receipt 80mm', width: 80, padding: 2 },
  a5: { label: 'A5', width: 148, padding: 7 },
  a4: { label: 'A4', width: 210, padding: 10 },
};
const FORMAT_KEY = 'posPrintFormat';
const money = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
const time = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const hasValue = (value) => value != null && value !== '';
const amount = (value) => hasValue(value) ? money.format(value) : '—';

function gstSummary(items) {
  const groups = new Map();
  for (const item of items) {
    const hsn = item.hsn || '—';
    const rate = item.gst ?? '—';
    const key = hsn + '|' + rate;
    const row = groups.get(key) || { key, hsn, rate };
    for (const field of ['taxableAmount', 'taxAmount', 'cgst', 'sgst', 'igst']) {
      if (hasValue(item[field])) row[field] = round2((row[field] ?? 0) + Number(item[field]));
    }
    groups.set(key, row);
  }
  return [...groups.values()];
}

function ReturnInvoice({ doc, print, format }) {
  const paper = PAPER[format];
  const receipt = format === 'receipt';
  const items = Array.isArray(doc.items) ? doc.items : [];
  const taxRows = gstSummary(items);
  const taxComponents = [['cgst', 'CGST'], ['sgst', 'SGST'], ['igst', 'IGST']];
  const details = [
    ['Return Invoice No.', doc.invoiceNo],
    ['Original Invoice No.', doc.parentInvoice],
    ['Return Date', doc.date || doc.createdAt ? date.format(new Date(doc.date || doc.createdAt)) : ''],
    ['Return Time (IST)', doc.createdAt || doc.date ? time.format(new Date(doc.createdAt || doc.date)) : ''],
    ['Customer', print.customerName || 'Walk-in Customer'],
    ['Customer Code', print.customerCode || '—'],
    ['Return Reason', doc.reason],
    ['Processed By', doc.processedBy],
  ];
  const totals = [
    ['Taxable Amount', amount(doc.taxableAmount)],
    ['Total GST', amount(doc.taxAmount)],
    ['Total Return Amount', amount(doc.totalAmount)],
    ['Actual Refunded Amount', amount(isPosCreditMode(doc.refundMode) ? 0 : doc.refundAmount)],
    ...(doc.customerCreditAmount > 0 ? [['Customer Credit', amount(doc.customerCreditAmount)]] : []),
    ['Refund Payment Mode', doc.refundMode],
    ['Payment Status', doc.paymentStatus],
  ];

  return (
    <article
      className="pos-return-invoice mx-auto bg-white text-black shadow print:shadow-none"
      style={{ width: paper.width + 'mm', padding: paper.padding + 'mm', fontSize: receipt ? '10px' : '11px' }}
    >
      <header className="text-center">
        {print.businessName && !/suvarna/i.test(print.businessName) && (
          <img src={logo.src} alt="" className="mx-auto mb-1 w-[60mm]" />
        )}
        <div className="text-base font-bold">{print.businessName}</div>
        {print.locationName && <div>Branch: {print.locationName}</div>}
        {print.address && <div>{print.address}</div>}
        {print.gstin && <div>GSTIN: {print.gstin}</div>}
        <h1 className="my-2 border-y-2 border-black py-1 text-sm font-bold">POS RETURN INVOICE</h1>
      </header>

      <dl className={receipt ? 'space-y-0.5' : 'grid grid-cols-2 gap-x-4 gap-y-0.5'}>
        {details.filter(([, value]) => hasValue(value)).map(([label, value]) => (
          <div key={label} className="break-words"><dt className="inline font-bold">{label}: </dt><dd className="inline">{value}</dd></div>
        ))}
      </dl>

      <table className="mt-2 w-full table-fixed border-collapse">
        <thead className="border-y border-black">
          <tr>
            <th className="py-1 text-left" style={{ width: receipt ? '39%' : '46%' }}>Returned Item</th>
            <th className="text-right whitespace-nowrap">Qty</th>
            <th className="text-right">Rate</th>
            <th className="text-right">Disc.</th>
            <th className="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={index} className="border-b border-gray-300 align-top">
              <td className="break-words py-1 pr-1">
                <div className="font-semibold">{item.description || item.itemName || item.name || item.itemCode || '—'}</div>
                {(item.itemCode || item.code) && <div>Item: {item.itemCode || item.code}</div>}
                <div>Barcode: {item.barcodeNo || item.barcode || '—'}</div>
                {item.hsn && <div>HSN: {item.hsn}</div>}
              </td>
              <td className="py-1 text-right">
                {item.qty ?? '—'}
                <div>{item.uom || item.uomType}</div>
              </td>
              <td className="py-1 text-right">{amount(item.rate ?? item.unitRate ?? item.rsp)}</td>
              <td className="py-1 text-right">
                {hasValue(item.discountPct) ? item.discountPct + '%' : '—'}
                {hasValue(item.discountAmount ?? item.discountAmt) && <div>{amount(item.discountAmount ?? item.discountAmt)}</div>}
              </td>
              <td className="py-1 text-right">{amount(item.netAmount ?? item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {taxRows.length > 0 && (
        <table className="mt-2 w-full table-fixed border-collapse">
          <caption className="mb-1 text-left font-bold">GST BREAKDOWN</caption>
          <thead className="border-y border-black">
            <tr>
              <th className="py-1 text-left">HSN</th>
              <th className="text-right">GST Rate</th>
              <th className="text-right">Taxable</th>
              <th className="text-right">GST Amount</th>
            </tr>
          </thead>
          <tbody>
            {taxRows.map((row) => (
              <tr key={row.key} className="border-b border-gray-300 align-top">
                <td className="break-words py-1">{row.hsn}</td>
                <td className="py-1 text-right">{row.rate === '—' ? row.rate : row.rate + '%'}</td>
                <td className="py-1 text-right">{amount(row.taxableAmount)}</td>
                <td className="py-1 text-right">
                  {amount(row.taxAmount)}
                  {taxComponents.filter(([field]) => hasValue(row[field])).map(([field, label]) => (
                    <div key={field}>{label} {amount(row[field])}</div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <dl className="mt-2 break-inside-avoid border-y border-black py-1">
        {totals.filter(([, value]) => hasValue(value)).map(([label, value]) => (
          <div key={label} className="flex justify-between gap-2">
            <dt className="font-semibold">{label}</dt><dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>
      {doc.invoiceNo && (
        <div className="mt-2 flex break-inside-avoid justify-center">
          <BarcodeSvg value={doc.invoiceNo} height={34} width={1.6} displayValue className="h-[13mm] w-[62mm]" />
        </div>
      )}
    </article>
  );
}

export default function PrintPosReturnPage() {
  const { id } = useParams();
  const router = useRouter();
  const [invoice, setInvoice] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [format, setFormat] = useState('receipt');
  const [receiptHeight, setReceiptHeight] = useState(0);
  const preview = useRef(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(FORMAT_KEY);
      if (Object.hasOwn(PAPER, saved)) setFormat(saved);
    } catch { /* Keep the default when storage is unavailable. */ }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setInvoice(null);
    setLoadError('');
    async function loadInvoice() {
      try {
        const response = await fetch('/api/sell-pos-return/' + encodeURIComponent(id) + '?print=1', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (controller.signal.aborted) return;
        if (!response.ok || !data.doc || !data.print) {
          const fallback = response.status === 404 ? 'POS return not found.' : 'Unable to load POS return.';
          setLoadError(data.error || fallback);
          return;
        }
        setInvoice(data);
      } catch {
        if (!controller.signal.aborted) setLoadError('Unable to load POS return.');
      }
    }
    loadInvoice();
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (!invoice || format !== 'receipt' || !preview.current) return;
    const sheet = preview.current.firstElementChild;
    const observer = new ResizeObserver(() => {
      const height = sheet.offsetHeight;
      if (height) setReceiptHeight(Math.ceil(height * 25.4 / 96) + 2);
    });
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [invoice, format]);

  function selectFormat(event) {
    const next = event.target.value;
    setFormat(next);
    try { localStorage.setItem(FORMAT_KEY, next); } catch { /* Printing works without storage. */ }
  }

  const close = () => router.push(new URLSearchParams(window.location.search).get('source') === 'pos' ? '/admin/transaction/sell/pos' : LIST);
  if (loadError || !invoice) {
    return (
      <div className="p-6">
        <p role={loadError ? 'alert' : 'status'}>{loadError || 'Loading return invoice…'}</p>
        <button type="button" className="btn mt-2" onClick={close}>Close</button>
      </div>
    );
  }

  const pageSize = format === 'receipt'
    ? (receiptHeight ? '80mm ' + receiptHeight + 'mm' : 'auto')
    : PAPER[format].label + ' portrait';
  const documentView = <ReturnInvoice {...invoice} format={format} />;
  return (
    <div className="py-4">
      <div className="no-print mx-auto mb-3 flex flex-wrap items-center justify-center gap-2">
        <select className="f-input w-auto" aria-label="Paper size" value={format} onChange={selectFormat}>
          {Object.entries(PAPER).map(([key, paper]) => <option key={key} value={key}>{paper.label}</option>)}
        </select>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          <Icon name="printer" size={14} /> Print
        </button>
        <button type="button" className="btn" onClick={close}>Close</button>
      </div>
      <div ref={preview} className="no-print overflow-x-auto">{documentView}</div>
      {createPortal(<div className="print-doc pos-return-print-copy">{documentView}</div>, document.body)}
      <style jsx global>{`
        @media screen {
          .pos-return-print-copy { display: none; }
        }
        @media print {
          @page { size: ${pageSize}; margin: 0; }
          .pos-return-invoice { max-width: 100%; }
          .pos-return-invoice thead { display: table-header-group; }
          .pos-return-invoice tr { break-inside: avoid; }
        }
      `}</style>
    </div>
  );
}

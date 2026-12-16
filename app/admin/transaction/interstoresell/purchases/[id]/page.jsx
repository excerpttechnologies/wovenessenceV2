'use client';

import { Suspense, use, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { amountInWords } from '@/lib/amountWords';
import styles from '@/components/StoreTradeDocument.module.css';

const inr = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(v || 0));
const dateStr = (v) => (v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '—');

function PurchaseSheet({ doc, parties }) {
  const items = doc.items || [];
  const showIgst = Number(doc.igstTotal || 0) > 0 || doc.gstMode === 'igst';
  const showLocal = !showIgst;
  const supName = parties?.supplierBusiness?.businessPrintName || parties?.supplierBusiness?.name || doc.fromBusinessName;
  const buyName = parties?.buyerBusiness?.businessPrintName || parties?.buyerBusiness?.name || '';

  return (
    <article className={styles.sheet}>
      <header className="border border-line p-3 text-center">
        <h2 className="text-base font-bold uppercase">Purchase Invoice</h2>
        <div className="mt-1 font-bold">{buyName}</div>
        <div>{parties?.buyerLocation?.name}</div>
        {parties?.buyerGstin && <div>GSTIN {parties.buyerGstin}</div>}
      </header>

      <div className={styles.details + ' border-x border-b border-line p-3'}>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase">Supplier</div>
          <div className="font-bold">{supName}</div>
          <div>{parties?.supplierLocation?.name || doc.fromLocationName}</div>
          {parties?.supplierGstin && <div>GSTIN {parties.supplierGstin}</div>}
        </div>
        <dl>
          <div className="grid grid-cols-[140px_1fr] gap-x-2"><dt className="font-semibold">Purchase Invoice No</dt><dd>{doc.purchaseInvoiceNo}</dd></div>
          <div className="grid grid-cols-[140px_1fr] gap-x-2"><dt className="font-semibold">Purchase Date</dt><dd>{dateStr(doc.purchaseDate)}</dd></div>
          <div className="grid grid-cols-[140px_1fr] gap-x-2"><dt className="font-semibold">Supplier Invoice No</dt><dd>{doc.vendorDocNo || doc.salesInvoiceNo || '—'}</dd></div>
          <div className="grid grid-cols-[140px_1fr] gap-x-2"><dt className="font-semibold">Delivery Challan Ref</dt><dd>{doc.deliveryChallanNo || '—'}</dd></div>
          {doc.acceptedBy && (
            <div className="grid grid-cols-[140px_1fr] gap-x-2"><dt className="font-semibold">Accepted By</dt><dd>{doc.acceptedBy} ({dateStr(doc.acceptedAt)})</dd></div>
          )}
        </dl>
      </div>

      <div className={styles.scrollTable}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Sl No</th>
              <th>Barcode</th>
              <th>Item Name</th>
              <th>HSN</th>
              <th>Qty</th>
              <th>UOM</th>
              <th>Rate</th>
              <th>Disc %</th>
              <th>Taxable</th>
              <th>GST %</th>
              {showLocal && <><th>CGST</th><th>SGST</th></>}
              {showIgst && <th>IGST</th>}
              <th>Net Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((l, idx) => (
              <tr key={l.lineId || idx}>
                <td>{idx + 1}</td>
                <td className="font-semibold">{l.barcodeNo || '—'}</td>
                <td>{l.printDescription || l.itemName || l.itemCode || '—'}</td>
                <td>{l.hsn || '—'}</td>
                <td className={styles.number}>{l.qty}</td>
                <td>{l.uom || '—'}</td>
                <td className={styles.number}>{inr(l.unitRate)}</td>
                <td className={styles.number}>{Number(l.discountPct || 0).toFixed(2)}</td>
                <td className={styles.number}>{inr(l.beforeTax)}</td>
                <td className={styles.number}>{l.gstPct}%</td>
                {showLocal && <>
                  <td className={styles.number}>{inr(l.cgst)}</td>
                  <td className={styles.number}>{inr(l.sgst)}</td>
                </>}
                {showIgst && <td className={styles.number}>{inr(l.igst)}</td>}
                <td className={styles.number}>{inr(l.netAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.details + ' border-x border-b border-line p-3'}>
        <div>
          <div className="font-semibold">Total Quantity</div>
          <div>{doc.totalQuantity}</div>
          <div className="mt-3 font-semibold">Amount in Words</div>
          <div>{amountInWords(doc.netPurchaseAmt ?? doc.totalPayable ?? 0)}</div>
        </div>
        <dl>
          <div className="grid grid-cols-[120px_1fr] gap-x-2"><dt className="font-semibold">Taxable Value</dt><dd className="text-right">{inr(doc.taxableValue)}</dd></div>
          {showLocal && <>
            <div className="grid grid-cols-[120px_1fr] gap-x-2"><dt className="font-semibold">CGST</dt><dd className="text-right">{inr(doc.cgstTotal)}</dd></div>
            <div className="grid grid-cols-[120px_1fr] gap-x-2"><dt className="font-semibold">SGST</dt><dd className="text-right">{inr(doc.sgstTotal)}</dd></div>
          </>}
          {showIgst && <div className="grid grid-cols-[120px_1fr] gap-x-2"><dt className="font-semibold">IGST</dt><dd className="text-right">{inr(doc.igstTotal)}</dd></div>}
          <div className="grid grid-cols-[120px_1fr] gap-x-2"><dt className="font-semibold">Round Off</dt><dd className="text-right">{inr(doc.roundOff)}</dd></div>
          <div className="mt-2 border-t border-line pt-2 font-bold grid grid-cols-[120px_1fr] gap-x-2">
            <dt>Net Amount</dt><dd className="text-right">{inr(doc.netPurchaseAmt ?? doc.totalPayable ?? 0)}</dd>
          </div>
        </dl>
      </div>
    </article>
  );
}

function InterStorePurchaseDetailInner({ id }) {
  const searchParams = useSearchParams();
  const autoPrint = searchParams.get('print') === '1';

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);
  const printRef = useRef(null);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    let off = false;
    fetch('/api/is-purchases/' + id, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Could not load Purchase Invoice.');
        if (!off) setData(d);
      })
      .catch((e) => { if (!off) setError(e.message || 'Could not load Purchase Invoice.'); });
    return () => { off = true; };
  }, [id]);

  useEffect(() => {
    if (autoPrint && mounted && data) {
      const t = setTimeout(() => window.print(), 250);
      return () => clearTimeout(t);
    }
  }, [autoPrint, mounted, data]);

  return (
    <section className="card">
      <div className="card-head flex-wrap gap-2">
        <span className="card-title">Interstore Purchase Invoice</span>
        <span className="flex-1" />
        {data && (
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            Print
          </button>
        )}
        <Link className="btn btn-ghost" href="/admin/transaction/interstoresell/purchases">Back</Link>
      </div>
      <div className="card-body">
        {data ? <PurchaseSheet doc={data.doc} parties={data.parties} /> : <p>{error || 'Loading Purchase Invoice…'}</p>}
      </div>
      {mounted && data && createPortal(
        <div className={'print-doc ' + styles.printCopy} ref={printRef}>
          <PurchaseSheet doc={data.doc} parties={data.parties} />
        </div>,
        document.body
      )}
    </section>
  );
}

export default function InterStorePurchaseDetailPage({ params }) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="p-6 text-sm text-inkmuted">Loading Purchase Invoice...</div>}>
      <InterStorePurchaseDetailInner id={id} />
    </Suspense>
  );
}

'use client';

import { Suspense, use, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { amountInWords } from '@/lib/amountWords';
import { returnReasonLabel, savedReturnReason } from '@/lib/purchaseReturnReasons';
import styles from '@/components/StoreTradeDocument.module.css';

const inr = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(v || 0));
const dateStr = (v) => (v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '—');

function PurchaseReturnSheet({ doc, parties }) {
  const items = doc.items || [];
  const showIgst = Number(doc.igstTotal || 0) > 0 || doc.gstMode === 'igst';
  const showLocal = !showIgst;
  const retBiz = parties?.returningBusiness?.businessPrintName || parties?.returningBusiness?.name || '';
  const whBiz = parties?.warehouseBusiness?.businessPrintName || parties?.warehouseBusiness?.name || '';

  return (
    <article className={styles.sheet}>
      <header className="border border-line p-3 text-center">
        <h2 className="text-base font-bold uppercase">Purchase Return / Debit Note</h2>
        <div className="mt-1 font-bold">{retBiz}</div>
        <div>{parties?.returningLocation?.name}</div>
        {parties?.returningGstin && <div>GSTIN {parties.returningGstin}</div>}
      </header>

      <div className={styles.details + ' border-x border-b border-line p-3'}>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase">Return To (Supplier)</div>
          <div className="font-bold">{whBiz}</div>
          <div>{parties?.warehouseLocation?.name}</div>
          {parties?.warehouseGstin && <div>GSTIN {parties.warehouseGstin}</div>}
        </div>
        <dl>
          <div className="grid grid-cols-[150px_1fr] gap-x-2"><dt className="font-semibold">Return No</dt><dd>{doc.returnNo}</dd></div>
          <div className="grid grid-cols-[150px_1fr] gap-x-2"><dt className="font-semibold">Return Date</dt><dd>{dateStr(doc.returnDate)}</dd></div>
          <div className="grid grid-cols-[150px_1fr] gap-x-2"><dt className="font-semibold">Purchase Invoice</dt><dd>{doc.purchaseInvoiceNo || '—'}</dd></div>
          <div className="grid grid-cols-[150px_1fr] gap-x-2"><dt className="font-semibold">Supplier Invoice</dt><dd>{doc.supplierInvoiceNo || '—'}</dd></div>
          <div className="grid grid-cols-[150px_1fr] gap-x-2"><dt className="font-semibold">Return DC Ref</dt><dd>{doc.returnDeliveryChallanNo || '—'}</dd></div>
          {doc.status === 'pending_receipt' && <div>Awaiting receipt at the supplying location</div>}
          {doc.status === 'cancelled' && <div>Cancelled</div>}
          <div className="grid grid-cols-[150px_1fr] gap-x-2"><dt className="font-semibold">Reason</dt><dd>{doc.reason || '—'}</dd></div>
        </dl>
      </div>

      <div className={styles.scrollTable}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Sl No</th>
              <th>Barcode</th>
              <th>Item Name</th>
              <th>Reason for Return</th>
              <th>Remarks</th>
              <th>HSN</th>
              <th>Qty</th>
              <th>UOM</th>
              <th>Rate</th>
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
                <td>{returnReasonLabel(savedReturnReason(l, doc.reason)) || '—'}</td>
                <td className="whitespace-normal">{l.remarks || '—'}</td>
                <td>{l.hsn || '—'}</td>
                <td className={styles.number}>{l.qty}</td>
                <td>{l.uom || '—'}</td>
                <td className={styles.number}>{inr(l.unitRate)}</td>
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
          <div>{doc.totalQty}</div>
          <div className="mt-3 font-semibold">Amount in Words</div>
          <div>{amountInWords(doc.netValue || 0)}</div>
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
            <dt>Net Value</dt><dd className="text-right">{inr(doc.netValue)}</dd>
          </div>
        </dl>
      </div>
    </article>
  );
}

function InterStorePurchaseReturnDetailInner({ id }) {
  const searchParams = useSearchParams();
  const autoPrint = searchParams.get('print') === '1';

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    let off = false;
    fetch('/api/is-purchase-return/' + id, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Could not load Purchase Return.');
        if (!off) setData(d);
      })
      .catch((e) => { if (!off) setError(e.message || 'Could not load Purchase Return.'); });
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
        <span className="card-title">Interstore Purchase Return</span>
        <span className="flex-1" />
        {data && (
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print</button>
        )}
        {data?.doc.returnDeliveryChallanId && <Link className="btn btn-ghost" href={'/admin/transaction/interstoresell/deliverychallan/' + data.doc.returnDeliveryChallanId}>View Return DC</Link>}
        <Link className="btn btn-ghost" href="/admin/transaction/interstoresell/purchasereturn">Back</Link>
      </div>
      <div className="card-body">
        {data ? <PurchaseReturnSheet doc={data.doc} parties={data.parties} /> : <p>{error || 'Loading Purchase Return…'}</p>}
      </div>
      {mounted && data && createPortal(
        <div className={'print-doc ' + styles.printCopy}>
          <PurchaseReturnSheet doc={data.doc} parties={data.parties} />
        </div>,
        document.body
      )}
    </section>
  );
}

export default function InterStorePurchaseReturnDetailPage({ params }) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="p-6 text-sm text-inkmuted">Loading Purchase Return...</div>}>
      <InterStorePurchaseReturnDetailInner id={id} />
    </Suspense>
  );
}

import { amountInWords } from '@/lib/amountWords';
import { returnReasonLabel, savedReturnReason } from '@/lib/purchaseReturnReasons';
import styles from '@/components/StoreTradeDocument.module.css';

const inr = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(v || 0));
const dateStr = (v) => (v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '—');

export default function StoreSalesReturnSheet({ doc, parties, acknowledgement = null, einvoiceEnvironment = '', orientation = 'portrait' }) {
  const isLandscape = orientation === 'landscape';
  const items = doc.items || [];
  const showIgst = Number(doc.igstTotal || 0) > 0 || doc.gstMode === 'igst';
  const showLocal = !showIgst;
  const whBiz = parties?.warehouseBusiness?.businessPrintName || parties?.warehouseBusiness?.name || '';
  const retBiz = parties?.returningBusiness?.businessPrintName || parties?.returningBusiness?.name || '';
  const qrCode = acknowledgement?.qrCode || '';
  const isSandbox = Boolean(acknowledgement?.sandbox || einvoiceEnvironment === 'sandbox');
  const ackDateStr = (v) => (v ? new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—');

  return (
    <article className={`${styles.sheet}${isLandscape ? ' ' + styles.landscape : ''}`}>
      <header className={`border border-line p-3 text-center ${qrCode ? 'grid grid-cols-[minmax(0,1fr)_148px] items-start gap-3' : ''}`}>
        <div>
          <h2 className="text-base font-bold uppercase">
            Inter Store Sales Return / Credit Note{doc.status === 'cancelled' ? ' (CANCELLED)' : ''}
          </h2>
          {isSandbox && acknowledgement?.irn ? <p className="text-xs font-bold uppercase">SANDBOX TEST DOCUMENT</p> : null}
          <div className="mt-1 font-bold">{whBiz}</div>
          <div>{parties?.warehouseLocation?.name}</div>
          {parties?.warehouseGstin && <div>GSTIN {parties.warehouseGstin}</div>}
        </div>
        {qrCode && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qrCode}
            width="148"
            height="148"
            alt="Signed e-invoice QR code"
            className="size-[148px] [image-rendering:pixelated]"
          />
        )}
      </header>

      <div className={styles.details + ' border-x border-b border-line p-3'}>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase">Returned By (Branch)</div>
          <div className="font-bold">{retBiz}</div>
          <div>{parties?.returningLocation?.name}</div>
          {parties?.returningGstin && <div>GSTIN {parties.returningGstin}</div>}
        </div>
        <dl>
          <div className="grid grid-cols-[160px_1fr] gap-x-2"><dt className="font-semibold">Sales Return No</dt><dd>{doc.returnNo}</dd></div>
          <div className="grid grid-cols-[160px_1fr] gap-x-2"><dt className="font-semibold">Return Date</dt><dd>{dateStr(doc.returnDate)}</dd></div>
          <div className="grid grid-cols-[160px_1fr] gap-x-2"><dt className="font-semibold">RDC No</dt><dd>{(Array.isArray(doc.returnDeliveryChallanNos) && doc.returnDeliveryChallanNos.length ? doc.returnDeliveryChallanNos.join(', ') : doc.returnDeliveryChallanNo) || '—'}</dd></div>
          <div className="grid grid-cols-[160px_1fr] gap-x-2"><dt className="font-semibold">Original Sales Invoice</dt><dd>{(Array.isArray(doc.salesInvoiceNos) && doc.salesInvoiceNos.length ? doc.salesInvoiceNos.join(', ') : doc.salesInvoiceNo) || '—'}</dd></div>
          <div className="grid grid-cols-[160px_1fr] gap-x-2"><dt className="font-semibold">Linked Purchase Return</dt><dd>{doc.linkedPurchaseReturnNo || '—'}</dd></div>
          <div className="grid grid-cols-[160px_1fr] gap-x-2"><dt className="font-semibold">Reason</dt><dd>{doc.reason || '—'}</dd></div>
          {acknowledgement?.ackNo && (
            <div className="grid grid-cols-[160px_1fr] gap-x-2"><dt className="font-semibold">Acknowledgement No</dt><dd>{acknowledgement.ackNo}</dd></div>
          )}
          {acknowledgement?.ackDate && (
            <div className="grid grid-cols-[160px_1fr] gap-x-2"><dt className="font-semibold">Acknowledgement Date</dt><dd>{ackDateStr(acknowledgement.ackDate)}</dd></div>
          )}
          {acknowledgement?.irn && (
            <div className="grid grid-cols-[160px_1fr] gap-x-2"><dt className="font-semibold">IRN</dt><dd className="break-all font-mono text-[10.5px] leading-snug">{acknowledgement.irn}</dd></div>
          )}
        </dl>
      </div>

      <div className={styles.scrollTable}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Sl No</th>
              <th>Barcode</th>
              <th>Description</th>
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
                <td className={styles.nowrapCol}>{idx + 1}</td>
                <td className={`font-semibold ${styles.nowrapCol}`}>{l.barcodeNo || '—'}</td>
                <td>{l.printDescription || l.itemName || l.itemCode || '—'}</td>
                <td>{returnReasonLabel(savedReturnReason(l, doc.reason)) || '—'}</td>
                <td className="whitespace-normal">{l.remarks || '—'}</td>
                <td className={styles.nowrapCol}>{l.hsn || '—'}</td>
                <td className={styles.number}>{l.qty}</td>
                <td className={styles.nowrapCol}>{l.uom || '—'}</td>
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
            <dt>Net Amount</dt><dd className="text-right">{inr(doc.netValue)}</dd>
          </div>
        </dl>
      </div>
    </article>
  );
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import StoreChallanPrintSheet from './StoreChallanPrintSheet';
import ProductImage from './ProductImage';
import { amountInWords } from '@/lib/amountWords';
import { returnReasonLabel, savedReturnReason } from '@/lib/purchaseReturnReasons';
import { isConsolidatedCompatibleWithSigned, storeInvoicePresentation } from '@/lib/storeInvoiceDisplay';
import { finalPayableRounding, GST_MODE, num, r2 } from '@/lib/storeSell';
import GstzenInvoiceStatus from './GstzenInvoiceStatus';
import InterStoreStatutoryActions from './InterStoreStatutoryActions';
import PrintOrientationControl, { usePrintOrientation } from './PrintOrientationControl';
import styles from './StoreTradeDocument.module.css';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const quantity = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });
const inr = (value) => value == null ? '—' : currency.format(value);
const wholeCurrency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrWhole = (value) => value == null ? '—' : wholeCurrency.format(value);
const date = (value) => value ? new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '—';
const businessName = (business) => business?.businessPrintName || business?.name;
const address = (site) => [site?.addressLine1, site?.addressLine2, site?.city, site?.state].filter(Boolean).join(', ');
const quantities = (lines) => lines.map(line => [quantity.format(line.qty), line.uom].filter(Boolean).join(' ')).join(' · ');
const Heads = ({ labels }) => <thead><tr>{labels.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>;

function Detail({ label, children }) {
  return <div className="grid grid-cols-[minmax(84px,1fr)_minmax(0,2fr)] gap-x-2">
    <dt className="font-semibold">{label}</dt><dd className="break-words">{children || '—'}</dd>
  </div>;
}

function Party({ business, location, billingAddress, gstin }) {
  const pin = location?.zipCode || business?.zipCode;
  const telephone = location?.mobile || location?.alternateContactNumber || business?.mobile || business?.alternateContactNumber;
  const gstNumber = gstin || location?.gstin || business?.gstin;
  return <>
    <div className="font-bold">{businessName(business)}</div>
    <div>{location?.name}</div>
    <div>{billingAddress || address(location) || address(business)}</div>
    {pin && <div>PIN {pin}</div>}
    {telephone && <div>Telephone {telephone}</div>}
    {gstNumber && <div>GSTIN {gstNumber}</div>}
  </>;
}

export function InvoiceSheet({ doc, parties, acknowledgement, model, statutory, consolidated = false, barcodeWise = false, orientation = 'portrait' }) {
  const isLandscape = orientation === 'landscape';
  const { rows, taxRows, showIgst, showLocal, gross, discount } = model;
  const amountColumns = [...(showLocal ? ['CGST', 'SGST'] : []), ...(showIgst ? ['IGST'] : [])];
  const qrCode = acknowledgement?.qrCode;
  const useSummaryTotals = consolidated || barcodeWise;
  const showDiscount = (consolidated || barcodeWise) && rows.some(row => row.discount !== 0);
  /* Present the final whole-rupee payable cleanly when consolidated (or in WSP
     barcode-wise mode so both modes reconcile identically). Stored and statutory
     amounts stay untouched; the single Final Rounding row keeps the printed
     column reconciling (round off + payable rounding + display rounding combined). */
  const netDisplay = useSummaryTotals ? finalPayableRounding(num(doc.netValue)).payableAmount : num(doc.netValue);
  const finalRounding = useSummaryTotals
    ? r2(netDisplay - num(doc.taxableValue) - num(doc.igstTotal) - num(doc.cgstTotal) - num(doc.sgstTotal))
    : null;
  const tableClass = barcodeWise ? `${styles.table} ${styles.wspBarcodeTable}` : styles.table;
  return <article className={`${styles.sheet}${isLandscape ? ' ' + styles.landscape : ''}`}>
    <header className={`border border-line p-3 text-center ${qrCode ? 'grid grid-cols-[minmax(0,1fr)_148px] items-start gap-3' : ''}`}>
      <div>
      <h2 className="text-base font-bold uppercase">Tax Invoice</h2>
      {acknowledgement?.sandbox || statutory?.environment === 'sandbox' ? <p className="font-bold">SANDBOX TEST DOCUMENT</p> : null}
      {(statutory?.queued && !acknowledgement || (statutory?.einvoice?.required || statutory?.einvoice?.status === 'FAILED') && !acknowledgement?.qrCode)
        && <p className="font-bold">STATUTORY REGISTRATION INCOMPLETE</p>}
      <div className="mt-1">
        <Party business={parties.seller} location={parties.source} />
      </div>
      </div>
      {qrCode && <img src={qrCode} width="148" height="148" alt="Signed e-invoice QR code" className="size-[148px] [image-rendering:pixelated]" />}
    </header>
    <div className={styles.details + ' border-x border-b border-line p-3'}>
      <div>
        <div className="mb-1 text-xs font-semibold uppercase">Bill To</div>
        <Party business={parties.buyer} location={parties.destination || { name: doc.toLocationName }} billingAddress={doc.customerAddress} gstin={doc.customerGstn} />
      </div>
      <dl>
        <Detail label="Invoice Number">{doc.invoiceNo}</Detail>
        <Detail label="Invoice Date">{date(doc.invoiceDate)}</Detail>
        <Detail label="DC Reference">{(doc.deliveryChallanNos || []).join(', ')}</Detail>
        {acknowledgement?.ackNo && <Detail label="Acknowledgement No">{acknowledgement.ackNo}</Detail>}
        {acknowledgement?.ackDate && <Detail label="Acknowledgement Date">{date(acknowledgement.ackDate)}</Detail>}
        {acknowledgement?.irn && <Detail label="IRN">{acknowledgement.irn}</Detail>}
        {statutory?.ewayBill?.status === 'GENERATED' && <>
          <Detail label="E-Way Bill">{statutory.ewayBill.ewbNo}</Detail>
          <Detail label="Valid until">{new Date(statutory.ewayBill.validTill).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</Detail>
        </>}
      </dl>
    </div>
    <div className={styles.scrollTable}>
      <table className={tableClass} aria-label={barcodeWise ? 'Tax Invoice barcode-wise items' : 'Tax Invoice items'}>
        <Heads labels={['Sl No', ...(barcodeWise ? ['Barcode No'] : []), 'HSN', 'Item Name', 'Qty', 'UOM',
          barcodeWise ? 'Rate' : (consolidated ? 'Avg. Rate' : 'Rate'),
          ...(showDiscount ? ['Discount'] : []), 'Taxable Amount', 'Tax %', ...amountColumns, 'Amount']} />
        <tbody>{rows.map((row, index) => (
          <tr key={row.key}>
            <td className={styles.nowrapCol}>{row.serialNumber ?? index + 1}</td>
            {barcodeWise && <td className={styles.nowrapCol}>{row.barcodeNo || '—'}</td>}
            <td className={styles.nowrapCol}>{row.hsn || '—'}</td>
            <td className={barcodeWise ? styles.wspItemCell : undefined}>{row.itemName || '—'}</td>
            <td className={styles.number}>{quantity.format(row.qty)}</td><td className={styles.nowrapCol}>{row.uom || '—'}</td>
            <td className={styles.number}>{inr(barcodeWise ? row.unitRate : (consolidated ? row.averageRate : row.unitRate))}</td>
            {showDiscount && <td className={styles.number}>{inr(row.discount)}</td>}
            <td className={styles.number}>{inr(row.beforeTax)}</td>
            <td className={styles.number}>{row.gstPct}%</td>
            {amountColumns.map(name => <td key={name} className={styles.number}>{inr(row[name.toLowerCase()])}</td>)}
            <td className={styles.number}>{inr(row.netAmount)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
    {showDiscount && !barcodeWise && <p className="mt-1 px-2 text-xs">Avg. Rate is the taxable rate after discounts.</p>}
    {consolidated && model.discrepancies.length > 0 && <div role="status" className="border border-amber-300 p-2">
      <p className="font-semibold">Saved invoice totals differ from the item totals</p>
      <ul className="list-disc pl-4">{model.discrepancies.map(({ label, saved, subtotal }) =>
        <li key={label}>{label} · Saved {inr(saved)} · Items {inr(subtotal)}</li>)}</ul>
    </div>}
    <div className={styles.details + ' border-x border-b border-line p-3'}>
      <div>
        <div className="font-semibold">Total Quantity</div>
        <div>{quantities(model.quantities)}</div>
        <div className="mt-3 font-semibold">Amount in Words</div>
        <div>{amountInWords(netDisplay)}</div>
      </div>
      <dl>
        <Detail label="Gross Total">{inr(gross)}</Detail>
        <Detail label="Discount">{inr(discount)}</Detail>
        <Detail label="Subtotal">{inr(doc.taxableValue)}</Detail>
        {showLocal && <><Detail label="CGST">{inr(doc.cgstTotal)}</Detail><Detail label="SGST">{inr(doc.sgstTotal)}</Detail></>}
        {showIgst && <Detail label="IGST">{inr(doc.igstTotal)}</Detail>}
        {useSummaryTotals ? (
          finalRounding !== 0 && <Detail label="Final Rounding">{inr(finalRounding)}</Detail>
        ) : (
          <>
            <Detail label="Round Off">{inr(doc.roundOff)}</Detail>
            {Number(doc.payableRounding ?? 0) !== 0 && <Detail label="Final Rounding">{inr(doc.payableRounding)}</Detail>}
          </>
        )}
        <div className="mt-2 border-t border-line pt-2 font-bold"><Detail label="Net Amount">{useSummaryTotals ? inrWhole(netDisplay) : inr(doc.netValue)}</Detail></div>
      </dl>
    </div>
    <h3 className="mb-2 mt-4 font-bold">HSN-wise Tax Summary</h3>
    <div className={styles.scrollTable}>
      <table className={styles.table} aria-label="HSN-wise Tax Summary">
        <Heads labels={['HSN', 'UOM', 'Quantity', 'Taxable Value', ...amountColumns.flatMap(name => [name + ' Rate', name + ' Amount']), 'Net Amount']} />
        <tbody>{taxRows.map(row => (
          <tr key={row.key}>
            <td>{row.hsn || '—'}</td><td>{row.uom || '—'}</td><td className={styles.number}>{quantity.format(row.qty)}</td>
            <td className={styles.number}>{inr(row.beforeTax)}</td>
            {amountColumns.map(name => {
              const applies = (name === 'IGST') === (row.mode === GST_MODE.IGST);
              const rate = applies ? (name === 'IGST' ? row.gstPct : row.gstPct / 2) : 0;
              return [
                <td key={name + 'Rate'} className={styles.number}>{rate}%</td>,
                <td key={name + 'Amount'} className={styles.number}>{inr(row[name.toLowerCase()])}</td>,
              ];
            })}
            <td className={styles.number}>{inr(row.netAmount)}</td>
          </tr>
        ))}
          {/* Summary rows stay in tbody (not tfoot) so browser print never repeats totals on earlier pages. */}
          <tr className="font-semibold">
            <td colSpan={2}>Total</td><td>{quantities(model.quantities)}</td>
            <td className={styles.number}>{inr(doc.taxableValue)}</td>
            {amountColumns.map(name => <td key={name} colSpan={2} className={styles.number}>{inr(doc[name.toLowerCase() + 'Total'])}</td>)}
            <td className={styles.number}>{inr(taxRows.reduce((sum, row) => sum + row.netAmount, 0))}</td>
          </tr>
          {useSummaryTotals ? (
            finalRounding !== 0 && <tr>
              <td colSpan={3 + 2 * amountColumns.length + 1}>Final Rounding</td><td className={styles.number}>{inr(finalRounding)}</td>
            </tr>
          ) : (
            <>
              {Number(doc.roundOff) !== 0 && <tr>
                <td colSpan={3 + 2 * amountColumns.length + 1}>Round Off</td><td className={styles.number}>{inr(doc.roundOff)}</td>
              </tr>}
              {Number(doc.payableRounding ?? 0) !== 0 && <tr>
                <td colSpan={3 + 2 * amountColumns.length + 1}>Final Rounding</td><td className={styles.number}>{inr(doc.payableRounding)}</td>
              </tr>}
            </>
          )}
          <tr className="font-semibold">
            <td colSpan={3 + 2 * amountColumns.length + 1}>Invoice Net Amount</td><td className={styles.number}>{useSummaryTotals ? inrWhole(netDisplay) : inr(doc.netValue)}</td>
          </tr>
        </tbody>
      </table>
    </div>
    {doc.remarks && <p className="mt-4"><strong>Remarks</strong> {doc.remarks}</p>}
    <div className="mt-6 text-right font-semibold">Authorised Signatory</div>
  </article>;
}

function InwardSummary({ doc, preview = false, orientation = 'portrait' }) {
  const isLandscape = orientation === 'landscape';
  const status = { pending: 'Pending', accepted: 'Accepted', rejected: 'Rejected' }[doc.receivingStatus];
  const isReturn = doc.dcType === 'return';
  return <article className={`${styles.sheet}${isLandscape ? ' ' + styles.landscape : ''}`}>
    <h2 className="mb-2 text-center text-lg font-bold">Delivery Challan Inward Summary</h2>
    <div className="mb-3 grid grid-cols-2 gap-x-4 text-sm">
      <div><strong>DC No.</strong> {doc.dcNo}</div>
      <div><strong>Date</strong> {date(doc.dcDate)}</div>
      <div><strong>From</strong> {[doc.fromBusinessName, doc.fromLocationName].filter(Boolean).join(' / ')}</div>
      <div><strong>To</strong> {[doc.toBusinessName, doc.toLocationName].filter(Boolean).join(' / ')}</div>
      <div><strong>Sales Invoice No.</strong> {doc.salesInvoiceNo || '?'}</div>
      <div><strong>Receiving Status</strong> {status}</div>
    </div>
    <div className={preview ? 'overflow-x-auto' : undefined}>
      <table className={styles.table}>
        <Heads labels={['SL NO', 'BARCODE', 'ITEM CODE', 'ITEM NAME',
          ...(preview ? ['PRINT DESCRIPTION', 'IMAGE'] : []), 'HSN', 'UOM', 'QTY',
          ...(isReturn ? ['REASON FOR RETURN', 'REMARKS'] : ['RSP']),
          ...(preview ? ['RECEIVING STATUS'] : [])]} />
        <tbody>{doc.items.map((item, index) => <tr key={index}>
          <td className={styles.nowrapCol}>{index + 1}</td>
          <td className={styles.nowrapCol}>{item.barcodeNo}</td>
          <td className={styles.nowrapCol}>{item.itemCode}</td>
          <td>{item.itemName}</td>
          {preview && <td>{item.printDescription}</td>}
          {preview && <td><ProductImage src={item.image} name={item.itemName || item.itemCode} size={34} /></td>}
          <td className={styles.nowrapCol}>{item.hsn}</td>
          <td className={styles.nowrapCol}>{item.uom}</td>
          <td className={styles.number}>{quantity.format(item.qty ?? 0)}</td>
          {isReturn ? <><td>{returnReasonLabel(savedReturnReason(item, doc.returnReason))}</td><td>{item.remarks}</td></>
            : <td className={styles.number}>{item.rsp == null ? '?' : inr(item.rsp)}</td>}
          {preview && <td>{status}</td>}
        </tr>)}</tbody>
      </table>
    </div>
  </article>;
}

export default function StoreTradeDocument({ kind, id, onClose, printPreview = false, sales = false, statutoryPrint = false, wspBarcodePrint = false }) {
  const challan = kind === 'challan';
  const route = challan ? 'deliverychallan' : 'salesinvoice';
  const printContent = useRef(null);
  const printingRef = useRef(false);
  const [data, setData] = useState(null);
  const [problem, setProblem] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [revision, setRevision] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [orientation, setOrientation] = usePrintOrientation();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setProblem('');
    const endpoint = challan ? 'is-delivery-challan' : sales ? 'sell-salesinvoice' : 'is-sales-invoice';
    fetch('/api/' + endpoint + '/' + id + '?documentView=1', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Document could not be loaded.');
        if (!controller.signal.aborted) setData(payload);
      })
      .catch(error => { if (!controller.signal.aborted) setProblem(error.message); });
    return () => controller.abort();
  }, [challan, id, revision, sales]);

  useEffect(() => {
    if (!data?.statutory?.queued && !data?.dispatchHold) return;
    const timer = setTimeout(() => setRevision(value => value + 1), 8000);
    return () => clearTimeout(timer);
  }, [data]);

  async function print() {
    if (!data || !printContent.current || printingRef.current) return;
    printingRef.current = true;
    const clearPrinting = () => { printingRef.current = false; };
    window.addEventListener('afterprint', clearPrinting, { once: true });
    try {
      const images = Array.from(printContent.current.querySelectorAll('img') || []);
      if (images.length > 0) {
        await Promise.race([
          Promise.allSettled(images.map(img => (img.complete ? Promise.resolve() : img.decode().catch(() => {})))),
          new Promise(resolve => setTimeout(resolve, 1200)),
        ]);
      }
      window.print();
    } finally {
      /* Fallback reset in case the browser suppresses or skips `afterprint` */
      setTimeout(clearPrinting, 500);
    }
  }

  const isWspBarcodePrint = !challan && !sales && (wspBarcodePrint || data?.doc?.billingType === 'wsp');
  const model = useMemo(() => data && !challan ? storeInvoicePresentation(data.doc, { consolidate: !sales }) : null, [data, challan, sales]);
  const barcodeWiseModel = useMemo(
    () => (isWspBarcodePrint && data?.doc ? storeInvoicePresentation(data.doc, { consolidate: false, barcodeWise: true }) : null),
    [isWspBarcodePrint, data]
  );
  const showWspBarcodeSheet = isWspBarcodePrint && expanded && Boolean(barcodeWiseModel);
  const statutoryDoc = useMemo(() => data && statutoryPrint && data.signedInvoice ? { ...data.doc, ...data.signedInvoice } : data?.doc,
    [data, statutoryPrint]);
  const statutoryCompatible = useMemo(() => data && !challan && !sales
    ? isConsolidatedCompatibleWithSigned(data.doc, model, data.signedInvoice)
    : false, [data, challan, sales, model]);
  const useConsolidatedOnPrint = !sales && (!statutoryPrint || statutoryCompatible);
  const statutoryModel = useMemo(() => !useConsolidatedOnPrint && statutoryPrint && statutoryDoc
    ? storeInvoicePresentation(statutoryDoc, { consolidate: false, preserveRows: Boolean(data?.signedInvoice) }) : null,
  [useConsolidatedOnPrint, statutoryPrint, statutoryDoc, data?.signedInvoice]);
  const invoiceSheet = data && !challan && (
    showWspBarcodeSheet ? (
      <InvoiceSheet
        {...data}
        doc={data.doc}
        model={barcodeWiseModel}
        consolidated={false}
        barcodeWise
        orientation={orientation}
      />
    ) : (
      <InvoiceSheet
        {...data}
        doc={useConsolidatedOnPrint ? data.doc : statutoryDoc}
        model={useConsolidatedOnPrint ? model : (statutoryModel || model)}
        consolidated={useConsolidatedOnPrint}
        orientation={orientation}
      />
    )
  );
  const printSheet = data && (data.inwardSummary ? (data.mayPrint && <InwardSummary doc={data.doc} orientation={orientation} />)
    : challan ? <StoreChallanPrintSheet {...data} orientation={orientation} /> : invoiceSheet);
  /* The challan has ONE document design: the print sheet. The list's View
     popup and the print page both render it (preview styling on screen), so
     what the operator sees is exactly what comes out of the printer. */
  const screenSheet = data && (data.inwardSummary ? <InwardSummary doc={data.doc} preview orientation={orientation} /> : challan
    ? <StoreChallanPrintSheet {...data} preview orientation={orientation} />
    : invoiceSheet);
  const title = challan ? 'Delivery Challan' : 'Sales Invoice';
  const printHref = '/admin/transaction/interstoresell/salesinvoice/print/' + id;
  const registered = Boolean(data?.statutory?.einvoice?.irn || data?.statutory?.ewayBill?.ewbNo);

  return <section className={printPreview ? 'bg-white' : 'card'} aria-label={'View Interstore ' + title}>
    <div className={printPreview ? 'flex flex-wrap items-center gap-2 border-b border-line px-4 py-2' : 'card-head flex-wrap gap-2'}>
      <span className="card-title">{title}</span>
      <span className="flex-1" />
      {model && <button type="button" className="btn btn-outline" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{isWspBarcodePrint ? (expanded ? 'View Item Summary' : 'View Barcode Details') : (expanded ? 'Hide Barcode Details' : 'View Barcode Details')}</button>}
      {model && !sales && registered && !statutoryCompatible && <Link className="btn btn-outline" href={printHref + (statutoryPrint ? '' : '?document=statutory')}>
        {statutoryPrint ? 'View Item Summary' : 'View Statutory Invoice'}
      </Link>}
      {!challan && !sales && !printPreview && !statutoryPrint && data && (
        <InterStoreStatutoryActions
          id={id}
          initialSummary={data.statutory}
          onChange={() => setRevision(value => value + 1)}
        />
      )}
      {data && (!data.inwardSummary || data.mayPrint) && (
        <>
          <PrintOrientationControl value={orientation} onChange={setOrientation} />
          <button type="button" className="btn btn-primary" disabled={!challan && Boolean(data.dispatchHold)} onClick={print}>Print / Download PDF</button>
        </>
      )}
      {onClose
        ? <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
        : <Link className="btn btn-ghost" href={'/admin/transaction/' + (sales ? 'sell/' : 'interstoresell/') + route}>Back</Link>}
    </div>
    <div className={printPreview ? 'overflow-x-auto' : 'card-body'}>
      {data ? screenSheet : <p role={problem ? 'alert' : 'status'}>{problem || 'Loading document…'}</p>}
      {data && (data.dispatchHold || problem) && <p role="alert" className="mt-2 font-semibold">{data.dispatchHold || problem}</p>}
      {!challan && sales && !printPreview && data && <GstzenInvoiceStatus kind="sales" id={id} onChange={() => setRevision(value => value + 1)} />}
      {challan && !printPreview && data?.doc && !data.inwardSummary && (
        <div className="mt-4 space-y-3">
          {(data.doc.dcType === 'return' || data.doc.receivingStatus === 'accepted' || data.doc.receivingStatus === 'rejected' || data.doc.linkedPurchaseInvoice || data.doc.sourcePurchaseInvoice) && (
            <div className="rounded border border-line bg-[#fafafa] p-3 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  <strong>Receiving Status:</strong>{' '}
                  <span className={'pill ' + (data.doc.receivingStatus === 'accepted' ? 'pill-green' : data.doc.receivingStatus === 'rejected' ? 'pill-red' : 'pill-yellow')}>
                    {data.doc.receivingStatus === 'accepted' ? 'Accepted' : data.doc.receivingStatus === 'rejected' ? 'Rejected' : 'Pending'}
                  </span>
                </span>
                {data.doc.dcType === 'return' && (
                  <span className="pill pill-grey">Return Delivery Challan</span>
                )}
                {data.doc.linkedPurchaseInvoice?.purchaseInvoiceNo && (
                  <span>
                    <strong>Purchase Invoice:</strong>{' '}
                    <Link className="text-brand underline" href={'/admin/transaction/interstoresell/purchases/' + data.doc.linkedPurchaseInvoice._id}>
                      {data.doc.linkedPurchaseInvoice.purchaseInvoiceNo}
                    </Link>
                  </span>
                )}
                {data.doc.sourcePurchaseInvoice?.purchaseInvoiceNo && (
                  <span>
                    <strong>Against Purchase Invoice:</strong> {data.doc.sourcePurchaseInvoice.purchaseInvoiceNo}
                  </span>
                )}
              </div>
              {data.doc.returnReason && (
                <div className="mt-1.5 text-xs text-ink">
                  <strong>Return Reason:</strong> {data.doc.returnReason}
                </div>
              )}
              {data.doc.rejectionReason && (
                <div className="mt-1.5 text-xs text-danger">
                  <strong>Rejection Reason:</strong> {data.doc.rejectionReason}
                  {data.doc.rejectedBy ? ` — by ${data.doc.rejectedBy}` : ''}
                </div>
              )}
            </div>
          )}

          {Array.isArray(data.doc.items) && data.doc.items.length > 0 && (
            <details className="rounded border border-line p-3" open>
              <summary className="cursor-pointer text-sm font-bold">Item &amp; Image Details ({data.doc.items.length})</summary>
              <div className="mt-2 overflow-x-auto">
                <table className="dt w-full">
                  <Heads labels={['Image', 'Barcode', 'Item Code', 'Description', 'HSN', 'Qty', 'UOM',
                    ...(data.doc.dcType === 'return' ? ['Reason for Return'] : []), 'Remarks']} />
                  <tbody>{data.doc.items.map((item, idx) => (
                    <tr key={item.lineId || idx}>
                      <td><ProductImage src={item.image} name={item.itemName || item.itemCode} size={34} /></td>
                      <td className="font-semibold">{item.barcodeNo || '—'}</td>
                      <td>{item.itemCode || '—'}</td>
                      <td>{item.printDescription || item.itemName || '—'}</td>
                      <td>{item.hsn || item.hsnCode || '—'}</td>
                      <td>{quantity.format(item.qty || 0)}</td>
                      <td>{item.uom || '—'}</td>
                      {data.doc.dcType === 'return' && <td>{returnReasonLabel(savedReturnReason(item, data.doc.returnReason)) || '—'}</td>}
                      <td>{item.remarks || '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </details>
          )}
        </div>
      )}
      {challan && !printPreview && data?.salesInvoices?.length > 0 && <section className="mt-4" aria-label="Sales Invoices">
        <h3 className="mb-2 font-bold">Sales Invoices</h3>
        <div className="overflow-x-auto">
          <table className="dt w-full">
            <Heads labels={['Invoice No', 'Invoice Date', 'Taxable Value', 'GST', 'Invoice Total']} />
            <tbody>{data.salesInvoices.map(invoice => <tr key={invoice._id}>
              <td><Link className="text-brand underline" href={'/admin/transaction/interstoresell/salesinvoice/print/' + invoice._id}>{invoice.invoiceNo}</Link></td>
              <td>{date(invoice.invoiceDate)}</td>
              <td>{inr(invoice.taxableValue)}</td>
              <td>{inr((invoice.igstTotal || 0) + (invoice.cgstTotal || 0) + (invoice.sgstTotal || 0))}</td>
              <td className="font-semibold">{inr(invoice.netValue)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>}
      {expanded && model && !isWspBarcodePrint && <section className="mt-4 rounded border border-line p-4" aria-label="Barcode Details">
        <h3 className="mb-3 font-bold">Barcode Details</h3>
        {model.rows.map(row => <details key={row.key} className="border-b border-line py-2">
          <summary>{row.itemName || 'Item'} · {quantity.format(row.qty)} {row.uom}</summary>
          <ul className="ml-5 mt-1 list-disc">{row.barcodes.map((line, index) => (
            <li key={line.lineId || index}>{line.barcodeNo} · {quantity.format(line.qty)} {line.uom} · Unit rate {inr(line.unitRate)}
              {(line.challanNo || line.dcNo) && ' · ' + (line.challanNo || line.dcNo)}</li>
          ))}</ul>
        </details>)}
      </section>}
    </div>
    {mounted && data && (challan || !data.dispatchHold) && createPortal(
      <div className={'print-doc ' + styles.printCopy} ref={printContent}>{printSheet}</div>,
      document.body,
    )}
  </section>;
}

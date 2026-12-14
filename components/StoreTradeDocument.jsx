'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import ProductImage, { FallbackImg } from './ProductImage';
import StoreChallanPrintSheet from './StoreChallanPrintSheet';
import { amountInWords } from '@/lib/amountWords';
import { quantityByUom, storeInvoicePresentation } from '@/lib/storeInvoiceDisplay';
import { GST_MODE } from '@/lib/storeSell';
import styles from './StoreTradeDocument.module.css';

const challanColumns = ['Sl No', 'Item Code', 'Image', 'Item Name', 'HSN', 'GST Slab', 'UOM', 'Quantity', 'RSP'];
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const quantity = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const inr = (value) => value == null ? '—' : currency.format(value);
const date = (value) => value ? new Date(value).toLocaleDateString('en-GB') : '—';
const businessName = (business) => business?.businessPrintName || business?.name;
const address = (site) => [site?.addressLine1, site?.addressLine2, site?.city, site?.state].filter(Boolean).join(', ');
const quantities = (lines) => lines.map(line => [quantity.format(line.qty), line.uom].filter(Boolean).join(' ')).join(' · ');
const Heads = ({ labels }) => <thead><tr>{labels.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>;

function Detail({ label, children }) {
  return <div className="grid grid-cols-[minmax(84px,1fr)_minmax(0,2fr)] gap-x-2">
    <dt className="font-semibold">{label}</dt><dd className="break-words">{children || '—'}</dd>
  </div>;
}

function ChallanSheet({ doc, parties, onImage }) {
  const items = doc.items || [];
  return <article className={styles.sheet}>
    <h2 className="mb-3 border-b border-line pb-2 text-base font-bold">View Interstore Delivery Challan</h2>
    <dl className={styles.details + ' mb-4'}>
      <Detail label="DC Number">{doc.dcNo}</Detail>
      <Detail label="DC Date">{date(doc.dcDate)}</Detail>
      <Detail label="From Business">{businessName(parties.seller)}</Detail>
      <Detail label="To Business">{businessName(parties.buyer)}</Detail>
      <Detail label="From Location">{parties.source?.name}</Detail>
      <Detail label="To Location">{parties.destination?.name || doc.toLocationName}</Detail>
      <Detail label="Stock Point">{parties.stockPoint}</Detail>
      {doc.toStockPointId && <Detail label="Destination Stock Point">{parties.destinationStockPoint}</Detail>}
      <Detail label="Financial Year">{doc.finYear}</Detail>
      {(doc.customerGstn || parties.destination?.gstin) && <Detail label="GST Number">{doc.customerGstn || parties.destination.gstin}</Detail>}
      <Detail label="Total Items">{String(items.length)}</Detail>
      <Detail label="Total Quantity">{quantities(quantityByUom(items))}</Detail>
    </dl>
    <div className={styles.scrollTable}>
      <table className={styles.table} aria-label="Delivery Challan items">
        <Heads labels={challanColumns} />
        <tbody>{items.map((line, index) => (
          <tr key={line.lineId || index}>
            <td>{index + 1}</td><td>{line.barcodeNo || '—'}</td>
            <td><ProductImage src={line.image} alt={line.itemCode || line.itemName || line.barcodeNo} size={36} fit="contain" onOpen={onImage} /></td>
            <td>{line.itemCode || line.itemName || '—'}</td><td>{line.hsn || line.hsnCode || '—'}</td>
            <td>{line.gstSlab || '—'}</td><td>{line.uom || '—'}</td>
            <td className={styles.number}>{quantity.format(line.qty)}</td><td className={styles.number}>{inr(line.rsp)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
    {doc.remarks && <p className="mt-3"><strong>Remarks</strong> {doc.remarks}</p>}
  </article>;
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

function InvoiceSheet({ doc, parties, acknowledgement, model }) {
  const { rows, taxRows, showIgst, showLocal, gross, discount } = model;
  const amountColumns = [...(showLocal ? ['CGST', 'SGST'] : []), ...(showIgst ? ['IGST'] : [])];
  return <article className={styles.sheet}>
    <header className="relative border border-line p-3 text-center">
      <h2 className="text-base font-bold uppercase">Tax Invoice</h2>
      <div className="mt-1">
        <Party business={parties.seller} location={parties.source} />
      </div>
      {acknowledgement?.qrCode && <FallbackImg src={acknowledgement.qrCode} alt="Signed e-invoice QR code" className="mx-auto mt-2 size-20" />}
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
        {acknowledgement?.ackDate && <Detail label="Acknowledgement Date">{acknowledgement.ackDate}</Detail>}
        {acknowledgement?.irn && <Detail label="IRN">{acknowledgement.irn}</Detail>}
      </dl>
    </div>
    <div className={styles.scrollTable}>
      <table className={styles.table} aria-label="Tax Invoice items">
        <Heads labels={['Sl No', 'HSN', 'Item Name', 'Qty', 'UOM', 'Rate', 'Taxable Amount', 'Tax %', ...amountColumns, 'Amount']} />
        <tbody>{rows.map((row, index) => (
          <tr key={row.key}>
            <td>{index + 1}</td><td>{row.hsn || '—'}</td><td>{row.itemName || '—'}</td>
            <td className={styles.number}>{quantity.format(row.qty)}</td><td>{row.uom || '—'}</td>
            <td className={styles.number}>{inr(row.unitRate)}</td><td className={styles.number}>{inr(row.beforeTax)}</td>
            <td className={styles.number}>{row.gstPct}%</td>
            {amountColumns.map(name => <td key={name} className={styles.number}>{inr(row[name.toLowerCase()])}</td>)}
            <td className={styles.number}>{inr(row.netAmount)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
    <div className={styles.details + ' border-x border-b border-line p-3'}>
      <div>
        <div className="font-semibold">Total Quantity</div>
        <div>{quantities(model.quantities)}</div>
        <div className="mt-3 font-semibold">Amount in Words</div>
        <div>{amountInWords(doc.netValue)}</div>
      </div>
      <dl>
        <Detail label="Gross Total">{inr(gross)}</Detail>
        <Detail label="Discount">{inr(discount)}</Detail>
        <Detail label="Subtotal">{inr(doc.taxableValue)}</Detail>
        {showLocal && <><Detail label="CGST">{inr(doc.cgstTotal)}</Detail><Detail label="SGST">{inr(doc.sgstTotal)}</Detail></>}
        {showIgst && <Detail label="IGST">{inr(doc.igstTotal)}</Detail>}
        <Detail label="Round Off">{inr(doc.roundOff)}</Detail>
        <div className="mt-2 border-t border-line pt-2 font-bold"><Detail label="Net Amount">{inr(doc.netValue)}</Detail></div>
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
        ))}</tbody>
        <tfoot><tr className="font-semibold">
          <td colSpan={2}>Total</td><td>{quantities(model.quantities)}</td>
          <td className={styles.number}>{inr(doc.taxableValue)}</td>
          {amountColumns.map(name => <td key={name} colSpan={2} className={styles.number}>{inr(doc[name.toLowerCase() + 'Total'])}</td>)}
          <td className={styles.number}>{inr(taxRows.reduce((sum, row) => sum + row.netAmount, 0))}</td>
        </tr>
          {Number(doc.roundOff) !== 0 && <tr>
            <td colSpan={3 + 2 * amountColumns.length + 1}>Round Off</td><td className={styles.number}>{inr(doc.roundOff)}</td>
          </tr>}
          <tr className="font-semibold">
            <td colSpan={3 + 2 * amountColumns.length + 1}>Invoice Net Amount</td><td className={styles.number}>{inr(doc.netValue)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
    {doc.remarks && <p className="mt-4"><strong>Remarks</strong> {doc.remarks}</p>}
    <div className="mt-6 text-right font-semibold">Authorised Signatory</div>
  </article>;
}

export default function StoreTradeDocument({ kind, id, onClose, printPreview = false }) {
  const challan = kind === 'challan';
  const route = challan ? 'deliverychallan' : 'salesinvoice';
  const imageDialog = useRef(null);
  const printContent = useRef(null);
  const [data, setData] = useState(null);
  const [problem, setProblem] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [image, setImage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setProblem('');
    const endpoint = challan ? 'is-delivery-challan' : 'is-sales-invoice';
    fetch('/api/' + endpoint + '/' + id + '?documentView=1', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Document could not be loaded.');
        if (!controller.signal.aborted) setData(payload);
      })
      .catch(error => { if (!controller.signal.aborted) setProblem(error.message); });
    return () => controller.abort();
  }, [challan, id]);

  async function print() {
    const images = Array.from(printContent.current?.querySelectorAll('img') || []);
    await Promise.race([
      Promise.allSettled(images.map(img => img.decode())),
      new Promise(resolve => setTimeout(resolve, 1200)),
    ]);
    window.print();
  }

  const model = useMemo(() => data && !challan ? storeInvoicePresentation(data.doc) : null, [data, challan]);
  const printSheet = data && (challan ? <StoreChallanPrintSheet {...data} /> : <InvoiceSheet {...data} model={model} />);
  const screenSheet = data && (challan
    ? printPreview
      ? <StoreChallanPrintSheet {...data} preview />
      : <ChallanSheet {...data} onImage={src => { setImage(src); imageDialog.current.showModal(); }} />
    : <InvoiceSheet {...data} model={model} />);
  const title = challan ? 'Delivery Challan' : 'Sales Invoice';

  return <section className={printPreview ? 'bg-white' : 'card'} aria-label={'View Interstore ' + title}>
    <div className={printPreview ? 'flex flex-wrap items-center gap-2 border-b border-line px-4 py-2' : 'card-head flex-wrap gap-2'}>
      <span className="card-title">{title}</span>
      <span className="flex-1" />
      {model && <button type="button" className="btn btn-outline" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? 'Hide Barcode Details' : 'View Barcode Details'}</button>}
      {data && <button type="button" className="btn btn-primary" onClick={print}>Print</button>}
      {onClose
        ? <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
        : <Link className="btn btn-ghost" href={'/admin/transaction/interstoresell/' + route}>Back</Link>}
    </div>
    <div className={printPreview ? 'overflow-x-auto' : 'card-body'}>
      {data ? screenSheet : <p role={problem ? 'alert' : 'status'}>{problem || 'Loading document…'}</p>}
      {expanded && model && <section className="mt-4 rounded border border-line p-4" aria-label="Barcode Details">
        <h3 className="mb-3 font-bold">Barcode Details</h3>
        {model.rows.map(row => <details key={row.key} className="border-b border-line py-2">
          <summary>{row.itemName || 'Item'} · {quantity.format(row.qty)} {row.uom}</summary>
          <ul className="ml-5 mt-1 list-disc">{row.barcodes.map((line, index) => (
            <li key={line.challanLineId || index}>{line.barcodeNo} · {quantity.format(line.qty)} {line.uom} {line.dcNo && '· ' + line.dcNo}</li>
          ))}</ul>
        </details>)}
      </section>}
    </div>
    {challan && !printPreview && <dialog ref={imageDialog} className="m-auto max-w-[92vw] rounded bg-white p-4 backdrop:bg-black/50">
      <form method="dialog" className="mb-2 text-right"><button className="btn">Close image</button></form>
      {image && <FallbackImg src={image} alt="Enlarged product image" className="block max-h-[75vh] max-w-full object-contain" />}
    </dialog>}
    {data && createPortal(
      <div className={'print-doc ' + styles.printCopy} ref={printContent}>{printSheet}</div>,
      document.body,
    )}
  </section>;
}

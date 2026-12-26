'use client';

import styles from './StoreTradeDocument.module.css';
import { amountInWords } from '@/lib/amountWords';
import { storeInvoicePresentation } from '@/lib/storeInvoiceDisplay';
import { finalPayableRounding, GST_MODE, num, r2 } from '@/lib/storeSell';

const moneyFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
const wholeFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const qtyFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });
const fmtDateTime = (value) => (value ? new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—');
const fmtDate = (value) => (value ? new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '—');
const address = (site) => [site?.addressLine1, site?.addressLine2, site?.city, site?.state, site?.zipCode ? 'PIN ' + site.zipCode : ''].filter(Boolean).join(', ');
const MODES = { '1': 'Road', '2': 'Rail', '3': 'Air', '4': 'Ship' };
const VEHICLE_TYPES = { R: 'Regular', O: 'Over-dimensional' };
const formatQuantities = (lines) => lines
  .map((line) => [qtyFmt.format(line.qty), line.uom].filter(Boolean).join(' '))
  .join(' · ') || '0';

function Field({ label, children }) {
  return <div>
    <div className="text-[10px] font-semibold uppercase tracking-wide text-inkmuted print:text-neutral-600">{label}</div>
    <div className="break-words font-medium">{children || '—'}</div>
  </div>;
}

function PartyBlock({ title, name, gstin, lines }) {
  return <div className="min-w-0 rounded border border-line p-2">
    <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-inkmuted print:text-neutral-600">{title}</div>
    <div className="font-bold">{name || '—'}</div>
    {gstin && <div className="text-[11px]">GSTIN {gstin}</div>}
    {lines?.length > 0 && <div className="mt-0.5 text-[11px] text-inkmuted print:text-neutral-700">{lines.filter(Boolean).join(', ')}</div>}
  </div>;
}

/* Compact statutory E-Way Bill summary. Presentation of the saved GSTZen
   record only — never regenerates anything and never alters the official
   PDF/payload. When `salesReturnDoc` is passed (Sales Return EWB only), it
   reuses the exact Sales Return Item Summary / Detailed Barcode View, Totals,
   and HSN-wise Tax Summary calculations without touching Sales Invoice/GRT. */
export default function EWayBillSheet({
  doc,
  parties,
  itemRows = [],
  ewayBill,
  transport = {},
  generatedBy = '',
  qrSrc = '',
  environment = '',
  docTypeLabel = 'Tax Invoice',
  itemSummaryTitle = 'Invoice Item Summary',
  itemColumnLabel = 'Item',
  showBarcode = false,
  orientation = 'portrait',
  salesReturnDoc = null,
  viewMode = 'summary',
}) {
  const sellerGstin = parties?.source?.gstin || parties?.seller?.gstin || '';
  const buyerGstin = doc?.customerGstn || parties?.destination?.gstin || parties?.buyer?.gstin || '';
  const distance = ewayBill?.distance ?? transport?.distance;
  const expired = ewayBill?.validTill && Date.parse(ewayBill.validTill) <= Date.now();
  const isLandscape = orientation === 'landscape';
  const sheetClass = `${styles.sheet} ${styles.previewFrame} ${isLandscape ? `${styles.landscape} ${styles.landscapePreview}` : styles.portraitPreview}`;

  const useSrLayout = Boolean(salesReturnDoc);
  const srModel = useSrLayout ? storeInvoicePresentation(salesReturnDoc, { consolidate: true }) : null;
  const srShowBarcodes = useSrLayout && viewMode === 'barcodes';
  const srAmountColumns = srModel
    ? [...(srModel.showLocal ? ['CGST', 'SGST'] : []), ...(srModel.showIgst ? ['IGST'] : [])]
    : [];
  const srItems = useSrLayout && Array.isArray(salesReturnDoc.items) ? salesReturnDoc.items : [];
  const srNetDisplay = useSrLayout ? finalPayableRounding(num(salesReturnDoc.netValue)).payableAmount : 0;
  const srFinalRounding = useSrLayout
    ? r2(srNetDisplay - num(salesReturnDoc.taxableValue) - num(salesReturnDoc.igstTotal) - num(salesReturnDoc.cgstTotal) - num(salesReturnDoc.sgstTotal))
    : 0;

  return <article className={sheetClass} aria-label="Compact E-Way Bill">
    <header className="flex items-start justify-between gap-3 border border-line p-3">
      <div className="min-w-0">
        <h2 className="text-base font-bold uppercase">E-Way Bill</h2>
        {environment === 'sandbox' && <p className="font-bold">SANDBOX TEST DOCUMENT</p>}
        <div className="mt-1 text-lg font-bold tracking-wide">{ewayBill?.ewbNo || '—'}</div>
      </div>
      {qrSrc && <img src={qrSrc} width="96" height="96" alt="E-Way Bill QR code" className="size-24 shrink-0 [image-rendering:pixelated]"
        onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
    </header>

    <div className="border-x border-b border-line p-3">
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 sm:grid-cols-4">
        <Field label="E-Way Bill No">{ewayBill?.ewbNo}</Field>
        <Field label="E-Way Bill Date">{fmtDateTime(ewayBill?.generatedAt)}</Field>
        <Field label="Generated By">{generatedBy || 'GSTZen'}</Field>
        <Field label="Valid Until">
          {fmtDateTime(ewayBill?.validTill)}
          {expired ? <span className="ml-1 font-bold text-rose-700 print:text-black">(EXPIRED)</span> : null}
        </Field>
        <Field label="Document No">{doc?.invoiceNo}</Field>
        <Field label="Document Date">{fmtDate(doc?.invoiceDate)}</Field>
        <Field label="Document Type">{docTypeLabel}</Field>
        <Field label="Total Invoice Value">{doc?.netValue != null ? moneyFmt.format(finalPayableRounding(num(doc.netValue)).payableAmount) : '—'}</Field>
      </dl>
    </div>

    <div className={styles.details + ' border-x border-b border-line p-3'}>
      <PartyBlock
        title="Dispatch From"
        name={parties?.source?.name || parties?.seller?.businessPrintName || parties?.seller?.name}
        gstin={sellerGstin}
        lines={[address(parties?.source) || address(parties?.seller)]}
      />
      <PartyBlock
        title="Ship To"
        name={parties?.destination?.name || doc?.toLocationName || parties?.buyer?.businessPrintName || parties?.buyer?.name}
        gstin={buyerGstin}
        lines={[address(parties?.destination) || doc?.customerAddress || address(parties?.buyer)]}
      />
    </div>

    <div className="border-x border-b border-line p-3">
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 sm:grid-cols-4">
        <Field label="Transport Mode">{MODES[String(transport?.mode)] || transport?.mode || '—'}</Field>
        <Field label="Transporter ID">{transport?.transporterId}</Field>
        <Field label="Transporter Name">{transport?.transporterName}</Field>
        <Field label="Vehicle No">{transport?.vehicleNo}{transport?.vehicleType ? ' (' + (VEHICLE_TYPES[transport.vehicleType] || transport.vehicleType) + ')' : ''}</Field>
        <Field label="Transportation Distance">{distance != null && distance !== '' ? distance + ' km' : '—'}</Field>
        <Field label="Transport Doc No">{transport?.documentNo}</Field>
        <Field label="Transport Doc Date">{fmtDate(transport?.documentDate)}</Field>
      </dl>
    </div>

    {useSrLayout && srModel ? (
      <>
        <section className="mt-3">
          <h3 className="mb-1 font-semibold">
            {srShowBarcodes ? 'Returned Barcode Details' : itemSummaryTitle}
          </h3>
          <div className={styles.scrollTable}>
            {srShowBarcodes ? (
              <table className={`${styles.table} ${styles.srBarcodeTable}`} aria-label="E-Way Bill returned barcode details">
                <thead>
                  <tr>
                    <th scope="col" className={styles.srNowrap}>Sl No</th>
                    <th scope="col" className={styles.srNowrap}>Barcode</th>
                    <th scope="col" className={styles.srNowrap}>Original Invoice No.</th>
                    <th scope="col" className={styles.srNowrap}>Invoice Date</th>
                    <th scope="col" className={styles.srNowrap}>HSN</th>
                    <th scope="col">Item Name</th>
                    <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Qty</th>
                    <th scope="col" className={styles.srNowrap}>UOM</th>
                    <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Rate</th>
                    <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Taxable Amount</th>
                    <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Tax %</th>
                    {srAmountColumns.map((col) => (
                      <th key={col} scope="col" className={`${styles.number} ${styles.srNowrap}`}>{col}</th>
                    ))}
                    <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Net Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {srItems.map((line, idx) => {
                    const origInvNo = String(line.originalInvoiceNo || line.salesInvoiceNo || '').trim();
                    const origInvDt = line.originalInvoiceDate || line.salesInvoiceDate || null;
                    return (
                      <tr key={line.lineId || idx}>
                        <td className={styles.srNowrap}>{idx + 1}</td>
                        <td className={`font-semibold ${styles.srNowrap}`}>{line.barcodeNo || '—'}</td>
                        <td className={styles.srNowrap}>{origInvNo || 'Not Available'}</td>
                        <td className={styles.srNowrap}>{origInvDt ? fmtDate(origInvDt) : 'Not Available'}</td>
                        <td className={styles.srNowrap}>{line.hsn || line.hsnCode || '—'}</td>
                        <td className={styles.srNowrap}>{line.itemCode || line.itemName || '—'}</td>
                        <td className={`${styles.number} ${styles.srNowrap}`}>{qtyFmt.format(num(line.qty))}</td>
                        <td className={styles.srNowrap}>{line.uom || '—'}</td>
                        <td className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(num(line.unitRate))}</td>
                        <td className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(num(line.beforeTax))}</td>
                        <td className={`${styles.number} ${styles.srNowrap}`}>{num(line.gstPct)}%</td>
                        {srAmountColumns.map((col) => (
                          <td key={col} className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(num(line[col.toLowerCase()]))}</td>
                        ))}
                        <td className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(num(line.netAmount))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className={styles.table} aria-label="E-Way Bill item summary">
                <thead>
                  <tr>
                    <th scope="col" className={styles.srNowrap}>Sl No</th>
                    <th scope="col" className={styles.srNowrap}>HSN</th>
                    <th scope="col">Item Name</th>
                    <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Qty</th>
                    <th scope="col" className={styles.srNowrap}>UOM</th>
                    <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Avg. Rate</th>
                    <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Taxable Amount</th>
                    <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Tax %</th>
                    {srAmountColumns.map((col) => (
                      <th key={col} scope="col" className={`${styles.number} ${styles.srNowrap}`}>{col}</th>
                    ))}
                    <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {srModel.rows.map((row, index) => (
                    <tr key={row.key}>
                      <td className={styles.srNowrap}>{index + 1}</td>
                      <td className={styles.srNowrap}>{row.hsn || '—'}</td>
                      <td className={styles.srNowrap}>{row.itemName || '—'}</td>
                      <td className={`${styles.number} ${styles.srNowrap}`}>{qtyFmt.format(row.qty)}</td>
                      <td className={styles.srNowrap}>{row.uom || '—'}</td>
                      <td className={`${styles.number} ${styles.srNowrap}`}>{row.averageRate == null ? '—' : moneyFmt.format(row.averageRate)}</td>
                      <td className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(row.beforeTax)}</td>
                      <td className={`${styles.number} ${styles.srNowrap}`}>{row.gstPct}%</td>
                      {srAmountColumns.map((col) => (
                        <td key={col} className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(row[col.toLowerCase()])}</td>
                      ))}
                      <td className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(row.netAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {srModel.discrepancies.length > 0 && (
          <div role="status" className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
            <p className="font-semibold">Saved Sales Return totals differ from item totals</p>
            <ul className="list-disc pl-4">
              {srModel.discrepancies.map(({ label, saved, subtotal }) => (
                <li key={label}>{label} · Saved {moneyFmt.format(saved)} · Items {moneyFmt.format(subtotal)}</li>
              ))}
            </ul>
          </div>
        )}

        <div className={styles.details + ' mt-3 border border-line p-3'}>
          <div>
            <div className="font-semibold">Total Quantity</div>
            <div>{formatQuantities(srModel.quantities)}</div>
            <div className="mt-2 font-semibold">Amount in Words</div>
            <div>{amountInWords(srNetDisplay)}</div>
          </div>
          <dl>
            <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">Gross Total</dt><dd className={`text-right ${styles.srNowrap}`}>{moneyFmt.format(srModel.gross)}</dd></div>
            <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">Subtotal</dt><dd className={`text-right ${styles.srNowrap}`}>{moneyFmt.format(num(salesReturnDoc.taxableValue))}</dd></div>
            {srModel.showLocal && <>
              <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">CGST</dt><dd className={`text-right ${styles.srNowrap}`}>{moneyFmt.format(num(salesReturnDoc.cgstTotal))}</dd></div>
              <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">SGST</dt><dd className={`text-right ${styles.srNowrap}`}>{moneyFmt.format(num(salesReturnDoc.sgstTotal))}</dd></div>
            </>}
            {srModel.showIgst && (
              <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">IGST</dt><dd className={`text-right ${styles.srNowrap}`}>{moneyFmt.format(num(salesReturnDoc.igstTotal))}</dd></div>
            )}
            {srFinalRounding !== 0 && (
              <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">Final Rounding</dt><dd className={`text-right ${styles.srNowrap}`}>{moneyFmt.format(srFinalRounding)}</dd></div>
            )}
            <div className="mt-1.5 grid grid-cols-[130px_1fr] gap-x-2 border-t border-line pt-1.5 font-bold">
              <dt>Net Amount</dt><dd className={`text-right ${styles.srNowrap}`}>{wholeFmt.format(srNetDisplay)}</dd>
            </div>
          </dl>
        </div>

        <h3 className="mb-1 mt-3 font-bold">HSN-wise Tax Summary</h3>
        <div className={styles.scrollTable}>
          <table className={styles.table} aria-label="E-Way Bill HSN-wise Tax Summary">
            <thead>
              <tr>
                <th scope="col" className={styles.srNowrap}>HSN</th>
                <th scope="col" className={styles.srNowrap}>UOM</th>
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Quantity</th>
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Taxable Value</th>
                {srAmountColumns.flatMap((col) => [
                  <th key={col + 'Rate'} scope="col" className={`${styles.number} ${styles.srNowrap}`}>{col} Rate</th>,
                  <th key={col + 'Amt'} scope="col" className={`${styles.number} ${styles.srNowrap}`}>{col} Amount</th>,
                ])}
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Net Amount</th>
              </tr>
            </thead>
            <tbody>
              {srModel.taxRows.map((row) => (
                <tr key={row.key}>
                  <td className={styles.srNowrap}>{row.hsn || '—'}</td>
                  <td className={styles.srNowrap}>{row.uom || '—'}</td>
                  <td className={`${styles.number} ${styles.srNowrap}`}>{qtyFmt.format(row.qty)}</td>
                  <td className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(row.beforeTax)}</td>
                  {srAmountColumns.flatMap((col) => {
                    const applies = (col === 'IGST') === (row.mode === GST_MODE.IGST);
                    const rate = applies ? (col === 'IGST' ? row.gstPct : row.gstPct / 2) : 0;
                    return [
                      <td key={col + 'Rate'} className={`${styles.number} ${styles.srNowrap}`}>{rate}%</td>,
                      <td key={col + 'Amt'} className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(row[col.toLowerCase()])}</td>,
                    ];
                  })}
                  <td className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(row.netAmount)}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td colSpan={2}>Total</td>
                <td className={`${styles.number} ${styles.srNowrap}`}>{formatQuantities(srModel.quantities)}</td>
                <td className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(num(salesReturnDoc.taxableValue))}</td>
                {srAmountColumns.map((col) => (
                  <td key={col} colSpan={2} className={`${styles.number} ${styles.srNowrap}`}>
                    {moneyFmt.format(num(salesReturnDoc[col.toLowerCase() + 'Total']))}
                  </td>
                ))}
                <td className={`${styles.number} ${styles.srNowrap}`}>
                  {moneyFmt.format(r2(srModel.taxRows.reduce((sum, row) => sum + row.netAmount, 0)))}
                </td>
              </tr>
              {srFinalRounding !== 0 && (
                <tr>
                  <td colSpan={4 + 2 * srAmountColumns.length}>Final Rounding</td>
                  <td className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(srFinalRounding)}</td>
                </tr>
              )}
              <tr className="font-semibold">
                <td colSpan={4 + 2 * srAmountColumns.length}>Sales Return Net Amount</td>
                <td className={`${styles.number} ${styles.srNowrap}`}>{wholeFmt.format(srNetDisplay)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </>
    ) : itemRows.length > 0 && <section className="mt-3">
      <h3 className="mb-1 font-semibold">{itemSummaryTitle}</h3>
      <div className={styles.scrollTable}>
        <table className={`${styles.table} ${showBarcode ? styles.ewbBarcodeTable : ''}`} aria-label={showBarcode ? 'E-Way Bill returned barcode summary' : 'E-Way Bill invoice item summary'}>
          <thead>
            <tr>
              <th scope="col" className={styles.srNowrap}>Sl No</th>
              <th scope="col" className={showBarcode ? styles.srNowrap : undefined}>{itemColumnLabel}</th>
              <th scope="col" className={styles.srNowrap}>HSN</th>
              <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Qty</th>
              <th scope="col" className={styles.srNowrap}>UOM</th>
              <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Avg. Rate</th>
              <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Taxable Amount</th>
            </tr>
          </thead>
          <tbody>
            {itemRows.map((row, index) => <tr key={row.key || index}>
              <td className={styles.srNowrap}>{index + 1}</td>
              <td className={showBarcode ? `font-semibold ${styles.srNowrap}` : undefined}>
                {showBarcode ? (row.barcodeNo || '—') : (row.itemName || '—')}
              </td>
              <td className={styles.srNowrap}>{row.hsn || '—'}</td>
              <td className={`${styles.number} ${styles.srNowrap}`}>{qtyFmt.format(row.qty)}</td>
              <td className={styles.srNowrap}>{row.uom || '—'}</td>
              <td className={`${styles.number} ${styles.srNowrap}`}>{row.averageRate == null ? '—' : moneyFmt.format(row.averageRate)}</td>
              <td className={`${styles.number} ${styles.srNowrap}`}>{moneyFmt.format(row.beforeTax)}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </section>}

    <footer className="mt-2 flex items-center justify-between text-[10px] text-inkmuted print:text-neutral-600">
      <span>E-Way Bill generated via GSTZen{environment === 'sandbox' ? ' (sandbox)' : ''}</span>
      <span>Valid until {fmtDateTime(ewayBill?.validTill)}</span>
    </footer>
  </article>;
}

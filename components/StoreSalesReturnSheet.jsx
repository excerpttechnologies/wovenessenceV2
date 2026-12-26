import { amountInWords } from '@/lib/amountWords';
import { returnReasonLabel, savedReturnReason } from '@/lib/purchaseReturnReasons';
import { storeInvoicePresentation } from '@/lib/storeInvoiceDisplay';
import { finalPayableRounding, GST_MODE, num, r2 } from '@/lib/storeSell';
import styles from '@/components/StoreTradeDocument.module.css';

/* Sales Return print sheet — reuses the exact visual theme, typography,
   header, two-column party/meta layout, item summary consolidation, HSN-wise
   tax summary, rounding display, and Authorised Signatory pattern from
   InvoiceSheet (components/StoreTradeDocument.jsx) without touching it.

   Main print heading is strictly "SALES RETURN". The underlying E-Invoice
   document type remains CRN (Credit Note) in GSTZen. */

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const wholeCurrency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const qtyFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });

const inr = (value) => (value == null ? '—' : currency.format(value));
const inrWhole = (value) => (value == null ? '—' : wholeCurrency.format(value));
const dateStr = (v) => (v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '—');
const ackDateStr = (v) => (v ? new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—');
const businessName = (biz) => biz?.businessPrintName || biz?.name || '';
const fullAddress = (site, fallbackBiz) => {
  const line = [site?.addressLine1, site?.addressLine2, site?.city, site?.state].filter(Boolean).join(', ');
  if (line) return line;
  return [fallbackBiz?.addressLine1, fallbackBiz?.addressLine2, fallbackBiz?.city, fallbackBiz?.state].filter(Boolean).join(', ');
};
const formatQuantities = (lines) => lines
  .map((line) => [qtyFmt.format(line.qty), line.uom].filter(Boolean).join(' '))
  .join(' · ') || '0';

function Detail({ label, children }) {
  return (
    <div className="grid grid-cols-[minmax(120px,1.05fr)_minmax(0,1.95fr)] gap-x-2">
      <dt className="font-semibold">{label}</dt>
      <dd className="break-words">{children || '—'}</dd>
    </div>
  );
}

function Party({ business, location, gstin, locationOnly = false }) {
  const pin = location?.zipCode || business?.zipCode;
  const telephone = location?.mobile || location?.alternateContactNumber || business?.mobile || business?.alternateContactNumber;
  const gstNumber = gstin || location?.gstin || business?.gstin;
  const address = fullAddress(location, business);
  const bizTitle = businessName(business);
  const locTitle = location?.name || '';
  return (
    <>
      {locationOnly ? (
        <div className="font-bold">{locTitle || bizTitle}</div>
      ) : (
        <>
          <div className="font-bold">{bizTitle}</div>
          {locTitle && <div>{locTitle}</div>}
        </>
      )}
      {address && <div>{address}</div>}
      {pin && <div>PIN {pin}</div>}
      {telephone && <div>Telephone {telephone}</div>}
      {gstNumber && <div>GSTIN {gstNumber}</div>}
    </>
  );
}

export default function StoreSalesReturnSheet({
  doc,
  parties,
  acknowledgement = null,
  einvoiceEnvironment = '',
  ewayBill = null,
  transport = null,
  orientation = 'portrait',
  viewMode = 'summary',
}) {
  const isLandscape = orientation === 'landscape';
  const showBarcodes = viewMode === 'barcodes';
  const model = storeInvoicePresentation(doc, { consolidate: true });
  const { rows, taxRows, showIgst, showLocal, gross, discount } = model;
  const amountColumns = [...(showLocal ? ['CGST', 'SGST'] : []), ...(showIgst ? ['IGST'] : [])];
  const showDiscount = !showBarcodes && rows.some((row) => row.discount !== 0);

  const items = Array.isArray(doc.items) ? doc.items : [];
  const qrCode = acknowledgement?.qrCode || '';
  const irn = acknowledgement?.irn || '';
  const showEinvoiceCorner = Boolean(qrCode || irn);
  const isSandbox = Boolean(acknowledgement?.sandbox || einvoiceEnvironment === 'sandbox');

  const netDisplay = finalPayableRounding(num(doc.netValue)).payableAmount;
  const finalRounding = r2(
    netDisplay - num(doc.taxableValue) - num(doc.igstTotal) - num(doc.cgstTotal) - num(doc.sgstTotal)
  );
  const rdcText = (Array.isArray(doc.returnDeliveryChallanNos) && doc.returnDeliveryChallanNos.length
    ? doc.returnDeliveryChallanNos.join(', ')
    : doc.returnDeliveryChallanNo) || '';
  const invoiceText = (Array.isArray(doc.salesInvoiceNos) && doc.salesInvoiceNos.length
    ? doc.salesInvoiceNos.join(', ')
    : doc.salesInvoiceNo) || '';

  return (
    <article className={`${styles.sheet} ${styles.previewFrame} ${isLandscape ? `${styles.landscape} ${styles.landscapePreview}` : styles.portraitPreview}`}>
      <header className={`border border-line p-3 text-center ${showEinvoiceCorner ? 'grid grid-cols-[minmax(0,1fr)_148px] items-start gap-3' : ''}`}>
        <div>
          <h2 className="text-base font-bold uppercase">
            Sales Return{doc.status === 'cancelled' ? ' (CANCELLED)' : ''}
          </h2>
          {isSandbox && irn ? <p className="text-xs font-bold uppercase">SANDBOX TEST DOCUMENT</p> : null}
          <div className="mt-0.5">
            <Party
              business={parties?.warehouseBusiness}
              location={parties?.warehouseLocation}
              gstin={parties?.warehouseGstin}
              locationOnly
            />
          </div>
        </div>
        {showEinvoiceCorner && (
          <div className="flex w-[148px] flex-col items-center gap-1">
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
            {irn && (
              <div className="w-full text-center text-[8px] leading-tight text-ink">
                <div className="font-semibold uppercase">IRN:</div>
                <div className="break-all font-mono">{irn}</div>
              </div>
            )}
          </div>
        )}
      </header>

      <div className={styles.details + ' border-x border-b border-line p-3'}>
        <div>
          <div className="mb-1 text-xs font-semibold uppercase">Returned By</div>
          <Party
            business={parties?.returningBusiness}
            location={parties?.returningLocation}
            gstin={parties?.returningGstin}
          />
        </div>
        <dl>
          <Detail label="Sales Return Number">{doc.returnNo}</Detail>
          <Detail label="Sales Return Date">{dateStr(doc.returnDate)}</Detail>
          <Detail label="RDC Reference">{rdcText}</Detail>
          <Detail label="Original Sales Invoice">{invoiceText}</Detail>
          <Detail label="Linked Purchase Return">{doc.linkedPurchaseReturnNo}</Detail>
          <Detail label="Reason for Return">{doc.reason}</Detail>
          {acknowledgement?.ackNo && <Detail label="Acknowledgement No">{acknowledgement.ackNo}</Detail>}
          {acknowledgement?.ackDate && <Detail label="Acknowledgement Date">{ackDateStr(acknowledgement.ackDate)}</Detail>}
        </dl>
      </div>

      {ewayBill?.ewbNo && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-x border-b border-line bg-slate-50/70 px-3 py-1.5 text-[11px] print:bg-white">
          <span className="font-semibold uppercase text-inkmuted">E-Way Bill:</span>
          <span><b>No.</b> <span className="font-mono font-semibold">{ewayBill.ewbNo}</span></span>
          {ewayBill.generatedAt && <span><b>Date:</b> {ackDateStr(ewayBill.generatedAt)}</span>}
          {ewayBill.validTill && <span><b>Valid Until:</b> {ackDateStr(ewayBill.validTill)}</span>}
          {transport?.vehicleNo && <span><b>Vehicle:</b> {transport.vehicleNo}</span>}
          {(transport?.transporterName || transport?.transporterId) && (
            <span><b>Transporter:</b> {[transport.transporterName, transport.transporterId].filter(Boolean).join(' · ')}</span>
          )}
          {ewayBill.status === 'CANCELLED' && <span className="font-bold uppercase text-rose-700">(CANCELLED)</span>}
        </div>
      )}

      <div className={styles.scrollTable}>
        {showBarcodes ? (
          <table className={`${styles.table} ${styles.srBarcodeTable}`} aria-label="Sales Return barcode details">
            <thead>
              <tr>
                <th scope="col" className={styles.srNowrap}>Sl No</th>
                <th scope="col" className={styles.srNowrap}>Barcode</th>
                <th scope="col" className={styles.srNowrap}>Original Invoice No.</th>
                <th scope="col" className={styles.srNowrap}>Invoice Date</th>
                <th scope="col" className={styles.srNowrap}>HSN</th>
                <th scope="col">Item Name / Description</th>
                <th scope="col">Reason for Return</th>
                <th scope="col">Remarks</th>
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Qty</th>
                <th scope="col" className={styles.srNowrap}>UOM</th>
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Rate</th>
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Taxable</th>
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Tax %</th>
                {amountColumns.map((col) => (
                  <th key={col} scope="col" className={`${styles.number} ${styles.srNowrap}`}>{col}</th>
                ))}
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Net Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.map((l, idx) => {
                const origInvNo = String(l.originalInvoiceNo || l.salesInvoiceNo || '').trim();
                const origInvDt = l.originalInvoiceDate || l.salesInvoiceDate || null;
                return (
                  <tr key={l.lineId || idx}>
                    <td className={styles.srNowrap}>{idx + 1}</td>
                    <td className={`font-semibold ${styles.srNowrap}`}>{l.barcodeNo || '—'}</td>
                    <td className={styles.srNowrap}>{origInvNo || 'Not Available'}</td>
                    <td className={styles.srNowrap}>{origInvDt ? dateStr(origInvDt) : 'Not Available'}</td>
                    <td className={styles.srNowrap}>{l.hsn || l.hsnCode || '—'}</td>
                    <td>{l.printDescription || l.itemName || l.itemCode || '—'}</td>
                    <td>{returnReasonLabel(savedReturnReason(l, doc.reason)) || '—'}</td>
                    <td className="whitespace-normal">{l.remarks || '—'}</td>
                    <td className={`${styles.number} ${styles.srNowrap}`}>{qtyFmt.format(num(l.qty))}</td>
                    <td className={styles.srNowrap}>{l.uom || '—'}</td>
                    <td className={`${styles.number} ${styles.srNowrap}`}>{inr(num(l.unitRate))}</td>
                    <td className={`${styles.number} ${styles.srNowrap}`}>{inr(num(l.beforeTax))}</td>
                    <td className={`${styles.number} ${styles.srNowrap}`}>{num(l.gstPct)}%</td>
                    {amountColumns.map((col) => (
                      <td key={col} className={`${styles.number} ${styles.srNowrap}`}>{inr(num(l[col.toLowerCase()]))}</td>
                    ))}
                    <td className={`${styles.number} ${styles.srNowrap}`}>{inr(num(l.netAmount))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className={styles.table} aria-label="Sales Return item summary">
            <thead>
              <tr>
                <th scope="col" className={styles.srNowrap}>Sl No</th>
                <th scope="col" className={styles.srNowrap}>HSN</th>
                <th scope="col">Item Name</th>
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Qty</th>
                <th scope="col" className={styles.srNowrap}>UOM</th>
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Avg. Rate</th>
                {showDiscount && <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Discount</th>}
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Taxable Amount</th>
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Tax %</th>
                {amountColumns.map((col) => (
                  <th key={col} scope="col" className={`${styles.number} ${styles.srNowrap}`}>{col}</th>
                ))}
                <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.key}>
                  <td className={styles.srNowrap}>{index + 1}</td>
                  <td className={styles.srNowrap}>{row.hsn || '—'}</td>
                  <td>{row.itemName || '—'}</td>
                  <td className={`${styles.number} ${styles.srNowrap}`}>{qtyFmt.format(row.qty)}</td>
                  <td className={styles.srNowrap}>{row.uom || '—'}</td>
                  <td className={`${styles.number} ${styles.srNowrap}`}>{inr(row.averageRate)}</td>
                  {showDiscount && <td className={`${styles.number} ${styles.srNowrap}`}>{inr(row.discount)}</td>}
                  <td className={`${styles.number} ${styles.srNowrap}`}>{inr(row.beforeTax)}</td>
                  <td className={`${styles.number} ${styles.srNowrap}`}>{row.gstPct}%</td>
                  {amountColumns.map((col) => (
                    <td key={col} className={`${styles.number} ${styles.srNowrap}`}>{inr(row[col.toLowerCase()])}</td>
                  ))}
                  <td className={`${styles.number} ${styles.srNowrap}`}>{inr(row.netAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showDiscount && <p className="mt-1 px-2 text-xs">Avg. Rate is the taxable rate after discounts.</p>}
      {model.discrepancies.length > 0 && (
        <div role="status" className="border border-amber-300 p-2 text-xs">
          <p className="font-semibold">Saved Sales Return totals differ from the item totals</p>
          <ul className="list-disc pl-4">
            {model.discrepancies.map(({ label, saved, subtotal }) => (
              <li key={label}>{label} · Saved {inr(saved)} · Items {inr(subtotal)}</li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.details + ' border-x border-b border-line p-3'}>
        <div>
          <div className="font-semibold">Total Quantity</div>
          <div>{formatQuantities(model.quantities)}</div>
          <div className="mt-3 font-semibold">Amount in Words</div>
          <div>{amountInWords(netDisplay)}</div>
        </div>
        <dl>
          <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">Gross Total</dt><dd className={`text-right ${styles.srNowrap}`}>{inr(gross)}</dd></div>
          {discount !== 0 && (
            <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">Discount</dt><dd className={`text-right ${styles.srNowrap}`}>{inr(discount)}</dd></div>
          )}
          <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">Subtotal</dt><dd className={`text-right ${styles.srNowrap}`}>{inr(num(doc.taxableValue))}</dd></div>
          {showLocal && <>
            <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">CGST</dt><dd className={`text-right ${styles.srNowrap}`}>{inr(num(doc.cgstTotal))}</dd></div>
            <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">SGST</dt><dd className={`text-right ${styles.srNowrap}`}>{inr(num(doc.sgstTotal))}</dd></div>
          </>}
          {showIgst && (
            <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">IGST</dt><dd className={`text-right ${styles.srNowrap}`}>{inr(num(doc.igstTotal))}</dd></div>
          )}
          {finalRounding !== 0 && (
            <div className="grid grid-cols-[130px_1fr] gap-x-2"><dt className="font-semibold">Final Rounding</dt><dd className={`text-right ${styles.srNowrap}`}>{inr(finalRounding)}</dd></div>
          )}
          <div className="mt-2 grid grid-cols-[130px_1fr] gap-x-2 border-t border-line pt-2 font-bold">
            <dt>Net Amount</dt><dd className={`text-right ${styles.srNowrap}`}>{inrWhole(netDisplay)}</dd>
          </div>
        </dl>
      </div>

      <h3 className="mb-2 mt-4 font-bold">HSN-wise Tax Summary</h3>
      <div className={styles.scrollTable}>
        <table className={styles.table} aria-label="HSN-wise Tax Summary">
          <thead>
            <tr>
              <th scope="col" className={styles.srNowrap}>HSN</th>
              <th scope="col" className={styles.srNowrap}>UOM</th>
              <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Quantity</th>
              <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Taxable Value</th>
              {amountColumns.flatMap((col) => [
                <th key={col + 'Rate'} scope="col" className={`${styles.number} ${styles.srNowrap}`}>{col} Rate</th>,
                <th key={col + 'Amt'} scope="col" className={`${styles.number} ${styles.srNowrap}`}>{col} Amount</th>,
              ])}
              <th scope="col" className={`${styles.number} ${styles.srNowrap}`}>Net Amount</th>
            </tr>
          </thead>
          <tbody>
            {taxRows.map((row) => (
              <tr key={row.key}>
                <td className={styles.srNowrap}>{row.hsn || '—'}</td>
                <td className={styles.srNowrap}>{row.uom || '—'}</td>
                <td className={`${styles.number} ${styles.srNowrap}`}>{qtyFmt.format(row.qty)}</td>
                <td className={`${styles.number} ${styles.srNowrap}`}>{inr(row.beforeTax)}</td>
                {amountColumns.flatMap((col) => {
                  const applies = (col === 'IGST') === (row.mode === GST_MODE.IGST);
                  const rate = applies ? (col === 'IGST' ? row.gstPct : row.gstPct / 2) : 0;
                  return [
                    <td key={col + 'Rate'} className={`${styles.number} ${styles.srNowrap}`}>{rate}%</td>,
                    <td key={col + 'Amt'} className={`${styles.number} ${styles.srNowrap}`}>{inr(row[col.toLowerCase()])}</td>,
                  ];
                })}
                <td className={`${styles.number} ${styles.srNowrap}`}>{inr(row.netAmount)}</td>
              </tr>
            ))}
            {/* Summary rows stay in tbody (not tfoot) so browser print never repeats totals on earlier pages. */}
            <tr className="font-semibold">
              <td colSpan={2}>Total</td>
              <td className={`${styles.number} ${styles.srNowrap}`}>{formatQuantities(model.quantities)}</td>
              <td className={`${styles.number} ${styles.srNowrap}`}>{inr(num(doc.taxableValue))}</td>
              {amountColumns.map((col) => (
                <td key={col} colSpan={2} className={`${styles.number} ${styles.srNowrap}`}>
                  {inr(num(doc[col.toLowerCase() + 'Total']))}
                </td>
              ))}
              <td className={`${styles.number} ${styles.srNowrap}`}>
                {inr(r2(taxRows.reduce((sum, row) => sum + row.netAmount, 0)))}
              </td>
            </tr>
            {finalRounding !== 0 && (
              <tr>
                <td colSpan={4 + 2 * amountColumns.length}>Final Rounding</td>
                <td className={`${styles.number} ${styles.srNowrap}`}>{inr(finalRounding)}</td>
              </tr>
            )}
            <tr className="font-semibold">
              <td colSpan={4 + 2 * amountColumns.length}>Sales Return Net Amount</td>
              <td className={`${styles.number} ${styles.srNowrap}`}>{inrWhole(netDisplay)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-6 text-right font-semibold">Authorised Signatory</div>
    </article>
  );
}

'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { amountInWords } from '@/lib/amountWords';
import { roundStepQty, uomBucketOf } from '@/lib/barcodeUnits';
import { returnReasonLabel } from '@/lib/purchaseReturnReasons';

/* ==========================================================================
   GOODS RETURN NOTE - the printable document.

   The preview and print portal render the same document. The stored return
   rates and totals drive the tax and return value sections. The parcel label
   follows the return note in the same print job.

   IGST is 0 and the tax is split CGST/SGST in halves. That is not an
   assumption made here - it is what the GRT screen has always shown, and it
   reconciles: on GRT TFJ/26/0130 the three lines sum to 5685.00, which is the
   record's own `taxable`, and 5% of it is 284.25, which is its own `gst`.
   ========================================================================== */

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const money = (v) => num(v).toFixed(2);
/* Split a tax total into its CGST and SGST halves so that the two PRINTED
   figures add back to the printed total. Halving and rounding each half
   independently does not: 284.25 / 2 is 142.125, which rounds to 142.13
   twice and prints a pair summing to 284.26 against a stated total of
   284.25 - a penny that a person checking the document by hand will find.
   The remainder is carried into the second half instead. This is a display
   rule only; no stored figure is touched. */
const halves = (total) => {
  const t = num(num(total).toFixed(2));
  const first = Math.round(t * 50) / 100;
  return [first, num((t - first).toFixed(2))];
};
/* the ERP's date convention, as components/GrcPrintView.jsx and
   PurchaseInvoicePrintView.jsx both spell it */
const d = (v) => {
  if (!v) return '';
  const x = new Date(v);
  return Number.isNaN(x.getTime()) ? ''
    : String(x.getDate()).padStart(2, '0') + '-'
      + String(x.getMonth() + 1).padStart(2, '0') + '-' + x.getFullYear();
};
const dash = (v) => {
  const t = String(v ?? '').trim();
  return t || '-';
};

/* One label/value pair. Kept tiny so the sections below read as a form. */
function F({ label, value }) {
  return (
    <div className="grt-f">
      <span className="grt-f-l">{label}</span>
      <span className="grt-f-v">{value}</span>
    </div>
  );
}

function postalLines(address, recipient = false) {
  const locality = [address?.city, address?.state].filter(Boolean).join(', ');
  const pin = address?.zipCode && (recipient ? `PIN - ${address.zipCode}` : address.zipCode);
  const lastLine = [locality, pin].filter(Boolean).join(recipient ? ', ' : ' - ');
  return [...(address?.addressLines || []), lastLine].filter(Boolean);
}

function ParcelAddress({ label, address, recipient = false }) {
  return (
    <div className="grt-parcel-section">
      <div className="grt-parcel-heading">{label}</div>
      <div className="grt-parcel-name">{dash(address.name)}</div>
      {postalLines(address, recipient).map((line, index) => <div key={index}>{line}</div>)}
      {address.phone && <div>Tel: {address.phone}</div>}
      {address.gstin && <strong className="grt-parcel-gstin">GSTIN: {address.gstin}</strong>}
    </div>
  );
}

function ParcelLabel({ row, parcel, items, itemDetails }) {
  const quantities = new Map();
  items.forEach((item, index) => {
    const unit = uomBucketOf(itemDetails[index] || item);
    quantities.set(unit, (quantities.get(unit) || 0) + num(item.qty));
  });
  const showUnit = quantities.size > 1 || !quantities.has('PCS');
  const docDate = new Date(row.grtDate);
  const date = row.grtDate && !Number.isNaN(docDate.getTime())
    ? docDate.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '-';

  return (
    <section className="grt-parcel" aria-label="Parcel address label">
      <ParcelAddress label="To:" address={parcel.recipient} recipient />
      <ParcelAddress label="From:" address={parcel.sender} />
      <footer className="grt-parcel-footer">
        <div>
          <div><strong>Doc No.:</strong> {dash(row.grtNo)}</div>
          <div><strong>Date:</strong> {date}</div>
        </div>
        <div>
          <strong>Total Qty:</strong>
          {quantities.size === 0 ? <div>{dash(row.qty)}</div> : [...quantities].map(([unit, qty]) => (
            <div key={unit}>{roundStepQty(qty, 6)}{showUnit ? ` ${unit}` : ''}</div>
          ))}
        </div>
      </footer>
    </section>
  );
}

export default function GrtPrintDocument({ row, printData }) {
  /* ---- ITS OWN PRINT SURFACE, AT BODY LEVEL ----------------------------
     The document is rendered through a portal into a div that is a direct
     child of <body>, and globals.css then display:none's everything else at
     that level - the same arrangement the barcode label run uses
     (#barcode-print-root / body.printing-labels).

     It has to be, and the reason is geometry. The preview modal lives inside
     the admin shell: <main class="px-5"> inside <div class="ml-sidebar">,
     where ml-sidebar is a real 280px margin. The generic print rule hides the
     shell with `visibility: hidden`, which paints nothing but KEEPS every box
     in the flow - so a sheet laid out in there is sized and positioned
     against roughly 109mm of a 194mm page, not against the page. A 194mm
     document in a 109mm box hangs ~37mm off the right edge (taking Net Retail
     Price and Qty with it) and starts below the whole invisible list.
     Neither is fixable by nudging widths; the shell has to leave the box
     tree. At body level the sheet resolves against the page itself.
     ---------------------------------------------------------------------- */
  const [host, setHost] = useState(null);
  useEffect(() => {
    const el = document.createElement('div');
    el.id = 'grt-print-root';
    document.body.appendChild(el);
    document.body.classList.add('printing-grt');
    setHost(el);
    /* Removed on unmount - i.e. when the preview closes. Leaving the class
       welded to <body> would blank every LATER print in the session, which is
       the failure the label run documents. */
    return () => {
      document.body.classList.remove('printing-grt');
      el.remove();
    };
  }, []);

  if (!row) return null;
  const b = printData.business || {};

  const items = Array.isArray(row.items) ? row.items : [];

  /* ---- the lines, and the tax gathered per HSN in the same pass ---------
     The per-line figures are exactly the preview's: finalNet falls back to
     purRate, taxable is rate x qty, and the slab splits in two. */
  const hsnMap = new Map();
  let totalQty = 0;
  let totalTaxable = 0;
  const lines = items.map((item, i) => {
    const purchase = printData.lines[i] || {};
    const qty = num(item.qty);
    const rate = num(item.finalNet || item.purRate);
    const taxable = rate * qty;
    const pct = num(item.gst);
    const tax = taxable * (pct / 100);
    totalQty += qty;
    totalTaxable += taxable;

    const key = dash(item.hsn) + '|' + pct;
    /* the row's WHOLE tax is accumulated; it is split into halves once, below,
       so the split is rounded in exactly one place */
    const cur = hsnMap.get(key) || { hsn: dash(item.hsn), pct, taxable: 0, igst: 0, tax: 0 };
    cur.taxable += taxable;
    cur.tax += tax;
    hsnMap.set(key, cur);

    return {
      sl: i + 1,
      /* the unit's OWN sticker number. barcodeGenerated is the composed
         reference ("G513 * 05182 * 1 * 2") and is a different thing. */
      barcode: dash(item.barcodeNo),
      supplierInvoiceNo: dash(purchase.supplierInvoiceNo),
      supplierInvoiceLineNo: dash(purchase.supplierInvoiceLineNo),
      supplierDescription: dash(purchase.supplierDescription),
      returnReason: returnReasonLabel(item),
      remarks: item.remarks,
      hsn: dash(item.hsn),
      purRate: purchase.originalPurchaseRate == null || purchase.originalPurchaseRate === '' ? '-' : money(purchase.originalPurchaseRate),
      discount: purchase.originalPurchaseDiscount == null ? '-' : money(purchase.originalPurchaseDiscount),
      finalRate: money(rate),
      netValue: money(taxable),
      qty: qty.toFixed(2),
    };
  });
  const { supplierCode } = printData;
  const supplierName = dash(printData.supplierName || row.supplierName || items[0]?.supplierName);
  const supplierAddress = postalLines(printData.parcel?.recipient, true);
  const supplierGstNo = dash(row.vendorGstNo || printData.vendorGstNo);

  const isSeries12OrAbove = (code) => {
    const m = String(code ?? '').trim().match(/^(\d+)[A-Za-z]/);
    return Boolean(m && Number(m[1]) >= 12);
  };
  const showRefCols = items.some((item) => isSeries12OrAbove(item?.barcodeNo));
  const hiddenCount = showRefCols ? 0 : 3;
  const colCount = 12 - hiddenCount;

  /* Interstate (IGST) vs intrastate (CGST/SGST) determined dynamically from
     the 2-digit GST state codes on the supplier GSTIN vs company GSTIN. */
  const supStateCode = String(supplierGstNo || '').match(/^\d{2}/)?.[0] || '';
  const coStateCode = String(b.gstin || '').match(/^\d{2}/)?.[0] || '';
  const isIgst = row.printSettings?.taxMode === 'igst'
    ? true
    : row.printSettings?.taxMode === 'cgst_sgst'
      ? false
      : Boolean(supStateCode && coStateCode && supStateCode !== coStateCode);

  const hsnRows = [...hsnMap.values()].map((r) => {
    if (isIgst) return { ...r, igst: num(r.tax.toFixed(2)), cgst: 0, sgst: 0 };
    const [cgst, sgst] = halves(r.tax);
    return { ...r, igst: 0, cgst, sgst };
  });
  const hsnTotal = hsnRows.reduce((a, r) => ({
    taxable: a.taxable + r.taxable,
    igst: a.igst + r.igst,
    tax: a.tax + r.tax,
  }), { taxable: 0, igst: 0, tax: 0 });

  /* The header's own stored totals are preferred where they exist - they are
     what the rest of the ERP reads - and the summed lines stand in only when
     the header carries nothing. */
  const subTotal = row.taxable !== undefined && row.taxable !== null ? num(row.taxable) : totalTaxable;
  const gstTotal = row.gst !== undefined && row.gst !== null ? num(row.gst) : hsnTotal.tax;
  const roundOff = num(row.roundOff);
  const netAmount = row.netAmount !== undefined && row.netAmount !== null
    ? num(row.netAmount) : subTotal + gstTotal + roundOff;

  const gstHalves = isIgst ? [0, 0] : halves(gstTotal);
  const igstTotal = isIgst ? gstTotal : 0;
  const name = (b.name || '').trim();
  const isTempleFabrics = name.toUpperCase() === 'TEMPLE FABRICS';
  const companyName = isTempleFabrics ? 'TEMPLE FABRICS' : name;
  const phone = isTempleFabrics ? '9945158629' : b.mobile;
  const email = b.email?.trim();
  const headerText = (value) => isTempleFabrics ? value.toUpperCase() : value;
  const streetLine = [b.addressLine1, b.addressLine2]
    .map((line) => (line || '').trim().replace(/,+$/, '').replace(/\s*,\s*/g, ', '))
    .filter(Boolean)
    .join(', ');
  const cityLine = [[b.city, b.state].filter(Boolean).join(', '), b.zipCode]
    .filter(Boolean).join(' - ');

  const doc = (
    <div className="grt-print">
      <div className="grt-sheet">
        {/* ------------------------------------------------- letterhead --- */}
        <div className="grt-band grt-head">
          {companyName && <div className="grt-co">{companyName}</div>}
          {streetLine && <div>{headerText(streetLine)}</div>}
          {cityLine && <div>{headerText(cityLine)}</div>}
          {(phone || email) && (
            <div className="grt-contact">
              {phone && `TEL: ${phone}`}
              {phone && email && ' | '}
              {email && <>EMAIL: <a href={`mailto:${email}`}>{headerText(email)}</a></>}
            </div>
          )}
          {b.gstin && <div className="font-bold">GSTIN: {b.gstin}</div>}
        </div>
        <div className="grt-band grt-title">Goods Return Note</div>

        <div className="grt-band grt-grid grt-parties">
            <div className="grt-grid">
              <div className="grt-sec">Supplier Details</div>
              <F label="Supplier Name" value={supplierCode ? `${supplierName} [${supplierCode}]` : supplierName} />
              <F label="Supplier Address" value={supplierAddress.length ? supplierAddress.map((line, index) => (
                <span key={index} className="block">{line}</span>
              )) : '-'} />
              <F label="Supplier GST No." value={supplierGstNo} />
            </div>
            <div className="grt-grid">
              <div className="grt-sec">Document Details</div>
              <F label="Date" value={dash(d(row.grtDate))} />
              <F label="GRT Number" value={dash(row.grtNo)} />
            </div>
        </div>

        {/* ------------------------------------------------ the items ----- */}
        <table className={`prn-tbl grt-tbl${showRefCols ? '' : ' grt-tbl-compact'}`}>
          <colgroup>
            <col className="c-sl" />
            <col className="c-bc" />
            {showRefCols && <col className="c-reference" />}
            {showRefCols && <col className="c-ref-sl" />}
            {showRefCols && <col className="c-description" />}
            <col className="c-reason" />
            <col className="c-hsn" />
            <col className="c-qty" />
            <col className="c-amt" />
            <col className="c-disc" />
            <col className="c-amt" />
            <col className={showRefCols ? 'c-amt' : 'c-netval'} />
          </colgroup>
          <thead>
            <tr>
              <th>SL NO.</th>
              <th>BARCODE</th>
              {showRefCols && <th>REF INV NUMBER</th>}
              {showRefCols && <th>REF SL NO.</th>}
              {showRefCols && <th>SUPPLIER DESC</th>}
              <th>REASON FOR DEFECT</th>
              <th>HSN</th>
              <th>QTY</th>
              <th className="grt-n">PUR</th>
              <th className="grt-n">DISC</th>
              <th className="grt-n">NET</th>
              <th className="grt-n">NET VALUE</th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 && (
              <tr><td colSpan={colCount} className="grt-none">No items on this return.</td></tr>
            )}
            {lines.map((r) => (
              <tr key={r.sl}>
                <td className="grt-c">{r.sl}</td>
                <td>{r.barcode}</td>
                {showRefCols && <td className="grt-wrap">{r.supplierInvoiceNo}</td>}
                {showRefCols && <td className="grt-c">{r.supplierInvoiceLineNo}</td>}
                {showRefCols && <td className="grt-wrap">{r.supplierDescription}</td>}
                <td className="grt-wrap">
                  {r.returnReason && <div className="grt-reason">{r.returnReason}</div>}
                  {r.remarks && <div className="grt-remarks">{r.remarks}</div>}
                </td>
                <td>{r.hsn}</td>
                <td className="grt-n">{r.qty}</td>
                <td className="grt-n">{r.purRate}</td>
                <td className="grt-n">{r.discount}</td>
                <td className="grt-n">{r.finalRate}</td>
                <td className="grt-n">{r.netValue}</td>
              </tr>
            ))}
            {/* TOTAL sits in tbody on purpose: a tfoot is a table-footer-group
                in paged media and would reprint at the bottom of every sheet.
                This belongs once, under the last line. */}
            <tr className="grt-total">
              <td colSpan={7 - hiddenCount}>Total</td>
              <td className="grt-n">{num(row.qty ?? totalQty).toFixed(2)}</td>
              <td colSpan={3} />
              <td className="grt-n">{money(totalTaxable)}</td>
            </tr>
          </tbody>
        </table>

        {/* ------------------------------- tax summary and money totals ----- */}
        <div className="grt-summary">
          <div className="grt-col">
            <div className="grt-sec">Tax Summary</div>
            <table className="prn-tbl grt-tax">
              <colgroup>
                <col className="x-hsn" /><col className="x-tax" />
                <col className="x-pct" /><col className="x-amt" />
                <col className="x-pct" /><col className="x-amt" />
                <col className="x-pct" /><col className="x-amt" />
              </colgroup>
              <thead>
                <tr>
                  <th>HSN</th><th>Taxable</th>
                  <th>IGST %</th><th>IGST</th>
                  <th>CGST %</th><th>CGST</th>
                  <th>SGST %</th><th>SGST</th>
                </tr>
              </thead>
              <tbody>
                {hsnRows.map((r) => (
                  <tr key={r.hsn + r.pct}>
                    <td>{r.hsn}</td>
                    <td className="grt-n">{money(r.taxable)}</td>
                    <td className="grt-n">{isIgst ? money(r.pct) : '0.00'}</td>
                    <td className="grt-n">{money(r.igst)}</td>
                    <td className="grt-n">{isIgst ? '0.00' : money(r.pct / 2)}</td>
                    <td className="grt-n">{money(r.cgst)}</td>
                    <td className="grt-n">{isIgst ? '0.00' : money(r.pct / 2)}</td>
                    <td className="grt-n">{money(r.sgst)}</td>
                  </tr>
                ))}
                <tr className="grt-total">
                  <td>Total</td>
                  <td className="grt-n">{money(hsnTotal.taxable)}</td>
                  <td className="grt-n">-</td>
                  <td className="grt-n">{money(igstTotal)}</td>
                  <td className="grt-n">-</td>
                  <td className="grt-n">{money(gstHalves[0])}</td>
                  <td className="grt-n">-</td>
                  <td className="grt-n">{money(gstHalves[1])}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="grt-col grt-keep">
            <div className="grt-sec">Return Value</div>
            {/* only the figures models/Grt.js actually stores */}
            <div className="grt-money">
              <F label="Before GST" value={money(subTotal)} />
              <F label="IGST" value={money(igstTotal)} />
              <F label="CGST" value={money(gstHalves[0])} />
              <F label="SGST" value={money(gstHalves[1])} />
              <F label="Total GST" value={money(gstTotal)} />
              {roundOff !== 0 && (
                <F label="Round Off" value={(roundOff > 0 ? '+' : '') + money(roundOff)} />
              )}
              <div className="grt-f grt-net">
                <span className="grt-f-l">Net Amount</span>
                <span className="grt-f-v">{money(netAmount)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* ------------------------------------------ words + signatures --- */}
        <div className="grt-band grt-words grt-keep">
          <b>Amount in Words:</b> {amountInWords(netAmount)}
        </div>
        <div className="grt-band grt-sign grt-keep">
          <div><span>Prepared By</span></div>
          <div><span>Checked By</span></div>
          <div>
            {companyName && <div className="grt-for">FOR {companyName}</div>}
            <span>Authorised Signatory</span>
          </div>
        </div>
      </div>
      <ParcelLabel row={row} parcel={printData.parcel} items={items} itemDetails={printData.lines} />
    </div>
  );

  return (
    <>
      <div className="grt-screen">{doc}</div>
      {host && createPortal(doc, host)}
      <style jsx global>{`
        @media print {
          @page { size: A4 portrait; margin: 8mm; }
        }
      `}</style>
    </>
  );
}

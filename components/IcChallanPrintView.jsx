'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import PrintOrientationControl, { usePrintOrientation } from './PrintOrientationControl';
import { uomTypeOf } from '@/lib/barcodeUnits';

/* Printable Inter Company Delivery Challan.

   WHY THIS EXISTS. The list's print icon used to call window.print() on the
   LIST page. globals.css hides `body *` at print time and shows only
   `.print-doc`, and the list has no such element - so every challan printed
   as a blank sheet. The challan needs a page of its own that renders the
   document inside `.print-doc`, which is how the Sales Invoice print works
   (components/IcTaxInvoiceView.jsx).

   Columns follow the printed challan: Sl No, Barcode, Qty, UOM, HSN,
   Item Name / Description. Money is deliberately left off - a delivery
   challan moves goods, it is not the tax invoice.

   THE FOOT TOTALS PER KIND OF UNIT, not overall: "Total Qty (Pc(s)) : 45"
   and "Total Qty (Mtr.) : 5" on their own lines. A single figure added metres
   to pieces, which is not a quantity of anything - 45 sarees and 5 metres of
   cloth is not "50".

   Grouped by uomTypeOf() rather than by the unit text, because the same
   challan really does carry "Pc(s)" and "PC" on different lines - the unit is
   free text on the item master. Totalling the raw strings printed pieces
   twice, as two totals of 1 rather than one total of 2. uomTypeOf() is the
   project's single definition of "is this pieces or metres" (lib/barcodeUnits.js,
   pure so the browser can use it), and it is what the barcode engine and the
   label printer already decide by.

   Everything is read from endpoints that already exist; nothing new on the
   server. */

const qty = (v) => Number(v || 0).toFixed(2);
const money = (v) => Number(v || 0).toFixed(2);

/* Pieces and metres, each totalled once.

   uomTypeOf() answers 'PC' or 'MTR' for whatever free text the item carries,
   so "Pc(s)", "PC" and "Pcs" all land on the same line. It has no third
   answer - anything it does not recognise as a length reads as pieces, which
   is the same assumption the barcode engine makes when it plans labels. */
const UOM_LABEL = { PC: 'Pc(s)', MTR: 'Mtr.' };

function footTotals(lines) {
  const out = {};
  lines.forEach((l) => {
    const key = UOM_LABEL[uomTypeOf(l.uom)] || 'Pc(s)';
    out[key] = Math.round(((out[key] || 0) + (Number(l.qty) || 0) + Number.EPSILON) * 100) / 100;
  });
  return out;
}
const day = (v) => (v ? new Date(v).toLocaleDateString('en-GB') : '-');

async function getJson(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Could not load');
  return r.json();
}

/* one location or stock point name, via the options feed the forms already use */
async function labelOf(ref, business, id) {
  if (!id) return '';
  try {
    const d = await getJson('/api/options?ref=' + ref + '&business=' + (business || ''));
    return (d.options || []).find((o) => String(o.value) === String(id))?.label || '';
  } catch {
    return '';
  }
}

export default function IcChallanPrintView({ id }) {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  /* the print-only copy is portalled under <body> once mounted (30-10-2026) */
  const [mounted, setMounted] = useState(false);
  const [orientation, setOrientation] = usePrintOrientation();
  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const { doc } = await getJson('/api/ic-delivery-challan/' + id);
        if (!doc) throw new Error('Challan not found.');

        const [from, to, fromLoc, toLoc, stockPoint] = await Promise.all([
          doc.businessId ? getJson('/api/business/' + doc.businessId).then((d) => d.doc) : null,
          doc.toBusinessId ? getJson('/api/business/' + doc.toBusinessId).then((d) => d.doc) : null,
          labelOf('companylocations', doc.businessId, doc.locationId),
          labelOf('companylocations', doc.toBusinessId, doc.toLocationId),
          labelOf('stockpoint', doc.businessId, doc.stockPointId),
        ]);

        if (!off) setData({ doc, from, to, fromLoc, toLoc, stockPoint });
      } catch (e) {
        if (!off) setError(e.message);
      }
    })();
    return () => { off = true; };
  }, [id]);

  if (error) return <div className="card"><div className="card-body text-danger">{error}</div></div>;
  if (!data) return <div className="card"><div className="card-body"><span className="spin" /></div></div>;

  const { doc, from, to, fromLoc, toLoc, stockPoint } = data;
  const items = Array.isArray(doc.items) ? doc.items : [];
  const perUom = footTotals(items);
  const isProfitSharing = doc.priceMode === 'PROFIT_SHARING'
    || items.some((l) => l.priceMode === 'PROFIT_SHARING');
  const colSpanCount = isProfitSharing ? 11 : 7;

  const addr = (b) => [b?.addressLine1, b?.addressLine2, b?.city].filter(Boolean).join(', ');
  const place = (b) => [b?.state, b?.zipCode].filter(Boolean).join(' - ');

  return (
    <>
      <div className="no-print mb-3 flex flex-wrap items-center gap-2">
        <span className="text-[15px] font-bold text-brand-link">Print Delivery Challan</span>
        <span className="flex-1" />
        <PrintOrientationControl value={orientation} onChange={setOrientation} />
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          <Icon name="printer" size={14} /> Print / Download PDF
        </button>
        <button
          type="button"
          className="btn ml-2"
          onClick={() => router.push('/admin/transaction/intercompanysell/deliverychallan')}
        >
          <Icon name="back" size={14} /> Back
        </button>
      </div>

      {/* PRINT (user, 30-10-2026): the shared print rule only keeps a
          .print-doc sitting straight under <body>, so this one - inside the
          page layout - printed blank. The challan now has its OWN classes
          (other screens use .print-doc): .ic-dc-doc on screen, and a copy
          portalled under <body> as .ic-dc-print-copy, the only part printed
          (rules at the end of app/globals.css). */}
      {(() => {
        const challan = (
      <div className={`ic-dc-doc mx-auto bg-white ${orientation === 'landscape' ? 'max-w-[297mm] text-[12px]' : 'max-w-[980px] text-[13px]'}`}>
        <div className="mb-1 text-center text-[15px] font-bold">{doc.transactionType === 'consignment' ? 'Consignment Delivery Challan' : 'Delivery Challan'}</div>

        <div className="border border-black">
          {/* ------------------------------------------------ letterhead */}
          <div className="border-b border-black px-4 py-3 text-center">
            <div className="text-[22px] font-bold">{from?.businessPrintName || from?.name || ''}</div>
            {fromLoc && <div>({fromLoc})</div>}
            {addr(from) && <div>{addr(from)}</div>}
            <div>
              {place(from)}
              {from?.mobile ? ', Tel: ' + from.mobile : ''}
            </div>
            {from?.gstin && <div className="font-bold">GSTIN: {from.gstin}</div>}
          </div>

          {/* ---------------------------------------- consignee + doc block */}
          <div className="grid grid-cols-2 border-b border-black">
            <div className="border-r border-black px-3 py-2">
              <div className="font-bold">Consignee</div>
              <div className="font-bold">{to?.businessPrintName || to?.name || ''}</div>
              {toLoc && <div>({toLoc})</div>}
              {addr(to) && <div>{addr(to)}</div>}
              {place(to) && <div>{place(to)}</div>}
              {(doc.customerGstn || to?.gstin) && (
                <div>GSTIN: {doc.customerGstn || to?.gstin}</div>
              )}
            </div>
            <div className="px-3 py-2">
              <table className="w-full">
                <tbody>
                  <tr><td className="w-[40%] font-bold">DC No</td><td>{doc.dcNo || '-'}</td></tr>
                  <tr><td className="font-bold">DC Date</td><td>{day(doc.dcDate)}</td></tr>
                  <tr><td className="font-bold">Stock Point</td><td>{stockPoint || '-'}</td></tr>
                  <tr><td className="font-bold">Financial Year</td><td>{doc.finYear || '-'}</td></tr>
                  {isProfitSharing && (
                    <>
                      <tr><td className="font-bold">Customer</td><td>{doc.customerName || '-'}</td></tr>
                      <tr>
                        <td className="font-bold">Pricing</td>
                        <td>
                          {doc.priceList || 'ON Profit Sharing'}
                          {doc.profitSharingPercent !== null && doc.profitSharingPercent !== undefined
                            ? ` (${doc.profitSharingPercent}%)`
                            : ''}
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ---------------------------------------------------- lines */}
          <table className="prn-tbl">
            <thead>
              <tr>
                <th className="w-[60px]">Sl No.</th>
                <th>Barcode</th>
                <th className="w-[80px]">Qty</th>
                <th className="w-[70px]">UOM</th>
                <th className="w-[100px]">HSN</th>
                <th>Item Name / Description</th>
                {/* the line's Narration (saved as remarks) - user, 30-10-2026 */}
                <th>Narration</th>
                {isProfitSharing && (
                  <>
                    <th className="w-[90px] text-right">Transfer Rate</th>
                    <th className="w-[90px] text-right">Taxable</th>
                    <th className="w-[80px] text-right">GST</th>
                    <th className="w-[95px] text-right">Final Total</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {!items.length && (
                <tr><td colSpan={colSpanCount} className="text-center">No items on this challan.</td></tr>
              )}
              {items.map((l, i) => {
                const lineGst = (Number(l.igstAmount) || 0) + (Number(l.cgstAmount) || 0) + (Number(l.sgstAmount) || 0);
                return (
                <tr key={i}>
                  <td className="text-center">{i + 1}</td>
                  <td>{l.barcodeNo || '-'}</td>
                  <td className="text-right">{qty(l.qty)}</td>
                  <td className="text-center">{l.uom || '-'}</td>
                  <td className="text-center">{l.hsn || '-'}</td>
                  <td>{l.itemName || '-'}</td>
                  <td>{l.remarks || '-'}</td>
                  {isProfitSharing && (
                    <>
                      <td className="text-right">{money(l.transferRate ?? l.unitRate)}</td>
                      <td className="text-right">{money(l.beforeTax)}</td>
                      <td className="text-right">{money(lineGst)}</td>
                      <td className="text-right font-bold">{money(l.netAmount)}</td>
                    </>
                  )}
                </tr>
                );
              })}
            </tbody>
            <tfoot>
              {/* One plain full-width row across the foot, read from the left -
                  the totals are a statement about the consignment, not a
                  value belonging under the Qty column. */}
              <tr>
                <td colSpan={colSpanCount} className="text-left font-bold">
                  {Object.entries(perUom).map(([u, q]) => (
                    <div key={u}>Total Qty ({u}) : {q}</div>
                  ))}
                  {!items.length && <div>Total Qty : 0</div>}
                </td>
              </tr>
              {isProfitSharing && (
                <tr>
                  <td colSpan={colSpanCount} className="text-right">
                    <div className="inline-block min-w-[260px] space-y-0.5 text-[12.5px]">
                      <div className="flex justify-between gap-6">
                        <span>Taxable Value:</span>
                        <span className="font-semibold">₹{money(doc.taxableValue)}</span>
                      </div>
                      {(Number(doc.cgstTotal) > 0 || Number(doc.sgstTotal) > 0) && (
                        <div className="flex justify-between gap-6">
                          <span>CGST + SGST:</span>
                          <span className="font-semibold">₹{money((Number(doc.cgstTotal) || 0) + (Number(doc.sgstTotal) || 0))}</span>
                        </div>
                      )}
                      {Number(doc.igstTotal) > 0 && (
                        <div className="flex justify-between gap-6">
                          <span>IGST:</span>
                          <span className="font-semibold">₹{money(doc.igstTotal)}</span>
                        </div>
                      )}
                      {Number(doc.roundOff) !== 0 && (
                        <div className="flex justify-between gap-6">
                          <span>Round Off:</span>
                          <span>₹{money(doc.roundOff)}</span>
                        </div>
                      )}
                      <div className="flex justify-between gap-6 border-t border-black pt-0.5 font-bold">
                        <span>Net Total:</span>
                        <span>₹{money(doc.netValue)}</span>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tfoot>
          </table>

          {/* -------------------------------------------------- signatures */}
          <div className="flex justify-end  px-3 pb-10 pt-10">
            {/* <div>Receiver&apos;s Signature</div> */}
            <div className="text-right">
              For {from?.businessPrintName || from?.name || ''}
              {/* <div className="pt-8">Authorised Signatory</div> */}
            </div>
          </div>
        </div>
      </div>
        );
        return (
          <>
            {challan}
            {mounted && createPortal(<div className="ic-dc-print-copy">{challan}</div>, document.body)}
          </>
        );
      })()}
    </>
  );
}

// // // // ===== PREVIOUS POS INVOICE (A4 layout) - kept for reference, not in use =====
// // // // 'use client';
// // // // import { useEffect, useState } from 'react';
// // // // import { useParams, useRouter } from 'next/navigation';
// // // // import BarcodeSvg from '@/components/BarcodeSvg';
// // // // import Icon from '@/components/Icon';
// // // //
// // // // const money = (value) => Number(value || 0).toFixed(2);
// // // //
// // // // /* What a stored line is actually worth. `netAmount` is written on save; the
// // // //    older `lineTotal` is only ever a till-side derived field, so it is a
// // // //    fallback rather than the source. Last resort recomputes from rsp x qty. */
// // // // const lineNet = (item) => {
// // // //   const stored = Number(item.netAmount ?? item.lineTotal ?? NaN);
// // // //   if (Number.isFinite(stored)) return stored;
// // // //   const gross = Number(item.rsp || 0) * Number(item.qty || 0);
// // // //   return gross * (1 - Number(item.discountPct || 0) / 100);
// // // // };
// // // //
// // // // /* RSP is GST-inclusive, matching the till - tax is backed out of the line,
// // // //    never added to it. */
// // // // const lineTax = (item) => {
// // // //   const rate = Number(item.gst || 0);
// // // //   return lineNet(item) - lineNet(item) / (1 + rate / 100);
// // // // };
// // // //
// // // // const lineDiscount = (item) =>
// // // //   Math.max(0, Number(item.rsp || 0) * Number(item.qty || 0) - lineNet(item));
// // // // export default function PrintPosPage() {
// // // //   const { id } = useParams();
// // // //   const router = useRouter();
// // // //   const [doc, setDoc] = useState(null);
// // // //   useEffect(() => { fetch('/api/sell-pos/' + id).then((r) => r.json()).then((d) => setDoc(d.doc || null)); }, [id]);
// // // //   if (!doc) return <div className="p-6">Loading invoice...</div>;
// // // //   const taxable = (doc.items || []).reduce((sum, item) => sum + lineNet(item) - lineTax(item), 0);
// // // //   /* Cash Return - what went back to the customer. The till stores what was
// // // //      HANDED OVER as paid (300 tendered on a 100 bill is paid 300), exactly the
// // // //      figure the payment dialog shows as Cash Return, so it is the excess of
// // // //      paid over the bill. Never negative: an underpaid bill shows in Total
// // // //      Remaining instead. */
// // // //   const changeReturn = Math.max(0, Number(doc.paid || 0) - Number(doc.totalAmount || 0));
// // // //   return <main className="print-doc mx-auto max-w-3xl bg-white p-6 text-[13px] text-black print:p-0"><div className="mb-4 flex items-start justify-between"><div><h1 className="text-xl font-bold">{doc.locationName || doc.businessName || 'POS'}</h1><div>{doc.businessName || '-'}</div><div>{doc.locationName || '-'}</div><div>POS TAX INVOICE</div></div><div className="text-right">{/* Wider bars AND a wider box, because either alone does nothing.
// // // //
// // // //               BarcodeSvg keeps the aspect ratio, so the drawn size is whichever
// // // //               of the two limits binds first. A short invoice number like "0039"
// // // //               is only 57 modules: at the default module width of 1.2 it is
// // // //               68x55 naturally, so in a 190x52 box the HEIGHT bound and it drew
// // // //               just 65px wide - the letterboxing that made it look thin. Widening
// // // //               the box alone would have changed nothing.
// // // //
// // // //               Module width 2.5 makes that same number 143px naturally, so it now
// // // //               draws ~166px. A long number such as "TFJ/26/0142" is 145 modules
// // // //               and was already hitting the old 190px ceiling and being scaled
// // // //               down; the wider box lets it draw ~280px instead. */}<BarcodeSvg value={doc.invoiceNo || ''} height={40} width={2.5} displayValue className="block h-[64px] w-[280px]" /><div className="text-[10px]">Scan to find this sale</div><div className="no-print mt-2 flex justify-end gap-2"><button className="btn" onClick={() => window.print()}>Print Invoice</button>{/* back to the POS list - screen only, never printed */}<button className="btn border-danger bg-danger text-white hover:border-[#9f1d17] hover:bg-[#9f1d17]" title="Close" aria-label="Close" onClick={() => router.push('/admin/transaction/sell/pos')}><Icon name="x" size={16} /></button></div></div></div><div className="mb-4 grid grid-cols-2 gap-1 border-y border-black py-2"><div><b>Invoice No:</b> {doc.invoiceNo || '-'}</div><div><b>Date:</b> {doc.date ? new Date(doc.date).toLocaleDateString('en-GB') : '-'}</div><div><b>Customer:</b> {doc.customerName || 'Walk-in Customer'}</div><div><b>Contact:</b> {doc.customerContact || '-'}</div><div><b>Address:</b> {doc.customerAddress || '-'}</div><div><b>Billing Type:</b> {doc.billingType || '-'}</div></div><table className="w-full border-collapse border border-black"><thead><tr className="bg-[#168552] text-white">{['Barcode No','Item Code','Item Name','HSN','GST (%)','Qty','RSP Price','Discount','Tax','Amount'].map((x) => <th className="border border-black p-2 text-left" key={x}>{x}</th>)}</tr></thead><tbody>{(doc.items || []).map((item, i) => <tr key={i}><td className="border border-black p-2">{item.barcodeNo || item.barcode || '-'}</td><td className="border border-black p-2">{item.code || item.itemCode || '-'}</td><td className="border border-black p-2">{item.description || item.name || '-'}</td><td className="border border-black p-2">{item.hsn || '-'}</td><td className="border border-black p-2">{money(item.gst)}</td><td className="border border-black p-2">{item.qty || 0}</td><td className="border border-black p-2">{money(item.rsp)}</td><td className="border border-black p-2">{money(lineDiscount(item))}</td><td className="border border-black p-2">{money(lineTax(item))}</td><td className="border border-black p-2">{money(lineNet(item))}</td></tr>)}</tbody><tfoot><tr><td colSpan="9" className="border border-black p-2 text-right">Taxable Amount</td><td className="border border-black p-2">{money(taxable)}</td></tr><tr><td colSpan="9" className="border border-black p-2 text-right font-bold">Total Payable</td><td className="border border-black p-2 font-bold">{money(doc.totalAmount)}</td></tr><tr><td colSpan="9" className="border border-black p-2 text-right">Total Paid</td><td className="border border-black p-2">{money(doc.paid)}</td></tr><tr><td colSpan="9" className="border border-black p-2 text-right">Cash Return</td><td className="border border-black p-2">{money(changeReturn)}</td></tr><tr><td colSpan="9" className="border border-black p-2 text-right">Total Remaining</td><td className="border border-black p-2">{money(doc.sellDue)}</td></tr></tfoot></table><div className="mt-4 border-t border-black pt-3">Payment method: {(doc.payments || []).filter((p) => Number(p.amount || 0) > 0).map((p) => `${p.method} ${money(p.amount)}`).join(', ') || '-'}</div><div className="mt-4">Terms & Conditions: Goods once sold cannot be taken back or exchanged.</div><div className="mt-4 text-center font-bold">Thank you. Visit Again</div></main>;
// // // // }
// // // // ===== END OF PREVIOUS POS INVOICE =====

// // // /* ==========================================================================
// // //    POS INVOICE - THERMAL RECEIPT FORMAT (the client's "GST Invoice" layout).

// // //    The previous A4-style invoice is kept above, commented out.

// // //    Laid out for an 80 mm receipt printer: the sheet is 80 mm wide on paper
// // //    (@page below) and shown at the same width on screen, so what is seen is
// // //    what prints. Reading order follows the client's sample:

// // //      logo, tagline, store address / phones / GSTIN
// // //      GST Invoice - SP, Inv #, Date, Time, customer
// // //      items, two lines each: Sl / Description / GST / HSN,
// // //                             then Qty / Bar Code / MRP / Disc % / Net Amt
// // //      totals, pieces / metres
// // //      payment modes beside Taxable Val / CGST / SGST / Round Off / Net Amt
// // //      TAX SUMMARY by HSN
// // //      thank-you line, terms, footer note

// // //    RSP is GST-inclusive, as on the till: tax is backed OUT of each line and
// // //    split evenly into CGST and SGST (a counter sale is intra-state).

// // //    Store-specific wording - the tagline, the default terms and the footer
// // //    note - sits in the constants just below, so it can be changed without
// // //    touching the layout. Terms saved on the Company Location master
// // //    (termsAndConditions) are used instead of the defaults when present.
// // //    ========================================================================== */

// // // 'use client';
// // // import { useEffect, useState } from 'react';
// // // import { createPortal } from 'react-dom';
// // // import { useParams, useRouter } from 'next/navigation';
// // // import Icon from '@/components/Icon';
// // // import BarcodeSvg from '@/components/BarcodeSvg';
// // // import { uomTypeOf } from '@/lib/barcodeUnits';
// // // import { shareWhatsApp, shareEmail, shareInstagram } from '@/lib/shareRoutes';
// // // import { round2 as r2, roundRupee } from '@/lib/posRounding';
// // // import { resolveInvoiceShipping, SHIPMENT_SAC_CODE } from '@/lib/posShipping';
// // // /* the logo is read straight from bill-template/ at the project root - an
// // //    import, so Next bundles it; nothing is copied into public/ */
// // // import logoFile from '@/bill-template/posinvoice-temp.png';

// // // const LOGO = logoFile.src || logoFile;
// // // /* the second logo, printed under the first (user, 19-10-2026) */
// // // /* second logo - not shown any more (user, 26-10-2026); uncomment with the
// // //    two <img src={LOGO2}> lines below to bring it back
// // // import logoFile2 from '@/bill-template/posinvoice-temp1.png';
// // // const LOGO2 = logoFile2.src || logoFile2; */
// // // const TAGLINE = 'TRADITION | FABRICS | TIMELESS YOU';
// // // const THANK_YOU = '!! Thank you for your purchase, YOU MAKE OUR DAY !!';
// // // const DEFAULT_TERMS = [
// // //   'No Guarantee on Color, slippage & shrinkage of fabric',
// // //   'No Return / Exchange / Refunds',
// // //   'Goods once sold cannot be taken back or exchanged',
// // //   'All prices are inclusive of GST',
// // //   'Subject to Bangalore Jurisdiction',
// // // ];
// // // const FOOTER_NOTE = 'TUESDAY HOLIDAY';
// // // /* the old Email button (Gmail with the invoice link) - hidden for now; the
// // //    direct-email button replaces it (user, 26-10-2026) */
// // // const SHOW_GMAIL_EMAIL = false;
// // // /* the old WhatsApp Web link button and the WhatsApp App (whatsapp://) button -
// // //    hidden; the WhatsApp button now sends the PDF directly to a typed number,
// // //    as on View POS (user, 27-10-2026) */
// // // const SHOW_WHATSAPP_WEB_LINK = false;
// // // const SHOW_WHATSAPP_APP = false;
// // // /* the direct WhatsApp (send the PDF to a typed number) button - hidden; a
// // //    Download PDF button sits in its place, as on View POS (user, 30-10-2026) */
// // // const SHOW_WHATSAPP_SEND = false;

// // // /* Indian grouping, two places - 18,485.00 */
// // // const inr = (v) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// // // /* whole rupees, Indian grouping - 18,485. Payment modes, MRP and Net Amt
// // //    print without paise (user, 12-10-2026); the tax figures keep inr() */
// // // const inr0 = (v) => roundRupee(v).toLocaleString('en-IN', { maximumFractionDigits: 0 });
// // // const qtyText = (v) => String(r2(v));

// // // /* what a stored line is worth - netAmount is written on save, lineTotal is
// // //    the till's own figure, and rsp x qty less discount is the last resort */
// // // const lineQty = (item) => (item?.isReturn ? -1 : 1) * Math.abs(Number(item.qty || 0));
// // // const lineNet = (item) => {
// // //   const stored = Number(item.netAmount ?? item.lineTotal ?? NaN);
// // //   const val = Number.isFinite(stored)
// // //     ? stored
// // //     : Number(item.rsp || 0) * Number(item.qty || 0) * (1 - Number(item.discountPct || 0) / 100);
// // //   return item?.isReturn ? -Math.abs(val) : val;
// // // };
// // // /* A5 / A4 only (19-10-2026): the line's discount in rupees - MRP x qty less
// // //    what it nets to, never negative (the same rule as the Disc Amt total) */
// // // const lineDisc = (item) => Math.max(0, r2((item?.isReturn ? -1 : 1) * Number(item.rsp || 0) * Number(item.qty || 0) - lineNet(item)));
// // // const lineTax = (item) => {
// // //   const rate = Number(item.gst || 0);
// // //   const net = lineNet(item);
// // //   return net - net / (1 + rate / 100);
// // // };
// // // const kindOf = (item) => {
// // //   const stored = String(item.uomType || '').trim().toUpperCase();
// // //   return stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(item.uom);
// // // };

// // // /* THREE PAPER SIZES (user, 13-10-2026): the 80 mm thermal receipt, and a
// // //    full-page tax invoice on A5 or A4. The sheet is drawn at the paper's own
// // //    width with the margin as padding, so the screen shows the page as it
// // //    prints. */
// // // const FORMATS = [
// // //   { k: 'receipt', label: 'Receipt 80mm' },
// // //   { k: 'a5', label: 'A5' },
// // //   { k: 'a4', label: 'A4' },
// // // ];
// // // const PAPER = {
// // //   a4: { name: 'A4', w: 210, h: 297, pad: 10, font: 11.5 },
// // //   a5: { name: 'A5', w: 148, h: 210, pad: 7, font: 9 },
// // // };
// // // const FORMAT_KEY = 'posPrintFormat';

// // // /* Writes the @page rule for the chosen paper into a style tag of its own.
// // //    Receipt: `80mm x <receipt height>mm` - the receipt is 80mm wide on screen
// // //    too, so its on-screen height is its printed height; a few mm spare
// // //    absorb font rounding. A5 / A4: the named sheet, portrait, no margin (the
// // //    sheet carries its own). */
// // // function setPageSize(format) {
// // //   let size;
// // //   if (PAPER[format]) {
// // //     size = PAPER[format].name + ' portrait';
// // //   } else {
// // //     /* the ON-SCREEN copy - the print copy is display:none until printing */
// // //     const el = document.querySelector('.pos-screen .pos-receipt');
// // //     if (!el) return;
// // //     size = '80mm ' + (Math.ceil((el.scrollHeight * 25.4) / 96) + 8) + 'mm';
// // //   }
// // //   let tag = document.getElementById('pos-receipt-page');
// // //   if (!tag) {
// // //     tag = document.createElement('style');
// // //     tag.id = 'pos-receipt-page';
// // //     document.head.appendChild(tag);
// // //   }
// // //   tag.textContent = '@media print { @page { size: ' + size + '; margin: 0; } }';
// // // }

// // // export default function PrintPosPage() {
// // //   const { id } = useParams();
// // //   const router = useRouter();
// // //   const [doc, setDoc] = useState(null);
// // //   const [loadError, setLoadError] = useState('');
// // //   /* the paper last printed on, per PC - a counter with a thermal printer and
// // //      a back office with an A4 one each keep their own */
// // //   const [format, setFormat] = useState('receipt');
// // //   /* document.body exists only in the browser - the print copy is portalled
// // //      there once mounted */
// // //   const [mounted, setMounted] = useState(false);
// // //   useEffect(() => { setMounted(true); }, []);
// // //   /* what the last share button did, for one line of feedback */
// // //   const [shareNote, setShareNote] = useState(null);   // { error } | { notice }
// // //   /* the direct Email box - the customer's address, and whether it is sending (26-10-2026) */
// // //   const [emailBox, setEmailBox] = useState(null);     // { to, error } | null
// // //   const [emailSending, setEmailSending] = useState(false);
// // //   /* the direct WhatsApp box - customer's mobile, and whether it is sending (27-10-2026) */
// // //   const [waBox, setWaBox] = useState(null);           // { to, error } | null
// // //   const [waSending, setWaSending] = useState(false);
// // //   /* the Download PDF button is working (30-10-2026) */
// // //   const [downloading, setDownloading] = useState(false);
// // //   /* the last WhatsApp-app link, for an "open it" fallback link (26-10-2026) */
// // //   const [waAppUrl, setWaAppUrl] = useState('');
// // //   useEffect(() => {
// // //     try {
// // //       const saved = window.localStorage.getItem(FORMAT_KEY);
// // //       if (FORMATS.some((f) => f.k === saved)) setFormat(saved);
// // //     } catch { /* storage blocked - stay on the receipt */ }
// // //   }, []);
// // //   const pickFormat = (k) => {
// // //     setFormat(k);
// // //     try { window.localStorage.setItem(FORMAT_KEY, k); } catch { /* not remembered, still used */ }
// // //   };
// // //   useEffect(() => {
// // //     let off = false;
// // //     setLoadError('');
// // //     fetch('/api/sell-pos/' + id, { cache: 'no-store' })
// // //       .then(async (r) => {
// // //         const d = await r.json().catch(() => ({}));
// // //         if (off) return;
// // //         if (!r.ok || !d.doc) {
// // //           setLoadError(d?.error || (r.status === 404 ? 'POS invoice not found.' : 'Unable to load POS invoice.'));
// // //           setDoc(null);
// // //           return;
// // //         }
// // //         setDoc(d.doc);
// // //       })
// // //       .catch(() => { if (!off) setLoadError('Unable to load POS invoice.'); });
// // //     return () => { off = true; };
// // //   }, [id]);

// // //   /* FOOTER TEMPLATE (user, 26-10-2026): the bill's company's Active templates
// // //      from Masters -> POS Footer Templates; the one picked is remembered on
// // //      this PC per company, like the paper size. Nothing picked = no footer,
// // //      the bill exactly as before. */
// // //   const [footerTemplates, setFooterTemplates] = useState([]);
// // //   const [footerPick, setFooterPick] = useState('');
// // //   const billBusiness = doc ? String((doc.businessId && doc.businessId._id) || doc.businessId || '') : '';
// // //   const footerKey = 'posFooterTemplate:' + billBusiness;
// // //   useEffect(() => {
// // //     if (!billBusiness) return undefined;
// // //     let off = false;
// // //     try { setFooterPick(window.localStorage.getItem(footerKey) || ''); } catch { /* not remembered */ }
// // //     fetch('/api/pos-footer-template?active=1&perPage=200&business=' + billBusiness, { cache: 'no-store' })
// // //       .then((r) => r.json())
// // //       .then((d) => { if (!off) setFooterTemplates(d.rows || []); })
// // //       .catch(() => { if (!off) setFooterTemplates([]); });
// // //     return () => { off = true; };
// // //   }, [billBusiness, footerKey]);
// // //   const pickFooter = (v) => {
// // //     setFooterPick(v);
// // //     try { window.localStorage.setItem(footerKey, v); } catch { /* not remembered, still used */ }
// // //   };
// // //   const footerTpl = footerTemplates.find((t) => t._id === footerPick) || null;

// // //   /* A4 ONLY: the items' photos at the top right of the bill, picked With /
// // //      Without image and remembered on this computer (user, 30-10-2026). The
// // //      80mm receipt and A5 never show them. */
// // //   const [a4Images, setA4Images] = useState('with');
// // //   useEffect(() => {
// // //     try { const v = window.localStorage.getItem('posA4Images'); if (v === 'with' || v === 'without') setA4Images(v); } catch { /* default */ }
// // //   }, []);
// // //   const pickA4Images = (v) => {
// // //     setA4Images(v);
// // //     try { window.localStorage.setItem('posA4Images', v); } catch { /* not remembered, still used */ }
// // //   };

// // //   /* ONE PAGE, AS LONG AS THE RECEIPT (user, 12-10-2026 - it printed on two).
// // //      `@page { size: 80mm auto }` is not valid CSS - the browser dropped it and
// // //      fell back to the printer's own sheet (A4, landscape), so the receipt
// // //      broke across pages. The page is now sized to the receipt's MEASURED
// // //      height right before every print - the button, Ctrl+P, the browser
// // //      menu all fire beforeprint. */
// // //   useEffect(() => {
// // //     if (!doc) return undefined;
// // //     const size = () => setPageSize(format);
// // //     window.addEventListener('beforeprint', size);
// // //     return () => window.removeEventListener('beforeprint', size);
// // //   }, [doc, format]);

// // //   if (loadError) {
// // //     return (
// // //       <div className="p-6 space-y-3">
// // //         <div className="text-sm font-medium text-danger">{loadError}</div>
// // //         <button type="button" className="btn" onClick={() => router.back()}>Back</button>
// // //       </div>
// // //     );
// // //   }
// // //   if (!doc) return <div className="p-6">Loading invoice...</div>;

// // //   const items = doc.items || [];
// // //   const seller = doc.seller || {};
// // //   const when = new Date(doc.createdAt || doc.date || Date.now());
// // //   const billDate = doc.date ? new Date(doc.date) : when;

// // //   /* ---- totals -------------------------------------------------------- */
// // //   const netSum = r2(items.reduce((a, it) => a + lineNet(it), 0));
// // //   /* Totals line (user, 12-10-2026): MRP x qty over the lines, and what the
// // //      discounts took off it - MRP total less Net Amt, never negative */
// // //   const mrpSum = r2(items.reduce((a, it) => a + (it.isReturn ? -1 : 1) * Number(it.rsp || 0) * Number(it.qty || 0), 0));
// // //   const discSum = r2(Math.max(0, mrpSum - netSum));
// // //   const productTaxSum = r2(items.reduce((a, it) => a + lineTax(it), 0));
// // //   const productTaxable = r2(netSum - productTaxSum);
// // //   const ship = resolveInvoiceShipping(doc);
// // //   const shipping = ship.totalAmount;
// // //   const taxable = ship.enabled ? r2(productTaxable + ship.taxableAmount) : productTaxable;
// // //   const taxSum = ship.enabled ? r2(productTaxSum + ship.totalGst) : productTaxSum;
// // //   const productCgst = r2(productTaxSum / 2);
// // //   const productSgst = r2(productTaxSum - productCgst);
// // //   const cgst = ship.enabled ? r2(productCgst + ship.cgst) : productCgst;
// // //   const sgst = ship.enabled ? r2(productSgst + ship.sgst) : productSgst;
// // //   const igst = ship.enabled ? r2(ship.igst) : 0;
// // //   const netAmount = doc.totalAmount != null ? roundRupee(doc.totalAmount) : roundRupee(netSum + shipping);

// // //   /* THE SHARE MESSAGE - built exactly as on the View POS screen
// // //      (components/PosInvoiceView.jsx). Whole rupees, as on the till. */
// // //   const shareRupees = (v) => 'Rs ' + roundRupee(v);
// // //   const shareChange = Math.max(0, r2(Number(doc.paid || 0) - netAmount));
// // //   const shareLines = [
// // //     'Invoice No: ' + (doc.invoiceNo || '-'),
// // //     'Date: ' + (doc.date ? new Date(doc.date).toLocaleDateString('en-GB') : '-'),
// // //     'Customer: ' + (doc.customerName || 'Walk-in Customer'),
// // //     '',
// // //     'Items:',
// // //     ...items.map((item, i) => (i + 1) + '. '
// // //       + (item.isReturn ? '[RETURN] ' : '')
// // //       + (item.description || item.itemName || item.name || item.itemCode || 'Item')
// // //       + ' x ' + lineQty(item) + ' = ' + shareRupees(lineNet(item))),
// // //     '',
// // //     'Total: ' + shareRupees(doc.totalAmount),
// // //     'Paid: ' + shareRupees(doc.paid),
// // //     ...(shareChange > 0 ? ['Cash Return: ' + shareRupees(shareChange)] : []),
// // //     ...(Number(doc.sellDue || 0) > 0 ? ['Balance Due: ' + shareRupees(doc.sellDue)] : []),
// // //     '',
// // //     /* fixed wording (user, 22-10-2026) */
// // //     'Thank you for shopping with wovenessence by TEMPLE FABRICS.',
// // //   ];
// // //   const shareSubject = 'Invoice ' + (doc.invoiceNo || '') + ' - ' + (doc.businessName || '');
// // //   const shareMessage = [shareSubject, '', ...shareLines].join('\n');

// // //   /* SHARE AS PDF (user, 22-10-2026). The invoice on screen - in the paper
// // //      size picked above - is turned into a PDF in the browser (html2pdf.js,
// // //      as on the GRC screen) and handed to the device's share menu, which on
// // //      a phone or Windows lists WhatsApp, Mail, Instagram and the rest with
// // //      the PDF attached. A browser that cannot share files gets the PDF
// // //      downloaded and the chosen app opened, to attach it from Downloads -
// // //      WhatsApp / mail links cannot carry a file themselves. */
// // //   const pdfName = 'Invoice_' + String(doc.invoiceNo || id).replace(/[^\w-]+/g, '_') + '.pdf';
// // //   async function invoicePdfBlob() {
// // //     const html2pdf = (await import('html2pdf.js')).default;
// // //     const element = document.querySelector('.pos-screen > *');
// // //     if (!element) throw new Error('Invoice not found on the page');
// // //     /* one page exactly the size of the invoice as drawn */
// // //     const pxToMm = (px) => (px * 25.4) / 96;
// // //     const wMm = pxToMm(element.offsetWidth);
// // //     const hMm = pxToMm(element.scrollHeight) + 2;
// // //     return html2pdf().set({
// // //       margin: 0,
// // //       filename: pdfName,
// // //       image: { type: 'jpeg', quality: 0.98 },
// // //       html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
// // //       /* keep the footer template's Google review link clickable in the PDF (26-10-2026) */
// // //       enableLinks: true,
// // //       jsPDF: { unit: 'mm', format: [wMm, hMm], orientation: hMm >= wMm ? 'portrait' : 'landscape' },
// // //     }).from(element).outputPdf('blob');
// // //   }
// // //   /* DOWNLOAD (user, 30-10-2026): the invoice in the size picked above, saved
// // //      as Invoice_<no>.pdf - the same PDF the email sends */
// // //   async function downloadInvoicePdf() {
// // //     if (downloading) return;
// // //     setDownloading(true);
// // //     setShareNote(null);
// // //     try {
// // //       const blob = await invoicePdfBlob();
// // //       const url = URL.createObjectURL(blob);
// // //       const a = document.createElement('a');
// // //       a.href = url; a.download = pdfName; document.body.appendChild(a); a.click(); a.remove();
// // //       setTimeout(() => URL.revokeObjectURL(url), 10000);
// // //     } catch (e) {
// // //       setShareNote({ error: 'Could not make the PDF. Use Print Invoice and save as PDF instead.' });
// // //     } finally {
// // //       setDownloading(false);
// // //     }
// // //   }
// // //   /* DIRECT EMAIL WITH THE PDF ATTACHED (user, 26-10-2026): the PDF is built
// // //      here, exactly as for WhatsApp, and app/api/invoice-email sends it from
// // //      the shop's Gmail account in .env - no mail window opens. */
// // //   async function sendInvoiceEmail() {
// // //     const to = String(emailBox?.to || '').trim();
// // //     if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { setEmailBox((b) => ({ ...b, error: 'Enter a valid email address.' })); return; }
// // //     setEmailSending(true);
// // //     setEmailBox((b) => ({ ...b, error: '' }));
// // //     try {
// // //       const blob = await invoicePdfBlob();
// // //       const form = new FormData();
// // //       form.append('to', to);
// // //       form.append('invoiceId', String(doc._id || id));
// // //       form.append('file', new File([blob], pdfName, { type: 'application/pdf' }));
// // //       const r = await fetch('/api/invoice-email', { method: 'POST', body: form });
// // //       const d = await r.json().catch(() => ({}));
// // //       if (!r.ok) throw new Error(d.error || 'Could not send the email.');
// // //       setEmailBox(null);
// // //       setShareNote({ notice: 'Invoice emailed to ' + to + ' with the PDF attached.' + (d.savedToCustomer ? ' Email saved on the customer.' : '') });
// // //       if (d.savedToCustomer) setDoc((x) => (x && !x.customerEmail ? { ...x, customerEmail: to } : x));
// // //     } catch (e) {
// // //       setEmailBox((b) => (b ? { ...b, error: (e && e.message) || 'Could not send the email.' } : b));
// // //     } finally {
// // //       setEmailSending(false);
// // //     }
// // //   }

// // //   /* DIRECT WHATSAPP WITH THE PDF (user, 27-10-2026): the box takes the
// // //      customer's mobile and app/api/invoice-whatsapp sends the PDF from the
// // //      shop's WhatsApp Business number (Cloud API, settings in .env) - same as
// // //      View POS (components/PosInvoiceView.jsx) */
// // //   async function sendInvoiceWhatsApp() {
// // //     const raw = String(waBox?.to || '').trim();
// // //     const digits = raw.replace(/\D/g, '');
// // //     if (digits.length < 10 || digits.length > 15) { setWaBox((b) => ({ ...b, error: 'Enter a valid mobile number.' })); return; }
// // //     setWaSending(true);
// // //     setWaBox((b) => ({ ...b, error: '' }));
// // //     try {
// // //       const blob = await invoicePdfBlob();
// // //       const form = new FormData();
// // //       form.append('to', raw);
// // //       form.append('invoiceId', String(doc._id || id));
// // //       form.append('file', new File([blob], pdfName, { type: 'application/pdf' }));
// // //       const r = await fetch('/api/invoice-whatsapp', { method: 'POST', body: form });
// // //       const d = await r.json().catch(() => ({}));
// // //       if (!r.ok) throw new Error(d.error || 'Could not send on WhatsApp.');
// // //       setWaBox(null);
// // //       setShareNote({ notice: 'Invoice PDF sent on WhatsApp to ' + (d.to || raw) + '.' });
// // //     } catch (e) {
// // //       setWaBox((b) => (b ? { ...b, error: (e && e.message) || 'Could not send on WhatsApp.' } : b));
// // //     } finally {
// // //       setWaSending(false);
// // //     }
// // //   }

// // //   async function sharePdf(target) {
// // //     const isPhone = /Android|iPhone|iPad/i.test(navigator.userAgent || '');
// // //     setWaAppUrl('');
// // //     /* WHATSAPP / EMAIL SEND A DOWNLOAD LINK (user, 22-10-2026): WhatsApp
// // //        Web cannot be handed a file by a website, so the PDF is stored on the
// // //        server (app/api/invoice-share) and the message carries a link the
// // //        customer taps to open it. The WhatsApp tab is opened at once, inside
// // //        the click, so the pop-up blocker lets it through, and pointed at
// // //        WhatsApp once the link is ready. */
// // //     let waWin = null;
// // //     /* Email on a computer opens Gmail in the browser the same way (user,
// // //        23-10-2026) - mailto: does nothing on a PC with no mail app. A phone
// // //        keeps mailto:, which opens its mail app. */
// // //     if (target === 'whatsapp' || (target === 'email' && !isPhone)) {
// // //       waWin = window.open('about:blank', '_blank');
// // //       if (!waWin) { setShareNote({ error: 'The browser blocked the ' + (target === 'email' ? 'Gmail' : 'WhatsApp') + ' window. Allow pop-ups for this site and try again.' }); return; }
// // //     }
// // //     setShareNote({ notice: 'Preparing the PDF...' });
// // //     let blob;
// // //     try {
// // //       blob = await invoicePdfBlob();
// // //     } catch {
// // //       if (waWin) waWin.close();
// // //       setShareNote({ error: 'Could not make the PDF. Use Print Invoice and save as PDF instead.' });
// // //       return;
// // //     }
// // //     const file = new File([blob], pdfName, { type: 'application/pdf' });
// // //     if (target === 'whatsapp' || target === 'email' || target === 'whatsapp-app') {
// // //       let link = '';
// // //       try {
// // //         setShareNote({ notice: 'Creating the invoice link...' });
// // //         const form = new FormData();
// // //         form.append('invoiceId', String(doc._id || id));
// // //         form.append('file', file);
// // //         const r = await fetch('/api/invoice-share', { method: 'POST', body: form });
// // //         const d = await r.json();
// // //         if (!r.ok || !d.path) throw new Error(d.error || 'Could not create the invoice link.');
// // //         link = window.location.origin + d.path;
// // //       } catch (e) {
// // //         if (waWin) waWin.close();
// // //         setShareNote({ error: (e && e.message) || 'Could not create the invoice link.' });
// // //         return;
// // //       }
// // //       const text = shareSubject + '\n'
// // //         + 'Amount: Rs ' + roundRupee(doc.totalAmount || 0) + '\n\n'
// // //         + 'Download your invoice: ' + link + '\n\n'
// // //         + 'Thank you for shopping with wovenessence by TEMPLE FABRICS.';
// // //       if (target === 'whatsapp-app') {
// // //         /* WHATSAPP APP (user, 26-10-2026): whatsapp:// opens the installed
// // //            WhatsApp app (WhatsApp for Windows / the phone app) with the
// // //            message; nothing opens if the app is not installed. If the
// // //            browser holds the launch back (it can, once the click is a few
// // //            seconds old), the note below carries a link to open it by hand. */
// // //         const appUrl = 'whatsapp://send?text=' + encodeURIComponent(text);
// // //         setWaAppUrl(appUrl);
// // //         window.location.href = appUrl;
// // //         setShareNote({ notice: 'WhatsApp app opened with the invoice link - pick the person and send. Nothing opened? Use the link below, or install WhatsApp for Windows.' });
// // //       } else if (target === 'whatsapp') {
// // //         try { waWin.opener = null; } catch { /* ignore */ }
// // //         waWin.location.href = (isPhone ? 'https://wa.me/?text=' : 'https://web.whatsapp.com/send?text=') + encodeURIComponent(text);
// // //         setShareNote({ notice: 'WhatsApp opened with the invoice link - pick the person and send.' });
// // //       } else if (waWin) {
// // //         /* Gmail compose, subject and body filled in - type the customer's email and send */
// // //         try { waWin.opener = null; } catch { /* ignore */ }
// // //         waWin.location.href = 'https://mail.google.com/mail/?view=cm&fs=1&su=' + encodeURIComponent(shareSubject)
// // //           + '&body=' + encodeURIComponent(text);
// // //         setShareNote({ notice: 'Gmail opened with the invoice link - enter the customer\'s email and send.' });
// // //       } else {
// // //         setShareNote(shareEmail(shareSubject, text));
// // //       }
// // //       return;
// // //     }
// // //     try {
// // //       if (navigator.canShare && navigator.canShare({ files: [file] })) {
// // //         await navigator.share({ files: [file], title: shareSubject, text: shareSubject });
// // //         setShareNote({ notice: 'Invoice PDF shared.' });
// // //         return;
// // //       }
// // //     } catch (e) {
// // //       if (e && e.name === 'AbortError') { setShareNote(null); return; }   // share menu closed
// // //       /* anything else (e.g. the click is too old to share from) - fall through to download */
// // //     }
// // //     /* fallback: download, then open the chosen app */
// // //     const url = URL.createObjectURL(blob);
// // //     const a = document.createElement('a');
// // //     a.href = url; a.download = pdfName; document.body.appendChild(a); a.click(); a.remove();
// // //     setTimeout(() => URL.revokeObjectURL(url), 60000);
// // //     const attach = 'PDF downloaded as ' + pdfName + ' - attach it from your Downloads folder.';
// // //     const note = target === 'whatsapp' ? shareWhatsApp(shareSubject + ' - invoice PDF attached.')
// // //       : target === 'email' ? shareEmail(shareSubject, 'Please find the invoice ' + (doc.invoiceNo || '') + ' attached.')
// // //         : await shareInstagram(shareSubject, shareSubject);
// // //     setShareNote(note && note.error ? note : { notice: attach });
// // //   }
// // //   /* the whole-rupee correction between the lines and what was charged */
// // //   const roundOff = r2(netAmount - shipping - netSum);
// // //   const pcs = r2(items.filter((it) => kindOf(it) === 'PC').reduce((a, it) => a + lineQty(it), 0));
// // //   const mtr = r2(items.filter((it) => kindOf(it) === 'MTR').reduce((a, it) => a + lineQty(it), 0));
// // //   const changeReturn = Math.max(0, Number(doc.paid || 0) - netAmount);
// // //   const loyaltyPointsEarned = Number.isFinite(Number(doc.loyaltyPointsEarned))
// // //     ? Number(doc.loyaltyPointsEarned)
// // //     : 0;

// // //   /* payment modes, one line per method that took money */
// // //   const paidBy = new Map();
// // //   (doc.payments || []).filter((p) => Number(p.amount || 0) > 0).forEach((p) => {
// // //     const m = String(p.method || 'Other').trim() || 'Other';
// // //     paidBy.set(m, (paidBy.get(m) || 0) + Number(p.amount || 0));
// // //   });
// // //   if (!paidBy.size && Number(doc.paid || 0) > 0) paidBy.set(doc.billingType || 'Cash', Number(doc.paid));

// // //   /* TAX SUMMARY - one row per HSN, CGST and SGST (plus optional shipment SAC 9965) */
// // //   const byHsn = new Map();
// // //   items.forEach((it) => {
// // //     const key = (it.hsn || '-') + '|' + Number(it.gst || 0);
// // //     const row = byHsn.get(key) || { hsn: it.hsn || '-', rate: Number(it.gst || 0), taxable: 0, tax: 0, cgst: 0, sgst: 0, igst: 0 };
// // //     const t = lineTax(it);
// // //     row.taxable += lineNet(it) - t;
// // //     row.tax += t;
// // //     row.cgst += t / 2;
// // //     row.sgst += t - t / 2;
// // //     byHsn.set(key, row);
// // //   });
// // //   if (ship.enabled && ship.totalAmount > 0) {
// // //     byHsn.set(`${SHIPMENT_SAC_CODE}|${ship.gstRate}|ship`, {
// // //       hsn: `${SHIPMENT_SAC_CODE} (Ship)`,
// // //       rate: ship.gstRate,
// // //       taxable: ship.taxableAmount,
// // //       tax: ship.totalGst,
// // //       cgst: ship.cgst,
// // //       sgst: ship.sgst,
// // //       igst: ship.igst,
// // //     });
// // //   }
// // //   const hsnRows = [...byHsn.values()];

// // //   const terms = String(seller.terms || '').split(/\r?\n/).map((t) => t.trim()).filter(Boolean);
// // //   const termLines = terms.length ? terms : DEFAULT_TERMS;
// // //   const address = [seller.addressLine1, seller.addressLine2, seller.landmark].filter(Boolean).join(', ');
// // //   const place = [seller.city, seller.zipCode].filter(Boolean).join(' - ');
// // //   const phones = [seller.mobile, seller.alternate].filter(Boolean);

// // //   const Rule = () => <div className="my-1 border-t border-dashed border-black" />;

// // //   const paper = PAPER[format];

// // //   return (
// // //     <div className="flex flex-col items-center py-4">
// // //       {/* screen-only controls - paper size on the left, print / close right */}
// // //       <div
// // //         className="no-print mb-3 flex flex-wrap items-center justify-between gap-2"
// // //         style={{ width: paper ? paper.w + 'mm' : '80mm', maxWidth: '100%' }}
// // //       >
// // //         <div className="inline-flex overflow-hidden rounded border border-line" role="group" aria-label="Paper size">
// // //           {FORMATS.map((f) => (
// // //             <button
// // //               key={f.k}
// // //               type="button"
// // //               aria-pressed={format === f.k}
// // //               className={'px-2.5 py-1 text-[12px] font-semibold ' + (format === f.k ? 'bg-brand text-white' : 'bg-white text-inkmuted hover:bg-[#f3f4f6]')}
// // //               onClick={() => pickFormat(f.k)}
// // //             >
// // //               {f.label}
// // //             </button>
// // //           ))}
// // //         </div>
// // //         {/* footer template picker (26-10-2026) - screen only */}
// // //         <select
// // //           className="rounded border border-line bg-white px-2 py-1 text-[12px]"
// // //           title="Invoice footer"
// // //           aria-label="Invoice footer"
// // //           value={footerTpl ? footerPick : ''}
// // //           onChange={(e) => pickFooter(e.target.value)}
// // //         >
// // //           <option value="">No footer</option>
// // //           {footerTemplates.map((t) => <option key={t._id} value={t._id}>{t.templateName || 'Footer'}</option>)}
// // //         </select>
// // //         {/* With / Without image - A4 only (30-10-2026) - screen only */}
// // //         {format === 'a4' && (
// // //           <select
// // //             className="rounded border border-line bg-white px-2 py-1 text-[12px]"
// // //             title="Item photos on the A4 bill"
// // //             aria-label="Item photos on the A4 bill"
// // //             value={a4Images}
// // //             onChange={(e) => pickA4Images(e.target.value)}
// // //           >
// // //             <option value="with">With image</option>
// // //             <option value="without">Without image</option>
// // //           </select>
// // //         )}
// // //         <div className="flex gap-2">
// // //           {/* SHARE (user, 21-10-2026) - the same three buttons and the same
// // //               message as the View POS screen (components/PosInvoiceView.jsx);
// // //               screen-only, the printed bill is unchanged */}
// // //           {/* the WhatsApp Web link button - HIDDEN (user, 27-10-2026);
// // //               set SHOW_WHATSAPP_WEB_LINK to true to bring it back */}
// // //           {SHOW_WHATSAPP_WEB_LINK && <button type="button" title="Share on WhatsApp Web" aria-label="Share on WhatsApp Web" className="flex h-9 w-9 items-center justify-center rounded bg-[#25D366] text-white hover:bg-[#1da851]" onClick={() => sharePdf('whatsapp')}><Icon name="whatsapp" size={18} /></button>}
// // //           {/* DIRECT WHATSAPP (27-10-2026): type the customer's mobile, the PDF is sent from the shop's WhatsApp number */}
// // //           {SHOW_WHATSAPP_SEND && <button type="button" title="Send the invoice PDF on WhatsApp" aria-label="Send the invoice PDF on WhatsApp" className="flex h-9 w-9 items-center justify-center rounded bg-[#25D366] text-white hover:bg-[#1da851]" onClick={() => { setShareNote(null); setWaBox({ to: doc.customerContact || '', error: '' }); }}><Icon name="whatsapp" size={18} /></button>}
// // //           {/* DOWNLOAD (30-10-2026): the invoice in the picked size, saved as a PDF */}
// // //           <button type="button" title="Download the invoice PDF" aria-label="Download the invoice PDF" disabled={downloading} className="flex h-9 w-9 items-center justify-center rounded bg-[#0d9488] text-white hover:bg-[#0b7c72] disabled:opacity-60" onClick={downloadInvoicePdf}>{downloading ? <span className="spin" /> : <Icon name="download" size={18} />}</button>
// // //           {/* WHATSAPP APP (26-10-2026): the same link message, opened in the installed WhatsApp app.
// // //               HIDDEN (user, 27-10-2026); set SHOW_WHATSAPP_APP to true to bring it back */}
// // //           {SHOW_WHATSAPP_APP && <button type="button" title="Share on WhatsApp App" aria-label="Share on WhatsApp App" className="flex h-9 items-center justify-center gap-1 rounded bg-[#128C7E] px-2 text-[11px] font-bold text-white hover:bg-[#0e6f64]" onClick={() => sharePdf('whatsapp-app')}><Icon name="whatsapp" size={16} /> App</button>}
// // //           {/* Instagram button removed (user, 22-10-2026) */}
// // //           {/* the Gmail-with-link Email button - HIDDEN for now (user, 26-10-2026);
// // //               set SHOW_GMAIL_EMAIL to true to bring it back */}
// // //           {SHOW_GMAIL_EMAIL && <button type="button" title="Share by Email" aria-label="Share by Email" className="flex h-9 w-9 items-center justify-center rounded bg-brand text-white hover:opacity-90" onClick={() => sharePdf('email')}><Icon name="mail" size={18} /></button>}
// // //           {/* DIRECT EMAIL (26-10-2026): type the customer's address, the PDF is sent from the shop's account */}
// // //           <button type="button" title="Email the invoice PDF" aria-label="Email the invoice PDF" className="flex h-9 w-9 items-center justify-center rounded bg-brand text-white hover:opacity-90" onClick={() => { setShareNote(null); setEmailBox({ to: doc.customerEmail || '', error: '' }); }}><Icon name="mail" size={18} /></button>
// // //           <button type="button" className="btn" onClick={() => { setPageSize(format); window.print(); }}><Icon name="printer" size={14} /> Print Invoice</button>
// // //           <button type="button" className="btn border-danger bg-danger text-white hover:border-[#9f1d17] hover:bg-[#9f1d17]" title="Close" aria-label="Close" onClick={() => {
// // //             /* Close goes back to the POS billing screen for this bill's
// // //                business / location / year (user, 21-10-2026) */
// // //             const idOf = (v) => String((v && v._id) || v || '');
// // //             const q = new URLSearchParams({ business: idOf(doc.businessId), location: idOf(doc.locationId), finYear: doc.finYear || '' });
// // //             router.push('/admin/pos/add?' + q.toString());
// // //           }}><Icon name="x" size={16} /></button>
// // //         </div>
// // //         {shareNote && (shareNote.error || shareNote.notice) && (
// // //           <div className={'w-full text-right text-[11px] ' + (shareNote.error ? 'text-danger' : 'text-inkmuted')}>
// // //             {shareNote.error || shareNote.notice}
// // //           </div>
// // //         )}
// // //         {/* by-hand fallback when the browser did not launch the WhatsApp app */}
// // //         {waAppUrl && (
// // //           <div className="w-full text-right text-[11px]">
// // //             <a href={waAppUrl} className="font-semibold text-brand underline">Open WhatsApp app</a>
// // //           </div>
// // //         )}
// // //       </div>

// // //       {/* DIRECT WHATSAPP BOX (27-10-2026) - screen only, never printed */}
// // //       {waBox && (
// // //         <div className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!waSending) setWaBox(null); }}>
// // //           <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
// // //             <div className="mb-1 text-[15px] font-bold">Send invoice {doc.invoiceNo || ''} on WhatsApp</div>
// // //             <div className="mb-3 text-[12px] text-inkmuted">The invoice PDF is sent straight to this WhatsApp number.</div>
// // //             <label className="f-label">Customer mobile number</label>
// // //             <input
// // //               type="tel"
// // //               className="f-input w-full"
// // //               placeholder="9876543210"
// // //               autoFocus
// // //               value={waBox.to}
// // //               disabled={waSending}
// // //               onChange={(e) => setWaBox((b) => ({ ...b, to: e.target.value, error: '' }))}
// // //               onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendInvoiceWhatsApp(); } }}
// // //             />
// // //             <div className="mt-1 text-[11px] text-inkmuted">10-digit number, or with country code (91 is added automatically).</div>
// // //             {waBox.error && <div className="f-err mt-1">{waBox.error}</div>}
// // //             <div className="mt-4 flex justify-end gap-2">
// // //               <button type="button" className="btn" disabled={waSending} onClick={() => setWaBox(null)}>Cancel</button>
// // //               <button type="button" className="btn btn-primary" disabled={waSending} onClick={sendInvoiceWhatsApp}>
// // //                 {waSending ? 'Sending...' : <><Icon name="whatsapp" size={14} /> Send</>}
// // //               </button>
// // //             </div>
// // //           </div>
// // //         </div>
// // //       )}

// // //       {/* DIRECT EMAIL BOX (26-10-2026) - screen only, never printed */}
// // //       {emailBox && (
// // //         <div className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!emailSending) setEmailBox(null); }}>
// // //           <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
// // //             <div className="mb-1 text-[15px] font-bold">Email invoice {doc.invoiceNo || ''}</div>
// // //             <div className="mb-3 text-[12px] text-inkmuted">The invoice PDF is sent straight to this address as an attachment.</div>
// // //             <label className="f-label">Customer email</label>
// // //             <input
// // //               type="email"
// // //               className="f-input w-full"
// // //               placeholder="customer@example.com"
// // //               autoFocus
// // //               value={emailBox.to}
// // //               disabled={emailSending}
// // //               onChange={(e) => setEmailBox((b) => ({ ...b, to: e.target.value, error: '' }))}
// // //               onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendInvoiceEmail(); } }}
// // //             />
// // //             {emailBox.error && <div className="f-err mt-1">{emailBox.error}</div>}
// // //             <div className="mt-4 flex justify-end gap-2">
// // //               <button type="button" className="btn" disabled={emailSending} onClick={() => setEmailBox(null)}>Cancel</button>
// // //               <button type="button" className="btn btn-primary" disabled={emailSending} onClick={sendInvoiceEmail}>
// // //                 {emailSending ? 'Sending...' : <><Icon name="mail" size={14} /> Send</>}
// // //               </button>
// // //             </div>
// // //           </div>
// // //         </div>
// // //       )}

// // //       {/* PRINTING (user, 15-10-2026 - it printed blank). globals.css hides
// // //           `body > *:not(.print-doc)` at print time, which removes the whole
// // //           app shell - and this invoice with it, since it sits inside the
// // //           shell. That rule is a teammate's and other print screens rely on
// // //           it, so it is not touched. Instead the document is rendered twice:
// // //           on screen inside the page (.pos-screen, never printed), and as a
// // //           print-only copy portalled straight under <body> as
// // //           `.print-doc.pos-print-copy`, which that rule keeps. */}
// // //       {(() => {
// // //         const docEl = paper ? (
// // //         <SheetInvoice
// // //           paper={paper}
// // //           doc={doc}
// // //           seller={seller}
// // //           items={items}
// // //           when={when}
// // //           billDate={billDate}
// // //           address={address}
// // //           place={place}
// // //           phones={phones}
// // //           termLines={termLines}
// // //           footerTpl={footerTpl}
// // //           showImages={format === 'a4' && a4Images === 'with'}
// // //           paidBy={paidBy}
// // //           changeReturn={changeReturn}
// // //           totals={{ netSum, mrpSum, discSum, taxSum, taxable, cgst, sgst, igst, shipping, ship, netAmount, roundOff, pcs, mtr }}
// // //           hsnRows={hsnRows}
// // //         />
// // //         ) : (
// // //       <main className="pos-receipt w-[80mm] bg-white px-2 py-3 text-[10.5px] leading-snug text-black shadow print:shadow-none">
// // //         {/* ------------------------------------------------ letterhead -- */}
// // //         <div className="text-center">
// // //           {/* eslint-disable-next-line @next/next/no-img-element */}
// // //           <img src={LOGO} alt={seller.name || 'Logo'} className="mx-auto mb-1 w-[62mm]" />
// // //           {/* second logo (posinvoice-temp1.png) removed (user, 26-10-2026):
// // //               <img src={LOGO2} alt="" className="mx-auto mb-1 w-[50mm]" /> */}
// // //           <div className="text-[8.5px] tracking-[0.15em]">{TAGLINE}</div>
// // //           <div className="mt-1 text-[12px] font-bold">{seller.name || doc.businessName}</div>
// // //           {address && <div>{address}</div>}
// // //           {place && <div>{place}</div>}
// // //           {phones.length > 0 && <div>Ph: {phones.join(' / ')}</div>}
// // //           {seller.gstin && <div className="font-bold">GSTIN: {seller.gstin}</div>}
// // //           <div className="mt-1 text-[14px] font-bold">GST Invoice</div>
// // //         </div>

// // //         {/* ------------------------------------------- bill particulars -- */}
// // //         <div className="mt-1 grid grid-cols-2 gap-x-2">
// // //           <div>SP: {doc.salesPersonName || '-'}</div>
// // //           <div className="text-right">Inv #: <b>{doc.invoiceNo || '-'}</b></div>
// // //           <div>Counter: {doc.counterName || '-'}</div>
// // //           <div className="text-right">Date: {billDate.toLocaleDateString('en-GB')}</div>
// // //           <div />
// // //           <div className="text-right">Time: {when.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
// // //         </div>
// // //         <div className="mt-1">
// // //           <div>Customer: {doc.customerName || 'Walk-in Customer'}{doc.customerContact ? ' (' + doc.customerContact + ')' : ''}</div>
// // //           {doc.customerAddress && <div>Address: {doc.customerAddress}</div>}
// // //           {doc.customerGstn && <div>GSTIN: {doc.customerGstn}</div>}
// // //         </div>

// // //         {/* ------------------------------------------------------ items -- */}
// // //         <Rule />
// // //         <div className="grid grid-cols-[6mm_1fr_9mm_15mm] font-bold">
// // //           <span>Sl.</span><span>Description</span><span className="text-right">GST</span><span className="text-right">HSN</span>
// // //         </div>
// // //         <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] font-bold">
// // //           <span>Qty</span><span>Bar Code</span><span className="text-right">RSP</span><span className="text-right">Disc%</span><span className="text-right">Net Amt</span>
// // //         </div>
// // //         <Rule />
// // //         {items.map((it, i) => (
// // //           <div key={i} className="mb-1">
// // //             <div className="grid grid-cols-[6mm_1fr_9mm_15mm]">
// // //               <span>{i + 1}</span>
// // //               <span className="break-words font-semibold">{it.isReturn ? '[RETURN] ' : ''}{it.description || it.itemName || it.name || it.itemCode || '-'}</span>
// // //               <span className="text-right">{r2(it.gst)}%</span>
// // //               <span className="text-right">{it.hsn || '-'}</span>
// // //             </div>
// // //             <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm]">
// // //               <span>{qtyText(lineQty(it))}</span>
// // //               <span className="break-all">{it.barcodeNo || it.barcode || '-'}</span>
// // //               <span className="text-right">{inr0(it.rsp)}</span>
// // //               <span className="text-right">{r2(it.discountPct)}</span>
// // //               <span className="text-right">{inr0(lineNet(it))}</span>
// // //             </div>
// // //           </div>
// // //         ))}
// // //         <Rule />
// // //         {/* same columns as the Qty / Bar Code / MRP / Disc% / Net Amt line,
// // //             so the MRP total, the discount amount and the net total sit
// // //             under their headings */}
// // //         <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] font-bold">
// // //           <span className="col-span-2">Totals &nbsp; Pc(s) {qtyText(pcs)} &nbsp; Mtr {qtyText(mtr)}</span>
// // //           <span className="whitespace-nowrap text-right">{inr0(mrpSum)}</span>
// // //           <span className="whitespace-nowrap text-right">{inr0(discSum)}</span>
// // //           <span className="whitespace-nowrap text-right">{inr0(netSum)}</span>
// // //         </div>
// // //         {/* captions, because the figure under Disc% here is an AMOUNT */}
// // //         <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] whitespace-nowrap text-[8px]">
// // //           <span className="col-span-2" />
// // //           <span className="text-right">RSP</span>
// // //           <span className="text-right">Disc Amt</span>
// // //           <span className="text-right">Net Amt</span>
// // //         </div>
// // //         <Rule />

// // //         {/* ------------------------------- payment modes | tax figures -- */}
// // //         <div className="grid grid-cols-2 gap-x-3">
// // //           <div>
// // //             <div className="font-bold">Payment Mode:</div>
// // //             {[...paidBy.entries()].map(([m, a]) => (
// // //               <div key={m} className="flex justify-between gap-1"><span className="truncate">{m}</span><span>{inr0(a)}</span></div>
// // //             ))}
// // //             {changeReturn > 0 && (
// // //               <div className="flex justify-between gap-1"><span>Refund</span><span>{inr0(changeReturn)}</span></div>
// // //             )}
// // //             {Number(doc.sellDue || 0) > 0 && (
// // //               <div className="flex justify-between gap-1"><span>Due</span><span>{inr0(doc.sellDue)}</span></div>
// // //             )}
// // //           </div>
// // //           <div>
// // //             {ship.enabled && ship.totalAmount > 0 ? (
// // //               <>
// // //                 <div className="flex justify-between gap-1"><span>Product Sub</span><span>{inr(netSum)}</span></div>
// // //                 <div className="flex justify-between gap-1"><span>Ship - {ship.providerLabel}</span><span>{inr(ship.taxableAmount)}</span></div>
// // //                 {ship.igst > 0 ? (
// // //                   <div className="flex justify-between gap-1"><span>Ship IGST {r2(ship.gstRate)}%</span><span>{inr(ship.igst)}</span></div>
// // //                 ) : ship.totalGst > 0 ? (
// // //                   <>
// // //                     <div className="flex justify-between gap-1"><span>Ship CGST {r2(ship.gstRate / 2)}%</span><span>{inr(ship.cgst)}</span></div>
// // //                     <div className="flex justify-between gap-1"><span>Ship SGST {r2(ship.gstRate / 2)}%</span><span>{inr(ship.sgst)}</span></div>
// // //                   </>
// // //                 ) : null}
// // //                 <div className="flex justify-between gap-1 font-semibold"><span>Total Ship</span><span>{inr(ship.totalAmount)}</span></div>
// // //               </>
// // //             ) : (
// // //               shipping > 0 && <div className="flex justify-between gap-1"><span>Shipping</span><span>{inr(shipping)}</span></div>
// // //             )}
// // //             <div className="flex justify-between gap-1"><span>Taxable Val</span><span>{inr(taxable)}</span></div>
// // //             <div className="flex justify-between gap-1"><span>CGST</span><span>{inr(cgst)}</span></div>
// // //             <div className="flex justify-between gap-1"><span>SGST</span><span>{inr(sgst)}</span></div>
// // //             {igst > 0 && <div className="flex justify-between gap-1"><span>IGST</span><span>{inr(igst)}</span></div>}
// // //             <div className="flex justify-between gap-1"><span>Round Off</span><span>{inr(roundOff)}</span></div>
// // //             <div className="flex justify-between gap-1 border-t border-black font-bold"><span>Net Amt</span><span>{inr0(netAmount)}</span></div>
// // //           </div>
// // //         </div>
// // //         {loyaltyPointsEarned > 0 && (
// // //           <div className="mt-0.5 text-[9.5px] font-bold">
// // //             LOYALTY POINTS EARNED: {loyaltyPointsEarned}
// // //           </div>
// // //         )}

// // //         {/* ---------------------------------------------- tax summary -- */}
// // //         <Rule />
// // //         <div className="text-center font-bold">TAX SUMMARY</div>
// // //         <table className="mt-0.5 w-full border-collapse text-[9.5px]">
// // //           <thead>
// // //             <tr className="border-y border-black">
// // //               <th className="text-left">HSN</th>
// // //               <th className="text-right">Taxable</th>
// // //               <th className="text-right">CGST</th>
// // //               <th className="text-right">SGST</th>
// // //               <th className="text-right">Total Tax</th>
// // //             </tr>
// // //           </thead>
// // //           <tbody>
// // //             {hsnRows.map((h) => (
// // //               <tr key={h.hsn + h.rate}>
// // //                 <td>{h.hsn}</td>
// // //                 <td className="text-right">{inr(h.taxable)}</td>
// // //                 <td className="text-right">{h.igst > 0 ? '0%' : `${r2(h.rate / 2)}%`} {inr(h.cgst)}</td>
// // //                 <td className="text-right">{h.igst > 0 ? `${r2(h.rate)}%I` : `${r2(h.rate / 2)}%`} {inr(h.igst > 0 ? h.igst : h.sgst)}</td>
// // //                 <td className="text-right">{inr(h.tax)}</td>
// // //               </tr>
// // //             ))}
// // //             <tr className="border-t border-black font-bold">
// // //               <td>Totals</td>
// // //               <td className="text-right">{inr(taxable)}</td>
// // //               <td className="text-right">{inr(cgst)}</td>
// // //               <td className="text-right">{inr(igst > 0 ? sgst + igst : sgst)}</td>
// // //               <td className="text-right">{inr(taxSum)}</td>
// // //             </tr>
// // //           </tbody>
// // //         </table>

// // //         {/* ------------------------------------------------- footer -- */}
// // //         <Rule />
// // //         <div className="text-center font-bold">{THANK_YOU}</div>
// // //         <div className="mt-1">
// // //           <div className="font-bold">Terms &amp; Conditions:</div>
// // //           {termLines.map((t, i) => <div key={i}>{t}</div>)}
// // //         </div>
// // //         {/* the bill's own barcode - the invoice number, scannable to find
// // //             this sale (removed 06-10-2026, back by request 13-10-2026) */}
// // //         <div className="mt-2 flex justify-center">
// // //           <BarcodeSvg value={doc.invoiceNo || ''} height={40} width={1.6} displayValue fontSize={13} className="block h-[16mm] w-[62mm]" />
// // //         </div>
// // //         <div className="mt-2 text-center text-[12px] font-bold">{FOOTER_NOTE}</div>
// // //         {/* chosen footer template, added after everything (26-10-2026) */}
// // //         <FooterTemplateBlock tpl={footerTpl} />
// // //       </main>
// // //         );
// // //         return (
// // //           <>
// // //             <div className="pos-screen no-print">{docEl}</div>
// // //             {mounted && createPortal(<div className="print-doc pos-print-copy">{docEl}</div>, document.body)}
// // //           </>
// // //         );
// // //       })()}

// // //       {/* an 80 mm roll, no page margins - scoped to this screen only */}
// // //       <style jsx global>{`
// // //         /* TrueType receipt face (user, 12-10-2026): Arial Narrow, then Arial
// // //            Unicode MS, then the closest metric-compatible stand-ins on
// // //            machines without them (Liberation Sans Narrow on Linux, Arial).
// // //            The A5 / A4 sheets use the same face. */
// // //         .pos-receipt, .pos-sheet {
// // //           font-family: 'Arial Narrow', 'Arial Unicode MS', 'Liberation Sans Narrow', 'Nimbus Sans Narrow', Arial, 'Liberation Sans', sans-serif;
// // //           font-stretch: condensed;
// // //         }
// // //         /* the print-only copy (see the PRINTING note above) never shows on
// // //            screen */
// // //         @media screen {
// // //           .pos-print-copy { display: none !important; }
// // //         }
// // //         @media print {
// // //           /* the page SIZE is set by setPageSize() from the receipt's
// // //              measured height; this is only the fallback margin */
// // //           @page { margin: 0; }
// // //           /* globals.css gives every .print-doc width 100% / no padding; the
// // //              copy's own wrapper takes that, the receipt / sheet inside keep
// // //              their paper size - two classes, so these win over one */
// // //           .print-doc.pos-print-copy { padding: 0 !important; margin: 0 !important; }
// // //           .pos-print-copy .pos-receipt { width: 80mm !important; padding: 2mm !important; margin: 0 auto !important; box-shadow: none !important; }
// // //           .pos-print-copy .pos-sheet { margin: 0 auto !important; min-height: 0 !important; box-shadow: none !important; }
// // //           /* centred on the sheet: on an 80mm roll it fills the width
// // //              anyway, but a printer that ignores @page size (an A4 printer,
// // //              "Save as PDF") used to put the receipt in the left corner -
// // //              globals.css pins .print-doc at inset 0, and margin auto with
// // //              the fixed width centres it between those edges */
// // //           .pos-receipt { width: 80mm !important; padding: 2mm !important; margin: 0 auto !important; }
// // //           /* the A5 / A4 sheet keeps its paper width and padding; its height
// // //              is left free (no bottom inset) so a long bill runs on to a
// // //              second page instead of being cut at one */
// // //           .pos-sheet { bottom: auto !important; margin: 0 auto !important; min-height: 0 !important; box-shadow: none !important; }
// // //           .pos-sheet thead { display: table-header-group; }
// // //           .pos-sheet tr { break-inside: avoid; }
// // //         }
// // //       `}</style>
// // //     </div>
// // //   );
// // // }

// // // /* ==========================================================================
// // //    A5 / A4 GST INVOICE - EXACTLY the receipt's details, nothing added
// // //    (user, 13-10-2026), laid out as a page: letterhead, customer beside the
// // //    bill particulars, one ruled table of lines, payments beside the tax
// // //    figures, the HSN tax summary, then the thank-you line, terms and the
// // //    footer note. Same figures and rounding as the receipt: whole rupees for
// // //    MRP / Net Amt / payments, paise for the tax figures. A5 is the same
// // //    layout at a smaller type size.
// // //    ========================================================================== */
// // // function SheetInvoice({
// // //   paper, doc, seller, items, when, billDate, address, place, phones, termLines,
// // //   paidBy, changeReturn, totals: t, hsnRows, footerTpl = null, showImages = false,
// // // }) {
// // //   /* the items' saved photos, once each, for the top-right corner (A4, 30-10-2026);
// // //      smaller as there are more, so the corner never grows past the letterhead */
// // //   const photos = showImages
// // //     ? [...new Set(items.map((it) => String(it.image || '').trim()).filter(Boolean))].slice(0, 12)
// // //     : [];
// // //   const photoMm = photos.length <= 2 ? 26 : photos.length <= 4 ? 19 : photos.length <= 6 ? 15 : 12;
// // //   /* No boxes (client, 19-10-2026): laid out like the 4-inch bill - centred
// // //      letterhead, dashed rules between sections, rows without cell borders.
// // //      The content is exactly what this sheet printed. A5 / A4 only; the 4-inch
// // //      receipt above is frozen and untouched. */
// // //   const th = 'px-1.5 py-1 font-bold';
// // //   const td = 'px-1.5 py-0.5 align-top';
// // //   const Rule = () => <div className="my-1.5 border-t border-dashed border-black" />;
// // //   const Line = ({ label, children }) => (
// // //     <div className="flex justify-between gap-2"><span>{label}</span><span>{children}</span></div>
// // //   );
// // //   const sellerName = seller.name || doc.businessName || '';
// // //   const loyaltyPointsEarned = Number.isFinite(Number(doc.loyaltyPointsEarned))
// // //     ? Number(doc.loyaltyPointsEarned)
// // //     : 0;

// // //   return (
// // //     <main
// // //       className="pos-sheet bg-white leading-snug text-black shadow"
// // //       style={{
// // //         width: paper.w + 'mm',
// // //         minHeight: paper.h + 'mm',
// // //         padding: paper.pad + 'mm',
// // //         fontSize: paper.font + 'px',
// // //       }}
// // //     >
// // //       {/* ------------------------------------------------ letterhead -- */}
// // //       <div className="relative text-center">
// // //         {/* item photos, top right - A4 "With image" only (30-10-2026); placed
// // //             over the corner so the centred letterhead does not move. A photo
// // //             that does not load is hidden. */}
// // //         {photos.length > 0 && (
// // //           <div
// // //             className="absolute right-0 top-0 flex flex-wrap justify-end"
// // //             style={{ gap: '1.5mm', maxWidth: (photoMm * 3 + 3) + 'mm' }}
// // //           >
// // //             {photos.map((src) => (
// // //               /* eslint-disable-next-line @next/next/no-img-element */
// // //               <img
// // //                 key={src}
// // //                 src={src}
// // //                 alt=""
// // //                 className="rounded border border-black/20 object-cover"
// // //                 style={{ width: photoMm + 'mm', height: photoMm + 'mm' }}
// // //                 onError={(e) => { e.currentTarget.style.display = 'none'; }}
// // //               />
// // //             ))}
// // //           </div>
// // //         )}
// // //         {/* both logos in one row, centred (user, 19-10-2026) */}
// // //         <div className="flex items-center justify-center" style={{ gap: paper.w * 0.05 + 'mm' }}>
// // //           {/* eslint-disable-next-line @next/next/no-img-element */}
// // //           <img src={LOGO} alt={sellerName || 'Logo'} style={{ width: paper.w * 0.32 + 'mm' }} />
// // //           {/* second logo (posinvoice-temp1.png) removed (user, 26-10-2026):
// // //               <img src={LOGO2} alt="" style={{ width: paper.w * 0.32 + 'mm' }} /> */}
// // //         </div>
// // //         <div className="mt-0.5 tracking-[0.15em]" style={{ fontSize: '0.75em' }}>{TAGLINE}</div>
// // //         <div className="mt-1 font-bold" style={{ fontSize: '1.35em' }}>{sellerName}</div>
// // //         {address && <div>{address}</div>}
// // //         {place && <div>{place}</div>}
// // //         {phones.length > 0 && <div>Ph: {phones.join(' / ')}</div>}
// // //         {seller.gstin && <div className="font-bold">GSTIN: {seller.gstin}</div>}
// // //         <div className="mt-1 font-bold tracking-wide" style={{ fontSize: '1.3em' }}>GST Invoice</div>
// // //       </div>

// // //       {/* --------------------------------- customer | bill particulars -- */}
// // //       <Rule />
// // //       <div className="grid grid-cols-2 gap-x-6">
// // //         <div>
// // //           <div>Customer: {doc.customerName || 'Walk-in Customer'}{doc.customerContact ? ' (' + doc.customerContact + ')' : ''}</div>
// // //           {doc.customerAddress && <div>Address: {doc.customerAddress}</div>}
// // //           {doc.customerGstn && <div>GSTIN: {doc.customerGstn}</div>}
// // //         </div>
// // //         <div className="grid grid-cols-[auto_1fr] justify-end gap-x-2">
// // //           <span>Inv #</span><b>: {doc.invoiceNo || '-'}</b>
// // //           <span>Date</span><span>: {billDate.toLocaleDateString('en-GB')}</span>
// // //           <span>Time</span><span>: {when.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
// // //           <span>Counter</span><span>: {doc.counterName || '-'}</span>
// // //           <span>SP</span><span>: {doc.salesPersonName || '-'}</span>
// // //         </div>
// // //       </div>

// // //       {/* ------------------------------------------------------ items -- */}
// // //       <table className="mt-1.5 w-full border-collapse">
// // //         <thead>
// // //           <tr className="border-y border-dashed border-black">
// // //             {/* the client's order for A5 / A4 (19-10-2026): Sl, Item
// // //                 Description, Barcode, Qty, HSN, GST, MRP, Disc%, Disc Amt,
// // //                 Net Amt. The 4-inch receipt is frozen and keeps its own. */}
// // //             <th className={th + ' text-left'} style={{ width: '5%' }}>Sl.</th>
// // //             <th className={th + ' text-left'}>Item Description</th>
// // //             <th className={th + ' text-left'} style={{ width: '12%' }}>Barcode</th>
// // //             <th className={th + ' text-right'} style={{ width: '6%' }}>Qty</th>
// // //             <th className={th + ' text-center'} style={{ width: '10%' }}>HSN</th>
// // //             <th className={th + ' text-right'} style={{ width: '6%' }}>GST</th>
// // //             <th className={th + ' text-right'} style={{ width: '9%' }}>RSP</th>
// // //             <th className={th + ' text-right'} style={{ width: '7%' }}>Disc%</th>
// // //             <th className={th + ' text-right'} style={{ width: '9%' }}>Disc Amt</th>
// // //             <th className={th + ' text-right'} style={{ width: '10%' }}>Net Amt</th>
// // //           </tr>
// // //         </thead>
// // //         <tbody>
// // //           {items.map((it, i) => (
// // //             <tr key={i}>
// // //               <td className={td}>{i + 1}</td>
// // //               <td className={td + ' font-semibold'}>{it.isReturn ? '[RETURN] ' : ''}{it.description || it.itemName || it.name || it.itemCode || '-'}</td>
// // //               <td className={td}>{it.barcodeNo || it.barcode || '-'}</td>
// // //               <td className={td + ' text-right'}>{qtyText(lineQty(it))}</td>
// // //               <td className={td + ' text-center'}>{it.hsn || '-'}</td>
// // //               <td className={td + ' text-right'}>{r2(it.gst)}%</td>
// // //               <td className={td + ' text-right'}>{inr0(it.rsp)}</td>
// // //               <td className={td + ' text-right'}>{r2(it.discountPct)}</td>
// // //               <td className={td + ' text-right'}>{inr0(lineDisc(it))}</td>
// // //               <td className={td + ' text-right'}>{inr0(lineNet(it))}</td>
// // //             </tr>
// // //           ))}
// // //           {/* MRP, discount and net totals under their own headings */}
// // //           <tr className="border-y border-dashed border-black font-bold">
// // //             <td className={td} colSpan={6}>Totals &nbsp; Pc(s) {qtyText(t.pcs)} &nbsp; Mtr {qtyText(t.mtr)}</td>
// // //             <td className={td + ' text-right'}>{inr0(t.mrpSum)}</td>
// // //             <td className={td} />
// // //             <td className={td + ' text-right'}>{inr0(t.discSum)}</td>
// // //             <td className={td + ' text-right'}>{inr0(t.netSum)}</td>
// // //           </tr>
// // //         </tbody>
// // //       </table>

// // //       {/* ------------------------------- payment modes | tax figures -- */}
// // //       <div className="mt-1.5 grid grid-cols-2 gap-x-8">
// // //         <div>
// // //           <div className="font-bold">Payment Mode:</div>
// // //           {[...paidBy.entries()].map(([m, a]) => <Line key={m} label={m}>{inr0(a)}</Line>)}
// // //           {changeReturn > 0 && <Line label="Refund">{inr0(changeReturn)}</Line>}
// // //           {Number(doc.sellDue || 0) > 0 && <Line label="Due">{inr0(doc.sellDue)}</Line>}
// // //         </div>
// // //         <div>
// // //           {t.ship?.enabled && t.ship.totalAmount > 0 ? (
// // //             <>
// // //               <Line label="Product Subtotal">{inr(t.netSum)}</Line>
// // //               <Line label={`Shipment Charges – ${t.ship.providerLabel}`}>{inr(t.ship.taxableAmount)}</Line>
// // //               {t.ship.igst > 0 ? (
// // //                 <Line label={`Shipment IGST ${r2(t.ship.gstRate)}%`}>{inr(t.ship.igst)}</Line>
// // //               ) : t.ship.totalGst > 0 ? (
// // //                 <>
// // //                   <Line label={`Shipment CGST ${r2(t.ship.gstRate / 2)}%`}>{inr(t.ship.cgst)}</Line>
// // //                   <Line label={`Shipment SGST ${r2(t.ship.gstRate / 2)}%`}>{inr(t.ship.sgst)}</Line>
// // //                 </>
// // //               ) : null}
// // //               <div className="font-semibold"><Line label="Total Shipment Charges">{inr(t.ship.totalAmount)}</Line></div>
// // //             </>
// // //           ) : (
// // //             t.shipping > 0 && <Line label="Shipping">{inr(t.shipping)}</Line>
// // //           )}
// // //           <Line label="Taxable Val">{inr(t.taxable)}</Line>
// // //           <Line label="CGST">{inr(t.cgst)}</Line>
// // //           <Line label="SGST">{inr(t.sgst)}</Line>
// // //           {t.igst > 0 && <Line label="IGST">{inr(t.igst)}</Line>}
// // //           <Line label="Round Off">{inr(t.roundOff)}</Line>
// // //           <div className="mt-0.5 flex justify-between gap-2 border-t border-black pt-0.5 font-bold" style={{ fontSize: '1.2em' }}>
// // //             <span>Final Payable</span><span>{inr0(t.netAmount)}</span>
// // //           </div>
// // //         </div>
// // //       </div>
// // //       {loyaltyPointsEarned > 0 && (
// // //         <div className="mt-1 font-bold" style={{ fontSize: '0.9em' }}>
// // //           LOYALTY POINTS EARNED: {loyaltyPointsEarned}
// // //         </div>
// // //       )}

// // //       {/* ---------------------------------------------- tax summary -- */}
// // //       <Rule />
// // //       <div className="text-center font-bold">TAX SUMMARY</div>
// // //       <table className="mt-0.5 w-full border-collapse">
// // //         <thead>
// // //           <tr className="border-y border-black">
// // //             <th className={th + ' text-left'} rowSpan={2}>HSN</th>
// // //             <th className={th + ' text-right'} rowSpan={2}>Taxable Value</th>
// // //             <th className={th + ' text-center'} colSpan={2}>CGST</th>
// // //             <th className={th + ' text-center'} colSpan={2}>SGST</th>
// // //             <th className={th + ' text-right'} rowSpan={2}>Total Tax</th>
// // //           </tr>
// // //           <tr className="border-b border-black">
// // //             <th className={th + ' text-right'}>Rate</th>
// // //             <th className={th + ' text-right'}>Amount</th>
// // //             <th className={th + ' text-right'}>Rate</th>
// // //             <th className={th + ' text-right'}>Amount</th>
// // //           </tr>
// // //         </thead>
// // //         <tbody>
// // //           {hsnRows.map((h) => (
// // //             <tr key={h.hsn + h.rate}>
// // //               <td className={td}>{h.hsn}</td>
// // //               <td className={td + ' text-right'}>{inr(h.taxable)}</td>
// // //               <td className={td + ' text-right'}>{h.igst > 0 ? '0%' : `${r2(h.rate / 2)}%`}</td>
// // //               <td className={td + ' text-right'}>{inr(h.cgst)}</td>
// // //               <td className={td + ' text-right'}>{h.igst > 0 ? `${r2(h.rate)}% (IGST)` : `${r2(h.rate / 2)}%`}</td>
// // //               <td className={td + ' text-right'}>{inr(h.igst > 0 ? h.igst : h.sgst)}</td>
// // //               <td className={td + ' text-right'}>{inr(h.tax)}</td>
// // //             </tr>
// // //           ))}
// // //           <tr className="border-t border-black font-bold">
// // //             <td className={td}>Totals</td>
// // //             <td className={td + ' text-right'}>{inr(t.taxable)}</td>
// // //             <td className={td} />
// // //             <td className={td + ' text-right'}>{inr(t.cgst)}</td>
// // //             <td className={td} />
// // //             <td className={td + ' text-right'}>{inr(t.igst > 0 ? t.sgst + t.igst : t.sgst)}</td>
// // //             <td className={td + ' text-right'}>{inr(t.taxSum)}</td>
// // //           </tr>
// // //         </tbody>
// // //       </table>

// // //       {/* ------------------------------------------------- footer -- */}
// // //       <Rule />
// // //       <div className="text-center font-bold">{THANK_YOU}</div>
// // //       <div className="mt-1" style={{ breakInside: 'avoid' }}>
// // //         <div className="font-bold">Terms &amp; Conditions:</div>
// // //         {termLines.map((line, i) => <div key={i}>{line}</div>)}
// // //       </div>
// // //       {/* the bill's barcode, as on the receipt */}
// // //       <div className="mt-2 flex justify-center">
// // //         <BarcodeSvg value={doc.invoiceNo || ''} height={40} width={1.8} displayValue fontSize={13} className="block h-[16mm] w-[70mm]" />
// // //       </div>
// // //       <div className="mt-2 text-center font-bold" style={{ fontSize: '1.1em' }}>{FOOTER_NOTE}</div>
// // //       {/* chosen footer template, added after everything (26-10-2026) */}
// // //       <FooterTemplateBlock tpl={footerTpl} />
// // //     </main>
// // //   );
// // // }

// // // /* THE INVOICE FOOTER TEMPLATE (26-10-2026), from Masters -> POS Footer
// // //    Templates. Sits after the last line of the bill, inside the same paper
// // //    width, so nothing above it moves. Renders nothing when none is picked.

// // //    ONE TEMPLATE, ALL LINKS (user, 26-10-2026): no Template 1 / 2 any more -
// // //    every link the template has is shown, one clickable line each (screen
// // //    and shared PDF; paper cannot be clicked), in the form's order. */
// // // function FooterTemplateBlock({ tpl }) {
// // //   if (!tpl) return null;
// // //   const links = [
// // //     [tpl.reviewUrl, tpl.reviewText || 'Review us on Google'],
// // //     /* only the E-commerce Name as typed - no "Shop online:" prefix (user, 26-10-2026) */
// // //     [tpl.ecommerceUrl, tpl.ecommerceName || tpl.ecommerceUrl],
// // //     [tpl.instagramUrl, tpl.instagramText || 'Follow us on Instagram'],
// // //     [tpl.communityUrl, tpl.communityText || 'Join our Community'],
// // //   ].filter(([url]) => url);
// // //   if (!links.length) return null;
// // //   return (
// // //     <div className="mt-2 border-t border-dashed border-black pt-2 text-center font-bold">
// // //       {links.map(([url, text], i) => (
// // //         <div key={i} className={i ? 'mt-1' : undefined}>
// // //           <a href={url} target="_blank" rel="noopener noreferrer" className="text-black underline">{text}</a>
// // //         </div>
// // //       ))}
// // //     </div>
// // //   );
// // // }








// // 'use client';
// // import { useEffect, useState } from 'react';
// // import { createPortal } from 'react-dom';
// // import { useParams, useRouter } from 'next/navigation';
// // import Icon from '@/components/Icon';
// // import BarcodeSvg from '@/components/BarcodeSvg';
// // import { uomTypeOf } from '@/lib/barcodeUnits';
// // import { shareWhatsApp, shareEmail, shareInstagram } from '@/lib/shareRoutes';
// // import { round2 as r2, roundRupee } from '@/lib/posRounding';
// // import { posLinePricing } from '@/lib/posPricing';
// // import { posPayableWithShipment, resolveInvoiceShipping, SHIPMENT_SAC_CODE } from '@/lib/posShipping';
// // /* the logo is read straight from bill-template/ at the project root - an
// //    import, so Next bundles it; nothing is copied into public/ */
// // import logoFile from '@/bill-template/posinvoice-temp.png';

// // const LOGO = logoFile.src || logoFile;
// // /* Woven Essence logo is NOT printed for Suvarna Fabrics (user, 18-12-2026);
// //    every other company keeps it. Matched on the seller / business name. */
// // const showLogoFor = (name) => !/suvarna/i.test(String(name || ''));
// // /* the second logo, printed under the first (user, 19-10-2026) */
// // /* second logo - not shown any more (user, 26-10-2026); uncomment with the
// //    two <img src={LOGO2}> lines below to bring it back
// // import logoFile2 from '@/bill-template/posinvoice-temp1.png';
// // const LOGO2 = logoFile2.src || logoFile2; */
// // const TAGLINE = 'TRADITION | FABRICS | TIMELESS YOU';
// // const THANK_YOU = '!! Thank you for your purchase, YOU MAKE OUR DAY !!';
// // const DEFAULT_TERMS = [
// //   'No Guarantee on Color, slippage & shrinkage of fabric',
// //   'No Return / Exchange / Refunds',
// //   'Goods once sold cannot be taken back or exchanged',
// //   'All prices are inclusive of GST',
// //   'Subject to Bangalore Jurisdiction',
// // ];
// // const FOOTER_NOTE = 'TUESDAY HOLIDAY';
// // /* the old Email button (Gmail with the invoice link) - hidden for now; the
// //    direct-email button replaces it (user, 26-10-2026) */
// // const SHOW_GMAIL_EMAIL = false;
// // /* the old WhatsApp Web link button and the WhatsApp App (whatsapp://) button -
// //    hidden; the WhatsApp button now sends the PDF directly to a typed number,
// //    as on View POS (user, 27-10-2026) */
// // const SHOW_WHATSAPP_WEB_LINK = false;
// // const SHOW_WHATSAPP_APP = false;
// // /* the direct WhatsApp (send the PDF to a typed number) button - hidden; a
// //    Download PDF button sits in its place, as on View POS (user, 30-10-2026) */
// // const SHOW_WHATSAPP_SEND = false;

// // /* Indian grouping, two places - 18,485.00 */
// // const inr = (v) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// // /* whole rupees, Indian grouping - 18,485. Payment modes, MRP and Net Amt
// //    print without paise (user, 12-10-2026); the tax figures keep inr() */
// // const inr0 = (v) => roundRupee(v).toLocaleString('en-IN', { maximumFractionDigits: 0 });
// // const lineMoney = (v) => Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
// // const qtyText = (v) => String(r2(v));

// // /* what a stored line is worth - netAmount is written on save, lineTotal is
// //    the till's own figure, and rsp x qty less discount is the last resort */
// // const lineQty = (item) => (item?.isReturn ? -1 : 1) * Math.abs(Number(item.qty || 0));
// // const lineNet = (item) => {
// //   const stored = Number(item.netAmount ?? item.lineTotal ?? NaN);
// //   const val = Number.isFinite(stored) ? stored : posLinePricing(item).netAmount;
// //   return item?.isReturn ? -Math.abs(val) : val;
// // };
// // const lineDisc = (item) => {
// //   const { gross } = posLinePricing(item);
// //   const discount = Math.max(0, r2(Math.abs(gross) - Math.abs(lineNet(item))));
// //   return item.isReturn ? -discount : discount;
// // };
// // const lineTax = (item) => {
// //   const rate = Number(item.gst || 0);
// //   const net = lineNet(item);
// //   return net - net / (1 + rate / 100);
// // };
// // const kindOf = (item) => {
// //   const stored = String(item.uomType || '').trim().toUpperCase();
// //   return stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(item.uom);
// // };

// // /* THREE PAPER SIZES (user, 13-10-2026): the 80 mm thermal receipt, and a
// //    full-page tax invoice on A5 or A4. The sheet is drawn at the paper's own
// //    width with the margin as padding, so the screen shows the page as it
// //    prints. */
// // const FORMATS = [
// //   { k: 'receipt', label: 'Receipt 80mm' },
// //   { k: 'a5', label: 'A5' },
// //   { k: 'a4', label: 'A4' },
// // ];
// // const PAPER = {
// //   a4: { name: 'A4', w: 210, h: 297, pad: 10, font: 11.5 },
// //   a5: { name: 'A5', w: 148, h: 210, pad: 7, font: 9 },
// // };
// // const FORMAT_KEY = 'posPrintFormat';

// // /* Writes the @page rule for the chosen paper into a style tag of its own.
// //    Receipt: `80mm x <receipt height>mm` - the receipt is 80mm wide on screen
// //    too, so its on-screen height is its printed height; a few mm spare
// //    absorb font rounding. A5 / A4: the named sheet, portrait, no margin (the
// //    sheet carries its own). */
// // function setPageSize(format) {
// //   let size;
// //   if (PAPER[format]) {
// //     size = PAPER[format].name + ' portrait';
// //   } else {
// //     /* the ON-SCREEN copy - the print copy is display:none until printing */
// //     const el = document.querySelector('.pos-screen .pos-receipt');
// //     if (!el) return;
// //     size = '80mm ' + (Math.ceil((el.scrollHeight * 25.4) / 96) + 8) + 'mm';
// //   }
// //   let tag = document.getElementById('pos-receipt-page');
// //   if (!tag) {
// //     tag = document.createElement('style');
// //     tag.id = 'pos-receipt-page';
// //     document.head.appendChild(tag);
// //   }
// //   tag.textContent = '@media print { @page { size: ' + size + '; margin: 0; } }';
// // }

// // export default function PrintPosPage() {
// //   const { id } = useParams();
// //   const router = useRouter();
// //   const [doc, setDoc] = useState(null);
// //   const [loadError, setLoadError] = useState('');
// //   /* the paper last printed on, per PC - a counter with a thermal printer and
// //      a back office with an A4 one each keep their own */
// //   const [format, setFormat] = useState('receipt');
// //   /* document.body exists only in the browser - the print copy is portalled
// //      there once mounted */
// //   const [mounted, setMounted] = useState(false);
// //   useEffect(() => { setMounted(true); }, []);
// //   /* what the last share button did, for one line of feedback */
// //   const [shareNote, setShareNote] = useState(null);   // { error } | { notice }
// //   /* the direct Email box - the customer's address, and whether it is sending (26-10-2026) */
// //   const [emailBox, setEmailBox] = useState(null);     // { to, error } | null
// //   const [emailSending, setEmailSending] = useState(false);
// //   /* the direct WhatsApp box - customer's mobile, and whether it is sending (27-10-2026) */
// //   const [waBox, setWaBox] = useState(null);           // { to, error } | null
// //   const [waSending, setWaSending] = useState(false);
// //   /* the Download PDF button is working (30-10-2026) */
// //   const [downloading, setDownloading] = useState(false);
// //   /* the last WhatsApp-app link, for an "open it" fallback link (26-10-2026) */
// //   const [waAppUrl, setWaAppUrl] = useState('');
// //   useEffect(() => {
// //     try {
// //       const saved = window.localStorage.getItem(FORMAT_KEY);
// //       if (FORMATS.some((f) => f.k === saved)) setFormat(saved);
// //     } catch { /* storage blocked - stay on the receipt */ }
// //   }, []);
// //   const pickFormat = (k) => {
// //     setFormat(k);
// //     try { window.localStorage.setItem(FORMAT_KEY, k); } catch { /* not remembered, still used */ }
// //   };
// //   useEffect(() => {
// //     let off = false;
// //     setLoadError('');
// //     fetch('/api/sell-pos/' + id, { cache: 'no-store' })
// //       .then(async (r) => {
// //         const d = await r.json().catch(() => ({}));
// //         if (off) return;
// //         if (!r.ok || !d.doc) {
// //           setLoadError(d?.error || (r.status === 404 ? 'POS invoice not found.' : 'Unable to load POS invoice.'));
// //           setDoc(null);
// //           return;
// //         }
// //         setDoc(d.doc);
// //       })
// //       .catch(() => { if (!off) setLoadError('Unable to load POS invoice.'); });
// //     return () => { off = true; };
// //   }, [id]);

// //   /* FOOTER TEMPLATE (user, 26-10-2026): the bill's company's Active templates
// //      from Masters -> POS Footer Templates; the one picked is remembered on
// //      this PC per company, like the paper size. Nothing picked = no footer,
// //      the bill exactly as before. */
// //   const [footerTemplates, setFooterTemplates] = useState([]);
// //   const [footerPick, setFooterPick] = useState('');
// //   const billBusiness = doc ? String((doc.businessId && doc.businessId._id) || doc.businessId || '') : '';
// //   const footerKey = 'posFooterTemplate:' + billBusiness;
// //   useEffect(() => {
// //     if (!billBusiness) return undefined;
// //     let off = false;
// //     try { setFooterPick(window.localStorage.getItem(footerKey) || ''); } catch { /* not remembered */ }
// //     fetch('/api/pos-footer-template?active=1&perPage=200&business=' + billBusiness, { cache: 'no-store' })
// //       .then((r) => r.json())
// //       .then((d) => { if (!off) setFooterTemplates(d.rows || []); })
// //       .catch(() => { if (!off) setFooterTemplates([]); });
// //     return () => { off = true; };
// //   }, [billBusiness, footerKey]);
// //   const pickFooter = (v) => {
// //     setFooterPick(v);
// //     try { window.localStorage.setItem(footerKey, v); } catch { /* not remembered, still used */ }
// //   };
// //   const footerTpl = footerTemplates.find((t) => t._id === footerPick) || null;

// //   /* A4 ONLY: the items' photos at the top right of the bill, picked With /
// //      Without image and remembered on this computer (user, 30-10-2026). The
// //      80mm receipt and A5 never show them. */
// //   const [a4Images, setA4Images] = useState('with');
// //   useEffect(() => {
// //     try { const v = window.localStorage.getItem('posA4Images'); if (v === 'with' || v === 'without') setA4Images(v); } catch { /* default */ }
// //   }, []);
// //   const pickA4Images = (v) => {
// //     setA4Images(v);
// //     try { window.localStorage.setItem('posA4Images', v); } catch { /* not remembered, still used */ }
// //   };

// //   /* ONE PAGE, AS LONG AS THE RECEIPT (user, 12-10-2026 - it printed on two).
// //      `@page { size: 80mm auto }` is not valid CSS - the browser dropped it and
// //      fell back to the printer's own sheet (A4, landscape), so the receipt
// //      broke across pages. The page is now sized to the receipt's MEASURED
// //      height right before every print - the button, Ctrl+P, the browser
// //      menu all fire beforeprint. */
// //   useEffect(() => {
// //     if (!doc) return undefined;
// //     const size = () => setPageSize(format);
// //     window.addEventListener('beforeprint', size);
// //     return () => window.removeEventListener('beforeprint', size);
// //   }, [doc, format]);

// //   if (loadError) {
// //     return (
// //       <div className="p-6 space-y-3">
// //         <div className="text-sm font-medium text-danger">{loadError}</div>
// //         <button type="button" className="btn" onClick={() => router.back()}>Back</button>
// //       </div>
// //     );
// //   }
// //   if (!doc) return <div className="p-6">Loading invoice...</div>;

// //   const items = doc.items || [];
// //   const seller = doc.seller || {};
// //   const when = new Date(doc.createdAt || doc.date || Date.now());
// //   const billDate = doc.date ? new Date(doc.date) : when;

// //   /* ---- totals -------------------------------------------------------- */
// //   const netSum = r2(items.reduce((a, it) => a + lineNet(it), 0));
// //   /* Totals line (user, 12-10-2026): MRP x qty over the lines, and what the
// //      discounts took off it - MRP total less Net Amt, never negative */
// //   const mrpSum = r2(items.reduce((a, it) => a + (it.isReturn ? -1 : 1) * posLinePricing(it).gross, 0));
// //   const discSum = r2(Math.max(0, mrpSum - netSum));
// //   const productTaxSum = r2(items.reduce((a, it) => a + lineTax(it), 0));
// //   const productTaxable = r2(netSum - productTaxSum);
// //   const ship = resolveInvoiceShipping(doc);
// //   const shipping = ship.totalAmount;
// //   const taxable = ship.enabled ? r2(productTaxable + ship.taxableAmount) : productTaxable;
// //   const taxSum = ship.enabled ? r2(productTaxSum + ship.totalGst) : productTaxSum;
// //   const productCgst = r2(productTaxSum / 2);
// //   const productSgst = r2(productTaxSum - productCgst);
// //   const cgst = ship.enabled ? r2(productCgst + ship.cgst) : productCgst;
// //   const sgst = ship.enabled ? r2(productSgst + ship.sgst) : productSgst;
// //   const igst = ship.enabled ? r2(ship.igst) : 0;
// //   const netAmount = doc.totalAmount != null ? r2(doc.totalAmount) : posPayableWithShipment(netSum, shipping, ship);

// //   /* THE SHARE MESSAGE - built exactly as on the View POS screen
// //      (components/PosInvoiceView.jsx). Whole rupees, as on the till. */
// //   const shareRupees = (v) => 'Rs ' + roundRupee(v);
// //   const shareChange = Math.max(0, r2(Number(doc.paid || 0) - Math.max(0, doc.exchangeSettlementAmount ?? netAmount)));
// //   const shareLines = [
// //     'Invoice No: ' + (doc.invoiceNo || '-'),
// //     'Date: ' + (doc.date ? new Date(doc.date).toLocaleDateString('en-GB') : '-'),
// //     'Customer: ' + (doc.customerName || 'Walk-in Customer'),
// //     '',
// //     'Items:',
// //     ...items.map((item, i) => (i + 1) + '. '
// //       + (item.isReturn ? '[RETURN] ' : '')
// //       + (item.description || item.itemName || item.name || item.itemCode || 'Item')
// //       + ' x ' + lineQty(item) + ' = ' + shareRupees(lineNet(item))),
// //     '',
// //     'Total: ' + shareRupees(doc.totalAmount),
// //     'Paid: ' + shareRupees(doc.paid),
// //     ...(shareChange > 0 ? ['Cash Return: ' + shareRupees(shareChange)] : []),
// //     ...(Number(doc.sellDue || 0) > 0 ? ['Balance Due: ' + shareRupees(doc.sellDue)] : []),
// //     '',
// //     /* fixed wording (user, 22-10-2026) */
// //     'Thank you for shopping with wovenessence by TEMPLE FABRICS.',
// //   ];
// //   const shareSubject = 'Invoice ' + (doc.invoiceNo || '') + ' - ' + (doc.businessName || '');
// //   const shareMessage = [shareSubject, '', ...shareLines].join('\n');

// //   /* SHARE AS PDF (user, 22-10-2026). The invoice on screen - in the paper
// //      size picked above - is turned into a PDF in the browser (html2pdf.js,
// //      as on the GRC screen) and handed to the device's share menu, which on
// //      a phone or Windows lists WhatsApp, Mail, Instagram and the rest with
// //      the PDF attached. A browser that cannot share files gets the PDF
// //      downloaded and the chosen app opened, to attach it from Downloads -
// //      WhatsApp / mail links cannot carry a file themselves. */
// //   const pdfName = 'Invoice_' + String(doc.invoiceNo || id).replace(/[^\w-]+/g, '_') + '.pdf';
// //   async function invoicePdfBlob() {
// //     const html2pdf = (await import('html2pdf.js')).default;
// //     const element = document.querySelector('.pos-screen > *');
// //     if (!element) throw new Error('Invoice not found on the page');
// //     /* one page exactly the size of the invoice as drawn */
// //     const pxToMm = (px) => (px * 25.4) / 96;
// //     const wMm = pxToMm(element.offsetWidth);
// //     const hMm = pxToMm(element.scrollHeight) + 2;
// //     return html2pdf().set({
// //       margin: 0,
// //       filename: pdfName,
// //       image: { type: 'jpeg', quality: 0.98 },
// //       html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
// //       /* keep the footer template's Google review link clickable in the PDF (26-10-2026) */
// //       enableLinks: true,
// //       jsPDF: { unit: 'mm', format: [wMm, hMm], orientation: hMm >= wMm ? 'portrait' : 'landscape' },
// //     }).from(element).outputPdf('blob');
// //   }
// //   /* DOWNLOAD (user, 30-10-2026): the invoice in the size picked above, saved
// //      as Invoice_<no>.pdf - the same PDF the email sends */
// //   async function downloadInvoicePdf() {
// //     if (downloading) return;
// //     setDownloading(true);
// //     setShareNote(null);
// //     try {
// //       const blob = await invoicePdfBlob();
// //       const url = URL.createObjectURL(blob);
// //       const a = document.createElement('a');
// //       a.href = url; a.download = pdfName; document.body.appendChild(a); a.click(); a.remove();
// //       setTimeout(() => URL.revokeObjectURL(url), 10000);
// //     } catch (e) {
// //       setShareNote({ error: 'Could not make the PDF. Use Print Invoice and save as PDF instead.' });
// //     } finally {
// //       setDownloading(false);
// //     }
// //   }
// //   /* DIRECT EMAIL WITH THE PDF ATTACHED (user, 26-10-2026): the PDF is built
// //      here, exactly as for WhatsApp, and app/api/invoice-email sends it from
// //      the shop's Gmail account in .env - no mail window opens. */
// //   async function sendInvoiceEmail() {
// //     const to = String(emailBox?.to || '').trim();
// //     if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { setEmailBox((b) => ({ ...b, error: 'Enter a valid email address.' })); return; }
// //     setEmailSending(true);
// //     setEmailBox((b) => ({ ...b, error: '' }));
// //     try {
// //       const blob = await invoicePdfBlob();
// //       const form = new FormData();
// //       form.append('to', to);
// //       form.append('invoiceId', String(doc._id || id));
// //       form.append('file', new File([blob], pdfName, { type: 'application/pdf' }));
// //       const r = await fetch('/api/invoice-email', { method: 'POST', body: form });
// //       const d = await r.json().catch(() => ({}));
// //       if (!r.ok) throw new Error(d.error || 'Could not send the email.');
// //       setEmailBox(null);
// //       setShareNote({ notice: 'Invoice emailed to ' + to + ' with the PDF attached.' + (d.savedToCustomer ? ' Email saved on the customer.' : '') });
// //       if (d.savedToCustomer) setDoc((x) => (x && !x.customerEmail ? { ...x, customerEmail: to } : x));
// //     } catch (e) {
// //       setEmailBox((b) => (b ? { ...b, error: (e && e.message) || 'Could not send the email.' } : b));
// //     } finally {
// //       setEmailSending(false);
// //     }
// //   }

// //   /* DIRECT WHATSAPP WITH THE PDF (user, 27-10-2026): the box takes the
// //      customer's mobile and app/api/invoice-whatsapp sends the PDF from the
// //      shop's WhatsApp Business number (Cloud API, settings in .env) - same as
// //      View POS (components/PosInvoiceView.jsx) */
// //   async function sendInvoiceWhatsApp() {
// //     const raw = String(waBox?.to || '').trim();
// //     const digits = raw.replace(/\D/g, '');
// //     if (digits.length < 10 || digits.length > 15) { setWaBox((b) => ({ ...b, error: 'Enter a valid mobile number.' })); return; }
// //     setWaSending(true);
// //     setWaBox((b) => ({ ...b, error: '' }));
// //     try {
// //       const blob = await invoicePdfBlob();
// //       const form = new FormData();
// //       form.append('to', raw);
// //       form.append('invoiceId', String(doc._id || id));
// //       form.append('file', new File([blob], pdfName, { type: 'application/pdf' }));
// //       const r = await fetch('/api/invoice-whatsapp', { method: 'POST', body: form });
// //       const d = await r.json().catch(() => ({}));
// //       if (!r.ok) throw new Error(d.error || 'Could not send on WhatsApp.');
// //       setWaBox(null);
// //       setShareNote({ notice: 'Invoice PDF sent on WhatsApp to ' + (d.to || raw) + '.' });
// //     } catch (e) {
// //       setWaBox((b) => (b ? { ...b, error: (e && e.message) || 'Could not send on WhatsApp.' } : b));
// //     } finally {
// //       setWaSending(false);
// //     }
// //   }

// //   async function sharePdf(target) {
// //     const isPhone = /Android|iPhone|iPad/i.test(navigator.userAgent || '');
// //     setWaAppUrl('');
// //     /* WHATSAPP / EMAIL SEND A DOWNLOAD LINK (user, 22-10-2026): WhatsApp
// //        Web cannot be handed a file by a website, so the PDF is stored on the
// //        server (app/api/invoice-share) and the message carries a link the
// //        customer taps to open it. The WhatsApp tab is opened at once, inside
// //        the click, so the pop-up blocker lets it through, and pointed at
// //        WhatsApp once the link is ready. */
// //     let waWin = null;
// //     /* Email on a computer opens Gmail in the browser the same way (user,
// //        23-10-2026) - mailto: does nothing on a PC with no mail app. A phone
// //        keeps mailto:, which opens its mail app. */
// //     if (target === 'whatsapp' || (target === 'email' && !isPhone)) {
// //       waWin = window.open('about:blank', '_blank');
// //       if (!waWin) { setShareNote({ error: 'The browser blocked the ' + (target === 'email' ? 'Gmail' : 'WhatsApp') + ' window. Allow pop-ups for this site and try again.' }); return; }
// //     }
// //     setShareNote({ notice: 'Preparing the PDF...' });
// //     let blob;
// //     try {
// //       blob = await invoicePdfBlob();
// //     } catch {
// //       if (waWin) waWin.close();
// //       setShareNote({ error: 'Could not make the PDF. Use Print Invoice and save as PDF instead.' });
// //       return;
// //     }
// //     const file = new File([blob], pdfName, { type: 'application/pdf' });
// //     if (target === 'whatsapp' || target === 'email' || target === 'whatsapp-app') {
// //       let link = '';
// //       try {
// //         setShareNote({ notice: 'Creating the invoice link...' });
// //         const form = new FormData();
// //         form.append('invoiceId', String(doc._id || id));
// //         form.append('file', file);
// //         const r = await fetch('/api/invoice-share', { method: 'POST', body: form });
// //         const d = await r.json();
// //         if (!r.ok || !d.path) throw new Error(d.error || 'Could not create the invoice link.');
// //         link = window.location.origin + d.path;
// //       } catch (e) {
// //         if (waWin) waWin.close();
// //         setShareNote({ error: (e && e.message) || 'Could not create the invoice link.' });
// //         return;
// //       }
// //       const text = shareSubject + '\n'
// //         + 'Amount: Rs ' + roundRupee(doc.totalAmount || 0) + '\n\n'
// //         + 'Download your invoice: ' + link + '\n\n'
// //         + 'Thank you for shopping with wovenessence by TEMPLE FABRICS.';
// //       if (target === 'whatsapp-app') {
// //         /* WHATSAPP APP (user, 26-10-2026): whatsapp:// opens the installed
// //            WhatsApp app (WhatsApp for Windows / the phone app) with the
// //            message; nothing opens if the app is not installed. If the
// //            browser holds the launch back (it can, once the click is a few
// //            seconds old), the note below carries a link to open it by hand. */
// //         const appUrl = 'whatsapp://send?text=' + encodeURIComponent(text);
// //         setWaAppUrl(appUrl);
// //         window.location.href = appUrl;
// //         setShareNote({ notice: 'WhatsApp app opened with the invoice link - pick the person and send. Nothing opened? Use the link below, or install WhatsApp for Windows.' });
// //       } else if (target === 'whatsapp') {
// //         try { waWin.opener = null; } catch { /* ignore */ }
// //         waWin.location.href = (isPhone ? 'https://wa.me/?text=' : 'https://web.whatsapp.com/send?text=') + encodeURIComponent(text);
// //         setShareNote({ notice: 'WhatsApp opened with the invoice link - pick the person and send.' });
// //       } else if (waWin) {
// //         /* Gmail compose, subject and body filled in - type the customer's email and send */
// //         try { waWin.opener = null; } catch { /* ignore */ }
// //         waWin.location.href = 'https://mail.google.com/mail/?view=cm&fs=1&su=' + encodeURIComponent(shareSubject)
// //           + '&body=' + encodeURIComponent(text);
// //         setShareNote({ notice: 'Gmail opened with the invoice link - enter the customer\'s email and send.' });
// //       } else {
// //         setShareNote(shareEmail(shareSubject, text));
// //       }
// //       return;
// //     }
// //     try {
// //       if (navigator.canShare && navigator.canShare({ files: [file] })) {
// //         await navigator.share({ files: [file], title: shareSubject, text: shareSubject });
// //         setShareNote({ notice: 'Invoice PDF shared.' });
// //         return;
// //       }
// //     } catch (e) {
// //       if (e && e.name === 'AbortError') { setShareNote(null); return; }   // share menu closed
// //       /* anything else (e.g. the click is too old to share from) - fall through to download */
// //     }
// //     /* fallback: download, then open the chosen app */
// //     const url = URL.createObjectURL(blob);
// //     const a = document.createElement('a');
// //     a.href = url; a.download = pdfName; document.body.appendChild(a); a.click(); a.remove();
// //     setTimeout(() => URL.revokeObjectURL(url), 60000);
// //     const attach = 'PDF downloaded as ' + pdfName + ' - attach it from your Downloads folder.';
// //     const note = target === 'whatsapp' ? shareWhatsApp(shareSubject + ' - invoice PDF attached.')
// //       : target === 'email' ? shareEmail(shareSubject, 'Please find the invoice ' + (doc.invoiceNo || '') + ' attached.')
// //         : await shareInstagram(shareSubject, shareSubject);
// //     setShareNote(note && note.error ? note : { notice: attach });
// //   }
// //   /* the whole-rupee correction between the lines and what was charged */
// //   const roundOff = r2(netAmount - shipping - netSum);
// //   const pcs = r2(items.filter((it) => kindOf(it) === 'PC').reduce((a, it) => a + lineQty(it), 0));
// //   const mtr = r2(items.filter((it) => kindOf(it) === 'MTR').reduce((a, it) => a + lineQty(it), 0));
// //   const changeReturn = Math.max(0, Number(doc.paid || 0) - Math.max(0, doc.exchangeSettlementAmount ?? netAmount));
// //   const loyaltyPointsEarned = Number.isFinite(Number(doc.loyaltyPointsEarned))
// //     ? Number(doc.loyaltyPointsEarned)
// //     : 0;

// //   /* payment modes, one line per method that took money */
// //   const paidBy = new Map();
// //   (doc.payments || []).filter((p) => Number(p.amount || 0) > 0).forEach((p) => {
// //     const m = String(p.method || 'Other').trim() || 'Other';
// //     paidBy.set(m, (paidBy.get(m) || 0) + Number(p.amount || 0));
// //   });
// //   if (!paidBy.size && Number(doc.paid || 0) > 0) paidBy.set(doc.billingType || 'Cash', Number(doc.paid));

// //   /* TAX SUMMARY - one row per HSN, CGST and SGST (plus optional shipment SAC 9965) */
// //   const byHsn = new Map();
// //   items.forEach((it) => {
// //     const key = (it.hsn || '-') + '|' + Number(it.gst || 0);
// //     const row = byHsn.get(key) || { hsn: it.hsn || '-', rate: Number(it.gst || 0), taxable: 0, tax: 0, cgst: 0, sgst: 0, igst: 0 };
// //     const t = lineTax(it);
// //     row.taxable += lineNet(it) - t;
// //     row.tax += t;
// //     row.cgst += t / 2;
// //     row.sgst += t - t / 2;
// //     byHsn.set(key, row);
// //   });
// //   if (ship.enabled && ship.totalAmount > 0) {
// //     byHsn.set(`${SHIPMENT_SAC_CODE}|${ship.gstRate}|ship`, {
// //       hsn: `${SHIPMENT_SAC_CODE} (Ship)`,
// //       rate: ship.gstRate,
// //       taxable: ship.taxableAmount,
// //       tax: ship.totalGst,
// //       cgst: ship.cgst,
// //       sgst: ship.sgst,
// //       igst: ship.igst,
// //     });
// //   }
// //   const hsnRows = [...byHsn.values()];

// //   const terms = String(seller.terms || '').split(/\r?\n/).map((t) => t.trim()).filter(Boolean);
// //   const termLines = terms.length ? terms : DEFAULT_TERMS;
// //   const address = [seller.addressLine1, seller.addressLine2, seller.landmark].filter(Boolean).join(', ');
// //   const place = [seller.city, seller.zipCode].filter(Boolean).join(' - ');
// //   const phones = [seller.mobile, seller.alternate].filter(Boolean);

// //   const Rule = () => <div className="my-1 border-t border-dashed border-black" />;

// //   const paper = PAPER[format];

// //   return (
// //     <div className="flex flex-col items-center py-4">
// //       {/* screen-only controls - paper size on the left, print / close right */}
// //       <div
// //         className="no-print mb-3 flex flex-wrap items-center justify-between gap-2"
// //         style={{ width: paper ? paper.w + 'mm' : '80mm', maxWidth: '100%' }}
// //       >
// //         <div className="inline-flex overflow-hidden rounded border border-line" role="group" aria-label="Paper size">
// //           {FORMATS.map((f) => (
// //             <button
// //               key={f.k}
// //               type="button"
// //               aria-pressed={format === f.k}
// //               className={'px-2.5 py-1 text-[12px] font-semibold ' + (format === f.k ? 'bg-brand text-white' : 'bg-white text-inkmuted hover:bg-[#f3f4f6]')}
// //               onClick={() => pickFormat(f.k)}
// //             >
// //               {f.label}
// //             </button>
// //           ))}
// //         </div>
// //         {/* footer template picker (26-10-2026) - screen only */}
// //         <select
// //           className="rounded border border-line bg-white px-2 py-1 text-[12px]"
// //           title="Invoice footer"
// //           aria-label="Invoice footer"
// //           value={footerTpl ? footerPick : ''}
// //           onChange={(e) => pickFooter(e.target.value)}
// //         >
// //           <option value="">No footer</option>
// //           {footerTemplates.map((t) => <option key={t._id} value={t._id}>{t.templateName || 'Footer'}</option>)}
// //         </select>
// //         {/* With / Without image - A4 only (30-10-2026) - screen only */}
// //         {format === 'a4' && (
// //           <select
// //             className="rounded border border-line bg-white px-2 py-1 text-[12px]"
// //             title="Item photos on the A4 bill"
// //             aria-label="Item photos on the A4 bill"
// //             value={a4Images}
// //             onChange={(e) => pickA4Images(e.target.value)}
// //           >
// //             <option value="with">With image</option>
// //             <option value="without">Without image</option>
// //           </select>
// //         )}
// //         <div className="flex gap-2">
// //           {/* SHARE (user, 21-10-2026) - the same three buttons and the same
// //               message as the View POS screen (components/PosInvoiceView.jsx);
// //               screen-only, the printed bill is unchanged */}
// //           {/* the WhatsApp Web link button - HIDDEN (user, 27-10-2026);
// //               set SHOW_WHATSAPP_WEB_LINK to true to bring it back */}
// //           {SHOW_WHATSAPP_WEB_LINK && <button type="button" title="Share on WhatsApp Web" aria-label="Share on WhatsApp Web" className="flex h-9 w-9 items-center justify-center rounded bg-[#25D366] text-white hover:bg-[#1da851]" onClick={() => sharePdf('whatsapp')}><Icon name="whatsapp" size={18} /></button>}
// //           {/* DIRECT WHATSAPP (27-10-2026): type the customer's mobile, the PDF is sent from the shop's WhatsApp number */}
// //           {SHOW_WHATSAPP_SEND && <button type="button" title="Send the invoice PDF on WhatsApp" aria-label="Send the invoice PDF on WhatsApp" className="flex h-9 w-9 items-center justify-center rounded bg-[#25D366] text-white hover:bg-[#1da851]" onClick={() => { setShareNote(null); setWaBox({ to: doc.customerContact || '', error: '' }); }}><Icon name="whatsapp" size={18} /></button>}
// //           {/* DOWNLOAD (30-10-2026): the invoice in the picked size, saved as a PDF */}
// //           <button type="button" title="Download the invoice PDF" aria-label="Download the invoice PDF" disabled={downloading} className="flex h-9 w-9 items-center justify-center rounded bg-[#0d9488] text-white hover:bg-[#0b7c72] disabled:opacity-60" onClick={downloadInvoicePdf}>{downloading ? <span className="spin" /> : <Icon name="download" size={18} />}</button>
// //           {/* WHATSAPP APP (26-10-2026): the same link message, opened in the installed WhatsApp app.
// //               HIDDEN (user, 27-10-2026); set SHOW_WHATSAPP_APP to true to bring it back */}
// //           {SHOW_WHATSAPP_APP && <button type="button" title="Share on WhatsApp App" aria-label="Share on WhatsApp App" className="flex h-9 items-center justify-center gap-1 rounded bg-[#128C7E] px-2 text-[11px] font-bold text-white hover:bg-[#0e6f64]" onClick={() => sharePdf('whatsapp-app')}><Icon name="whatsapp" size={16} /> App</button>}
// //           {/* Instagram button removed (user, 22-10-2026) */}
// //           {/* the Gmail-with-link Email button - HIDDEN for now (user, 26-10-2026);
// //               set SHOW_GMAIL_EMAIL to true to bring it back */}
// //           {SHOW_GMAIL_EMAIL && <button type="button" title="Share by Email" aria-label="Share by Email" className="flex h-9 w-9 items-center justify-center rounded bg-brand text-white hover:opacity-90" onClick={() => sharePdf('email')}><Icon name="mail" size={18} /></button>}
// //           {/* DIRECT EMAIL (26-10-2026): type the customer's address, the PDF is sent from the shop's account */}
// //           <button type="button" title="Email the invoice PDF" aria-label="Email the invoice PDF" className="flex h-9 w-9 items-center justify-center rounded bg-brand text-white hover:opacity-90" onClick={() => { setShareNote(null); setEmailBox({ to: doc.customerEmail || '', error: '' }); }}><Icon name="mail" size={18} /></button>
// //           <button type="button" className="btn" onClick={() => { setPageSize(format); window.print(); }}><Icon name="printer" size={14} /> Print Invoice</button>
// //           <button type="button" className="btn border-danger bg-danger text-white hover:border-[#9f1d17] hover:bg-[#9f1d17]" title="Close" aria-label="Close" onClick={() => {
// //             /* Close goes back to the POS billing screen for this bill's
// //                business / location / year (user, 21-10-2026) */
// //             const idOf = (v) => String((v && v._id) || v || '');
// //             const q = new URLSearchParams({ business: idOf(doc.businessId), location: idOf(doc.locationId), finYear: doc.finYear || '' });
// //             router.push('/admin/pos/add?' + q.toString());
// //           }}><Icon name="x" size={16} /></button>
// //         </div>
// //         {shareNote && (shareNote.error || shareNote.notice) && (
// //           <div className={'w-full text-right text-[11px] ' + (shareNote.error ? 'text-danger' : 'text-inkmuted')}>
// //             {shareNote.error || shareNote.notice}
// //           </div>
// //         )}
// //         {/* by-hand fallback when the browser did not launch the WhatsApp app */}
// //         {waAppUrl && (
// //           <div className="w-full text-right text-[11px]">
// //             <a href={waAppUrl} className="font-semibold text-brand underline">Open WhatsApp app</a>
// //           </div>
// //         )}
// //       </div>

// //       {/* DIRECT WHATSAPP BOX (27-10-2026) - screen only, never printed */}
// //       {waBox && (
// //         <div className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!waSending) setWaBox(null); }}>
// //           <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
// //             <div className="mb-1 text-[15px] font-bold">Send invoice {doc.invoiceNo || ''} on WhatsApp</div>
// //             <div className="mb-3 text-[12px] text-inkmuted">The invoice PDF is sent straight to this WhatsApp number.</div>
// //             <label className="f-label">Customer mobile number</label>
// //             <input
// //               type="tel"
// //               className="f-input w-full"
// //               placeholder="9876543210"
// //               autoFocus
// //               value={waBox.to}
// //               disabled={waSending}
// //               onChange={(e) => setWaBox((b) => ({ ...b, to: e.target.value, error: '' }))}
// //               onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendInvoiceWhatsApp(); } }}
// //             />
// //             <div className="mt-1 text-[11px] text-inkmuted">10-digit number, or with country code (91 is added automatically).</div>
// //             {waBox.error && <div className="f-err mt-1">{waBox.error}</div>}
// //             <div className="mt-4 flex justify-end gap-2">
// //               <button type="button" className="btn" disabled={waSending} onClick={() => setWaBox(null)}>Cancel</button>
// //               <button type="button" className="btn btn-primary" disabled={waSending} onClick={sendInvoiceWhatsApp}>
// //                 {waSending ? 'Sending...' : <><Icon name="whatsapp" size={14} /> Send</>}
// //               </button>
// //             </div>
// //           </div>
// //         </div>
// //       )}

// //       {/* DIRECT EMAIL BOX (26-10-2026) - screen only, never printed */}
// //       {emailBox && (
// //         <div className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!emailSending) setEmailBox(null); }}>
// //           <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
// //             <div className="mb-1 text-[15px] font-bold">Email invoice {doc.invoiceNo || ''}</div>
// //             <div className="mb-3 text-[12px] text-inkmuted">The invoice PDF is sent straight to this address as an attachment.</div>
// //             <label className="f-label">Customer email</label>
// //             <input
// //               type="email"
// //               className="f-input w-full"
// //               placeholder="customer@example.com"
// //               autoFocus
// //               value={emailBox.to}
// //               disabled={emailSending}
// //               onChange={(e) => setEmailBox((b) => ({ ...b, to: e.target.value, error: '' }))}
// //               onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendInvoiceEmail(); } }}
// //             />
// //             {emailBox.error && <div className="f-err mt-1">{emailBox.error}</div>}
// //             <div className="mt-4 flex justify-end gap-2">
// //               <button type="button" className="btn" disabled={emailSending} onClick={() => setEmailBox(null)}>Cancel</button>
// //               <button type="button" className="btn btn-primary" disabled={emailSending} onClick={sendInvoiceEmail}>
// //                 {emailSending ? 'Sending...' : <><Icon name="mail" size={14} /> Send</>}
// //               </button>
// //             </div>
// //           </div>
// //         </div>
// //       )}

// //       {/* PRINTING (user, 15-10-2026 - it printed blank). globals.css hides
// //           `body > *:not(.print-doc)` at print time, which removes the whole
// //           app shell - and this invoice with it, since it sits inside the
// //           shell. That rule is a teammate's and other print screens rely on
// //           it, so it is not touched. Instead the document is rendered twice:
// //           on screen inside the page (.pos-screen, never printed), and as a
// //           print-only copy portalled straight under <body> as
// //           `.print-doc.pos-print-copy`, which that rule keeps. */}
// //       {(() => {
// //         const docEl = paper ? (
// //         <SheetInvoice
// //           paper={paper}
// //           doc={doc}
// //           seller={seller}
// //           items={items}
// //           when={when}
// //           billDate={billDate}
// //           address={address}
// //           place={place}
// //           phones={phones}
// //           termLines={termLines}
// //           footerTpl={footerTpl}
// //           showImages={format === 'a4' && a4Images === 'with'}
// //           paidBy={paidBy}
// //           changeReturn={changeReturn}
// //           totals={{ netSum, mrpSum, discSum, taxSum, taxable, cgst, sgst, igst, shipping, ship, netAmount, roundOff, pcs, mtr,
// //             exchangeSettlementAmount: doc.exchangeSettlementAmount, exchangeRefundAmount: doc.exchangeRefundAmount }}
// //           hsnRows={hsnRows}
// //         />
// //         ) : (
// //       <main className="pos-receipt w-[80mm] bg-white px-2 py-3 text-[10.5px] leading-snug text-black shadow print:shadow-none">
// //         {/* ------------------------------------------------ letterhead -- */}
// //         <div className="text-center">
// //           {/* eslint-disable-next-line @next/next/no-img-element */}
// //           {showLogoFor(seller.name || doc.businessName) && <img src={LOGO} alt={seller.name || 'Logo'} className="mx-auto mb-1 w-[62mm]" />}
// //           {/* second logo (posinvoice-temp1.png) removed (user, 26-10-2026):
// //               <img src={LOGO2} alt="" className="mx-auto mb-1 w-[50mm]" /> */}
// //           <div className="text-[8.5px] tracking-[0.15em]">{TAGLINE}</div>
// //           <div className="mt-1 text-[12px] font-bold">{seller.name || doc.businessName}</div>
// //           {address && <div>{address}</div>}
// //           {place && <div>{place}</div>}
// //           {phones.length > 0 && <div>Ph: {phones.join(' / ')}</div>}
// //           {seller.gstin && <div className="font-bold">GSTIN: {seller.gstin}</div>}
// //           <div className="mt-1 text-[14px] font-bold">GST Invoice</div>
// //         </div>

// //         {/* ------------------------------------------- bill particulars -- */}
// //         <div className="mt-1 grid grid-cols-2 gap-x-2">
// //           <div>SP: {doc.salesPersonName || '-'}</div>
// //           <div className="text-right">Inv #: <b>{doc.invoiceNo || '-'}</b></div>
// //           <div>Counter: {doc.counterName || '-'}</div>
// //           <div className="text-right">Date: {billDate.toLocaleDateString('en-GB')}</div>
// //           <div />
// //           <div className="text-right">Time: {when.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
// //         </div>
// //         <div className="mt-1">
// //           <div>Customer: {doc.customerName || 'Walk-in Customer'}{doc.customerContact ? ' (' + doc.customerContact + ')' : ''}</div>
// //           {doc.customerAddress && <div>Address: {doc.customerAddress}</div>}
// //           {doc.customerGstn && <div>GSTIN: {doc.customerGstn}</div>}
// //         </div>

// //         {/* ------------------------------------------------------ items -- */}
// //         <Rule />
// //         <div className="grid grid-cols-[6mm_1fr_9mm_15mm] font-bold">
// //           <span>Sl.</span><span>Description</span><span className="text-right">GST</span><span className="text-right">HSN</span>
// //         </div>
// //         <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] font-bold">
// //           <span>Qty</span><span>Bar Code</span><span className="text-right">RSP</span><span className="text-right">Disc%</span><span className="text-right">Net Amt</span>
// //         </div>
// //         <Rule />
// //         {items.map((it, i) => (
// //           <div key={i} className="mb-1">
// //             <div className="grid grid-cols-[6mm_1fr_9mm_15mm]">
// //               <span>{i + 1}</span>
// //               <span className="break-words font-semibold">{it.isReturn ? '[RETURN] ' : ''}{it.description || it.itemName || it.name || it.itemCode || '-'}</span>
// //               <span className="text-right">{r2(it.gst)}%</span>
// //               <span className="text-right">{it.hsn || '-'}</span>
// //             </div>
// //             <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm]">
// //               <span>{qtyText(lineQty(it))}</span>
// //               <span className="break-all">{it.barcodeNo || it.barcode || '-'}</span>
// //               <span className="text-right">{lineMoney(it.rsp)}</span>
// //               <span className="text-right">{r2(it.discountPct)}</span>
// //               <span className="text-right">{lineMoney(lineNet(it))}</span>
// //             </div>
// //           </div>
// //         ))}
// //         <Rule />
// //         {/* same columns as the Qty / Bar Code / MRP / Disc% / Net Amt line,
// //             so the MRP total, the discount amount and the net total sit
// //             under their headings */}
// //         <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] font-bold">
// //           <span className="col-span-2">Totals &nbsp; Pc(s) {qtyText(pcs)} &nbsp; Mtr {qtyText(mtr)}</span>
// //           <span className="whitespace-nowrap text-right">{lineMoney(mrpSum)}</span>
// //           <span className="whitespace-nowrap text-right">{lineMoney(discSum)}</span>
// //           <span className="whitespace-nowrap text-right">{lineMoney(netSum)}</span>
// //         </div>
// //         {/* captions, because the figure under Disc% here is an AMOUNT */}
// //         <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] whitespace-nowrap text-[8px]">
// //           <span className="col-span-2" />
// //           <span className="text-right">RSP</span>
// //           <span className="text-right">Disc Amt</span>
// //           <span className="text-right">Net Amt</span>
// //         </div>
// //         <Rule />

// //         {/* ------------------------------- payment modes | tax figures -- */}
// //         <div className="grid grid-cols-2 gap-x-3">
// //           <div>
// //             <div className="font-bold">Payment Mode:</div>
// //             {[...paidBy.entries()].map(([m, a]) => (
// //               <div key={m} className="flex justify-between gap-1"><span className="truncate">{m}</span><span>{ship.enabled ? inr(a) : inr0(a)}</span></div>
// //             ))}
// //             {doc.exchangeRefundAmount > 0 && (
// //               <div className="flex justify-between gap-1"><span>Exchange Refund Paid</span><span>{inr(doc.exchangeRefundAmount)}</span></div>
// //             )}
// //             {changeReturn > 0 && (
// //               <div className="flex justify-between gap-1"><span>Refund</span><span>{ship.enabled ? inr(changeReturn) : inr0(changeReturn)}</span></div>
// //             )}
// //             {Number(doc.sellDue || 0) > 0 && (
// //               <div className="flex justify-between gap-1"><span>Due</span><span>{ship.enabled ? inr(doc.sellDue) : inr0(doc.sellDue)}</span></div>
// //             )}
// //           </div>
// //           <div>
// //             {ship.enabled && ship.totalAmount > 0 ? (
// //               <>
// //                 <div className="flex justify-between gap-1"><span>Product Sub</span><span>{inr(netSum)}</span></div>
// //                 <div className="flex justify-between gap-1"><span>Ship Taxable - {ship.providerLabel}</span><span>{inr(ship.taxableAmount)}</span></div>
// //                 {ship.igst > 0 ? (
// //                   <div className="flex justify-between gap-1"><span>Ship IGST {r2(ship.gstRate)}%</span><span>{inr(ship.igst)}</span></div>
// //                 ) : ship.totalGst > 0 ? (
// //                   <>
// //                     <div className="flex justify-between gap-1"><span>Ship CGST {r2(ship.gstRate / 2)}%</span><span>{inr(ship.cgst)}</span></div>
// //                     <div className="flex justify-between gap-1"><span>Ship SGST {r2(ship.gstRate / 2)}%</span><span>{inr(ship.sgst)}</span></div>
// //                   </>
// //                 ) : null}
// //                 <div className="flex justify-between gap-1"><span>Ship GST</span><span>{inr(ship.totalGst)}</span></div>
// //                 <div className="flex justify-between gap-1 font-semibold"><span>Total Ship</span><span>{inr(ship.totalAmount)}</span></div>
// //               </>
// //             ) : (
// //               shipping > 0 && <div className="flex justify-between gap-1"><span>Shipping</span><span>{inr(shipping)}</span></div>
// //             )}
// //             <div className="flex justify-between gap-1"><span>Taxable Val</span><span>{inr(taxable)}</span></div>
// //             <div className="flex justify-between gap-1"><span>CGST</span><span>{inr(cgst)}</span></div>
// //             <div className="flex justify-between gap-1"><span>SGST</span><span>{inr(sgst)}</span></div>
// //             {igst > 0 && <div className="flex justify-between gap-1"><span>IGST</span><span>{inr(igst)}</span></div>}
// //             <div className="flex justify-between gap-1"><span>Round Off</span><span>{inr(roundOff)}</span></div>
// //             <div className="flex justify-between gap-1 border-t border-black font-bold"><span>Net Amt</span><span>{ship.enabled || doc.exchangeSettlementAmount != null ? inr(netAmount) : inr0(netAmount)}</span></div>
// //           </div>
// //         </div>
// //         {loyaltyPointsEarned > 0 && (
// //           <div className="mt-0.5 text-[9.5px] font-bold">
// //             LOYALTY POINTS EARNED: {loyaltyPointsEarned}
// //           </div>
// //         )}

// //         {/* ---------------------------------------------- tax summary -- */}
// //         <Rule />
// //         <div className="text-center font-bold">TAX SUMMARY</div>
// //         <table className="mt-0.5 w-full border-collapse text-[9.5px]">
// //           <thead>
// //             <tr className="border-y border-black">
// //               <th className="text-left">HSN</th>
// //               <th className="text-right">Taxable</th>
// //               <th className="text-right">CGST</th>
// //               <th className="text-right">SGST</th>
// //               <th className="text-right">Total Tax</th>
// //             </tr>
// //           </thead>
// //           <tbody>
// //             {hsnRows.map((h) => (
// //               <tr key={h.hsn + h.rate}>
// //                 <td>{h.hsn}</td>
// //                 <td className="text-right">{inr(h.taxable)}</td>
// //                 <td className="text-right">{h.igst > 0 ? '0%' : `${r2(h.rate / 2)}%`} {inr(h.cgst)}</td>
// //                 <td className="text-right">{h.igst > 0 ? `${r2(h.rate)}%I` : `${r2(h.rate / 2)}%`} {inr(h.igst > 0 ? h.igst : h.sgst)}</td>
// //                 <td className="text-right">{inr(h.tax)}</td>
// //               </tr>
// //             ))}
// //             <tr className="border-t border-black font-bold">
// //               <td>Totals</td>
// //               <td className="text-right">{inr(taxable)}</td>
// //               <td className="text-right">{inr(cgst)}</td>
// //               <td className="text-right">{inr(igst > 0 ? sgst + igst : sgst)}</td>
// //               <td className="text-right">{inr(taxSum)}</td>
// //             </tr>
// //           </tbody>
// //         </table>

// //         {/* ------------------------------------------------- footer -- */}
// //         <Rule />
// //         <div className="text-center font-bold">{THANK_YOU}</div>
// //         <div className="mt-1">
// //           <div className="font-bold">Terms &amp; Conditions:</div>
// //           {termLines.map((t, i) => <div key={i}>{t}</div>)}
// //         </div>
// //         {/* the bill's own barcode - the invoice number, scannable to find
// //             this sale (removed 06-10-2026, back by request 13-10-2026) */}
// //         <div className="mt-2 flex justify-center">
// //           <BarcodeSvg value={doc.invoiceNo || ''} height={40} width={1.6} displayValue fontSize={13} className="block h-[16mm] w-[62mm]" />
// //         </div>
// //         <div className="mt-2 text-center text-[12px] font-bold">{FOOTER_NOTE}</div>
// //         {/* chosen footer template, added after everything (26-10-2026) */}
// //         <FooterTemplateBlock tpl={footerTpl} />
// //       </main>
// //         );
// //         return (
// //           <>
// //             <div className="pos-screen no-print">{docEl}</div>
// //             {mounted && createPortal(<div className="print-doc pos-print-copy">{docEl}</div>, document.body)}
// //           </>
// //         );
// //       })()}

// //       {/* an 80 mm roll, no page margins - scoped to this screen only */}
// //       <style jsx global>{`
// //         /* TrueType receipt face (user, 12-10-2026): Arial Narrow, then Arial
// //            Unicode MS, then the closest metric-compatible stand-ins on
// //            machines without them (Liberation Sans Narrow on Linux, Arial).
// //            The A5 / A4 sheets use the same face. */
// //         .pos-receipt, .pos-sheet {
// //           font-family: 'Arial Narrow', 'Arial Unicode MS', 'Liberation Sans Narrow', 'Nimbus Sans Narrow', Arial, 'Liberation Sans', sans-serif;
// //           font-stretch: condensed;
// //         }
// //         /* the print-only copy (see the PRINTING note above) never shows on
// //            screen */
// //         @media screen {
// //           .pos-print-copy { display: none !important; }
// //         }
// //         @media print {
// //           /* the page SIZE is set by setPageSize() from the receipt's
// //              measured height; this is only the fallback margin */
// //           @page { margin: 0; }
// //           /* globals.css gives every .print-doc width 100% / no padding; the
// //              copy's own wrapper takes that, the receipt / sheet inside keep
// //              their paper size - two classes, so these win over one */
// //           .print-doc.pos-print-copy { padding: 0 !important; margin: 0 !important; }
// //           .pos-print-copy .pos-receipt { width: 80mm !important; padding: 2mm !important; margin: 0 auto !important; box-shadow: none !important; }
// //           .pos-print-copy .pos-sheet { margin: 0 auto !important; min-height: 0 !important; box-shadow: none !important; }
// //           /* centred on the sheet: on an 80mm roll it fills the width
// //              anyway, but a printer that ignores @page size (an A4 printer,
// //              "Save as PDF") used to put the receipt in the left corner -
// //              globals.css pins .print-doc at inset 0, and margin auto with
// //              the fixed width centres it between those edges */
// //           .pos-receipt { width: 80mm !important; padding: 2mm !important; margin: 0 auto !important; }
// //           /* the A5 / A4 sheet keeps its paper width and padding; its height
// //              is left free (no bottom inset) so a long bill runs on to a
// //              second page instead of being cut at one */
// //           .pos-sheet { bottom: auto !important; margin: 0 auto !important; min-height: 0 !important; box-shadow: none !important; }
// //           .pos-sheet thead { display: table-header-group; }
// //           .pos-sheet tr { break-inside: avoid; }
// //         }
// //       `}</style>
// //     </div>
// //   );
// // }

// // /* ==========================================================================
// //    A5 / A4 GST INVOICE - EXACTLY the receipt's details, nothing added
// //    (user, 13-10-2026), laid out as a page: letterhead, customer beside the
// //    bill particulars, one ruled table of lines, payments beside the tax
// //    figures, the HSN tax summary, then the thank-you line, terms and the
// //    footer note. Same figures and rounding as the receipt: whole rupees for
// //    MRP / Net Amt / payments, paise for the tax figures. A5 is the same
// //    layout at a smaller type size.
// //    ========================================================================== */
// // function SheetInvoice({
// //   paper, doc, seller, items, when, billDate, address, place, phones, termLines,
// //   paidBy, changeReturn, totals: t, hsnRows, footerTpl = null, showImages = false,
// // }) {
// //   /* the items' saved photos, once each, for the top-right corner (A4, 30-10-2026);
// //      smaller as there are more, so the corner never grows past the letterhead */
// //   const photos = showImages
// //     ? [...new Set(items.map((it) => String(it.image || '').trim()).filter(Boolean))].slice(0, 12)
// //     : [];
// //   const photoMm = photos.length <= 2 ? 26 : photos.length <= 4 ? 19 : photos.length <= 6 ? 15 : 12;
// //   /* No boxes (client, 19-10-2026): laid out like the 4-inch bill - centred
// //      letterhead, dashed rules between sections, rows without cell borders.
// //      The content is exactly what this sheet printed. A5 / A4 only; the 4-inch
// //      receipt above is frozen and untouched. */
// //   const th = 'px-1.5 py-1 font-bold';
// //   const td = 'px-1.5 py-0.5 align-top';
// //   const Rule = () => <div className="my-1.5 border-t border-dashed border-black" />;
// //   const Line = ({ label, children }) => (
// //     <div className="flex justify-between gap-2"><span>{label}</span><span>{children}</span></div>
// //   );
// //   const sellerName = seller.name || doc.businessName || '';
// //   const loyaltyPointsEarned = Number.isFinite(Number(doc.loyaltyPointsEarned))
// //     ? Number(doc.loyaltyPointsEarned)
// //     : 0;

// //   return (
// //     <main
// //       className="pos-sheet bg-white leading-snug text-black shadow"
// //       style={{
// //         width: paper.w + 'mm',
// //         minHeight: paper.h + 'mm',
// //         padding: paper.pad + 'mm',
// //         fontSize: paper.font + 'px',
// //       }}
// //     >
// //       {/* ------------------------------------------------ letterhead -- */}
// //       <div className="relative text-center">
// //         {/* item photos, top right - A4 "With image" only (30-10-2026); placed
// //             over the corner so the centred letterhead does not move. A photo
// //             that does not load is hidden. */}
// //         {photos.length > 0 && (
// //           <div
// //             className="absolute right-0 top-0 flex flex-wrap justify-end"
// //             style={{ gap: '1.5mm', maxWidth: (photoMm * 3 + 3) + 'mm' }}
// //           >
// //             {photos.map((src) => (
// //               /* eslint-disable-next-line @next/next/no-img-element */
// //               <img
// //                 key={src}
// //                 src={src}
// //                 alt=""
// //                 className="rounded border border-black/20 object-cover"
// //                 style={{ width: photoMm + 'mm', height: photoMm + 'mm' }}
// //                 onError={(e) => { e.currentTarget.style.display = 'none'; }}
// //               />
// //             ))}
// //           </div>
// //         )}
// //         {/* both logos in one row, centred (user, 19-10-2026) */}
// //         <div className="flex items-center justify-center" style={{ gap: paper.w * 0.05 + 'mm' }}>
// //           {/* eslint-disable-next-line @next/next/no-img-element */}
// //           {showLogoFor(sellerName) && <img src={LOGO} alt={sellerName || 'Logo'} style={{ width: paper.w * 0.32 + 'mm' }} />}
// //           {/* second logo (posinvoice-temp1.png) removed (user, 26-10-2026):
// //               <img src={LOGO2} alt="" style={{ width: paper.w * 0.32 + 'mm' }} /> */}
// //         </div>
// //         <div className="mt-0.5 tracking-[0.15em]" style={{ fontSize: '0.75em' }}>{TAGLINE}</div>
// //         <div className="mt-1 font-bold" style={{ fontSize: '1.35em' }}>{sellerName}</div>
// //         {address && <div>{address}</div>}
// //         {place && <div>{place}</div>}
// //         {phones.length > 0 && <div>Ph: {phones.join(' / ')}</div>}
// //         {seller.gstin && <div className="font-bold">GSTIN: {seller.gstin}</div>}
// //         <div className="mt-1 font-bold tracking-wide" style={{ fontSize: '1.3em' }}>GST Invoice</div>
// //       </div>

// //       {/* --------------------------------- customer | bill particulars -- */}
// //       <Rule />
// //       <div className="grid grid-cols-2 gap-x-6">
// //         <div>
// //           <div>Customer: {doc.customerName || 'Walk-in Customer'}{doc.customerContact ? ' (' + doc.customerContact + ')' : ''}</div>
// //           {doc.customerAddress && <div>Address: {doc.customerAddress}</div>}
// //           {doc.customerGstn && <div>GSTIN: {doc.customerGstn}</div>}
// //         </div>
// //         <div className="grid grid-cols-[auto_1fr] justify-end gap-x-2">
// //           <span>Inv #</span><b>: {doc.invoiceNo || '-'}</b>
// //           <span>Date</span><span>: {billDate.toLocaleDateString('en-GB')}</span>
// //           <span>Time</span><span>: {when.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
// //           <span>Counter</span><span>: {doc.counterName || '-'}</span>
// //           <span>SP</span><span>: {doc.salesPersonName || '-'}</span>
// //         </div>
// //       </div>

// //       {/* ------------------------------------------------------ items -- */}
// //       <table className="mt-1.5 w-full border-collapse">
// //         <thead>
// //           <tr className="border-y border-dashed border-black">
// //             {/* the client's order for A5 / A4 (19-10-2026): Sl, Item
// //                 Description, Barcode, Qty, HSN, GST, MRP, Disc%, Disc Amt,
// //                 Net Amt. The 4-inch receipt is frozen and keeps its own. */}
// //             <th className={th + ' text-left'} style={{ width: '5%' }}>Sl.</th>
// //             <th className={th + ' text-left'}>Item Description</th>
// //             <th className={th + ' text-left'} style={{ width: '12%' }}>Barcode</th>
// //             <th className={th + ' text-right'} style={{ width: '6%' }}>Qty</th>
// //             <th className={th + ' text-center'} style={{ width: '10%' }}>HSN</th>
// //             <th className={th + ' text-right'} style={{ width: '6%' }}>GST</th>
// //             <th className={th + ' text-right'} style={{ width: '9%' }}>RSP</th>
// //             <th className={th + ' text-right'} style={{ width: '7%' }}>Disc%</th>
// //             <th className={th + ' text-right'} style={{ width: '9%' }}>Disc Amt</th>
// //             <th className={th + ' text-right'} style={{ width: '10%' }}>Net Amt</th>
// //           </tr>
// //         </thead>
// //         <tbody>
// //           {items.map((it, i) => (
// //             <tr key={i}>
// //               <td className={td}>{i + 1}</td>
// //               <td className={td + ' font-semibold'}>{it.isReturn ? '[RETURN] ' : ''}{it.description || it.itemName || it.name || it.itemCode || '-'}</td>
// //               <td className={td}>{it.barcodeNo || it.barcode || '-'}</td>
// //               <td className={td + ' text-right'}>{qtyText(lineQty(it))}</td>
// //               <td className={td + ' text-center'}>{it.hsn || '-'}</td>
// //               <td className={td + ' text-right'}>{r2(it.gst)}%</td>
// //               <td className={td + ' text-right'}>{lineMoney(it.rsp)}</td>
// //               <td className={td + ' text-right'}>{r2(it.discountPct)}</td>
// //               <td className={td + ' text-right'}>{lineMoney(lineDisc(it))}</td>
// //               <td className={td + ' text-right'}>{lineMoney(lineNet(it))}</td>
// //             </tr>
// //           ))}
// //           {/* MRP, discount and net totals under their own headings */}
// //           <tr className="border-y border-dashed border-black font-bold">
// //             <td className={td} colSpan={6}>Totals &nbsp; Pc(s) {qtyText(t.pcs)} &nbsp; Mtr {qtyText(t.mtr)}</td>
// //             <td className={td + ' text-right'}>{lineMoney(t.mrpSum)}</td>
// //             <td className={td} />
// //             <td className={td + ' text-right'}>{lineMoney(t.discSum)}</td>
// //             <td className={td + ' text-right'}>{lineMoney(t.netSum)}</td>
// //           </tr>
// //         </tbody>
// //       </table>

// //       {/* ------------------------------- payment modes | tax figures -- */}
// //       <div className="mt-1.5 grid grid-cols-2 gap-x-8">
// //         <div>
// //           <div className="font-bold">Payment Mode:</div>
// //           {[...paidBy.entries()].map(([m, a]) => <Line key={m} label={m}>{t.ship?.enabled ? inr(a) : inr0(a)}</Line>)}
// //           {t.exchangeRefundAmount > 0 && <Line label="Exchange Refund Paid">{inr(t.exchangeRefundAmount)}</Line>}
// //           {changeReturn > 0 && <Line label="Refund">{t.ship?.enabled ? inr(changeReturn) : inr0(changeReturn)}</Line>}
// //           {Number(doc.sellDue || 0) > 0 && <Line label="Due">{t.ship?.enabled ? inr(doc.sellDue) : inr0(doc.sellDue)}</Line>}
// //         </div>
// //         <div>
// //           {t.ship?.enabled && t.ship.totalAmount > 0 ? (
// //             <>
// //               <Line label="Product Subtotal">{inr(t.netSum)}</Line>
// //               <Line label={`Shipment Taxable Value – ${t.ship.providerLabel}`}>{inr(t.ship.taxableAmount)}</Line>
// //               {t.ship.igst > 0 ? (
// //                 <Line label={`Shipment IGST ${r2(t.ship.gstRate)}%`}>{inr(t.ship.igst)}</Line>
// //               ) : t.ship.totalGst > 0 ? (
// //                 <>
// //                   <Line label={`Shipment CGST ${r2(t.ship.gstRate / 2)}%`}>{inr(t.ship.cgst)}</Line>
// //                   <Line label={`Shipment SGST ${r2(t.ship.gstRate / 2)}%`}>{inr(t.ship.sgst)}</Line>
// //                 </>
// //               ) : null}
// //               <Line label="Shipment GST">{inr(t.ship.totalGst)}</Line>
// //               <div className="font-semibold"><Line label="Total Shipment Charges">{inr(t.ship.totalAmount)}</Line></div>
// //             </>
// //           ) : (
// //             t.shipping > 0 && <Line label="Shipping">{inr(t.shipping)}</Line>
// //           )}
// //           <Line label="Taxable Val">{inr(t.taxable)}</Line>
// //           <Line label="CGST">{inr(t.cgst)}</Line>
// //           <Line label="SGST">{inr(t.sgst)}</Line>
// //           {t.igst > 0 && <Line label="IGST">{inr(t.igst)}</Line>}
// //           <Line label="Round Off">{inr(t.roundOff)}</Line>
// //           <div className="mt-0.5 flex justify-between gap-2 border-t border-black pt-0.5 font-bold" style={{ fontSize: '1.2em' }}>
// //             <span>Final Payable</span><span>{t.ship?.enabled || t.exchangeSettlementAmount != null ? inr(t.netAmount) : inr0(t.netAmount)}</span>
// //           </div>
// //         </div>
// //       </div>
// //       {loyaltyPointsEarned > 0 && (
// //         <div className="mt-1 font-bold" style={{ fontSize: '0.9em' }}>
// //           LOYALTY POINTS EARNED: {loyaltyPointsEarned}
// //         </div>
// //       )}

// //       {/* ---------------------------------------------- tax summary -- */}
// //       <Rule />
// //       <div className="text-center font-bold">TAX SUMMARY</div>
// //       <table className="mt-0.5 w-full border-collapse">
// //         <thead>
// //           <tr className="border-y border-black">
// //             <th className={th + ' text-left'} rowSpan={2}>HSN</th>
// //             <th className={th + ' text-right'} rowSpan={2}>Taxable Value</th>
// //             <th className={th + ' text-center'} colSpan={2}>CGST</th>
// //             <th className={th + ' text-center'} colSpan={2}>SGST</th>
// //             <th className={th + ' text-right'} rowSpan={2}>Total Tax</th>
// //           </tr>
// //           <tr className="border-b border-black">
// //             <th className={th + ' text-right'}>Rate</th>
// //             <th className={th + ' text-right'}>Amount</th>
// //             <th className={th + ' text-right'}>Rate</th>
// //             <th className={th + ' text-right'}>Amount</th>
// //           </tr>
// //         </thead>
// //         <tbody>
// //           {hsnRows.map((h) => (
// //             <tr key={h.hsn + h.rate}>
// //               <td className={td}>{h.hsn}</td>
// //               <td className={td + ' text-right'}>{inr(h.taxable)}</td>
// //               <td className={td + ' text-right'}>{h.igst > 0 ? '0%' : `${r2(h.rate / 2)}%`}</td>
// //               <td className={td + ' text-right'}>{inr(h.cgst)}</td>
// //               <td className={td + ' text-right'}>{h.igst > 0 ? `${r2(h.rate)}% (IGST)` : `${r2(h.rate / 2)}%`}</td>
// //               <td className={td + ' text-right'}>{inr(h.igst > 0 ? h.igst : h.sgst)}</td>
// //               <td className={td + ' text-right'}>{inr(h.tax)}</td>
// //             </tr>
// //           ))}
// //           <tr className="border-t border-black font-bold">
// //             <td className={td}>Totals</td>
// //             <td className={td + ' text-right'}>{inr(t.taxable)}</td>
// //             <td className={td} />
// //             <td className={td + ' text-right'}>{inr(t.cgst)}</td>
// //             <td className={td} />
// //             <td className={td + ' text-right'}>{inr(t.igst > 0 ? t.sgst + t.igst : t.sgst)}</td>
// //             <td className={td + ' text-right'}>{inr(t.taxSum)}</td>
// //           </tr>
// //         </tbody>
// //       </table>

// //       {/* ------------------------------------------------- footer -- */}
// //       <Rule />
// //       <div className="text-center font-bold">{THANK_YOU}</div>
// //       <div className="mt-1" style={{ breakInside: 'avoid' }}>
// //         <div className="font-bold">Terms &amp; Conditions:</div>
// //         {termLines.map((line, i) => <div key={i}>{line}</div>)}
// //       </div>
// //       {/* the bill's barcode, as on the receipt */}
// //       <div className="mt-2 flex justify-center">
// //         <BarcodeSvg value={doc.invoiceNo || ''} height={40} width={1.8} displayValue fontSize={13} className="block h-[16mm] w-[70mm]" />
// //       </div>
// //       <div className="mt-2 text-center font-bold" style={{ fontSize: '1.1em' }}>{FOOTER_NOTE}</div>
// //       {/* chosen footer template, added after everything (26-10-2026) */}
// //       <FooterTemplateBlock tpl={footerTpl} />
// //     </main>
// //   );
// // }

// // /* THE INVOICE FOOTER TEMPLATE (26-10-2026), from Masters -> POS Footer
// //    Templates. Sits after the last line of the bill, inside the same paper
// //    width, so nothing above it moves. Renders nothing when none is picked.

// //    ONE TEMPLATE, ALL LINKS (user, 26-10-2026): no Template 1 / 2 any more -
// //    every link the template has is shown, one clickable line each (screen
// //    and shared PDF; paper cannot be clicked), in the form's order. */
// // function FooterTemplateBlock({ tpl }) {
// //   if (!tpl) return null;
// //   const links = [
// //     [tpl.reviewUrl, tpl.reviewText || 'Review us on Google'],
// //     /* only the E-commerce Name as typed - no "Shop online:" prefix (user, 26-10-2026) */
// //     [tpl.ecommerceUrl, tpl.ecommerceName || tpl.ecommerceUrl],
// //     [tpl.instagramUrl, tpl.instagramText || 'Follow us on Instagram'],
// //     [tpl.communityUrl, tpl.communityText || 'Join our Community'],
// //   ].filter(([url]) => url);
// //   if (!links.length) return null;
// //   return (
// //     <div className="mt-2 border-t border-dashed border-black pt-2 text-center font-bold">
// //       {links.map(([url, text], i) => (
// //         <div key={i} className={i ? 'mt-1' : undefined}>
// //           <a href={url} target="_blank" rel="noopener noreferrer" className="text-black underline">{text}</a>
// //         </div>
// //       ))}
// //     </div>
// //   );
// // }






// 'use client';
// import { useEffect, useState } from 'react';
// import { createPortal } from 'react-dom';
// import { useParams, useRouter } from 'next/navigation';
// import Icon from '@/components/Icon';
// import BarcodeSvg from '@/components/BarcodeSvg';
// import { uomTypeOf } from '@/lib/barcodeUnits';
// import { shareWhatsApp, shareEmail, shareInstagram } from '@/lib/shareRoutes';
// import { round2 as r2, roundRupee } from '@/lib/posRounding';
// import { posLinePricing } from '@/lib/posPricing';
// import { posPayableWithShipment, resolveInvoiceShipping, SHIPMENT_SAC_CODE } from '@/lib/posShipping';
// /* the logo is read straight from bill-template/ at the project root - an
//    import, so Next bundles it; nothing is copied into public/ */
// import logoFile from '@/bill-template/posinvoice-temp.png';

// const LOGO = logoFile.src || logoFile;
// /* black-and-white logo for the Receipt 80mm (thermal) print only - the
//    colour logo came out as a black blob on the thermal printer
//    (user, 31-12-2026). A5 / A4 keep the colour LOGO above. */
// import logoThermalFile from '@/bill-template/posinvoice-temp-thermal.png';
// const LOGO_THERMAL = logoThermalFile.src || logoThermalFile;
// /* Woven Essence logo is NOT printed for Suvarna Fabrics (user, 18-12-2026);
//    every other company keeps it. Matched on the seller / business name. */
// const showLogoFor = (name) => !/suvarna/i.test(String(name || ''));
// /* the second logo, printed under the first (user, 19-10-2026) */
// /* second logo - not shown any more (user, 26-10-2026); uncomment with the
//    two <img src={LOGO2}> lines below to bring it back
// import logoFile2 from '@/bill-template/posinvoice-temp1.png';
// const LOGO2 = logoFile2.src || logoFile2; */
// const TAGLINE = 'TRADITION | FABRICS | TIMELESS YOU';
// const THANK_YOU = '!! Thank you for your purchase, YOU MAKE OUR DAY !!';
// const DEFAULT_TERMS = [
//   'No Guarantee on Color, slippage & shrinkage of fabric',
//   'No Return / Exchange / Refunds',
//   'Goods once sold cannot be taken back or exchanged',
//   'All prices are inclusive of GST',
//   'Subject to Bangalore Jurisdiction',
// ];
// const FOOTER_NOTE = 'TUESDAY HOLIDAY';
// /* the old Email button (Gmail with the invoice link) - hidden for now; the
//    direct-email button replaces it (user, 26-10-2026) */
// const SHOW_GMAIL_EMAIL = false;
// /* the old WhatsApp Web link button and the WhatsApp App (whatsapp://) button -
//    hidden; the WhatsApp button now sends the PDF directly to a typed number,
//    as on View POS (user, 27-10-2026) */
// const SHOW_WHATSAPP_WEB_LINK = false;
// const SHOW_WHATSAPP_APP = false;
// /* the direct WhatsApp (send the PDF to a typed number) button - hidden; a
//    Download PDF button sits in its place, as on View POS (user, 30-10-2026) */
// const SHOW_WHATSAPP_SEND = false;

// /* Indian grouping, two places - 18,485.00 */
// const inr = (v) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// /* whole rupees, Indian grouping - 18,485. Payment modes, MRP and Net Amt
//    print without paise (user, 12-10-2026); the tax figures keep inr() */
// const inr0 = (v) => roundRupee(v).toLocaleString('en-IN', { maximumFractionDigits: 0 });
// const lineMoney = (v) => Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
// const qtyText = (v) => String(r2(v));

// /* what a stored line is worth - netAmount is written on save, lineTotal is
//    the till's own figure, and rsp x qty less discount is the last resort */
// const lineQty = (item) => (item?.isReturn ? -1 : 1) * Math.abs(Number(item.qty || 0));
// const lineNet = (item) => {
//   const stored = Number(item.netAmount ?? item.lineTotal ?? NaN);
//   const val = Number.isFinite(stored) ? stored : posLinePricing(item).netAmount;
//   return item?.isReturn ? -Math.abs(val) : val;
// };
// const lineDisc = (item) => {
//   const { gross } = posLinePricing(item);
//   const discount = Math.max(0, r2(Math.abs(gross) - Math.abs(lineNet(item))));
//   return item.isReturn ? -discount : discount;
// };
// const lineTax = (item) => {
//   const rate = Number(item.gst || 0);
//   const net = lineNet(item);
//   return net - net / (1 + rate / 100);
// };
// const kindOf = (item) => {
//   const stored = String(item.uomType || '').trim().toUpperCase();
//   return stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(item.uom);
// };

// /* THREE PAPER SIZES (user, 13-10-2026): the 80 mm thermal receipt, and a
//    full-page tax invoice on A5 or A4. The sheet is drawn at the paper's own
//    width with the margin as padding, so the screen shows the page as it
//    prints. */
// const FORMATS = [
//   { k: 'receipt', label: 'Receipt 80mm' },
//   { k: 'a5', label: 'A5' },
//   { k: 'a4', label: 'A4' },
// ];
// const PAPER = {
//   a4: { name: 'A4', w: 210, h: 297, pad: 10, font: 11.5 },
//   a5: { name: 'A5', w: 148, h: 210, pad: 7, font: 9 },
// };
// const FORMAT_KEY = 'posPrintFormat';

// /* Writes the @page rule for the chosen paper into a style tag of its own.
//    Receipt: `80mm x <receipt height>mm` - the receipt is 80mm wide on screen
//    too, so its on-screen height is its printed height; a few mm spare
//    absorb font rounding. A5 / A4: the named sheet, portrait, no margin (the
//    sheet carries its own). */
// function setPageSize(format) {
//   let size;
//   if (PAPER[format]) {
//     size = PAPER[format].name + ' portrait';
//   } else {
//     /* the ON-SCREEN copy - the print copy is display:none until printing */
//     const el = document.querySelector('.pos-screen .pos-receipt');
//     if (!el) return;
//     size = '80mm ' + (Math.ceil((el.scrollHeight * 25.4) / 96) + 8) + 'mm';
//   }
//   let tag = document.getElementById('pos-receipt-page');
//   if (!tag) {
//     tag = document.createElement('style');
//     tag.id = 'pos-receipt-page';
//     document.head.appendChild(tag);
//   }
//   tag.textContent = '@media print { @page { size: ' + size + '; margin: 0; } }';
// }

// export default function PrintPosPage() {
//   const { id } = useParams();
//   const router = useRouter();
//   const [doc, setDoc] = useState(null);
//   const [loadError, setLoadError] = useState('');
//   /* the paper last printed on, per PC - a counter with a thermal printer and
//      a back office with an A4 one each keep their own */
//   const [format, setFormat] = useState('receipt');
//   /* document.body exists only in the browser - the print copy is portalled
//      there once mounted */
//   const [mounted, setMounted] = useState(false);
//   useEffect(() => { setMounted(true); }, []);
//   /* what the last share button did, for one line of feedback */
//   const [shareNote, setShareNote] = useState(null);   // { error } | { notice }
//   /* the direct Email box - the customer's address, and whether it is sending (26-10-2026) */
//   const [emailBox, setEmailBox] = useState(null);     // { to, error } | null
//   const [emailSending, setEmailSending] = useState(false);
//   /* the direct WhatsApp box - customer's mobile, and whether it is sending (27-10-2026) */
//   const [waBox, setWaBox] = useState(null);           // { to, error } | null
//   const [waSending, setWaSending] = useState(false);
//   /* the Download PDF button is working (30-10-2026) */
//   const [downloading, setDownloading] = useState(false);
//   /* the last WhatsApp-app link, for an "open it" fallback link (26-10-2026) */
//   const [waAppUrl, setWaAppUrl] = useState('');
//   useEffect(() => {
//     try {
//       const saved = window.localStorage.getItem(FORMAT_KEY);
//       if (FORMATS.some((f) => f.k === saved)) setFormat(saved);
//     } catch { /* storage blocked - stay on the receipt */ }
//   }, []);
//   const pickFormat = (k) => {
//     setFormat(k);
//     try { window.localStorage.setItem(FORMAT_KEY, k); } catch { /* not remembered, still used */ }
//   };
//   useEffect(() => {
//     let off = false;
//     setLoadError('');
//     fetch('/api/sell-pos/' + id, { cache: 'no-store' })
//       .then(async (r) => {
//         const d = await r.json().catch(() => ({}));
//         if (off) return;
//         if (!r.ok || !d.doc) {
//           setLoadError(d?.error || (r.status === 404 ? 'POS invoice not found.' : 'Unable to load POS invoice.'));
//           setDoc(null);
//           return;
//         }
//         setDoc(d.doc);
//       })
//       .catch(() => { if (!off) setLoadError('Unable to load POS invoice.'); });
//     return () => { off = true; };
//   }, [id]);

//   /* FOOTER TEMPLATE (user, 26-10-2026): the bill's company's Active templates
//      from Masters -> POS Footer Templates; the one picked is remembered on
//      this PC per company, like the paper size. Nothing picked = no footer,
//      the bill exactly as before. */
//   const [footerTemplates, setFooterTemplates] = useState([]);
//   const [footerPick, setFooterPick] = useState('');
//   const billBusiness = doc ? String((doc.businessId && doc.businessId._id) || doc.businessId || '') : '';
//   const footerKey = 'posFooterTemplate:' + billBusiness;
//   useEffect(() => {
//     if (!billBusiness) return undefined;
//     let off = false;
//     try { setFooterPick(window.localStorage.getItem(footerKey) || ''); } catch { /* not remembered */ }
//     fetch('/api/pos-footer-template?active=1&perPage=200&business=' + billBusiness, { cache: 'no-store' })
//       .then((r) => r.json())
//       .then((d) => { if (!off) setFooterTemplates(d.rows || []); })
//       .catch(() => { if (!off) setFooterTemplates([]); });
//     return () => { off = true; };
//   }, [billBusiness, footerKey]);
//   const pickFooter = (v) => {
//     setFooterPick(v);
//     try { window.localStorage.setItem(footerKey, v); } catch { /* not remembered, still used */ }
//   };
//   const footerTpl = footerTemplates.find((t) => t._id === footerPick) || null;

//   /* A4 ONLY: the items' photos at the top right of the bill, picked With /
//      Without image and remembered on this computer (user, 30-10-2026). The
//      80mm receipt and A5 never show them. */
//   const [a4Images, setA4Images] = useState('with');
//   useEffect(() => {
//     try { const v = window.localStorage.getItem('posA4Images'); if (v === 'with' || v === 'without') setA4Images(v); } catch { /* default */ }
//   }, []);
//   const pickA4Images = (v) => {
//     setA4Images(v);
//     try { window.localStorage.setItem('posA4Images', v); } catch { /* not remembered, still used */ }
//   };

//   /* ONE PAGE, AS LONG AS THE RECEIPT (user, 12-10-2026 - it printed on two).
//      `@page { size: 80mm auto }` is not valid CSS - the browser dropped it and
//      fell back to the printer's own sheet (A4, landscape), so the receipt
//      broke across pages. The page is now sized to the receipt's MEASURED
//      height right before every print - the button, Ctrl+P, the browser
//      menu all fire beforeprint. */
//   useEffect(() => {
//     if (!doc) return undefined;
//     const size = () => setPageSize(format);
//     window.addEventListener('beforeprint', size);
//     return () => window.removeEventListener('beforeprint', size);
//   }, [doc, format]);

//   if (loadError) {
//     return (
//       <div className="p-6 space-y-3">
//         <div className="text-sm font-medium text-danger">{loadError}</div>
//         <button type="button" className="btn" onClick={() => router.back()}>Back</button>
//       </div>
//     );
//   }
//   if (!doc) return <div className="p-6">Loading invoice...</div>;

//   const items = doc.items || [];
//   const seller = doc.seller || {};
//   const when = new Date(doc.createdAt || doc.date || Date.now());
//   const billDate = doc.date ? new Date(doc.date) : when;

//   /* ---- totals -------------------------------------------------------- */
//   const netSum = r2(items.reduce((a, it) => a + lineNet(it), 0));
//   /* Totals line (user, 12-10-2026): MRP x qty over the lines, and what the
//      discounts took off it - MRP total less Net Amt, never negative */
//   const mrpSum = r2(items.reduce((a, it) => a + (it.isReturn ? -1 : 1) * posLinePricing(it).gross, 0));
//   const discSum = r2(Math.max(0, mrpSum - netSum));
//   const productTaxSum = r2(items.reduce((a, it) => a + lineTax(it), 0));
//   const productTaxable = r2(netSum - productTaxSum);
//   const ship = resolveInvoiceShipping(doc);
//   const shipping = ship.totalAmount;
//   const taxable = ship.enabled ? r2(productTaxable + ship.taxableAmount) : productTaxable;
//   const taxSum = ship.enabled ? r2(productTaxSum + ship.totalGst) : productTaxSum;
//   const productCgst = r2(productTaxSum / 2);
//   const productSgst = r2(productTaxSum - productCgst);
//   const cgst = ship.enabled ? r2(productCgst + ship.cgst) : productCgst;
//   const sgst = ship.enabled ? r2(productSgst + ship.sgst) : productSgst;
//   const igst = ship.enabled ? r2(ship.igst) : 0;
//   const netAmount = doc.totalAmount != null ? r2(doc.totalAmount) : posPayableWithShipment(netSum, shipping, ship);

//   /* THE SHARE MESSAGE - built exactly as on the View POS screen
//      (components/PosInvoiceView.jsx). Whole rupees, as on the till. */
//   const shareRupees = (v) => 'Rs ' + roundRupee(v);
//   const shareChange = Math.max(0, r2(Number(doc.paid || 0) - Math.max(0, doc.exchangeSettlementAmount ?? netAmount)));
//   const shareLines = [
//     'Invoice No: ' + (doc.invoiceNo || '-'),
//     'Date: ' + (doc.date ? new Date(doc.date).toLocaleDateString('en-GB') : '-'),
//     'Customer: ' + (doc.customerName || 'Walk-in Customer'),
//     '',
//     'Items:',
//     ...items.map((item, i) => (i + 1) + '. '
//       + (item.isReturn ? '[RETURN] ' : '')
//       + (item.description || item.itemName || item.name || item.itemCode || 'Item')
//       + ' x ' + lineQty(item) + ' = ' + shareRupees(lineNet(item))),
//     '',
//     'Total: ' + shareRupees(doc.totalAmount),
//     'Paid: ' + shareRupees(doc.paid),
//     ...(shareChange > 0 ? ['Cash Return: ' + shareRupees(shareChange)] : []),
//     ...(Number(doc.sellDue || 0) > 0 ? ['Balance Due: ' + shareRupees(doc.sellDue)] : []),
//     '',
//     /* fixed wording (user, 22-10-2026) */
//     'Thank you for shopping with wovenessence by TEMPLE FABRICS.',
//   ];
//   const shareSubject = 'Invoice ' + (doc.invoiceNo || '') + ' - ' + (doc.businessName || '');
//   const shareMessage = [shareSubject, '', ...shareLines].join('\n');

//   /* SHARE AS PDF (user, 22-10-2026). The invoice on screen - in the paper
//      size picked above - is turned into a PDF in the browser (html2pdf.js,
//      as on the GRC screen) and handed to the device's share menu, which on
//      a phone or Windows lists WhatsApp, Mail, Instagram and the rest with
//      the PDF attached. A browser that cannot share files gets the PDF
//      downloaded and the chosen app opened, to attach it from Downloads -
//      WhatsApp / mail links cannot carry a file themselves. */
//   const pdfName = 'Invoice_' + String(doc.invoiceNo || id).replace(/[^\w-]+/g, '_') + '.pdf';
//   async function invoicePdfBlob() {
//     const html2pdf = (await import('html2pdf.js')).default;
//     const element = document.querySelector('.pos-screen > *');
//     if (!element) throw new Error('Invoice not found on the page');
//     /* one page exactly the size of the invoice as drawn */
//     const pxToMm = (px) => (px * 25.4) / 96;
//     const wMm = pxToMm(element.offsetWidth);
//     const hMm = pxToMm(element.scrollHeight) + 2;
//     return html2pdf().set({
//       margin: 0,
//       filename: pdfName,
//       image: { type: 'jpeg', quality: 0.98 },
//       html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
//       /* keep the footer template's Google review link clickable in the PDF (26-10-2026) */
//       enableLinks: true,
//       jsPDF: { unit: 'mm', format: [wMm, hMm], orientation: hMm >= wMm ? 'portrait' : 'landscape' },
//     }).from(element).outputPdf('blob');
//   }
//   /* DOWNLOAD (user, 30-10-2026): the invoice in the size picked above, saved
//      as Invoice_<no>.pdf - the same PDF the email sends */
//   async function downloadInvoicePdf() {
//     if (downloading) return;
//     setDownloading(true);
//     setShareNote(null);
//     try {
//       const blob = await invoicePdfBlob();
//       const url = URL.createObjectURL(blob);
//       const a = document.createElement('a');
//       a.href = url; a.download = pdfName; document.body.appendChild(a); a.click(); a.remove();
//       setTimeout(() => URL.revokeObjectURL(url), 10000);
//     } catch (e) {
//       setShareNote({ error: 'Could not make the PDF. Use Print Invoice and save as PDF instead.' });
//     } finally {
//       setDownloading(false);
//     }
//   }
//   /* DIRECT EMAIL WITH THE PDF ATTACHED (user, 26-10-2026): the PDF is built
//      here, exactly as for WhatsApp, and app/api/invoice-email sends it from
//      the shop's Gmail account in .env - no mail window opens. */
//   async function sendInvoiceEmail() {
//     const to = String(emailBox?.to || '').trim();
//     if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { setEmailBox((b) => ({ ...b, error: 'Enter a valid email address.' })); return; }
//     setEmailSending(true);
//     setEmailBox((b) => ({ ...b, error: '' }));
//     try {
//       const blob = await invoicePdfBlob();
//       const form = new FormData();
//       form.append('to', to);
//       form.append('invoiceId', String(doc._id || id));
//       form.append('file', new File([blob], pdfName, { type: 'application/pdf' }));
//       const r = await fetch('/api/invoice-email', { method: 'POST', body: form });
//       const d = await r.json().catch(() => ({}));
//       if (!r.ok) throw new Error(d.error || 'Could not send the email.');
//       setEmailBox(null);
//       setShareNote({ notice: 'Invoice emailed to ' + to + ' with the PDF attached.' + (d.savedToCustomer ? ' Email saved on the customer.' : '') });
//       if (d.savedToCustomer) setDoc((x) => (x && !x.customerEmail ? { ...x, customerEmail: to } : x));
//     } catch (e) {
//       setEmailBox((b) => (b ? { ...b, error: (e && e.message) || 'Could not send the email.' } : b));
//     } finally {
//       setEmailSending(false);
//     }
//   }

//   /* DIRECT WHATSAPP WITH THE PDF (user, 27-10-2026): the box takes the
//      customer's mobile and app/api/invoice-whatsapp sends the PDF from the
//      shop's WhatsApp Business number (Cloud API, settings in .env) - same as
//      View POS (components/PosInvoiceView.jsx) */
//   async function sendInvoiceWhatsApp() {
//     const raw = String(waBox?.to || '').trim();
//     const digits = raw.replace(/\D/g, '');
//     if (digits.length < 10 || digits.length > 15) { setWaBox((b) => ({ ...b, error: 'Enter a valid mobile number.' })); return; }
//     setWaSending(true);
//     setWaBox((b) => ({ ...b, error: '' }));
//     try {
//       const blob = await invoicePdfBlob();
//       const form = new FormData();
//       form.append('to', raw);
//       form.append('invoiceId', String(doc._id || id));
//       form.append('file', new File([blob], pdfName, { type: 'application/pdf' }));
//       const r = await fetch('/api/invoice-whatsapp', { method: 'POST', body: form });
//       const d = await r.json().catch(() => ({}));
//       if (!r.ok) throw new Error(d.error || 'Could not send on WhatsApp.');
//       setWaBox(null);
//       setShareNote({ notice: 'Invoice PDF sent on WhatsApp to ' + (d.to || raw) + '.' });
//     } catch (e) {
//       setWaBox((b) => (b ? { ...b, error: (e && e.message) || 'Could not send on WhatsApp.' } : b));
//     } finally {
//       setWaSending(false);
//     }
//   }

//   async function sharePdf(target) {
//     const isPhone = /Android|iPhone|iPad/i.test(navigator.userAgent || '');
//     setWaAppUrl('');
//     /* WHATSAPP / EMAIL SEND A DOWNLOAD LINK (user, 22-10-2026): WhatsApp
//        Web cannot be handed a file by a website, so the PDF is stored on the
//        server (app/api/invoice-share) and the message carries a link the
//        customer taps to open it. The WhatsApp tab is opened at once, inside
//        the click, so the pop-up blocker lets it through, and pointed at
//        WhatsApp once the link is ready. */
//     let waWin = null;
//     /* Email on a computer opens Gmail in the browser the same way (user,
//        23-10-2026) - mailto: does nothing on a PC with no mail app. A phone
//        keeps mailto:, which opens its mail app. */
//     if (target === 'whatsapp' || (target === 'email' && !isPhone)) {
//       waWin = window.open('about:blank', '_blank');
//       if (!waWin) { setShareNote({ error: 'The browser blocked the ' + (target === 'email' ? 'Gmail' : 'WhatsApp') + ' window. Allow pop-ups for this site and try again.' }); return; }
//     }
//     setShareNote({ notice: 'Preparing the PDF...' });
//     let blob;
//     try {
//       blob = await invoicePdfBlob();
//     } catch {
//       if (waWin) waWin.close();
//       setShareNote({ error: 'Could not make the PDF. Use Print Invoice and save as PDF instead.' });
//       return;
//     }
//     const file = new File([blob], pdfName, { type: 'application/pdf' });
//     if (target === 'whatsapp' || target === 'email' || target === 'whatsapp-app') {
//       let link = '';
//       try {
//         setShareNote({ notice: 'Creating the invoice link...' });
//         const form = new FormData();
//         form.append('invoiceId', String(doc._id || id));
//         form.append('file', file);
//         const r = await fetch('/api/invoice-share', { method: 'POST', body: form });
//         const d = await r.json();
//         if (!r.ok || !d.path) throw new Error(d.error || 'Could not create the invoice link.');
//         link = window.location.origin + d.path;
//       } catch (e) {
//         if (waWin) waWin.close();
//         setShareNote({ error: (e && e.message) || 'Could not create the invoice link.' });
//         return;
//       }
//       const text = shareSubject + '\n'
//         + 'Amount: Rs ' + roundRupee(doc.totalAmount || 0) + '\n\n'
//         + 'Download your invoice: ' + link + '\n\n'
//         + 'Thank you for shopping with wovenessence by TEMPLE FABRICS.';
//       if (target === 'whatsapp-app') {
//         /* WHATSAPP APP (user, 26-10-2026): whatsapp:// opens the installed
//            WhatsApp app (WhatsApp for Windows / the phone app) with the
//            message; nothing opens if the app is not installed. If the
//            browser holds the launch back (it can, once the click is a few
//            seconds old), the note below carries a link to open it by hand. */
//         const appUrl = 'whatsapp://send?text=' + encodeURIComponent(text);
//         setWaAppUrl(appUrl);
//         window.location.href = appUrl;
//         setShareNote({ notice: 'WhatsApp app opened with the invoice link - pick the person and send. Nothing opened? Use the link below, or install WhatsApp for Windows.' });
//       } else if (target === 'whatsapp') {
//         try { waWin.opener = null; } catch { /* ignore */ }
//         waWin.location.href = (isPhone ? 'https://wa.me/?text=' : 'https://web.whatsapp.com/send?text=') + encodeURIComponent(text);
//         setShareNote({ notice: 'WhatsApp opened with the invoice link - pick the person and send.' });
//       } else if (waWin) {
//         /* Gmail compose, subject and body filled in - type the customer's email and send */
//         try { waWin.opener = null; } catch { /* ignore */ }
//         waWin.location.href = 'https://mail.google.com/mail/?view=cm&fs=1&su=' + encodeURIComponent(shareSubject)
//           + '&body=' + encodeURIComponent(text);
//         setShareNote({ notice: 'Gmail opened with the invoice link - enter the customer\'s email and send.' });
//       } else {
//         setShareNote(shareEmail(shareSubject, text));
//       }
//       return;
//     }
//     try {
//       if (navigator.canShare && navigator.canShare({ files: [file] })) {
//         await navigator.share({ files: [file], title: shareSubject, text: shareSubject });
//         setShareNote({ notice: 'Invoice PDF shared.' });
//         return;
//       }
//     } catch (e) {
//       if (e && e.name === 'AbortError') { setShareNote(null); return; }   // share menu closed
//       /* anything else (e.g. the click is too old to share from) - fall through to download */
//     }
//     /* fallback: download, then open the chosen app */
//     const url = URL.createObjectURL(blob);
//     const a = document.createElement('a');
//     a.href = url; a.download = pdfName; document.body.appendChild(a); a.click(); a.remove();
//     setTimeout(() => URL.revokeObjectURL(url), 60000);
//     const attach = 'PDF downloaded as ' + pdfName + ' - attach it from your Downloads folder.';
//     const note = target === 'whatsapp' ? shareWhatsApp(shareSubject + ' - invoice PDF attached.')
//       : target === 'email' ? shareEmail(shareSubject, 'Please find the invoice ' + (doc.invoiceNo || '') + ' attached.')
//         : await shareInstagram(shareSubject, shareSubject);
//     setShareNote(note && note.error ? note : { notice: attach });
//   }
//   /* the whole-rupee correction between the lines and what was charged */
//   const roundOff = r2(netAmount - shipping - netSum);
//   const pcs = r2(items.filter((it) => kindOf(it) === 'PC').reduce((a, it) => a + lineQty(it), 0));
//   const mtr = r2(items.filter((it) => kindOf(it) === 'MTR').reduce((a, it) => a + lineQty(it), 0));
//   const changeReturn = Math.max(0, Number(doc.paid || 0) - Math.max(0, doc.exchangeSettlementAmount ?? netAmount));
//   const loyaltyPointsEarned = Number.isFinite(Number(doc.loyaltyPointsEarned))
//     ? Number(doc.loyaltyPointsEarned)
//     : 0;

//   /* payment modes, one line per method that took money */
//   const paidBy = new Map();
//   (doc.payments || []).filter((p) => Number(p.amount || 0) > 0).forEach((p) => {
//     const m = String(p.method || 'Other').trim() || 'Other';
//     paidBy.set(m, (paidBy.get(m) || 0) + Number(p.amount || 0));
//   });
//   if (!paidBy.size && Number(doc.paid || 0) > 0) paidBy.set(doc.billingType || 'Cash', Number(doc.paid));

//   /* TAX SUMMARY - one row per HSN, CGST and SGST (plus optional shipment SAC 9965) */
//   const byHsn = new Map();
//   items.forEach((it) => {
//     const key = (it.hsn || '-') + '|' + Number(it.gst || 0);
//     const row = byHsn.get(key) || { hsn: it.hsn || '-', rate: Number(it.gst || 0), taxable: 0, tax: 0, cgst: 0, sgst: 0, igst: 0 };
//     const t = lineTax(it);
//     row.taxable += lineNet(it) - t;
//     row.tax += t;
//     row.cgst += t / 2;
//     row.sgst += t - t / 2;
//     byHsn.set(key, row);
//   });
//   if (ship.enabled && ship.totalAmount > 0) {
//     byHsn.set(`${SHIPMENT_SAC_CODE}|${ship.gstRate}|ship`, {
//       hsn: `${SHIPMENT_SAC_CODE} (Ship)`,
//       rate: ship.gstRate,
//       taxable: ship.taxableAmount,
//       tax: ship.totalGst,
//       cgst: ship.cgst,
//       sgst: ship.sgst,
//       igst: ship.igst,
//     });
//   }
//   const hsnRows = [...byHsn.values()];

//   const terms = String(seller.terms || '').split(/\r?\n/).map((t) => t.trim()).filter(Boolean);
//   const termLines = terms.length ? terms : DEFAULT_TERMS;
//   const address = [seller.addressLine1, seller.addressLine2, seller.landmark].filter(Boolean).join(', ');
//   const place = [seller.city, seller.zipCode].filter(Boolean).join(' - ');
//   const phones = [seller.mobile, seller.alternate].filter(Boolean);

//   const Rule = () => <div className="my-1 border-t border-dashed border-black" />;

//   const paper = PAPER[format];

//   return (
//     <div className="flex flex-col items-center py-4">
//       {/* screen-only controls - paper size on the left, print / close right */}
//       <div
//         className="no-print mb-3 flex flex-wrap items-center justify-between gap-2"
//         style={{ width: paper ? paper.w + 'mm' : '80mm', maxWidth: '100%' }}
//       >
//         <div className="inline-flex overflow-hidden rounded border border-line" role="group" aria-label="Paper size">
//           {FORMATS.map((f) => (
//             <button
//               key={f.k}
//               type="button"
//               aria-pressed={format === f.k}
//               className={'px-2.5 py-1 text-[12px] font-semibold ' + (format === f.k ? 'bg-brand text-white' : 'bg-white text-inkmuted hover:bg-[#f3f4f6]')}
//               onClick={() => pickFormat(f.k)}
//             >
//               {f.label}
//             </button>
//           ))}
//         </div>
//         {/* footer template picker (26-10-2026) - screen only */}
//         <select
//           className="rounded border border-line bg-white px-2 py-1 text-[12px]"
//           title="Invoice footer"
//           aria-label="Invoice footer"
//           value={footerTpl ? footerPick : ''}
//           onChange={(e) => pickFooter(e.target.value)}
//         >
//           <option value="">No footer</option>
//           {footerTemplates.map((t) => <option key={t._id} value={t._id}>{t.templateName || 'Footer'}</option>)}
//         </select>
//         {/* With / Without image - A4 only (30-10-2026) - screen only */}
//         {format === 'a4' && (
//           <select
//             className="rounded border border-line bg-white px-2 py-1 text-[12px]"
//             title="Item photos on the A4 bill"
//             aria-label="Item photos on the A4 bill"
//             value={a4Images}
//             onChange={(e) => pickA4Images(e.target.value)}
//           >
//             <option value="with">With image</option>
//             <option value="without">Without image</option>
//           </select>
//         )}
//         <div className="flex gap-2">
//           {/* SHARE (user, 21-10-2026) - the same three buttons and the same
//               message as the View POS screen (components/PosInvoiceView.jsx);
//               screen-only, the printed bill is unchanged */}
//           {/* the WhatsApp Web link button - HIDDEN (user, 27-10-2026);
//               set SHOW_WHATSAPP_WEB_LINK to true to bring it back */}
//           {SHOW_WHATSAPP_WEB_LINK && <button type="button" title="Share on WhatsApp Web" aria-label="Share on WhatsApp Web" className="flex h-9 w-9 items-center justify-center rounded bg-[#25D366] text-white hover:bg-[#1da851]" onClick={() => sharePdf('whatsapp')}><Icon name="whatsapp" size={18} /></button>}
//           {/* DIRECT WHATSAPP (27-10-2026): type the customer's mobile, the PDF is sent from the shop's WhatsApp number */}
//           {SHOW_WHATSAPP_SEND && <button type="button" title="Send the invoice PDF on WhatsApp" aria-label="Send the invoice PDF on WhatsApp" className="flex h-9 w-9 items-center justify-center rounded bg-[#25D366] text-white hover:bg-[#1da851]" onClick={() => { setShareNote(null); setWaBox({ to: doc.customerContact || '', error: '' }); }}><Icon name="whatsapp" size={18} /></button>}
//           {/* DOWNLOAD (30-10-2026): the invoice in the picked size, saved as a PDF */}
//           <button type="button" title="Download the invoice PDF" aria-label="Download the invoice PDF" disabled={downloading} className="flex h-9 w-9 items-center justify-center rounded bg-[#0d9488] text-white hover:bg-[#0b7c72] disabled:opacity-60" onClick={downloadInvoicePdf}>{downloading ? <span className="spin" /> : <Icon name="download" size={18} />}</button>
//           {/* WHATSAPP APP (26-10-2026): the same link message, opened in the installed WhatsApp app.
//               HIDDEN (user, 27-10-2026); set SHOW_WHATSAPP_APP to true to bring it back */}
//           {SHOW_WHATSAPP_APP && <button type="button" title="Share on WhatsApp App" aria-label="Share on WhatsApp App" className="flex h-9 items-center justify-center gap-1 rounded bg-[#128C7E] px-2 text-[11px] font-bold text-white hover:bg-[#0e6f64]" onClick={() => sharePdf('whatsapp-app')}><Icon name="whatsapp" size={16} /> App</button>}
//           {/* Instagram button removed (user, 22-10-2026) */}
//           {/* the Gmail-with-link Email button - HIDDEN for now (user, 26-10-2026);
//               set SHOW_GMAIL_EMAIL to true to bring it back */}
//           {SHOW_GMAIL_EMAIL && <button type="button" title="Share by Email" aria-label="Share by Email" className="flex h-9 w-9 items-center justify-center rounded bg-brand text-white hover:opacity-90" onClick={() => sharePdf('email')}><Icon name="mail" size={18} /></button>}
//           {/* DIRECT EMAIL (26-10-2026): type the customer's address, the PDF is sent from the shop's account */}
//           <button type="button" title="Email the invoice PDF" aria-label="Email the invoice PDF" className="flex h-9 w-9 items-center justify-center rounded bg-brand text-white hover:opacity-90" onClick={() => { setShareNote(null); setEmailBox({ to: doc.customerEmail || '', error: '' }); }}><Icon name="mail" size={18} /></button>
//           <button type="button" className="btn" onClick={() => { setPageSize(format); window.print(); }}><Icon name="printer" size={14} /> Print Invoice</button>
//           <button type="button" className="btn border-danger bg-danger text-white hover:border-[#9f1d17] hover:bg-[#9f1d17]" title="Close" aria-label="Close" onClick={() => {
//             /* Close goes back to the POS billing screen for this bill's
//                business / location / year (user, 21-10-2026) */
//             const idOf = (v) => String((v && v._id) || v || '');
//             const q = new URLSearchParams({ business: idOf(doc.businessId), location: idOf(doc.locationId), finYear: doc.finYear || '' });
//             // router.push('/admin/pos/add?' + q.toString());
//             /* a bill made on the NEW layout (?from=new) goes back to the NEW
//                layout; everything else to the old one as before (user, 31-12-2026) */
//             let fromNew = false;
//             try { fromNew = new URLSearchParams(window.location.search).get('from') === 'new'; } catch { /* old layout */ }
//             router.push((fromNew ? '/admin/pos/new?' : '/admin/pos/add?') + q.toString());
//           }}><Icon name="x" size={16} /></button>
//         </div>
//         {shareNote && (shareNote.error || shareNote.notice) && (
//           <div className={'w-full text-right text-[11px] ' + (shareNote.error ? 'text-danger' : 'text-inkmuted')}>
//             {shareNote.error || shareNote.notice}
//           </div>
//         )}
//         {/* by-hand fallback when the browser did not launch the WhatsApp app */}
//         {waAppUrl && (
//           <div className="w-full text-right text-[11px]">
//             <a href={waAppUrl} className="font-semibold text-brand underline">Open WhatsApp app</a>
//           </div>
//         )}
//       </div>

//       {/* DIRECT WHATSAPP BOX (27-10-2026) - screen only, never printed */}
//       {waBox && (
//         <div className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!waSending) setWaBox(null); }}>
//           <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
//             <div className="mb-1 text-[15px] font-bold">Send invoice {doc.invoiceNo || ''} on WhatsApp</div>
//             <div className="mb-3 text-[12px] text-inkmuted">The invoice PDF is sent straight to this WhatsApp number.</div>
//             <label className="f-label">Customer mobile number</label>
//             <input
//               type="tel"
//               className="f-input w-full"
//               placeholder="9876543210"
//               autoFocus
//               value={waBox.to}
//               disabled={waSending}
//               onChange={(e) => setWaBox((b) => ({ ...b, to: e.target.value, error: '' }))}
//               onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendInvoiceWhatsApp(); } }}
//             />
//             <div className="mt-1 text-[11px] text-inkmuted">10-digit number, or with country code (91 is added automatically).</div>
//             {waBox.error && <div className="f-err mt-1">{waBox.error}</div>}
//             <div className="mt-4 flex justify-end gap-2">
//               <button type="button" className="btn" disabled={waSending} onClick={() => setWaBox(null)}>Cancel</button>
//               <button type="button" className="btn btn-primary" disabled={waSending} onClick={sendInvoiceWhatsApp}>
//                 {waSending ? 'Sending...' : <><Icon name="whatsapp" size={14} /> Send</>}
//               </button>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* DIRECT EMAIL BOX (26-10-2026) - screen only, never printed */}
//       {emailBox && (
//         <div className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!emailSending) setEmailBox(null); }}>
//           <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
//             <div className="mb-1 text-[15px] font-bold">Email invoice {doc.invoiceNo || ''}</div>
//             <div className="mb-3 text-[12px] text-inkmuted">The invoice PDF is sent straight to this address as an attachment.</div>
//             <label className="f-label">Customer email</label>
//             <input
//               type="email"
//               className="f-input w-full"
//               placeholder="customer@example.com"
//               autoFocus
//               value={emailBox.to}
//               disabled={emailSending}
//               onChange={(e) => setEmailBox((b) => ({ ...b, to: e.target.value, error: '' }))}
//               onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendInvoiceEmail(); } }}
//             />
//             {emailBox.error && <div className="f-err mt-1">{emailBox.error}</div>}
//             <div className="mt-4 flex justify-end gap-2">
//               <button type="button" className="btn" disabled={emailSending} onClick={() => setEmailBox(null)}>Cancel</button>
//               <button type="button" className="btn btn-primary" disabled={emailSending} onClick={sendInvoiceEmail}>
//                 {emailSending ? 'Sending...' : <><Icon name="mail" size={14} /> Send</>}
//               </button>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* PRINTING (user, 15-10-2026 - it printed blank). globals.css hides
//           `body > *:not(.print-doc)` at print time, which removes the whole
//           app shell - and this invoice with it, since it sits inside the
//           shell. That rule is a teammate's and other print screens rely on
//           it, so it is not touched. Instead the document is rendered twice:
//           on screen inside the page (.pos-screen, never printed), and as a
//           print-only copy portalled straight under <body> as
//           `.print-doc.pos-print-copy`, which that rule keeps. */}
//       {(() => {
//         const docEl = paper ? (
//         <SheetInvoice
//           paper={paper}
//           doc={doc}
//           seller={seller}
//           items={items}
//           when={when}
//           billDate={billDate}
//           address={address}
//           place={place}
//           phones={phones}
//           termLines={termLines}
//           footerTpl={footerTpl}
//           showImages={format === 'a4' && a4Images === 'with'}
//           paidBy={paidBy}
//           changeReturn={changeReturn}
//           totals={{ netSum, mrpSum, discSum, taxSum, taxable, cgst, sgst, igst, shipping, ship, netAmount, roundOff, pcs, mtr,
//             exchangeSettlementAmount: doc.exchangeSettlementAmount, exchangeRefundAmount: doc.exchangeRefundAmount }}
//           hsnRows={hsnRows}
//         />
//         ) : (
//       <main className="pos-receipt w-[80mm] bg-white px-2 py-3 text-[10.5px] leading-snug text-black shadow print:shadow-none">
//         {/* ------------------------------------------------ letterhead -- */}
//         <div className="text-center">
//           {/* {showLogoFor(seller.name || doc.businessName) && <img src={LOGO} alt={seller.name || 'Logo'} className="mx-auto mb-1 w-[62mm]" />} */}
//           {/* eslint-disable-next-line @next/next/no-img-element */}
//           {showLogoFor(seller.name || doc.businessName) && <img src={LOGO_THERMAL} alt={seller.name || 'Logo'} className="mx-auto mb-1 w-[62mm]" />}
//           {/* second logo (posinvoice-temp1.png) removed (user, 26-10-2026):
//               <img src={LOGO2} alt="" className="mx-auto mb-1 w-[50mm]" /> */}
//           <div className="text-[8.5px] tracking-[0.15em]">{TAGLINE}</div>
//           <div className="mt-1 text-[12px] font-bold">{seller.name || doc.businessName}</div>
//           {address && <div>{address}</div>}
//           {place && <div>{place}</div>}
//           {phones.length > 0 && <div>Ph: {phones.join(' / ')}</div>}
//           {seller.gstin && <div className="font-bold">GSTIN: {seller.gstin}</div>}
//           <div className="mt-1 text-[14px] font-bold">GST Invoice</div>
//         </div>

//         {/* ------------------------------------------- bill particulars -- */}
//         <div className="mt-1 grid grid-cols-2 gap-x-2">
//           <div>SP: {doc.salesPersonName || '-'}</div>
//           <div className="text-right">Inv #: <b>{doc.invoiceNo || '-'}</b></div>
//           <div>Counter: {doc.counterName || '-'}</div>
//           <div className="text-right">Date: {billDate.toLocaleDateString('en-GB')}</div>
//           <div />
//           <div className="text-right">Time: {when.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
//         </div>
//         <div className="mt-1">
//           <div>Customer: {doc.customerName || 'Walk-in Customer'}{doc.customerContact ? ' (' + doc.customerContact + ')' : ''}</div>
//           {doc.customerAddress && <div>Address: {doc.customerAddress}</div>}
//           {doc.customerGstn && <div>GSTIN: {doc.customerGstn}</div>}
//         </div>

//         {/* ------------------------------------------------------ items -- */}
//         <Rule />
//         <div className="grid grid-cols-[6mm_1fr_9mm_15mm] font-bold">
//           <span>Sl.</span><span>Description</span><span className="text-right">GST</span><span className="text-right">HSN</span>
//         </div>
//         <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] font-bold">
//           <span>Qty</span><span>Bar Code</span><span className="text-right">RSP</span><span className="text-right">Disc%</span><span className="text-right">Net Amt</span>
//         </div>
//         <Rule />
//         {items.map((it, i) => (
//           <div key={i} className="mb-1">
//             <div className="grid grid-cols-[6mm_1fr_9mm_15mm]">
//               <span>{i + 1}</span>
//               <span className="break-words font-semibold">{it.isReturn ? '[RETURN] ' : ''}{it.description || it.itemName || it.name || it.itemCode || '-'}</span>
//               <span className="text-right">{r2(it.gst)}%</span>
//               <span className="text-right">{it.hsn || '-'}</span>
//             </div>
//             <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm]">
//               <span>{qtyText(lineQty(it))}</span>
//               <span className="break-all">{it.barcodeNo || it.barcode || '-'}</span>
//               <span className="text-right">{lineMoney(it.rsp)}</span>
//               <span className="text-right">{r2(it.discountPct)}</span>
//               <span className="text-right">{lineMoney(lineNet(it))}</span>
//             </div>
//           </div>
//         ))}
//         <Rule />
//         {/* same columns as the Qty / Bar Code / MRP / Disc% / Net Amt line,
//             so the MRP total, the discount amount and the net total sit
//             under their headings */}
//         <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] font-bold">
//           <span className="col-span-2">Totals &nbsp; Pc(s) {qtyText(pcs)} &nbsp; Mtr {qtyText(mtr)}</span>
//           <span className="whitespace-nowrap text-right">{lineMoney(mrpSum)}</span>
//           <span className="whitespace-nowrap text-right">{lineMoney(discSum)}</span>
//           <span className="whitespace-nowrap text-right">{lineMoney(netSum)}</span>
//         </div>
//         {/* captions, because the figure under Disc% here is an AMOUNT */}
//         <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] whitespace-nowrap text-[8px]">
//           <span className="col-span-2" />
//           <span className="text-right">RSP</span>
//           <span className="text-right">Disc Amt</span>
//           <span className="text-right">Net Amt</span>
//         </div>
//         <Rule />

//         {/* ------------------------------- payment modes | tax figures -- */}
//         <div className="grid grid-cols-2 gap-x-3">
//           <div>
//             <div className="font-bold">Payment Mode:</div>
//             {[...paidBy.entries()].map(([m, a]) => (
//               <div key={m} className="flex justify-between gap-1"><span className="truncate">{m}</span><span>{ship.enabled ? inr(a) : inr0(a)}</span></div>
//             ))}
//             {doc.exchangeRefundAmount > 0 && (
//               <div className="flex justify-between gap-1"><span>Exchange Refund Paid</span><span>{inr(doc.exchangeRefundAmount)}</span></div>
//             )}
//             {changeReturn > 0 && (
//               <div className="flex justify-between gap-1"><span>Refund</span><span>{ship.enabled ? inr(changeReturn) : inr0(changeReturn)}</span></div>
//             )}
//             {Number(doc.sellDue || 0) > 0 && (
//               <div className="flex justify-between gap-1"><span>Due</span><span>{ship.enabled ? inr(doc.sellDue) : inr0(doc.sellDue)}</span></div>
//             )}
//           </div>
//           <div>
//             {ship.enabled && ship.totalAmount > 0 ? (
//               <>
//                 <div className="flex justify-between gap-1"><span>Product Sub</span><span>{inr(netSum)}</span></div>
//                 <div className="flex justify-between gap-1"><span>Ship Taxable - {ship.providerLabel}</span><span>{inr(ship.taxableAmount)}</span></div>
//                 {ship.igst > 0 ? (
//                   <div className="flex justify-between gap-1"><span>Ship IGST {r2(ship.gstRate)}%</span><span>{inr(ship.igst)}</span></div>
//                 ) : ship.totalGst > 0 ? (
//                   <>
//                     <div className="flex justify-between gap-1"><span>Ship CGST {r2(ship.gstRate / 2)}%</span><span>{inr(ship.cgst)}</span></div>
//                     <div className="flex justify-between gap-1"><span>Ship SGST {r2(ship.gstRate / 2)}%</span><span>{inr(ship.sgst)}</span></div>
//                   </>
//                 ) : null}
//                 <div className="flex justify-between gap-1"><span>Ship GST</span><span>{inr(ship.totalGst)}</span></div>
//                 <div className="flex justify-between gap-1 font-semibold"><span>Total Ship</span><span>{inr(ship.totalAmount)}</span></div>
//               </>
//             ) : (
//               shipping > 0 && <div className="flex justify-between gap-1"><span>Shipping</span><span>{inr(shipping)}</span></div>
//             )}
//             <div className="flex justify-between gap-1"><span>Taxable Val</span><span>{inr(taxable)}</span></div>
//             <div className="flex justify-between gap-1"><span>CGST</span><span>{inr(cgst)}</span></div>
//             <div className="flex justify-between gap-1"><span>SGST</span><span>{inr(sgst)}</span></div>
//             {igst > 0 && <div className="flex justify-between gap-1"><span>IGST</span><span>{inr(igst)}</span></div>}
//             <div className="flex justify-between gap-1"><span>Round Off</span><span>{inr(roundOff)}</span></div>
//             <div className="flex justify-between gap-1 border-t border-black font-bold"><span>Net Amt</span><span>{ship.enabled || doc.exchangeSettlementAmount != null ? inr(netAmount) : inr0(netAmount)}</span></div>
//           </div>
//         </div>
//         {loyaltyPointsEarned > 0 && (
//           <div className="mt-0.5 text-[9.5px] font-bold">
//             LOYALTY POINTS EARNED: {loyaltyPointsEarned}
//           </div>
//         )}

//         {/* ---------------------------------------------- tax summary -- */}
//         <Rule />
//         <div className="text-center font-bold">TAX SUMMARY</div>
//         <table className="mt-0.5 w-full border-collapse text-[9.5px]">
//           <thead>
//             <tr className="border-y border-black">
//               <th className="text-left">HSN</th>
//               <th className="text-right">Taxable</th>
//               <th className="text-right">CGST</th>
//               <th className="text-right">SGST</th>
//               <th className="text-right">Total Tax</th>
//             </tr>
//           </thead>
//           <tbody>
//             {hsnRows.map((h) => (
//               <tr key={h.hsn + h.rate}>
//                 <td>{h.hsn}</td>
//                 <td className="text-right">{inr(h.taxable)}</td>
//                 <td className="text-right">{h.igst > 0 ? '0%' : `${r2(h.rate / 2)}%`} {inr(h.cgst)}</td>
//                 <td className="text-right">{h.igst > 0 ? `${r2(h.rate)}%I` : `${r2(h.rate / 2)}%`} {inr(h.igst > 0 ? h.igst : h.sgst)}</td>
//                 <td className="text-right">{inr(h.tax)}</td>
//               </tr>
//             ))}
//             <tr className="border-t border-black font-bold">
//               <td>Totals</td>
//               <td className="text-right">{inr(taxable)}</td>
//               <td className="text-right">{inr(cgst)}</td>
//               <td className="text-right">{inr(igst > 0 ? sgst + igst : sgst)}</td>
//               <td className="text-right">{inr(taxSum)}</td>
//             </tr>
//           </tbody>
//         </table>

//         {/* ------------------------------------------------- footer -- */}
//         <Rule />
//         <div className="text-center font-bold">{THANK_YOU}</div>
//         <div className="mt-1">
//           <div className="font-bold">Terms &amp; Conditions:</div>
//           {termLines.map((t, i) => <div key={i}>{t}</div>)}
//         </div>
//         {/* the bill's own barcode - the invoice number, scannable to find
//             this sale (removed 06-10-2026, back by request 13-10-2026) */}
//         <div className="mt-2 flex justify-center">
//           <BarcodeSvg value={doc.invoiceNo || ''} height={40} width={1.6} displayValue fontSize={13} className="block h-[16mm] w-[62mm]" />
//         </div>
//         <div className="mt-2 text-center text-[12px] font-bold">{FOOTER_NOTE}</div>
//         {/* chosen footer template, added after everything (26-10-2026) */}
//         <FooterTemplateBlock tpl={footerTpl} />
//       </main>
//         );
//         return (
//           <>
//             <div className="pos-screen no-print">{docEl}</div>
//             {mounted && createPortal(<div className="print-doc pos-print-copy">{docEl}</div>, document.body)}
//           </>
//         );
//       })()}

//       {/* an 80 mm roll, no page margins - scoped to this screen only */}
//       <style jsx global>{`
//         /* TrueType receipt face (user, 12-10-2026): Arial Narrow, then Arial
//            Unicode MS, then the closest metric-compatible stand-ins on
//            machines without them (Liberation Sans Narrow on Linux, Arial).
//            The A5 / A4 sheets use the same face. */
//         .pos-receipt, .pos-sheet {
//           font-family: 'Arial Narrow', 'Arial Unicode MS', 'Liberation Sans Narrow', 'Nimbus Sans Narrow', Arial, 'Liberation Sans', sans-serif;
//           font-stretch: condensed;
//         }
//         /* the print-only copy (see the PRINTING note above) never shows on
//            screen */
//         @media screen {
//           .pos-print-copy { display: none !important; }
//         }
//         @media print {
//           /* the page SIZE is set by setPageSize() from the receipt's
//              measured height; this is only the fallback margin */
//           @page { margin: 0; }
//           /* globals.css gives every .print-doc width 100% / no padding; the
//              copy's own wrapper takes that, the receipt / sheet inside keep
//              their paper size - two classes, so these win over one */
//           .print-doc.pos-print-copy { padding: 0 !important; margin: 0 !important; }
//           .pos-print-copy .pos-receipt { width: 80mm !important; padding: 2mm !important; margin: 0 auto !important; box-shadow: none !important; }
//           .pos-print-copy .pos-sheet { margin: 0 auto !important; min-height: 0 !important; box-shadow: none !important; }
//           /* centred on the sheet: on an 80mm roll it fills the width
//              anyway, but a printer that ignores @page size (an A4 printer,
//              "Save as PDF") used to put the receipt in the left corner -
//              globals.css pins .print-doc at inset 0, and margin auto with
//              the fixed width centres it between those edges */
//           .pos-receipt { width: 80mm !important; padding: 2mm !important; margin: 0 auto !important; }
//           /* the A5 / A4 sheet keeps its paper width and padding; its height
//              is left free (no bottom inset) so a long bill runs on to a
//              second page instead of being cut at one */
//           .pos-sheet { bottom: auto !important; margin: 0 auto !important; min-height: 0 !important; box-shadow: none !important; }
//           .pos-sheet thead { display: table-header-group; }
//           .pos-sheet tr { break-inside: avoid; }
//         }
//       `}</style>
//     </div>
//   );
// }

// /* ==========================================================================
//    A5 / A4 GST INVOICE - EXACTLY the receipt's details, nothing added
//    (user, 13-10-2026), laid out as a page: letterhead, customer beside the
//    bill particulars, one ruled table of lines, payments beside the tax
//    figures, the HSN tax summary, then the thank-you line, terms and the
//    footer note. Same figures and rounding as the receipt: whole rupees for
//    MRP / Net Amt / payments, paise for the tax figures. A5 is the same
//    layout at a smaller type size.
//    ========================================================================== */
// function SheetInvoice({
//   paper, doc, seller, items, when, billDate, address, place, phones, termLines,
//   paidBy, changeReturn, totals: t, hsnRows, footerTpl = null, showImages = false,
// }) {
//   /* the items' saved photos, once each, for the top-right corner (A4, 30-10-2026);
//      smaller as there are more, so the corner never grows past the letterhead */
//   const photos = showImages
//     ? [...new Set(items.map((it) => String(it.image || '').trim()).filter(Boolean))].slice(0, 12)
//     : [];
//   const photoMm = photos.length <= 2 ? 26 : photos.length <= 4 ? 19 : photos.length <= 6 ? 15 : 12;
//   /* No boxes (client, 19-10-2026): laid out like the 4-inch bill - centred
//      letterhead, dashed rules between sections, rows without cell borders.
//      The content is exactly what this sheet printed. A5 / A4 only; the 4-inch
//      receipt above is frozen and untouched. */
//   const th = 'px-1.5 py-1 font-bold';
//   const td = 'px-1.5 py-0.5 align-top';
//   const Rule = () => <div className="my-1.5 border-t border-dashed border-black" />;
//   const Line = ({ label, children }) => (
//     <div className="flex justify-between gap-2"><span>{label}</span><span>{children}</span></div>
//   );
//   const sellerName = seller.name || doc.businessName || '';
//   const loyaltyPointsEarned = Number.isFinite(Number(doc.loyaltyPointsEarned))
//     ? Number(doc.loyaltyPointsEarned)
//     : 0;

//   return (
//     <main
//       className="pos-sheet bg-white leading-snug text-black shadow"
//       style={{
//         width: paper.w + 'mm',
//         minHeight: paper.h + 'mm',
//         padding: paper.pad + 'mm',
//         fontSize: paper.font + 'px',
//       }}
//     >
//       {/* ------------------------------------------------ letterhead -- */}
//       <div className="relative text-center">
//         {/* item photos, top right - A4 "With image" only (30-10-2026); placed
//             over the corner so the centred letterhead does not move. A photo
//             that does not load is hidden. */}
//         {photos.length > 0 && (
//           <div
//             className="absolute right-0 top-0 flex flex-wrap justify-end"
//             style={{ gap: '1.5mm', maxWidth: (photoMm * 3 + 3) + 'mm' }}
//           >
//             {photos.map((src) => (
//               /* eslint-disable-next-line @next/next/no-img-element */
//               <img
//                 key={src}
//                 src={src}
//                 alt=""
//                 className="rounded border border-black/20 object-cover"
//                 style={{ width: photoMm + 'mm', height: photoMm + 'mm' }}
//                 onError={(e) => { e.currentTarget.style.display = 'none'; }}
//               />
//             ))}
//           </div>
//         )}
//         {/* both logos in one row, centred (user, 19-10-2026) */}
//         <div className="flex items-center justify-center" style={{ gap: paper.w * 0.05 + 'mm' }}>
//           {/* eslint-disable-next-line @next/next/no-img-element */}
//           {showLogoFor(sellerName) && <img src={LOGO} alt={sellerName || 'Logo'} style={{ width: paper.w * 0.32 + 'mm' }} />}
//           {/* second logo (posinvoice-temp1.png) removed (user, 26-10-2026):
//               <img src={LOGO2} alt="" style={{ width: paper.w * 0.32 + 'mm' }} /> */}
//         </div>
//         <div className="mt-0.5 tracking-[0.15em]" style={{ fontSize: '0.75em' }}>{TAGLINE}</div>
//         <div className="mt-1 font-bold" style={{ fontSize: '1.35em' }}>{sellerName}</div>
//         {address && <div>{address}</div>}
//         {place && <div>{place}</div>}
//         {phones.length > 0 && <div>Ph: {phones.join(' / ')}</div>}
//         {seller.gstin && <div className="font-bold">GSTIN: {seller.gstin}</div>}
//         <div className="mt-1 font-bold tracking-wide" style={{ fontSize: '1.3em' }}>GST Invoice</div>
//       </div>

//       {/* --------------------------------- customer | bill particulars -- */}
//       <Rule />
//       <div className="grid grid-cols-2 gap-x-6">
//         <div>
//           <div>Customer: {doc.customerName || 'Walk-in Customer'}{doc.customerContact ? ' (' + doc.customerContact + ')' : ''}</div>
//           {doc.customerAddress && <div>Address: {doc.customerAddress}</div>}
//           {doc.customerGstn && <div>GSTIN: {doc.customerGstn}</div>}
//         </div>
//         <div className="grid grid-cols-[auto_1fr] justify-end gap-x-2">
//           <span>Inv #</span><b>: {doc.invoiceNo || '-'}</b>
//           <span>Date</span><span>: {billDate.toLocaleDateString('en-GB')}</span>
//           <span>Time</span><span>: {when.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
//           <span>Counter</span><span>: {doc.counterName || '-'}</span>
//           <span>SP</span><span>: {doc.salesPersonName || '-'}</span>
//         </div>
//       </div>

//       {/* ------------------------------------------------------ items -- */}
//       <table className="mt-1.5 w-full border-collapse">
//         <thead>
//           <tr className="border-y border-dashed border-black">
//             {/* the client's order for A5 / A4 (19-10-2026): Sl, Item
//                 Description, Barcode, Qty, HSN, GST, MRP, Disc%, Disc Amt,
//                 Net Amt. The 4-inch receipt is frozen and keeps its own. */}
//             <th className={th + ' text-left'} style={{ width: '5%' }}>Sl.</th>
//             <th className={th + ' text-left'}>Item Description</th>
//             <th className={th + ' text-left'} style={{ width: '12%' }}>Barcode</th>
//             <th className={th + ' text-right'} style={{ width: '6%' }}>Qty</th>
//             <th className={th + ' text-center'} style={{ width: '10%' }}>HSN</th>
//             <th className={th + ' text-right'} style={{ width: '6%' }}>GST</th>
//             <th className={th + ' text-right'} style={{ width: '9%' }}>RSP</th>
//             <th className={th + ' text-right'} style={{ width: '7%' }}>Disc%</th>
//             <th className={th + ' text-right'} style={{ width: '9%' }}>Disc Amt</th>
//             <th className={th + ' text-right'} style={{ width: '10%' }}>Net Amt</th>
//           </tr>
//         </thead>
//         <tbody>
//           {items.map((it, i) => (
//             <tr key={i}>
//               <td className={td}>{i + 1}</td>
//               <td className={td + ' font-semibold'}>{it.isReturn ? '[RETURN] ' : ''}{it.description || it.itemName || it.name || it.itemCode || '-'}</td>
//               <td className={td}>{it.barcodeNo || it.barcode || '-'}</td>
//               <td className={td + ' text-right'}>{qtyText(lineQty(it))}</td>
//               <td className={td + ' text-center'}>{it.hsn || '-'}</td>
//               <td className={td + ' text-right'}>{r2(it.gst)}%</td>
//               <td className={td + ' text-right'}>{lineMoney(it.rsp)}</td>
//               <td className={td + ' text-right'}>{r2(it.discountPct)}</td>
//               <td className={td + ' text-right'}>{lineMoney(lineDisc(it))}</td>
//               <td className={td + ' text-right'}>{lineMoney(lineNet(it))}</td>
//             </tr>
//           ))}
//           {/* MRP, discount and net totals under their own headings */}
//           <tr className="border-y border-dashed border-black font-bold">
//             <td className={td} colSpan={6}>Totals &nbsp; Pc(s) {qtyText(t.pcs)} &nbsp; Mtr {qtyText(t.mtr)}</td>
//             <td className={td + ' text-right'}>{lineMoney(t.mrpSum)}</td>
//             <td className={td} />
//             <td className={td + ' text-right'}>{lineMoney(t.discSum)}</td>
//             <td className={td + ' text-right'}>{lineMoney(t.netSum)}</td>
//           </tr>
//         </tbody>
//       </table>

//       {/* ------------------------------- payment modes | tax figures -- */}
//       <div className="mt-1.5 grid grid-cols-2 gap-x-8">
//         <div>
//           <div className="font-bold">Payment Mode:</div>
//           {[...paidBy.entries()].map(([m, a]) => <Line key={m} label={m}>{t.ship?.enabled ? inr(a) : inr0(a)}</Line>)}
//           {t.exchangeRefundAmount > 0 && <Line label="Exchange Refund Paid">{inr(t.exchangeRefundAmount)}</Line>}
//           {changeReturn > 0 && <Line label="Refund">{t.ship?.enabled ? inr(changeReturn) : inr0(changeReturn)}</Line>}
//           {Number(doc.sellDue || 0) > 0 && <Line label="Due">{t.ship?.enabled ? inr(doc.sellDue) : inr0(doc.sellDue)}</Line>}
//         </div>
//         <div>
//           {t.ship?.enabled && t.ship.totalAmount > 0 ? (
//             <>
//               <Line label="Product Subtotal">{inr(t.netSum)}</Line>
//               <Line label={`Shipment Taxable Value – ${t.ship.providerLabel}`}>{inr(t.ship.taxableAmount)}</Line>
//               {t.ship.igst > 0 ? (
//                 <Line label={`Shipment IGST ${r2(t.ship.gstRate)}%`}>{inr(t.ship.igst)}</Line>
//               ) : t.ship.totalGst > 0 ? (
//                 <>
//                   <Line label={`Shipment CGST ${r2(t.ship.gstRate / 2)}%`}>{inr(t.ship.cgst)}</Line>
//                   <Line label={`Shipment SGST ${r2(t.ship.gstRate / 2)}%`}>{inr(t.ship.sgst)}</Line>
//                 </>
//               ) : null}
//               <Line label="Shipment GST">{inr(t.ship.totalGst)}</Line>
//               <div className="font-semibold"><Line label="Total Shipment Charges">{inr(t.ship.totalAmount)}</Line></div>
//             </>
//           ) : (
//             t.shipping > 0 && <Line label="Shipping">{inr(t.shipping)}</Line>
//           )}
//           <Line label="Taxable Val">{inr(t.taxable)}</Line>
//           <Line label="CGST">{inr(t.cgst)}</Line>
//           <Line label="SGST">{inr(t.sgst)}</Line>
//           {t.igst > 0 && <Line label="IGST">{inr(t.igst)}</Line>}
//           <Line label="Round Off">{inr(t.roundOff)}</Line>
//           <div className="mt-0.5 flex justify-between gap-2 border-t border-black pt-0.5 font-bold" style={{ fontSize: '1.2em' }}>
//             <span>Final Payable</span><span>{t.ship?.enabled || t.exchangeSettlementAmount != null ? inr(t.netAmount) : inr0(t.netAmount)}</span>
//           </div>
//         </div>
//       </div>
//       {loyaltyPointsEarned > 0 && (
//         <div className="mt-1 font-bold" style={{ fontSize: '0.9em' }}>
//           LOYALTY POINTS EARNED: {loyaltyPointsEarned}
//         </div>
//       )}

//       {/* ---------------------------------------------- tax summary -- */}
//       <Rule />
//       <div className="text-center font-bold">TAX SUMMARY</div>
//       <table className="mt-0.5 w-full border-collapse">
//         <thead>
//           <tr className="border-y border-black">
//             <th className={th + ' text-left'} rowSpan={2}>HSN</th>
//             <th className={th + ' text-right'} rowSpan={2}>Taxable Value</th>
//             <th className={th + ' text-center'} colSpan={2}>CGST</th>
//             <th className={th + ' text-center'} colSpan={2}>SGST</th>
//             <th className={th + ' text-right'} rowSpan={2}>Total Tax</th>
//           </tr>
//           <tr className="border-b border-black">
//             <th className={th + ' text-right'}>Rate</th>
//             <th className={th + ' text-right'}>Amount</th>
//             <th className={th + ' text-right'}>Rate</th>
//             <th className={th + ' text-right'}>Amount</th>
//           </tr>
//         </thead>
//         <tbody>
//           {hsnRows.map((h) => (
//             <tr key={h.hsn + h.rate}>
//               <td className={td}>{h.hsn}</td>
//               <td className={td + ' text-right'}>{inr(h.taxable)}</td>
//               <td className={td + ' text-right'}>{h.igst > 0 ? '0%' : `${r2(h.rate / 2)}%`}</td>
//               <td className={td + ' text-right'}>{inr(h.cgst)}</td>
//               <td className={td + ' text-right'}>{h.igst > 0 ? `${r2(h.rate)}% (IGST)` : `${r2(h.rate / 2)}%`}</td>
//               <td className={td + ' text-right'}>{inr(h.igst > 0 ? h.igst : h.sgst)}</td>
//               <td className={td + ' text-right'}>{inr(h.tax)}</td>
//             </tr>
//           ))}
//           <tr className="border-t border-black font-bold">
//             <td className={td}>Totals</td>
//             <td className={td + ' text-right'}>{inr(t.taxable)}</td>
//             <td className={td} />
//             <td className={td + ' text-right'}>{inr(t.cgst)}</td>
//             <td className={td} />
//             <td className={td + ' text-right'}>{inr(t.igst > 0 ? t.sgst + t.igst : t.sgst)}</td>
//             <td className={td + ' text-right'}>{inr(t.taxSum)}</td>
//           </tr>
//         </tbody>
//       </table>

//       {/* ------------------------------------------------- footer -- */}
//       <Rule />
//       <div className="text-center font-bold">{THANK_YOU}</div>
//       <div className="mt-1" style={{ breakInside: 'avoid' }}>
//         <div className="font-bold">Terms &amp; Conditions:</div>
//         {termLines.map((line, i) => <div key={i}>{line}</div>)}
//       </div>
//       {/* the bill's barcode, as on the receipt */}
//       <div className="mt-2 flex justify-center">
//         <BarcodeSvg value={doc.invoiceNo || ''} height={40} width={1.8} displayValue fontSize={13} className="block h-[16mm] w-[70mm]" />
//       </div>
//       <div className="mt-2 text-center font-bold" style={{ fontSize: '1.1em' }}>{FOOTER_NOTE}</div>
//       {/* chosen footer template, added after everything (26-10-2026) */}
//       <FooterTemplateBlock tpl={footerTpl} />
//     </main>
//   );
// }

// /* THE INVOICE FOOTER TEMPLATE (26-10-2026), from Masters -> POS Footer
//    Templates. Sits after the last line of the bill, inside the same paper
//    width, so nothing above it moves. Renders nothing when none is picked.

//    ONE TEMPLATE, ALL LINKS (user, 26-10-2026): no Template 1 / 2 any more -
//    every link the template has is shown, one clickable line each (screen
//    and shared PDF; paper cannot be clicked), in the form's order. */
// function FooterTemplateBlock({ tpl }) {
//   if (!tpl) return null;
//   const links = [
//     [tpl.reviewUrl, tpl.reviewText || 'Review us on Google'],
//     /* only the E-commerce Name as typed - no "Shop online:" prefix (user, 26-10-2026) */
//     [tpl.ecommerceUrl, tpl.ecommerceName || tpl.ecommerceUrl],
//     [tpl.instagramUrl, tpl.instagramText || 'Follow us on Instagram'],
//     [tpl.communityUrl, tpl.communityText || 'Join our Community'],
//   ].filter(([url]) => url);
//   if (!links.length) return null;
//   return (
//     <div className="mt-2 border-t border-dashed border-black pt-2 text-center font-bold">
//       {links.map(([url, text], i) => (
//         <div key={i} className={i ? 'mt-1' : undefined}>
//           <a href={url} target="_blank" rel="noopener noreferrer" className="text-black underline">{text}</a>
//         </div>
//       ))}
//     </div>
//   );
// }







'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import BarcodeSvg from '@/components/BarcodeSvg';
import { uomTypeOf } from '@/lib/barcodeUnits';
import { shareWhatsApp, shareEmail, shareInstagram } from '@/lib/shareRoutes';
import { round2 as r2, roundRupee } from '@/lib/posRounding';
import { posLinePricing } from '@/lib/posPricing';
import { posPayableWithShipment, resolveInvoiceShipping, SHIPMENT_SAC_CODE } from '@/lib/posShipping';
/* the logo is read straight from bill-template/ at the project root - an
   import, so Next bundles it; nothing is copied into public/ */
import logoFile from '@/bill-template/posinvoice-temp.png';

const LOGO = logoFile.src || logoFile;
/* black-and-white logo for the Receipt 80mm (thermal) print only - the
   colour logo came out as a black blob on the thermal printer
   (user, 31-12-2026). A5 / A4 keep the colour LOGO above. */
import logoThermalFile from '@/bill-template/posinvoice-temp-thermal.png';
const LOGO_THERMAL = logoThermalFile.src || logoThermalFile;
/* Woven Essence logo is NOT printed for Suvarna Fabrics (user, 18-12-2026);
   every other company keeps it. Matched on the seller / business name. */
const showLogoFor = (name) => !/suvarna/i.test(String(name || ''));
/* the second logo, printed under the first (user, 19-10-2026) */
/* second logo - not shown any more (user, 26-10-2026); uncomment with the
   two <img src={LOGO2}> lines below to bring it back
import logoFile2 from '@/bill-template/posinvoice-temp1.png';
const LOGO2 = logoFile2.src || logoFile2; */
const TAGLINE = 'TRADITION | FABRICS | TIMELESS YOU';
const THANK_YOU = '!! Thank you for your purchase, YOU MAKE OUR DAY !!';
const DEFAULT_TERMS = [
  'No Guarantee on Color, slippage & shrinkage of fabric',
  'No Return / Exchange / Refunds',
  'Goods once sold cannot be taken back or exchanged',
  'All prices are inclusive of GST',
  'Subject to Bangalore Jurisdiction',
];
const FOOTER_NOTE = 'TUESDAY HOLIDAY';
/* the old Email button (Gmail with the invoice link) - hidden for now; the
   direct-email button replaces it (user, 26-10-2026) */
const SHOW_GMAIL_EMAIL = false;
/* the old WhatsApp Web link button and the WhatsApp App (whatsapp://) button -
   hidden; the WhatsApp button now sends the PDF directly to a typed number,
   as on View POS (user, 27-10-2026) */
const SHOW_WHATSAPP_WEB_LINK = false;
const SHOW_WHATSAPP_APP = false;
/* the direct WhatsApp (send the PDF to a typed number) button - hidden; a
   Download PDF button sits in its place, as on View POS (user, 30-10-2026) */
const SHOW_WHATSAPP_SEND = false;

/* Indian grouping, two places - 18,485.00 */
const inr = (v) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/* whole rupees, Indian grouping - 18,485. Payment modes, MRP and Net Amt
   print without paise (user, 12-10-2026); the tax figures keep inr() */
const inr0 = (v) => roundRupee(v).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const lineMoney = (v) => Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const qtyText = (v) => String(r2(v));

/* what a stored line is worth - netAmount is written on save, lineTotal is
   the till's own figure, and rsp x qty less discount is the last resort */
const lineQty = (item) => (item?.isReturn ? -1 : 1) * Math.abs(Number(item.qty || 0));
const lineNet = (item) => {
  const stored = Number(item.netAmount ?? item.lineTotal ?? NaN);
  const val = Number.isFinite(stored) ? stored : posLinePricing(item).netAmount;
  return item?.isReturn ? -Math.abs(val) : val;
};
const lineDisc = (item) => {
  const { gross } = posLinePricing(item);
  const discount = Math.max(0, r2(Math.abs(gross) - Math.abs(lineNet(item))));
  return item.isReturn ? -discount : discount;
};
const lineTax = (item) => {
  const rate = Number(item.gst || 0);
  const net = lineNet(item);
  return net - net / (1 + rate / 100);
};
const kindOf = (item) => {
  const stored = String(item.uomType || '').trim().toUpperCase();
  return stored === 'PC' || stored === 'MTR' ? stored : uomTypeOf(item.uom);
};

/* THREE PAPER SIZES (user, 13-10-2026): the 80 mm thermal receipt, and a
   full-page tax invoice on A5 or A4. The sheet is drawn at the paper's own
   width with the margin as padding, so the screen shows the page as it
   prints. */
const FORMATS = [
  { k: 'receipt', label: 'Receipt 80mm' },
  { k: 'a5', label: 'A5' },
  { k: 'a4', label: 'A4' },
];
const PAPER = {
  a4: { name: 'A4', w: 210, h: 297, pad: 10, font: 11.5 },
  a5: { name: 'A5', w: 148, h: 210, pad: 7, font: 9 },
};
const FORMAT_KEY = 'posPrintFormat';

/* Writes the @page rule for the chosen paper into a style tag of its own.
   Receipt: `80mm x <receipt height>mm` - the receipt is 80mm wide on screen
   too, so its on-screen height is its printed height; a few mm spare
   absorb font rounding. A5 / A4: the named sheet, portrait, no margin (the
   sheet carries its own). */
function setPageSize(format) {
  let size;
  if (PAPER[format]) {
    size = PAPER[format].name + ' portrait';
  } else {
    /* the ON-SCREEN copy - the print copy is display:none until printing */
    const el = document.querySelector('.pos-screen .pos-receipt');
    if (!el) return;
    size = '80mm ' + (Math.ceil((el.scrollHeight * 25.4) / 96) + 8) + 'mm';
  }
  let tag = document.getElementById('pos-receipt-page');
  if (!tag) {
    tag = document.createElement('style');
    tag.id = 'pos-receipt-page';
    document.head.appendChild(tag);
  }
  tag.textContent = '@media print { @page { size: ' + size + '; margin: 0; } }';
}

export default function PrintPosPage() {
  const { id } = useParams();
  const router = useRouter();
  const [doc, setDoc] = useState(null);
  const [loadError, setLoadError] = useState('');
  /* the paper last printed on, per PC - a counter with a thermal printer and
     a back office with an A4 one each keep their own */
  const [format, setFormat] = useState('receipt');
  /* document.body exists only in the browser - the print copy is portalled
     there once mounted */
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  /* what the last share button did, for one line of feedback */
  const [shareNote, setShareNote] = useState(null);   // { error } | { notice }
  /* the direct Email box - the customer's address, and whether it is sending (26-10-2026) */
  const [emailBox, setEmailBox] = useState(null);     // { to, error } | null
  const [emailSending, setEmailSending] = useState(false);
  /* the direct WhatsApp box - customer's mobile, and whether it is sending (27-10-2026) */
  const [waBox, setWaBox] = useState(null);           // { to, error } | null
  const [waSending, setWaSending] = useState(false);
  /* the Download PDF button is working (30-10-2026) */
  const [downloading, setDownloading] = useState(false);
  /* the last WhatsApp-app link, for an "open it" fallback link (26-10-2026) */
  const [waAppUrl, setWaAppUrl] = useState('');
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(FORMAT_KEY);
      if (FORMATS.some((f) => f.k === saved)) setFormat(saved);
    } catch { /* storage blocked - stay on the receipt */ }
  }, []);
  const pickFormat = (k) => {
    setFormat(k);
    try { window.localStorage.setItem(FORMAT_KEY, k); } catch { /* not remembered, still used */ }
  };
  useEffect(() => {
    let off = false;
    setLoadError('');
    fetch('/api/sell-pos/' + id, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (off) return;
        if (!r.ok || !d.doc) {
          setLoadError(d?.error || (r.status === 404 ? 'POS invoice not found.' : 'Unable to load POS invoice.'));
          setDoc(null);
          return;
        }
        setDoc(d.doc);
      })
      .catch(() => { if (!off) setLoadError('Unable to load POS invoice.'); });
    return () => { off = true; };
  }, [id]);

  /* FOOTER TEMPLATE (user, 26-10-2026): the bill's company's Active templates
     from Masters -> POS Footer Templates; the one picked is remembered on
     this PC per company, like the paper size. Nothing picked = no footer,
     the bill exactly as before. */
  const [footerTemplates, setFooterTemplates] = useState([]);
  const [footerPick, setFooterPick] = useState('');
  const billBusiness = doc ? String((doc.businessId && doc.businessId._id) || doc.businessId || '') : '';
  const footerKey = 'posFooterTemplate:' + billBusiness;
  useEffect(() => {
    if (!billBusiness) return undefined;
    let off = false;
    try { setFooterPick(window.localStorage.getItem(footerKey) || ''); } catch { /* not remembered */ }
    fetch('/api/pos-footer-template?active=1&perPage=200&business=' + billBusiness, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (!off) setFooterTemplates(d.rows || []); })
      .catch(() => { if (!off) setFooterTemplates([]); });
    return () => { off = true; };
  }, [billBusiness, footerKey]);
  const pickFooter = (v) => {
    setFooterPick(v);
    try { window.localStorage.setItem(footerKey, v); } catch { /* not remembered, still used */ }
  };
  const footerTpl = footerTemplates.find((t) => t._id === footerPick) || null;

  /* A4 ONLY: the items' photos at the top right of the bill, picked With /
     Without image and remembered on this computer (user, 30-10-2026). The
     80mm receipt and A5 never show them. */
  const [a4Images, setA4Images] = useState('with');
  useEffect(() => {
    try { const v = window.localStorage.getItem('posA4Images'); if (v === 'with' || v === 'without') setA4Images(v); } catch { /* default */ }
  }, []);
  const pickA4Images = (v) => {
    setA4Images(v);
    try { window.localStorage.setItem('posA4Images', v); } catch { /* not remembered, still used */ }
  };

  /* ONE PAGE, AS LONG AS THE RECEIPT (user, 12-10-2026 - it printed on two).
     `@page { size: 80mm auto }` is not valid CSS - the browser dropped it and
     fell back to the printer's own sheet (A4, landscape), so the receipt
     broke across pages. The page is now sized to the receipt's MEASURED
     height right before every print - the button, Ctrl+P, the browser
     menu all fire beforeprint. */
  useEffect(() => {
    if (!doc) return undefined;
    const size = () => setPageSize(format);
    window.addEventListener('beforeprint', size);
    return () => window.removeEventListener('beforeprint', size);
  }, [doc, format]);

  if (loadError) {
    return (
      <div className="p-6 space-y-3">
        <div className="text-sm font-medium text-danger">{loadError}</div>
        <button type="button" className="btn" onClick={() => router.back()}>Back</button>
      </div>
    );
  }
  if (!doc) return <div className="p-6">Loading invoice...</div>;

  const items = doc.items || [];
  const seller = doc.seller || {};
  const when = new Date(doc.createdAt || doc.date || Date.now());
  const billDate = doc.date ? new Date(doc.date) : when;

  /* ---- totals -------------------------------------------------------- */
  const netSum = r2(items.reduce((a, it) => a + lineNet(it), 0));
  /* Totals line (user, 12-10-2026): MRP x qty over the lines, and what the
     discounts took off it - MRP total less Net Amt, never negative */
  const mrpSum = r2(items.reduce((a, it) => a + (it.isReturn ? -1 : 1) * posLinePricing(it).gross, 0));
  const discSum = r2(Math.max(0, mrpSum - netSum));
  const productTaxSum = r2(items.reduce((a, it) => a + lineTax(it), 0));
  const productTaxable = r2(netSum - productTaxSum);
  const ship = resolveInvoiceShipping(doc);
  const shipping = ship.totalAmount;
  const taxable = ship.enabled ? r2(productTaxable + ship.taxableAmount) : productTaxable;
  const taxSum = ship.enabled ? r2(productTaxSum + ship.totalGst) : productTaxSum;
  const productCgst = r2(productTaxSum / 2);
  const productSgst = r2(productTaxSum - productCgst);
  const cgst = ship.enabled ? r2(productCgst + ship.cgst) : productCgst;
  const sgst = ship.enabled ? r2(productSgst + ship.sgst) : productSgst;
  const igst = ship.enabled ? r2(ship.igst) : 0;
  const netAmount = doc.totalAmount != null ? r2(doc.totalAmount) : posPayableWithShipment(netSum, shipping, ship);

  /* THE SHARE MESSAGE - built exactly as on the View POS screen
     (components/PosInvoiceView.jsx). Whole rupees, as on the till. */
  const shareRupees = (v) => 'Rs ' + roundRupee(v);
  const shareChange = Math.max(0, r2(Number(doc.paid || 0) - Math.max(0, doc.exchangeSettlementAmount ?? netAmount)));
  const shareLines = [
    'Invoice No: ' + (doc.invoiceNo || '-'),
    'Date: ' + (doc.date ? new Date(doc.date).toLocaleDateString('en-GB') : '-'),
    'Customer: ' + (doc.customerName || 'Walk-in Customer'),
    '',
    'Items:',
    ...items.map((item, i) => (i + 1) + '. '
      + (item.isReturn ? '[RETURN] ' : '')
      + (item.description || item.itemName || item.name || item.itemCode || 'Item')
      + ' x ' + lineQty(item) + ' = ' + shareRupees(lineNet(item))),
    '',
    'Total: ' + shareRupees(doc.totalAmount),
    'Paid: ' + shareRupees(doc.paid),
    ...(shareChange > 0 ? ['Cash Return: ' + shareRupees(shareChange)] : []),
    ...(Number(doc.sellDue || 0) > 0 ? ['Balance Due: ' + shareRupees(doc.sellDue)] : []),
    '',
    /* fixed wording (user, 22-10-2026) */
    'Thank you for shopping with wovenessence by TEMPLE FABRICS.',
  ];
  const shareSubject = 'Invoice ' + (doc.invoiceNo || '') + ' - ' + (doc.businessName || '');
  const shareMessage = [shareSubject, '', ...shareLines].join('\n');

  /* SHARE AS PDF (user, 22-10-2026). The invoice on screen - in the paper
     size picked above - is turned into a PDF in the browser (html2pdf.js,
     as on the GRC screen) and handed to the device's share menu, which on
     a phone or Windows lists WhatsApp, Mail, Instagram and the rest with
     the PDF attached. A browser that cannot share files gets the PDF
     downloaded and the chosen app opened, to attach it from Downloads -
     WhatsApp / mail links cannot carry a file themselves. */
  const pdfName = 'Invoice_' + String(doc.invoiceNo || id).replace(/[^\w-]+/g, '_') + '.pdf';
  async function invoicePdfBlob() {
    const html2pdf = (await import('html2pdf.js')).default;
    const element = document.querySelector('.pos-screen > *');
    if (!element) throw new Error('Invoice not found on the page');
    /* one page exactly the size of the invoice as drawn */
    const pxToMm = (px) => (px * 25.4) / 96;
    const wMm = pxToMm(element.offsetWidth);
    const hMm = pxToMm(element.scrollHeight) + 2;
    return html2pdf().set({
      margin: 0,
      filename: pdfName,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
      /* keep the footer template's Google review link clickable in the PDF (26-10-2026) */
      enableLinks: true,
      jsPDF: { unit: 'mm', format: [wMm, hMm], orientation: hMm >= wMm ? 'portrait' : 'landscape' },
    }).from(element).outputPdf('blob');
  }
  /* DOWNLOAD (user, 30-10-2026): the invoice in the size picked above, saved
     as Invoice_<no>.pdf - the same PDF the email sends */
  async function downloadInvoicePdf() {
    if (downloading) return;
    setDownloading(true);
    setShareNote(null);
    try {
      const blob = await invoicePdfBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = pdfName; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      setShareNote({ error: 'Could not make the PDF. Use Print Invoice and save as PDF instead.' });
    } finally {
      setDownloading(false);
    }
  }
  /* DIRECT EMAIL WITH THE PDF ATTACHED (user, 26-10-2026): the PDF is built
     here, exactly as for WhatsApp, and app/api/invoice-email sends it from
     the shop's Gmail account in .env - no mail window opens. */
  async function sendInvoiceEmail() {
    const to = String(emailBox?.to || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { setEmailBox((b) => ({ ...b, error: 'Enter a valid email address.' })); return; }
    setEmailSending(true);
    setEmailBox((b) => ({ ...b, error: '' }));
    try {
      const blob = await invoicePdfBlob();
      const form = new FormData();
      form.append('to', to);
      form.append('invoiceId', String(doc._id || id));
      form.append('file', new File([blob], pdfName, { type: 'application/pdf' }));
      const r = await fetch('/api/invoice-email', { method: 'POST', body: form });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not send the email.');
      setEmailBox(null);
      setShareNote({ notice: 'Invoice emailed to ' + to + ' with the PDF attached.' + (d.savedToCustomer ? ' Email saved on the customer.' : '') });
      if (d.savedToCustomer) setDoc((x) => (x && !x.customerEmail ? { ...x, customerEmail: to } : x));
    } catch (e) {
      setEmailBox((b) => (b ? { ...b, error: (e && e.message) || 'Could not send the email.' } : b));
    } finally {
      setEmailSending(false);
    }
  }

  /* DIRECT WHATSAPP WITH THE PDF (user, 27-10-2026): the box takes the
     customer's mobile and app/api/invoice-whatsapp sends the PDF from the
     shop's WhatsApp Business number (Cloud API, settings in .env) - same as
     View POS (components/PosInvoiceView.jsx) */
  async function sendInvoiceWhatsApp() {
    const raw = String(waBox?.to || '').trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) { setWaBox((b) => ({ ...b, error: 'Enter a valid mobile number.' })); return; }
    setWaSending(true);
    setWaBox((b) => ({ ...b, error: '' }));
    try {
      const blob = await invoicePdfBlob();
      const form = new FormData();
      form.append('to', raw);
      form.append('invoiceId', String(doc._id || id));
      form.append('file', new File([blob], pdfName, { type: 'application/pdf' }));
      const r = await fetch('/api/invoice-whatsapp', { method: 'POST', body: form });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not send on WhatsApp.');
      setWaBox(null);
      setShareNote({ notice: 'Invoice PDF sent on WhatsApp to ' + (d.to || raw) + '.' });
    } catch (e) {
      setWaBox((b) => (b ? { ...b, error: (e && e.message) || 'Could not send on WhatsApp.' } : b));
    } finally {
      setWaSending(false);
    }
  }

  async function sharePdf(target) {
    const isPhone = /Android|iPhone|iPad/i.test(navigator.userAgent || '');
    setWaAppUrl('');
    /* WHATSAPP / EMAIL SEND A DOWNLOAD LINK (user, 22-10-2026): WhatsApp
       Web cannot be handed a file by a website, so the PDF is stored on the
       server (app/api/invoice-share) and the message carries a link the
       customer taps to open it. The WhatsApp tab is opened at once, inside
       the click, so the pop-up blocker lets it through, and pointed at
       WhatsApp once the link is ready. */
    let waWin = null;
    /* Email on a computer opens Gmail in the browser the same way (user,
       23-10-2026) - mailto: does nothing on a PC with no mail app. A phone
       keeps mailto:, which opens its mail app. */
    if (target === 'whatsapp' || (target === 'email' && !isPhone)) {
      waWin = window.open('about:blank', '_blank');
      if (!waWin) { setShareNote({ error: 'The browser blocked the ' + (target === 'email' ? 'Gmail' : 'WhatsApp') + ' window. Allow pop-ups for this site and try again.' }); return; }
    }
    setShareNote({ notice: 'Preparing the PDF...' });
    let blob;
    try {
      blob = await invoicePdfBlob();
    } catch {
      if (waWin) waWin.close();
      setShareNote({ error: 'Could not make the PDF. Use Print Invoice and save as PDF instead.' });
      return;
    }
    const file = new File([blob], pdfName, { type: 'application/pdf' });
    if (target === 'whatsapp' || target === 'email' || target === 'whatsapp-app') {
      let link = '';
      try {
        setShareNote({ notice: 'Creating the invoice link...' });
        const form = new FormData();
        form.append('invoiceId', String(doc._id || id));
        form.append('file', file);
        const r = await fetch('/api/invoice-share', { method: 'POST', body: form });
        const d = await r.json();
        if (!r.ok || !d.path) throw new Error(d.error || 'Could not create the invoice link.');
        link = window.location.origin + d.path;
      } catch (e) {
        if (waWin) waWin.close();
        setShareNote({ error: (e && e.message) || 'Could not create the invoice link.' });
        return;
      }
      const text = shareSubject + '\n'
        + 'Amount: Rs ' + roundRupee(doc.totalAmount || 0) + '\n\n'
        + 'Download your invoice: ' + link + '\n\n'
        + 'Thank you for shopping with wovenessence by TEMPLE FABRICS.';
      if (target === 'whatsapp-app') {
        /* WHATSAPP APP (user, 26-10-2026): whatsapp:// opens the installed
           WhatsApp app (WhatsApp for Windows / the phone app) with the
           message; nothing opens if the app is not installed. If the
           browser holds the launch back (it can, once the click is a few
           seconds old), the note below carries a link to open it by hand. */
        const appUrl = 'whatsapp://send?text=' + encodeURIComponent(text);
        setWaAppUrl(appUrl);
        window.location.href = appUrl;
        setShareNote({ notice: 'WhatsApp app opened with the invoice link - pick the person and send. Nothing opened? Use the link below, or install WhatsApp for Windows.' });
      } else if (target === 'whatsapp') {
        try { waWin.opener = null; } catch { /* ignore */ }
        waWin.location.href = (isPhone ? 'https://wa.me/?text=' : 'https://web.whatsapp.com/send?text=') + encodeURIComponent(text);
        setShareNote({ notice: 'WhatsApp opened with the invoice link - pick the person and send.' });
      } else if (waWin) {
        /* Gmail compose, subject and body filled in - type the customer's email and send */
        try { waWin.opener = null; } catch { /* ignore */ }
        waWin.location.href = 'https://mail.google.com/mail/?view=cm&fs=1&su=' + encodeURIComponent(shareSubject)
          + '&body=' + encodeURIComponent(text);
        setShareNote({ notice: 'Gmail opened with the invoice link - enter the customer\'s email and send.' });
      } else {
        setShareNote(shareEmail(shareSubject, text));
      }
      return;
    }
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: shareSubject, text: shareSubject });
        setShareNote({ notice: 'Invoice PDF shared.' });
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') { setShareNote(null); return; }   // share menu closed
      /* anything else (e.g. the click is too old to share from) - fall through to download */
    }
    /* fallback: download, then open the chosen app */
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = pdfName; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    const attach = 'PDF downloaded as ' + pdfName + ' - attach it from your Downloads folder.';
    const note = target === 'whatsapp' ? shareWhatsApp(shareSubject + ' - invoice PDF attached.')
      : target === 'email' ? shareEmail(shareSubject, 'Please find the invoice ' + (doc.invoiceNo || '') + ' attached.')
        : await shareInstagram(shareSubject, shareSubject);
    setShareNote(note && note.error ? note : { notice: attach });
  }
  /* the whole-rupee correction between the lines and what was charged */
  const roundOff = r2(netAmount - shipping - netSum);
  const pcs = r2(items.filter((it) => kindOf(it) === 'PC').reduce((a, it) => a + lineQty(it), 0));
  const mtr = r2(items.filter((it) => kindOf(it) === 'MTR').reduce((a, it) => a + lineQty(it), 0));
  const changeReturn = Math.max(0, Number(doc.paid || 0) - Math.max(0, doc.exchangeSettlementAmount ?? netAmount));
  const loyaltyPointsEarned = Number.isFinite(Number(doc.loyaltyPointsEarned))
    ? Number(doc.loyaltyPointsEarned)
    : 0;

  /* payment modes, one line per method that took money */
  const paidBy = new Map();
  (doc.payments || []).filter((p) => Number(p.amount || 0) > 0).forEach((p) => {
    const m = String(p.method || 'Other').trim() || 'Other';
    paidBy.set(m, (paidBy.get(m) || 0) + Number(p.amount || 0));
  });
  if (!paidBy.size && Number(doc.paid || 0) > 0) paidBy.set(doc.billingType || 'Cash', Number(doc.paid));

  /* TAX SUMMARY - one row per HSN, CGST and SGST (plus optional shipment SAC 9965) */
  const byHsn = new Map();
  items.forEach((it) => {
    const key = (it.hsn || '-') + '|' + Number(it.gst || 0);
    const row = byHsn.get(key) || { hsn: it.hsn || '-', rate: Number(it.gst || 0), taxable: 0, tax: 0, cgst: 0, sgst: 0, igst: 0 };
    const t = lineTax(it);
    row.taxable += lineNet(it) - t;
    row.tax += t;
    row.cgst += t / 2;
    row.sgst += t - t / 2;
    byHsn.set(key, row);
  });
  if (ship.enabled && ship.totalAmount > 0) {
    byHsn.set(`${SHIPMENT_SAC_CODE}|${ship.gstRate}|ship`, {
      hsn: `${SHIPMENT_SAC_CODE} (Ship)`,
      rate: ship.gstRate,
      taxable: ship.taxableAmount,
      tax: ship.totalGst,
      cgst: ship.cgst,
      sgst: ship.sgst,
      igst: ship.igst,
    });
  }
  const hsnRows = [...byHsn.values()];

  const terms = String(seller.terms || '').split(/\r?\n/).map((t) => t.trim()).filter(Boolean);
  const termLines = terms.length ? terms : DEFAULT_TERMS;
  const address = [seller.addressLine1, seller.addressLine2, seller.landmark].filter(Boolean).join(', ');
  const place = [seller.city, seller.zipCode].filter(Boolean).join(' - ');
  const phones = [seller.mobile, seller.alternate].filter(Boolean);

  const Rule = () => <div className="my-1 border-t border-dashed border-black" />;

  const paper = PAPER[format];

  return (
    <div className="flex flex-col items-center py-4">
      {/* screen-only controls - paper size on the left, print / close right */}
      <div
        className="no-print mb-3 flex flex-wrap items-center justify-between gap-2"
        style={{ width: paper ? paper.w + 'mm' : '80mm', maxWidth: '100%' }}
      >
        <div className="inline-flex overflow-hidden rounded border border-line" role="group" aria-label="Paper size">
          {FORMATS.map((f) => (
            <button
              key={f.k}
              type="button"
              aria-pressed={format === f.k}
              className={'px-2.5 py-1 text-[12px] font-semibold ' + (format === f.k ? 'bg-brand text-white' : 'bg-white text-inkmuted hover:bg-[#f3f4f6]')}
              onClick={() => pickFormat(f.k)}
            >
              {f.label}
            </button>
          ))}
        </div>
        {/* footer template picker (26-10-2026) - screen only */}
        <select
          className="rounded border border-line bg-white px-2 py-1 text-[12px]"
          title="Invoice footer"
          aria-label="Invoice footer"
          value={footerTpl ? footerPick : ''}
          onChange={(e) => pickFooter(e.target.value)}
        >
          <option value="">No footer</option>
          {footerTemplates.map((t) => <option key={t._id} value={t._id}>{t.templateName || 'Footer'}</option>)}
        </select>
        {/* With / Without image - A4 only (30-10-2026) - screen only */}
        {format === 'a4' && (
          <select
            className="rounded border border-line bg-white px-2 py-1 text-[12px]"
            title="Item photos on the A4 bill"
            aria-label="Item photos on the A4 bill"
            value={a4Images}
            onChange={(e) => pickA4Images(e.target.value)}
          >
            <option value="with">With image</option>
            <option value="without">Without image</option>
          </select>
        )}
        <div className="flex gap-2">
          {/* SHARE (user, 21-10-2026) - the same three buttons and the same
              message as the View POS screen (components/PosInvoiceView.jsx);
              screen-only, the printed bill is unchanged */}
          {/* the WhatsApp Web link button - HIDDEN (user, 27-10-2026);
              set SHOW_WHATSAPP_WEB_LINK to true to bring it back */}
          {SHOW_WHATSAPP_WEB_LINK && <button type="button" title="Share on WhatsApp Web" aria-label="Share on WhatsApp Web" className="flex h-9 w-9 items-center justify-center rounded bg-[#25D366] text-white hover:bg-[#1da851]" onClick={() => sharePdf('whatsapp')}><Icon name="whatsapp" size={18} /></button>}
          {/* DIRECT WHATSAPP (27-10-2026): type the customer's mobile, the PDF is sent from the shop's WhatsApp number */}
          {SHOW_WHATSAPP_SEND && <button type="button" title="Send the invoice PDF on WhatsApp" aria-label="Send the invoice PDF on WhatsApp" className="flex h-9 w-9 items-center justify-center rounded bg-[#25D366] text-white hover:bg-[#1da851]" onClick={() => { setShareNote(null); setWaBox({ to: doc.customerContact || '', error: '' }); }}><Icon name="whatsapp" size={18} /></button>}
          {/* DOWNLOAD (30-10-2026): the invoice in the picked size, saved as a PDF */}
          <button type="button" title="Download the invoice PDF" aria-label="Download the invoice PDF" disabled={downloading} className="flex h-9 w-9 items-center justify-center rounded bg-[#0d9488] text-white hover:bg-[#0b7c72] disabled:opacity-60" onClick={downloadInvoicePdf}>{downloading ? <span className="spin" /> : <Icon name="download" size={18} />}</button>
          {/* WHATSAPP APP (26-10-2026): the same link message, opened in the installed WhatsApp app.
              HIDDEN (user, 27-10-2026); set SHOW_WHATSAPP_APP to true to bring it back */}
          {SHOW_WHATSAPP_APP && <button type="button" title="Share on WhatsApp App" aria-label="Share on WhatsApp App" className="flex h-9 items-center justify-center gap-1 rounded bg-[#128C7E] px-2 text-[11px] font-bold text-white hover:bg-[#0e6f64]" onClick={() => sharePdf('whatsapp-app')}><Icon name="whatsapp" size={16} /> App</button>}
          {/* Instagram button removed (user, 22-10-2026) */}
          {/* the Gmail-with-link Email button - HIDDEN for now (user, 26-10-2026);
              set SHOW_GMAIL_EMAIL to true to bring it back */}
          {SHOW_GMAIL_EMAIL && <button type="button" title="Share by Email" aria-label="Share by Email" className="flex h-9 w-9 items-center justify-center rounded bg-brand text-white hover:opacity-90" onClick={() => sharePdf('email')}><Icon name="mail" size={18} /></button>}
          {/* DIRECT EMAIL (26-10-2026): type the customer's address, the PDF is sent from the shop's account */}
          <button type="button" title="Email the invoice PDF" aria-label="Email the invoice PDF" className="flex h-9 w-9 items-center justify-center rounded bg-brand text-white hover:opacity-90" onClick={() => { setShareNote(null); setEmailBox({ to: doc.customerEmail || '', error: '' }); }}><Icon name="mail" size={18} /></button>
          <button type="button" className="btn" onClick={() => { setPageSize(format); window.print(); }}><Icon name="printer" size={14} /> Print Invoice</button>
          <button type="button" className="btn border-danger bg-danger text-white hover:border-[#9f1d17] hover:bg-[#9f1d17]" title="Close" aria-label="Close" onClick={() => {
            /* Close goes back to the POS billing screen for this bill's
               business / location / year (user, 21-10-2026) */
            const idOf = (v) => String((v && v._id) || v || '');
            const q = new URLSearchParams({ business: idOf(doc.businessId), location: idOf(doc.locationId), finYear: doc.finYear || '' });
            // router.push('/admin/pos/add?' + q.toString());
            /* a bill made on the NEW layout (?from=new) goes back to the NEW
               layout; everything else to the old one as before (user, 31-12-2026) */
            let fromNew = false;
            try { fromNew = new URLSearchParams(window.location.search).get('from') === 'new'; } catch { /* old layout */ }
            router.push((fromNew ? '/admin/pos/new?' : '/admin/pos/add?') + q.toString());
          }}><Icon name="x" size={16} /></button>
        </div>
        {shareNote && (shareNote.error || shareNote.notice) && (
          <div className={'w-full text-right text-[11px] ' + (shareNote.error ? 'text-danger' : 'text-inkmuted')}>
            {shareNote.error || shareNote.notice}
          </div>
        )}
        {/* by-hand fallback when the browser did not launch the WhatsApp app */}
        {waAppUrl && (
          <div className="w-full text-right text-[11px]">
            <a href={waAppUrl} className="font-semibold text-brand underline">Open WhatsApp app</a>
          </div>
        )}
      </div>

      {/* DIRECT WHATSAPP BOX (27-10-2026) - screen only, never printed */}
      {waBox && (
        <div className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!waSending) setWaBox(null); }}>
          <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-1 text-[15px] font-bold">Send invoice {doc.invoiceNo || ''} on WhatsApp</div>
            <div className="mb-3 text-[12px] text-inkmuted">The invoice PDF is sent straight to this WhatsApp number.</div>
            <label className="f-label">Customer mobile number</label>
            <input
              type="tel"
              className="f-input w-full"
              placeholder="9876543210"
              autoFocus
              value={waBox.to}
              disabled={waSending}
              onChange={(e) => setWaBox((b) => ({ ...b, to: e.target.value, error: '' }))}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendInvoiceWhatsApp(); } }}
            />
            <div className="mt-1 text-[11px] text-inkmuted">10-digit number, or with country code (91 is added automatically).</div>
            {waBox.error && <div className="f-err mt-1">{waBox.error}</div>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn" disabled={waSending} onClick={() => setWaBox(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={waSending} onClick={sendInvoiceWhatsApp}>
                {waSending ? 'Sending...' : <><Icon name="whatsapp" size={14} /> Send</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DIRECT EMAIL BOX (26-10-2026) - screen only, never printed */}
      {emailBox && (
        <div className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!emailSending) setEmailBox(null); }}>
          <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-1 text-[15px] font-bold">Email invoice {doc.invoiceNo || ''}</div>
            <div className="mb-3 text-[12px] text-inkmuted">The invoice PDF is sent straight to this address as an attachment.</div>
            <label className="f-label">Customer email</label>
            <input
              type="email"
              className="f-input w-full"
              placeholder="customer@example.com"
              autoFocus
              value={emailBox.to}
              disabled={emailSending}
              onChange={(e) => setEmailBox((b) => ({ ...b, to: e.target.value, error: '' }))}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendInvoiceEmail(); } }}
            />
            {emailBox.error && <div className="f-err mt-1">{emailBox.error}</div>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn" disabled={emailSending} onClick={() => setEmailBox(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={emailSending} onClick={sendInvoiceEmail}>
                {emailSending ? 'Sending...' : <><Icon name="mail" size={14} /> Send</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINTING (user, 15-10-2026 - it printed blank). globals.css hides
          `body > *:not(.print-doc)` at print time, which removes the whole
          app shell - and this invoice with it, since it sits inside the
          shell. That rule is a teammate's and other print screens rely on
          it, so it is not touched. Instead the document is rendered twice:
          on screen inside the page (.pos-screen, never printed), and as a
          print-only copy portalled straight under <body> as
          `.print-doc.pos-print-copy`, which that rule keeps. */}
      {(() => {
        const docEl = paper ? (
        <SheetInvoice
          paper={paper}
          doc={doc}
          seller={seller}
          items={items}
          when={when}
          billDate={billDate}
          address={address}
          place={place}
          phones={phones}
          termLines={termLines}
          footerTpl={footerTpl}
          showImages={format === 'a4' && a4Images === 'with'}
          paidBy={paidBy}
          changeReturn={changeReturn}
          totals={{ netSum, mrpSum, discSum, taxSum, taxable, cgst, sgst, igst, shipping, ship, netAmount, roundOff, pcs, mtr,
            exchangeSettlementAmount: doc.exchangeSettlementAmount, exchangeRefundAmount: doc.exchangeRefundAmount }}
          hsnRows={hsnRows}
        />
        ) : (
      <main className="pos-receipt w-[80mm] bg-white px-2 py-3 text-[10.5px] leading-snug text-black shadow print:shadow-none">
        {/* ------------------------------------------------ letterhead -- */}
        <div className="text-center">
          {/* {showLogoFor(seller.name || doc.businessName) && <img src={LOGO} alt={seller.name || 'Logo'} className="mx-auto mb-1 w-[62mm]" />} */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {showLogoFor(seller.name || doc.businessName) && <img src={LOGO_THERMAL} alt={seller.name || 'Logo'} className="mx-auto mb-1 w-[62mm]" />}
          {/* second logo (posinvoice-temp1.png) removed (user, 26-10-2026):
              <img src={LOGO2} alt="" className="mx-auto mb-1 w-[50mm]" /> */}
          <div className="text-[8.5px] tracking-[0.15em]">{TAGLINE}</div>
          <div className="mt-1 text-[12px] font-bold">{seller.name || doc.businessName}</div>
          {address && <div>{address}</div>}
          {place && <div>{place}</div>}
          {phones.length > 0 && <div>Ph: {phones.join(' / ')}</div>}
          {seller.gstin && <div className="font-bold">GSTIN: {seller.gstin}</div>}
          <div className="mt-1 text-[14px] font-bold">GST Invoice</div>
        </div>

        {/* ------------------------------------------- bill particulars -- */}
        <div className="mt-1 grid grid-cols-2 gap-x-2">
          <div>SP: {doc.salesPersonName || '-'}</div>
          <div className="text-right">Inv #: <b>{doc.invoiceNo || '-'}</b></div>
          <div>Counter: {doc.counterName || '-'}</div>
          <div className="text-right">Date: {billDate.toLocaleDateString('en-GB')}</div>
          <div />
          <div className="text-right">Time: {when.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
        </div>
        <div className="mt-1">
          <div>Customer: {doc.customerName || 'Walk-in Customer'}{doc.customerContact ? ' (' + doc.customerContact + ')' : ''}</div>
          {doc.customerAddress && <div>Address: {doc.customerAddress}</div>}
          {doc.customerGstn && <div>GSTIN: {doc.customerGstn}</div>}
        </div>

        {/* ------------------------------------------------------ items -- */}
        <Rule />
        <div className="grid grid-cols-[6mm_1fr_9mm_15mm] font-bold">
          <span>Sl.</span><span>Description</span><span className="text-right">GST</span><span className="text-right">HSN</span>
        </div>
        <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] font-bold">
          <span>Qty</span><span>Bar Code</span><span className="text-right">RSP</span><span className="text-right">Disc%</span><span className="text-right">Net Amt</span>
        </div>
        <Rule />
        {items.map((it, i) => (
          <div key={i} className="mb-1">
            <div className="grid grid-cols-[6mm_1fr_9mm_15mm]">
              <span>{i + 1}</span>
              <span className="break-words font-semibold">{it.isReturn ? '[RETURN] ' : ''}{it.description || it.itemName || it.name || it.itemCode || '-'}</span>
              <span className="text-right">{r2(it.gst)}%</span>
              <span className="text-right">{it.hsn || '-'}</span>
            </div>
            <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm]">
              <span>{qtyText(lineQty(it))}</span>
              <span className="break-all">{it.barcodeNo || it.barcode || '-'}</span>
              <span className="text-right">{lineMoney(it.rsp)}</span>
              <span className="text-right">{r2(it.discountPct)}</span>
              <span className="text-right">{lineMoney(lineNet(it))}</span>
            </div>
          </div>
        ))}
        <Rule />
        {/* same columns as the Qty / Bar Code / MRP / Disc% / Net Amt line,
            so the MRP total, the discount amount and the net total sit
            under their headings */}
        <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] font-bold">
          <span className="col-span-2">Totals &nbsp; Pc(s) {qtyText(pcs)} &nbsp; Mtr {qtyText(mtr)}</span>
          <span className="whitespace-nowrap text-right">{lineMoney(mrpSum)}</span>
          <span className="whitespace-nowrap text-right">{lineMoney(discSum)}</span>
          <span className="whitespace-nowrap text-right">{lineMoney(netSum)}</span>
        </div>
        {/* captions, because the figure under Disc% here is an AMOUNT */}
        <div className="grid grid-cols-[9mm_1fr_13mm_9mm_16mm] whitespace-nowrap text-[8px]">
          <span className="col-span-2" />
          <span className="text-right">RSP</span>
          <span className="text-right">Disc Amt</span>
          <span className="text-right">Net Amt</span>
        </div>
        <Rule />

        {/* ------------------------------- payment modes | tax figures -- */}
        <div className="grid grid-cols-2 gap-x-3">
          <div>
            <div className="font-bold">Payment Mode:</div>
            {[...paidBy.entries()].map(([m, a]) => (
              <div key={m} className="flex justify-between gap-1"><span className="truncate">{m}</span><span>{ship.enabled ? inr(a) : inr0(a)}</span></div>
            ))}
            {doc.exchangeRefundAmount > 0 && (
              <div className="flex justify-between gap-1"><span>Exchange Refund Paid</span><span>{inr(doc.exchangeRefundAmount)}</span></div>
            )}
            {changeReturn > 0 && (
              <div className="flex justify-between gap-1"><span>Refund</span><span>{ship.enabled ? inr(changeReturn) : inr0(changeReturn)}</span></div>
            )}
            {Number(doc.sellDue || 0) > 0 && (
              <div className="flex justify-between gap-1"><span>Due</span><span>{ship.enabled ? inr(doc.sellDue) : inr0(doc.sellDue)}</span></div>
            )}
          </div>
          <div>
            {ship.enabled && ship.totalAmount > 0 ? (
              <>
                <div className="flex justify-between gap-1"><span>Product Sub</span><span>{inr(netSum)}</span></div>
                <div className="flex justify-between gap-1"><span>Ship Taxable - {ship.providerLabel}</span><span>{inr(ship.taxableAmount)}</span></div>
                {ship.igst > 0 ? (
                  <div className="flex justify-between gap-1"><span>Ship IGST {r2(ship.gstRate)}%</span><span>{inr(ship.igst)}</span></div>
                ) : ship.totalGst > 0 ? (
                  <>
                    <div className="flex justify-between gap-1"><span>Ship CGST {r2(ship.gstRate / 2)}%</span><span>{inr(ship.cgst)}</span></div>
                    <div className="flex justify-between gap-1"><span>Ship SGST {r2(ship.gstRate / 2)}%</span><span>{inr(ship.sgst)}</span></div>
                  </>
                ) : null}
                <div className="flex justify-between gap-1"><span>Ship GST</span><span>{inr(ship.totalGst)}</span></div>
                <div className="flex justify-between gap-1 font-semibold"><span>Total Ship</span><span>{inr(ship.totalAmount)}</span></div>
              </>
            ) : (
              shipping > 0 && <div className="flex justify-between gap-1"><span>Shipping</span><span>{inr(shipping)}</span></div>
            )}
            <div className="flex justify-between gap-1"><span>Taxable Val</span><span>{inr(taxable)}</span></div>
            <div className="flex justify-between gap-1"><span>CGST</span><span>{inr(cgst)}</span></div>
            <div className="flex justify-between gap-1"><span>SGST</span><span>{inr(sgst)}</span></div>
            {igst > 0 && <div className="flex justify-between gap-1"><span>IGST</span><span>{inr(igst)}</span></div>}
            <div className="flex justify-between gap-1"><span>Round Off</span><span>{inr(roundOff)}</span></div>
            <div className="flex justify-between gap-1 border-t border-black font-bold"><span>Net Amt</span><span>{ship.enabled || doc.exchangeSettlementAmount != null ? inr(netAmount) : inr0(netAmount)}</span></div>
          </div>
        </div>
        {loyaltyPointsEarned > 0 && (
          <div className="mt-0.5 text-[9.5px] font-bold">
            LOYALTY POINTS EARNED: {loyaltyPointsEarned}
          </div>
        )}

        {/* ---------------------------------------------- tax summary -- */}
        <Rule />
        <div className="text-center font-bold">TAX SUMMARY</div>
        <table className="mt-0.5 w-full border-collapse text-[9.5px]">
          <thead>
            <tr className="border-y border-black">
              <th className="text-left">HSN</th>
              <th className="text-right">Taxable</th>
              <th className="text-right">CGST</th>
              <th className="text-right">SGST</th>
              <th className="text-right">Total Tax</th>
            </tr>
          </thead>
          <tbody>
            {hsnRows.map((h) => (
              <tr key={h.hsn + h.rate}>
                <td>{h.hsn}</td>
                <td className="text-right">{inr(h.taxable)}</td>
                <td className="text-right">{h.igst > 0 ? '0%' : `${r2(h.rate / 2)}%`} {inr(h.cgst)}</td>
                <td className="text-right">{h.igst > 0 ? `${r2(h.rate)}%I` : `${r2(h.rate / 2)}%`} {inr(h.igst > 0 ? h.igst : h.sgst)}</td>
                <td className="text-right">{inr(h.tax)}</td>
              </tr>
            ))}
            <tr className="border-t border-black font-bold">
              <td>Totals</td>
              <td className="text-right">{inr(taxable)}</td>
              <td className="text-right">{inr(cgst)}</td>
              <td className="text-right">{inr(igst > 0 ? sgst + igst : sgst)}</td>
              <td className="text-right">{inr(taxSum)}</td>
            </tr>
          </tbody>
        </table>

        {/* ------------------------------------------------- footer -- */}
        <Rule />
        <div className="text-center font-bold">{THANK_YOU}</div>
        <div className="mt-1">
          <div className="font-bold">Terms &amp; Conditions:</div>
          {termLines.map((t, i) => <div key={i}>{t}</div>)}
        </div>
        {/* the bill's own barcode - the invoice number, scannable to find
            this sale (removed 06-10-2026, back by request 13-10-2026) */}
        <div className="mt-2 flex justify-center">
          <BarcodeSvg value={doc.invoiceNo || ''} height={40} width={1.6} displayValue fontSize={13} className="block h-[16mm] w-[62mm]" />
        </div>
        <div className="mt-2 text-center text-[12px] font-bold">{FOOTER_NOTE}</div>
        {/* chosen footer template, added after everything (26-10-2026) */}
        <FooterTemplateBlock tpl={footerTpl} />
      </main>
        );
        return (
          <>
            <div className="pos-screen no-print">{docEl}</div>
            {mounted && createPortal(<div className="print-doc pos-print-copy">{docEl}</div>, document.body)}
          </>
        );
      })()}

      {/* an 80 mm roll, no page margins - scoped to this screen only */}
      <style jsx global>{`
        /* TrueType receipt face (user, 12-10-2026): Arial Narrow, then Arial
           Unicode MS, then the closest metric-compatible stand-ins on
           machines without them (Liberation Sans Narrow on Linux, Arial).
           The A5 / A4 sheets use the same face. */
        .pos-receipt, .pos-sheet {
          font-family: 'Arial Narrow', 'Arial Unicode MS', 'Liberation Sans Narrow', 'Nimbus Sans Narrow', Arial, 'Liberation Sans', sans-serif;
          font-stretch: condensed;
        }
        /* the print-only copy (see the PRINTING note above) never shows on
           screen */
        @media screen {
          .pos-print-copy { display: none !important; }
        }
        @media print {
          /* the page SIZE is set by setPageSize() from the receipt's
             measured height; this is only the fallback margin */
          @page { margin: 0; }
          /* globals.css gives every .print-doc width 100% / no padding; the
             copy's own wrapper takes that, the receipt / sheet inside keep
             their paper size - two classes, so these win over one */
          .print-doc.pos-print-copy { padding: 0 !important; margin: 0 !important; }
          .pos-print-copy .pos-receipt { width: 80mm !important; padding: 2mm !important; margin: 0 auto !important; box-shadow: none !important; }
          .pos-print-copy .pos-sheet { margin: 0 auto !important; min-height: 0 !important; box-shadow: none !important; }
          /* centred on the sheet: on an 80mm roll it fills the width
             anyway, but a printer that ignores @page size (an A4 printer,
             "Save as PDF") used to put the receipt in the left corner -
             globals.css pins .print-doc at inset 0, and margin auto with
             the fixed width centres it between those edges */
          .pos-receipt { width: 80mm !important; padding: 2mm !important; margin: 0 auto !important; }
          /* the A5 / A4 sheet keeps its paper width and padding; its height
             is left free (no bottom inset) so a long bill runs on to a
             second page instead of being cut at one */
          .pos-sheet { bottom: auto !important; margin: 0 auto !important; min-height: 0 !important; box-shadow: none !important; }
          .pos-sheet thead { display: table-header-group; }
          .pos-sheet tr { break-inside: avoid; }
        }
      `}</style>
    </div>
  );
}

/* ==========================================================================
   A5 / A4 GST INVOICE - EXACTLY the receipt's details, nothing added
   (user, 13-10-2026), laid out as a page: letterhead, customer beside the
   bill particulars, one ruled table of lines, payments beside the tax
   figures, the HSN tax summary, then the thank-you line, terms and the
   footer note. Same figures and rounding as the receipt: whole rupees for
   MRP / Net Amt / payments, paise for the tax figures. A5 is the same
   layout at a smaller type size.
   ========================================================================== */
function SheetInvoice({
  paper, doc, seller, items, when, billDate, address, place, phones, termLines,
  paidBy, changeReturn, totals: t, hsnRows, footerTpl = null, showImages = false,
}) {
  /* the items' saved photos, once each, for the top-right corner (A4, 30-10-2026);
     smaller as there are more, so the corner never grows past the letterhead */
  const photos = showImages
    ? [...new Set(items.map((it) => String(it.image || '').trim()).filter(Boolean))].slice(0, 12)
    : [];
  const photoMm = photos.length <= 2 ? 26 : photos.length <= 4 ? 19 : photos.length <= 6 ? 15 : 12;
  /* No boxes (client, 19-10-2026): laid out like the 4-inch bill - centred
     letterhead, dashed rules between sections, rows without cell borders.
     The content is exactly what this sheet printed. A5 / A4 only; the 4-inch
     receipt above is frozen and untouched. */
  const th = 'px-1.5 py-1 font-bold';
  const td = 'px-1.5 py-0.5 align-top';
  const Rule = () => <div className="my-1.5 border-t border-dashed border-black" />;
  const Line = ({ label, children }) => (
    <div className="flex justify-between gap-2"><span>{label}</span><span>{children}</span></div>
  );
  const sellerName = seller.name || doc.businessName || '';
  const loyaltyPointsEarned = Number.isFinite(Number(doc.loyaltyPointsEarned))
    ? Number(doc.loyaltyPointsEarned)
    : 0;

  return (
    <main
      className="pos-sheet bg-white leading-snug text-black shadow"
      style={{
        width: paper.w + 'mm',
        minHeight: paper.h + 'mm',
        padding: paper.pad + 'mm',
        fontSize: paper.font + 'px',
      }}
    >
      {/* ------------------------------------------------ letterhead -- */}
      <div className="relative text-center">
        {/* item photos, top right - A4 "With image" only (30-10-2026); placed
            over the corner so the centred letterhead does not move. A photo
            that does not load is hidden. */}
        {photos.length > 0 && (
          <div
            className="absolute right-0 top-0 flex flex-wrap justify-end"
            style={{ gap: '1.5mm', maxWidth: (photoMm * 3 + 3) + 'mm' }}
          >
            {photos.map((src) => (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                key={src}
                src={src}
                alt=""
                className="rounded border border-black/20 object-cover"
                style={{ width: photoMm + 'mm', height: photoMm + 'mm' }}
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            ))}
          </div>
        )}
        {/* both logos in one row, centred (user, 19-10-2026) */}
        <div className="flex items-center justify-center" style={{ gap: paper.w * 0.05 + 'mm' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {showLogoFor(sellerName) && <img src={LOGO} alt={sellerName || 'Logo'} style={{ width: paper.w * 0.32 + 'mm' }} />}
          {/* second logo (posinvoice-temp1.png) removed (user, 26-10-2026):
              <img src={LOGO2} alt="" style={{ width: paper.w * 0.32 + 'mm' }} /> */}
        </div>
        <div className="mt-0.5 tracking-[0.15em]" style={{ fontSize: '0.75em' }}>{TAGLINE}</div>
        <div className="mt-1 font-bold" style={{ fontSize: '1.35em' }}>{sellerName}</div>
        {address && <div>{address}</div>}
        {place && <div>{place}</div>}
        {phones.length > 0 && <div>Ph: {phones.join(' / ')}</div>}
        {seller.gstin && <div className="font-bold">GSTIN: {seller.gstin}</div>}
        <div className="mt-1 font-bold tracking-wide" style={{ fontSize: '1.3em' }}>GST Invoice</div>
      </div>

      {/* --------------------------------- customer | bill particulars -- */}
      <Rule />
      <div className="grid grid-cols-2 gap-x-6">
        <div>
          <div>Customer: {doc.customerName || 'Walk-in Customer'}{doc.customerContact ? ' (' + doc.customerContact + ')' : ''}</div>
          {doc.customerAddress && <div>Address: {doc.customerAddress}</div>}
          {doc.customerGstn && <div>GSTIN: {doc.customerGstn}</div>}
        </div>
        <div className="grid grid-cols-[auto_1fr] justify-end gap-x-2">
          <span>Inv #</span><b>: {doc.invoiceNo || '-'}</b>
          <span>Date</span><span>: {billDate.toLocaleDateString('en-GB')}</span>
          <span>Time</span><span>: {when.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
          <span>Counter</span><span>: {doc.counterName || '-'}</span>
          <span>SP</span><span>: {doc.salesPersonName || '-'}</span>
        </div>
      </div>

      {/* ------------------------------------------------------ items -- */}
      <table className="mt-1.5 w-full border-collapse">
        <thead>
          <tr className="border-y border-dashed border-black">
            {/* the client's order for A5 / A4 (19-10-2026): Sl, Item
                Description, Barcode, Qty, HSN, GST, MRP, Disc%, Disc Amt,
                Net Amt. The 4-inch receipt is frozen and keeps its own. */}
            <th className={th + ' text-left'} style={{ width: '5%' }}>Sl.</th>
            <th className={th + ' text-left'}>Item Description</th>
            <th className={th + ' text-left'} style={{ width: '12%' }}>Barcode</th>
            <th className={th + ' text-right'} style={{ width: '6%' }}>Qty</th>
            <th className={th + ' text-center'} style={{ width: '10%' }}>HSN</th>
            <th className={th + ' text-right'} style={{ width: '6%' }}>GST</th>
            <th className={th + ' text-right'} style={{ width: '9%' }}>RSP</th>
            <th className={th + ' text-right'} style={{ width: '7%' }}>Disc%</th>
            <th className={th + ' text-right'} style={{ width: '9%' }}>Disc Amt</th>
            <th className={th + ' text-right'} style={{ width: '10%' }}>Net Amt</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it, i) => (
            <tr key={i}>
              <td className={td}>{i + 1}</td>
              <td className={td + ' font-semibold'}>{it.isReturn ? '[RETURN] ' : ''}{it.description || it.itemName || it.name || it.itemCode || '-'}</td>
              <td className={td}>{it.barcodeNo || it.barcode || '-'}</td>
              <td className={td + ' text-right'}>{qtyText(lineQty(it))}</td>
              <td className={td + ' text-center'}>{it.hsn || '-'}</td>
              <td className={td + ' text-right'}>{r2(it.gst)}%</td>
              <td className={td + ' text-right'}>{lineMoney(it.rsp)}</td>
              <td className={td + ' text-right'}>{r2(it.discountPct)}</td>
              <td className={td + ' text-right'}>{lineMoney(lineDisc(it))}</td>
              <td className={td + ' text-right'}>{lineMoney(lineNet(it))}</td>
            </tr>
          ))}
          {/* MRP, discount and net totals under their own headings */}
          <tr className="border-y border-dashed border-black font-bold">
            <td className={td} colSpan={6}>Totals &nbsp; Pc(s) {qtyText(t.pcs)} &nbsp; Mtr {qtyText(t.mtr)}</td>
            <td className={td + ' text-right'}>{lineMoney(t.mrpSum)}</td>
            <td className={td} />
            <td className={td + ' text-right'}>{lineMoney(t.discSum)}</td>
            <td className={td + ' text-right'}>{lineMoney(t.netSum)}</td>
          </tr>
        </tbody>
      </table>

      {/* ------------------------------- payment modes | tax figures -- */}
      <div className="mt-1.5 grid grid-cols-2 gap-x-8">
        <div>
          <div className="font-bold">Payment Mode:</div>
          {[...paidBy.entries()].map(([m, a]) => <Line key={m} label={m}>{t.ship?.enabled ? inr(a) : inr0(a)}</Line>)}
          {t.exchangeRefundAmount > 0 && <Line label="Exchange Refund Paid">{inr(t.exchangeRefundAmount)}</Line>}
          {changeReturn > 0 && <Line label="Refund">{t.ship?.enabled ? inr(changeReturn) : inr0(changeReturn)}</Line>}
          {Number(doc.sellDue || 0) > 0 && <Line label="Due">{t.ship?.enabled ? inr(doc.sellDue) : inr0(doc.sellDue)}</Line>}
        </div>
        <div>
          {t.ship?.enabled && t.ship.totalAmount > 0 ? (
            <>
              <Line label="Product Subtotal">{inr(t.netSum)}</Line>
              <Line label={`Shipment Taxable Value – ${t.ship.providerLabel}`}>{inr(t.ship.taxableAmount)}</Line>
              {t.ship.igst > 0 ? (
                <Line label={`Shipment IGST ${r2(t.ship.gstRate)}%`}>{inr(t.ship.igst)}</Line>
              ) : t.ship.totalGst > 0 ? (
                <>
                  <Line label={`Shipment CGST ${r2(t.ship.gstRate / 2)}%`}>{inr(t.ship.cgst)}</Line>
                  <Line label={`Shipment SGST ${r2(t.ship.gstRate / 2)}%`}>{inr(t.ship.sgst)}</Line>
                </>
              ) : null}
              <Line label="Shipment GST">{inr(t.ship.totalGst)}</Line>
              <div className="font-semibold"><Line label="Total Shipment Charges">{inr(t.ship.totalAmount)}</Line></div>
            </>
          ) : (
            t.shipping > 0 && <Line label="Shipping">{inr(t.shipping)}</Line>
          )}
          <Line label="Taxable Val">{inr(t.taxable)}</Line>
          <Line label="CGST">{inr(t.cgst)}</Line>
          <Line label="SGST">{inr(t.sgst)}</Line>
          {t.igst > 0 && <Line label="IGST">{inr(t.igst)}</Line>}
          <Line label="Round Off">{inr(t.roundOff)}</Line>
          <div className="mt-0.5 flex justify-between gap-2 border-t border-black pt-0.5 font-bold" style={{ fontSize: '1.2em' }}>
            <span>Final Payable</span><span>{t.ship?.enabled || t.exchangeSettlementAmount != null ? inr(t.netAmount) : inr0(t.netAmount)}</span>
          </div>
        </div>
      </div>
      {loyaltyPointsEarned > 0 && (
        <div className="mt-1 font-bold" style={{ fontSize: '0.9em' }}>
          LOYALTY POINTS EARNED: {loyaltyPointsEarned}
        </div>
      )}

      {/* ---------------------------------------------- tax summary -- */}
      <Rule />
      <div className="text-center font-bold">TAX SUMMARY</div>
      <table className="mt-0.5 w-full border-collapse">
        <thead>
          <tr className="border-y border-black">
            <th className={th + ' text-left'} rowSpan={2}>HSN</th>
            <th className={th + ' text-right'} rowSpan={2}>Taxable Value</th>
            <th className={th + ' text-center'} colSpan={2}>CGST</th>
            <th className={th + ' text-center'} colSpan={2}>SGST</th>
            <th className={th + ' text-right'} rowSpan={2}>Total Tax</th>
          </tr>
          <tr className="border-b border-black">
            <th className={th + ' text-right'}>Rate</th>
            <th className={th + ' text-right'}>Amount</th>
            <th className={th + ' text-right'}>Rate</th>
            <th className={th + ' text-right'}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {hsnRows.map((h) => (
            <tr key={h.hsn + h.rate}>
              <td className={td}>{h.hsn}</td>
              <td className={td + ' text-right'}>{inr(h.taxable)}</td>
              <td className={td + ' text-right'}>{h.igst > 0 ? '0%' : `${r2(h.rate / 2)}%`}</td>
              <td className={td + ' text-right'}>{inr(h.cgst)}</td>
              <td className={td + ' text-right'}>{h.igst > 0 ? `${r2(h.rate)}% (IGST)` : `${r2(h.rate / 2)}%`}</td>
              <td className={td + ' text-right'}>{inr(h.igst > 0 ? h.igst : h.sgst)}</td>
              <td className={td + ' text-right'}>{inr(h.tax)}</td>
            </tr>
          ))}
          <tr className="border-t border-black font-bold">
            <td className={td}>Totals</td>
            <td className={td + ' text-right'}>{inr(t.taxable)}</td>
            <td className={td} />
            <td className={td + ' text-right'}>{inr(t.cgst)}</td>
            <td className={td} />
            <td className={td + ' text-right'}>{inr(t.igst > 0 ? t.sgst + t.igst : t.sgst)}</td>
            <td className={td + ' text-right'}>{inr(t.taxSum)}</td>
          </tr>
        </tbody>
      </table>

      {/* ------------------------------------------------- footer -- */}
      <Rule />
      <div className="text-center font-bold">{THANK_YOU}</div>
      <div className="mt-1" style={{ breakInside: 'avoid' }}>
        <div className="font-bold">Terms &amp; Conditions:</div>
        {termLines.map((line, i) => <div key={i}>{line}</div>)}
      </div>
      {/* the bill's barcode, as on the receipt */}
      <div className="mt-2 flex justify-center">
        <BarcodeSvg value={doc.invoiceNo || ''} height={40} width={1.8} displayValue fontSize={13} className="block h-[16mm] w-[70mm]" />
      </div>
      <div className="mt-2 text-center font-bold" style={{ fontSize: '1.1em' }}>{FOOTER_NOTE}</div>
      {/* chosen footer template, added after everything (26-10-2026) */}
      <FooterTemplateBlock tpl={footerTpl} />
    </main>
  );
}

/* THE INVOICE FOOTER TEMPLATE (26-10-2026), from Masters -> POS Footer
   Templates. Sits after the last line of the bill, inside the same paper
   width, so nothing above it moves. Renders nothing when none is picked.

   ONE TEMPLATE, ALL LINKS (user, 26-10-2026): no Template 1 / 2 any more -
   every link the template has is shown, one clickable line each (screen
   and shared PDF; paper cannot be clicked), in the form's order. */
function FooterTemplateBlock({ tpl }) {
  if (!tpl) return null;
  const links = [
    [tpl.reviewUrl, tpl.reviewText || 'Review us on Google'],
    /* only the E-commerce Name as typed - no "Shop online:" prefix (user, 26-10-2026) */
    [tpl.ecommerceUrl, tpl.ecommerceName || tpl.ecommerceUrl],
    [tpl.instagramUrl, tpl.instagramText || 'Follow us on Instagram'],
    [tpl.communityUrl, tpl.communityText || 'Join our Community'],
  ].filter(([url]) => url);
  if (!links.length) return null;
  return (
    <div className="mt-2 border-t border-dashed border-black pt-2 text-center font-bold">
      {links.map(([url, text], i) => (
        <div key={i} className={i ? 'mt-1' : undefined}>
          <a href={url} target="_blank" rel="noopener noreferrer" className="text-black underline">{text}</a>
        </div>
      ))}
    </div>
  );
}

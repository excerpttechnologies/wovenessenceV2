// // 'use client';
// // import { useEffect, useState } from 'react';
// // import Icon from './Icon';
// // import { useScope } from './ScopeContext';

// // /* Barcode Report, opened for ONE barcode.

// //    The Master Stock Report links every barcode number here, so this is the
// //    "what happened to this piece" screen: the item it is, what it cost and
// //    sells for, where it came from, and every movement it has been part of.

// //    The list form of the Barcode Report - many barcodes for one item code -
// //    stays where it was; this renders instead only when ?barcodeNo= is present.
// //    See app/admin/reports/barcode-report/page.jsx. */

// // const money = (v) => (v === null || v === undefined || v === '' ? '-' : Number(v).toFixed(2));
// // const text = (v) => (v === null || v === undefined || String(v).trim() === '' ? '-' : String(v));
// // const when = (v) => (v ? new Date(v).toLocaleString('en-GB') : '-');

// // /* One labelled value. The label sits above its value so a long branch name
// //    does not push the column out of shape. */
// // function Cell({ label, value, wide = false }) {
// //   return (
// //     <div className={'px-4 py-3 ' + (wide ? 'sm:col-span-2' : '')}>
// //       <div className="text-[11px] uppercase tracking-wide text-inkmuted">{label}</div>
// //       <div className="mt-0.5 text-[13.5px] text-ink">{value}</div>
// //     </div>
// //   );
// // }

// // /* A band of the card: its name down the left, its values to the right. */
// // function Band({ title, children, last = false }) {
// //   return (
// //     <div className={'grid grid-cols-1 sm:grid-cols-[160px_1fr] ' + (last ? '' : 'border-b border-line')}>
// //       <div className="bg-[#f4f7fb] px-4 py-3 text-[12px] font-semibold uppercase tracking-wide text-inkmuted">
// //         {title}
// //       </div>
// //       <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-y-0">
// //         {children}
// //       </div>
// //     </div>
// //   );
// // }

// // export default function BarcodeDetailView({ barcodeNo, onBack }) {
// //   const { business } = useScope();
// //   const [data, setData] = useState(null);
// //   const [error, setError] = useState('');
// //   const [loading, setLoading] = useState(true);

// //   useEffect(() => {
// //     if (!barcodeNo) return undefined;

// //     let off = false;
// //     setLoading(true);
// //     setError('');

// //     const qs = new URLSearchParams({ barcodeNo, business: business || '' });
// //     fetch('/api/reports/barcode-detail?' + qs, { cache: 'no-store' })
// //       .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
// //       .then(({ ok, d }) => {
// //         if (off) return;
// //         if (!ok) { setError(d.error || 'Could not load that barcode.'); setData(null); return; }
// //         setData(d);
// //       })
// //       .catch(() => { if (!off) setError('Could not reach the server.'); })
// //       .finally(() => { if (!off) setLoading(false); });

// //     /* the guard the suggestion box needed too: a slow answer for a barcode
// //        the operator has already navigated away from must not paint over the
// //        one they are looking at now */
// //     return () => { off = true; };
// //   }, [barcodeNo, business]);

// //   if (loading) return <div className="card"><div className="card-body">Loading barcode {barcodeNo}...</div></div>;
// //   if (error) {
// //     return (
// //       <div className="card">
// //         <div className="card-body">
// //           <div className="flash flash-err">{error}</div>
// //           <button type="button" className="btn mt-3" onClick={onBack}>
// //             <Icon name="back" size={14} /> Back to Barcode Report
// //           </button>
// //         </div>
// //       </div>
// //     );
// //   }

// //   const d = data?.detail || {};
// //   const rows = data?.movements || [];

// //   return (
// //     <>
// //       <div className="card">
// //         <div className="card-head flex items-center justify-between">
// //           <span className="card-title"><Icon name="barcode" size={15} /> Details</span>
// //           <button type="button" className="btn" onClick={onBack}>
// //             <Icon name="back" size={14} /> Back
// //           </button>
// //         </div>

// //         <div className="card-body">
// //           <div className="flex flex-col gap-4 lg:flex-row">
// //             <div className="min-w-0 flex-1 overflow-hidden rounded border border-line">
// //               <Band title="Item Info">
// //                 <Cell label="Item Name" value={text(d.itemName)} />
// //                 <Cell label="Item Code" value={text(d.itemCode)} />
// //                 <Cell label="Barcode Number" value={text(d.barcodeNo)} />
// //                 <Cell label="Description" value={text(d.description)} />
// //                 <Cell label="HSN" value={text(d.hsn)} />
// //                 <Cell label="GST %" value={text(d.gst)} />
// //                 <Cell label="UOM" value={text(d.uom)} />
// //                 <Cell label="Status" value={text(d.status)} />
// //                 <Cell label="Quantity" value={text(d.quantity)} />
// //               </Band>

// //               <Band title="Price Info">
// //                 <Cell label="Purchase Rate" value={money(d.purchaseRate)} />
// //                 <Cell label="RSP" value={money(d.rsp)} />
// //                 <Cell label="Offer Price" value={money(d.offerPrice)} />
// //                 <Cell label="WSP" value={money(d.wsp)} />
// //               </Band>

// //               <Band title="Supplier Details" last>
// //                 <Cell label="Supplier" value={text(d.supplierName)} />
// //                 <Cell label="Current Location" value={text(d.currentLocation)} />
// //                 <Cell label="Origin Location" value={text(d.originLocation)} />
// //                 <Cell label="GRC Number" value={text(d.grcNo)} />
// //                 <Cell label="GRC Date" value={when(d.grcDate)} />
// //                 <Cell label="Serial Number" value={text(d.serialNo)} />
// //                 <Cell label="Batch Number" value={text(d.batchNo)} />
// //                 <Cell label="Transfer Number" value={text(d.transferNo)} />
// //                 <Cell label="Billing Number" value={text(d.billingNo)} />
// //               </Band>
// //             </div>

// //             {/* the photo, if the label carries one - a fixed box either way, so
// //                 a barcode without an image does not shift the card */}
// //             <div className="flex h-[190px] w-full shrink-0 items-center justify-center rounded border border-line text-[12px] text-inkmuted lg:w-[220px]">
// //               {d.imageUrl
// //                 ? <img src={d.imageUrl} alt={text(d.itemName)} className="max-h-full max-w-full object-contain" />
// //                 : 'No image'}
// //             </div>
// //           </div>
// //         </div>
// //       </div>

// //       <div className="card mt-4">
// //         <div className="card-body">
// //           <div className="overflow-x-auto">
// //             <table className="dt">
// //               <thead>
// //                 <tr>
// //                   {['Location', 'Doc Date', 'Doc No', 'Message', 'Stock Point',
// //                     'Receipts', 'Issues', 'Balance Qty', 'Final Price', 'Net Amount']
// //                     .map((h) => <th key={h}>{h}</th>)}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {rows.length === 0
// //                   ? <tr><td colSpan="10" className="dt-empty">No movements recorded for this barcode.</td></tr>
// //                   : rows.map((m) => (
// //                     <tr key={m._id}>
// //                       <td>{text(m.location)}</td>
// //                       <td>{when(m.docDate)}</td>
// //                       <td>{text(m.docNo)}</td>
// //                       <td>{text(m.message)}</td>
// //                       <td>{text(m.stockPoint)}</td>
// //                       <td>{m.receipts ?? '-'}</td>
// //                       <td>{m.issues ?? '-'}</td>
// //                       <td>{m.balanceQty}</td>
// //                       <td>{money(m.finalPrice)}</td>
// //                       <td>{money(m.netAmount)}</td>
// //                     </tr>
// //                   ))}
// //               </tbody>
// //             </table>
// //           </div>

// //           {rows.length > 0 && (
// //             <div className="mt-2 flex flex-wrap gap-6 rounded bg-[#495464] px-4 py-2 text-[12.5px] text-white">
// //               <span>Location: {text(d.currentLocation)}</span>
// //               <span>Stock Point: {text(rows[rows.length - 1].stockPoint)}</span>
// //               <span>Qty: {rows[rows.length - 1].balanceQty}</span>
// //             </div>
// //           )}
// //         </div>
// //       </div>
// //     </>
// //   );
// // }




















// 'use client';
// import { useEffect, useState } from 'react';
// import Icon from './Icon';
// import { useScope } from './ScopeContext';

// /* Barcode Report, opened for ONE barcode.

//    The Master Stock Report links every barcode number here, so this is the
//    "what happened to this piece" screen: the item it is, what it cost and
//    sells for, where it came from, and every movement it has been part of.

//    The list form of the Barcode Report - many barcodes for one item code -
//    stays where it was; this renders instead only when ?barcodeNo= is present.
//    See app/admin/reports/barcode-report/page.jsx. */

// const money = (v) => (v === null || v === undefined || v === '' ? '-' : Number(v).toFixed(2));
// const text = (v) => (v === null || v === undefined || String(v).trim() === '' ? '-' : String(v));
// const when = (v) => (v ? new Date(v).toLocaleString('en-GB') : '-');

// /* One labelled value. The label sits above its value so a long branch name
//    does not push the column out of shape. */
// function Cell({ label, value, wide = false }) {
//   return (
//     <div className={'px-4 py-3 ' + (wide ? 'sm:col-span-2' : '')}>
//       <div className="text-[11px] uppercase tracking-wide text-inkmuted">{label}</div>
//       <div className="mt-0.5 text-[13.5px] text-ink">{value}</div>
//     </div>
//   );
// }

// /* A band of the card: its name down the left, its values to the right. */
// function Band({ title, children, last = false }) {
//   return (
//     <div className={'grid grid-cols-1 sm:grid-cols-[160px_1fr] ' + (last ? '' : 'border-b border-line')}>
//       <div className="bg-[#f4f7fb] px-4 py-3 text-[12px] font-semibold uppercase tracking-wide text-inkmuted">
//         {title}
//       </div>
//       <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-y-0">
//         {children}
//       </div>
//     </div>
//   );
// }

// export default function BarcodeDetailView({ barcodeNo, onBack }) {
//   const { business } = useScope();
//   const [data, setData] = useState(null);
//   const [error, setError] = useState('');
//   const [loading, setLoading] = useState(true);

//   useEffect(() => {
//     if (!barcodeNo) return undefined;

//     let off = false;
//     setLoading(true);
//     setError('');

//     const qs = new URLSearchParams({ barcodeNo, business: business || '' });
//     fetch('/api/reports/barcode-detail?' + qs, { cache: 'no-store' })
//       .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
//       .then(({ ok, d }) => {
//         if (off) return;
//         if (!ok) { setError(d.error || 'Could not load that barcode.'); setData(null); return; }
//         setData(d);
//       })
//       .catch(() => { if (!off) setError('Could not reach the server.'); })
//       .finally(() => { if (!off) setLoading(false); });

//     /* the guard the suggestion box needed too: a slow answer for a barcode
//        the operator has already navigated away from must not paint over the
//        one they are looking at now */
//     return () => { off = true; };
//   }, [barcodeNo, business]);

//   if (loading) return <div className="card"><div className="card-body">Loading barcode {barcodeNo}...</div></div>;
//   if (error) {
//     return (
//       <div className="card">
//         <div className="card-body">
//           <div className="flash flash-err">{error}</div>
//           <button type="button" className="btn mt-3" onClick={onBack}>
//             <Icon name="back" size={14} /> Back to Barcode Report
//           </button>
//         </div>
//       </div>
//     );
//   }

//   const d = data?.detail || {};
//   const rows = data?.movements || [];
//   const history = data?.history || null;

//   return (
//     <>
//       <div className="card">
//         <div className="card-head flex items-center justify-between">
//           <span className="card-title"><Icon name="barcode" size={15} /> Details</span>
//           <button type="button" className="btn" onClick={onBack}>
//             <Icon name="back" size={14} /> Back
//           </button>
//         </div>

//         <div className="card-body">
//           <div className="flex flex-col gap-4 lg:flex-row">
//             <div className="min-w-0 flex-1 overflow-hidden rounded border border-line">
//               <Band title="Item Info">
//                 <Cell label="Item Name" value={text(d.itemName)} />
//                 <Cell label="Item Code" value={text(d.itemCode)} />
//                 <Cell label="Barcode Number" value={text(d.barcodeNo)} />
//                 <Cell label="Description" value={text(d.description)} />
//                 <Cell label="Sub Group" value={text(d.subGroup)} />
//                 <Cell label="Group" value={text(d.group)} />
//                 <Cell label="HSN" value={text(d.hsn)} />
//                 <Cell label="GST Slab" value={text(d.gstSlab)} />
//                 <Cell label="GST %" value={text(d.gst)} />
//                 <Cell label="UOM" value={text(d.uom)} />
//                 <Cell label="Status" value={text(d.status)} />
//                 <Cell label="Quantity" value={text(d.quantity)} />
//               </Band>

//               <Band title="Other Info">
//                 <Cell label="PMA" value={text(d.pma)} />
//               </Band>

//               <Band title="Price Info">
//                 <Cell label="Purchase Rate" value={money(d.purchaseRate)} />
//                 <Cell label="Discount" value={money(d.discount)} />
//                 <Cell label="Final Rate" value={money(d.finalRate)} />
//                 <Cell label="RSP" value={money(d.rsp)} />
//                 <Cell label="Offer Price" value={money(d.offerPrice)} />
//                 <Cell label="WSP" value={money(d.wsp)} />
//                 <Cell label="DP" value={money(d.dp)} />
//               </Band>

//               <Band title="Design Info">
//                 <Cell label="Design NO." value={text(d.designNo)} />
//               </Band>

//               <Band title="Supplier Details" last>
//                 <Cell label="Supplier" value={text(d.supplierName)} />
//                 <Cell label="Tax Region" value={text(d.taxRegion)} />
//                 <Cell label="Current Location" value={text(d.currentLocation)} />
//                 <Cell label="Origin Location" value={text(d.originLocation)} />
//                 <Cell label="GRC Number" value={text(d.grcNo)} />
//                 <Cell label="GRC Date" value={when(d.grcDate)} />
//                 <Cell label="Serial Number" value={text(d.serialNo)} />
//                 <Cell label="Batch Number" value={text(d.batchNo)} />
//                 <Cell label="Transfer Number" value={text(d.transferNo)} />
//                 <Cell label="Billing Number" value={text(d.billingNo)} />
//               </Band>
//             </div>

//             {/* the photo, if the label carries one - a fixed box either way, so
//                 a barcode without an image does not shift the card */}
//             <div className="flex h-[190px] w-full shrink-0 items-center justify-center rounded border border-line text-[12px] text-inkmuted lg:w-[220px]">
//               {d.imageUrl
//                 ? <img src={d.imageUrl} alt={text(d.itemName)} className="max-h-full max-w-full object-contain" />
//                 : 'No image'}
//             </div>
//           </div>
//         </div>
//       </div>

//       <div className="card mt-4">
//         <div className="card-body">
//           <div className="overflow-x-auto">
//             <table className="dt">
//               <thead>
//                 <tr>
//                   {['Location', 'Doc Date', 'Doc No', 'Message', 'Stock Point',
//                     'Receipts', 'Issues', 'Balance Qty', 'Final Price', 'Net Amount']
//                     .map((h) => <th key={h}>{h}</th>)}
//                 </tr>
//               </thead>
//               <tbody>
//                 {rows.length === 0
//                   ? <tr><td colSpan="10" className="dt-empty">No movements recorded for this barcode.</td></tr>
//                   : rows.map((m) => (
//                     <tr key={m._id}>
//                       <td>{text(m.location)}</td>
//                       <td>{when(m.docDate)}</td>
//                       <td>{text(m.docNo)}</td>
//                       <td>{text(m.message)}</td>
//                       <td>{text(m.stockPoint)}</td>
//                       <td>{m.receipts ?? '-'}</td>
//                       <td>{m.issues ?? '-'}</td>
//                       <td>{m.balanceQty}</td>
//                       <td>{money(m.finalPrice)}</td>
//                       <td>{money(m.netAmount)}</td>
//                     </tr>
//                   ))}
//               </tbody>
//             </table>
//           </div>

//           {rows.length > 0 && (
//             <div className="mt-2 flex flex-wrap gap-6 rounded bg-[#495464] px-4 py-2 text-[12.5px] text-white">
//               <span>Location: {text(d.currentLocation)}</span>
//               <span>Stock Point: {text(rows[rows.length - 1].stockPoint)}</span>
//               <span>Qty: {rows[rows.length - 1].balanceQty}</span>
//             </div>
//           )}
//         </div>
//       </div>

//       {history && <SourceHistory history={history} />}
//     </>
//   );
// }

// /* A unit imported from the other ERP's Barcode Report (Barcode Report ->
//    Import): that ERP's own movement list, its totals and its stock by
//    location, as its Details page showed them. History only - this ERP's
//    ledger is the table above. */
// function SourceHistory({ history }) {
//   const moves = history.movements || [];
//   const totals = history.totals || {};
//   const shown = totals.printed && Object.keys(totals.printed).length ? totals.printed : totals.computed || {};
//   return (
//     <div className="card mt-4">
//       <div className="card-head">
//         <span className="card-title"><Icon name="file" size={15} /> Movements on erp.orbiteerp.com</span>
//       </div>
//       <div className="card-body">
//         <div className="overflow-x-auto">
//           <table className="dt">
//             <thead>
//               <tr>
//                 {['Location', 'Doc Date', 'Type', 'Doc No', 'Supplier/Cust/Location', 'Particulars', 'Stock Point',
//                   'Receipts', 'Issues', 'Balance', 'Qty', 'Final Price', 'Net Amt'].map((h) => <th key={h}>{h}</th>)}
//               </tr>
//             </thead>
//             <tbody>
//               {moves.length === 0
//                 ? <tr><td colSpan="13" className="dt-empty">No movements were imported for this barcode.</td></tr>
//                 : moves.map((m) => (
//                   <tr key={m.key}>
//                     <td>{text(m.location)}</td>
//                     <td>{when(m.docDate)}</td>
//                     <td>{text(m.docType)}</td>
//                     <td>{text(m.docNo)}</td>
//                     <td>{text(m.party)}</td>
//                     <td>{text(m.particulars)}</td>
//                     <td>{text(m.stockPoint)}</td>
//                     <td>{m.receipts}</td>
//                     <td>{m.issues}</td>
//                     <td>{m.balance}</td>
//                     <td>{m.qty}</td>
//                     <td>{money(m.finalPrice)}</td>
//                     <td>{money(m.netAmount)}</td>
//                   </tr>
//                 ))}
//             </tbody>
//             {moves.length > 0 && (
//               <tfoot>
//                 <tr className="font-semibold">
//                   <td colSpan="7">Total</td>
//                   <td>{text(shown.receipts)}</td>
//                   <td>{text(shown.issues)}</td>
//                   <td>{text(shown.balance)}</td>
//                   <td />
//                   <td />
//                   <td>{money(shown.netAmount)}</td>
//                 </tr>
//               </tfoot>
//             )}
//           </table>
//         </div>
//         {totals.mismatches?.length > 0 && (
//           <div className="flash flash-err mt-2">
//             The rows add up to {totals.mismatches.map((k) => `${k} ${totals.computed[k]}`).join(', ')} - the page&apos;s totals said otherwise.
//           </div>
//         )}
//         {(history.stock || []).length > 0 && (
//           <table className="dt mt-4">
//             <thead><tr><th>Location</th><th>Stock Point</th><th>Stock</th></tr></thead>
//             <tbody>
//               {history.stock.map((s) => (
//                 <tr key={s.location + '|' + s.stockPoint}>
//                   <td>{text(s.location)}</td><td>{text(s.stockPoint)}</td><td>{money(s.qty)}</td>
//                 </tr>
//               ))}
//             </tbody>
//           </table>
//         )}
//       </div>
//     </div>
//   );
// }














'use client';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import { useScope } from './ScopeContext';
import { BarcodeImageInput, BarcodeImageThumb, uploadBarcodeImage } from './BarcodeImagePicker';
import { FallbackImg } from './ProductImage';
import MultiSelect from './MultiSelect';
import { useOptions } from './useOptions';

/* Barcode Report, opened for ONE barcode.

   The Master Stock Report links every barcode number here, so this is the
   "what happened to this piece" screen: the item it is, what it cost and
   sells for, where it came from, and every movement it has been part of.

   The list form of the Barcode Report - many barcodes for one item code -
   stays where it was; this renders instead only when ?barcodeNo= is present.
   See app/admin/reports/barcode-report/page.jsx. */

const money = (v) => (v === null || v === undefined || v === '' ? '-' : Number(v).toFixed(2));
const text = (v) => (v === null || v === undefined || String(v).trim() === '' ? '-' : String(v));
const when = (v) => (v ? new Date(v).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata' }) : '-');

function istYmdOf(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/* Calculate age in days from GRC/stock calendar date to today (Asia/Kolkata,
   date-only so UTC boundaries never cause an off-by-one error). */
function ageInDays(dateValue) {
  const startYmd = istYmdOf(dateValue);
  const todayYmd = istYmdOf(new Date());
  if (!startYmd || !todayYmd) return null;
  const [sy, sm, sd] = startYmd.split('-').map(Number);
  const [ty, tm, td] = todayYmd.split('-').map(Number);
  const diffDays = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(sy, sm - 1, sd)) / 86400000);
  return Math.max(0, diffDays);
}

/* "0 DAYS", "1 DAY", "8 DAYS", or "-" when there is no usable date. */
function calculateAgeInDays(dateValue) {
  const days = ageInDays(dateValue);
  if (days === null) return '-';
  return days === 1 ? '1 DAY' : `${days} DAYS`;
}

/* The value a <input type="datetime-local"> wants (YYYY-MM-DDTHH:mm:ss), in
   the operator's own clock - the GRC Date is shown and typed in local time,
   and saved as the instant it names. */
function dateTimeLocalValue(value) {
  if (!value) return '';
  const date = new Date(value);
  if (isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    + `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/* Always derive elapsed Age from GRC Date when present so age never freezes on
   a stale imported stockAge snapshot; fall back to stockAge only when date is missing. */
function displayAge(stockAge, dateValue) {
  const calculated = ageInDays(dateValue);
  if (calculated !== null) return calculated === 1 ? '1 DAY' : `${calculated} DAYS`;
  if (stockAge !== null && stockAge !== undefined && stockAge !== '') {
    const days = Number(stockAge);
    if (Number.isFinite(days)) return days === 1 ? '1 DAY' : `${days} DAYS`;
  }
  return '-';
}

/* One labelled value. The label sits above its value so a long branch name
   does not push the column out of shape. */
function Cell({ label, value, wide = false, editing = false, type = 'text', onChange, bold = false, dropdown = false, dropdownValue, dropdownOptions = [], suffix = '' }) {
  return (
    <div className={'px-4 py-3 ' + (wide ? 'sm:col-span-2' : '')}>
      <div className="text-[11px] uppercase tracking-wide text-inkmuted">{label}</div>
      {editing && dropdown ? (
        <MultiSelect
          aria-label={label}
          mode="single"
          options={dropdownOptions}
          value={dropdownValue || []}
          onChange={(selected) => onChange(selected[0] || '')}
          className="mt-1"
        />
      ) : editing ? (
        <div className="mt-1 flex items-center gap-1.5">
          <input
            aria-label={label}
            type={type}
            min={type === 'number' ? '0' : undefined}
            step={type === 'number' ? '1' : undefined}
            className="f-input !h-[30px] max-w-[180px]"
            value={value ?? ''}
            onChange={(event) => onChange(event.target.value)}
          />
          {suffix && <span className="text-[12px] font-semibold text-inkmuted">{suffix}</span>}
        </div>
      ) : (
        <div className={'mt-0.5 text-[13.5px] text-ink' + (bold ? ' font-semibold' : '')}>{value}</div>
      )}
    </div>
  );
}

/* Dropdown cell that fetches options from API using useOptions */
function DropdownCell({ label, value, editing, optionsRef, selectedId, onChange, bold = false, params = null, emptyText = '' }) {
  const { options, loading, error } = useOptions(optionsRef, '', editing, params);
  
  // Find the matching option to ensure the selectedId is valid
  const validSelectedId = selectedId && options.length > 0 
    ? (options.find(opt => String(opt.value) === String(selectedId))?.value || '') 
    : selectedId || '';
  
  return (
    <div className="px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-inkmuted">{label}</div>
      {editing ? (
        <>
          <MultiSelect
            aria-label={label}
            mode="single"
            options={options}
            value={validSelectedId}
            onChange={onChange}
            loading={loading}
            className="mt-1"
          />
          {!loading && !error && options.length === 0 && emptyText && (
            <div className="mt-1 text-xs text-inkmuted">{emptyText}</div>
          )}
          {!loading && error && <div className="mt-1 text-xs text-red-700" role="alert">{error}</div>}
        </>
      ) : (
        <div className={'mt-0.5 text-[13.5px] text-ink' + (bold ? ' font-semibold' : '')}>{value}</div>
      )}
    </div>
  );
}

/* A band of the card: its name down the left, its values to the right. */
function Band({ title, children, last = false }) {
  return (
    <div className={'grid grid-cols-1 sm:grid-cols-[160px_1fr] ' + (last ? '' : 'border-b border-line')}>
      <div className="bg-[#f4f7fb] px-4 py-3 text-[12px] font-semibold uppercase tracking-wide text-inkmuted">
        {title}
      </div>
      <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-y-0">
        {children}
      </div>
    </div>
  );
}

function SupplierPicker({ business, displayName, selectedId, editing, onSelect }) {
  const [query, setQuery] = useState(displayName || '');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setQuery(displayName || '');
  }, [displayName, editing]);

  useEffect(() => {
    if (!editing) {
      setRows([]);
      setLoading(false);
      setError('');
      return undefined;
    }

    let off = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ search: query.trim(), perPage: '15' });
        if (business) params.set('business', business);
        const response = await fetch('/api/supplier?' + params, { cache: 'no-store' });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Could not load suppliers.');
        if (!off) setRows(result.rows || []);
      } catch (requestError) {
        if (!off) {
          setRows([]);
          setError(requestError.message || 'Could not load suppliers.');
        }
      } finally {
        if (!off) setLoading(false);
      }
    }, 250);

    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [business, editing, query]);

  function choose(row) {
    const name = row.businessName || [row.firstName, row.lastName].filter(Boolean).join(' ');
    onSelect({
      id: String(row._id),
      displayName: name,
      code: row.contactId || '',
      gstin: row.gstNo || '',
      contact: row.billingMobile || '',
      email: row.billingEmail || '',
      address: [
        row.billingAddressLine1,
        row.billingAddressLine2,
        row.billingCity,
        row.billingState,
        row.billingZipCode,
      ].filter(Boolean).join(', '),
      state: row.billingState || '',
    });
    setQuery(name);
    setOpen(false);
  }

  return (
    <div className="px-4 py-3">
      <label htmlFor="barcode-supplier-picker" className="text-[11px] uppercase tracking-wide text-inkmuted">Supplier</label>
      {editing ? (
        <div className="relative mt-1">
          <input
            id="barcode-supplier-picker"
            aria-label="Supplier"
            aria-expanded={open}
            aria-controls="barcode-supplier-options"
            role="combobox"
            autoComplete="off"
            className="f-input !h-[30px] w-full"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              if (selectedId) onSelect(null);
            }}
          />
          {open && (
            <div id="barcode-supplier-options" role="listbox" className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded border border-line bg-white shadow-lg">
              {loading && <div className="px-3 py-2 text-sm text-inkmuted">Loading suppliers...</div>}
              {!loading && error && <div className="px-3 py-2 text-sm text-red-700" role="alert">{error}</div>}
              {!loading && !error && rows.length === 0 && <div className="px-3 py-2 text-sm text-inkmuted">No suppliers found.</div>}
              {!loading && !error && rows.map((row) => {
                const name = row.businessName || [row.firstName, row.lastName].filter(Boolean).join(' ');
                return (
                  <button
                    key={row._id}
                    type="button"
                    role="option"
                    aria-selected={String(row._id) === selectedId}
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-[#f4f7fb]"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(row)}
                  >
                    {name || 'Unnamed supplier'}{row.contactId ? ` (${row.contactId})` : ''}
                  </button>
                );
              })}
            </div>
          )}
          {!selectedId && <div className="mt-1 text-xs text-red-700">Select a supplier from the results.</div>}
        </div>
      ) : (
        <div className="mt-0.5 text-[13.5px] text-ink">{displayName || '-'}</div>
      )}
    </div>
  );
}

function supplierForEdit(detail) {
  if (!detail?.supplierId) return null;
  return {
    id: String(detail.supplierId),
    displayName: String(detail.supplierDisplayName ?? ''),
    code: String(detail.supplierCode ?? ''),
    gstin: String(detail.supplierGstin ?? ''),
    contact: String(detail.supplierContact ?? ''),
    email: String(detail.supplierEmail ?? ''),
    address: String(detail.supplierAddress ?? ''),
    state: String(detail.taxRegion ?? ''),
  };
}

export default function BarcodeDetailView({ barcodeNo, onBack, onSearch }) {
  const { business } = useScope();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState(barcodeNo);
  const [editing, setEditing] = useState(false);
  
  // Edit state for all fields
  const [editItemName, setEditItemName] = useState('');
  const [editItemCode, setEditItemCode] = useState('');
  const [editBarcodeNo, setEditBarcodeNo] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editSubGroupId, setEditSubGroupId] = useState('');
  const [editGroupId, setEditGroupId] = useState('');
  const [editHsn, setEditHsn] = useState('');
  const [editHsnId, setEditHsnId] = useState('');
  const [editGstSlabId, setEditGstSlabId] = useState('');
  const [editGst, setEditGst] = useState('');
  const [editUom, setEditUom] = useState('');
  const [editUomId, setEditUomId] = useState('');
  const [editStatus, setEditStatus] = useState([]);
  const [editQuantity, setEditQuantity] = useState('');
  const [editPma, setEditPma] = useState('');
  const [editPurchaseRate, setEditPurchaseRate] = useState('');
  const [editDiscount, setEditDiscount] = useState('');
  const [editFinalRate, setEditFinalRate] = useState('');
  const [editRsp, setEditRsp] = useState('');
  const [editOfferPrice, setEditOfferPrice] = useState('');
  const [editWsp, setEditWsp] = useState('');
  const [editDp, setEditDp] = useState('');
  const [editDesignNo, setEditDesignNo] = useState('');
  const [editCompanyId, setEditCompanyId] = useState('');
  const [editCurrentLocationId, setEditCurrentLocationId] = useState('');
  const [editGrcDate, setEditGrcDate] = useState('');
  const [editAge, setEditAge] = useState('');
  /* true once the operator has typed an Age of their own: from then on a new
     GRC Date must not overwrite it (user, 27-10-2026) */
  const [editAgeTouched, setEditAgeTouched] = useState(false);
  const [editSerialNo, setEditSerialNo] = useState('');
  const [editSupplierId, setEditSupplierId] = useState('');
  const [editSupplier, setEditSupplier] = useState(null);
  const [editTaxRegion, setEditTaxRegion] = useState('');
  const [editSupplierQueryPending, setEditSupplierQueryPending] = useState(false);
  
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [reloadCount, setReloadCount] = useState(0);

  // Fetch options for dropdowns - only when editing
  // Status options
  const statusOptions = [
    { value: 'IN_STOCK', label: 'In Stock' },
    { value: 'IN_TRANSIT', label: 'In Transit' },
    { value: 'SOLD', label: 'Sold' },
    { value: 'RETURN_IN_TRANSIT', label: 'Return In Transit' },
    { value: 'VOID', label: 'Void' },
  ];

  useEffect(() => {
    setSearchTerm(barcodeNo);
    setEditing(false);
    setEditSupplierQueryPending(false);
    setSaveError('');
    setSaveSuccess('');
  }, [barcodeNo]);

  useEffect(() => {
    if (!barcodeNo) return undefined;

    let off = false;
    setLoading(true);
    setError('');

    const qs = new URLSearchParams({ barcodeNo, business: business || '' });
    fetch('/api/reports/barcode-detail?' + qs, { cache: 'no-store' })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (off) return;
        if (!ok) { setError(d.error || 'Could not load that barcode.'); setData(null); return; }
        setData(d);
        // Initialize edit fields from loaded data
        const detail = d.detail || {};
        setEditItemName(String(detail.itemName ?? ''));
        setEditItemCode(String(detail.itemCode ?? ''));
        setEditBarcodeNo(String(detail.barcodeNo ?? ''));
        setEditDescription(String(detail.description ?? ''));
        setEditSubGroupId(String(detail.subGroupId ?? ''));
        setEditGroupId(String(detail.groupId ?? ''));
        setEditHsn(String(detail.hsn ?? ''));
        setEditHsnId(String(detail.hsnId ?? ''));
        setEditGstSlabId(String(detail.gstSlabId ?? ''));
        setEditGst(String(detail.gst ?? ''));
        setEditUom(String(detail.uom ?? ''));
        setEditUomId(String(detail.uomId ?? ''));
        setEditStatus(detail.status ? [detail.status] : []);
        setEditQuantity(String(detail.quantity ?? ''));
        setEditPma(String(detail.pma ?? ''));
        setEditPurchaseRate(String(detail.purchaseRate ?? ''));
        setEditDiscount(String(detail.discount ?? ''));
        setEditFinalRate(String(detail.finalRate ?? ''));
        setEditRsp(String(detail.rsp ?? ''));
        setEditOfferPrice(String(detail.offerPrice ?? ''));
        setEditWsp(String(detail.wsp ?? ''));
        setEditDp(String(detail.dp ?? ''));
        setEditDesignNo(String(detail.designNo ?? detail.description ?? ''));
        setEditCompanyId(String(detail.companyId ?? ''));
        setEditCurrentLocationId(String(detail.currentLocationId ?? ''));
        setEditGrcDate(dateTimeLocalValue(detail.grcDate));
        /* the stored age when there is one, else the days since the GRC Date */
        setEditAge(String(detail.stockAge ?? ageInDays(detail.grcDate) ?? ''));
        setEditAgeTouched(false);
        setEditSerialNo(String(detail.serialNo ?? ''));
        setEditSupplierId(String(detail.supplierId ?? ''));
        setEditSupplier(supplierForEdit(detail));
        setEditTaxRegion(String(detail.taxRegion ?? ''));
      })
      .catch(() => { if (!off) setError('Could not reach the server.'); })
      .finally(() => { if (!off) setLoading(false); });

    /* the guard the suggestion box needed too: a slow answer for a barcode
       the operator has already navigated away from must not paint over the
       one they are looking at now */
    return () => { off = true; };
  }, [barcodeNo, business, reloadCount]);

  if (loading) return <div className="card"><div className="card-body">Loading barcode {barcodeNo}...</div></div>;
  if (error) {
    return (
      <div className="card">
        <div className="card-body">
          <div className="flash flash-err">{error}</div>
          <button type="button" className="btn mt-3" onClick={onBack}>
            <Icon name="back" size={14} /> Back to Barcode Report
          </button>
        </div>
      </div>
    );
  }

  const d = data?.detail || {};
  const supplierInfo = editing ? editSupplier : supplierForEdit(d);
  const rows = data?.movements || [];
  const history = data?.history || null;
  const lastMovement = rows[rows.length - 1];
  const canEdit = d.status === 'IN_STOCK';
  const totalReceipts = rows.reduce((total, row) => total + Number(row.receipts || 0), 0);
  const totalIssues = rows.reduce((total, row) => total + Number(row.issues || 0), 0);

  function startEditing() {
    const detail = d || {};
    setEditSupplierQueryPending(false);
    setEditItemName(String(detail.itemName ?? ''));
    setEditItemCode(String(detail.itemCode ?? ''));
    setEditBarcodeNo(String(detail.barcodeNo ?? ''));
    setEditDescription(String(detail.description ?? ''));
    setEditSubGroupId(String(detail.subGroupId ?? ''));
    setEditGroupId(String(detail.groupId ?? ''));
    setEditHsn(String(detail.hsn ?? ''));
    setEditHsnId(String(detail.hsnId ?? ''));
    setEditGstSlabId(String(detail.gstSlabId ?? ''));
    setEditGst(String(detail.gst ?? ''));
    setEditUom(String(detail.uom ?? ''));
    setEditUomId(String(detail.uomId ?? ''));
    setEditStatus(detail.status ? [detail.status] : []);
    setEditQuantity(String(detail.quantity ?? ''));
    setEditPma(String(detail.pma ?? ''));
    setEditPurchaseRate(String(detail.purchaseRate ?? ''));
    setEditDiscount(String(detail.discount ?? ''));
    setEditFinalRate(String(detail.finalRate ?? ''));
    setEditRsp(String(detail.rsp ?? ''));
    setEditOfferPrice(String(detail.offerPrice ?? ''));
    setEditWsp(String(detail.wsp ?? ''));
    setEditDp(String(detail.dp ?? ''));
    setEditDesignNo(String(detail.designNo ?? detail.description ?? ''));
    setEditCompanyId(String(detail.companyId ?? ''));
    setEditCurrentLocationId(String(detail.currentLocationId ?? ''));
    setEditGrcDate(dateTimeLocalValue(detail.grcDate));
    setEditAge(String(detail.stockAge ?? ageInDays(detail.grcDate) ?? ''));
    setEditAgeTouched(false);
    setEditSerialNo(String(detail.serialNo ?? ''));
    setEditSupplierId(String(detail.supplierId ?? ''));
    setEditSupplier(supplierForEdit(detail));
    setEditTaxRegion(String(detail.taxRegion ?? ''));
    setSaveError('');
    setSaveSuccess('');
    setEditing(true);
  }

  function cancelEditing() {
    // Reset all edit fields to original values from data
    const detail = d || {};
    setEditSupplierQueryPending(false);
    setEditItemName(String(detail.itemName ?? ''));
    setEditItemCode(String(detail.itemCode ?? ''));
    setEditBarcodeNo(String(detail.barcodeNo ?? ''));
    setEditDescription(String(detail.description ?? ''));
    setEditSubGroupId(String(detail.subGroupId ?? ''));
    setEditGroupId(String(detail.groupId ?? ''));
    setEditHsn(String(detail.hsn ?? ''));
    setEditHsnId(String(detail.hsnId ?? ''));
    setEditGstSlabId(String(detail.gstSlabId ?? ''));
    setEditGst(String(detail.gst ?? ''));
    setEditUom(String(detail.uom ?? ''));
    setEditUomId(String(detail.uomId ?? ''));
    setEditStatus(detail.status ? [detail.status] : []);
    setEditQuantity(String(detail.quantity ?? ''));
    setEditPma(String(detail.pma ?? ''));
    setEditPurchaseRate(String(detail.purchaseRate ?? ''));
    setEditDiscount(String(detail.discount ?? ''));
    setEditFinalRate(String(detail.finalRate ?? ''));
    setEditRsp(String(detail.rsp ?? ''));
    setEditOfferPrice(String(detail.offerPrice ?? ''));
    setEditWsp(String(detail.wsp ?? ''));
    setEditDp(String(detail.dp ?? ''));
    setEditDesignNo(String(detail.designNo ?? detail.description ?? ''));
    setEditCompanyId(String(detail.companyId ?? ''));
    setEditCurrentLocationId(String(detail.currentLocationId ?? ''));
    setEditGrcDate(dateTimeLocalValue(detail.grcDate));
    setEditAge(String(detail.stockAge ?? ageInDays(detail.grcDate) ?? ''));
    setEditAgeTouched(false);
    setEditSerialNo(String(detail.serialNo ?? ''));
    setEditSupplierId(String(detail.supplierId ?? ''));
    setEditSupplier(supplierForEdit(detail));
    setEditTaxRegion(String(detail.taxRegion ?? ''));
    setSaveError('');
    setSaveSuccess('');
    setEditing(false);
  }

  async function saveDetails() {
    if (editSupplierQueryPending) {
      setSaveError('Select a supplier from the results before saving.');
      return;
    }
    if (d.supplierId && !editSupplierId) {
      setSaveError('Select a supplier from the results before saving.');
      return;
    }
    /* Company and Location are a pair: the location is chosen from the
       company's own list, so neither can be saved without the other */
    if (!editCompanyId) {
      setSaveError('Select a Company.');
      return;
    }
    if (!editCurrentLocationId) {
      setSaveError('Select a Location for the selected Company.');
      return;
    }
    /* GRC Date - required, and never in the future (the same two rules the
       API applies, said here first so the operator does not wait for a round
       trip to be told) */
    if (!editGrcDate) {
      setSaveError('Enter the GRC Date.');
      return;
    }
    const grcDate = new Date(editGrcDate);
    if (Number.isNaN(grcDate.getTime())) {
      setSaveError('Enter a valid GRC Date.');
      return;
    }
    if (grcDate.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
      setSaveError('The GRC Date cannot be in the future.');
      return;
    }
    /* Age - whole days, 0 or more; blank is allowed and stores no age, which
       every report then works out from the GRC Date */
    const ageText = String(editAge).trim();
    if (ageText !== '') {
      const ageNumber = Number(ageText);
      if (!Number.isInteger(ageNumber) || ageNumber < 0) {
        setSaveError('Age must be a whole number of days, 0 or more.');
        return;
      }
      if (ageNumber > 36500) {
        setSaveError('Age must be 36500 days or fewer.');
        return;
      }
    }
    if (String(editSerialNo).trim().length > 60) {
      setSaveError('Serial Number must be 60 characters or fewer.');
      return;
    }

    setSaving(true);
    setSaveError('');
    setSaveSuccess('');
    try {
      const payload = {
        unitId: d.unitId,
        business: business || '',
        itemName: editItemName,
        itemCode: editItemCode,
        barcodeNo: editBarcodeNo,
        description: editDescription,
        subGroupId: editSubGroupId || undefined,
        groupId: editGroupId || undefined,
        hsnId: editHsnId || undefined,
        hsn: editHsn,
        gst: editGst,
        uomId: editUomId || undefined,
        uom: editUom,
        status: editStatus[0] || d.status,
        quantity: editQuantity,
        pma: editPma,
        purchaseRate: editPurchaseRate,
        discount: editDiscount,
        finalRate: editFinalRate,
        rsp: editRsp,
        offerPrice: editOfferPrice,
        wsp: editWsp,
        dp: editDp,
        designNo: editDesignNo,
        /* Company and Location (user, 27-10-2026) - the company the unit
           belongs to and the location it sits at inside it */
        companyId: editCompanyId,
        currentLocationId: editCurrentLocationId,
        /* the three fields this screen now edits */
        grcDate: grcDate.toISOString(),
        age: ageText,
        serialNumber: editSerialNo,
        supplierId: editSupplierId,
        taxRegion: editTaxRegion,
      };

      const response = await fetch('/api/reports/barcode-detail', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not save barcode details.');

      const saved = result.saved || {};
      const companyMoved = Boolean(saved.companyId)
        && String(saved.companyId) !== String(d.companyId || '');
      setEditing(false);
      if (companyMoved) {
        /* The unit left the business in the top bar, so asking for it again
           would only be told it is not there. Show what was just saved - the
           company, its location and the edited fields - and say where it is
           now. */
        setData((cur) => (cur ? {
          ...cur,
          detail: {
            ...cur.detail,
            companyId: String(saved.companyId),
            companyName: saved.companyName || cur.detail.companyName,
            locationId: saved.currentLocationId || cur.detail.locationId,
            currentLocationId: saved.currentLocationId || cur.detail.currentLocationId,
            currentLocation: saved.locationName || cur.detail.currentLocation,
            grcDate: saved.grcDate || cur.detail.grcDate,
            stockAge: saved.stockAge ?? cur.detail.stockAge,
            serialNo: saved.serialNo ?? cur.detail.serialNo,
          },
        } : cur));
        setSaveSuccess('Saved. This barcode now belongs to '
          + (saved.companyName || 'another company')
          + ' - choose that company in the top bar to carry on working on it.');
      } else {
        setSaveSuccess('Barcode details saved successfully.');
        setReloadCount((count) => count + 1);
      }
    } catch (saveErr) {
      setSaveError(saveErr.message || 'Could not save barcode details.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="card">
        <div className="card-head flex flex-wrap items-center justify-between gap-2">
          <span className="card-title"><Icon name="barcode" size={15} /> Details</span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <form
              className="flex items-center gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                const value = searchTerm.trim();
                if (value) onSearch?.(value);
              }}
            >
              <input
                aria-label="Barcode number"
                className="f-input !h-[30px] !w-[132px] text-[11px]"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
              <button type="submit" className="btn !h-[30px] !px-2.5">
                <Icon name="search" size={13} /> Search
              </button>
            </form>
            {editing ? (
              <>
                <button type="button" className="btn btn-primary !h-[30px] !px-2.5" onClick={saveDetails} disabled={saving}>
                  {saving ? <span className="spin" /> : <Icon name="save" size={13} />} Save
                </button>
                <button type="button" className="btn !h-[30px] !px-2.5" onClick={cancelEditing} disabled={saving}>
                  Cancel
                </button>
              </>
            ) : canEdit ? (
              <button type="button" className="btn !h-[30px] !px-2.5" onClick={startEditing}>
                <Icon name="pencil" size={13} /> Edit
              </button>
            ) : null}
            <button type="button" className="btn !h-[30px] !px-2.5" onClick={onBack}>
              <Icon name="back" size={13} /> Back
            </button>
          </div>
        </div>

        <div className="card-body">
          {saveError && <div className="flash flash-err" role="alert">{saveError}</div>}
          {saveSuccess && <div className="flash flash-ok" role="status">{saveSuccess}</div>}
          <div className="flex flex-col gap-4 lg:flex-row">
            <div className="min-w-0 flex-1 overflow-hidden rounded border border-line">
              <Band title="Item Info">
                {/* label only renamed Item Name -> Item Code (user, 23-10-2026); still the item name value */}
                <Cell
                  label="Item Code"
                  value={editing ? editItemName : text(d.itemName)}
                  editing={editing}
                  type="text"
                  onChange={setEditItemName}
                />
                {/* Item Code HIDDEN (user, 23-10-2026) - change false to true to
                    show it again; the value is still saved unchanged on Edit */}
                {false && (
                <Cell
                  label="Item Code"
                  value={editing ? editItemCode : text(d.itemCode)}
                  editing={editing}
                  type="text"
                  onChange={setEditItemCode}
                />
                )}
                <Cell 
                  label="Barcode Number" 
                  value={editing ? editBarcodeNo : text(d.barcodeNo)}
                  editing={editing}
                  type="text"
                  onChange={setEditBarcodeNo}
                />
                <Cell 
                  label="Description" 
                  value={editing ? editDescription : text(d.description)}
                  editing={editing}
                  type="text"
                  onChange={setEditDescription}
                />
                <DropdownCell
                  label="Sub Group"
                  value={text(d.subGroup)}
                  editing={editing}
                  optionsRef="product/group"
                  selectedId={editSubGroupId}
                  onChange={setEditSubGroupId}
                />
                <DropdownCell
                  label="Group"
                  value={text(d.group)}
                  editing={editing}
                  optionsRef="product/group"
                  selectedId={editGroupId}
                  onChange={setEditGroupId}
                />
                <DropdownCell
                  label="HSN"
                  value={text(d.hsn)}
                  editing={editing}
                  optionsRef="hsn"
                  selectedId={editHsnId}
                  onChange={setEditHsnId}
                />
                <DropdownCell
                  label="GST Slab"
                  value={text(d.gstSlab)}
                  editing={false}
                  optionsRef="tax"
                  selectedId={editGstSlabId}
                />
                <Cell 
                  label="GST %" 
                  value={editing ? editGst : text(d.gst)}
                  editing={editing}
                  type="number"
                  onChange={setEditGst}
                />
                <DropdownCell
                  label="UOM"
                  value={text(d.uom)}
                  editing={editing}
                  optionsRef="uom"
                  selectedId={editUomId}
                  onChange={setEditUomId}
                />
                <Cell 
                  label="Status" 
                  value={editing ? (statusOptions.find(opt => opt.value === editStatus[0])?.label || text(d.status)) : text(d.status)}
                  editing={false}
                  dropdown={false}
                  dropdownValue={editStatus}
                  dropdownOptions={statusOptions}
                  onChange={(val) => setEditStatus(val ? [val] : [])}
                />
                <Cell
                  label="Quantity"
                  value={editing ? editQuantity : text(d.quantity)}
                  editing={editing}
                  type="number"
                  onChange={setEditQuantity}
                />
              </Band>

              <Band title="Other Info">
                <Cell 
                  label="PMA" 
                  value={editing ? editPma : text(d.pma)}
                  editing={editing}
                  type="text"
                  onChange={setEditPma}
                />
              </Band>

              <Band title="Price Info">
                <Cell 
                  label="Purchase Rate" 
                  value={editing ? editPurchaseRate : money(d.purchaseRate)}
                  editing={editing}
                  type="number"
                  onChange={setEditPurchaseRate}
                />
                <Cell 
                  label="Discount" 
                  value={editing ? editDiscount : money(d.discount)}
                  editing={editing}
                  type="number"
                  onChange={setEditDiscount}
                />
                <Cell 
                  label="Final Rate" 
                  value={editing ? editFinalRate : money(d.finalRate)}
                  editing={editing}
                  type="number"
                  onChange={setEditFinalRate}
                />
                <Cell
                  label="RSP"
                  value={editing ? editRsp : money(d.rsp)}
                  editing={editing}
                  type="number"
                  onChange={setEditRsp}
                />
                <Cell 
                  label="Offer Price" 
                  value={editing ? editOfferPrice : money(d.offerPrice)}
                  editing={editing}
                  type="number"
                  onChange={setEditOfferPrice}
                />
                <Cell 
                  label="WSP" 
                  value={editing ? editWsp : money(d.wsp)}
                  editing={editing}
                  type="number"
                  onChange={setEditWsp}
                />
                <Cell 
                  label="DP" 
                  value={editing ? editDp : money(d.dp)}
                  editing={editing}
                  type="number"
                  onChange={setEditDp}
                />
              </Band>

              <Band title="Design Info">
                <Cell 
                  label="Design NO." 
                  value={editing ? editDesignNo : (text(d.designNo) !== '-' ? text(d.designNo) : text(d.description))}
                  editing={editing}
                  type="text"
                  onChange={setEditDesignNo}
                />
              </Band>

              <Band title="Supplier Details" last>
                <SupplierPicker
                  business={business}
                  displayName={editing ? (supplierInfo?.displayName || '') : (d.supplierDisplayName || d.supplierName || '')}
                  selectedId={editing ? editSupplierId : String(d.supplierId || '')}
                  editing={editing}
                  onSelect={(supplier) => {
                    setEditSupplier(supplier);
                    setEditSupplierId(supplier?.id || '');
                    setEditTaxRegion(supplier?.state || '');
                    setEditSupplierQueryPending(!supplier);
                  }}
                />
                <Cell label="Supplier Code" value={text(supplierInfo?.code)} />
                <Cell label="Supplier ID" value={text(supplierInfo?.id)} />
                <Cell label="GSTIN" value={text(supplierInfo?.gstin)} />
                <Cell label="Contact" value={text(supplierInfo?.contact)} />
                <Cell label="Email" value={text(supplierInfo?.email)} />
                <Cell label="Address" value={text(supplierInfo?.address)} wide />
                <Cell
                  label="Tax Region"
                  value={editing ? editTaxRegion : text(d.taxRegion)}
                  editing={editing}
                  type="text"
                  onChange={setEditTaxRegion}
                />
                {/* COMPANY / LOCATION (user, 27-10-2026) - these two were
                    Current Location and Origin Location. Company lists every
                    company in the master; Location lists the locations of the
                    company just chosen, so the pair can never disagree. */}
                <DropdownCell
                  label="Company"
                  value={text(d.companyName)}
                  editing={editing}
                  optionsRef="business"
                  selectedId={editCompanyId}
                  onChange={(value) => {
                    setEditCompanyId(value);
                    /* the location belonged to the old company */
                    setEditCurrentLocationId('');
                  }}
                />
                <DropdownCell
                  label="Location"
                  value={text(d.currentLocation || d.originLocation)}
                  editing={editing}
                  optionsRef="companylocations"
                  params={editCompanyId ? { business: editCompanyId } : null}
                  selectedId={editCurrentLocationId}
                  onChange={setEditCurrentLocationId}
                  emptyText={editCompanyId ? 'No location is set up for this company.' : 'Choose a Company first.'}
                />
                <Cell label="GRC Number" value={text(d.grcNo)} bold />
                <Cell
                  label="GRC Date"
                  value={editing ? editGrcDate : when(d.grcDate)}
                  editing={editing}
                  type="datetime-local"
                  bold
                  onChange={(value) => {
                    setEditGrcDate(value);
                    /* Age follows the GRC Date until the operator types one
                       of their own (user, 27-10-2026) */
                    if (!editAgeTouched) setEditAge(String(ageInDays(value) ?? ''));
                  }}
                />
                <Cell
                  label="Age"
                  value={editing ? editAge : displayAge(d.stockAge, d.grcDate)}
                  editing={editing}
                  type="number"
                  suffix="DAYS"
                  bold
                  onChange={(value) => {
                    setEditAge(value);
                    setEditAgeTouched(true);
                  }}
                />
                <Cell
                  label="Serial Number"
                  value={editing ? editSerialNo : text(d.serialNo)}
                  editing={editing}
                  type="text"
                  onChange={setEditSerialNo}
                />
                <Cell label="Batch Number" value={text(d.batchNo)} />
                <Cell label="Transfer Number" value={text(d.transferNo)} />
                <Cell label="Billing Number" value={text(d.billingNo)} />
              </Band>
            </div>

            {/* THE BARCODE IMAGE - this barcode's own picture, kept on it; the
                item's (Item Master) is apart from it, below */}
            <div className="w-full shrink-0 lg:w-[260px]">
              <BarcodeImagePanel
                detail={d}
                business={business}
                onSaved={(image) => setData((cur) => (cur ? { ...cur, detail: { ...cur.detail, ...image } } : cur))}
              />
              {d.itemImageUrl && (
                <div className="mt-3">
                  <BarcodeImageThumb
                    label="Item image (Item Master)"
                    src={d.itemImageUrl}
                    alt={`Item image of ${text(d.itemName)}`}
                    height={120}
                    emptyText="No item image."
                    onClick={() => { setModalImageSrc(d.itemImageUrl); setModalImageAlt(`Item image of ${text(d.itemName)}`); setImageModalOpen(true); }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="card mt-4">
        <div className="card-body">
          <div className="overflow-x-auto">
            <table className="dt">
              <thead>
                <tr>
                  {['Location', 'Doc Date', 'Doc No', 'Message', 'Stock Point',
                    'Receipts', 'Issues', 'Balance Qty', 'Final Price', 'Net Amount']
                    .map((h) => <th key={h} className="!bg-[#edf4f1] !text-[#536275]">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0
                  ? <tr><td colSpan="10" className="dt-empty">No movements recorded for this barcode.</td></tr>
                  : rows.map((m) => (
                    <tr key={m._id}>
                      <td>{text(m.location)}</td>
                      <td>{when(m.docDate)}</td>
                      <td>{text(m.docNo)}</td>
                      <td>{text(m.message)}</td>
                      <td>{text(m.stockPoint)}</td>
                      <td>{m.receipts ?? '-'}</td>
                      <td>{m.issues ?? '-'}</td>
                      <td>{m.balanceQty}</td>
                      <td>{money(m.finalPrice)}</td>
                      <td>{money(m.netAmount)}</td>
                    </tr>
                  ))}
              </tbody>
              {rows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#eef1f6] font-bold">
                    <td colSpan={5} className="text-right">TOTAL</td>
                    <td>{text(totalReceipts)}</td>
                    <td>{text(totalIssues)}</td>
                    <td>{text(lastMovement.balanceQty)}</td>
                    <td />
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {rows.length > 0 && (
            <table className="dt mt-2">
              <thead>
                <tr>
                  <th className="!bg-[#747e86] !text-white">Location</th>
                  <th className="!bg-[#747e86] !text-white">Stock Point</th>
                  <th className="!bg-[#747e86] !text-white">Qty</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{text(d.currentLocation)}</td>
                  <td>{text(lastMovement.stockPoint)}</td>
                  <td>{text(lastMovement.balanceQty)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>

      {history && <SourceHistory history={history} />}
    </>
  );
}

/* BARCODE IMAGE - the picture of this barcode, kept on it
   (barcodeLabel.imageUrl; lib/barcodeImage.js). Shown from the URL it is
   saved under - never a local file - and never as a broken image. A new
   picture (upload, paste or drag & drop) waits as "Pending upload" until
   Save; over a saved one it asks Keep Existing / Replace Image first; Remove
   asks too. Only then is anything uploaded (POST /api/upload) and saved
   (/api/barcode-image), and only while the barcode still holds the image this
   screen showed. `onSaved({ barcodeImageUrl, barcodeImageStored })`. */
function BarcodeImagePanel({ detail, business, onSaved }) {
  const saved = String(detail.barcodeImageStored || '').trim() !== '';
  const [pending, setPending] = useState(null);     // { file, url, name }
  const [picking, setPicking] = useState(false);    // the input open (Upload / Replace)
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');         // '✓ Saved' after a save
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [modalImageSrc, setModalImageSrc] = useState('');
  const [modalImageAlt, setModalImageAlt] = useState('');

  /* a different barcode opened: nothing of the last one's picture stays */
  useEffect(() => {
    setPending((p) => { if (p) URL.revokeObjectURL(p.url); return null; });
    setPicking(false); setConfirmRemove(false); setError(''); setStatus('');
    setImageModalOpen(false);
    setModalImageSrc('');
    setModalImageAlt('');
  }, [detail.unitId]);

  /* Escape key closes the image modal */
  useEffect(() => {
    if (!imageModalOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setImageModalOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [imageModalOpen]);

  const pick = (file) => {
    setPending((p) => { if (p) URL.revokeObjectURL(p.url); return { file, url: URL.createObjectURL(file), name: file.name || 'barcode-image' }; });
    setPicking(false); setError(''); setStatus('');
  };
  const discard = () => { setPending((p) => { if (p) URL.revokeObjectURL(p.url); return null; }); setError(''); };

  async function send(method, payload) {
    const r = await fetch('/api/barcode-image', {
      method, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unitId: detail.unitId, business: business || '', seen: detail.barcodeImageStored ?? '', ...payload }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'The server could not do that.');
    return d;
  }

  async function save() {
    if (!pending) return;
    setBusy(true); setError(''); setStatus('');
    try {
      const up = await uploadBarcodeImage(pending.file);
      const d = await send('POST', { url: up.url, name: pending.name });
      onSaved({ barcodeImageUrl: d.barcodeImageUrl, barcodeImageStored: d.barcodeImageStored });
      discard();
      setStatus('✓ Saved');
    } catch (e) {
      setError(e.message || '⚠ Barcode image upload failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true); setError(''); setStatus('');
    try {
      const d = await send('DELETE', {});
      onSaved({ barcodeImageUrl: d.barcodeImageUrl, barcodeImageStored: d.barcodeImageStored });
      setConfirmRemove(false);
      setStatus('Barcode image removed.');
    } catch (e) {
      setError(e.message);
      setConfirmRemove(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overflow-hidden rounded border border-line" aria-label="Barcode image">
      <div className="bg-[#f4f7fb] px-4 py-3 text-[12px] font-semibold uppercase tracking-wide text-inkmuted">Barcode Image</div>
      <div className="space-y-2 p-3">
        {pending && saved ? (
          <>
            <div className="text-[12px] font-bold uppercase tracking-wide text-[#8a5a00]">Existing barcode image found</div>
            <div className="grid grid-cols-2 gap-2">
              <BarcodeImageThumb label="Existing image" src={detail.barcodeImageUrl} alt={`Existing barcode image of ${detail.barcodeNo}`} height={110} onClick={() => { setModalImageSrc(detail.barcodeImageUrl); setModalImageAlt(`Existing barcode image of ${detail.barcodeNo}`); setImageModalOpen(true); }} />
              <BarcodeImageThumb label="New image" src={pending.url} alt={`New barcode image of ${detail.barcodeNo}`} height={110} />
            </div>
            <div className="text-[12.5px] text-ink">Do you want to replace the existing barcode image?</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn" onClick={discard} disabled={busy}>Keep Existing</button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
                {busy ? <span className="spin" /> : null} Replace Image
              </button>
            </div>
          </>
        ) : pending ? (
          <>
            <BarcodeImageThumb label="Selected image" src={pending.url} alt={`New barcode image of ${detail.barcodeNo}`} height={170} />
            <div className="text-[12px] text-inkmuted">Status: Pending upload</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
                {busy ? <span className="spin" /> : <Icon name="check" size={14} />} Save Image
              </button>
              <button type="button" className="btn" onClick={discard} disabled={busy}>Cancel</button>
            </div>
          </>
        ) : (
          <>
            <BarcodeImageThumb
              src={detail.barcodeImageUrl}
              fallbackSrc={detail.itemImageUrl}
              alt={`Barcode image of ${detail.barcodeNo}`}
              height={170}
              onClick={detail.barcodeImageUrl || detail.itemImageUrl ? () => {
                setModalImageSrc(detail.barcodeImageUrl || detail.itemImageUrl);
                setModalImageAlt(`Barcode image of ${detail.barcodeNo}`);
                setImageModalOpen(true);
              } : null}
            />
            {saved ? (
              <>
                {status && <div className="text-[12px] font-semibold text-okgreen" role="status">Status: {status}</div>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn" onClick={() => { setPicking(true); setError(''); }} disabled={busy}>
                    <Icon name="upload" size={14} /> Replace Image
                  </button>
                  <button type="button" className="btn" onClick={() => setConfirmRemove(true)} disabled={busy}>
                    <Icon name="trash" size={14} /> Remove Image
                  </button>
                </div>
              </>
            ) : (
              <>
                {status && <div className="text-[12px] text-inkmuted" role="status">{status}</div>}
                {!picking && (
                  <button type="button" className="btn" onClick={() => { setPicking(true); setError(''); }} disabled={busy}>
                    <Icon name="upload" size={14} /> Upload Barcode Image
                  </button>
                )}
              </>
            )}
            {picking && (
              <>
                <BarcodeImageInput onPicked={pick} disabled={busy} />
                <button type="button" className="btn h-8" onClick={() => setPicking(false)} disabled={busy}>Cancel</button>
              </>
            )}
          </>
        )}
        {error && <div className="flash flash-err text-[12.5px]" role="alert">{error}</div>}
      </div>

      {confirmRemove && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-label="Remove barcode image?">
          <div className="w-full max-w-[440px] rounded-lg bg-white shadow-xl">
            <div className="border-b border-line px-5 py-3 text-[15px] font-bold uppercase tracking-wide">Remove barcode image?</div>
            <div className="space-y-2 p-5 text-[13px]">
              <p>This will remove the barcode image associated with this barcode (<span className="font-mono">{detail.barcodeNo}</span>).</p>
              <div className="w-[160px]"><BarcodeImageThumb src={detail.barcodeImageUrl} alt={`Barcode image of ${detail.barcodeNo}`} height={100} onClick={() => { setModalImageSrc(detail.barcodeImageUrl); setModalImageAlt(`Barcode image of ${detail.barcodeNo}`); setImageModalOpen(true); }} /></div>
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
              <button type="button" className="btn" onClick={() => setConfirmRemove(false)} disabled={busy}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={remove} disabled={busy}>
                {busy ? <span className="spin" /> : <Icon name="trash" size={14} />} Remove Image
              </button>
            </div>
          </div>
        </div>
      )}

      {imageModalOpen && modalImageSrc && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-label="Expanded image"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setImageModalOpen(false); }}
        >
          <div className="relative flex max-h-[calc(100vh-2rem)] max-w-[calc(100vw-2rem)] items-center justify-center">
            <button
              type="button"
              onClick={() => setImageModalOpen(false)}
              aria-label="Close"
              className="absolute -top-8 right-0 rounded bg-white/10 px-2 py-1 text-2xl leading-none text-white hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              ×
            </button>
            <FallbackImg
              src={modalImageSrc}
              alt={modalImageAlt}
              className="max-h-[calc(100vh-2rem)] max-w-[calc(100vw-2rem)] object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}

/* A unit imported from the other ERP's Barcode Report (Barcode Report ->
   Import): that ERP's own movement list, its totals and its stock by
   location, as its Details page showed them. History only - this ERP's
   ledger is the table above. */
function SourceHistory({ history }) {
  const moves = history.movements || [];
  const totals = history.totals || {};
  const shown = totals.printed && Object.keys(totals.printed).length ? totals.printed : totals.computed || {};
  return (
    <div className="card mt-4">
      <div className="card-head">
        <span className="card-title"><Icon name="file" size={15} /> Movements on erp.orbiteerp.com</span>
      </div>
      <div className="card-body">
        <div className="overflow-x-auto">
          <table className="dt">
            <thead>
              <tr>
                {['Location', 'Doc Date', 'Type', 'Doc No', 'Supplier/Cust/Location', 'Particulars', 'Stock Point',
                  'Receipts', 'Issues', 'Balance', 'Qty', 'Final Price', 'Net Amt'].map((h) => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {moves.length === 0
                ? <tr><td colSpan="13" className="dt-empty">No movements were imported for this barcode.</td></tr>
                : moves.map((m) => (
                  <tr key={m.key}>
                    <td>{text(m.location)}</td>
                    <td>{when(m.docDate)}</td>
                    <td>{text(m.docType)}</td>
                    <td>{text(m.docNo)}</td>
                    <td>{text(m.party)}</td>
                    <td>{text(m.particulars)}</td>
                    <td>{text(m.stockPoint)}</td>
                    <td>{m.receipts}</td>
                    <td>{m.issues}</td>
                    <td>{m.balance}</td>
                    <td>{m.qty}</td>
                    <td>{money(m.finalPrice)}</td>
                    <td>{money(m.netAmount)}</td>
                  </tr>
                ))}
            </tbody>
            {moves.length > 0 && (
              <tfoot>
                <tr className="font-semibold">
                  <td colSpan="7">Total</td>
                  <td>{text(shown.receipts)}</td>
                  <td>{text(shown.issues)}</td>
                  <td>{text(shown.balance)}</td>
                  <td />
                  <td />
                  <td>{money(shown.netAmount)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {totals.mismatches?.length > 0 && (
          <div className="flash flash-err mt-2">
            The rows add up to {totals.mismatches.map((k) => `${k} ${totals.computed[k]}`).join(', ')} - the page&apos;s totals said otherwise.
          </div>
        )}
        {(history.stock || []).length > 0 && (
          <table className="dt mt-4">
            <thead><tr><th>Location</th><th>Stock Point</th><th>Stock</th></tr></thead>
            <tbody>
              {history.stock.map((s) => (
                <tr key={s.location + '|' + s.stockPoint}>
                  <td>{text(s.location)}</td><td>{text(s.stockPoint)}</td><td>{money(s.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

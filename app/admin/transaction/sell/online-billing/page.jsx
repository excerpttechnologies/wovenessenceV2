// 'use client';
// import { useMemo, useState } from 'react';
// import ListView from '@/components/ListView';
// import Icon from '@/components/Icon';

// /* Online Billing — website e-commerce orders displayed in the ERP POS style.
//    Read-only view sourced from the Website `orders` collection via /api/sell-online. */

// const STATUS_TABS = [
//   { key: 'Paid', label: 'Paid Orders' },
//   { key: 'All', label: 'All Orders' },
//   { key: 'Pending', label: 'Awaiting Payment' },
//   { key: 'Failed', label: 'Failed / Cancelled' },
// ];

// const PAYMENT_LOOK = {
//   paid: { tick: true, className: 'text-okgreen' },
//   pending: { tick: false, className: 'text-warnyellow' },
//   failed: { tick: false, className: 'text-danger' },
//   refunded: { tick: false, className: 'text-inkmuted' },
// };

// function fmtIstDateTime(value) {
//   if (!value) return '';
//   const dt = new Date(value);
//   if (Number.isNaN(dt.getTime())) return String(value);
//   const parts = new Intl.DateTimeFormat('en-GB', {
//     timeZone: 'Asia/Kolkata',
//     day: '2-digit',
//     month: '2-digit',
//     year: 'numeric',
//     hour: '2-digit',
//     minute: '2-digit',
//     second: '2-digit',
//     hour12: true,
//   }).formatToParts(dt);
//   const get = (t) => parts.find((p) => p.type === t)?.value || '';
//   return `${get('day')}-${get('month')}-${get('year')} ${get('hour')}:${get('minute')}:${get('second')} ${get('dayPeriod').toUpperCase()}`;
// }

// function fmtMoney(value) {
//   const n = Math.round(((Number(value) || 0) + Number.EPSILON) * 100) / 100;
//   return Number.isInteger(n) ? String(n) : n.toFixed(2);
// }

// function escHtml(v) {
//   return String(v ?? '')
//     .replace(/&/g, '&amp;')
//     .replace(/</g, '&lt;')
//     .replace(/>/g, '&gt;')
//     .replace(/"/g, '&quot;');
// }

// function openPrintSlip(row) {
//   const win = window.open('', '_blank', 'width=900,height=720');
//   if (!win) {
//     window.alert('Please allow pop-ups in your browser to print this order.');
//     return;
//   }
//   const addr = row.shippingAddress || {};
//   const addressLines = [
//     addr.line1,
//     addr.line2,
//     [addr.city, addr.state, addr.pincode].filter(Boolean).join(', '),
//     addr.country,
//   ]
//     .filter(Boolean)
//     .map(escHtml)
//     .join('<br/>');

//   const itemRows = (row.items || [])
//     .map(
//       (it, i) => `
//       <tr>
//         <td style="text-align:center">${i + 1}</td>
//         <td>${escHtml(it.name || it.sku)}<br/><small style="color:#666">Barcode/SKU: ${escHtml(it.sku)}</small></td>
//         <td style="text-align:right">${escHtml(it.qty)} ${escHtml(it.uom || 'PC')}</td>
//         <td style="text-align:right">&#8377;${fmtMoney(it.rate)}</td>
//         <td style="text-align:right">&#8377;${fmtMoney(it.gst)}</td>
//         <td style="text-align:right">&#8377;${fmtMoney(it.amount)}</td>
//       </tr>`
//     )
//     .join('');

//   win.document.write(`<!DOCTYPE html>
// <html>
// <head>
//   <meta charset="utf-8" />
//   <title>Online Order ${escHtml(row.invoiceNo)}</title>
//   <style>
//     body { font-family: Arial, sans-serif; color: #111; margin: 24px; font-size: 13px; }
//     h2 { margin: 0 0 4px; font-size: 18px; }
//     .meta { display: flex; justify-content: space-between; gap: 20px; border-top: 1px solid #ddd; border-bottom: 1px solid #ddd; padding: 12px 0; margin: 14px 0; }
//     .box { flex: 1; }
//     table { width: 100%; border-collapse: collapse; margin-top: 10px; }
//     th, td { border: 1px solid #ddd; padding: 7px 8px; vertical-align: top; }
//     th { background: #f5f7fa; text-align: left; font-size: 12px; }
//     .totals { width: 300px; margin-left: auto; margin-top: 14px; }
//     .totals td { border: none; padding: 4px 6px; }
//     .grand { border-top: 1px solid #222 !important; font-weight: bold; font-size: 15px; }
//     @media print { body { margin: 12px; } }
//   </style>
// </head>
// <body>
//   <div style="display:flex;justify-content:space-between;align-items:flex-start;">
//     <div>
//       <h2>TEMPLE FABRICS — WOVEN ESSENCE (ONLINE)</h2>
//       <div>Website Order Slip</div>
//     </div>
//     <div style="text-align:right">
//       <div><strong>Order No:</strong> ${escHtml(row.invoiceNo)}</div>
//       ${row.erpInvoiceNo ? `<div><strong>ERP Bill No:</strong> ${escHtml(row.erpInvoiceNo)}</div>` : ''}
//       <div><strong>Date:</strong> ${escHtml(fmtIstDateTime(row.createdAt || row.date))}</div>
//       <div><strong>Payment:</strong> ${escHtml(row.billingType)} (${escHtml(row.paymentStatus)})</div>
//     </div>
//   </div>

//   <div class="meta">
//     <div class="box">
//       <strong>Customer / Ship To</strong><br/>
//       ${escHtml(row.customerName)}<br/>
//       Phone: ${escHtml(row.customerContact || '-')}<br/>
//       ${addressLines || '-'}
//     </div>
//     <div class="box" style="text-align:right">
//       <strong>Order Status:</strong> ${escHtml(row.orderStatus)}<br/>
//       <strong>Stock:</strong> ${escHtml(row.stockStatus)}<br/>
//       ${row.paymentTransactionId ? `<strong>Payment Ref:</strong> ${escHtml(row.paymentTransactionId)}<br/>` : ''}
//       ${row.shipping?.awbNo ? `<strong>AWB:</strong> ${escHtml(row.shipping.awbNo)} (${escHtml(row.shipping.courierName || '')})` : ''}
//     </div>
//   </div>

//   <table>
//     <thead>
//       <tr>
//         <th style="width:45px;text-align:center">#</th>
//         <th>Item</th>
//         <th style="width:90px;text-align:right">Qty</th>
//         <th style="width:90px;text-align:right">Rate</th>
//         <th style="width:90px;text-align:right">GST</th>
//         <th style="width:100px;text-align:right">Amount</th>
//       </tr>
//     </thead>
//     <tbody>${itemRows}</tbody>
//   </table>

//   <table class="totals">
//     <tr><td>Subtotal</td><td style="text-align:right">&#8377;${fmtMoney(row.subTotal)}</td></tr>
//     ${Number(row.discountTotal) > 0 ? `<tr><td>Discount ${row.couponCode ? `(${escHtml(row.couponCode)})` : ''}</td><td style="text-align:right">-&#8377;${fmtMoney(row.discountTotal)}</td></tr>` : ''}
//     <tr><td>Shipping</td><td style="text-align:right">&#8377;${fmtMoney(row.shippingCharge)}</td></tr>
//     <tr><td>GST (Included)</td><td style="text-align:right">&#8377;${fmtMoney(row.gstTotal)}</td></tr>
//     <tr class="grand"><td>Total</td><td style="text-align:right">&#8377;${fmtMoney(row.netAmount ?? row.totalAmount)}</td></tr>
//   </table>
// </body>
// </html>`);
//   win.document.close();
//   win.focus();
//   setTimeout(() => win.print(), 200);
// }

// const PayMark = ({ row }) => {
//   const mode = String(row.billingType || 'RAZORPAY').toUpperCase();
//   const isCod = mode === 'COD';
//   return (
//     <span className="inline-flex items-center gap-1">
//       <span
//         title={mode}
//         aria-label={mode}
//         className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full text-white"
//         style={{ backgroundColor: isCod ? '#16a34a' : '#2563a9' }}
//       >
//         <Icon name={isCod ? 'cash' : 'card'} size={11} stroke={2} />
//       </span>
//       <span className="text-[10.5px] font-medium text-inkmuted">{mode}</span>
//     </span>
//   );
// };

// const BASE_CONFIG = {
//   title: 'Online Billing',
//   basePath: '/admin/',
//   slugPath: 'transaction/sell/online-billing',
//   endpoint: '/api/sell-online',
//   pager: 'numbered',
//   sortable: true,
//   scope: ['business', 'location', 'finYear'],
//   actionPosition: 'right',
//   nowrapHead: true,
//   actionVariant: 'buttons',
//   summaryCards: [
//     { k: 'count', label: 'Total Invoices', icon: 'voucher', color: '#2563a9' },
//     { k: 'totalAmount', label: 'Total Amount', f: 'wholeAmount', icon: 'chart', color: '#7c3aed' },
//     { k: 'paid', label: 'Collected', f: 'wholeAmount', breakdown: 'paidBy', breakdownSide: 'right', icon: 'cash', color: '#16a34a' },
//     { k: 'totalQty', label: 'Qty Sold', f: 'qty', breakdown: 'qtyBy', breakdownSide: 'right', icon: 'box', color: '#f59e0b' },
//   ],
//   filters: [
//     { k: 'invoiceNo', label: 'Order / Invoice No', type: 'text' },
//     { k: 'startDate', label: 'Start Date', type: 'date', def: 'today' },
//     { k: 'endDate', label: 'End Date', type: 'date', def: 'today' },
//   ],
//   columns: [
//     { k: 'date', t: 'Date', value: (row) => fmtIstDateTime(row.createdAt || row.date) },
//     {
//       k: 'invoiceNo',
//       t: 'Order No',
//       render: (row) => (
//         <span className="inline-flex flex-col leading-tight">
//           <span className="font-semibold text-ink">{row.invoiceNo}</span>
//           {row.erpInvoiceNo && (
//             <span className="text-[11px] font-medium text-inkmuted">{row.erpInvoiceNo}</span>
//           )}
//         </span>
//       ),
//     },
//     {
//       k: 'customerName',
//       t: 'Customer Name',
//       render: (row) => (
//         <span className="inline-flex flex-col leading-tight">
//           <span className="font-medium">{row.customerName}</span>
//           {row.customerCity && (
//             <span className="text-[11px] text-inkmuted">{row.customerCity}</span>
//           )}
//         </span>
//       ),
//     },
//     { k: 'customerContact', t: 'Customer Contact' },
//     { k: 'salesChannel', t: 'Channel' },
//     {
//       k: 'totalAmount',
//       t: 'Amount',
//       f: 'wholeAmount',
//       render: (r) => {
//         const status = String(r.paymentStatus || '').trim();
//         const look = PAYMENT_LOOK[status.toLowerCase()] || { tick: false, className: 'text-inkmuted' };
//         return (
//           <span className="inline-flex flex-col gap-0.5 leading-tight">
//             <span className={'font-semibold ' + (status.toLowerCase() === 'paid' ? 'text-okgreen' : 'text-ink')}>
//               {'₹' + fmtMoney(r.totalAmount)}
//             </span>
//             {status && (
//               <span className={'inline-flex items-center gap-1 text-[11px] font-semibold ' + look.className}>
//                 {look.tick && <Icon name="checkCircle" size={12} />}
//                 {status}
//               </span>
//             )}
//             <PayMark row={r} />
//           </span>
//         );
//       },
//     },
//     { k: 'totalItems', t: 'Total Items' },
//     {
//       k: 'orderStatus',
//       t: 'Order / Stock',
//       render: (r) => (
//         <span className="inline-flex flex-col gap-1 leading-tight">
//           <span className="pill pill-grey w-fit">{r.orderStatus}</span>
//           <span
//             className={
//               'text-[10.5px] font-semibold ' +
//               (r.stockStatus === 'Deducted'
//                 ? 'text-okgreen'
//                 : r.stockStatus === 'Restored'
//                   ? 'text-brand-link'
//                   : 'text-inkmuted')
//             }
//           >
//             Stock: {r.stockStatus}
//           </span>
//         </span>
//       ),
//     },
//   ],
// };

// function OrderPreviewModal({ row, onClose }) {
//   const addr = row.shippingAddress || {};
//   return (
//     <div
//       className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
//       onMouseDown={onClose}
//     >
//       <div
//         className="my-6 w-full max-w-5xl overflow-hidden rounded-lg bg-white shadow-xl"
//         onMouseDown={(e) => e.stopPropagation()}
//       >
//         <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
//           <div>
//             <h2 className="text-base font-bold text-ink">
//               Online Order {row.invoiceNo}
//               {row.erpInvoiceNo ? ` · ERP ${row.erpInvoiceNo}` : ''}
//             </h2>
//             <p className="text-xs text-inkmuted">
//               {fmtIstDateTime(row.createdAt || row.date)} · {row.billingType} ({row.paymentStatus}) · Status: {row.orderStatus}
//             </p>
//           </div>
//           <div className="flex items-center gap-2">
//             <button type="button" className="btn btn-primary" onClick={() => openPrintSlip(row)}>
//               <Icon name="printer" size={14} /> Print Order
//             </button>
//             <button type="button" className="btn" onClick={onClose}>
//               <Icon name="x" size={14} /> Close
//             </button>
//           </div>
//         </div>

//         <div className="grid grid-cols-1 gap-4 border-b border-line bg-[#fafbfc] px-5 py-4 text-xs md:grid-cols-3">
//           <div>
//             <div className="mb-1 font-semibold uppercase text-inkmuted">Customer</div>
//             <div className="text-sm font-semibold text-ink">{row.customerName}</div>
//             <div>Phone: {row.customerContact || '—'}</div>
//             {row.paymentTransactionId && <div>Txn ID: {row.paymentTransactionId}</div>}
//           </div>
//           <div>
//             <div className="mb-1 font-semibold uppercase text-inkmuted">Shipping Address</div>
//             <div>{addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}</div>
//             <div>{[addr.city, addr.state, addr.pincode].filter(Boolean).join(', ')}</div>
//             <div>{addr.country || 'India'}</div>
//           </div>
//           <div>
//             <div className="mb-1 font-semibold uppercase text-inkmuted">Fulfilment & Stock</div>
//             <div>Stock Status: <b>{row.stockStatus}</b></div>
//             {row.shipping?.courierName && <div>Courier: {row.shipping.courierName}</div>}
//             {row.shipping?.awbNo && <div>AWB: <b>{row.shipping.awbNo}</b></div>}
//             {row.shipping?.status && <div>Shipping: {row.shipping.status}</div>}
//           </div>
//         </div>

//         <div className="overflow-x-auto px-5 py-4">
//           <table className="dt w-full">
//             <thead>
//               <tr>
//                 <th>#</th>
//                 <th>Item / Description</th>
//                 <th>Barcode / SKU</th>
//                 <th className="!text-right">Qty</th>
//                 <th className="!text-right">Rate</th>
//                 <th className="!text-right">GST</th>
//                 <th className="!text-right">Amount</th>
//               </tr>
//             </thead>
//             <tbody>
//               {(row.items || []).map((it, idx) => (
//                 <tr key={`${it.sku}-${idx}`}>
//                   <td>{idx + 1}</td>
//                   <td>
//                     <div className="flex items-center gap-2.5">
//                       {it.image && (
//                         /* eslint-disable-next-line @next/next/no-img-element */
//                         <img
//                           src={it.image}
//                           alt={it.name || it.sku}
//                           className="h-10 w-10 shrink-0 rounded border border-line object-cover"
//                         />
//                       )}
//                       <span className="font-medium text-ink">{it.name || it.sku}</span>
//                     </div>
//                   </td>
//                   <td>{it.sku}</td>
//                   <td className="!text-right">{it.qty} {it.uom || 'PC'}</td>
//                   <td className="!text-right">₹{fmtMoney(it.rate)}</td>
//                   <td className="!text-right">₹{fmtMoney(it.gst)}</td>
//                   <td className="!text-right font-semibold">₹{fmtMoney(it.amount)}</td>
//                 </tr>
//               ))}
//             </tbody>
//           </table>

//           <div className="mt-4 flex justify-end">
//             <dl className="w-full max-w-xs space-y-1 text-xs">
//               <div className="flex justify-between">
//                 <dt className="text-inkmuted">Subtotal</dt>
//                 <dd>₹{fmtMoney(row.subTotal)}</dd>
//               </div>
//               {Number(row.discountTotal) > 0 && (
//                 <div className="flex justify-between text-okgreen">
//                   <dt>Discount {row.couponCode ? `(${row.couponCode})` : ''}</dt>
//                   <dd>-₹{fmtMoney(row.discountTotal)}</dd>
//                 </div>
//               )}
//               <div className="flex justify-between">
//                 <dt className="text-inkmuted">Shipping Charge</dt>
//                 <dd>₹{fmtMoney(row.shippingCharge)}</dd>
//               </div>
//               <div className="flex justify-between">
//                 <dt className="text-inkmuted">GST (Included)</dt>
//                 <dd>₹{fmtMoney(row.gstTotal)}</dd>
//               </div>
//               <div className="flex justify-between border-t border-line pt-1.5 text-sm font-bold text-ink">
//                 <dt>Net Total</dt>
//                 <dd>₹{fmtMoney(row.netAmount ?? row.totalAmount)}</dd>
//               </div>
//             </dl>
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// }

// export default function TransactionSellOnlineBillingPage() {
//   const [statusTab, setStatusTab] = useState('Paid');
//   const [viewRow, setViewRow] = useState(null);

//   const cfg = useMemo(
//     () => ({
//       ...BASE_CONFIG,
//       fixedQuery: { paymentStatus: statusTab },
//       actionMenu: [
//         { label: 'View', icon: 'eye', onClick: (row) => setViewRow(row) },
//         { label: 'Print Invoice', icon: 'printer', onClick: (row) => openPrintSlip(row) },
//       ],
//     }),
//     [statusTab]
//   );

//   return (
//     <>
//       <div className="mb-3 flex flex-wrap items-center gap-2">
//         {STATUS_TABS.map((tab) => {
//           const active = statusTab === tab.key;
//           return (
//             <button
//               key={tab.key}
//               type="button"
//               onClick={() => setStatusTab(tab.key)}
//               className={
//                 'btn h-8 px-3 text-xs ' +
//                 (active ? 'btn-primary' : 'bg-white text-inkmuted hover:text-ink')
//               }
//             >
//               {tab.label}
//             </button>
//           );
//         })}
//       </div>

//       <ListView key={statusTab} cfg={cfg} />

//       {viewRow && <OrderPreviewModal row={viewRow} onClose={() => setViewRow(null)} />}
//     </>
//   );
// }




'use client';
import { useMemo, useState } from 'react';
import ListView from '@/components/ListView';
import Icon from '@/components/Icon';

/* Online Billing — website e-commerce orders displayed in the ERP POS style.
   Read-only view sourced from the Website `orders` collection via /api/sell-online. */

const STATUS_TABS = [
  { key: 'Paid', label: 'Paid Orders' },
  { key: 'All', label: 'All Orders' },
  { key: 'Pending', label: 'Awaiting Payment' },
  { key: 'Failed', label: 'Failed / Cancelled' },
];

const PAYMENT_LOOK = {
  paid: { tick: true, className: 'text-okgreen' },
  pending: { tick: false, className: 'text-warnyellow' },
  failed: { tick: false, className: 'text-danger' },
  refunded: { tick: false, className: 'text-inkmuted' },
};

function fmtIstDateTime(value) {
  if (!value) return '';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).formatToParts(dt);
  const get = (t) => parts.find((p) => p.type === t)?.value || '';
  return `${get('day')}-${get('month')}-${get('year')} ${get('hour')}:${get('minute')}:${get('second')} ${get('dayPeriod').toUpperCase()}`;
}

function fmtMoney(value) {
  const n = Math.round(((Number(value) || 0) + Number.EPSILON) * 100) / 100;
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function escHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function orderReference(row) {
  return row.erpInvoiceNo || row.invoiceNo || 'Unavailable';
}

function orderTitle(row) {
  return (row.erpInvoiceNo ? 'Online Bill ' : 'Online Order ') + orderReference(row);
}

function openPrintSlip(row) {
  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) {
    window.alert('Please allow pop-ups in your browser to print this order.');
    return;
  }
  const addr = row.shippingAddress || {};
  const addressLines = [
    addr.line1,
    addr.line2,
    [addr.city, addr.state, addr.pincode].filter(Boolean).join(', '),
    addr.country,
  ]
    .filter(Boolean)
    .map(escHtml)
    .join('<br/>');

  const itemRows = (row.items || [])
    .map(
      (it, i) => `
      <tr>
        <td style="text-align:center">${i + 1}</td>
        <td>${escHtml(it.name || it.sku)}<br/><small style="color:#666">Barcode/SKU: ${escHtml(it.sku)}</small></td>
        <td style="text-align:right">${escHtml(it.qty)} ${escHtml(it.uom || 'PC')}</td>
        <td style="text-align:right">&#8377;${fmtMoney(it.rate)}</td>
        <td style="text-align:right">&#8377;${fmtMoney(it.gst)}</td>
        <td style="text-align:right">&#8377;${fmtMoney(it.amount)}</td>
      </tr>`
    )
    .join('');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escHtml(orderTitle(row))}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111; margin: 24px; font-size: 13px; }
    h2 { margin: 0 0 4px; font-size: 18px; }
    .meta { display: flex; justify-content: space-between; gap: 20px; border-top: 1px solid #ddd; border-bottom: 1px solid #ddd; padding: 12px 0; margin: 14px 0; }
    .box { flex: 1; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border: 1px solid #ddd; padding: 7px 8px; vertical-align: top; }
    th { background: #f5f7fa; text-align: left; font-size: 12px; }
    .totals { width: 300px; margin-left: auto; margin-top: 14px; }
    .totals td { border: none; padding: 4px 6px; }
    .grand { border-top: 1px solid #222 !important; font-weight: bold; font-size: 15px; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;">
    <div>
      <h2>TEMPLE FABRICS — WOVEN ESSENCE (ONLINE)</h2>
      <div>Website Order Slip</div>
    </div>
    <div style="text-align:right">
      <div><strong>${row.erpInvoiceNo ? 'Bill No' : 'Order No'}:</strong> ${escHtml(orderReference(row))}</div>
      ${row.erpInvoiceNo && row.invoiceNo && row.invoiceNo !== row.erpInvoiceNo ? `<div><strong>Order No:</strong> ${escHtml(row.invoiceNo)}</div>` : ''}
      <div><strong>Date:</strong> ${escHtml(fmtIstDateTime(row.createdAt || row.date))}</div>
      <div><strong>Payment:</strong> ${escHtml(row.billingType)} (${escHtml(row.paymentStatus)})</div>
    </div>
  </div>

  <div class="meta">
    <div class="box">
      <strong>Customer / Ship To</strong><br/>
      ${escHtml(row.customerName)}<br/>
      Phone: ${escHtml(row.customerContact || '-')}<br/>
      ${addressLines || '-'}
    </div>
    <div class="box" style="text-align:right">
      <strong>Order Status:</strong> ${escHtml(row.orderStatus)}<br/>
      <strong>Stock:</strong> ${escHtml(row.stockStatus)}<br/>
      ${row.paymentTransactionId ? `<strong>Payment Ref:</strong> ${escHtml(row.paymentTransactionId)}<br/>` : ''}
      ${row.shipping?.awbNo ? `<strong>AWB:</strong> ${escHtml(row.shipping.awbNo)} (${escHtml(row.shipping.courierName || '')})` : ''}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:45px;text-align:center">#</th>
        <th>Item</th>
        <th style="width:90px;text-align:right">Qty</th>
        <th style="width:90px;text-align:right">Rate</th>
        <th style="width:90px;text-align:right">GST</th>
        <th style="width:100px;text-align:right">Amount</th>
      </tr>
    </thead>
    <tbody>${itemRows}</tbody>
  </table>

  <table class="totals">
    <tr><td>Subtotal</td><td style="text-align:right">&#8377;${fmtMoney(row.subTotal)}</td></tr>
    ${Number(row.discountTotal) > 0 ? `<tr><td>Discount ${row.couponCode ? `(${escHtml(row.couponCode)})` : ''}</td><td style="text-align:right">-&#8377;${fmtMoney(row.discountTotal)}</td></tr>` : ''}
    <tr><td>Shipping</td><td style="text-align:right">&#8377;${fmtMoney(row.shippingCharge)}</td></tr>
    <tr><td>GST (Included)</td><td style="text-align:right">&#8377;${fmtMoney(row.gstTotal)}</td></tr>
    <tr class="grand"><td>Total</td><td style="text-align:right">&#8377;${fmtMoney(row.netAmount ?? row.totalAmount)}</td></tr>
  </table>
</body>
</html>`);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 200);
}

const PayMark = ({ row }) => {
  const mode = String(row.billingType || 'RAZORPAY').toUpperCase();
  const isCod = mode === 'COD';
  return (
    <span className="inline-flex items-center gap-1">
      <span
        title={mode}
        aria-label={mode}
        className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full text-white"
        style={{ backgroundColor: isCod ? '#16a34a' : '#2563a9' }}
      >
        <Icon name={isCod ? 'cash' : 'card'} size={11} stroke={2} />
      </span>
      <span className="text-[10.5px] font-medium text-inkmuted">{mode}</span>
    </span>
  );
};

const BASE_CONFIG = {
  title: 'Online Billing',
  basePath: '/admin/',
  slugPath: 'transaction/sell/online-billing',
  endpoint: '/api/sell-online',
  pager: 'numbered',
  sortable: true,
  scope: ['business', 'location', 'finYear'],
  actionPosition: 'right',
  nowrapHead: true,
  actionVariant: 'buttons',
  summaryCards: [
    { k: 'count', label: 'Total Invoices', icon: 'voucher', color: '#2563a9' },
    { k: 'totalAmount', label: 'Total Amount', f: 'wholeAmount', icon: 'chart', color: '#7c3aed' },
    { k: 'paid', label: 'Collected', f: 'wholeAmount', breakdown: 'paidBy', breakdownSide: 'right', icon: 'cash', color: '#16a34a' },
    { k: 'totalQty', label: 'Qty Sold', f: 'qty', breakdown: 'qtyBy', breakdownSide: 'right', icon: 'box', color: '#f59e0b' },
  ],
  filters: [
    { k: 'invoiceNo', label: 'Order / Invoice No', type: 'text' },
    { k: 'startDate', label: 'Start Date', type: 'date' },
    { k: 'endDate', label: 'End Date', type: 'date' },
  ],
  columns: [
    { k: 'date', t: 'Date', value: (row) => fmtIstDateTime(row.createdAt || row.date) },
    {
      k: 'invoiceNo',
      t: 'Order / Bill No',
      value: orderReference,
      render: (row) => (
        <span className="inline-flex flex-col leading-tight">
          <span className="font-semibold text-ink">{orderReference(row)}</span>
          {row.erpInvoiceNo && row.invoiceNo && row.invoiceNo !== row.erpInvoiceNo && (
            <span className="text-[11px] text-inkmuted">{row.invoiceNo}</span>
          )}
        </span>
      ),
    },
    {
      k: 'customerName',
      t: 'Customer Name',
      render: (row) => (
        <span className="inline-flex flex-col leading-tight">
          <span className="font-medium">{row.customerName}</span>
          {row.customerCity && (
            <span className="text-[11px] text-inkmuted">{row.customerCity}</span>
          )}
        </span>
      ),
    },
    { k: 'customerContact', t: 'Customer Contact' },
    { k: 'salesChannel', t: 'Channel' },
    {
      k: 'totalAmount',
      t: 'Amount',
      f: 'wholeAmount',
      render: (r) => {
        const status = String(r.paymentStatus || '').trim();
        const look = PAYMENT_LOOK[status.toLowerCase()] || { tick: false, className: 'text-inkmuted' };
        return (
          <span className="inline-flex flex-col gap-0.5 leading-tight">
            <span className={'font-semibold ' + (status.toLowerCase() === 'paid' ? 'text-okgreen' : 'text-ink')}>
              {'₹' + fmtMoney(r.totalAmount)}
            </span>
            {status && (
              <span className={'inline-flex items-center gap-1 text-[11px] font-semibold ' + look.className}>
                {look.tick && <Icon name="checkCircle" size={12} />}
                {status}
              </span>
            )}
            <PayMark row={r} />
          </span>
        );
      },
    },
    { k: 'totalItems', t: 'Total Items' },
    {
      k: 'orderStatus',
      t: 'Order / Stock',
      render: (r) => (
        <span className="inline-flex flex-col gap-1 leading-tight">
          <span className="pill pill-grey w-fit">{r.orderStatus}</span>
          <span
            className={
              'text-[10.5px] font-semibold ' +
              (r.stockStatus === 'Deducted'
                ? 'text-okgreen'
                : r.stockStatus === 'Restored'
                  ? 'text-brand-link'
                  : 'text-inkmuted')
            }
          >
            Stock: {r.stockStatus}
          </span>
        </span>
      ),
    },
  ],
};

function OrderPreviewModal({ row, onClose }) {
  const addr = row.shippingAddress || {};
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
      onMouseDown={onClose}
    >
      <div
        className="my-6 w-full max-w-5xl overflow-hidden rounded-lg bg-white shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-ink">
              {orderTitle(row)}
            </h2>
            <p className="text-xs text-inkmuted">
              {fmtIstDateTime(row.createdAt || row.date)} · {row.billingType} ({row.paymentStatus}) · Status: {row.orderStatus}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={() => openPrintSlip(row)}>
              <Icon name="printer" size={14} /> Print Order
            </button>
            <button type="button" className="btn" onClick={onClose}>
              <Icon name="x" size={14} /> Close
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 border-b border-line bg-[#fafbfc] px-5 py-4 text-xs md:grid-cols-3">
          <div>
            <div className="mb-1 font-semibold uppercase text-inkmuted">Customer</div>
            <div className="text-sm font-semibold text-ink">{row.customerName}</div>
            <div>Phone: {row.customerContact || '—'}</div>
            {row.paymentTransactionId && <div>Txn ID: {row.paymentTransactionId}</div>}
          </div>
          <div>
            <div className="mb-1 font-semibold uppercase text-inkmuted">Shipping Address</div>
            <div>{addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}</div>
            <div>{[addr.city, addr.state, addr.pincode].filter(Boolean).join(', ')}</div>
            <div>{addr.country || 'India'}</div>
          </div>
          <div>
            <div className="mb-1 font-semibold uppercase text-inkmuted">Fulfilment & Stock</div>
            <div>Stock Status: <b>{row.stockStatus}</b></div>
            {row.shipping?.courierName && <div>Courier: {row.shipping.courierName}</div>}
            {row.shipping?.awbNo && <div>AWB: <b>{row.shipping.awbNo}</b></div>}
            {row.shipping?.status && <div>Shipping: {row.shipping.status}</div>}
          </div>
        </div>

        <div className="overflow-x-auto px-5 py-4">
          <table className="dt w-full">
            <thead>
              <tr>
                <th>#</th>
                <th>Item / Description</th>
                <th>Barcode / SKU</th>
                <th className="!text-right">Qty</th>
                <th className="!text-right">Rate</th>
                <th className="!text-right">GST</th>
                <th className="!text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(row.items || []).map((it, idx) => (
                <tr key={`${it.sku}-${idx}`}>
                  <td>{idx + 1}</td>
                  <td>
                    <div className="flex items-center gap-2.5">
                      {it.image && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={it.image}
                          alt={it.name || it.sku}
                          className="h-10 w-10 shrink-0 rounded border border-line object-cover"
                        />
                      )}
                      <span className="font-medium text-ink">{it.name || it.sku}</span>
                    </div>
                  </td>
                  <td>{it.sku}</td>
                  <td className="!text-right">{it.qty} {it.uom || 'PC'}</td>
                  <td className="!text-right">₹{fmtMoney(it.rate)}</td>
                  <td className="!text-right">₹{fmtMoney(it.gst)}</td>
                  <td className="!text-right font-semibold">₹{fmtMoney(it.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-4 flex justify-end">
            <dl className="w-full max-w-xs space-y-1 text-xs">
              <div className="flex justify-between">
                <dt className="text-inkmuted">Subtotal</dt>
                <dd>₹{fmtMoney(row.subTotal)}</dd>
              </div>
              {Number(row.discountTotal) > 0 && (
                <div className="flex justify-between text-okgreen">
                  <dt>Discount {row.couponCode ? `(${row.couponCode})` : ''}</dt>
                  <dd>-₹{fmtMoney(row.discountTotal)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-inkmuted">Shipping Charge</dt>
                <dd>₹{fmtMoney(row.shippingCharge)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-inkmuted">GST (Included)</dt>
                <dd>₹{fmtMoney(row.gstTotal)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-1.5 text-sm font-bold text-ink">
                <dt>Net Total</dt>
                <dd>₹{fmtMoney(row.netAmount ?? row.totalAmount)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TransactionSellOnlineBillingPage() {
  const [statusTab, setStatusTab] = useState('Paid');
  const [viewRow, setViewRow] = useState(null);

  const cfg = useMemo(
    () => ({
      ...BASE_CONFIG,
      fixedQuery: { paymentStatus: statusTab },
      actionMenu: [
        { label: 'View', icon: 'eye', onClick: (row) => setViewRow(row) },
        { label: 'Print Invoice', icon: 'printer', onClick: (row) => openPrintSlip(row) },
      ],
    }),
    [statusTab]
  );

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {STATUS_TABS.map((tab) => {
          const active = statusTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusTab(tab.key)}
              className={
                'btn h-8 px-3 text-xs ' +
                (active ? 'btn-primary' : 'bg-white text-inkmuted hover:text-ink')
              }
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <ListView key={statusTab} cfg={cfg} />

      {viewRow && <OrderPreviewModal row={viewRow} onClose={() => setViewRow(null)} />}
    </>
  );
}

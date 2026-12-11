// // 'use client';
// // import { useCallback, useEffect, useMemo, useState } from 'react';
// // import { useRouter } from 'next/navigation';
// // import Icon from '@/components/Icon';
// // import MultiSelect from '@/components/MultiSelect';
// // import { useOptions } from '@/components/useOptions';
// // import { useScope } from '@/components/ScopeContext';
// // import { download, toXlsHtml } from '@/lib/format';

// // const TYPES = [
// //   'POS B2B', 'POS B2C', 'SI B2B', 'SR B2B',
// //   'ICSI B2B', 'ICSI B2C', 'ICSR B2B', 'ICSR B2C',
// // ];
// // const COLUMNS = [
// //   { key: 'type', label: 'DESCRIPTION' },
// //   { key: 'records', label: 'NO. OF RECORDS', numeric: true },
// //   { key: 'subTotal', label: 'SUB TOTAL (NET SALES)', numeric: true },
// //   { key: 'taxableAmount', label: 'TAXABLE AMOUNT', numeric: true },
// //   { key: 'igstAmount', label: 'IGST', numeric: true },
// //   { key: 'cgstAmount', label: 'CGST', numeric: true },
// //   { key: 'sgstAmount', label: 'SGST', numeric: true },
// //   { key: 'billDetails', label: 'BILL DETAILS' },
// //   { key: 'itemDetails', label: 'ITEM DETAILS' },
// // ];

// // function dateValue(date) {
// //   const y = date.getFullYear();
// //   const m = String(date.getMonth() + 1).padStart(2, '0');
// //   const d = String(date.getDate()).padStart(2, '0');
// //   return `${y}-${m}-${d}`;
// // }

// // function defaultFilters() {
// //   const to = new Date();
// //   const from = new Date(to);
// //   from.setMonth(from.getMonth() - 1);
// //   return { fromDate: dateValue(from), toDate: dateValue(to), location: '' };
// // }

// // function amount(value) {
// //   return Number(value || 0).toFixed(2);
// // }

// // export default function GstSummaryView() {
// //   const router = useRouter();
// //   const { business, location, finYear, isLocationLocked } = useScope();
// //   const locationOptions = useOptions('companylocations');
// //   const defaults = useMemo(() => defaultFilters(), []);
// //   const [filters, setFilters] = useState(defaults);
// //   const [applied, setApplied] = useState(defaults);
// //   const [selectedTypes, setSelectedTypes] = useState(TYPES);
// //   const [appliedTypes, setAppliedTypes] = useState(TYPES);
// //   const [rows, setRows] = useState([]);
// //   const [totals, setTotals] = useState({});
// //   const [loading, setLoading] = useState(false);
// //   const [error, setError] = useState('');
// //   const [search, setSearch] = useState('');
// //   const [page, setPage] = useState(1);
// //   const [perPage, setPerPage] = useState(15);
// //   const [hiddenColumns, setHiddenColumns] = useState([]);
// //   const [columnsOpen, setColumnsOpen] = useState(false);

// //   const visibleColumns = useMemo(
// //     () => COLUMNS.filter((column) => !hiddenColumns.includes(column.key)),
// //     [hiddenColumns]
// //   );
// //   const filteredRows = useMemo(() => rows.filter((row) =>
// //     row.type.toLowerCase().includes(search.trim().toLowerCase())
// //   ), [rows, search]);
// //   const pageCount = Math.max(1, Math.ceil(filteredRows.length / perPage));
// //   const visibleRows = filteredRows.slice((page - 1) * perPage, page * perPage);
// //   const pageTotals = visibleRows.reduce((sum, row) => {
// //     ['records', 'subTotal', 'taxableAmount', 'igstAmount', 'cgstAmount', 'sgstAmount']
// //       .forEach((key) => { sum[key] += Number(row[key]) || 0; });
// //     return sum;
// //   }, { records: 0, subTotal: 0, taxableAmount: 0, igstAmount: 0, cgstAmount: 0, sgstAmount: 0 });

// //   const load = useCallback(async () => {
// //     if (!business) {
// //       setRows([]);
// //       setTotals({});
// //       setError('Select a business in the top bar.');
// //       return;
// //     }
// //     if (!applied.fromDate || !applied.toDate) {
// //       setError('Date From and Date To are required.');
// //       return;
// //     }
// //     if (!appliedTypes.length) {
// //       setRows([]);
// //       setTotals({});
// //       setError('Select at least one report type.');
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //       types: appliedTypes.join(','),
// //       summary: '1',
// //     });
// //     setLoading(true);
// //     setError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-report?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the GST Summary Report.');
// //       setRows(result.rows || []);
// //       setTotals(result.totals || {});
// //       setPage(1);
// //     } catch (requestError) {
// //       setRows([]);
// //       setTotals({});
// //       setError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setLoading(false);
// //     }
// //   }, [business, applied, appliedTypes, finYear]);

// //   useEffect(() => { load(); }, [load]);

// //   function searchReport() {
// //     if (!filters.fromDate || !filters.toDate) {
// //       setError('Date From and Date To are required.');
// //       return;
// //     }
// //     if (!selectedTypes.length) {
// //       setError('Select at least one report type.');
// //       return;
// //     }
// //     setApplied({ ...filters });
// //     setAppliedTypes([...selectedTypes]);
// //   }

// //   function reset() {
// //     const next = defaultFilters();
// //     setFilters(next);
// //     setApplied(next);
// //     setSelectedTypes(TYPES);
// //     setAppliedTypes(TYPES);
// //     setSearch('');
// //     setPage(1);
// //     setError('');
// //   }

// //   function toggleType(type) {
// //     setSelectedTypes((current) => current.includes(type)
// //       ? current.filter((entry) => entry !== type)
// //       : [...current, type]);
// //   }

// //   function exportExcel() {
// //     const exportColumns = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
// //     const data = filteredRows.map((row) => exportColumns.map((column) =>
// //       column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key] ?? ''
// //     ));
// //     download('gst-summary-report.xls', toXlsHtml(
// //       'GST Summary Report',
// //       exportColumns.map((column) => column.label),
// //       data,
// //       exportColumns.flatMap((column, index) => column.numeric ? [index] : [])
// //     ), 'application/vnd.ms-excel');
// //   }

// //   function printReport() {
// //     const printWindow = window.open('', '_blank');
// //     if (!printWindow) {
// //       setError('The browser blocked the print window. Allow pop-ups for this site, then press Print again.');
// //       return;
// //     }
// //     const headers = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
// //     const escape = (value) => String(value ?? '').replace(/[&<>"]/g, (char) => ({
// //       '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
// //     }[char]));
// //     const body = filteredRows.map((row) => `<tr>${headers.map((column) =>
// //       `<td>${escape(column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key])}</td>`
// //     ).join('')}</tr>`).join('');
// //     printWindow.document.write(`<html><head><title>GST Summary Report</title><style>
// //       body{font-family:Arial,sans-serif;padding:20px}table{border-collapse:collapse;width:100%;font-size:12px}
// //       th,td{border:1px solid #ccc;padding:6px;text-align:right}th:first-child,td:first-child{text-align:left}
// //       th{background:#f1f4f9}h2{font-size:18px}
// //       </style></head><body><h2>GST Summary Report</h2><table><thead><tr>${headers.map((column) =>
// //       `<th>${escape(column.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></body></html>`);
// //     printWindow.document.close();
// //     printWindow.focus();
// //     printWindow.print();
// //   }

// //   function openDetails(row, kind) {
// //     const params = new URLSearchParams({
// //       business: business || '',
// //       location: applied.location || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     const route = kind === 'bill' ? 'billdetail' : 'itemdetail';
// //     router.push(`/admin/reports/gst-summary/${route}/${encodeURIComponent(row.type)}?${params}`);
// //   }

// //   return (
// //     <>
// //       <div className="mb-3">
// //         <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
// //           <Icon name="file" size={18} /> GST Summary Report
// //         </h2>
// //         <p className="text-[13px] text-inkmuted">GST-wise net sales, taxable value and the IGST / CGST / SGST split, per source.</p>
// //       </div>

// //       <section className="card">
// //         <div className="card-head"><span className="card-title">GST Summary Report</span></div>
// //         <div className="card-body">
// //           {error && <div className="flash flash-err mb-3">{error}</div>}
// //           <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
// //             <span className="text-[12px] text-ink">Report Type:</span>
// //             {TYPES.map((type) => (
// //               <label key={type} className="flex items-center gap-1.5 text-[12px] text-ink">
// //                 <input type="checkbox" checked={selectedTypes.includes(type)} onChange={() => toggleType(type)} />
// //                 {type}
// //               </label>
// //             ))}
// //           </div>
// //           <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-[1.1fr_1.1fr_1.1fr_auto]">
// //             <label className="block text-[13px] text-ink">
// //               <span className="mb-1 block">Business Location</span>
// //               <MultiSelect mode="single" options={locationOptions.options}
// //                 disabled={isLocationLocked}
// //                 value={isLocationLocked ? (location || locationOptions.options[0]?.value || '') : filters.location}
// //                 onChange={(value) => { if (!isLocationLocked) setFilters((current) => ({ ...current, location: value })); }}
// //                 placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
// //             </label>
// //             <label className="block text-[13px] text-ink">
// //               <span className="mb-1 block">Date From <b className="text-danger">*</b></span>
// //               <input type="date" className="f-input" value={filters.fromDate}
// //                 onChange={(event) => setFilters((current) => ({ ...current, fromDate: event.target.value }))} />
// //             </label>
// //             <label className="block text-[13px] text-ink">
// //               <span className="mb-1 block">Date To <b className="text-danger">*</b></span>
// //               <input type="date" className="f-input" value={filters.toDate}
// //                 onChange={(event) => setFilters((current) => ({ ...current, toDate: event.target.value }))} />
// //             </label>
// //             <div className="flex justify-end gap-2">
// //               <button type="button" className="btn" onClick={reset} disabled={loading}>
// //                 <Icon name="refresh" size={14} /> Reset
// //               </button>
// //               <button type="button" className="btn btn-primary" onClick={searchReport} disabled={loading}>
// //                 {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
// //               </button>
// //             </div>
// //           </div>
// //         </div>
// //       </section>

// //       <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
// //         {[
// //           { key: 'records', label: 'TOTAL RECORDS', icon: 'file' },
// //           { key: 'subTotal', label: 'NET SALES', icon: 'cash' },
// //           { key: 'taxableAmount', label: 'TAXABLE AMOUNT', icon: 'ledger' },
// //           { key: 'igstAmount', label: 'IGST', icon: 'cash' },
// //           { key: 'cgstAmount', label: 'CGST', icon: 'cash' },
// //           { key: 'sgstAmount', label: 'SGST', icon: 'cash' },
// //         ].map((card) => (
// //           <div key={card.key} className="card flex items-center gap-3 px-3 py-2.5">
// //             <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e7efff] text-brand">
// //               <Icon name={card.icon} size={16} />
// //             </span>
// //             <div className="min-w-0">
// //               <div className="text-[11px] font-medium text-inkmuted">{card.label}</div>
// //               <div className="truncate text-[15px] font-bold text-ink">
// //                 {loading ? <span className="spin" /> : card.key === 'records'
// //                   ? Number(totals.records || 0).toLocaleString()
// //                   : amount(totals[card.key])}
// //               </div>
// //             </div>
// //           </div>
// //         ))}
// //       </div>

// //       <section className="card mt-3 overflow-hidden">
// //         <div className="card-head">
// //           <span className="card-title"><Icon name="grid" size={15} /> GST Summary</span>
// //           <span className="pill pill-blue">{filteredRows.length} records</span>
// //         </div>
// //         <div className="flex flex-wrap items-center gap-2 border-b border-line bg-[#f7f9fc] px-3 py-2.5">
// //           <select className="f-input !w-auto" value={perPage}
// //             onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}>
// //             {[15, 25, 50, 100].map((size) => <option key={size} value={size}>{size} / page</option>)}
// //           </select>
// //           <div className="relative">
// //             <button type="button" className="btn" onClick={() => setColumnsOpen((open) => !open)}>
// //               <Icon name="cols" size={14} /> Columns
// //             </button>
// //             {columnsOpen && (
// //               <div className="absolute left-0 top-full z-20 mt-1 max-h-80 min-w-48 overflow-auto rounded border border-line bg-white p-2 shadow-lg">
// //                 {COLUMNS.map((column) => (
// //                   <label key={column.key} className="flex items-center gap-2 px-2 py-1 text-[12px] text-ink">
// //                     <input type="checkbox" checked={!hiddenColumns.includes(column.key)}
// //                       onChange={() => setHiddenColumns((current) => current.includes(column.key)
// //                         ? current.filter((key) => key !== column.key) : [...current, column.key])} />
// //                     {column.label}
// //                   </label>
// //                 ))}
// //               </div>
// //             )}
// //           </div>
// //           <button type="button" className="btn" onClick={exportExcel} disabled={!rows.length}>
// //             <Icon name="file" size={14} /> Export to Excel
// //           </button>
// //           <button type="button" className="btn" onClick={printReport} disabled={!rows.length}>
// //             <Icon name="printer" size={14} /> Print
// //           </button>
// //           <span className="flex-1" />
// //           <label className="relative min-w-[180px] flex-1 sm:max-w-[320px]">
// //             <Icon name="search" size={14} className="absolute left-2.5 top-2.5 text-inkmuted" />
// //             <input type="search" className="f-input !pl-8" value={search}
// //               onChange={(event) => { setSearch(event.target.value); setPage(1); }}
// //               placeholder="Search" />
// //           </label>
// //           <button type="button" className="btn" aria-label="Refresh GST summary" onClick={load} disabled={loading}>
// //             <Icon name="refresh" size={14} />
// //           </button>
// //         </div>
// //         <div className="overflow-x-auto">
// //           <table className="w-full border-collapse text-[12px]">
// //             <thead>
// //               <tr className="bg-[#f7f9fc]">
// //                 {visibleColumns.map((column) => (
// //                   <th key={column.key} className={`border-b border-line px-2.5 py-2 font-semibold text-ink ${column.numeric ? 'text-right' : 'text-left'}`}>
// //                     {column.label}
// //                   </th>
// //                 ))}
// //               </tr>
// //             </thead>
// //             <tbody>
// //               {loading ? (
// //                 <tr><td colSpan={visibleColumns.length} className="dt-empty">Loading GST summary...</td></tr>
// //               ) : visibleRows.length ? visibleRows.map((row, index) => (
// //                 <tr key={row._id} className={index % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                   {visibleColumns.map((column) => (
// //                     <td key={column.key} className={`border-b border-line px-2.5 py-2 text-inkmuted ${column.numeric ? 'text-right' : 'text-left'}`}>
// //                       {column.key === 'billDetails' || column.key === 'itemDetails'
// //                         ? row.records > 0 && (
// //                           <button type="button" className="inline-flex h-6 w-6 items-center justify-center rounded bg-sky-600 text-white hover:bg-sky-700"
// //                             title={column.key === 'billDetails' ? 'View bill details' : 'View item details'}
// //                             onClick={() => openDetails(row, column.key === 'billDetails' ? 'bill' : 'item')}>
// //                             <Icon name="eye" size={13} />
// //                           </button>
// //                         )
// //                         : column.numeric
// //                           ? column.key === 'records' ? row.records : amount(row[column.key])
// //                           : row[column.key]}
// //                     </td>
// //                   ))}
// //                 </tr>
// //               )) : (
// //                 <tr><td colSpan={visibleColumns.length} className="dt-empty">No GST records found for the selected filters.</td></tr>
// //               )}
// //             </tbody>
// //             {!loading && visibleRows.length > 0 && (
// //               <tfoot>
// //                 <tr className="bg-[#eef3fb] font-bold text-ink">
// //                   {visibleColumns.map((column, index) => (
// //                     <td key={column.key} className={`border-t border-line px-2.5 py-2 ${column.numeric ? 'text-right' : 'text-left'}`}>
// //                       {index === 0 ? 'Total' : column.key === 'records' ? pageTotals.records
// //                         : Object.prototype.hasOwnProperty.call(pageTotals, column.key) ? amount(pageTotals[column.key]) : ''}
// //                     </td>
// //                   ))}
// //                 </tr>
// //               </tfoot>
// //             )}
// //           </table>
// //         </div>
// //         <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#f7f9fc] px-3 py-2.5 text-[12px] text-inkmuted">
// //           <span>Showing {filteredRows.length ? (page - 1) * perPage + 1 : 0}–{Math.min(page * perPage, filteredRows.length)} of {filteredRows.length}</span>
// //           <div className="flex items-center gap-1.5">
// //             <button type="button" className="btn !px-2.5 !py-1" disabled={page <= 1 || loading}
// //               onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
// //             <span className="px-2">{page} / {pageCount}</span>
// //             <button type="button" className="btn !px-2.5 !py-1" disabled={page >= pageCount || loading}
// //               onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Next</button>
// //           </div>
// //         </div>
// //       </section>

// //     </>
// //   );
// // }





















// 'use client';
// import { useCallback, useEffect, useMemo, useState } from 'react';
// import { useRouter } from 'next/navigation';
// import Icon from '@/components/Icon';
// import MultiSelect from '@/components/MultiSelect';
// import { useOptions } from '@/components/useOptions';
// import { useScope } from '@/components/ScopeContext';
// import { download, toXlsHtml } from '@/lib/format';

// const TYPES = [
//   'POS B2B', 'POS B2C', 'SI B2B', 'SR B2B',
//   'ICSI B2B', 'ICSI B2C', 'ICSR B2B', 'ICSR B2C',
// ];
// const COLUMNS = [
//   { key: 'type', label: 'DESCRIPTION' },
//   { key: 'records', label: 'NO. OF RECORDS', numeric: true },
//   { key: 'subTotal', label: 'SUB TOTAL (NET SALES)', numeric: true },
//   { key: 'taxableAmount', label: 'TAXABLE AMOUNT', numeric: true },
//   { key: 'igstAmount', label: 'IGST', numeric: true },
//   { key: 'cgstAmount', label: 'CGST', numeric: true },
//   { key: 'sgstAmount', label: 'SGST', numeric: true },
//   { key: 'billDetails', label: 'BILL DETAILS' },
//   { key: 'itemDetails', label: 'ITEM DETAILS' },
// ];

// function dateValue(date) {
//   const y = date.getFullYear();
//   const m = String(date.getMonth() + 1).padStart(2, '0');
//   const d = String(date.getDate()).padStart(2, '0');
//   return `${y}-${m}-${d}`;
// }

// function defaultFilters() {
//   const to = new Date();
//   const from = new Date(to);
//   from.setMonth(from.getMonth() - 1);
//   return { fromDate: dateValue(from), toDate: dateValue(to), location: '' };
// }

// function amount(value) {
//   return Number(value || 0).toFixed(2);
// }

// export default function GstSummaryView() {
//   const router = useRouter();
//   const { business, location, finYear, isLocationLocked } = useScope();
//   const locationOptions = useOptions('companylocations');
//   const defaults = useMemo(() => defaultFilters(), []);
//   const [filters, setFilters] = useState(defaults);
//   const [applied, setApplied] = useState(defaults);
//   const [selectedTypes, setSelectedTypes] = useState(TYPES);
//   const [appliedTypes, setAppliedTypes] = useState(TYPES);
//   const [rows, setRows] = useState([]);
//   const [totals, setTotals] = useState({});
//   const [loading, setLoading] = useState(false);
//   const [error, setError] = useState('');
//   const [search, setSearch] = useState('');
//   const [page, setPage] = useState(1);
//   const [perPage, setPerPage] = useState(15);
//   const [hiddenColumns, setHiddenColumns] = useState([]);
//   const [columnsOpen, setColumnsOpen] = useState(false);
//   /* DOCS tab (user, 09-12-2026): GSTR-1 "docs" sheet - Summary of documents
//      issued during the tax period, from /api/reports/gst-summary-docs */
//   /* '' = GST summary, 'docs' = DOCS tab, 'b2b' = B2B tab */
//   const [tab, setTab] = useState('');
//   const showDocs = tab === 'docs';
//   /* B2B tab (user, 09-12-2026): GSTR-1 "b2b" sheet - POS bills of
//      Registered customers only, from /api/reports/gst-summary-b2b */
//   const [b2bRows, setB2bRows] = useState([]);
//   const [b2bTotals, setB2bTotals] = useState({});
//   const [b2bLoading, setB2bLoading] = useState(false);
//   const [b2bError, setB2bError] = useState('');
//   /* B2CL tab (user, 09-12-2026): GSTR-1 "b2cl" sheet - POS bills of
//      Un-Registered customers above 50,000, from /api/reports/gst-summary-b2cl */
//   const [b2clRows, setB2clRows] = useState([]);
//   const [b2clTotals, setB2clTotals] = useState({});
//   const [b2clLoading, setB2clLoading] = useState(false);
//   const [b2clError, setB2clError] = useState('');
//   /* HSN tab (user, 09-12-2026): GSTR-1 "hsn" sheet - POS lines by
//      Type (B2B registered / B2C un-registered + walk-in), HSN, UQC and rate,
//      from /api/reports/gst-summary-hsn */
//   const [hsnRows, setHsnRows] = useState([]);
//   const [hsnTotals, setHsnTotals] = useState({});
//   const [hsnLoading, setHsnLoading] = useState(false);
//   const [hsnError, setHsnError] = useState('');
//   const [docRows, setDocRows] = useState([]);
//   const [docsLoading, setDocsLoading] = useState(false);
//   const [docsError, setDocsError] = useState('');

//   const visibleColumns = useMemo(
//     () => COLUMNS.filter((column) => !hiddenColumns.includes(column.key)),
//     [hiddenColumns]
//   );
//   const filteredRows = useMemo(() => rows.filter((row) =>
//     row.type.toLowerCase().includes(search.trim().toLowerCase())
//   ), [rows, search]);
//   const pageCount = Math.max(1, Math.ceil(filteredRows.length / perPage));
//   const visibleRows = filteredRows.slice((page - 1) * perPage, page * perPage);
//   const pageTotals = visibleRows.reduce((sum, row) => {
//     ['records', 'subTotal', 'taxableAmount', 'igstAmount', 'cgstAmount', 'sgstAmount']
//       .forEach((key) => { sum[key] += Number(row[key]) || 0; });
//     return sum;
//   }, { records: 0, subTotal: 0, taxableAmount: 0, igstAmount: 0, cgstAmount: 0, sgstAmount: 0 });

//   const load = useCallback(async () => {
//     if (!business) {
//       setRows([]);
//       setTotals({});
//       setError('Select a business in the top bar.');
//       return;
//     }
//     if (!applied.fromDate || !applied.toDate) {
//       setError('Date From and Date To are required.');
//       return;
//     }
//     if (!appliedTypes.length) {
//       setRows([]);
//       setTotals({});
//       setError('Select at least one report type.');
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//       types: appliedTypes.join(','),
//       summary: '1',
//     });
//     setLoading(true);
//     setError('');
//     try {
//       const response = await fetch(`/api/reports/gst-report?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the GST Summary Report.');
//       setRows(result.rows || []);
//       setTotals(result.totals || {});
//       setPage(1);
//     } catch (requestError) {
//       setRows([]);
//       setTotals({});
//       setError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setLoading(false);
//     }
//   }, [business, applied, appliedTypes, finYear]);

//   useEffect(() => { load(); }, [load]);

//   const loadDocs = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setDocRows([]);
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setDocsLoading(true);
//     setDocsError('');
//     try {
//       const response = await fetch(`/api/reports/gst-summary-docs?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the documents summary.');
//       setDocRows(result.rows || []);
//     } catch (requestError) {
//       setDocRows([]);
//       setDocsError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setDocsLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (showDocs) loadDocs(); }, [showDocs, loadDocs]);

//   /* keep DOCS live while it is open: new POS bills move Sr. No. To without
//      pressing Search - re-fetch every 30 s and whenever the tab regains focus */
//   useEffect(() => {
//     if (!showDocs) return undefined;
//     const timer = setInterval(loadDocs, 30000);
//     const onFocus = () => loadDocs();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [showDocs, loadDocs]);

//   const loadB2b = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setB2bRows([]);
//       setB2bTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setB2bLoading(true);
//     setB2bError('');
//     try {
//       const response = await fetch(`/api/reports/gst-summary-b2b?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the B2B summary.');
//       setB2bRows(result.rows || []);
//       setB2bTotals(result.totals || {});
//     } catch (requestError) {
//       setB2bRows([]);
//       setB2bTotals({});
//       setB2bError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setB2bLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'b2b') loadB2b(); }, [tab, loadB2b]);

//   /* B2B stays live too: new bills appear without pressing Search */
//   useEffect(() => {
//     if (tab !== 'b2b') return undefined;
//     const timer = setInterval(loadB2b, 30000);
//     const onFocus = () => loadB2b();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadB2b]);

//   function b2bDate(value) {
//     if (!value) return '';
//     const d = new Date(value);
//     if (Number.isNaN(d.getTime())) return '';
//     return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
//   }

//   const B2B_HEADERS = [
//     'GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value',
//     'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type',
//     'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount',
//   ];
//   const b2bCells = (row) => [
//     row.gstin, row.receiverName, row.invoiceNo, b2bDate(row.invoiceDate), amount(row.invoiceValue),
//     row.placeOfSupply, row.reverseCharge, row.applicablePct, row.invoiceType,
//     row.ecommerceGstin, amount(row.rate), amount(row.taxableValue), row.cessAmount,
//   ];

//   function exportB2b() {
//     download('gst-summary-b2b.xls', toXlsHtml(
//       'Summary For B2B(4)',
//       B2B_HEADERS,
//       b2bRows.map(b2bCells),
//       [4, 7, 10, 11]
//     ), 'application/vnd.ms-excel');
//   }

//   const loadB2cl = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setB2clRows([]);
//       setB2clTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setB2clLoading(true);
//     setB2clError('');
//     try {
//       const response = await fetch(`/api/reports/gst-summary-b2cl?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the B2CL summary.');
//       setB2clRows(result.rows || []);
//       setB2clTotals(result.totals || {});
//     } catch (requestError) {
//       setB2clRows([]);
//       setB2clTotals({});
//       setB2clError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setB2clLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'b2cl') loadB2cl(); }, [tab, loadB2cl]);

//   /* B2CL stays live too: new bills appear without pressing Search */
//   useEffect(() => {
//     if (tab !== 'b2cl') return undefined;
//     const timer = setInterval(loadB2cl, 30000);
//     const onFocus = () => loadB2cl();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadB2cl]);

//   const B2CL_HEADERS = [
//     'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply',
//     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
//   ];
//   const B2CL_NUMERIC = [2, 4, 5, 6];
//   const b2clCells = (row) => [
//     row.invoiceNo, b2bDate(row.invoiceDate), amount(row.invoiceValue), row.placeOfSupply,
//     row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
//   ];

//   function exportB2cl() {
//     download('gst-summary-b2cl.xls', toXlsHtml(
//       'Summary For B2CL(5)',
//       B2CL_HEADERS,
//       b2clRows.map(b2clCells),
//       B2CL_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   const loadHsn = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setHsnRows([]);
//       setHsnTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setHsnLoading(true);
//     setHsnError('');
//     try {
//       const response = await fetch(`/api/reports/gst-summary-hsn?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the HSN summary.');
//       setHsnRows(result.rows || []);
//       setHsnTotals(result.totals || {});
//     } catch (requestError) {
//       setHsnRows([]);
//       setHsnTotals({});
//       setHsnError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setHsnLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'hsn') loadHsn(); }, [tab, loadHsn]);

//   /* HSN stays live too: new bills appear without pressing Search */
//   useEffect(() => {
//     if (tab !== 'hsn') return undefined;
//     const timer = setInterval(loadHsn, 30000);
//     const onFocus = () => loadHsn();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadHsn]);

//   const HSN_HEADERS = [
//     'Type', 'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate',
//     'Taxable Value', 'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
//   ];
//   const HSN_NUMERIC = [4, 5, 6, 7, 8, 9, 10];
//   const hsnCells = (row) => [
//     row.type, row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue),
//     amount(row.rate), amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax),
//     amount(row.stateTax), row.cessAmount,
//   ];

//   function exportHsn() {
//     download('gst-summary-hsn.xls', toXlsHtml(
//       'Summary For HSN(12)',
//       HSN_HEADERS,
//       hsnRows.map(hsnCells),
//       HSN_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* JSON download for the DOCS / B2B / B2CL / HSN tabs (user, 09-12-2026):
//      the rows exactly as shown, keyed by column name; numeric columns stay
//      numbers, blank cells stay "". */
//   function downloadJson(fileName, title, headers, numericIndexes, cellRows) {
//     const rowsOut = cellRows.map((cells) => Object.fromEntries(headers.map((header, index) => {
//       const value = cells[index];
//       const isNumber = numericIndexes.includes(index) && value !== '' && value !== null && value !== undefined
//         && Number.isFinite(Number(value));
//       return [header, isNumber ? Number(value) : (value ?? '')];
//     })));
//     const payload = {
//       report: title,
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//       generatedAt: new Date().toISOString(),
//       count: rowsOut.length,
//       rows: rowsOut,
//     };
//     download(fileName, JSON.stringify(payload, null, 2), 'application/json');
//   }

//   const DOCS_HEADERS = ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'];
//   const docsJson = () => downloadJson('gst-summary-docs.json',
//     'Summary of documents issued during the tax period (13)', DOCS_HEADERS, [3, 4],
//     docRows.map((row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled]));
//   const b2bJson = () => downloadJson('gst-summary-b2b.json', 'Summary For B2B(4)',
//     B2B_HEADERS, [4, 7, 10, 11], b2bRows.map(b2bCells));
//   const b2clJson = () => downloadJson('gst-summary-b2cl.json', 'Summary For B2CL(5)',
//     B2CL_HEADERS, B2CL_NUMERIC, b2clRows.map(b2clCells));
//   const hsnJson = () => downloadJson('gst-summary-hsn.json', 'Summary For HSN(12)',
//     HSN_HEADERS, HSN_NUMERIC, hsnRows.map(hsnCells));

//   function exportDocs() {
//     download('gst-summary-docs.xls', toXlsHtml(
//       'Summary of documents issued during the tax period (13)',
//       ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'],
//       docRows.map((row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled]),
//       [3, 4]
//     ), 'application/vnd.ms-excel');
//   }

//   function searchReport() {
//     if (!filters.fromDate || !filters.toDate) {
//       setError('Date From and Date To are required.');
//       return;
//     }
//     if (!selectedTypes.length) {
//       setError('Select at least one report type.');
//       return;
//     }
//     setApplied({ ...filters });
//     setAppliedTypes([...selectedTypes]);
//   }

//   function reset() {
//     const next = defaultFilters();
//     setFilters(next);
//     setApplied(next);
//     setSelectedTypes(TYPES);
//     setAppliedTypes(TYPES);
//     setSearch('');
//     setPage(1);
//     setError('');
//   }

//   function toggleType(type) {
//     setSelectedTypes((current) => current.includes(type)
//       ? current.filter((entry) => entry !== type)
//       : [...current, type]);
//   }

//   function exportExcel() {
//     const exportColumns = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
//     const data = filteredRows.map((row) => exportColumns.map((column) =>
//       column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key] ?? ''
//     ));
//     download('gst-summary-report.xls', toXlsHtml(
//       'GST Summary Report',
//       exportColumns.map((column) => column.label),
//       data,
//       exportColumns.flatMap((column, index) => column.numeric ? [index] : [])
//     ), 'application/vnd.ms-excel');
//   }

//   function printReport() {
//     const printWindow = window.open('', '_blank');
//     if (!printWindow) {
//       setError('The browser blocked the print window. Allow pop-ups for this site, then press Print again.');
//       return;
//     }
//     const headers = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
//     const escape = (value) => String(value ?? '').replace(/[&<>"]/g, (char) => ({
//       '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
//     }[char]));
//     const body = filteredRows.map((row) => `<tr>${headers.map((column) =>
//       `<td>${escape(column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key])}</td>`
//     ).join('')}</tr>`).join('');
//     printWindow.document.write(`<html><head><title>GST Summary Report</title><style>
//       body{font-family:Arial,sans-serif;padding:20px}table{border-collapse:collapse;width:100%;font-size:12px}
//       th,td{border:1px solid #ccc;padding:6px;text-align:right}th:first-child,td:first-child{text-align:left}
//       th{background:#f1f4f9}h2{font-size:18px}
//       </style></head><body><h2>GST Summary Report</h2><table><thead><tr>${headers.map((column) =>
//       `<th>${escape(column.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></body></html>`);
//     printWindow.document.close();
//     printWindow.focus();
//     printWindow.print();
//   }

//   function openDetails(row, kind) {
//     const params = new URLSearchParams({
//       business: business || '',
//       location: applied.location || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     const route = kind === 'bill' ? 'billdetail' : 'itemdetail';
//     router.push(`/admin/reports/gst-summary/${route}/${encodeURIComponent(row.type)}?${params}`);
//   }

//   return (
//     <>
//       <div className="mb-3 flex flex-wrap items-start gap-4">
//         <div>
//           <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
//             <Icon name="file" size={18} /> GST Summary Report
//           </h2>
//           <p className="text-[13px] text-inkmuted">GST-wise net sales, taxable value and the IGST / CGST / SGST split, per source.</p>
//         </div>
//         <div className="flex gap-2">
//           <button type="button" className={showDocs ? 'btn btn-primary' : 'btn'}
//             onClick={() => setTab((current) => (current === 'docs' ? '' : 'docs'))}
//             title={showDocs ? 'Back to the GST summary' : 'Summary of documents issued during the tax period'}>
//             <Icon name="file" size={14} /> DOCS
//           </button>
//           <button type="button" className={tab === 'b2b' ? 'btn btn-primary' : 'btn'}
//             onClick={() => setTab((current) => (current === 'b2b' ? '' : 'b2b'))}
//             title={tab === 'b2b' ? 'Back to the GST summary' : 'B2B invoices of registered customers'}>
//             <Icon name="file" size={14} /> B2B
//           </button>
//           <button type="button" className={tab === 'b2cl' ? 'btn btn-primary' : 'btn'}
//             onClick={() => setTab((current) => (current === 'b2cl' ? '' : 'b2cl'))}
//             title={tab === 'b2cl' ? 'Back to the GST summary' : 'Un-registered customer bills above 50,000'}>
//             <Icon name="file" size={14} /> B2CL
//           </button>
//           <button type="button" className={tab === 'hsn' ? 'btn btn-primary' : 'btn'}
//             onClick={() => setTab((current) => (current === 'hsn' ? '' : 'hsn'))}
//             title={tab === 'hsn' ? 'Back to the GST summary' : 'HSN-wise summary (B2B / B2C)'}>
//             <Icon name="file" size={14} /> HSN
//           </button>
//         </div>
//       </div>

//       <section className="card">
//         <div className="card-head"><span className="card-title">GST Summary Report</span></div>
//         <div className="card-body">
//           {error && <div className="flash flash-err mb-3">{error}</div>}
//           {/* <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
//             <span className="text-[12px] text-ink">Report Type:</span>
//             {TYPES.map((type) => (
//               <label key={type} className="flex items-center gap-1.5 text-[12px] text-ink">
//                 <input type="checkbox" checked={selectedTypes.includes(type)} onChange={() => toggleType(type)} />
//                 {type}
//               </label>
//             ))}
//           </div> */}
//           <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-[1.1fr_1.1fr_1.1fr_auto]">
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Business Location</span>
//               <MultiSelect mode="single" options={locationOptions.options}
//                 disabled={isLocationLocked}
//                 value={isLocationLocked ? (location || locationOptions.options[0]?.value || '') : filters.location}
//                 onChange={(value) => { if (!isLocationLocked) setFilters((current) => ({ ...current, location: value })); }}
//                 placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
//             </label>
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Date From <b className="text-danger">*</b></span>
//               <input type="date" className="f-input" value={filters.fromDate}
//                 onChange={(event) => setFilters((current) => ({ ...current, fromDate: event.target.value }))} />
//             </label>
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Date To <b className="text-danger">*</b></span>
//               <input type="date" className="f-input" value={filters.toDate}
//                 onChange={(event) => setFilters((current) => ({ ...current, toDate: event.target.value }))} />
//             </label>
//             <div className="flex justify-end gap-2">
//               <button type="button" className="btn" onClick={reset} disabled={loading}>
//                 <Icon name="refresh" size={14} /> Reset
//               </button>
//               <button type="button" className="btn btn-primary" onClick={searchReport} disabled={loading}>
//                 {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
//               </button>
//             </div>
//           </div>
//         </div>
//       </section>

//       {showDocs ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> Summary of documents issued during the tax period (13)</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportDocs} disabled={!docRows.length || docsLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={docsJson} disabled={!docRows.length || docsLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh documents summary" onClick={loadDocs} disabled={docsLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {docsError && <div className="flash flash-err m-3">{docsError}</div>}
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">NATURE OF DOCUMENT</th>
//                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">SR. NO. FROM</th>
//                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">SR. NO. TO</th>
//                   <th className="border-b border-line px-2.5 py-2 text-right font-semibold text-ink">TOTAL NUMBER</th>
//                   <th className="border-b border-line px-2.5 py-2 text-right font-semibold text-ink">CANCELLED</th>
//                 </tr>
//               </thead>
//               <tbody>
//                 {docsLoading ? (
//                   <tr><td colSpan={5} className="dt-empty">Loading documents summary...</td></tr>
//                 ) : docRows.length ? docRows.map((row, index) => (
//                   <tr key={row._id} className={index % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     <td className="border-b border-line px-2.5 py-2 text-left text-ink">{row.nature}</td>
//                     <td className="border-b border-line px-2.5 py-2 text-left text-inkmuted">{row.fromNo}</td>
//                     <td className="border-b border-line px-2.5 py-2 text-left text-inkmuted">{row.toNo}</td>
//                     <td className="border-b border-line px-2.5 py-2 text-right text-inkmuted">{row.totalNumber || ''}</td>
//                     <td className="border-b border-line px-2.5 py-2 text-right text-inkmuted">{row.totalNumber ? row.cancelled : ''}</td>
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={5} className="dt-empty">No documents found for the selected filters.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'b2b' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> Summary For B2B(4)</span>
//             <span className="pill pill-blue">{b2bTotals.invoices || 0} invoices</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportB2b} disabled={!b2bRows.length || b2bLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={b2bJson} disabled={!b2bRows.length || b2bLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh B2B summary" onClick={loadB2b} disabled={b2bLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {b2bError && <div className="flash flash-err m-3">{b2bError}</div>}
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   {B2B_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {b2bLoading && !b2bRows.length ? (
//                   <tr><td colSpan={B2B_HEADERS.length} className="dt-empty">Loading B2B summary...</td></tr>
//                 ) : b2bRows.length ? b2bRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {b2bCells(row).map((cell, index) => (
//                       <td key={B2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={B2B_HEADERS.length} className="dt-empty">No registered-customer invoices found for the selected filters.</td></tr>
//                 )}
//               </tbody>
//               {b2bRows.length > 0 && (
//                 <tfoot>
//                   <tr className="bg-[#eef3fb] font-bold text-ink">
//                     <td className="border-t border-line px-2.5 py-2">Recipients: {b2bTotals.recipients || 0}</td>
//                     <td className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2">Invoices: {b2bTotals.invoices || 0}</td>
//                     <td className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2bTotals.invoiceValue)}</td>
//                     <td colSpan={6} className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2bTotals.taxableValue)}</td>
//                     <td className="border-t border-line px-2.5 py-2" />
//                   </tr>
//                 </tfoot>
//               )}
//             </table>
//           </div>
//         </section>
//       ) : tab === 'b2cl' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> Summary For B2CL(5)</span>
//             <span className="pill pill-blue">{b2clTotals.invoices || 0} invoices</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportB2cl} disabled={!b2clRows.length || b2clLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={b2clJson} disabled={!b2clRows.length || b2clLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh B2CL summary" onClick={loadB2cl} disabled={b2clLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {b2clError && <div className="flash flash-err m-3">{b2clError}</div>}
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   {B2CL_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CL_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {b2clLoading && !b2clRows.length ? (
//                   <tr><td colSpan={B2CL_HEADERS.length} className="dt-empty">Loading B2CL summary...</td></tr>
//                 ) : b2clRows.length ? b2clRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {b2clCells(row).map((cell, index) => (
//                       <td key={B2CL_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CL_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={B2CL_HEADERS.length} className="dt-empty">No un-registered customer bills above 50,000 for the selected filters.</td></tr>
//                 )}
//               </tbody>
//               {b2clRows.length > 0 && (
//                 <tfoot>
//                   <tr className="bg-[#eef3fb] font-bold text-ink">
//                     <td className="border-t border-line px-2.5 py-2">Invoices: {b2clTotals.invoices || 0}</td>
//                     <td className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2clTotals.invoiceValue)}</td>
//                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2clTotals.taxableValue)}</td>
//                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
//                   </tr>
//                 </tfoot>
//               )}
//             </table>
//           </div>
//         </section>
//       ) : tab === 'hsn' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> Summary For HSN(12)</span>
//             <span className="pill pill-blue">{hsnRows.length} rows</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportHsn} disabled={!hsnRows.length || hsnLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={hsnJson} disabled={!hsnRows.length || hsnLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh HSN summary" onClick={loadHsn} disabled={hsnLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {hsnError && <div className="flash flash-err m-3">{hsnError}</div>}
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   {HSN_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${HSN_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {hsnLoading && !hsnRows.length ? (
//                   <tr><td colSpan={HSN_HEADERS.length} className="dt-empty">Loading HSN summary...</td></tr>
//                 ) : hsnRows.length ? hsnRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {hsnCells(row).map((cell, index) => (
//                       <td key={HSN_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${HSN_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={HSN_HEADERS.length} className="dt-empty">No HSN data found for the selected filters.</td></tr>
//                 )}
//               </tbody>
//               {hsnRows.length > 0 && (
//                 <tfoot>
//                   <tr className="bg-[#eef3fb] font-bold text-ink">
//                     <td className="border-t border-line px-2.5 py-2">Total</td>
//                     <td className="border-t border-line px-2.5 py-2">HSN: {hsnTotals.hsnCount || 0}</td>
//                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.totalValue)}</td>
//                     <td className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.taxableValue)}</td>
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.integratedTax)}</td>
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.centralTax)}</td>
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.stateTax)}</td>
//                     <td className="border-t border-line px-2.5 py-2" />
//                   </tr>
//                 </tfoot>
//               )}
//             </table>
//           </div>
//         </section>
//       ) : (<>
//       <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
//         {[
//           { key: 'records', label: 'TOTAL RECORDS', icon: 'file' },
//           { key: 'subTotal', label: 'NET SALES', icon: 'cash' },
//           { key: 'taxableAmount', label: 'TAXABLE AMOUNT', icon: 'ledger' },
//           { key: 'igstAmount', label: 'IGST', icon: 'cash' },
//           { key: 'cgstAmount', label: 'CGST', icon: 'cash' },
//           { key: 'sgstAmount', label: 'SGST', icon: 'cash' },
//         ].map((card) => (
//           <div key={card.key} className="card flex items-center gap-3 px-3 py-2.5">
//             <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e7efff] text-brand">
//               <Icon name={card.icon} size={16} />
//             </span>
//             <div className="min-w-0">
//               <div className="text-[11px] font-medium text-inkmuted">{card.label}</div>
//               <div className="truncate text-[15px] font-bold text-ink">
//                 {loading ? <span className="spin" /> : card.key === 'records'
//                   ? Number(totals.records || 0).toLocaleString()
//                   : amount(totals[card.key])}
//               </div>
//             </div>
//           </div>
//         ))}
//       </div>

//       <section className="card mt-3 overflow-hidden">
//         <div className="card-head">
//           <span className="card-title"><Icon name="grid" size={15} /> GST Summary</span>
//           <span className="pill pill-blue">{filteredRows.length} records</span>
//         </div>
//         <div className="flex flex-wrap items-center gap-2 border-b border-line bg-[#f7f9fc] px-3 py-2.5">
//           <select className="f-input !w-auto" value={perPage}
//             onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}>
//             {[15, 25, 50, 100].map((size) => <option key={size} value={size}>{size} / page</option>)}
//           </select>
//           <div className="relative">
//             <button type="button" className="btn" onClick={() => setColumnsOpen((open) => !open)}>
//               <Icon name="cols" size={14} /> Columns
//             </button>
//             {columnsOpen && (
//               <div className="absolute left-0 top-full z-20 mt-1 max-h-80 min-w-48 overflow-auto rounded border border-line bg-white p-2 shadow-lg">
//                 {COLUMNS.map((column) => (
//                   <label key={column.key} className="flex items-center gap-2 px-2 py-1 text-[12px] text-ink">
//                     <input type="checkbox" checked={!hiddenColumns.includes(column.key)}
//                       onChange={() => setHiddenColumns((current) => current.includes(column.key)
//                         ? current.filter((key) => key !== column.key) : [...current, column.key])} />
//                     {column.label}
//                   </label>
//                 ))}
//               </div>
//             )}
//           </div>
//           <button type="button" className="btn" onClick={exportExcel} disabled={!rows.length}>
//             <Icon name="file" size={14} /> Export to Excel
//           </button>
//           <button type="button" className="btn" onClick={printReport} disabled={!rows.length}>
//             <Icon name="printer" size={14} /> Print
//           </button>
//           <span className="flex-1" />
//           <label className="relative min-w-[180px] flex-1 sm:max-w-[320px]">
//             <Icon name="search" size={14} className="absolute left-2.5 top-2.5 text-inkmuted" />
//             <input type="search" className="f-input !pl-8" value={search}
//               onChange={(event) => { setSearch(event.target.value); setPage(1); }}
//               placeholder="Search" />
//           </label>
//           <button type="button" className="btn" aria-label="Refresh GST summary" onClick={load} disabled={loading}>
//             <Icon name="refresh" size={14} />
//           </button>
//         </div>
//         <div className="overflow-x-auto">
//           <table className="w-full border-collapse text-[12px]">
//             <thead>
//               <tr className="bg-[#f7f9fc]">
//                 {visibleColumns.map((column) => (
//                   <th key={column.key} className={`border-b border-line px-2.5 py-2 font-semibold text-ink ${column.numeric ? 'text-right' : 'text-left'}`}>
//                     {column.label}
//                   </th>
//                 ))}
//               </tr>
//             </thead>
//             <tbody>
//               {loading ? (
//                 <tr><td colSpan={visibleColumns.length} className="dt-empty">Loading GST summary...</td></tr>
//               ) : visibleRows.length ? visibleRows.map((row, index) => (
//                 <tr key={row._id} className={index % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                   {visibleColumns.map((column) => (
//                     <td key={column.key} className={`border-b border-line px-2.5 py-2 text-inkmuted ${column.numeric ? 'text-right' : 'text-left'}`}>
//                       {column.key === 'billDetails' || column.key === 'itemDetails'
//                         ? row.records > 0 && (
//                           <button type="button" className="inline-flex h-6 w-6 items-center justify-center rounded bg-sky-600 text-white hover:bg-sky-700"
//                             title={column.key === 'billDetails' ? 'View bill details' : 'View item details'}
//                             onClick={() => openDetails(row, column.key === 'billDetails' ? 'bill' : 'item')}>
//                             <Icon name="eye" size={13} />
//                           </button>
//                         )
//                         : column.numeric
//                           ? column.key === 'records' ? row.records : amount(row[column.key])
//                           : row[column.key]}
//                     </td>
//                   ))}
//                 </tr>
//               )) : (
//                 <tr><td colSpan={visibleColumns.length} className="dt-empty">No GST records found for the selected filters.</td></tr>
//               )}
//             </tbody>
//             {!loading && visibleRows.length > 0 && (
//               <tfoot>
//                 <tr className="bg-[#eef3fb] font-bold text-ink">
//                   {visibleColumns.map((column, index) => (
//                     <td key={column.key} className={`border-t border-line px-2.5 py-2 ${column.numeric ? 'text-right' : 'text-left'}`}>
//                       {index === 0 ? 'Total' : column.key === 'records' ? pageTotals.records
//                         : Object.prototype.hasOwnProperty.call(pageTotals, column.key) ? amount(pageTotals[column.key]) : ''}
//                     </td>
//                   ))}
//                 </tr>
//               </tfoot>
//             )}
//           </table>
//         </div>
//         <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#f7f9fc] px-3 py-2.5 text-[12px] text-inkmuted">
//           <span>Showing {filteredRows.length ? (page - 1) * perPage + 1 : 0}–{Math.min(page * perPage, filteredRows.length)} of {filteredRows.length}</span>
//           <div className="flex items-center gap-1.5">
//             <button type="button" className="btn !px-2.5 !py-1" disabled={page <= 1 || loading}
//               onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
//             <span className="px-2">{page} / {pageCount}</span>
//             <button type="button" className="btn !px-2.5 !py-1" disabled={page >= pageCount || loading}
//               onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Next</button>
//           </div>
//         </div>
//       </section>
//       </>)}

//     </>
//   );
// }




'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import MultiSelect from '@/components/MultiSelect';
import { useOptions } from '@/components/useOptions';
import { useScope } from '@/components/ScopeContext';
import { download, toXlsHtml } from '@/lib/format';

const TYPES = [
  'POS B2B', 'POS B2C', 'SI B2B', 'SR B2B',
  'ICSI B2B', 'ICSI B2C', 'ICSR B2B', 'ICSR B2C',
];
const COLUMNS = [
  { key: 'type', label: 'DESCRIPTION' },
  { key: 'records', label: 'NO. OF RECORDS', numeric: true },
  { key: 'subTotal', label: 'SUB TOTAL (NET SALES)', numeric: true },
  { key: 'taxableAmount', label: 'TAXABLE AMOUNT', numeric: true },
  { key: 'igstAmount', label: 'IGST', numeric: true },
  { key: 'cgstAmount', label: 'CGST', numeric: true },
  { key: 'sgstAmount', label: 'SGST', numeric: true },
  { key: 'billDetails', label: 'BILL DETAILS' },
  { key: 'itemDetails', label: 'ITEM DETAILS' },
];

function dateValue(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/* Date From and Date To both open on today (user, 10-12-2026) - for the
   summary and every tab (DOCS, B2B, B2CL, B2CS, CDNR, CDNUR, EXEMP, HSN);
   Reset returns to today as well. */
function defaultFilters() {
  const today = dateValue(new Date());
  return { fromDate: today, toDate: today, location: '' };
}

function amount(value) {
  return Number(value || 0).toFixed(2);
}

export default function GstSummaryView() {
  const router = useRouter();
  const { business, location, finYear, isLocationLocked } = useScope();
  const locationOptions = useOptions('companylocations');
  const defaults = useMemo(() => defaultFilters(), []);
  const [filters, setFilters] = useState(defaults);
  const [applied, setApplied] = useState(defaults);
  const [selectedTypes, setSelectedTypes] = useState(TYPES);
  const [appliedTypes, setAppliedTypes] = useState(TYPES);
  const [rows, setRows] = useState([]);
  const [totals, setTotals] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [hiddenColumns, setHiddenColumns] = useState([]);
  const [columnsOpen, setColumnsOpen] = useState(false);
  /* DOCS tab (user, 09-12-2026): GSTR-1 "docs" sheet - Summary of documents
     issued during the tax period, from /api/reports/gst-summary-docs */
  /* '' = GST summary, 'docs' = DOCS tab, 'b2b' = B2B tab */
  /* the page opens on the DOCS tab (user, 10-12-2026) */
  const [tab, setTab] = useState('docs');
  const showDocs = tab === 'docs';
  /* B2B tab (user, 09-12-2026): GSTR-1 "b2b" sheet - POS bills of
     Registered customers only, from /api/reports/gst-summary-b2b */
  const [b2bRows, setB2bRows] = useState([]);
  const [b2bTotals, setB2bTotals] = useState({});
  const [b2bLoading, setB2bLoading] = useState(false);
  const [b2bError, setB2bError] = useState('');
  /* B2CL tab (user, 09-12-2026): GSTR-1 "b2cl" sheet - POS bills of
     Un-Registered customers above 50,000, from /api/reports/gst-summary-b2cl */
  const [b2clRows, setB2clRows] = useState([]);
  const [b2clTotals, setB2clTotals] = useState({});
  const [b2clLoading, setB2clLoading] = useState(false);
  const [b2clError, setB2clError] = useState('');
  /* B2CS tab (user, 10-12-2026): GSTR-1 "b2cs" sheet - walk-in and
     Un-Registered bills up to 50,000 by place of supply and rate,
     from /api/reports/gst-summary-b2cs */
  const [b2csRows, setB2csRows] = useState([]);
  const [b2csTotals, setB2csTotals] = useState({});
  const [b2csLoading, setB2csLoading] = useState(false);
  const [b2csError, setB2csError] = useState('');
  /* CDNR tab (user, 10-12-2026): GSTR-1 "cdnr" sheet - POS returns
     (credit notes) of Registered customers, from /api/reports/gst-summary-cdnr */
  const [cdnrRows, setCdnrRows] = useState([]);
  const [cdnrTotals, setCdnrTotals] = useState({});
  const [cdnrLoading, setCdnrLoading] = useState(false);
  const [cdnrError, setCdnrError] = useState('');
  /* CDNUR tab (user, 10-12-2026): GSTR-1 "cdnur" sheet - POS returns
     (credit notes) of Un-Registered customers on B2CL bills (above 50,000),
     from /api/reports/gst-summary-cdnur */
  const [cdnurRows, setCdnurRows] = useState([]);
  const [cdnurTotals, setCdnurTotals] = useState({});
  const [cdnurLoading, setCdnurLoading] = useState(false);
  const [cdnurError, setCdnurError] = useState('');
  /* EXEMP tab (user, 10-12-2026): GSTR-1 "exemp" sheet - nil rated,
     exempted and non-GST supplies in four fixed rows,
     from /api/reports/gst-summary-exemp */
  const [exempRows, setExempRows] = useState([]);
  const [exempTotals, setExempTotals] = useState({});
  const [exempLoading, setExempLoading] = useState(false);
  const [exempError, setExempError] = useState('');
  /* HSN tab (user, 09-12-2026): GSTR-1 "hsn" sheet - POS lines by
     Type (B2B registered / B2C un-registered + walk-in), HSN, UQC and rate,
     from /api/reports/gst-summary-hsn */
  const [hsnRows, setHsnRows] = useState([]);
  const [hsnTotals, setHsnTotals] = useState({});
  const [hsnLoading, setHsnLoading] = useState(false);
  const [hsnError, setHsnError] = useState('');
  const [docRows, setDocRows] = useState([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState('');

  const visibleColumns = useMemo(
    () => COLUMNS.filter((column) => !hiddenColumns.includes(column.key)),
    [hiddenColumns]
  );
  const filteredRows = useMemo(() => rows.filter((row) =>
    row.type.toLowerCase().includes(search.trim().toLowerCase())
  ), [rows, search]);
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / perPage));
  const visibleRows = filteredRows.slice((page - 1) * perPage, page * perPage);
  const pageTotals = visibleRows.reduce((sum, row) => {
    ['records', 'subTotal', 'taxableAmount', 'igstAmount', 'cgstAmount', 'sgstAmount']
      .forEach((key) => { sum[key] += Number(row[key]) || 0; });
    return sum;
  }, { records: 0, subTotal: 0, taxableAmount: 0, igstAmount: 0, cgstAmount: 0, sgstAmount: 0 });

  const load = useCallback(async () => {
    if (!business) {
      setRows([]);
      setTotals({});
      setError('Select a business in the top bar.');
      return;
    }
    if (!applied.fromDate || !applied.toDate) {
      setError('Date From and Date To are required.');
      return;
    }
    if (!appliedTypes.length) {
      setRows([]);
      setTotals({});
      setError('Select at least one report type.');
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
      types: appliedTypes.join(','),
      summary: '1',
    });
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/reports/gst-report?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the GST Summary Report.');
      setRows(result.rows || []);
      setTotals(result.totals || {});
      setPage(1);
    } catch (requestError) {
      setRows([]);
      setTotals({});
      setError(requestError.message || 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  }, [business, applied, appliedTypes, finYear]);

  useEffect(() => { load(); }, [load]);

  const loadDocs = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setDocRows([]);
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setDocsLoading(true);
    setDocsError('');
    try {
      const response = await fetch(`/api/reports/gst-summary-docs?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the documents summary.');
      setDocRows(result.rows || []);
    } catch (requestError) {
      setDocRows([]);
      setDocsError(requestError.message || 'Could not reach the server.');
    } finally {
      setDocsLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (showDocs) loadDocs(); }, [showDocs, loadDocs]);

  /* keep DOCS live while it is open: new POS bills move Sr. No. To without
     pressing Search - re-fetch every 30 s and whenever the tab regains focus */
  useEffect(() => {
    if (!showDocs) return undefined;
    const timer = setInterval(loadDocs, 30000);
    const onFocus = () => loadDocs();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [showDocs, loadDocs]);

  const loadB2b = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setB2bRows([]);
      setB2bTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setB2bLoading(true);
    setB2bError('');
    try {
      const response = await fetch(`/api/reports/gst-summary-b2b?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the B2B summary.');
      setB2bRows(result.rows || []);
      setB2bTotals(result.totals || {});
    } catch (requestError) {
      setB2bRows([]);
      setB2bTotals({});
      setB2bError(requestError.message || 'Could not reach the server.');
    } finally {
      setB2bLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'b2b') loadB2b(); }, [tab, loadB2b]);

  /* B2B stays live too: new bills appear without pressing Search */
  useEffect(() => {
    if (tab !== 'b2b') return undefined;
    const timer = setInterval(loadB2b, 30000);
    const onFocus = () => loadB2b();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadB2b]);

  function b2bDate(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  }

  const B2B_HEADERS = [
    'GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value',
    'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type',
    'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount',
  ];
  const b2bCells = (row) => [
    row.gstin, row.receiverName, row.invoiceNo, b2bDate(row.invoiceDate), amount(row.invoiceValue),
    row.placeOfSupply, row.reverseCharge, row.applicablePct, row.invoiceType,
    row.ecommerceGstin, amount(row.rate), amount(row.taxableValue), row.cessAmount,
  ];

  function exportB2b() {
    download('gst-summary-b2b.xls', toXlsHtml(
      'Summary For B2B(4)',
      B2B_HEADERS,
      b2bRows.map(b2bCells),
      [4, 7, 10, 11]
    ), 'application/vnd.ms-excel');
  }

  const loadB2cl = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setB2clRows([]);
      setB2clTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setB2clLoading(true);
    setB2clError('');
    try {
      const response = await fetch(`/api/reports/gst-summary-b2cl?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the B2CL summary.');
      setB2clRows(result.rows || []);
      setB2clTotals(result.totals || {});
    } catch (requestError) {
      setB2clRows([]);
      setB2clTotals({});
      setB2clError(requestError.message || 'Could not reach the server.');
    } finally {
      setB2clLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'b2cl') loadB2cl(); }, [tab, loadB2cl]);

  /* B2CL stays live too: new bills appear without pressing Search */
  useEffect(() => {
    if (tab !== 'b2cl') return undefined;
    const timer = setInterval(loadB2cl, 30000);
    const onFocus = () => loadB2cl();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadB2cl]);

  const B2CL_HEADERS = [
    'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply',
    'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
  ];
  const B2CL_NUMERIC = [2, 4, 5, 6];
  const b2clCells = (row) => [
    row.invoiceNo, b2bDate(row.invoiceDate), amount(row.invoiceValue), row.placeOfSupply,
    row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
  ];

  function exportB2cl() {
    download('gst-summary-b2cl.xls', toXlsHtml(
      'Summary For B2CL(5)',
      B2CL_HEADERS,
      b2clRows.map(b2clCells),
      B2CL_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  const loadB2cs = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setB2csRows([]);
      setB2csTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setB2csLoading(true);
    setB2csError('');
    try {
      const response = await fetch(`/api/reports/gst-summary-b2cs?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the B2CS summary.');
      setB2csRows(result.rows || []);
      setB2csTotals(result.totals || {});
    } catch (requestError) {
      setB2csRows([]);
      setB2csTotals({});
      setB2csError(requestError.message || 'Could not reach the server.');
    } finally {
      setB2csLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'b2cs') loadB2cs(); }, [tab, loadB2cs]);

  /* B2CS stays live too: new bills appear without pressing Search */
  useEffect(() => {
    if (tab !== 'b2cs') return undefined;
    const timer = setInterval(loadB2cs, 30000);
    const onFocus = () => loadB2cs();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadB2cs]);

  const B2CS_HEADERS = [
    'Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value',
    'Cess Amount', 'E-Commerce GSTIN',
  ];
  const B2CS_NUMERIC = [3, 4];
  const b2csCells = (row) => [
    row.type, row.placeOfSupply, row.applicablePct, amount(row.rate), amount(row.taxableValue),
    row.cessAmount, row.ecommerceGstin,
  ];

  function exportB2cs() {
    download('gst-summary-b2cs.xls', toXlsHtml(
      'Summary For B2CS(7)',
      B2CS_HEADERS,
      b2csRows.map(b2csCells),
      B2CS_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  const loadCdnr = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setCdnrRows([]);
      setCdnrTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setCdnrLoading(true);
    setCdnrError('');
    try {
      const response = await fetch(`/api/reports/gst-summary-cdnr?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the CDNR summary.');
      setCdnrRows(result.rows || []);
      setCdnrTotals(result.totals || {});
    } catch (requestError) {
      setCdnrRows([]);
      setCdnrTotals({});
      setCdnrError(requestError.message || 'Could not reach the server.');
    } finally {
      setCdnrLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'cdnr') loadCdnr(); }, [tab, loadCdnr]);

  /* CDNR stays live too: new returns appear without pressing Search */
  useEffect(() => {
    if (tab !== 'cdnr') return undefined;
    const timer = setInterval(loadCdnr, 30000);
    const onFocus = () => loadCdnr();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadCdnr]);

  const CDNR_HEADERS = [
    'GSTIN/UIN of Recipient', 'Receiver Name', 'Note Number', 'Note Date', 'Note Type',
    'Place Of Supply', 'Reverse Charge', 'Note Supply Type', 'Note Value',
    'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
  ];
  const CDNR_NUMERIC = [8, 10, 11];
  const cdnrCells = (row) => [
    row.gstin, row.receiverName, row.noteNo, b2bDate(row.noteDate), row.noteType,
    row.placeOfSupply, row.reverseCharge, row.noteSupplyType, amount(row.noteValue),
    row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
  ];

  function exportCdnr() {
    download('gst-summary-cdnr.xls', toXlsHtml(
      'Summary For CDNR(9B)',
      CDNR_HEADERS,
      cdnrRows.map(cdnrCells),
      CDNR_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  const loadCdnur = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setCdnurRows([]);
      setCdnurTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setCdnurLoading(true);
    setCdnurError('');
    try {
      const response = await fetch(`/api/reports/gst-summary-cdnur?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the CDNUR summary.');
      setCdnurRows(result.rows || []);
      setCdnurTotals(result.totals || {});
    } catch (requestError) {
      setCdnurRows([]);
      setCdnurTotals({});
      setCdnurError(requestError.message || 'Could not reach the server.');
    } finally {
      setCdnurLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'cdnur') loadCdnur(); }, [tab, loadCdnur]);

  /* CDNUR stays live too: new returns appear without pressing Search */
  useEffect(() => {
    if (tab !== 'cdnur') return undefined;
    const timer = setInterval(loadCdnur, 30000);
    const onFocus = () => loadCdnur();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadCdnur]);

  const CDNUR_HEADERS = [
    'UR Type', 'Note Number', 'Note Date', 'Note Type', 'Place Of Supply', 'Note Value',
    'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
  ];
  const CDNUR_NUMERIC = [5, 7, 8];
  const cdnurCells = (row) => [
    row.urType, row.noteNo, b2bDate(row.noteDate), row.noteType, row.placeOfSupply,
    amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
  ];

  function exportCdnur() {
    download('gst-summary-cdnur.xls', toXlsHtml(
      'Summary For CDNUR(9B)',
      CDNUR_HEADERS,
      cdnurRows.map(cdnurCells),
      CDNUR_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  const loadExemp = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setExempRows([]);
      setExempTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setExempLoading(true);
    setExempError('');
    try {
      const response = await fetch(`/api/reports/gst-summary-exemp?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the EXEMP summary.');
      setExempRows(result.rows || []);
      setExempTotals(result.totals || {});
    } catch (requestError) {
      setExempRows([]);
      setExempTotals({});
      setExempError(requestError.message || 'Could not reach the server.');
    } finally {
      setExempLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'exemp') loadExemp(); }, [tab, loadExemp]);

  /* EXEMP stays live too: new bills appear without pressing Search */
  useEffect(() => {
    if (tab !== 'exemp') return undefined;
    const timer = setInterval(loadExemp, 30000);
    const onFocus = () => loadExemp();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadExemp]);

  const EXEMP_HEADERS = [
    'Description', 'Nil Rated Supplies', 'Exempted (other than nil rated/non GST supply )', 'Non-GST supplies',
  ];
  const EXEMP_NUMERIC = [1, 2, 3];
  const exempCells = (row) => [
    row.description, amount(row.nilRated), amount(row.exempted), amount(row.nonGst),
  ];
  const EXEMP_TITLE = 'Summary For Nil rated, exempted and non GST outward supplies (8)';

  function exportExemp() {
    download('gst-summary-exemp.xls', toXlsHtml(
      EXEMP_TITLE,
      EXEMP_HEADERS,
      exempRows.map(exempCells),
      EXEMP_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  const loadHsn = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setHsnRows([]);
      setHsnTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setHsnLoading(true);
    setHsnError('');
    try {
      const response = await fetch(`/api/reports/gst-summary-hsn?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the HSN summary.');
      setHsnRows(result.rows || []);
      setHsnTotals(result.totals || {});
    } catch (requestError) {
      setHsnRows([]);
      setHsnTotals({});
      setHsnError(requestError.message || 'Could not reach the server.');
    } finally {
      setHsnLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'hsn') loadHsn(); }, [tab, loadHsn]);

  /* HSN stays live too: new bills appear without pressing Search */
  useEffect(() => {
    if (tab !== 'hsn') return undefined;
    const timer = setInterval(loadHsn, 30000);
    const onFocus = () => loadHsn();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadHsn]);

  const HSN_HEADERS = [
    'Type', 'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate',
    'Taxable Value', 'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
  ];
  const HSN_NUMERIC = [4, 5, 6, 7, 8, 9, 10];
  const hsnCells = (row) => [
    row.type, row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue),
    amount(row.rate), amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax),
    amount(row.stateTax), row.cessAmount,
  ];

  function exportHsn() {
    download('gst-summary-hsn.xls', toXlsHtml(
      'Summary For HSN(12)',
      HSN_HEADERS,
      hsnRows.map(hsnCells),
      HSN_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* JSON download for the DOCS / B2B / B2CL / HSN tabs (user, 09-12-2026):
     the rows exactly as shown, keyed by column name; numeric columns stay
     numbers, blank cells stay "". */
  function downloadJson(fileName, title, headers, numericIndexes, cellRows) {
    const rowsOut = cellRows.map((cells) => Object.fromEntries(headers.map((header, index) => {
      const value = cells[index];
      const isNumber = numericIndexes.includes(index) && value !== '' && value !== null && value !== undefined
        && Number.isFinite(Number(value));
      return [header, isNumber ? Number(value) : (value ?? '')];
    })));
    const payload = {
      report: title,
      fromDate: applied.fromDate,
      toDate: applied.toDate,
      generatedAt: new Date().toISOString(),
      count: rowsOut.length,
      rows: rowsOut,
    };
    download(fileName, JSON.stringify(payload, null, 2), 'application/json');
  }

  const DOCS_HEADERS = ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'];
  const docsJson = () => downloadJson('gst-summary-docs.json',
    'Summary of documents issued during the tax period (13)', DOCS_HEADERS, [3, 4],
    docRows.map((row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled]));
  const b2bJson = () => downloadJson('gst-summary-b2b.json', 'Summary For B2B(4)',
    B2B_HEADERS, [4, 7, 10, 11], b2bRows.map(b2bCells));
  const b2clJson = () => downloadJson('gst-summary-b2cl.json', 'Summary For B2CL(5)',
    B2CL_HEADERS, B2CL_NUMERIC, b2clRows.map(b2clCells));
  const b2csJson = () => downloadJson('gst-summary-b2cs.json', 'Summary For B2CS(7)',
    B2CS_HEADERS, B2CS_NUMERIC, b2csRows.map(b2csCells));
  const cdnrJson = () => downloadJson('gst-summary-cdnr.json', 'Summary For CDNR(9B)',
    CDNR_HEADERS, CDNR_NUMERIC, cdnrRows.map(cdnrCells));
  const cdnurJson = () => downloadJson('gst-summary-cdnur.json', 'Summary For CDNUR(9B)',
    CDNUR_HEADERS, CDNUR_NUMERIC, cdnurRows.map(cdnurCells));
  const exempJson = () => downloadJson('gst-summary-exemp.json', EXEMP_TITLE,
    EXEMP_HEADERS, EXEMP_NUMERIC, exempRows.map(exempCells));
  const hsnJson = () => downloadJson('gst-summary-hsn.json', 'Summary For HSN(12)',
    HSN_HEADERS, HSN_NUMERIC, hsnRows.map(hsnCells));

  function exportDocs() {
    download('gst-summary-docs.xls', toXlsHtml(
      'Summary of documents issued during the tax period (13)',
      ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'],
      docRows.map((row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled]),
      [3, 4]
    ), 'application/vnd.ms-excel');
  }

  function searchReport() {
    if (!filters.fromDate || !filters.toDate) {
      setError('Date From and Date To are required.');
      return;
    }
    if (!selectedTypes.length) {
      setError('Select at least one report type.');
      return;
    }
    setApplied({ ...filters });
    setAppliedTypes([...selectedTypes]);
  }

  function reset() {
    const next = defaultFilters();
    setFilters(next);
    setApplied(next);
    setSelectedTypes(TYPES);
    setAppliedTypes(TYPES);
    setSearch('');
    setPage(1);
    setError('');
  }

  function toggleType(type) {
    setSelectedTypes((current) => current.includes(type)
      ? current.filter((entry) => entry !== type)
      : [...current, type]);
  }

  function exportExcel() {
    const exportColumns = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
    const data = filteredRows.map((row) => exportColumns.map((column) =>
      column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key] ?? ''
    ));
    download('gst-summary-report.xls', toXlsHtml(
      'GST Summary Report',
      exportColumns.map((column) => column.label),
      data,
      exportColumns.flatMap((column, index) => column.numeric ? [index] : [])
    ), 'application/vnd.ms-excel');
  }

  function printReport() {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      setError('The browser blocked the print window. Allow pop-ups for this site, then press Print again.');
      return;
    }
    const headers = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
    const escape = (value) => String(value ?? '').replace(/[&<>"]/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
    }[char]));
    const body = filteredRows.map((row) => `<tr>${headers.map((column) =>
      `<td>${escape(column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key])}</td>`
    ).join('')}</tr>`).join('');
    printWindow.document.write(`<html><head><title>GST Summary Report</title><style>
      body{font-family:Arial,sans-serif;padding:20px}table{border-collapse:collapse;width:100%;font-size:12px}
      th,td{border:1px solid #ccc;padding:6px;text-align:right}th:first-child,td:first-child{text-align:left}
      th{background:#f1f4f9}h2{font-size:18px}
      </style></head><body><h2>GST Summary Report</h2><table><thead><tr>${headers.map((column) =>
      `<th>${escape(column.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  function openDetails(row, kind) {
    const params = new URLSearchParams({
      business: business || '',
      location: applied.location || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    const route = kind === 'bill' ? 'billdetail' : 'itemdetail';
    router.push(`/admin/reports/gst-summary/${route}/${encodeURIComponent(row.type)}?${params}`);
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-start gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
            <Icon name="file" size={18} /> GST Summary Report
          </h2>
          <p className="text-[13px] text-inkmuted">GST-wise net sales, taxable value and the IGST / CGST / SGST split, per source.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={showDocs ? 'btn btn-primary' : 'btn'}
            onClick={() => setTab((current) => (current === 'docs' ? '' : 'docs'))}
            title={showDocs ? 'Back to the GST summary' : 'Summary of documents issued during the tax period'}>
            <Icon name="file" size={14} /> DOCS
          </button>
          <button type="button" className={tab === 'b2b' ? 'btn btn-primary' : 'btn'}
            onClick={() => setTab((current) => (current === 'b2b' ? '' : 'b2b'))}
            title={tab === 'b2b' ? 'Back to the GST summary' : 'B2B invoices of registered customers'}>
            <Icon name="file" size={14} /> B2B
          </button>
          <button type="button" className={tab === 'b2cl' ? 'btn btn-primary' : 'btn'}
            onClick={() => setTab((current) => (current === 'b2cl' ? '' : 'b2cl'))}
            title={tab === 'b2cl' ? 'Back to the GST summary' : 'Un-registered customer bills above 50,000'}>
            <Icon name="file" size={14} /> B2CL
          </button>
          <button type="button" className={tab === 'b2cs' ? 'btn btn-primary' : 'btn'}
            onClick={() => setTab((current) => (current === 'b2cs' ? '' : 'b2cs'))}
            title={tab === 'b2cs' ? 'Back to the GST summary' : 'Walk-in and un-registered bills up to 50,000'}>
            <Icon name="file" size={14} /> B2CS
          </button>
          <button type="button" className={tab === 'cdnr' ? 'btn btn-primary' : 'btn'}
            onClick={() => setTab((current) => (current === 'cdnr' ? '' : 'cdnr'))}
            title={tab === 'cdnr' ? 'Back to the GST summary' : 'Credit notes (returns) of registered customers'}>
            <Icon name="file" size={14} /> CDNR
          </button>
          <button type="button" className={tab === 'cdnur' ? 'btn btn-primary' : 'btn'}
            onClick={() => setTab((current) => (current === 'cdnur' ? '' : 'cdnur'))}
            title={tab === 'cdnur' ? 'Back to the GST summary' : 'Credit notes (returns) of un-registered customers on bills above 50,000'}>
            <Icon name="file" size={14} /> CDNUR
          </button> 
          {/* <button type="button" className={tab === 'exemp' ? 'btn btn-primary' : 'btn'}
            onClick={() => setTab((current) => (current === 'exemp' ? '' : 'exemp'))}
            title={tab === 'exemp' ? 'Back to the GST summary' : 'Nil rated, exempted and non-GST supplies'}>
            <Icon name="file" size={14} /> EXEMP
          </button> */}
          <button type="button" className={tab === 'hsn' ? 'btn btn-primary' : 'btn'}
            onClick={() => setTab((current) => (current === 'hsn' ? '' : 'hsn'))}
            title={tab === 'hsn' ? 'Back to the GST summary' : 'HSN-wise summary (B2B / B2C)'}>
            <Icon name="file" size={14} /> HSN
          </button>
        </div>
      </div>

      <section className="card">
        <div className="card-head"><span className="card-title">GST Summary Report</span></div>
        <div className="card-body">
          {error && <div className="flash flash-err mb-3">{error}</div>}
          {/* <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-[12px] text-ink">Report Type:</span>
            {TYPES.map((type) => (
              <label key={type} className="flex items-center gap-1.5 text-[12px] text-ink">
                <input type="checkbox" checked={selectedTypes.includes(type)} onChange={() => toggleType(type)} />
                {type}
              </label>
            ))}
          </div> */}
          <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-[1.1fr_1.1fr_1.1fr_auto]">
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Business Location</span>
              <MultiSelect mode="single" options={locationOptions.options}
                disabled={isLocationLocked}
                value={isLocationLocked ? (location || locationOptions.options[0]?.value || '') : filters.location}
                onChange={(value) => { if (!isLocationLocked) setFilters((current) => ({ ...current, location: value })); }}
                placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Date From <b className="text-danger">*</b></span>
              <input type="date" className="f-input" value={filters.fromDate}
                onChange={(event) => setFilters((current) => ({ ...current, fromDate: event.target.value }))} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Date To <b className="text-danger">*</b></span>
              <input type="date" className="f-input" value={filters.toDate}
                onChange={(event) => setFilters((current) => ({ ...current, toDate: event.target.value }))} />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={reset} disabled={loading}>
                <Icon name="refresh" size={14} /> Reset
              </button>
              <button type="button" className="btn btn-primary" onClick={searchReport} disabled={loading}>
                {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
              </button>
            </div>
          </div>
        </div>
      </section>

      {showDocs ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> Summary of documents issued during the tax period</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportDocs} disabled={!docRows.length || docsLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={docsJson} disabled={!docRows.length || docsLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh documents summary" onClick={loadDocs} disabled={docsLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {docsError && <div className="flash flash-err m-3">{docsError}</div>}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">NATURE OF DOCUMENT</th>
                  <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">SR. NO. FROM</th>
                  <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">SR. NO. TO</th>
                  <th className="border-b border-line px-2.5 py-2 text-right font-semibold text-ink">TOTAL NUMBER</th>
                  <th className="border-b border-line px-2.5 py-2 text-right font-semibold text-ink">CANCELLED</th>
                </tr>
              </thead>
              <tbody>
                {docsLoading ? (
                  <tr><td colSpan={5} className="dt-empty">Loading documents summary...</td></tr>
                ) : docRows.length ? docRows.map((row, index) => (
                  <tr key={row._id} className={index % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    <td className="border-b border-line px-2.5 py-2 text-left text-ink">{row.nature}</td>
                    <td className="border-b border-line px-2.5 py-2 text-left text-inkmuted">{row.fromNo}</td>
                    <td className="border-b border-line px-2.5 py-2 text-left text-inkmuted">{row.toNo}</td>
                    <td className="border-b border-line px-2.5 py-2 text-right text-inkmuted">{row.totalNumber || ''}</td>
                    <td className="border-b border-line px-2.5 py-2 text-right text-inkmuted">{row.totalNumber ? row.cancelled : ''}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="dt-empty">No documents found for the selected filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'b2b' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> Summary For B2B</span>
            <span className="pill pill-blue">{b2bTotals.invoices || 0} invoices</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportB2b} disabled={!b2bRows.length || b2bLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={b2bJson} disabled={!b2bRows.length || b2bLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh B2B summary" onClick={loadB2b} disabled={b2bLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {b2bError && <div className="flash flash-err m-3">{b2bError}</div>}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  {B2B_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b2bLoading && !b2bRows.length ? (
                  <tr><td colSpan={B2B_HEADERS.length} className="dt-empty">Loading B2B summary...</td></tr>
                ) : b2bRows.length ? b2bRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {b2bCells(row).map((cell, index) => (
                      <td key={B2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={B2B_HEADERS.length} className="dt-empty">No registered-customer invoices found for the selected filters.</td></tr>
                )}
              </tbody>
              {b2bRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#eef3fb] font-bold text-ink">
                    <td className="border-t border-line px-2.5 py-2">Recipients: {b2bTotals.recipients || 0}</td>
                    <td className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2">Invoices: {b2bTotals.invoices || 0}</td>
                    <td className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2bTotals.invoiceValue)}</td>
                    <td colSpan={6} className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2bTotals.taxableValue)}</td>
                    <td className="border-t border-line px-2.5 py-2" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      ) : tab === 'b2cl' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> Summary For B2CL</span>
            <span className="pill pill-blue">{b2clTotals.invoices || 0} invoices</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportB2cl} disabled={!b2clRows.length || b2clLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={b2clJson} disabled={!b2clRows.length || b2clLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh B2CL summary" onClick={loadB2cl} disabled={b2clLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {b2clError && <div className="flash flash-err m-3">{b2clError}</div>}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  {B2CL_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CL_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b2clLoading && !b2clRows.length ? (
                  <tr><td colSpan={B2CL_HEADERS.length} className="dt-empty">Loading B2CL summary...</td></tr>
                ) : b2clRows.length ? b2clRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {b2clCells(row).map((cell, index) => (
                      <td key={B2CL_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CL_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={B2CL_HEADERS.length} className="dt-empty">No un-registered customer bills above 50,000 for the selected filters.</td></tr>
                )}
              </tbody>
              {b2clRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#eef3fb] font-bold text-ink">
                    <td className="border-t border-line px-2.5 py-2">Invoices: {b2clTotals.invoices || 0}</td>
                    <td className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2clTotals.invoiceValue)}</td>
                    <td colSpan={3} className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2clTotals.taxableValue)}</td>
                    <td colSpan={2} className="border-t border-line px-2.5 py-2" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      ) : tab === 'b2cs' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> Summary For B2CS</span>
            <span className="pill pill-blue">{b2csTotals.bills || 0} bills</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportB2cs} disabled={!b2csRows.length || b2csLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={b2csJson} disabled={!b2csRows.length || b2csLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh B2CS summary" onClick={loadB2cs} disabled={b2csLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {b2csError && <div className="flash flash-err m-3">{b2csError}</div>}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  {B2CS_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CS_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b2csLoading && !b2csRows.length ? (
                  <tr><td colSpan={B2CS_HEADERS.length} className="dt-empty">Loading B2CS summary...</td></tr>
                ) : b2csRows.length ? b2csRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {b2csCells(row).map((cell, index) => (
                      <td key={B2CS_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CS_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={B2CS_HEADERS.length} className="dt-empty">No walk-in or un-registered bills up to 50,000 for the selected filters.</td></tr>
                )}
              </tbody>
              {b2csRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#eef3fb] font-bold text-ink">
                    <td className="border-t border-line px-2.5 py-2">Total</td>
                    <td colSpan={3} className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2csTotals.taxableValue)}</td>
                    <td colSpan={2} className="border-t border-line px-2.5 py-2" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      ) : tab === 'cdnr' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> Summary For CDNR</span>
            <span className="pill pill-blue">{cdnrTotals.notes || 0} notes</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportCdnr} disabled={!cdnrRows.length || cdnrLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={cdnrJson} disabled={!cdnrRows.length || cdnrLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh CDNR summary" onClick={loadCdnr} disabled={cdnrLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {cdnrError && <div className="flash flash-err m-3">{cdnrError}</div>}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  {CDNR_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cdnrLoading && !cdnrRows.length ? (
                  <tr><td colSpan={CDNR_HEADERS.length} className="dt-empty">Loading CDNR summary...</td></tr>
                ) : cdnrRows.length ? cdnrRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {cdnrCells(row).map((cell, index) => (
                      <td key={CDNR_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={CDNR_HEADERS.length} className="dt-empty">No credit notes of registered customers for the selected filters.</td></tr>
                )}
              </tbody>
              {cdnrRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#eef3fb] font-bold text-ink">
                    <td className="border-t border-line px-2.5 py-2">Recipients: {cdnrTotals.recipients || 0}</td>
                    <td className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2">Notes: {cdnrTotals.notes || 0}</td>
                    <td colSpan={5} className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnrTotals.noteValue)}</td>
                    <td colSpan={2} className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnrTotals.taxableValue)}</td>
                    <td className="border-t border-line px-2.5 py-2" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      ) : tab === 'cdnur' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> Summary For CDNUR</span>
            <span className="pill pill-blue">{cdnurTotals.notes || 0} notes</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportCdnur} disabled={!cdnurRows.length || cdnurLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={cdnurJson} disabled={!cdnurRows.length || cdnurLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh CDNUR summary" onClick={loadCdnur} disabled={cdnurLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {cdnurError && <div className="flash flash-err m-3">{cdnurError}</div>}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  {CDNUR_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNUR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cdnurLoading && !cdnurRows.length ? (
                  <tr><td colSpan={CDNUR_HEADERS.length} className="dt-empty">Loading CDNUR summary...</td></tr>
                ) : cdnurRows.length ? cdnurRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {cdnurCells(row).map((cell, index) => (
                      <td key={CDNUR_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNUR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={CDNUR_HEADERS.length} className="dt-empty">No credit notes of un-registered customers on bills above 50,000 for the selected filters.</td></tr>
                )}
              </tbody>
              {cdnurRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#eef3fb] font-bold text-ink">
                    <td className="border-t border-line px-2.5 py-2">Total</td>
                    <td className="border-t border-line px-2.5 py-2">Notes: {cdnurTotals.notes || 0}</td>
                    <td colSpan={3} className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnurTotals.noteValue)}</td>
                    <td colSpan={2} className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnurTotals.taxableValue)}</td>
                    <td className="border-t border-line px-2.5 py-2" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      ) : tab === 'exemp' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {EXEMP_TITLE}</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportExemp} disabled={!exempRows.length || exempLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={exempJson} disabled={!exempRows.length || exempLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh EXEMP summary" onClick={loadExemp} disabled={exempLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {exempError && <div className="flash flash-err m-3">{exempError}</div>}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  {EXEMP_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${EXEMP_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {exempLoading && !exempRows.length ? (
                  <tr><td colSpan={EXEMP_HEADERS.length} className="dt-empty">Loading EXEMP summary...</td></tr>
                ) : exempRows.length ? exempRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {exempCells(row).map((cell, index) => (
                      <td key={EXEMP_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${EXEMP_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={EXEMP_HEADERS.length} className="dt-empty">Select the dates and press Search.</td></tr>
                )}
              </tbody>
              {exempRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#eef3fb] font-bold text-ink">
                    <td className="border-t border-line px-2.5 py-2">Total</td>
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.nilRated)}</td>
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.exempted)}</td>
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.nonGst)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      ) : tab === 'hsn' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> Summary For HSN</span>
            <span className="pill pill-blue">{hsnRows.length} rows</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportHsn} disabled={!hsnRows.length || hsnLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={hsnJson} disabled={!hsnRows.length || hsnLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh HSN summary" onClick={loadHsn} disabled={hsnLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {hsnError && <div className="flash flash-err m-3">{hsnError}</div>}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  {HSN_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${HSN_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {hsnLoading && !hsnRows.length ? (
                  <tr><td colSpan={HSN_HEADERS.length} className="dt-empty">Loading HSN summary...</td></tr>
                ) : hsnRows.length ? hsnRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {hsnCells(row).map((cell, index) => (
                      <td key={HSN_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${HSN_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={HSN_HEADERS.length} className="dt-empty">No HSN data found for the selected filters.</td></tr>
                )}
              </tbody>
              {hsnRows.length > 0 && (
                <tfoot>
                  <tr className="bg-[#eef3fb] font-bold text-ink">
                    <td className="border-t border-line px-2.5 py-2">Total</td>
                    <td className="border-t border-line px-2.5 py-2">HSN: {hsnTotals.hsnCount || 0}</td>
                    <td colSpan={3} className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.totalValue)}</td>
                    <td className="border-t border-line px-2.5 py-2" />
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.taxableValue)}</td>
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.integratedTax)}</td>
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.centralTax)}</td>
                    <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.stateTax)}</td>
                    <td className="border-t border-line px-2.5 py-2" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      ) : (<>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { key: 'records', label: 'TOTAL RECORDS', icon: 'file' },
          { key: 'subTotal', label: 'NET SALES', icon: 'cash' },
          { key: 'taxableAmount', label: 'TAXABLE AMOUNT', icon: 'ledger' },
          { key: 'igstAmount', label: 'IGST', icon: 'cash' },
          { key: 'cgstAmount', label: 'CGST', icon: 'cash' },
          { key: 'sgstAmount', label: 'SGST', icon: 'cash' },
        ].map((card) => (
          <div key={card.key} className="card flex items-center gap-3 px-3 py-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e7efff] text-brand">
              <Icon name={card.icon} size={16} />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-inkmuted">{card.label}</div>
              <div className="truncate text-[15px] font-bold text-ink">
                {loading ? <span className="spin" /> : card.key === 'records'
                  ? Number(totals.records || 0).toLocaleString()
                  : amount(totals[card.key])}
              </div>
            </div>
          </div>
        ))}
      </div>

      <section className="card mt-3 overflow-hidden">
        <div className="card-head">
          <span className="card-title"><Icon name="grid" size={15} /> GST Summary</span>
          <span className="pill pill-blue">{filteredRows.length} records</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-[#f7f9fc] px-3 py-2.5">
          <select className="f-input !w-auto" value={perPage}
            onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}>
            {[15, 25, 50, 100].map((size) => <option key={size} value={size}>{size} / page</option>)}
          </select>
          <div className="relative">
            <button type="button" className="btn" onClick={() => setColumnsOpen((open) => !open)}>
              <Icon name="cols" size={14} /> Columns
            </button>
            {columnsOpen && (
              <div className="absolute left-0 top-full z-20 mt-1 max-h-80 min-w-48 overflow-auto rounded border border-line bg-white p-2 shadow-lg">
                {COLUMNS.map((column) => (
                  <label key={column.key} className="flex items-center gap-2 px-2 py-1 text-[12px] text-ink">
                    <input type="checkbox" checked={!hiddenColumns.includes(column.key)}
                      onChange={() => setHiddenColumns((current) => current.includes(column.key)
                        ? current.filter((key) => key !== column.key) : [...current, column.key])} />
                    {column.label}
                  </label>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="btn" onClick={exportExcel} disabled={!rows.length}>
            <Icon name="file" size={14} /> Export to Excel
          </button>
          <button type="button" className="btn" onClick={printReport} disabled={!rows.length}>
            <Icon name="printer" size={14} /> Print
          </button>
          <span className="flex-1" />
          <label className="relative min-w-[180px] flex-1 sm:max-w-[320px]">
            <Icon name="search" size={14} className="absolute left-2.5 top-2.5 text-inkmuted" />
            <input type="search" className="f-input !pl-8" value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              placeholder="Search" />
          </label>
          <button type="button" className="btn" aria-label="Refresh GST summary" onClick={load} disabled={loading}>
            <Icon name="refresh" size={14} />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="bg-[#f7f9fc]">
                {visibleColumns.map((column) => (
                  <th key={column.key} className={`border-b border-line px-2.5 py-2 font-semibold text-ink ${column.numeric ? 'text-right' : 'text-left'}`}>
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={visibleColumns.length} className="dt-empty">Loading GST summary...</td></tr>
              ) : visibleRows.length ? visibleRows.map((row, index) => (
                <tr key={row._id} className={index % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                  {visibleColumns.map((column) => (
                    <td key={column.key} className={`border-b border-line px-2.5 py-2 text-inkmuted ${column.numeric ? 'text-right' : 'text-left'}`}>
                      {column.key === 'billDetails' || column.key === 'itemDetails'
                        ? row.records > 0 && (
                          <button type="button" className="inline-flex h-6 w-6 items-center justify-center rounded bg-sky-600 text-white hover:bg-sky-700"
                            title={column.key === 'billDetails' ? 'View bill details' : 'View item details'}
                            onClick={() => openDetails(row, column.key === 'billDetails' ? 'bill' : 'item')}>
                            <Icon name="eye" size={13} />
                          </button>
                        )
                        : column.numeric
                          ? column.key === 'records' ? row.records : amount(row[column.key])
                          : row[column.key]}
                    </td>
                  ))}
                </tr>
              )) : (
                <tr><td colSpan={visibleColumns.length} className="dt-empty">No GST records found for the selected filters.</td></tr>
              )}
            </tbody>
            {!loading && visibleRows.length > 0 && (
              <tfoot>
                <tr className="bg-[#eef3fb] font-bold text-ink">
                  {visibleColumns.map((column, index) => (
                    <td key={column.key} className={`border-t border-line px-2.5 py-2 ${column.numeric ? 'text-right' : 'text-left'}`}>
                      {index === 0 ? 'Total' : column.key === 'records' ? pageTotals.records
                        : Object.prototype.hasOwnProperty.call(pageTotals, column.key) ? amount(pageTotals[column.key]) : ''}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#f7f9fc] px-3 py-2.5 text-[12px] text-inkmuted">
          <span>Showing {filteredRows.length ? (page - 1) * perPage + 1 : 0}–{Math.min(page * perPage, filteredRows.length)} of {filteredRows.length}</span>
          <div className="flex items-center gap-1.5">
            <button type="button" className="btn !px-2.5 !py-1" disabled={page <= 1 || loading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
            <span className="px-2">{page} / {pageCount}</span>
            <button type="button" className="btn !px-2.5 !py-1" disabled={page >= pageCount || loading}
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Next</button>
          </div>
        </div>
      </section>
      </>)}

    </>
  );
}

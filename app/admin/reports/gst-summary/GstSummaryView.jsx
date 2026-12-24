// // // // // 'use client';
// // // // // import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// // // // // import { useRouter } from 'next/navigation';
// // // // // import Icon from '@/components/Icon';
// // // // // import MultiSelect from '@/components/MultiSelect';
// // // // // import { useOptions } from '@/components/useOptions';
// // // // // import { useScope } from '@/components/ScopeContext';
// // // // // import { download, toXlsHtml } from '@/lib/format';

// // // // // const TYPES = [
// // // // //   'POS B2B', 'POS B2C', 'SI B2B', 'SR B2B',
// // // // //   'ICSI B2B', 'ICSI B2C', 'ICSR B2B', 'ICSR B2C',
// // // // // ];
// // // // // const COLUMNS = [
// // // // //   { key: 'type', label: 'DESCRIPTION' },
// // // // //   { key: 'records', label: 'NO. OF RECORDS', numeric: true },
// // // // //   { key: 'subTotal', label: 'SUB TOTAL (NET SALES)', numeric: true },
// // // // //   { key: 'taxableAmount', label: 'TAXABLE AMOUNT', numeric: true },
// // // // //   { key: 'igstAmount', label: 'IGST', numeric: true },
// // // // //   { key: 'cgstAmount', label: 'CGST', numeric: true },
// // // // //   { key: 'sgstAmount', label: 'SGST', numeric: true },
// // // // //   { key: 'billDetails', label: 'BILL DETAILS' },
// // // // //   { key: 'itemDetails', label: 'ITEM DETAILS' },
// // // // // ];

// // // // // function dateValue(date) {
// // // // //   const y = date.getFullYear();
// // // // //   const m = String(date.getMonth() + 1).padStart(2, '0');
// // // // //   const d = String(date.getDate()).padStart(2, '0');
// // // // //   return `${y}-${m}-${d}`;
// // // // // }

// // // // // function defaultFilters() {
// // // // //   const to = new Date();
// // // // //   const from = new Date(to);
// // // // //   from.setMonth(from.getMonth() - 1);
// // // // //   return { fromDate: dateValue(from), toDate: dateValue(to), location: '' };
// // // // // }

// // // // // function amount(value) {
// // // // //   return Number(value || 0).toFixed(2);
// // // // // }

// // // // // export default function GstSummaryView() {
// // // // //   const router = useRouter();
// // // // //   const { business, location, finYear, isLocationLocked } = useScope();
// // // // //   const locationOptions = useOptions('companylocations');
// // // // //   const defaults = useMemo(() => defaultFilters(), []);
// // // // //   const [filters, setFilters] = useState(defaults);
// // // // //   const [applied, setApplied] = useState(defaults);
// // // // //   const [selectedTypes, setSelectedTypes] = useState(TYPES);
// // // // //   const [appliedTypes, setAppliedTypes] = useState(TYPES);
// // // // //   const [rows, setRows] = useState([]);
// // // // //   const [totals, setTotals] = useState({});
// // // // //   const [loading, setLoading] = useState(false);
// // // // //   const [error, setError] = useState('');
// // // // //   const [search, setSearch] = useState('');
// // // // //   const [page, setPage] = useState(1);
// // // // //   const [perPage, setPerPage] = useState(15);
// // // // //   const [hiddenColumns, setHiddenColumns] = useState([]);
// // // // //   const [columnsOpen, setColumnsOpen] = useState(false);

// // // // //   const visibleColumns = useMemo(
// // // // //     () => COLUMNS.filter((column) => !hiddenColumns.includes(column.key)),
// // // // //     [hiddenColumns]
// // // // //   );
// // // // //   const filteredRows = useMemo(() => rows.filter((row) =>
// // // // //     row.type.toLowerCase().includes(search.trim().toLowerCase())
// // // // //   ), [rows, search]);
// // // // //   const pageCount = Math.max(1, Math.ceil(filteredRows.length / perPage));
// // // // //   const visibleRows = filteredRows.slice((page - 1) * perPage, page * perPage);
// // // // //   const pageTotals = visibleRows.reduce((sum, row) => {
// // // // //     ['records', 'subTotal', 'taxableAmount', 'igstAmount', 'cgstAmount', 'sgstAmount']
// // // // //       .forEach((key) => { sum[key] += Number(row[key]) || 0; });
// // // // //     return sum;
// // // // //   }, { records: 0, subTotal: 0, taxableAmount: 0, igstAmount: 0, cgstAmount: 0, sgstAmount: 0 });

// // // // //   const load = useCallback(async () => {
// // // // //     if (!business) {
// // // // //       setRows([]);
// // // // //       setTotals({});
// // // // //       setError('Select a business in the top bar.');
// // // // //       return;
// // // // //     }
// // // // //     if (!applied.fromDate || !applied.toDate) {
// // // // //       setError('Date From and Date To are required.');
// // // // //       return;
// // // // //     }
// // // // //     if (!appliedTypes.length) {
// // // // //       setRows([]);
// // // // //       setTotals({});
// // // // //       setError('Select at least one report type.');
// // // // //       return;
// // // // //     }
// // // // //     const params = new URLSearchParams({
// // // // //       business,
// // // // //       location: (isLocationLocked ? location : applied.location) || '',
// // // // //       finYear: finYear || '',
// // // // //       fromDate: applied.fromDate,
// // // // //       toDate: applied.toDate,
// // // // //       types: appliedTypes.join(','),
// // // // //       summary: '1',
// // // // //     });
// // // // //     setLoading(true);
// // // // //     setError('');
// // // // //     try {
// // // // //       const response = await fetch(`/api/reports/gst-report?${params}`, { cache: 'no-store' });
// // // // //       const result = await response.json().catch(() => ({}));
// // // // //       if (!response.ok) throw new Error(result.error || 'Could not load the GST Summary Report.');
// // // // //       setRows(result.rows || []);
// // // // //       setTotals(result.totals || {});
// // // // //       setPage(1);
// // // // //     } catch (requestError) {
// // // // //       setRows([]);
// // // // //       setTotals({});
// // // // //       setError(requestError.message || 'Could not reach the server.');
// // // // //     } finally {
// // // // //       setLoading(false);
// // // // //     }
// // // // //   }, [business, applied, appliedTypes, finYear]);

// // // // //   useEffect(() => { load(); }, [load]);

// // // // //   function searchReport() {
// // // // //     if (!filters.fromDate || !filters.toDate) {
// // // // //       setError('Date From and Date To are required.');
// // // // //       return;
// // // // //     }
// // // // //     if (!selectedTypes.length) {
// // // // //       setError('Select at least one report type.');
// // // // //       return;
// // // // //     }
// // // // //     setApplied({ ...filters });
// // // // //     setAppliedTypes([...selectedTypes]);
// // // // //   }

// // // // //   function reset() {
// // // // //     const next = defaultFilters();
// // // // //     setFilters(next);
// // // // //     setApplied(next);
// // // // //     setSelectedTypes(TYPES);
// // // // //     setAppliedTypes(TYPES);
// // // // //     setSearch('');
// // // // //     setPage(1);
// // // // //     setError('');
// // // // //   }

// // // // //   function toggleType(type) {
// // // // //     setSelectedTypes((current) => current.includes(type)
// // // // //       ? current.filter((entry) => entry !== type)
// // // // //       : [...current, type]);
// // // // //   }

// // // // //   function exportExcel() {
// // // // //     const exportColumns = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
// // // // //     const data = filteredRows.map((row) => exportColumns.map((column) =>
// // // // //       column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key] ?? ''
// // // // //     ));
// // // // //     download('gst-summary-report.xls', toXlsHtml(
// // // // //       'GST Summary Report',
// // // // //       exportColumns.map((column) => column.label),
// // // // //       data,
// // // // //       exportColumns.flatMap((column, index) => column.numeric ? [index] : [])
// // // // //     ), 'application/vnd.ms-excel');
// // // // //   }

// // // // //   function printReport() {
// // // // //     const printWindow = window.open('', '_blank');
// // // // //     if (!printWindow) {
// // // // //       setError('The browser blocked the print window. Allow pop-ups for this site, then press Print again.');
// // // // //       return;
// // // // //     }
// // // // //     const headers = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
// // // // //     const escape = (value) => String(value ?? '').replace(/[&<>"]/g, (char) => ({
// // // // //       '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
// // // // //     }[char]));
// // // // //     const body = filteredRows.map((row) => `<tr>${headers.map((column) =>
// // // // //       `<td>${escape(column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key])}</td>`
// // // // //     ).join('')}</tr>`).join('');
// // // // //     printWindow.document.write(`<html><head><title>GST Summary Report</title><style>
// // // // //       body{font-family:Arial,sans-serif;padding:20px}table{border-collapse:collapse;width:100%;font-size:12px}
// // // // //       th,td{border:1px solid #ccc;padding:6px;text-align:right}th:first-child,td:first-child{text-align:left}
// // // // //       th{background:#f1f4f9}h2{font-size:18px}
// // // // //       </style></head><body><h2>GST Summary Report</h2><table><thead><tr>${headers.map((column) =>
// // // // //       `<th>${escape(column.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></body></html>`);
// // // // //     printWindow.document.close();
// // // // //     printWindow.focus();
// // // // //     printWindow.print();
// // // // //   }

// // // // //   function openDetails(row, kind) {
// // // // //     const params = new URLSearchParams({
// // // // //       business: business || '',
// // // // //       location: applied.location || '',
// // // // //       finYear: finYear || '',
// // // // //       fromDate: applied.fromDate,
// // // // //       toDate: applied.toDate,
// // // // //     });
// // // // //     const route = kind === 'bill' ? 'billdetail' : 'itemdetail';
// // // // //     router.push(`/admin/reports/gst-summary/${route}/${encodeURIComponent(row.type)}?${params}`);
// // // // //   }

// // // // //   return (
// // // // //     <>
// // // // //       <div className="mb-3">
// // // // //         <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
// // // // //           <Icon name="file" size={18} /> GST Summary Report
// // // // //         </h2>
// // // // //         <p className="text-[13px] text-inkmuted">GST-wise net sales, taxable value and the IGST / CGST / SGST split, per source.</p>
// // // // //       </div>

// // // // //       <section className="card">
// // // // //         <div className="card-head"><span className="card-title">GST Summary Report</span></div>
// // // // //         <div className="card-body">
// // // // //           {error && <div className="flash flash-err mb-3">{error}</div>}
// // // // //           <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
// // // // //             <span className="text-[12px] text-ink">Report Type:</span>
// // // // //             {TYPES.map((type) => (
// // // // //               <label key={type} className="flex items-center gap-1.5 text-[12px] text-ink">
// // // // //                 <input type="checkbox" checked={selectedTypes.includes(type)} onChange={() => toggleType(type)} />
// // // // //                 {type}
// // // // //               </label>
// // // // //             ))}
// // // // //           </div>
// // // // //           <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-[1.1fr_1.1fr_1.1fr_auto]">
// // // // //             <label className="block text-[13px] text-ink">
// // // // //               <span className="mb-1 block">Business Location</span>
// // // // //               <MultiSelect mode="single" options={locationOptions.options}
// // // // //                 disabled={isLocationLocked}
// // // // //                 value={isLocationLocked ? (location || locationOptions.options[0]?.value || '') : filters.location}
// // // // //                 onChange={(value) => { if (!isLocationLocked) setFilters((current) => ({ ...current, location: value })); }}
// // // // //                 placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
// // // // //             </label>
// // // // //             <label className="block text-[13px] text-ink">
// // // // //               <span className="mb-1 block">Date From <b className="text-danger">*</b></span>
// // // // //               <input type="date" className="f-input" value={filters.fromDate}
// // // // //                 onChange={(event) => setFilters((current) => ({ ...current, fromDate: event.target.value }))} />
// // // // //             </label>
// // // // //             <label className="block text-[13px] text-ink">
// // // // //               <span className="mb-1 block">Date To <b className="text-danger">*</b></span>
// // // // //               <input type="date" className="f-input" value={filters.toDate}
// // // // //                 onChange={(event) => setFilters((current) => ({ ...current, toDate: event.target.value }))} />
// // // // //             </label>
// // // // //             <div className="flex justify-end gap-2">
// // // // //               <button type="button" className="btn" onClick={reset} disabled={loading}>
// // // // //                 <Icon name="refresh" size={14} /> Reset
// // // // //               </button>
// // // // //               <button type="button" className="btn btn-primary" onClick={searchReport} disabled={loading}>
// // // // //                 {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
// // // // //               </button>
// // // // //             </div>
// // // // //           </div>
// // // // //         </div>
// // // // //       </section>

// // // // //       <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
// // // // //         {[
// // // // //           { key: 'records', label: 'TOTAL RECORDS', icon: 'file' },
// // // // //           { key: 'subTotal', label: 'NET SALES', icon: 'cash' },
// // // // //           { key: 'taxableAmount', label: 'TAXABLE AMOUNT', icon: 'ledger' },
// // // // //           { key: 'igstAmount', label: 'IGST', icon: 'cash' },
// // // // //           { key: 'cgstAmount', label: 'CGST', icon: 'cash' },
// // // // //           { key: 'sgstAmount', label: 'SGST', icon: 'cash' },
// // // // //         ].map((card) => (
// // // // //           <div key={card.key} className="card flex items-center gap-3 px-3 py-2.5">
// // // // //             <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e7efff] text-brand">
// // // // //               <Icon name={card.icon} size={16} />
// // // // //             </span>
// // // // //             <div className="min-w-0">
// // // // //               <div className="text-[11px] font-medium text-inkmuted">{card.label}</div>
// // // // //               <div className="truncate text-[15px] font-bold text-ink">
// // // // //                 {loading ? <span className="spin" /> : card.key === 'records'
// // // // //                   ? Number(totals.records || 0).toLocaleString()
// // // // //                   : amount(totals[card.key])}
// // // // //               </div>
// // // // //             </div>
// // // // //           </div>
// // // // //         ))}
// // // // //       </div>

// // // // //       <section className="card mt-3 overflow-hidden">
// // // // //         <div className="card-head">
// // // // //           <span className="card-title"><Icon name="grid" size={15} /> GST Summary</span>
// // // // //           <span className="pill pill-blue">{filteredRows.length} records</span>
// // // // //         </div>
// // // // //         <div className="flex flex-wrap items-center gap-2 border-b border-line bg-[#f7f9fc] px-3 py-2.5">
// // // // //           <select className="f-input !w-auto" value={perPage}
// // // // //             onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}>
// // // // //             {[15, 25, 50, 100].map((size) => <option key={size} value={size}>{size} / page</option>)}
// // // // //           </select>
// // // // //           <div className="relative">
// // // // //             <button type="button" className="btn" onClick={() => setColumnsOpen((open) => !open)}>
// // // // //               <Icon name="cols" size={14} /> Columns
// // // // //             </button>
// // // // //             {columnsOpen && (
// // // // //               <div className="absolute left-0 top-full z-20 mt-1 max-h-80 min-w-48 overflow-auto rounded border border-line bg-white p-2 shadow-lg">
// // // // //                 {COLUMNS.map((column) => (
// // // // //                   <label key={column.key} className="flex items-center gap-2 px-2 py-1 text-[12px] text-ink">
// // // // //                     <input type="checkbox" checked={!hiddenColumns.includes(column.key)}
// // // // //                       onChange={() => setHiddenColumns((current) => current.includes(column.key)
// // // // //                         ? current.filter((key) => key !== column.key) : [...current, column.key])} />
// // // // //                     {column.label}
// // // // //                   </label>
// // // // //                 ))}
// // // // //               </div>
// // // // //             )}
// // // // //           </div>
// // // // //           <button type="button" className="btn" onClick={exportExcel} disabled={!rows.length}>
// // // // //             <Icon name="file" size={14} /> Export to Excel
// // // // //           </button>
// // // // //           <button type="button" className="btn" onClick={printReport} disabled={!rows.length}>
// // // // //             <Icon name="printer" size={14} /> Print
// // // // //           </button>
// // // // //           <span className="flex-1" />
// // // // //           <label className="relative min-w-[180px] flex-1 sm:max-w-[320px]">
// // // // //             <Icon name="search" size={14} className="absolute left-2.5 top-2.5 text-inkmuted" />
// // // // //             <input type="search" className="f-input !pl-8" value={search}
// // // // //               onChange={(event) => { setSearch(event.target.value); setPage(1); }}
// // // // //               placeholder="Search" />
// // // // //           </label>
// // // // //           <button type="button" className="btn" aria-label="Refresh GST summary" onClick={load} disabled={loading}>
// // // // //             <Icon name="refresh" size={14} />
// // // // //           </button>
// // // // //         </div>
// // // // //         <div className="overflow-x-auto">
// // // // //           <table className="w-full border-collapse text-[12px]">
// // // // //             <thead>
// // // // //               <tr className="bg-[#f7f9fc]">
// // // // //                 {visibleColumns.map((column) => (
// // // // //                   <th key={column.key} className={`border-b border-line px-2.5 py-2 font-semibold text-ink ${column.numeric ? 'text-right' : 'text-left'}`}>
// // // // //                     {column.label}
// // // // //                   </th>
// // // // //                 ))}
// // // // //               </tr>
// // // // //             </thead>
// // // // //             <tbody>
// // // // //               {loading ? (
// // // // //                 <tr><td colSpan={visibleColumns.length} className="dt-empty">Loading GST summary...</td></tr>
// // // // //               ) : visibleRows.length ? visibleRows.map((row, index) => (
// // // // //                 <tr key={row._id} className={index % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // // // //                   {visibleColumns.map((column) => (
// // // // //                     <td key={column.key} className={`border-b border-line px-2.5 py-2 text-inkmuted ${column.numeric ? 'text-right' : 'text-left'}`}>
// // // // //                       {column.key === 'billDetails' || column.key === 'itemDetails'
// // // // //                         ? row.records > 0 && (
// // // // //                           <button type="button" className="inline-flex h-6 w-6 items-center justify-center rounded bg-sky-600 text-white hover:bg-sky-700"
// // // // //                             title={column.key === 'billDetails' ? 'View bill details' : 'View item details'}
// // // // //                             onClick={() => openDetails(row, column.key === 'billDetails' ? 'bill' : 'item')}>
// // // // //                             <Icon name="eye" size={13} />
// // // // //                           </button>
// // // // //                         )
// // // // //                         : column.numeric
// // // // //                           ? column.key === 'records' ? row.records : amount(row[column.key])
// // // // //                           : row[column.key]}
// // // // //                     </td>
// // // // //                   ))}
// // // // //                 </tr>
// // // // //               )) : (
// // // // //                 <tr><td colSpan={visibleColumns.length} className="dt-empty">No GST records found for the selected filters.</td></tr>
// // // // //               )}
// // // // //             </tbody>
// // // // //             {!loading && visibleRows.length > 0 && (
// // // // //               <tfoot>
// // // // //                 <tr className="bg-[#eef3fb] font-bold text-ink">
// // // // //                   {visibleColumns.map((column, index) => (
// // // // //                     <td key={column.key} className={`border-t border-line px-2.5 py-2 ${column.numeric ? 'text-right' : 'text-left'}`}>
// // // // //                       {index === 0 ? 'Total' : column.key === 'records' ? pageTotals.records
// // // // //                         : Object.prototype.hasOwnProperty.call(pageTotals, column.key) ? amount(pageTotals[column.key]) : ''}
// // // // //                     </td>
// // // // //                   ))}
// // // // //                 </tr>
// // // // //               </tfoot>
// // // // //             )}
// // // // //           </table>
// // // // //         </div>
// // // // //         <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#f7f9fc] px-3 py-2.5 text-[12px] text-inkmuted">
// // // // //           <span>Showing {filteredRows.length ? (page - 1) * perPage + 1 : 0}–{Math.min(page * perPage, filteredRows.length)} of {filteredRows.length}</span>
// // // // //           <div className="flex items-center gap-1.5">
// // // // //             <button type="button" className="btn !px-2.5 !py-1" disabled={page <= 1 || loading}
// // // // //               onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
// // // // //             <span className="px-2">{page} / {pageCount}</span>
// // // // //             <button type="button" className="btn !px-2.5 !py-1" disabled={page >= pageCount || loading}
// // // // //               onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Next</button>
// // // // //           </div>
// // // // //         </div>
// // // // //       </section>

// // // // //     </>
// // // // //   );
// // // // // }





















// // // // 'use client';
// // // // import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// // // // import { useRouter } from 'next/navigation';
// // // // import Icon from '@/components/Icon';
// // // // import MultiSelect from '@/components/MultiSelect';
// // // // import { useOptions } from '@/components/useOptions';
// // // // import { useScope } from '@/components/ScopeContext';
// // // // import { download, toXlsHtml } from '@/lib/format';

// // // // const TYPES = [
// // // //   'POS B2B', 'POS B2C', 'SI B2B', 'SR B2B',
// // // //   'ICSI B2B', 'ICSI B2C', 'ICSR B2B', 'ICSR B2C',
// // // // ];
// // // // const COLUMNS = [
// // // //   { key: 'type', label: 'DESCRIPTION' },
// // // //   { key: 'records', label: 'NO. OF RECORDS', numeric: true },
// // // //   { key: 'subTotal', label: 'SUB TOTAL (NET SALES)', numeric: true },
// // // //   { key: 'taxableAmount', label: 'TAXABLE AMOUNT', numeric: true },
// // // //   { key: 'igstAmount', label: 'IGST', numeric: true },
// // // //   { key: 'cgstAmount', label: 'CGST', numeric: true },
// // // //   { key: 'sgstAmount', label: 'SGST', numeric: true },
// // // //   { key: 'billDetails', label: 'BILL DETAILS' },
// // // //   { key: 'itemDetails', label: 'ITEM DETAILS' },
// // // // ];

// // // // function dateValue(date) {
// // // //   const y = date.getFullYear();
// // // //   const m = String(date.getMonth() + 1).padStart(2, '0');
// // // //   const d = String(date.getDate()).padStart(2, '0');
// // // //   return `${y}-${m}-${d}`;
// // // // }

// // // // function defaultFilters() {
// // // //   const to = new Date();
// // // //   const from = new Date(to);
// // // //   from.setMonth(from.getMonth() - 1);
// // // //   return { fromDate: dateValue(from), toDate: dateValue(to), location: '' };
// // // // }

// // // // function amount(value) {
// // // //   return Number(value || 0).toFixed(2);
// // // // }

// // // // export default function GstSummaryView() {
// // // //   const router = useRouter();
// // // //   const { business, location, finYear, isLocationLocked } = useScope();
// // // //   const locationOptions = useOptions('companylocations');
// // // //   const defaults = useMemo(() => defaultFilters(), []);
// // // //   const [filters, setFilters] = useState(defaults);
// // // //   const [applied, setApplied] = useState(defaults);
// // // //   const [selectedTypes, setSelectedTypes] = useState(TYPES);
// // // //   const [appliedTypes, setAppliedTypes] = useState(TYPES);
// // // //   const [rows, setRows] = useState([]);
// // // //   const [totals, setTotals] = useState({});
// // // //   const [loading, setLoading] = useState(false);
// // // //   const [error, setError] = useState('');
// // // //   const [search, setSearch] = useState('');
// // // //   const [page, setPage] = useState(1);
// // // //   const [perPage, setPerPage] = useState(15);
// // // //   const [hiddenColumns, setHiddenColumns] = useState([]);
// // // //   const [columnsOpen, setColumnsOpen] = useState(false);
// // // //   /* DOCS tab (user, 09-12-2026): GSTR-1 "docs" sheet - Summary of documents
// // // //      issued during the tax period, from /api/reports/gst-summary-docs */
// // // //   /* '' = GST summary, 'docs' = DOCS tab, 'b2b' = B2B tab */
// // // //   const [tab, setTab] = useState('');
// // // //   const showDocs = tab === 'docs';
// // // //   /* B2B tab (user, 09-12-2026): GSTR-1 "b2b" sheet - POS bills of
// // // //      Registered customers only, from /api/reports/gst-summary-b2b */
// // // //   const [b2bRows, setB2bRows] = useState([]);
// // // //   const [b2bTotals, setB2bTotals] = useState({});
// // // //   const [b2bLoading, setB2bLoading] = useState(false);
// // // //   const [b2bError, setB2bError] = useState('');
// // // //   /* B2CL tab (user, 09-12-2026): GSTR-1 "b2cl" sheet - POS bills of
// // // //      Un-Registered customers above 50,000, from /api/reports/gst-summary-b2cl */
// // // //   const [b2clRows, setB2clRows] = useState([]);
// // // //   const [b2clTotals, setB2clTotals] = useState({});
// // // //   const [b2clLoading, setB2clLoading] = useState(false);
// // // //   const [b2clError, setB2clError] = useState('');
// // // //   /* HSN tab (user, 09-12-2026): GSTR-1 "hsn" sheet - POS lines by
// // // //      Type (B2B registered / B2C un-registered + walk-in), HSN, UQC and rate,
// // // //      from /api/reports/gst-summary-hsn */
// // // //   const [hsnRows, setHsnRows] = useState([]);
// // // //   const [hsnTotals, setHsnTotals] = useState({});
// // // //   const [hsnLoading, setHsnLoading] = useState(false);
// // // //   const [hsnError, setHsnError] = useState('');
// // // //   const [docRows, setDocRows] = useState([]);
// // // //   const [docsLoading, setDocsLoading] = useState(false);
// // // //   const [docsError, setDocsError] = useState('');

// // // //   const visibleColumns = useMemo(
// // // //     () => COLUMNS.filter((column) => !hiddenColumns.includes(column.key)),
// // // //     [hiddenColumns]
// // // //   );
// // // //   const filteredRows = useMemo(() => rows.filter((row) =>
// // // //     row.type.toLowerCase().includes(search.trim().toLowerCase())
// // // //   ), [rows, search]);
// // // //   const pageCount = Math.max(1, Math.ceil(filteredRows.length / perPage));
// // // //   const visibleRows = filteredRows.slice((page - 1) * perPage, page * perPage);
// // // //   const pageTotals = visibleRows.reduce((sum, row) => {
// // // //     ['records', 'subTotal', 'taxableAmount', 'igstAmount', 'cgstAmount', 'sgstAmount']
// // // //       .forEach((key) => { sum[key] += Number(row[key]) || 0; });
// // // //     return sum;
// // // //   }, { records: 0, subTotal: 0, taxableAmount: 0, igstAmount: 0, cgstAmount: 0, sgstAmount: 0 });

// // // //   const load = useCallback(async () => {
// // // //     if (!business) {
// // // //       setRows([]);
// // // //       setTotals({});
// // // //       setError('Select a business in the top bar.');
// // // //       return;
// // // //     }
// // // //     if (!applied.fromDate || !applied.toDate) {
// // // //       setError('Date From and Date To are required.');
// // // //       return;
// // // //     }
// // // //     if (!appliedTypes.length) {
// // // //       setRows([]);
// // // //       setTotals({});
// // // //       setError('Select at least one report type.');
// // // //       return;
// // // //     }
// // // //     const params = new URLSearchParams({
// // // //       business,
// // // //       location: (isLocationLocked ? location : applied.location) || '',
// // // //       finYear: finYear || '',
// // // //       fromDate: applied.fromDate,
// // // //       toDate: applied.toDate,
// // // //       types: appliedTypes.join(','),
// // // //       summary: '1',
// // // //     });
// // // //     setLoading(true);
// // // //     setError('');
// // // //     try {
// // // //       const response = await fetch(`/api/reports/gst-report?${params}`, { cache: 'no-store' });
// // // //       const result = await response.json().catch(() => ({}));
// // // //       if (!response.ok) throw new Error(result.error || 'Could not load the GST Summary Report.');
// // // //       setRows(result.rows || []);
// // // //       setTotals(result.totals || {});
// // // //       setPage(1);
// // // //     } catch (requestError) {
// // // //       setRows([]);
// // // //       setTotals({});
// // // //       setError(requestError.message || 'Could not reach the server.');
// // // //     } finally {
// // // //       setLoading(false);
// // // //     }
// // // //   }, [business, applied, appliedTypes, finYear]);

// // // //   useEffect(() => { load(); }, [load]);

// // // //   const loadDocs = useCallback(async () => {
// // // //     if (!business || !applied.fromDate || !applied.toDate) {
// // // //       setDocRows([]);
// // // //       return;
// // // //     }
// // // //     const params = new URLSearchParams({
// // // //       business,
// // // //       location: (isLocationLocked ? location : applied.location) || '',
// // // //       finYear: finYear || '',
// // // //       fromDate: applied.fromDate,
// // // //       toDate: applied.toDate,
// // // //     });
// // // //     setDocsLoading(true);
// // // //     setDocsError('');
// // // //     try {
// // // //       const response = await fetch(`/api/reports/gst-summary-docs?${params}`, { cache: 'no-store' });
// // // //       const result = await response.json().catch(() => ({}));
// // // //       if (!response.ok) throw new Error(result.error || 'Could not load the documents summary.');
// // // //       setDocRows(result.rows || []);
// // // //     } catch (requestError) {
// // // //       setDocRows([]);
// // // //       setDocsError(requestError.message || 'Could not reach the server.');
// // // //     } finally {
// // // //       setDocsLoading(false);
// // // //     }
// // // //   }, [business, applied, finYear, isLocationLocked, location]);

// // // //   useEffect(() => { if (showDocs) loadDocs(); }, [showDocs, loadDocs]);

// // // //   /* keep DOCS live while it is open: new POS bills move Sr. No. To without
// // // //      pressing Search - re-fetch every 30 s and whenever the tab regains focus */
// // // //   useEffect(() => {
// // // //     if (!showDocs) return undefined;
// // // //     const timer = setInterval(loadDocs, 30000);
// // // //     const onFocus = () => loadDocs();
// // // //     window.addEventListener('focus', onFocus);
// // // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // // //   }, [showDocs, loadDocs]);

// // // //   const loadB2b = useCallback(async () => {
// // // //     if (!business || !applied.fromDate || !applied.toDate) {
// // // //       setB2bRows([]);
// // // //       setB2bTotals({});
// // // //       return;
// // // //     }
// // // //     const params = new URLSearchParams({
// // // //       business,
// // // //       location: (isLocationLocked ? location : applied.location) || '',
// // // //       finYear: finYear || '',
// // // //       fromDate: applied.fromDate,
// // // //       toDate: applied.toDate,
// // // //     });
// // // //     setB2bLoading(true);
// // // //     setB2bError('');
// // // //     try {
// // // //       const response = await fetch(`/api/reports/gst-summary-b2b?${params}`, { cache: 'no-store' });
// // // //       const result = await response.json().catch(() => ({}));
// // // //       if (!response.ok) throw new Error(result.error || 'Could not load the B2B summary.');
// // // //       setB2bRows(result.rows || []);
// // // //       setB2bTotals(result.totals || {});
// // // //     } catch (requestError) {
// // // //       setB2bRows([]);
// // // //       setB2bTotals({});
// // // //       setB2bError(requestError.message || 'Could not reach the server.');
// // // //     } finally {
// // // //       setB2bLoading(false);
// // // //     }
// // // //   }, [business, applied, finYear, isLocationLocked, location]);

// // // //   useEffect(() => { if (tab === 'b2b') loadB2b(); }, [tab, loadB2b]);

// // // //   /* B2B stays live too: new bills appear without pressing Search */
// // // //   useEffect(() => {
// // // //     if (tab !== 'b2b') return undefined;
// // // //     const timer = setInterval(loadB2b, 30000);
// // // //     const onFocus = () => loadB2b();
// // // //     window.addEventListener('focus', onFocus);
// // // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // // //   }, [tab, loadB2b]);

// // // //   function b2bDate(value) {
// // // //     if (!value) return '';
// // // //     const d = new Date(value);
// // // //     if (Number.isNaN(d.getTime())) return '';
// // // //     return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
// // // //   }

// // // //   const B2B_HEADERS = [
// // // //     'GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value',
// // // //     'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type',
// // // //     'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount',
// // // //   ];
// // // //   const b2bCells = (row) => [
// // // //     row.gstin, row.receiverName, row.invoiceNo, b2bDate(row.invoiceDate), amount(row.invoiceValue),
// // // //     row.placeOfSupply, row.reverseCharge, row.applicablePct, row.invoiceType,
// // // //     row.ecommerceGstin, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// // // //   ];

// // // //   function exportB2b() {
// // // //     download('gst-summary-b2b.xls', toXlsHtml(
// // // //       'Summary For B2B(4)',
// // // //       B2B_HEADERS,
// // // //       b2bRows.map(b2bCells),
// // // //       [4, 7, 10, 11]
// // // //     ), 'application/vnd.ms-excel');
// // // //   }

// // // //   const loadB2cl = useCallback(async () => {
// // // //     if (!business || !applied.fromDate || !applied.toDate) {
// // // //       setB2clRows([]);
// // // //       setB2clTotals({});
// // // //       return;
// // // //     }
// // // //     const params = new URLSearchParams({
// // // //       business,
// // // //       location: (isLocationLocked ? location : applied.location) || '',
// // // //       finYear: finYear || '',
// // // //       fromDate: applied.fromDate,
// // // //       toDate: applied.toDate,
// // // //     });
// // // //     setB2clLoading(true);
// // // //     setB2clError('');
// // // //     try {
// // // //       const response = await fetch(`/api/reports/gst-summary-b2cl?${params}`, { cache: 'no-store' });
// // // //       const result = await response.json().catch(() => ({}));
// // // //       if (!response.ok) throw new Error(result.error || 'Could not load the B2CL summary.');
// // // //       setB2clRows(result.rows || []);
// // // //       setB2clTotals(result.totals || {});
// // // //     } catch (requestError) {
// // // //       setB2clRows([]);
// // // //       setB2clTotals({});
// // // //       setB2clError(requestError.message || 'Could not reach the server.');
// // // //     } finally {
// // // //       setB2clLoading(false);
// // // //     }
// // // //   }, [business, applied, finYear, isLocationLocked, location]);

// // // //   useEffect(() => { if (tab === 'b2cl') loadB2cl(); }, [tab, loadB2cl]);

// // // //   /* B2CL stays live too: new bills appear without pressing Search */
// // // //   useEffect(() => {
// // // //     if (tab !== 'b2cl') return undefined;
// // // //     const timer = setInterval(loadB2cl, 30000);
// // // //     const onFocus = () => loadB2cl();
// // // //     window.addEventListener('focus', onFocus);
// // // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // // //   }, [tab, loadB2cl]);

// // // //   const B2CL_HEADERS = [
// // // //     'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply',
// // // //     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
// // // //   ];
// // // //   const B2CL_NUMERIC = [2, 4, 5, 6];
// // // //   const b2clCells = (row) => [
// // // //     row.invoiceNo, b2bDate(row.invoiceDate), amount(row.invoiceValue), row.placeOfSupply,
// // // //     row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
// // // //   ];

// // // //   function exportB2cl() {
// // // //     download('gst-summary-b2cl.xls', toXlsHtml(
// // // //       'Summary For B2CL(5)',
// // // //       B2CL_HEADERS,
// // // //       b2clRows.map(b2clCells),
// // // //       B2CL_NUMERIC
// // // //     ), 'application/vnd.ms-excel');
// // // //   }

// // // //   const loadHsn = useCallback(async () => {
// // // //     if (!business || !applied.fromDate || !applied.toDate) {
// // // //       setHsnRows([]);
// // // //       setHsnTotals({});
// // // //       return;
// // // //     }
// // // //     const params = new URLSearchParams({
// // // //       business,
// // // //       location: (isLocationLocked ? location : applied.location) || '',
// // // //       finYear: finYear || '',
// // // //       fromDate: applied.fromDate,
// // // //       toDate: applied.toDate,
// // // //     });
// // // //     setHsnLoading(true);
// // // //     setHsnError('');
// // // //     try {
// // // //       const response = await fetch(`/api/reports/gst-summary-hsn?${params}`, { cache: 'no-store' });
// // // //       const result = await response.json().catch(() => ({}));
// // // //       if (!response.ok) throw new Error(result.error || 'Could not load the HSN summary.');
// // // //       setHsnRows(result.rows || []);
// // // //       setHsnTotals(result.totals || {});
// // // //     } catch (requestError) {
// // // //       setHsnRows([]);
// // // //       setHsnTotals({});
// // // //       setHsnError(requestError.message || 'Could not reach the server.');
// // // //     } finally {
// // // //       setHsnLoading(false);
// // // //     }
// // // //   }, [business, applied, finYear, isLocationLocked, location]);

// // // //   useEffect(() => { if (tab === 'hsn') loadHsn(); }, [tab, loadHsn]);

// // // //   /* HSN stays live too: new bills appear without pressing Search */
// // // //   useEffect(() => {
// // // //     if (tab !== 'hsn') return undefined;
// // // //     const timer = setInterval(loadHsn, 30000);
// // // //     const onFocus = () => loadHsn();
// // // //     window.addEventListener('focus', onFocus);
// // // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // // //   }, [tab, loadHsn]);

// // // //   const HSN_HEADERS = [
// // // //     'Type', 'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate',
// // // //     'Taxable Value', 'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
// // // //   ];
// // // //   const HSN_NUMERIC = [4, 5, 6, 7, 8, 9, 10];
// // // //   const hsnCells = (row) => [
// // // //     row.type, row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue),
// // // //     amount(row.rate), amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax),
// // // //     amount(row.stateTax), row.cessAmount,
// // // //   ];

// // // //   function exportHsn() {
// // // //     download('gst-summary-hsn.xls', toXlsHtml(
// // // //       'Summary For HSN(12)',
// // // //       HSN_HEADERS,
// // // //       hsnRows.map(hsnCells),
// // // //       HSN_NUMERIC
// // // //     ), 'application/vnd.ms-excel');
// // // //   }

// // // //   /* JSON download for the DOCS / B2B / B2CL / HSN tabs (user, 09-12-2026):
// // // //      the rows exactly as shown, keyed by column name; numeric columns stay
// // // //      numbers, blank cells stay "". */
// // // //   function downloadJson(fileName, title, headers, numericIndexes, cellRows) {
// // // //     const rowsOut = cellRows.map((cells) => Object.fromEntries(headers.map((header, index) => {
// // // //       const value = cells[index];
// // // //       const isNumber = numericIndexes.includes(index) && value !== '' && value !== null && value !== undefined
// // // //         && Number.isFinite(Number(value));
// // // //       return [header, isNumber ? Number(value) : (value ?? '')];
// // // //     })));
// // // //     const payload = {
// // // //       report: title,
// // // //       fromDate: applied.fromDate,
// // // //       toDate: applied.toDate,
// // // //       generatedAt: new Date().toISOString(),
// // // //       count: rowsOut.length,
// // // //       rows: rowsOut,
// // // //     };
// // // //     download(fileName, JSON.stringify(payload, null, 2), 'application/json');
// // // //   }

// // // //   const DOCS_HEADERS = ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'];
// // // //   const docsJson = () => downloadJson('gst-summary-docs.json',
// // // //     'Summary of documents issued during the tax period (13)', DOCS_HEADERS, [3, 4],
// // // //     docRows.map((row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled]));
// // // //   const b2bJson = () => downloadJson('gst-summary-b2b.json', 'Summary For B2B(4)',
// // // //     B2B_HEADERS, [4, 7, 10, 11], b2bRows.map(b2bCells));
// // // //   const b2clJson = () => downloadJson('gst-summary-b2cl.json', 'Summary For B2CL(5)',
// // // //     B2CL_HEADERS, B2CL_NUMERIC, b2clRows.map(b2clCells));
// // // //   const hsnJson = () => downloadJson('gst-summary-hsn.json', 'Summary For HSN(12)',
// // // //     HSN_HEADERS, HSN_NUMERIC, hsnRows.map(hsnCells));

// // // //   function exportDocs() {
// // // //     download('gst-summary-docs.xls', toXlsHtml(
// // // //       'Summary of documents issued during the tax period (13)',
// // // //       ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'],
// // // //       docRows.map((row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled]),
// // // //       [3, 4]
// // // //     ), 'application/vnd.ms-excel');
// // // //   }

// // // //   function searchReport() {
// // // //     if (!filters.fromDate || !filters.toDate) {
// // // //       setError('Date From and Date To are required.');
// // // //       return;
// // // //     }
// // // //     if (!selectedTypes.length) {
// // // //       setError('Select at least one report type.');
// // // //       return;
// // // //     }
// // // //     setApplied({ ...filters });
// // // //     setAppliedTypes([...selectedTypes]);
// // // //   }

// // // //   function reset() {
// // // //     const next = defaultFilters();
// // // //     setFilters(next);
// // // //     setApplied(next);
// // // //     setSelectedTypes(TYPES);
// // // //     setAppliedTypes(TYPES);
// // // //     setSearch('');
// // // //     setPage(1);
// // // //     setError('');
// // // //   }

// // // //   function toggleType(type) {
// // // //     setSelectedTypes((current) => current.includes(type)
// // // //       ? current.filter((entry) => entry !== type)
// // // //       : [...current, type]);
// // // //   }

// // // //   function exportExcel() {
// // // //     const exportColumns = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
// // // //     const data = filteredRows.map((row) => exportColumns.map((column) =>
// // // //       column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key] ?? ''
// // // //     ));
// // // //     download('gst-summary-report.xls', toXlsHtml(
// // // //       'GST Summary Report',
// // // //       exportColumns.map((column) => column.label),
// // // //       data,
// // // //       exportColumns.flatMap((column, index) => column.numeric ? [index] : [])
// // // //     ), 'application/vnd.ms-excel');
// // // //   }

// // // //   function printReport() {
// // // //     const printWindow = window.open('', '_blank');
// // // //     if (!printWindow) {
// // // //       setError('The browser blocked the print window. Allow pop-ups for this site, then press Print again.');
// // // //       return;
// // // //     }
// // // //     const headers = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
// // // //     const escape = (value) => String(value ?? '').replace(/[&<>"]/g, (char) => ({
// // // //       '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
// // // //     }[char]));
// // // //     const body = filteredRows.map((row) => `<tr>${headers.map((column) =>
// // // //       `<td>${escape(column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key])}</td>`
// // // //     ).join('')}</tr>`).join('');
// // // //     printWindow.document.write(`<html><head><title>GST Summary Report</title><style>
// // // //       body{font-family:Arial,sans-serif;padding:20px}table{border-collapse:collapse;width:100%;font-size:12px}
// // // //       th,td{border:1px solid #ccc;padding:6px;text-align:right}th:first-child,td:first-child{text-align:left}
// // // //       th{background:#f1f4f9}h2{font-size:18px}
// // // //       </style></head><body><h2>GST Summary Report</h2><table><thead><tr>${headers.map((column) =>
// // // //       `<th>${escape(column.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></body></html>`);
// // // //     printWindow.document.close();
// // // //     printWindow.focus();
// // // //     printWindow.print();
// // // //   }

// // // //   function openDetails(row, kind) {
// // // //     const params = new URLSearchParams({
// // // //       business: business || '',
// // // //       location: applied.location || '',
// // // //       finYear: finYear || '',
// // // //       fromDate: applied.fromDate,
// // // //       toDate: applied.toDate,
// // // //     });
// // // //     const route = kind === 'bill' ? 'billdetail' : 'itemdetail';
// // // //     router.push(`/admin/reports/gst-summary/${route}/${encodeURIComponent(row.type)}?${params}`);
// // // //   }

// // // //   return (
// // // //     <>
// // // //       <div className="mb-3 flex flex-wrap items-start gap-4">
// // // //         <div>
// // // //           <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
// // // //             <Icon name="file" size={18} /> GST Summary Report
// // // //           </h2>
// // // //           <p className="text-[13px] text-inkmuted">GST-wise net sales, taxable value and the IGST / CGST / SGST split, per source.</p>
// // // //         </div>
// // // //         <div className="flex gap-2">
// // // //           <button type="button" className={showDocs ? 'btn btn-primary' : 'btn'}
// // // //             onClick={() => setTab((current) => (current === 'docs' ? '' : 'docs'))}
// // // //             title={showDocs ? 'Back to the GST summary' : 'Summary of documents issued during the tax period'}>
// // // //             <Icon name="file" size={14} /> DOCS
// // // //           </button>
// // // //           <button type="button" className={tab === 'b2b' ? 'btn btn-primary' : 'btn'}
// // // //             onClick={() => setTab((current) => (current === 'b2b' ? '' : 'b2b'))}
// // // //             title={tab === 'b2b' ? 'Back to the GST summary' : 'B2B invoices of registered customers'}>
// // // //             <Icon name="file" size={14} /> B2B
// // // //           </button>
// // // //           <button type="button" className={tab === 'b2cl' ? 'btn btn-primary' : 'btn'}
// // // //             onClick={() => setTab((current) => (current === 'b2cl' ? '' : 'b2cl'))}
// // // //             title={tab === 'b2cl' ? 'Back to the GST summary' : 'Un-registered customer bills above 50,000'}>
// // // //             <Icon name="file" size={14} /> B2CL
// // // //           </button>
// // // //           <button type="button" className={tab === 'hsn' ? 'btn btn-primary' : 'btn'}
// // // //             onClick={() => setTab((current) => (current === 'hsn' ? '' : 'hsn'))}
// // // //             title={tab === 'hsn' ? 'Back to the GST summary' : 'HSN-wise summary (B2B / B2C)'}>
// // // //             <Icon name="file" size={14} /> HSN
// // // //           </button>
// // // //         </div>
// // // //       </div>

// // // //       <section className="card">
// // // //         <div className="card-head"><span className="card-title">GST Summary Report</span></div>
// // // //         <div className="card-body">
// // // //           {error && <div className="flash flash-err mb-3">{error}</div>}
// // // //           {/* <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
// // // //             <span className="text-[12px] text-ink">Report Type:</span>
// // // //             {TYPES.map((type) => (
// // // //               <label key={type} className="flex items-center gap-1.5 text-[12px] text-ink">
// // // //                 <input type="checkbox" checked={selectedTypes.includes(type)} onChange={() => toggleType(type)} />
// // // //                 {type}
// // // //               </label>
// // // //             ))}
// // // //           </div> */}
// // // //           <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-[1.1fr_1.1fr_1.1fr_auto]">
// // // //             <label className="block text-[13px] text-ink">
// // // //               <span className="mb-1 block">Business Location</span>
// // // //               <MultiSelect mode="single" options={locationOptions.options}
// // // //                 disabled={isLocationLocked}
// // // //                 value={isLocationLocked ? (location || locationOptions.options[0]?.value || '') : filters.location}
// // // //                 onChange={(value) => { if (!isLocationLocked) setFilters((current) => ({ ...current, location: value })); }}
// // // //                 placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
// // // //             </label>
// // // //             <label className="block text-[13px] text-ink">
// // // //               <span className="mb-1 block">Date From <b className="text-danger">*</b></span>
// // // //               <input type="date" className="f-input" value={filters.fromDate}
// // // //                 onChange={(event) => setFilters((current) => ({ ...current, fromDate: event.target.value }))} />
// // // //             </label>
// // // //             <label className="block text-[13px] text-ink">
// // // //               <span className="mb-1 block">Date To <b className="text-danger">*</b></span>
// // // //               <input type="date" className="f-input" value={filters.toDate}
// // // //                 onChange={(event) => setFilters((current) => ({ ...current, toDate: event.target.value }))} />
// // // //             </label>
// // // //             <div className="flex justify-end gap-2">
// // // //               <button type="button" className="btn" onClick={reset} disabled={loading}>
// // // //                 <Icon name="refresh" size={14} /> Reset
// // // //               </button>
// // // //               <button type="button" className="btn btn-primary" onClick={searchReport} disabled={loading}>
// // // //                 {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
// // // //               </button>
// // // //             </div>
// // // //           </div>
// // // //         </div>
// // // //       </section>

// // // //       {showDocs ? (
// // // //         <section className="card mt-3 overflow-hidden">
// // // //           <div className="card-head">
// // // //             <span className="card-title"><Icon name="file" size={15} /> Summary of documents issued during the tax period (13)</span>
// // // //             <span className="flex-1" />
// // // //             <button type="button" className="btn" onClick={exportDocs} disabled={!docRows.length || docsLoading}>
// // // //               <Icon name="file" size={14} /> Export to Excel
// // // //             </button>
// // // //             <button type="button" className="btn" onClick={docsJson} disabled={!docRows.length || docsLoading}>
// // // //               <Icon name="file" size={14} /> Download JSON
// // // //             </button>
// // // //             <button type="button" className="btn" aria-label="Refresh documents summary" onClick={loadDocs} disabled={docsLoading}>
// // // //               <Icon name="refresh" size={14} />
// // // //             </button>
// // // //           </div>
// // // //           {docsError && <div className="flash flash-err m-3">{docsError}</div>}
// // // //           <div className="overflow-x-auto">
// // // //             <table className="w-full border-collapse text-[12px]">
// // // //               <thead>
// // // //                 <tr className="bg-[#f7f9fc]">
// // // //                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">NATURE OF DOCUMENT</th>
// // // //                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">SR. NO. FROM</th>
// // // //                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">SR. NO. TO</th>
// // // //                   <th className="border-b border-line px-2.5 py-2 text-right font-semibold text-ink">TOTAL NUMBER</th>
// // // //                   <th className="border-b border-line px-2.5 py-2 text-right font-semibold text-ink">CANCELLED</th>
// // // //                 </tr>
// // // //               </thead>
// // // //               <tbody>
// // // //                 {docsLoading ? (
// // // //                   <tr><td colSpan={5} className="dt-empty">Loading documents summary...</td></tr>
// // // //                 ) : docRows.length ? docRows.map((row, index) => (
// // // //                   <tr key={row._id} className={index % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // // //                     <td className="border-b border-line px-2.5 py-2 text-left text-ink">{row.nature}</td>
// // // //                     <td className="border-b border-line px-2.5 py-2 text-left text-inkmuted">{row.fromNo}</td>
// // // //                     <td className="border-b border-line px-2.5 py-2 text-left text-inkmuted">{row.toNo}</td>
// // // //                     <td className="border-b border-line px-2.5 py-2 text-right text-inkmuted">{row.totalNumber || ''}</td>
// // // //                     <td className="border-b border-line px-2.5 py-2 text-right text-inkmuted">{row.totalNumber ? row.cancelled : ''}</td>
// // // //                   </tr>
// // // //                 )) : (
// // // //                   <tr><td colSpan={5} className="dt-empty">No documents found for the selected filters.</td></tr>
// // // //                 )}
// // // //               </tbody>
// // // //             </table>
// // // //           </div>
// // // //         </section>
// // // //       ) : tab === 'b2b' ? (
// // // //         <section className="card mt-3 overflow-hidden">
// // // //           <div className="card-head">
// // // //             <span className="card-title"><Icon name="file" size={15} /> Summary For B2B(4)</span>
// // // //             <span className="pill pill-blue">{b2bTotals.invoices || 0} invoices</span>
// // // //             <span className="flex-1" />
// // // //             <button type="button" className="btn" onClick={exportB2b} disabled={!b2bRows.length || b2bLoading}>
// // // //               <Icon name="file" size={14} /> Export to Excel
// // // //             </button>
// // // //             <button type="button" className="btn" onClick={b2bJson} disabled={!b2bRows.length || b2bLoading}>
// // // //               <Icon name="file" size={14} /> Download JSON
// // // //             </button>
// // // //             <button type="button" className="btn" aria-label="Refresh B2B summary" onClick={loadB2b} disabled={b2bLoading}>
// // // //               <Icon name="refresh" size={14} />
// // // //             </button>
// // // //           </div>
// // // //           {b2bError && <div className="flash flash-err m-3">{b2bError}</div>}
// // // //           <div className="overflow-x-auto">
// // // //             <table className="w-full border-collapse text-[12px]">
// // // //               <thead>
// // // //                 <tr className="bg-[#f7f9fc]">
// // // //                   {B2B_HEADERS.map((label, index) => (
// // // //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
// // // //                       {label}
// // // //                     </th>
// // // //                   ))}
// // // //                 </tr>
// // // //               </thead>
// // // //               <tbody>
// // // //                 {b2bLoading && !b2bRows.length ? (
// // // //                   <tr><td colSpan={B2B_HEADERS.length} className="dt-empty">Loading B2B summary...</td></tr>
// // // //                 ) : b2bRows.length ? b2bRows.map((row, rowIndex) => (
// // // //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // // //                     {b2bCells(row).map((cell, index) => (
// // // //                       <td key={B2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
// // // //                         {cell}
// // // //                       </td>
// // // //                     ))}
// // // //                   </tr>
// // // //                 )) : (
// // // //                   <tr><td colSpan={B2B_HEADERS.length} className="dt-empty">No registered-customer invoices found for the selected filters.</td></tr>
// // // //                 )}
// // // //               </tbody>
// // // //               {b2bRows.length > 0 && (
// // // //                 <tfoot>
// // // //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// // // //                     <td className="border-t border-line px-2.5 py-2">Recipients: {b2bTotals.recipients || 0}</td>
// // // //                     <td className="border-t border-line px-2.5 py-2" />
// // // //                     <td className="border-t border-line px-2.5 py-2">Invoices: {b2bTotals.invoices || 0}</td>
// // // //                     <td className="border-t border-line px-2.5 py-2" />
// // // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2bTotals.invoiceValue)}</td>
// // // //                     <td colSpan={6} className="border-t border-line px-2.5 py-2" />
// // // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2bTotals.taxableValue)}</td>
// // // //                     <td className="border-t border-line px-2.5 py-2" />
// // // //                   </tr>
// // // //                 </tfoot>
// // // //               )}
// // // //             </table>
// // // //           </div>
// // // //         </section>
// // // //       ) : tab === 'b2cl' ? (
// // // //         <section className="card mt-3 overflow-hidden">
// // // //           <div className="card-head">
// // // //             <span className="card-title"><Icon name="file" size={15} /> Summary For B2CL(5)</span>
// // // //             <span className="pill pill-blue">{b2clTotals.invoices || 0} invoices</span>
// // // //             <span className="flex-1" />
// // // //             <button type="button" className="btn" onClick={exportB2cl} disabled={!b2clRows.length || b2clLoading}>
// // // //               <Icon name="file" size={14} /> Export to Excel
// // // //             </button>
// // // //             <button type="button" className="btn" onClick={b2clJson} disabled={!b2clRows.length || b2clLoading}>
// // // //               <Icon name="file" size={14} /> Download JSON
// // // //             </button>
// // // //             <button type="button" className="btn" aria-label="Refresh B2CL summary" onClick={loadB2cl} disabled={b2clLoading}>
// // // //               <Icon name="refresh" size={14} />
// // // //             </button>
// // // //           </div>
// // // //           {b2clError && <div className="flash flash-err m-3">{b2clError}</div>}
// // // //           <div className="overflow-x-auto">
// // // //             <table className="w-full border-collapse text-[12px]">
// // // //               <thead>
// // // //                 <tr className="bg-[#f7f9fc]">
// // // //                   {B2CL_HEADERS.map((label, index) => (
// // // //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CL_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // // //                       {label}
// // // //                     </th>
// // // //                   ))}
// // // //                 </tr>
// // // //               </thead>
// // // //               <tbody>
// // // //                 {b2clLoading && !b2clRows.length ? (
// // // //                   <tr><td colSpan={B2CL_HEADERS.length} className="dt-empty">Loading B2CL summary...</td></tr>
// // // //                 ) : b2clRows.length ? b2clRows.map((row, rowIndex) => (
// // // //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // // //                     {b2clCells(row).map((cell, index) => (
// // // //                       <td key={B2CL_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CL_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // // //                         {cell}
// // // //                       </td>
// // // //                     ))}
// // // //                   </tr>
// // // //                 )) : (
// // // //                   <tr><td colSpan={B2CL_HEADERS.length} className="dt-empty">No un-registered customer bills above 50,000 for the selected filters.</td></tr>
// // // //                 )}
// // // //               </tbody>
// // // //               {b2clRows.length > 0 && (
// // // //                 <tfoot>
// // // //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// // // //                     <td className="border-t border-line px-2.5 py-2">Invoices: {b2clTotals.invoices || 0}</td>
// // // //                     <td className="border-t border-line px-2.5 py-2" />
// // // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2clTotals.invoiceValue)}</td>
// // // //                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
// // // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2clTotals.taxableValue)}</td>
// // // //                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
// // // //                   </tr>
// // // //                 </tfoot>
// // // //               )}
// // // //             </table>
// // // //           </div>
// // // //         </section>
// // // //       ) : tab === 'hsn' ? (
// // // //         <section className="card mt-3 overflow-hidden">
// // // //           <div className="card-head">
// // // //             <span className="card-title"><Icon name="file" size={15} /> Summary For HSN(12)</span>
// // // //             <span className="pill pill-blue">{hsnRows.length} rows</span>
// // // //             <span className="flex-1" />
// // // //             <button type="button" className="btn" onClick={exportHsn} disabled={!hsnRows.length || hsnLoading}>
// // // //               <Icon name="file" size={14} /> Export to Excel
// // // //             </button>
// // // //             <button type="button" className="btn" onClick={hsnJson} disabled={!hsnRows.length || hsnLoading}>
// // // //               <Icon name="file" size={14} /> Download JSON
// // // //             </button>
// // // //             <button type="button" className="btn" aria-label="Refresh HSN summary" onClick={loadHsn} disabled={hsnLoading}>
// // // //               <Icon name="refresh" size={14} />
// // // //             </button>
// // // //           </div>
// // // //           {hsnError && <div className="flash flash-err m-3">{hsnError}</div>}
// // // //           <div className="overflow-x-auto">
// // // //             <table className="w-full border-collapse text-[12px]">
// // // //               <thead>
// // // //                 <tr className="bg-[#f7f9fc]">
// // // //                   {HSN_HEADERS.map((label, index) => (
// // // //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${HSN_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // // //                       {label}
// // // //                     </th>
// // // //                   ))}
// // // //                 </tr>
// // // //               </thead>
// // // //               <tbody>
// // // //                 {hsnLoading && !hsnRows.length ? (
// // // //                   <tr><td colSpan={HSN_HEADERS.length} className="dt-empty">Loading HSN summary...</td></tr>
// // // //                 ) : hsnRows.length ? hsnRows.map((row, rowIndex) => (
// // // //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // // //                     {hsnCells(row).map((cell, index) => (
// // // //                       <td key={HSN_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${HSN_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // // //                         {cell}
// // // //                       </td>
// // // //                     ))}
// // // //                   </tr>
// // // //                 )) : (
// // // //                   <tr><td colSpan={HSN_HEADERS.length} className="dt-empty">No HSN data found for the selected filters.</td></tr>
// // // //                 )}
// // // //               </tbody>
// // // //               {hsnRows.length > 0 && (
// // // //                 <tfoot>
// // // //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// // // //                     <td className="border-t border-line px-2.5 py-2">Total</td>
// // // //                     <td className="border-t border-line px-2.5 py-2">HSN: {hsnTotals.hsnCount || 0}</td>
// // // //                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
// // // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.totalValue)}</td>
// // // //                     <td className="border-t border-line px-2.5 py-2" />
// // // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.taxableValue)}</td>
// // // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.integratedTax)}</td>
// // // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.centralTax)}</td>
// // // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.stateTax)}</td>
// // // //                     <td className="border-t border-line px-2.5 py-2" />
// // // //                   </tr>
// // // //                 </tfoot>
// // // //               )}
// // // //             </table>
// // // //           </div>
// // // //         </section>
// // // //       ) : (<>
// // // //       <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
// // // //         {[
// // // //           { key: 'records', label: 'TOTAL RECORDS', icon: 'file' },
// // // //           { key: 'subTotal', label: 'NET SALES', icon: 'cash' },
// // // //           { key: 'taxableAmount', label: 'TAXABLE AMOUNT', icon: 'ledger' },
// // // //           { key: 'igstAmount', label: 'IGST', icon: 'cash' },
// // // //           { key: 'cgstAmount', label: 'CGST', icon: 'cash' },
// // // //           { key: 'sgstAmount', label: 'SGST', icon: 'cash' },
// // // //         ].map((card) => (
// // // //           <div key={card.key} className="card flex items-center gap-3 px-3 py-2.5">
// // // //             <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e7efff] text-brand">
// // // //               <Icon name={card.icon} size={16} />
// // // //             </span>
// // // //             <div className="min-w-0">
// // // //               <div className="text-[11px] font-medium text-inkmuted">{card.label}</div>
// // // //               <div className="truncate text-[15px] font-bold text-ink">
// // // //                 {loading ? <span className="spin" /> : card.key === 'records'
// // // //                   ? Number(totals.records || 0).toLocaleString()
// // // //                   : amount(totals[card.key])}
// // // //               </div>
// // // //             </div>
// // // //           </div>
// // // //         ))}
// // // //       </div>

// // // //       <section className="card mt-3 overflow-hidden">
// // // //         <div className="card-head">
// // // //           <span className="card-title"><Icon name="grid" size={15} /> GST Summary</span>
// // // //           <span className="pill pill-blue">{filteredRows.length} records</span>
// // // //         </div>
// // // //         <div className="flex flex-wrap items-center gap-2 border-b border-line bg-[#f7f9fc] px-3 py-2.5">
// // // //           <select className="f-input !w-auto" value={perPage}
// // // //             onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}>
// // // //             {[15, 25, 50, 100].map((size) => <option key={size} value={size}>{size} / page</option>)}
// // // //           </select>
// // // //           <div className="relative">
// // // //             <button type="button" className="btn" onClick={() => setColumnsOpen((open) => !open)}>
// // // //               <Icon name="cols" size={14} /> Columns
// // // //             </button>
// // // //             {columnsOpen && (
// // // //               <div className="absolute left-0 top-full z-20 mt-1 max-h-80 min-w-48 overflow-auto rounded border border-line bg-white p-2 shadow-lg">
// // // //                 {COLUMNS.map((column) => (
// // // //                   <label key={column.key} className="flex items-center gap-2 px-2 py-1 text-[12px] text-ink">
// // // //                     <input type="checkbox" checked={!hiddenColumns.includes(column.key)}
// // // //                       onChange={() => setHiddenColumns((current) => current.includes(column.key)
// // // //                         ? current.filter((key) => key !== column.key) : [...current, column.key])} />
// // // //                     {column.label}
// // // //                   </label>
// // // //                 ))}
// // // //               </div>
// // // //             )}
// // // //           </div>
// // // //           <button type="button" className="btn" onClick={exportExcel} disabled={!rows.length}>
// // // //             <Icon name="file" size={14} /> Export to Excel
// // // //           </button>
// // // //           <button type="button" className="btn" onClick={printReport} disabled={!rows.length}>
// // // //             <Icon name="printer" size={14} /> Print
// // // //           </button>
// // // //           <span className="flex-1" />
// // // //           <label className="relative min-w-[180px] flex-1 sm:max-w-[320px]">
// // // //             <Icon name="search" size={14} className="absolute left-2.5 top-2.5 text-inkmuted" />
// // // //             <input type="search" className="f-input !pl-8" value={search}
// // // //               onChange={(event) => { setSearch(event.target.value); setPage(1); }}
// // // //               placeholder="Search" />
// // // //           </label>
// // // //           <button type="button" className="btn" aria-label="Refresh GST summary" onClick={load} disabled={loading}>
// // // //             <Icon name="refresh" size={14} />
// // // //           </button>
// // // //         </div>
// // // //         <div className="overflow-x-auto">
// // // //           <table className="w-full border-collapse text-[12px]">
// // // //             <thead>
// // // //               <tr className="bg-[#f7f9fc]">
// // // //                 {visibleColumns.map((column) => (
// // // //                   <th key={column.key} className={`border-b border-line px-2.5 py-2 font-semibold text-ink ${column.numeric ? 'text-right' : 'text-left'}`}>
// // // //                     {column.label}
// // // //                   </th>
// // // //                 ))}
// // // //               </tr>
// // // //             </thead>
// // // //             <tbody>
// // // //               {loading ? (
// // // //                 <tr><td colSpan={visibleColumns.length} className="dt-empty">Loading GST summary...</td></tr>
// // // //               ) : visibleRows.length ? visibleRows.map((row, index) => (
// // // //                 <tr key={row._id} className={index % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // // //                   {visibleColumns.map((column) => (
// // // //                     <td key={column.key} className={`border-b border-line px-2.5 py-2 text-inkmuted ${column.numeric ? 'text-right' : 'text-left'}`}>
// // // //                       {column.key === 'billDetails' || column.key === 'itemDetails'
// // // //                         ? row.records > 0 && (
// // // //                           <button type="button" className="inline-flex h-6 w-6 items-center justify-center rounded bg-sky-600 text-white hover:bg-sky-700"
// // // //                             title={column.key === 'billDetails' ? 'View bill details' : 'View item details'}
// // // //                             onClick={() => openDetails(row, column.key === 'billDetails' ? 'bill' : 'item')}>
// // // //                             <Icon name="eye" size={13} />
// // // //                           </button>
// // // //                         )
// // // //                         : column.numeric
// // // //                           ? column.key === 'records' ? row.records : amount(row[column.key])
// // // //                           : row[column.key]}
// // // //                     </td>
// // // //                   ))}
// // // //                 </tr>
// // // //               )) : (
// // // //                 <tr><td colSpan={visibleColumns.length} className="dt-empty">No GST records found for the selected filters.</td></tr>
// // // //               )}
// // // //             </tbody>
// // // //             {!loading && visibleRows.length > 0 && (
// // // //               <tfoot>
// // // //                 <tr className="bg-[#eef3fb] font-bold text-ink">
// // // //                   {visibleColumns.map((column, index) => (
// // // //                     <td key={column.key} className={`border-t border-line px-2.5 py-2 ${column.numeric ? 'text-right' : 'text-left'}`}>
// // // //                       {index === 0 ? 'Total' : column.key === 'records' ? pageTotals.records
// // // //                         : Object.prototype.hasOwnProperty.call(pageTotals, column.key) ? amount(pageTotals[column.key]) : ''}
// // // //                     </td>
// // // //                   ))}
// // // //                 </tr>
// // // //               </tfoot>
// // // //             )}
// // // //           </table>
// // // //         </div>
// // // //         <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#f7f9fc] px-3 py-2.5 text-[12px] text-inkmuted">
// // // //           <span>Showing {filteredRows.length ? (page - 1) * perPage + 1 : 0}–{Math.min(page * perPage, filteredRows.length)} of {filteredRows.length}</span>
// // // //           <div className="flex items-center gap-1.5">
// // // //             <button type="button" className="btn !px-2.5 !py-1" disabled={page <= 1 || loading}
// // // //               onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
// // // //             <span className="px-2">{page} / {pageCount}</span>
// // // //             <button type="button" className="btn !px-2.5 !py-1" disabled={page >= pageCount || loading}
// // // //               onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Next</button>
// // // //           </div>
// // // //         </div>
// // // //       </section>
// // // //       </>)}

// // // //     </>
// // // //   );
// // // // }




// // // 'use client';
// // // import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// // // import { useRouter } from 'next/navigation';
// // // import Icon from '@/components/Icon';
// // // import MultiSelect from '@/components/MultiSelect';
// // // import { useOptions } from '@/components/useOptions';
// // // import { useScope } from '@/components/ScopeContext';
// // // import { download, toXlsHtml } from '@/lib/format';

// // // const TYPES = [
// // //   'POS B2B', 'POS B2C', 'SI B2B', 'SR B2B',
// // //   'ICSI B2B', 'ICSI B2C', 'ICSR B2B', 'ICSR B2C',
// // // ];
// // // const COLUMNS = [
// // //   { key: 'type', label: 'DESCRIPTION' },
// // //   { key: 'records', label: 'NO. OF RECORDS', numeric: true },
// // //   { key: 'subTotal', label: 'SUB TOTAL (NET SALES)', numeric: true },
// // //   { key: 'taxableAmount', label: 'TAXABLE AMOUNT', numeric: true },
// // //   { key: 'igstAmount', label: 'IGST', numeric: true },
// // //   { key: 'cgstAmount', label: 'CGST', numeric: true },
// // //   { key: 'sgstAmount', label: 'SGST', numeric: true },
// // //   { key: 'billDetails', label: 'BILL DETAILS' },
// // //   { key: 'itemDetails', label: 'ITEM DETAILS' },
// // // ];

// // // function dateValue(date) {
// // //   const y = date.getFullYear();
// // //   const m = String(date.getMonth() + 1).padStart(2, '0');
// // //   const d = String(date.getDate()).padStart(2, '0');
// // //   return `${y}-${m}-${d}`;
// // // }

// // // /* Date From and Date To both open on today (user, 10-12-2026) - for the
// // //    summary and every tab (DOCS, B2B, B2CL, B2CS, CDNR, CDNUR, EXEMP, HSN);
// // //    Reset returns to today as well. */
// // // function defaultFilters() {
// // //   const today = dateValue(new Date());
// // //   return { fromDate: today, toDate: today, location: '' };
// // // }

// // // function amount(value) {
// // //   return Number(value || 0).toFixed(2);
// // // }

// // // export default function GstSummaryView() {
// // //   const router = useRouter();
// // //   const { business, location, finYear, isLocationLocked } = useScope();
// // //   const locationOptions = useOptions('companylocations');
// // //   const defaults = useMemo(() => defaultFilters(), []);
// // //   const [filters, setFilters] = useState(defaults);
// // //   const [applied, setApplied] = useState(defaults);
// // //   const [selectedTypes, setSelectedTypes] = useState(TYPES);
// // //   const [appliedTypes, setAppliedTypes] = useState(TYPES);
// // //   const [rows, setRows] = useState([]);
// // //   const [totals, setTotals] = useState({});
// // //   const [loading, setLoading] = useState(false);
// // //   const [error, setError] = useState('');
// // //   const [search, setSearch] = useState('');
// // //   const [page, setPage] = useState(1);
// // //   const [perPage, setPerPage] = useState(15);
// // //   const [hiddenColumns, setHiddenColumns] = useState([]);
// // //   const [columnsOpen, setColumnsOpen] = useState(false);
// // //   /* DOCS tab (user, 09-12-2026): GSTR-1 "docs" sheet - Summary of documents
// // //      issued during the tax period, from /api/reports/gst-summary-docs */
// // //   /* '' = GST summary, 'docs' = DOCS tab, 'b2b' = B2B tab */
// // //   /* the page opens on the DOCS tab (user, 10-12-2026) */
// // //   const [tab, setTab] = useState('docs');
// // //   const showDocs = tab === 'docs';
// // //   /* B2B tab (user, 09-12-2026): GSTR-1 "b2b" sheet - POS bills of
// // //      Registered customers only, from /api/reports/gst-summary-b2b */
// // //   const [b2bRows, setB2bRows] = useState([]);
// // //   const [b2bTotals, setB2bTotals] = useState({});
// // //   const [b2bLoading, setB2bLoading] = useState(false);
// // //   const [b2bError, setB2bError] = useState('');
// // //   /* B2CL tab (user, 09-12-2026): GSTR-1 "b2cl" sheet - POS bills of
// // //      Un-Registered customers above 50,000, from /api/reports/gst-summary-b2cl */
// // //   const [b2clRows, setB2clRows] = useState([]);
// // //   const [b2clTotals, setB2clTotals] = useState({});
// // //   const [b2clLoading, setB2clLoading] = useState(false);
// // //   const [b2clError, setB2clError] = useState('');
// // //   /* B2CS tab (user, 10-12-2026): GSTR-1 "b2cs" sheet - walk-in and
// // //      Un-Registered bills up to 50,000 by place of supply and rate,
// // //      from /api/reports/gst-summary-b2cs */
// // //   const [b2csRows, setB2csRows] = useState([]);
// // //   const [b2csTotals, setB2csTotals] = useState({});
// // //   const [b2csLoading, setB2csLoading] = useState(false);
// // //   const [b2csError, setB2csError] = useState('');
// // //   /* CDNR tab (user, 10-12-2026): GSTR-1 "cdnr" sheet - POS returns
// // //      (credit notes) of Registered customers, from /api/reports/gst-summary-cdnr */
// // //   const [cdnrRows, setCdnrRows] = useState([]);
// // //   const [cdnrTotals, setCdnrTotals] = useState({});
// // //   const [cdnrLoading, setCdnrLoading] = useState(false);
// // //   const [cdnrError, setCdnrError] = useState('');
// // //   /* CDNUR tab (user, 10-12-2026): GSTR-1 "cdnur" sheet - POS returns
// // //      (credit notes) of Un-Registered customers on B2CL bills (above 50,000),
// // //      from /api/reports/gst-summary-cdnur */
// // //   const [cdnurRows, setCdnurRows] = useState([]);
// // //   const [cdnurTotals, setCdnurTotals] = useState({});
// // //   const [cdnurLoading, setCdnurLoading] = useState(false);
// // //   const [cdnurError, setCdnurError] = useState('');
// // //   /* EXEMP tab (user, 10-12-2026): GSTR-1 "exemp" sheet - nil rated,
// // //      exempted and non-GST supplies in four fixed rows,
// // //      from /api/reports/gst-summary-exemp */
// // //   const [exempRows, setExempRows] = useState([]);
// // //   const [exempTotals, setExempTotals] = useState({});
// // //   const [exempLoading, setExempLoading] = useState(false);
// // //   const [exempError, setExempError] = useState('');
// // //   /* HSN tab (user, 09-12-2026): GSTR-1 "hsn" sheet - POS lines by
// // //      Type (B2B registered / B2C un-registered + walk-in), HSN, UQC and rate,
// // //      from /api/reports/gst-summary-hsn */
// // //   const [hsnRows, setHsnRows] = useState([]);
// // //   const [hsnTotals, setHsnTotals] = useState({});
// // //   const [hsnLoading, setHsnLoading] = useState(false);
// // //   const [hsnError, setHsnError] = useState('');
// // //   const [docRows, setDocRows] = useState([]);
// // //   const [docsLoading, setDocsLoading] = useState(false);
// // //   const [docsError, setDocsError] = useState('');

// // //   const visibleColumns = useMemo(
// // //     () => COLUMNS.filter((column) => !hiddenColumns.includes(column.key)),
// // //     [hiddenColumns]
// // //   );
// // //   const filteredRows = useMemo(() => rows.filter((row) =>
// // //     row.type.toLowerCase().includes(search.trim().toLowerCase())
// // //   ), [rows, search]);
// // //   const pageCount = Math.max(1, Math.ceil(filteredRows.length / perPage));
// // //   const visibleRows = filteredRows.slice((page - 1) * perPage, page * perPage);
// // //   const pageTotals = visibleRows.reduce((sum, row) => {
// // //     ['records', 'subTotal', 'taxableAmount', 'igstAmount', 'cgstAmount', 'sgstAmount']
// // //       .forEach((key) => { sum[key] += Number(row[key]) || 0; });
// // //     return sum;
// // //   }, { records: 0, subTotal: 0, taxableAmount: 0, igstAmount: 0, cgstAmount: 0, sgstAmount: 0 });

// // //   const load = useCallback(async () => {
// // //     if (!business) {
// // //       setRows([]);
// // //       setTotals({});
// // //       setError('Select a business in the top bar.');
// // //       return;
// // //     }
// // //     if (!applied.fromDate || !applied.toDate) {
// // //       setError('Date From and Date To are required.');
// // //       return;
// // //     }
// // //     if (!appliedTypes.length) {
// // //       setRows([]);
// // //       setTotals({});
// // //       setError('Select at least one report type.');
// // //       return;
// // //     }
// // //     const params = new URLSearchParams({
// // //       business,
// // //       location: (isLocationLocked ? location : applied.location) || '',
// // //       finYear: finYear || '',
// // //       fromDate: applied.fromDate,
// // //       toDate: applied.toDate,
// // //       types: appliedTypes.join(','),
// // //       summary: '1',
// // //     });
// // //     setLoading(true);
// // //     setError('');
// // //     try {
// // //       const response = await fetch(`/api/reports/gst-report?${params}`, { cache: 'no-store' });
// // //       const result = await response.json().catch(() => ({}));
// // //       if (!response.ok) throw new Error(result.error || 'Could not load the GST Summary Report.');
// // //       setRows(result.rows || []);
// // //       setTotals(result.totals || {});
// // //       setPage(1);
// // //     } catch (requestError) {
// // //       setRows([]);
// // //       setTotals({});
// // //       setError(requestError.message || 'Could not reach the server.');
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   }, [business, applied, appliedTypes, finYear]);

// // //   useEffect(() => { load(); }, [load]);

// // //   const loadDocs = useCallback(async () => {
// // //     if (!business || !applied.fromDate || !applied.toDate) {
// // //       setDocRows([]);
// // //       return;
// // //     }
// // //     const params = new URLSearchParams({
// // //       business,
// // //       location: (isLocationLocked ? location : applied.location) || '',
// // //       finYear: finYear || '',
// // //       fromDate: applied.fromDate,
// // //       toDate: applied.toDate,
// // //     });
// // //     setDocsLoading(true);
// // //     setDocsError('');
// // //     try {
// // //       const response = await fetch(`/api/reports/gst-summary-docs?${params}`, { cache: 'no-store' });
// // //       const result = await response.json().catch(() => ({}));
// // //       if (!response.ok) throw new Error(result.error || 'Could not load the documents summary.');
// // //       setDocRows(result.rows || []);
// // //     } catch (requestError) {
// // //       setDocRows([]);
// // //       setDocsError(requestError.message || 'Could not reach the server.');
// // //     } finally {
// // //       setDocsLoading(false);
// // //     }
// // //   }, [business, applied, finYear, isLocationLocked, location]);

// // //   useEffect(() => { if (showDocs) loadDocs(); }, [showDocs, loadDocs]);

// // //   /* keep DOCS live while it is open: new POS bills move Sr. No. To without
// // //      pressing Search - re-fetch every 30 s and whenever the tab regains focus */
// // //   useEffect(() => {
// // //     if (!showDocs) return undefined;
// // //     const timer = setInterval(loadDocs, 30000);
// // //     const onFocus = () => loadDocs();
// // //     window.addEventListener('focus', onFocus);
// // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // //   }, [showDocs, loadDocs]);

// // //   const loadB2b = useCallback(async () => {
// // //     if (!business || !applied.fromDate || !applied.toDate) {
// // //       setB2bRows([]);
// // //       setB2bTotals({});
// // //       return;
// // //     }
// // //     const params = new URLSearchParams({
// // //       business,
// // //       location: (isLocationLocked ? location : applied.location) || '',
// // //       finYear: finYear || '',
// // //       fromDate: applied.fromDate,
// // //       toDate: applied.toDate,
// // //     });
// // //     setB2bLoading(true);
// // //     setB2bError('');
// // //     try {
// // //       const response = await fetch(`/api/reports/gst-summary-b2b?${params}`, { cache: 'no-store' });
// // //       const result = await response.json().catch(() => ({}));
// // //       if (!response.ok) throw new Error(result.error || 'Could not load the B2B summary.');
// // //       setB2bRows(result.rows || []);
// // //       setB2bTotals(result.totals || {});
// // //     } catch (requestError) {
// // //       setB2bRows([]);
// // //       setB2bTotals({});
// // //       setB2bError(requestError.message || 'Could not reach the server.');
// // //     } finally {
// // //       setB2bLoading(false);
// // //     }
// // //   }, [business, applied, finYear, isLocationLocked, location]);

// // //   useEffect(() => { if (tab === 'b2b') loadB2b(); }, [tab, loadB2b]);

// // //   /* B2B stays live too: new bills appear without pressing Search */
// // //   useEffect(() => {
// // //     if (tab !== 'b2b') return undefined;
// // //     const timer = setInterval(loadB2b, 30000);
// // //     const onFocus = () => loadB2b();
// // //     window.addEventListener('focus', onFocus);
// // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // //   }, [tab, loadB2b]);

// // //   function b2bDate(value) {
// // //     if (!value) return '';
// // //     const d = new Date(value);
// // //     if (Number.isNaN(d.getTime())) return '';
// // //     return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
// // //   }

// // //   const B2B_HEADERS = [
// // //     'GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value',
// // //     'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type',
// // //     'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount',
// // //   ];
// // //   const b2bCells = (row) => [
// // //     row.gstin, row.receiverName, row.invoiceNo, b2bDate(row.invoiceDate), amount(row.invoiceValue),
// // //     row.placeOfSupply, row.reverseCharge, row.applicablePct, row.invoiceType,
// // //     row.ecommerceGstin, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// // //   ];

// // //   function exportB2b() {
// // //     download('gst-summary-b2b.xls', toXlsHtml(
// // //       'Summary For B2B(4)',
// // //       B2B_HEADERS,
// // //       b2bRows.map(b2bCells),
// // //       [4, 7, 10, 11]
// // //     ), 'application/vnd.ms-excel');
// // //   }

// // //   const loadB2cl = useCallback(async () => {
// // //     if (!business || !applied.fromDate || !applied.toDate) {
// // //       setB2clRows([]);
// // //       setB2clTotals({});
// // //       return;
// // //     }
// // //     const params = new URLSearchParams({
// // //       business,
// // //       location: (isLocationLocked ? location : applied.location) || '',
// // //       finYear: finYear || '',
// // //       fromDate: applied.fromDate,
// // //       toDate: applied.toDate,
// // //     });
// // //     setB2clLoading(true);
// // //     setB2clError('');
// // //     try {
// // //       const response = await fetch(`/api/reports/gst-summary-b2cl?${params}`, { cache: 'no-store' });
// // //       const result = await response.json().catch(() => ({}));
// // //       if (!response.ok) throw new Error(result.error || 'Could not load the B2CL summary.');
// // //       setB2clRows(result.rows || []);
// // //       setB2clTotals(result.totals || {});
// // //     } catch (requestError) {
// // //       setB2clRows([]);
// // //       setB2clTotals({});
// // //       setB2clError(requestError.message || 'Could not reach the server.');
// // //     } finally {
// // //       setB2clLoading(false);
// // //     }
// // //   }, [business, applied, finYear, isLocationLocked, location]);

// // //   useEffect(() => { if (tab === 'b2cl') loadB2cl(); }, [tab, loadB2cl]);

// // //   /* B2CL stays live too: new bills appear without pressing Search */
// // //   useEffect(() => {
// // //     if (tab !== 'b2cl') return undefined;
// // //     const timer = setInterval(loadB2cl, 30000);
// // //     const onFocus = () => loadB2cl();
// // //     window.addEventListener('focus', onFocus);
// // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // //   }, [tab, loadB2cl]);

// // //   const B2CL_HEADERS = [
// // //     'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply',
// // //     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
// // //   ];
// // //   const B2CL_NUMERIC = [2, 4, 5, 6];
// // //   const b2clCells = (row) => [
// // //     row.invoiceNo, b2bDate(row.invoiceDate), amount(row.invoiceValue), row.placeOfSupply,
// // //     row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
// // //   ];

// // //   function exportB2cl() {
// // //     download('gst-summary-b2cl.xls', toXlsHtml(
// // //       'Summary For B2CL(5)',
// // //       B2CL_HEADERS,
// // //       b2clRows.map(b2clCells),
// // //       B2CL_NUMERIC
// // //     ), 'application/vnd.ms-excel');
// // //   }

// // //   const loadB2cs = useCallback(async () => {
// // //     if (!business || !applied.fromDate || !applied.toDate) {
// // //       setB2csRows([]);
// // //       setB2csTotals({});
// // //       return;
// // //     }
// // //     const params = new URLSearchParams({
// // //       business,
// // //       location: (isLocationLocked ? location : applied.location) || '',
// // //       finYear: finYear || '',
// // //       fromDate: applied.fromDate,
// // //       toDate: applied.toDate,
// // //     });
// // //     setB2csLoading(true);
// // //     setB2csError('');
// // //     try {
// // //       const response = await fetch(`/api/reports/gst-summary-b2cs?${params}`, { cache: 'no-store' });
// // //       const result = await response.json().catch(() => ({}));
// // //       if (!response.ok) throw new Error(result.error || 'Could not load the B2CS summary.');
// // //       setB2csRows(result.rows || []);
// // //       setB2csTotals(result.totals || {});
// // //     } catch (requestError) {
// // //       setB2csRows([]);
// // //       setB2csTotals({});
// // //       setB2csError(requestError.message || 'Could not reach the server.');
// // //     } finally {
// // //       setB2csLoading(false);
// // //     }
// // //   }, [business, applied, finYear, isLocationLocked, location]);

// // //   useEffect(() => { if (tab === 'b2cs') loadB2cs(); }, [tab, loadB2cs]);

// // //   /* B2CS stays live too: new bills appear without pressing Search */
// // //   useEffect(() => {
// // //     if (tab !== 'b2cs') return undefined;
// // //     const timer = setInterval(loadB2cs, 30000);
// // //     const onFocus = () => loadB2cs();
// // //     window.addEventListener('focus', onFocus);
// // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // //   }, [tab, loadB2cs]);

// // //   const B2CS_HEADERS = [
// // //     'Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value',
// // //     'Cess Amount', 'E-Commerce GSTIN',
// // //   ];
// // //   const B2CS_NUMERIC = [3, 4];
// // //   const b2csCells = (row) => [
// // //     row.type, row.placeOfSupply, row.applicablePct, amount(row.rate), amount(row.taxableValue),
// // //     row.cessAmount, row.ecommerceGstin,
// // //   ];

// // //   function exportB2cs() {
// // //     download('gst-summary-b2cs.xls', toXlsHtml(
// // //       'Summary For B2CS(7)',
// // //       B2CS_HEADERS,
// // //       b2csRows.map(b2csCells),
// // //       B2CS_NUMERIC
// // //     ), 'application/vnd.ms-excel');
// // //   }

// // //   const loadCdnr = useCallback(async () => {
// // //     if (!business || !applied.fromDate || !applied.toDate) {
// // //       setCdnrRows([]);
// // //       setCdnrTotals({});
// // //       return;
// // //     }
// // //     const params = new URLSearchParams({
// // //       business,
// // //       location: (isLocationLocked ? location : applied.location) || '',
// // //       finYear: finYear || '',
// // //       fromDate: applied.fromDate,
// // //       toDate: applied.toDate,
// // //     });
// // //     setCdnrLoading(true);
// // //     setCdnrError('');
// // //     try {
// // //       const response = await fetch(`/api/reports/gst-summary-cdnr?${params}`, { cache: 'no-store' });
// // //       const result = await response.json().catch(() => ({}));
// // //       if (!response.ok) throw new Error(result.error || 'Could not load the CDNR summary.');
// // //       setCdnrRows(result.rows || []);
// // //       setCdnrTotals(result.totals || {});
// // //     } catch (requestError) {
// // //       setCdnrRows([]);
// // //       setCdnrTotals({});
// // //       setCdnrError(requestError.message || 'Could not reach the server.');
// // //     } finally {
// // //       setCdnrLoading(false);
// // //     }
// // //   }, [business, applied, finYear, isLocationLocked, location]);

// // //   useEffect(() => { if (tab === 'cdnr') loadCdnr(); }, [tab, loadCdnr]);

// // //   /* CDNR stays live too: new returns appear without pressing Search */
// // //   useEffect(() => {
// // //     if (tab !== 'cdnr') return undefined;
// // //     const timer = setInterval(loadCdnr, 30000);
// // //     const onFocus = () => loadCdnr();
// // //     window.addEventListener('focus', onFocus);
// // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // //   }, [tab, loadCdnr]);

// // //   const CDNR_HEADERS = [
// // //     'GSTIN/UIN of Recipient', 'Receiver Name', 'Note Number', 'Note Date', 'Note Type',
// // //     'Place Of Supply', 'Reverse Charge', 'Note Supply Type', 'Note Value',
// // //     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
// // //   ];
// // //   const CDNR_NUMERIC = [8, 10, 11];
// // //   const cdnrCells = (row) => [
// // //     row.gstin, row.receiverName, row.noteNo, b2bDate(row.noteDate), row.noteType,
// // //     row.placeOfSupply, row.reverseCharge, row.noteSupplyType, amount(row.noteValue),
// // //     row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// // //   ];

// // //   function exportCdnr() {
// // //     download('gst-summary-cdnr.xls', toXlsHtml(
// // //       'Summary For CDNR(9B)',
// // //       CDNR_HEADERS,
// // //       cdnrRows.map(cdnrCells),
// // //       CDNR_NUMERIC
// // //     ), 'application/vnd.ms-excel');
// // //   }

// // //   const loadCdnur = useCallback(async () => {
// // //     if (!business || !applied.fromDate || !applied.toDate) {
// // //       setCdnurRows([]);
// // //       setCdnurTotals({});
// // //       return;
// // //     }
// // //     const params = new URLSearchParams({
// // //       business,
// // //       location: (isLocationLocked ? location : applied.location) || '',
// // //       finYear: finYear || '',
// // //       fromDate: applied.fromDate,
// // //       toDate: applied.toDate,
// // //     });
// // //     setCdnurLoading(true);
// // //     setCdnurError('');
// // //     try {
// // //       const response = await fetch(`/api/reports/gst-summary-cdnur?${params}`, { cache: 'no-store' });
// // //       const result = await response.json().catch(() => ({}));
// // //       if (!response.ok) throw new Error(result.error || 'Could not load the CDNUR summary.');
// // //       setCdnurRows(result.rows || []);
// // //       setCdnurTotals(result.totals || {});
// // //     } catch (requestError) {
// // //       setCdnurRows([]);
// // //       setCdnurTotals({});
// // //       setCdnurError(requestError.message || 'Could not reach the server.');
// // //     } finally {
// // //       setCdnurLoading(false);
// // //     }
// // //   }, [business, applied, finYear, isLocationLocked, location]);

// // //   useEffect(() => { if (tab === 'cdnur') loadCdnur(); }, [tab, loadCdnur]);

// // //   /* CDNUR stays live too: new returns appear without pressing Search */
// // //   useEffect(() => {
// // //     if (tab !== 'cdnur') return undefined;
// // //     const timer = setInterval(loadCdnur, 30000);
// // //     const onFocus = () => loadCdnur();
// // //     window.addEventListener('focus', onFocus);
// // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // //   }, [tab, loadCdnur]);

// // //   const CDNUR_HEADERS = [
// // //     'UR Type', 'Note Number', 'Note Date', 'Note Type', 'Place Of Supply', 'Note Value',
// // //     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
// // //   ];
// // //   const CDNUR_NUMERIC = [5, 7, 8];
// // //   const cdnurCells = (row) => [
// // //     row.urType, row.noteNo, b2bDate(row.noteDate), row.noteType, row.placeOfSupply,
// // //     amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// // //   ];

// // //   function exportCdnur() {
// // //     download('gst-summary-cdnur.xls', toXlsHtml(
// // //       'Summary For CDNUR(9B)',
// // //       CDNUR_HEADERS,
// // //       cdnurRows.map(cdnurCells),
// // //       CDNUR_NUMERIC
// // //     ), 'application/vnd.ms-excel');
// // //   }

// // //   const loadExemp = useCallback(async () => {
// // //     if (!business || !applied.fromDate || !applied.toDate) {
// // //       setExempRows([]);
// // //       setExempTotals({});
// // //       return;
// // //     }
// // //     const params = new URLSearchParams({
// // //       business,
// // //       location: (isLocationLocked ? location : applied.location) || '',
// // //       finYear: finYear || '',
// // //       fromDate: applied.fromDate,
// // //       toDate: applied.toDate,
// // //     });
// // //     setExempLoading(true);
// // //     setExempError('');
// // //     try {
// // //       const response = await fetch(`/api/reports/gst-summary-exemp?${params}`, { cache: 'no-store' });
// // //       const result = await response.json().catch(() => ({}));
// // //       if (!response.ok) throw new Error(result.error || 'Could not load the EXEMP summary.');
// // //       setExempRows(result.rows || []);
// // //       setExempTotals(result.totals || {});
// // //     } catch (requestError) {
// // //       setExempRows([]);
// // //       setExempTotals({});
// // //       setExempError(requestError.message || 'Could not reach the server.');
// // //     } finally {
// // //       setExempLoading(false);
// // //     }
// // //   }, [business, applied, finYear, isLocationLocked, location]);

// // //   useEffect(() => { if (tab === 'exemp') loadExemp(); }, [tab, loadExemp]);

// // //   /* EXEMP stays live too: new bills appear without pressing Search */
// // //   useEffect(() => {
// // //     if (tab !== 'exemp') return undefined;
// // //     const timer = setInterval(loadExemp, 30000);
// // //     const onFocus = () => loadExemp();
// // //     window.addEventListener('focus', onFocus);
// // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // //   }, [tab, loadExemp]);

// // //   const EXEMP_HEADERS = [
// // //     'Description', 'Nil Rated Supplies', 'Exempted (other than nil rated/non GST supply )', 'Non-GST supplies',
// // //   ];
// // //   const EXEMP_NUMERIC = [1, 2, 3];
// // //   const exempCells = (row) => [
// // //     row.description, amount(row.nilRated), amount(row.exempted), amount(row.nonGst),
// // //   ];
// // //   const EXEMP_TITLE = 'Summary For Nil rated, exempted and non GST outward supplies (8)';

// // //   function exportExemp() {
// // //     download('gst-summary-exemp.xls', toXlsHtml(
// // //       EXEMP_TITLE,
// // //       EXEMP_HEADERS,
// // //       exempRows.map(exempCells),
// // //       EXEMP_NUMERIC
// // //     ), 'application/vnd.ms-excel');
// // //   }

// // //   const loadHsn = useCallback(async () => {
// // //     if (!business || !applied.fromDate || !applied.toDate) {
// // //       setHsnRows([]);
// // //       setHsnTotals({});
// // //       return;
// // //     }
// // //     const params = new URLSearchParams({
// // //       business,
// // //       location: (isLocationLocked ? location : applied.location) || '',
// // //       finYear: finYear || '',
// // //       fromDate: applied.fromDate,
// // //       toDate: applied.toDate,
// // //     });
// // //     setHsnLoading(true);
// // //     setHsnError('');
// // //     try {
// // //       const response = await fetch(`/api/reports/gst-summary-hsn?${params}`, { cache: 'no-store' });
// // //       const result = await response.json().catch(() => ({}));
// // //       if (!response.ok) throw new Error(result.error || 'Could not load the HSN summary.');
// // //       setHsnRows(result.rows || []);
// // //       setHsnTotals(result.totals || {});
// // //     } catch (requestError) {
// // //       setHsnRows([]);
// // //       setHsnTotals({});
// // //       setHsnError(requestError.message || 'Could not reach the server.');
// // //     } finally {
// // //       setHsnLoading(false);
// // //     }
// // //   }, [business, applied, finYear, isLocationLocked, location]);

// // //   useEffect(() => { if (tab === 'hsn') loadHsn(); }, [tab, loadHsn]);

// // //   /* HSN stays live too: new bills appear without pressing Search */
// // //   useEffect(() => {
// // //     if (tab !== 'hsn') return undefined;
// // //     const timer = setInterval(loadHsn, 30000);
// // //     const onFocus = () => loadHsn();
// // //     window.addEventListener('focus', onFocus);
// // //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// // //   }, [tab, loadHsn]);

// // //   const HSN_HEADERS = [
// // //     'Type', 'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate',
// // //     'Taxable Value', 'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
// // //   ];
// // //   const HSN_NUMERIC = [4, 5, 6, 7, 8, 9, 10];
// // //   const hsnCells = (row) => [
// // //     row.type, row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue),
// // //     amount(row.rate), amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax),
// // //     amount(row.stateTax), row.cessAmount,
// // //   ];

// // //   function exportHsn() {
// // //     download('gst-summary-hsn.xls', toXlsHtml(
// // //       'Summary For HSN(12)',
// // //       HSN_HEADERS,
// // //       hsnRows.map(hsnCells),
// // //       HSN_NUMERIC
// // //     ), 'application/vnd.ms-excel');
// // //   }

// // //   /* JSON download for the DOCS / B2B / B2CL / HSN tabs (user, 09-12-2026):
// // //      the rows exactly as shown, keyed by column name; numeric columns stay
// // //      numbers, blank cells stay "". */
// // //   function downloadJson(fileName, title, headers, numericIndexes, cellRows) {
// // //     const rowsOut = cellRows.map((cells) => Object.fromEntries(headers.map((header, index) => {
// // //       const value = cells[index];
// // //       const isNumber = numericIndexes.includes(index) && value !== '' && value !== null && value !== undefined
// // //         && Number.isFinite(Number(value));
// // //       return [header, isNumber ? Number(value) : (value ?? '')];
// // //     })));
// // //     const payload = {
// // //       report: title,
// // //       fromDate: applied.fromDate,
// // //       toDate: applied.toDate,
// // //       generatedAt: new Date().toISOString(),
// // //       count: rowsOut.length,
// // //       rows: rowsOut,
// // //     };
// // //     download(fileName, JSON.stringify(payload, null, 2), 'application/json');
// // //   }

// // //   const DOCS_HEADERS = ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'];
// // //   const docsJson = () => downloadJson('gst-summary-docs.json',
// // //     'Summary of documents issued during the tax period (13)', DOCS_HEADERS, [3, 4],
// // //     docRows.map((row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled]));
// // //   const b2bJson = () => downloadJson('gst-summary-b2b.json', 'Summary For B2B(4)',
// // //     B2B_HEADERS, [4, 7, 10, 11], b2bRows.map(b2bCells));
// // //   const b2clJson = () => downloadJson('gst-summary-b2cl.json', 'Summary For B2CL(5)',
// // //     B2CL_HEADERS, B2CL_NUMERIC, b2clRows.map(b2clCells));
// // //   const b2csJson = () => downloadJson('gst-summary-b2cs.json', 'Summary For B2CS(7)',
// // //     B2CS_HEADERS, B2CS_NUMERIC, b2csRows.map(b2csCells));
// // //   const cdnrJson = () => downloadJson('gst-summary-cdnr.json', 'Summary For CDNR(9B)',
// // //     CDNR_HEADERS, CDNR_NUMERIC, cdnrRows.map(cdnrCells));
// // //   const cdnurJson = () => downloadJson('gst-summary-cdnur.json', 'Summary For CDNUR(9B)',
// // //     CDNUR_HEADERS, CDNUR_NUMERIC, cdnurRows.map(cdnurCells));
// // //   const exempJson = () => downloadJson('gst-summary-exemp.json', EXEMP_TITLE,
// // //     EXEMP_HEADERS, EXEMP_NUMERIC, exempRows.map(exempCells));
// // //   const hsnJson = () => downloadJson('gst-summary-hsn.json', 'Summary For HSN(12)',
// // //     HSN_HEADERS, HSN_NUMERIC, hsnRows.map(hsnCells));

// // //   function exportDocs() {
// // //     download('gst-summary-docs.xls', toXlsHtml(
// // //       'Summary of documents issued during the tax period (13)',
// // //       ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'],
// // //       docRows.map((row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled]),
// // //       [3, 4]
// // //     ), 'application/vnd.ms-excel');
// // //   }

// // //   function searchReport() {
// // //     if (!filters.fromDate || !filters.toDate) {
// // //       setError('Date From and Date To are required.');
// // //       return;
// // //     }
// // //     if (!selectedTypes.length) {
// // //       setError('Select at least one report type.');
// // //       return;
// // //     }
// // //     setApplied({ ...filters });
// // //     setAppliedTypes([...selectedTypes]);
// // //   }

// // //   function reset() {
// // //     const next = defaultFilters();
// // //     setFilters(next);
// // //     setApplied(next);
// // //     setSelectedTypes(TYPES);
// // //     setAppliedTypes(TYPES);
// // //     setSearch('');
// // //     setPage(1);
// // //     setError('');
// // //   }

// // //   function toggleType(type) {
// // //     setSelectedTypes((current) => current.includes(type)
// // //       ? current.filter((entry) => entry !== type)
// // //       : [...current, type]);
// // //   }

// // //   function exportExcel() {
// // //     const exportColumns = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
// // //     const data = filteredRows.map((row) => exportColumns.map((column) =>
// // //       column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key] ?? ''
// // //     ));
// // //     download('gst-summary-report.xls', toXlsHtml(
// // //       'GST Summary Report',
// // //       exportColumns.map((column) => column.label),
// // //       data,
// // //       exportColumns.flatMap((column, index) => column.numeric ? [index] : [])
// // //     ), 'application/vnd.ms-excel');
// // //   }

// // //   function printReport() {
// // //     const printWindow = window.open('', '_blank');
// // //     if (!printWindow) {
// // //       setError('The browser blocked the print window. Allow pop-ups for this site, then press Print again.');
// // //       return;
// // //     }
// // //     const headers = visibleColumns.filter((column) => !['billDetails', 'itemDetails'].includes(column.key));
// // //     const escape = (value) => String(value ?? '').replace(/[&<>"]/g, (char) => ({
// // //       '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
// // //     }[char]));
// // //     const body = filteredRows.map((row) => `<tr>${headers.map((column) =>
// // //       `<td>${escape(column.numeric && column.key !== 'records' ? amount(row[column.key]) : row[column.key])}</td>`
// // //     ).join('')}</tr>`).join('');
// // //     printWindow.document.write(`<html><head><title>GST Summary Report</title><style>
// // //       body{font-family:Arial,sans-serif;padding:20px}table{border-collapse:collapse;width:100%;font-size:12px}
// // //       th,td{border:1px solid #ccc;padding:6px;text-align:right}th:first-child,td:first-child{text-align:left}
// // //       th{background:#f1f4f9}h2{font-size:18px}
// // //       </style></head><body><h2>GST Summary Report</h2><table><thead><tr>${headers.map((column) =>
// // //       `<th>${escape(column.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></body></html>`);
// // //     printWindow.document.close();
// // //     printWindow.focus();
// // //     printWindow.print();
// // //   }

// // //   function openDetails(row, kind) {
// // //     const params = new URLSearchParams({
// // //       business: business || '',
// // //       location: applied.location || '',
// // //       finYear: finYear || '',
// // //       fromDate: applied.fromDate,
// // //       toDate: applied.toDate,
// // //     });
// // //     const route = kind === 'bill' ? 'billdetail' : 'itemdetail';
// // //     router.push(`/admin/reports/gst-summary/${route}/${encodeURIComponent(row.type)}?${params}`);
// // //   }

// // //   return (
// // //     <>
// // //       <div className="mb-3 flex flex-wrap items-start gap-4">
// // //         <div>
// // //           <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
// // //             <Icon name="file" size={18} /> GST Summary Report
// // //           </h2>
// // //           <p className="text-[13px] text-inkmuted">GST-wise net sales, taxable value and the IGST / CGST / SGST split, per source.</p>
// // //         </div>
// // //         <div className="flex gap-2">
// // //           <button type="button" className={showDocs ? 'btn btn-primary' : 'btn'}
// // //             onClick={() => setTab((current) => (current === 'docs' ? '' : 'docs'))}
// // //             title={showDocs ? 'Back to the GST summary' : 'Summary of documents issued during the tax period'}>
// // //             <Icon name="file" size={14} /> DOCS
// // //           </button>
// // //           <button type="button" className={tab === 'b2b' ? 'btn btn-primary' : 'btn'}
// // //             onClick={() => setTab((current) => (current === 'b2b' ? '' : 'b2b'))}
// // //             title={tab === 'b2b' ? 'Back to the GST summary' : 'B2B invoices of registered customers'}>
// // //             <Icon name="file" size={14} /> B2B
// // //           </button>
// // //           <button type="button" className={tab === 'b2cl' ? 'btn btn-primary' : 'btn'}
// // //             onClick={() => setTab((current) => (current === 'b2cl' ? '' : 'b2cl'))}
// // //             title={tab === 'b2cl' ? 'Back to the GST summary' : 'Un-registered customer bills above 50,000'}>
// // //             <Icon name="file" size={14} /> B2CL
// // //           </button>
// // //           <button type="button" className={tab === 'b2cs' ? 'btn btn-primary' : 'btn'}
// // //             onClick={() => setTab((current) => (current === 'b2cs' ? '' : 'b2cs'))}
// // //             title={tab === 'b2cs' ? 'Back to the GST summary' : 'Walk-in and un-registered bills up to 50,000'}>
// // //             <Icon name="file" size={14} /> B2CS
// // //           </button>
// // //           <button type="button" className={tab === 'cdnr' ? 'btn btn-primary' : 'btn'}
// // //             onClick={() => setTab((current) => (current === 'cdnr' ? '' : 'cdnr'))}
// // //             title={tab === 'cdnr' ? 'Back to the GST summary' : 'Credit notes (returns) of registered customers'}>
// // //             <Icon name="file" size={14} /> CDNR
// // //           </button>
// // //           <button type="button" className={tab === 'cdnur' ? 'btn btn-primary' : 'btn'}
// // //             onClick={() => setTab((current) => (current === 'cdnur' ? '' : 'cdnur'))}
// // //             title={tab === 'cdnur' ? 'Back to the GST summary' : 'Credit notes (returns) of un-registered customers on bills above 50,000'}>
// // //             <Icon name="file" size={14} /> CDNUR
// // //           </button> 
// // //           {/* <button type="button" className={tab === 'exemp' ? 'btn btn-primary' : 'btn'}
// // //             onClick={() => setTab((current) => (current === 'exemp' ? '' : 'exemp'))}
// // //             title={tab === 'exemp' ? 'Back to the GST summary' : 'Nil rated, exempted and non-GST supplies'}>
// // //             <Icon name="file" size={14} /> EXEMP
// // //           </button> */}
// // //           <button type="button" className={tab === 'hsn' ? 'btn btn-primary' : 'btn'}
// // //             onClick={() => setTab((current) => (current === 'hsn' ? '' : 'hsn'))}
// // //             title={tab === 'hsn' ? 'Back to the GST summary' : 'HSN-wise summary (B2B / B2C)'}>
// // //             <Icon name="file" size={14} /> HSN
// // //           </button>
// // //         </div>
// // //       </div>

// // //       <section className="card">
// // //         <div className="card-head"><span className="card-title">GST Summary Report</span></div>
// // //         <div className="card-body">
// // //           {error && <div className="flash flash-err mb-3">{error}</div>}
// // //           {/* <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
// // //             <span className="text-[12px] text-ink">Report Type:</span>
// // //             {TYPES.map((type) => (
// // //               <label key={type} className="flex items-center gap-1.5 text-[12px] text-ink">
// // //                 <input type="checkbox" checked={selectedTypes.includes(type)} onChange={() => toggleType(type)} />
// // //                 {type}
// // //               </label>
// // //             ))}
// // //           </div> */}
// // //           <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-[1.1fr_1.1fr_1.1fr_auto]">
// // //             <label className="block text-[13px] text-ink">
// // //               <span className="mb-1 block">Business Location</span>
// // //               <MultiSelect mode="single" options={locationOptions.options}
// // //                 disabled={isLocationLocked}
// // //                 value={isLocationLocked ? (location || locationOptions.options[0]?.value || '') : filters.location}
// // //                 onChange={(value) => { if (!isLocationLocked) setFilters((current) => ({ ...current, location: value })); }}
// // //                 placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
// // //             </label>
// // //             <label className="block text-[13px] text-ink">
// // //               <span className="mb-1 block">Date From <b className="text-danger">*</b></span>
// // //               <input type="date" className="f-input" value={filters.fromDate}
// // //                 onChange={(event) => setFilters((current) => ({ ...current, fromDate: event.target.value }))} />
// // //             </label>
// // //             <label className="block text-[13px] text-ink">
// // //               <span className="mb-1 block">Date To <b className="text-danger">*</b></span>
// // //               <input type="date" className="f-input" value={filters.toDate}
// // //                 onChange={(event) => setFilters((current) => ({ ...current, toDate: event.target.value }))} />
// // //             </label>
// // //             <div className="flex justify-end gap-2">
// // //               <button type="button" className="btn" onClick={reset} disabled={loading}>
// // //                 <Icon name="refresh" size={14} /> Reset
// // //               </button>
// // //               <button type="button" className="btn btn-primary" onClick={searchReport} disabled={loading}>
// // //                 {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
// // //               </button>
// // //             </div>
// // //           </div>
// // //         </div>
// // //       </section>

// // //       {showDocs ? (
// // //         <section className="card mt-3 overflow-hidden">
// // //           <div className="card-head">
// // //             <span className="card-title"><Icon name="file" size={15} /> Summary of documents issued during the tax period</span>
// // //             <span className="flex-1" />
// // //             <button type="button" className="btn" onClick={exportDocs} disabled={!docRows.length || docsLoading}>
// // //               <Icon name="file" size={14} /> Export to Excel
// // //             </button>
// // //             <button type="button" className="btn" onClick={docsJson} disabled={!docRows.length || docsLoading}>
// // //               <Icon name="file" size={14} /> Download JSON
// // //             </button>
// // //             <button type="button" className="btn" aria-label="Refresh documents summary" onClick={loadDocs} disabled={docsLoading}>
// // //               <Icon name="refresh" size={14} />
// // //             </button>
// // //           </div>
// // //           {docsError && <div className="flash flash-err m-3">{docsError}</div>}
// // //           <div className="overflow-x-auto">
// // //             <table className="w-full border-collapse text-[12px]">
// // //               <thead>
// // //                 <tr className="bg-[#f7f9fc]">
// // //                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">NATURE OF DOCUMENT</th>
// // //                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">SR. NO. FROM</th>
// // //                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">SR. NO. TO</th>
// // //                   <th className="border-b border-line px-2.5 py-2 text-right font-semibold text-ink">TOTAL NUMBER</th>
// // //                   <th className="border-b border-line px-2.5 py-2 text-right font-semibold text-ink">CANCELLED</th>
// // //                 </tr>
// // //               </thead>
// // //               <tbody>
// // //                 {docsLoading ? (
// // //                   <tr><td colSpan={5} className="dt-empty">Loading documents summary...</td></tr>
// // //                 ) : docRows.length ? docRows.map((row, index) => (
// // //                   <tr key={row._id} className={index % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // //                     <td className="border-b border-line px-2.5 py-2 text-left text-ink">{row.nature}</td>
// // //                     <td className="border-b border-line px-2.5 py-2 text-left text-inkmuted">{row.fromNo}</td>
// // //                     <td className="border-b border-line px-2.5 py-2 text-left text-inkmuted">{row.toNo}</td>
// // //                     <td className="border-b border-line px-2.5 py-2 text-right text-inkmuted">{row.totalNumber || ''}</td>
// // //                     <td className="border-b border-line px-2.5 py-2 text-right text-inkmuted">{row.totalNumber ? row.cancelled : ''}</td>
// // //                   </tr>
// // //                 )) : (
// // //                   <tr><td colSpan={5} className="dt-empty">No documents found for the selected filters.</td></tr>
// // //                 )}
// // //               </tbody>
// // //             </table>
// // //           </div>
// // //         </section>
// // //       ) : tab === 'b2b' ? (
// // //         <section className="card mt-3 overflow-hidden">
// // //           <div className="card-head">
// // //             <span className="card-title"><Icon name="file" size={15} /> Summary For B2B</span>
// // //             <span className="pill pill-blue">{b2bTotals.invoices || 0} invoices</span>
// // //             <span className="flex-1" />
// // //             <button type="button" className="btn" onClick={exportB2b} disabled={!b2bRows.length || b2bLoading}>
// // //               <Icon name="file" size={14} /> Export to Excel
// // //             </button>
// // //             <button type="button" className="btn" onClick={b2bJson} disabled={!b2bRows.length || b2bLoading}>
// // //               <Icon name="file" size={14} /> Download JSON
// // //             </button>
// // //             <button type="button" className="btn" aria-label="Refresh B2B summary" onClick={loadB2b} disabled={b2bLoading}>
// // //               <Icon name="refresh" size={14} />
// // //             </button>
// // //           </div>
// // //           {b2bError && <div className="flash flash-err m-3">{b2bError}</div>}
// // //           <div className="overflow-x-auto">
// // //             <table className="w-full border-collapse text-[12px]">
// // //               <thead>
// // //                 <tr className="bg-[#f7f9fc]">
// // //                   {B2B_HEADERS.map((label, index) => (
// // //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
// // //                       {label}
// // //                     </th>
// // //                   ))}
// // //                 </tr>
// // //               </thead>
// // //               <tbody>
// // //                 {b2bLoading && !b2bRows.length ? (
// // //                   <tr><td colSpan={B2B_HEADERS.length} className="dt-empty">Loading B2B summary...</td></tr>
// // //                 ) : b2bRows.length ? b2bRows.map((row, rowIndex) => (
// // //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // //                     {b2bCells(row).map((cell, index) => (
// // //                       <td key={B2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
// // //                         {cell}
// // //                       </td>
// // //                     ))}
// // //                   </tr>
// // //                 )) : (
// // //                   <tr><td colSpan={B2B_HEADERS.length} className="dt-empty">No registered-customer invoices found for the selected filters.</td></tr>
// // //                 )}
// // //               </tbody>
// // //               {b2bRows.length > 0 && (
// // //                 <tfoot>
// // //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// // //                     <td className="border-t border-line px-2.5 py-2">Recipients: {b2bTotals.recipients || 0}</td>
// // //                     <td className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2">Invoices: {b2bTotals.invoices || 0}</td>
// // //                     <td className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2bTotals.invoiceValue)}</td>
// // //                     <td colSpan={6} className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2bTotals.taxableValue)}</td>
// // //                     <td className="border-t border-line px-2.5 py-2" />
// // //                   </tr>
// // //                 </tfoot>
// // //               )}
// // //             </table>
// // //           </div>
// // //         </section>
// // //       ) : tab === 'b2cl' ? (
// // //         <section className="card mt-3 overflow-hidden">
// // //           <div className="card-head">
// // //             <span className="card-title"><Icon name="file" size={15} /> Summary For B2CL</span>
// // //             <span className="pill pill-blue">{b2clTotals.invoices || 0} invoices</span>
// // //             <span className="flex-1" />
// // //             <button type="button" className="btn" onClick={exportB2cl} disabled={!b2clRows.length || b2clLoading}>
// // //               <Icon name="file" size={14} /> Export to Excel
// // //             </button>
// // //             <button type="button" className="btn" onClick={b2clJson} disabled={!b2clRows.length || b2clLoading}>
// // //               <Icon name="file" size={14} /> Download JSON
// // //             </button>
// // //             <button type="button" className="btn" aria-label="Refresh B2CL summary" onClick={loadB2cl} disabled={b2clLoading}>
// // //               <Icon name="refresh" size={14} />
// // //             </button>
// // //           </div>
// // //           {b2clError && <div className="flash flash-err m-3">{b2clError}</div>}
// // //           <div className="overflow-x-auto">
// // //             <table className="w-full border-collapse text-[12px]">
// // //               <thead>
// // //                 <tr className="bg-[#f7f9fc]">
// // //                   {B2CL_HEADERS.map((label, index) => (
// // //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CL_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                       {label}
// // //                     </th>
// // //                   ))}
// // //                 </tr>
// // //               </thead>
// // //               <tbody>
// // //                 {b2clLoading && !b2clRows.length ? (
// // //                   <tr><td colSpan={B2CL_HEADERS.length} className="dt-empty">Loading B2CL summary...</td></tr>
// // //                 ) : b2clRows.length ? b2clRows.map((row, rowIndex) => (
// // //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // //                     {b2clCells(row).map((cell, index) => (
// // //                       <td key={B2CL_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CL_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                         {cell}
// // //                       </td>
// // //                     ))}
// // //                   </tr>
// // //                 )) : (
// // //                   <tr><td colSpan={B2CL_HEADERS.length} className="dt-empty">No un-registered customer bills above 50,000 for the selected filters.</td></tr>
// // //                 )}
// // //               </tbody>
// // //               {b2clRows.length > 0 && (
// // //                 <tfoot>
// // //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// // //                     <td className="border-t border-line px-2.5 py-2">Invoices: {b2clTotals.invoices || 0}</td>
// // //                     <td className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2clTotals.invoiceValue)}</td>
// // //                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2clTotals.taxableValue)}</td>
// // //                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
// // //                   </tr>
// // //                 </tfoot>
// // //               )}
// // //             </table>
// // //           </div>
// // //         </section>
// // //       ) : tab === 'b2cs' ? (
// // //         <section className="card mt-3 overflow-hidden">
// // //           <div className="card-head">
// // //             <span className="card-title"><Icon name="file" size={15} /> Summary For B2CS</span>
// // //             <span className="pill pill-blue">{b2csTotals.bills || 0} bills</span>
// // //             <span className="flex-1" />
// // //             <button type="button" className="btn" onClick={exportB2cs} disabled={!b2csRows.length || b2csLoading}>
// // //               <Icon name="file" size={14} /> Export to Excel
// // //             </button>
// // //             <button type="button" className="btn" onClick={b2csJson} disabled={!b2csRows.length || b2csLoading}>
// // //               <Icon name="file" size={14} /> Download JSON
// // //             </button>
// // //             <button type="button" className="btn" aria-label="Refresh B2CS summary" onClick={loadB2cs} disabled={b2csLoading}>
// // //               <Icon name="refresh" size={14} />
// // //             </button>
// // //           </div>
// // //           {b2csError && <div className="flash flash-err m-3">{b2csError}</div>}
// // //           <div className="overflow-x-auto">
// // //             <table className="w-full border-collapse text-[12px]">
// // //               <thead>
// // //                 <tr className="bg-[#f7f9fc]">
// // //                   {B2CS_HEADERS.map((label, index) => (
// // //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CS_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                       {label}
// // //                     </th>
// // //                   ))}
// // //                 </tr>
// // //               </thead>
// // //               <tbody>
// // //                 {b2csLoading && !b2csRows.length ? (
// // //                   <tr><td colSpan={B2CS_HEADERS.length} className="dt-empty">Loading B2CS summary...</td></tr>
// // //                 ) : b2csRows.length ? b2csRows.map((row, rowIndex) => (
// // //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // //                     {b2csCells(row).map((cell, index) => (
// // //                       <td key={B2CS_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CS_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                         {cell}
// // //                       </td>
// // //                     ))}
// // //                   </tr>
// // //                 )) : (
// // //                   <tr><td colSpan={B2CS_HEADERS.length} className="dt-empty">No walk-in or un-registered bills up to 50,000 for the selected filters.</td></tr>
// // //                 )}
// // //               </tbody>
// // //               {b2csRows.length > 0 && (
// // //                 <tfoot>
// // //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// // //                     <td className="border-t border-line px-2.5 py-2">Total</td>
// // //                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2csTotals.taxableValue)}</td>
// // //                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
// // //                   </tr>
// // //                 </tfoot>
// // //               )}
// // //             </table>
// // //           </div>
// // //         </section>
// // //       ) : tab === 'cdnr' ? (
// // //         <section className="card mt-3 overflow-hidden">
// // //           <div className="card-head">
// // //             <span className="card-title"><Icon name="file" size={15} /> Summary For CDNR</span>
// // //             <span className="pill pill-blue">{cdnrTotals.notes || 0} notes</span>
// // //             <span className="flex-1" />
// // //             <button type="button" className="btn" onClick={exportCdnr} disabled={!cdnrRows.length || cdnrLoading}>
// // //               <Icon name="file" size={14} /> Export to Excel
// // //             </button>
// // //             <button type="button" className="btn" onClick={cdnrJson} disabled={!cdnrRows.length || cdnrLoading}>
// // //               <Icon name="file" size={14} /> Download JSON
// // //             </button>
// // //             <button type="button" className="btn" aria-label="Refresh CDNR summary" onClick={loadCdnr} disabled={cdnrLoading}>
// // //               <Icon name="refresh" size={14} />
// // //             </button>
// // //           </div>
// // //           {cdnrError && <div className="flash flash-err m-3">{cdnrError}</div>}
// // //           <div className="overflow-x-auto">
// // //             <table className="w-full border-collapse text-[12px]">
// // //               <thead>
// // //                 <tr className="bg-[#f7f9fc]">
// // //                   {CDNR_HEADERS.map((label, index) => (
// // //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                       {label}
// // //                     </th>
// // //                   ))}
// // //                 </tr>
// // //               </thead>
// // //               <tbody>
// // //                 {cdnrLoading && !cdnrRows.length ? (
// // //                   <tr><td colSpan={CDNR_HEADERS.length} className="dt-empty">Loading CDNR summary...</td></tr>
// // //                 ) : cdnrRows.length ? cdnrRows.map((row, rowIndex) => (
// // //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // //                     {cdnrCells(row).map((cell, index) => (
// // //                       <td key={CDNR_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                         {cell}
// // //                       </td>
// // //                     ))}
// // //                   </tr>
// // //                 )) : (
// // //                   <tr><td colSpan={CDNR_HEADERS.length} className="dt-empty">No credit notes of registered customers for the selected filters.</td></tr>
// // //                 )}
// // //               </tbody>
// // //               {cdnrRows.length > 0 && (
// // //                 <tfoot>
// // //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// // //                     <td className="border-t border-line px-2.5 py-2">Recipients: {cdnrTotals.recipients || 0}</td>
// // //                     <td className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2">Notes: {cdnrTotals.notes || 0}</td>
// // //                     <td colSpan={5} className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnrTotals.noteValue)}</td>
// // //                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnrTotals.taxableValue)}</td>
// // //                     <td className="border-t border-line px-2.5 py-2" />
// // //                   </tr>
// // //                 </tfoot>
// // //               )}
// // //             </table>
// // //           </div>
// // //         </section>
// // //       ) : tab === 'cdnur' ? (
// // //         <section className="card mt-3 overflow-hidden">
// // //           <div className="card-head">
// // //             <span className="card-title"><Icon name="file" size={15} /> Summary For CDNUR</span>
// // //             <span className="pill pill-blue">{cdnurTotals.notes || 0} notes</span>
// // //             <span className="flex-1" />
// // //             <button type="button" className="btn" onClick={exportCdnur} disabled={!cdnurRows.length || cdnurLoading}>
// // //               <Icon name="file" size={14} /> Export to Excel
// // //             </button>
// // //             <button type="button" className="btn" onClick={cdnurJson} disabled={!cdnurRows.length || cdnurLoading}>
// // //               <Icon name="file" size={14} /> Download JSON
// // //             </button>
// // //             <button type="button" className="btn" aria-label="Refresh CDNUR summary" onClick={loadCdnur} disabled={cdnurLoading}>
// // //               <Icon name="refresh" size={14} />
// // //             </button>
// // //           </div>
// // //           {cdnurError && <div className="flash flash-err m-3">{cdnurError}</div>}
// // //           <div className="overflow-x-auto">
// // //             <table className="w-full border-collapse text-[12px]">
// // //               <thead>
// // //                 <tr className="bg-[#f7f9fc]">
// // //                   {CDNUR_HEADERS.map((label, index) => (
// // //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNUR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                       {label}
// // //                     </th>
// // //                   ))}
// // //                 </tr>
// // //               </thead>
// // //               <tbody>
// // //                 {cdnurLoading && !cdnurRows.length ? (
// // //                   <tr><td colSpan={CDNUR_HEADERS.length} className="dt-empty">Loading CDNUR summary...</td></tr>
// // //                 ) : cdnurRows.length ? cdnurRows.map((row, rowIndex) => (
// // //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // //                     {cdnurCells(row).map((cell, index) => (
// // //                       <td key={CDNUR_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNUR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                         {cell}
// // //                       </td>
// // //                     ))}
// // //                   </tr>
// // //                 )) : (
// // //                   <tr><td colSpan={CDNUR_HEADERS.length} className="dt-empty">No credit notes of un-registered customers on bills above 50,000 for the selected filters.</td></tr>
// // //                 )}
// // //               </tbody>
// // //               {cdnurRows.length > 0 && (
// // //                 <tfoot>
// // //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// // //                     <td className="border-t border-line px-2.5 py-2">Total</td>
// // //                     <td className="border-t border-line px-2.5 py-2">Notes: {cdnurTotals.notes || 0}</td>
// // //                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnurTotals.noteValue)}</td>
// // //                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnurTotals.taxableValue)}</td>
// // //                     <td className="border-t border-line px-2.5 py-2" />
// // //                   </tr>
// // //                 </tfoot>
// // //               )}
// // //             </table>
// // //           </div>
// // //         </section>
// // //       ) : tab === 'exemp' ? (
// // //         <section className="card mt-3 overflow-hidden">
// // //           <div className="card-head">
// // //             <span className="card-title"><Icon name="file" size={15} /> {EXEMP_TITLE}</span>
// // //             <span className="flex-1" />
// // //             <button type="button" className="btn" onClick={exportExemp} disabled={!exempRows.length || exempLoading}>
// // //               <Icon name="file" size={14} /> Export to Excel
// // //             </button>
// // //             <button type="button" className="btn" onClick={exempJson} disabled={!exempRows.length || exempLoading}>
// // //               <Icon name="file" size={14} /> Download JSON
// // //             </button>
// // //             <button type="button" className="btn" aria-label="Refresh EXEMP summary" onClick={loadExemp} disabled={exempLoading}>
// // //               <Icon name="refresh" size={14} />
// // //             </button>
// // //           </div>
// // //           {exempError && <div className="flash flash-err m-3">{exempError}</div>}
// // //           <div className="overflow-x-auto">
// // //             <table className="w-full border-collapse text-[12px]">
// // //               <thead>
// // //                 <tr className="bg-[#f7f9fc]">
// // //                   {EXEMP_HEADERS.map((label, index) => (
// // //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${EXEMP_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                       {label}
// // //                     </th>
// // //                   ))}
// // //                 </tr>
// // //               </thead>
// // //               <tbody>
// // //                 {exempLoading && !exempRows.length ? (
// // //                   <tr><td colSpan={EXEMP_HEADERS.length} className="dt-empty">Loading EXEMP summary...</td></tr>
// // //                 ) : exempRows.length ? exempRows.map((row, rowIndex) => (
// // //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // //                     {exempCells(row).map((cell, index) => (
// // //                       <td key={EXEMP_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${EXEMP_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                         {cell}
// // //                       </td>
// // //                     ))}
// // //                   </tr>
// // //                 )) : (
// // //                   <tr><td colSpan={EXEMP_HEADERS.length} className="dt-empty">Select the dates and press Search.</td></tr>
// // //                 )}
// // //               </tbody>
// // //               {exempRows.length > 0 && (
// // //                 <tfoot>
// // //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// // //                     <td className="border-t border-line px-2.5 py-2">Total</td>
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.nilRated)}</td>
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.exempted)}</td>
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.nonGst)}</td>
// // //                   </tr>
// // //                 </tfoot>
// // //               )}
// // //             </table>
// // //           </div>
// // //         </section>
// // //       ) : tab === 'hsn' ? (
// // //         <section className="card mt-3 overflow-hidden">
// // //           <div className="card-head">
// // //             <span className="card-title"><Icon name="file" size={15} /> Summary For HSN</span>
// // //             <span className="pill pill-blue">{hsnRows.length} rows</span>
// // //             <span className="flex-1" />
// // //             <button type="button" className="btn" onClick={exportHsn} disabled={!hsnRows.length || hsnLoading}>
// // //               <Icon name="file" size={14} /> Export to Excel
// // //             </button>
// // //             <button type="button" className="btn" onClick={hsnJson} disabled={!hsnRows.length || hsnLoading}>
// // //               <Icon name="file" size={14} /> Download JSON
// // //             </button>
// // //             <button type="button" className="btn" aria-label="Refresh HSN summary" onClick={loadHsn} disabled={hsnLoading}>
// // //               <Icon name="refresh" size={14} />
// // //             </button>
// // //           </div>
// // //           {hsnError && <div className="flash flash-err m-3">{hsnError}</div>}
// // //           <div className="overflow-x-auto">
// // //             <table className="w-full border-collapse text-[12px]">
// // //               <thead>
// // //                 <tr className="bg-[#f7f9fc]">
// // //                   {HSN_HEADERS.map((label, index) => (
// // //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${HSN_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                       {label}
// // //                     </th>
// // //                   ))}
// // //                 </tr>
// // //               </thead>
// // //               <tbody>
// // //                 {hsnLoading && !hsnRows.length ? (
// // //                   <tr><td colSpan={HSN_HEADERS.length} className="dt-empty">Loading HSN summary...</td></tr>
// // //                 ) : hsnRows.length ? hsnRows.map((row, rowIndex) => (
// // //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // //                     {hsnCells(row).map((cell, index) => (
// // //                       <td key={HSN_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${HSN_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// // //                         {cell}
// // //                       </td>
// // //                     ))}
// // //                   </tr>
// // //                 )) : (
// // //                   <tr><td colSpan={HSN_HEADERS.length} className="dt-empty">No HSN data found for the selected filters.</td></tr>
// // //                 )}
// // //               </tbody>
// // //               {hsnRows.length > 0 && (
// // //                 <tfoot>
// // //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// // //                     <td className="border-t border-line px-2.5 py-2">Total</td>
// // //                     <td className="border-t border-line px-2.5 py-2">HSN: {hsnTotals.hsnCount || 0}</td>
// // //                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.totalValue)}</td>
// // //                     <td className="border-t border-line px-2.5 py-2" />
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.taxableValue)}</td>
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.integratedTax)}</td>
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.centralTax)}</td>
// // //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.stateTax)}</td>
// // //                     <td className="border-t border-line px-2.5 py-2" />
// // //                   </tr>
// // //                 </tfoot>
// // //               )}
// // //             </table>
// // //           </div>
// // //         </section>
// // //       ) : (<>
// // //       <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
// // //         {[
// // //           { key: 'records', label: 'TOTAL RECORDS', icon: 'file' },
// // //           { key: 'subTotal', label: 'NET SALES', icon: 'cash' },
// // //           { key: 'taxableAmount', label: 'TAXABLE AMOUNT', icon: 'ledger' },
// // //           { key: 'igstAmount', label: 'IGST', icon: 'cash' },
// // //           { key: 'cgstAmount', label: 'CGST', icon: 'cash' },
// // //           { key: 'sgstAmount', label: 'SGST', icon: 'cash' },
// // //         ].map((card) => (
// // //           <div key={card.key} className="card flex items-center gap-3 px-3 py-2.5">
// // //             <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e7efff] text-brand">
// // //               <Icon name={card.icon} size={16} />
// // //             </span>
// // //             <div className="min-w-0">
// // //               <div className="text-[11px] font-medium text-inkmuted">{card.label}</div>
// // //               <div className="truncate text-[15px] font-bold text-ink">
// // //                 {loading ? <span className="spin" /> : card.key === 'records'
// // //                   ? Number(totals.records || 0).toLocaleString()
// // //                   : amount(totals[card.key])}
// // //               </div>
// // //             </div>
// // //           </div>
// // //         ))}
// // //       </div>

// // //       <section className="card mt-3 overflow-hidden">
// // //         <div className="card-head">
// // //           <span className="card-title"><Icon name="grid" size={15} /> GST Summary</span>
// // //           <span className="pill pill-blue">{filteredRows.length} records</span>
// // //         </div>
// // //         <div className="flex flex-wrap items-center gap-2 border-b border-line bg-[#f7f9fc] px-3 py-2.5">
// // //           <select className="f-input !w-auto" value={perPage}
// // //             onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}>
// // //             {[15, 25, 50, 100].map((size) => <option key={size} value={size}>{size} / page</option>)}
// // //           </select>
// // //           <div className="relative">
// // //             <button type="button" className="btn" onClick={() => setColumnsOpen((open) => !open)}>
// // //               <Icon name="cols" size={14} /> Columns
// // //             </button>
// // //             {columnsOpen && (
// // //               <div className="absolute left-0 top-full z-20 mt-1 max-h-80 min-w-48 overflow-auto rounded border border-line bg-white p-2 shadow-lg">
// // //                 {COLUMNS.map((column) => (
// // //                   <label key={column.key} className="flex items-center gap-2 px-2 py-1 text-[12px] text-ink">
// // //                     <input type="checkbox" checked={!hiddenColumns.includes(column.key)}
// // //                       onChange={() => setHiddenColumns((current) => current.includes(column.key)
// // //                         ? current.filter((key) => key !== column.key) : [...current, column.key])} />
// // //                     {column.label}
// // //                   </label>
// // //                 ))}
// // //               </div>
// // //             )}
// // //           </div>
// // //           <button type="button" className="btn" onClick={exportExcel} disabled={!rows.length}>
// // //             <Icon name="file" size={14} /> Export to Excel
// // //           </button>
// // //           <button type="button" className="btn" onClick={printReport} disabled={!rows.length}>
// // //             <Icon name="printer" size={14} /> Print
// // //           </button>
// // //           <span className="flex-1" />
// // //           <label className="relative min-w-[180px] flex-1 sm:max-w-[320px]">
// // //             <Icon name="search" size={14} className="absolute left-2.5 top-2.5 text-inkmuted" />
// // //             <input type="search" className="f-input !pl-8" value={search}
// // //               onChange={(event) => { setSearch(event.target.value); setPage(1); }}
// // //               placeholder="Search" />
// // //           </label>
// // //           <button type="button" className="btn" aria-label="Refresh GST summary" onClick={load} disabled={loading}>
// // //             <Icon name="refresh" size={14} />
// // //           </button>
// // //         </div>
// // //         <div className="overflow-x-auto">
// // //           <table className="w-full border-collapse text-[12px]">
// // //             <thead>
// // //               <tr className="bg-[#f7f9fc]">
// // //                 {visibleColumns.map((column) => (
// // //                   <th key={column.key} className={`border-b border-line px-2.5 py-2 font-semibold text-ink ${column.numeric ? 'text-right' : 'text-left'}`}>
// // //                     {column.label}
// // //                   </th>
// // //                 ))}
// // //               </tr>
// // //             </thead>
// // //             <tbody>
// // //               {loading ? (
// // //                 <tr><td colSpan={visibleColumns.length} className="dt-empty">Loading GST summary...</td></tr>
// // //               ) : visibleRows.length ? visibleRows.map((row, index) => (
// // //                 <tr key={row._id} className={index % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// // //                   {visibleColumns.map((column) => (
// // //                     <td key={column.key} className={`border-b border-line px-2.5 py-2 text-inkmuted ${column.numeric ? 'text-right' : 'text-left'}`}>
// // //                       {column.key === 'billDetails' || column.key === 'itemDetails'
// // //                         ? row.records > 0 && (
// // //                           <button type="button" className="inline-flex h-6 w-6 items-center justify-center rounded bg-sky-600 text-white hover:bg-sky-700"
// // //                             title={column.key === 'billDetails' ? 'View bill details' : 'View item details'}
// // //                             onClick={() => openDetails(row, column.key === 'billDetails' ? 'bill' : 'item')}>
// // //                             <Icon name="eye" size={13} />
// // //                           </button>
// // //                         )
// // //                         : column.numeric
// // //                           ? column.key === 'records' ? row.records : amount(row[column.key])
// // //                           : row[column.key]}
// // //                     </td>
// // //                   ))}
// // //                 </tr>
// // //               )) : (
// // //                 <tr><td colSpan={visibleColumns.length} className="dt-empty">No GST records found for the selected filters.</td></tr>
// // //               )}
// // //             </tbody>
// // //             {!loading && visibleRows.length > 0 && (
// // //               <tfoot>
// // //                 <tr className="bg-[#eef3fb] font-bold text-ink">
// // //                   {visibleColumns.map((column, index) => (
// // //                     <td key={column.key} className={`border-t border-line px-2.5 py-2 ${column.numeric ? 'text-right' : 'text-left'}`}>
// // //                       {index === 0 ? 'Total' : column.key === 'records' ? pageTotals.records
// // //                         : Object.prototype.hasOwnProperty.call(pageTotals, column.key) ? amount(pageTotals[column.key]) : ''}
// // //                     </td>
// // //                   ))}
// // //                 </tr>
// // //               </tfoot>
// // //             )}
// // //           </table>
// // //         </div>
// // //         <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#f7f9fc] px-3 py-2.5 text-[12px] text-inkmuted">
// // //           <span>Showing {filteredRows.length ? (page - 1) * perPage + 1 : 0}–{Math.min(page * perPage, filteredRows.length)} of {filteredRows.length}</span>
// // //           <div className="flex items-center gap-1.5">
// // //             <button type="button" className="btn !px-2.5 !py-1" disabled={page <= 1 || loading}
// // //               onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button>
// // //             <span className="px-2">{page} / {pageCount}</span>
// // //             <button type="button" className="btn !px-2.5 !py-1" disabled={page >= pageCount || loading}
// // //               onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Next</button>
// // //           </div>
// // //         </div>
// // //       </section>
// // //       </>)}

// // //     </>
// // //   );
// // // }









// // 'use client';
// // import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

// // /* Date From and Date To both open on today (user, 10-12-2026) - for the
// //    summary and every tab (DOCS, B2B, B2CL, B2CS, CDNR, CDNUR, EXEMP, HSN);
// //    Reset returns to today as well. */
// // function defaultFilters() {
// //   const today = dateValue(new Date());
// //   return { fromDate: today, toDate: today, location: '' };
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
// //   /* DOCS tab (user, 09-12-2026): GSTR-1 "docs" sheet - Summary of documents
// //      issued during the tax period, from /api/reports/gst-summary-docs */
// //   /* '' = GST summary, 'docs' = DOCS tab, 'b2b' = B2B tab */
// //   /* the page opens on the DOCS tab (user, 10-12-2026) */
// //   const [tab, setTab] = useState('docs');
// //   const showDocs = tab === 'docs';
// //   /* B2B tab (user, 09-12-2026): GSTR-1 "b2b" sheet - POS bills of
// //      Registered customers only, from /api/reports/gst-summary-b2b */
// //   const [b2bRows, setB2bRows] = useState([]);
// //   const [b2bTotals, setB2bTotals] = useState({});
// //   const [b2bLoading, setB2bLoading] = useState(false);
// //   const [b2bError, setB2bError] = useState('');
// //   /* B2B,SEZ,DE tab - GSTR-1 "b2b,sez,de" sheet layout (user, 11-12-2026) */
// //   const [b2bSezRows, setB2bSezRows] = useState([]);
// //   const [b2bSezTotals, setB2bSezTotals] = useState({});
// //   const [b2bSezLoading, setB2bSezLoading] = useState(false);
// //   const [b2bSezError, setB2bSezError] = useState('');
// //   /* B2BA tab - amended B2B invoices (user, 11-12-2026) */
// //   const [b2baRows, setB2baRows] = useState([]);
// //   const [b2baTotals, setB2baTotals] = useState({});
// //   const [b2baLoading, setB2baLoading] = useState(false);
// //   const [b2baError, setB2baError] = useState('');
// //   /* B2CLA tab - amended B2C Large invoices (user, 11-12-2026) */
// //   const [b2claRows, setB2claRows] = useState([]);
// //   const [b2claTotals, setB2claTotals] = useState({});
// //   const [b2claLoading, setB2claLoading] = useState(false);
// //   const [b2claError, setB2claError] = useState('');
// //   /* B2CSA tab - amended B2C Small supplies (user, 11-12-2026) */
// //   const [b2csaRows, setB2csaRows] = useState([]);
// //   const [b2csaTotals, setB2csaTotals] = useState({});
// //   const [b2csaLoading, setB2csaLoading] = useState(false);
// //   const [b2csaError, setB2csaError] = useState('');
// //   /* CDNRA tab - amended credit notes of registered customers (user, 11-12-2026) */
// //   const [cdnraRows, setCdnraRows] = useState([]);
// //   const [cdnraTotals, setCdnraTotals] = useState({});
// //   const [cdnraLoading, setCdnraLoading] = useState(false);
// //   const [cdnraError, setCdnraError] = useState('');
// //   /* HSN(B2B) tab - registered customers with a GST number (user, 11-12-2026) */
// //   const [hsnB2bRows, setHsnB2bRows] = useState([]);
// //   const [hsnB2bTotals, setHsnB2bTotals] = useState({});
// //   const [hsnB2bLoading, setHsnB2bLoading] = useState(false);
// //   const [hsnB2bError, setHsnB2bError] = useState('');
// //   /* HSN(B2C) tab - every bill not in HSN(B2B) (user, 11-12-2026) */
// //   const [hsnB2cRows, setHsnB2cRows] = useState([]);
// //   const [hsnB2cTotals, setHsnB2cTotals] = useState({});
// //   const [hsnB2cLoading, setHsnB2cLoading] = useState(false);
// //   const [hsnB2cError, setHsnB2cError] = useState('');
// //   /* CDNURA tab - amended credit notes of un-registered persons (user, 11-12-2026) */
// //   const [cdnuraRows, setCdnuraRows] = useState([]);
// //   const [cdnuraTotals, setCdnuraTotals] = useState({});
// //   const [cdnuraLoading, setCdnuraLoading] = useState(false);
// //   const [cdnuraError, setCdnuraError] = useState('');
// //   /* ECO tab - supplies through the e-commerce website (user, 14-12-2026) */
// //   const [ecoRows, setEcoRows] = useState([]);
// //   const [ecoTotals, setEcoTotals] = useState({});
// //   const [ecoLoading, setEcoLoading] = useState(false);
// //   const [ecoError, setEcoError] = useState('');
// //   /* ECOA tab - amended supplies through the e-commerce website (user, 14-12-2026) */
// //   const [ecoaRows, setEcoaRows] = useState([]);
// //   const [ecoaTotals, setEcoaTotals] = useState({});
// //   const [ecoaLoading, setEcoaLoading] = useState(false);
// //   const [ecoaError, setEcoaError] = useState('');
// //   /* ECOB2B tab - website orders of registered customers, u/s 9(5) B2B (user, 14-12-2026) */
// //   const [ecob2bRows, setEcob2bRows] = useState([]);
// //   const [ecob2bTotals, setEcob2bTotals] = useState({});
// //   const [ecob2bLoading, setEcob2bLoading] = useState(false);
// //   const [ecob2bError, setEcob2bError] = useState('');
// //   /* ECOURP2B tab - u/s 9(5) supplies of an un-registered supplier to registered recipients (user, 14-12-2026) */
// //   const [ecourp2bRows, setEcourp2bRows] = useState([]);
// //   const [ecourp2bTotals, setEcourp2bTotals] = useState({});
// //   const [ecourp2bRegistered, setEcourp2bRegistered] = useState(false);
// //   const [ecourp2bLoading, setEcourp2bLoading] = useState(false);
// //   const [ecourp2bError, setEcourp2bError] = useState('');
// //   /* ECOB2C tab - website orders of customers without a GST number, u/s 9(5) B2C (user, 14-12-2026) */
// //   const [ecob2cRows, setEcob2cRows] = useState([]);
// //   const [ecob2cTotals, setEcob2cTotals] = useState({});
// //   const [ecob2cLoading, setEcob2cLoading] = useState(false);
// //   const [ecob2cError, setEcob2cError] = useState('');
// //   /* ECOAB2B tab - amended u/s 9(5) B2B website orders (user, 14-12-2026) */
// //   const [ecoab2bRows, setEcoab2bRows] = useState([]);
// //   const [ecoab2bTotals, setEcoab2bTotals] = useState({});
// //   const [ecoab2bLoading, setEcoab2bLoading] = useState(false);
// //   const [ecoab2bError, setEcoab2bError] = useState('');
// //   /* ECOURP2C tab - u/s 9(5) supplies of an un-registered supplier to un-registered recipients (user, 14-12-2026) */
// //   const [ecourp2cRows, setEcourp2cRows] = useState([]);
// //   const [ecourp2cTotals, setEcourp2cTotals] = useState({});
// //   const [ecourp2cRegistered, setEcourp2cRegistered] = useState(false);
// //   const [ecourp2cLoading, setEcourp2cLoading] = useState(false);
// //   const [ecourp2cError, setEcourp2cError] = useState('');
// //   /* ECOAB2C tab - amended u/s 9(5) B2C supplies of earlier months (user, 14-12-2026) */
// //   const [ecoab2cRows, setEcoab2cRows] = useState([]);
// //   const [ecoab2cTotals, setEcoab2cTotals] = useState({});
// //   const [ecoab2cLoading, setEcoab2cLoading] = useState(false);
// //   const [ecoab2cError, setEcoab2cError] = useState('');
// //   /* ECOAURP2B tab - amended u/s 9(5) supplies of an un-registered supplier to registered recipients (user, 14-12-2026) */
// //   const [ecoaurp2bRows, setEcoaurp2bRows] = useState([]);
// //   const [ecoaurp2bTotals, setEcoaurp2bTotals] = useState({});
// //   const [ecoaurp2bRegistered, setEcoaurp2bRegistered] = useState(false);
// //   const [ecoaurp2bLoading, setEcoaurp2bLoading] = useState(false);
// //   const [ecoaurp2bError, setEcoaurp2bError] = useState('');
// //   /* ECOAURP2C tab - amended u/s 9(5) supplies of an un-registered supplier to un-registered recipients (user, 14-12-2026) */
// //   const [ecoaurp2cRows, setEcoaurp2cRows] = useState([]);
// //   const [ecoaurp2cTotals, setEcoaurp2cTotals] = useState({});
// //   const [ecoaurp2cRegistered, setEcoaurp2cRegistered] = useState(false);
// //   const [ecoaurp2cLoading, setEcoaurp2cLoading] = useState(false);
// //   const [ecoaurp2cError, setEcoaurp2cError] = useState('');
// //   /* B2CL tab (user, 09-12-2026): GSTR-1 "b2cl" sheet - POS bills of
// //      Un-Registered customers above 50,000, from /api/reports/gst-summary-b2cl */
// //   const [b2clRows, setB2clRows] = useState([]);
// //   const [b2clTotals, setB2clTotals] = useState({});
// //   const [b2clLoading, setB2clLoading] = useState(false);
// //   const [b2clError, setB2clError] = useState('');
// //   /* B2CS tab (user, 10-12-2026): GSTR-1 "b2cs" sheet - walk-in and
// //      Un-Registered bills up to 50,000 by place of supply and rate,
// //      from /api/reports/gst-summary-b2cs */
// //   const [b2csRows, setB2csRows] = useState([]);
// //   const [b2csTotals, setB2csTotals] = useState({});
// //   const [b2csLoading, setB2csLoading] = useState(false);
// //   const [b2csError, setB2csError] = useState('');
// //   /* CDNR tab (user, 10-12-2026): GSTR-1 "cdnr" sheet - POS returns
// //      (credit notes) of Registered customers, from /api/reports/gst-summary-cdnr */
// //   const [cdnrRows, setCdnrRows] = useState([]);
// //   const [cdnrTotals, setCdnrTotals] = useState({});
// //   const [cdnrLoading, setCdnrLoading] = useState(false);
// //   const [cdnrError, setCdnrError] = useState('');
// //   /* CDNUR tab (user, 10-12-2026): GSTR-1 "cdnur" sheet - POS returns
// //      (credit notes) of Un-Registered customers on B2CL bills (above 50,000),
// //      from /api/reports/gst-summary-cdnur */
// //   const [cdnurRows, setCdnurRows] = useState([]);
// //   const [cdnurTotals, setCdnurTotals] = useState({});
// //   const [cdnurLoading, setCdnurLoading] = useState(false);
// //   const [cdnurError, setCdnurError] = useState('');
// //   /* EXEMP tab (user, 10-12-2026): GSTR-1 "exemp" sheet - nil rated,
// //      exempted and non-GST supplies in four fixed rows,
// //      from /api/reports/gst-summary-exemp */
// //   const [exempRows, setExempRows] = useState([]);
// //   const [exempTotals, setExempTotals] = useState({});
// //   const [exempLoading, setExempLoading] = useState(false);
// //   const [exempError, setExempError] = useState('');
// //   /* HSN tab (user, 09-12-2026): GSTR-1 "hsn" sheet - POS lines by
// //      Type (B2B registered / B2C un-registered + walk-in), HSN, UQC and rate,
// //      from /api/reports/gst-summary-hsn */
// //   const [hsnRows, setHsnRows] = useState([]);
// //   const [hsnTotals, setHsnTotals] = useState({});
// //   const [hsnLoading, setHsnLoading] = useState(false);
// //   const [hsnError, setHsnError] = useState('');
// //   const [docRows, setDocRows] = useState([]);
// //   const [docsLoading, setDocsLoading] = useState(false);
// //   const [docsError, setDocsError] = useState('');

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

// //   const loadDocs = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setDocRows([]);
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setDocsLoading(true);
// //     setDocsError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-docs?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the documents summary.');
// //       setDocRows(result.rows || []);
// //     } catch (requestError) {
// //       setDocRows([]);
// //       setDocsError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setDocsLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (showDocs) loadDocs(); }, [showDocs, loadDocs]);

// //   /* keep DOCS live while it is open: new POS bills move Sr. No. To without
// //      pressing Search - re-fetch every 30 s and whenever the tab regains focus */
// //   useEffect(() => {
// //     if (!showDocs) return undefined;
// //     const timer = setInterval(loadDocs, 30000);
// //     const onFocus = () => loadDocs();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [showDocs, loadDocs]);

// //   const loadB2b = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setB2bRows([]);
// //       setB2bTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setB2bLoading(true);
// //     setB2bError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-b2b?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the B2B summary.');
// //       setB2bRows(result.rows || []);
// //       setB2bTotals(result.totals || {});
// //     } catch (requestError) {
// //       setB2bRows([]);
// //       setB2bTotals({});
// //       setB2bError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setB2bLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'b2b') loadB2b(); }, [tab, loadB2b]);

// //   /* B2B stays live too: new bills appear without pressing Search */
// //   useEffect(() => {
// //     if (tab !== 'b2b') return undefined;
// //     const timer = setInterval(loadB2b, 30000);
// //     const onFocus = () => loadB2b();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadB2b]);

// //   function b2bDate(value) {
// //     if (!value) return '';
// //     const d = new Date(value);
// //     if (Number.isNaN(d.getTime())) return '';
// //     return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
// //   }

// //   const B2B_HEADERS = [
// //     'GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value',
// //     'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type',
// //     'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount',
// //   ];
// //   const b2bCells = (row) => [
// //     row.gstin, row.receiverName, row.invoiceNo, b2bDate(row.invoiceDate), amount(row.invoiceValue),
// //     row.placeOfSupply, row.reverseCharge, row.applicablePct, row.invoiceType,
// //     row.ecommerceGstin, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// //   ];

// //   function exportB2b() {
// //     download('gst-summary-b2b.xls', toXlsHtml(
// //       'Summary For B2B(4)',
// //       B2B_HEADERS,
// //       b2bRows.map(b2bCells),
// //       [4, 7, 10, 11]
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* B2B,SEZ,DE tab: same bills as B2B (registered customers - there is no
// //      SEZ / deemed-export field on a customer), laid out like the GSTR-1
// //      "b2b,sez,de" sheet. Reuses /api/reports/gst-summary-b2b. */
// //   const loadB2bSez = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setB2bSezRows([]);
// //       setB2bSezTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setB2bSezLoading(true);
// //     setB2bSezError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-b2b?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the B2B, SEZ, DE summary.');
// //       setB2bSezRows(result.rows || []);
// //       setB2bSezTotals(result.totals || {});
// //     } catch (requestError) {
// //       setB2bSezRows([]);
// //       setB2bSezTotals({});
// //       setB2bSezError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setB2bSezLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'b2bsez') loadB2bSez(); }, [tab, loadB2bSez]);

// //   useEffect(() => {
// //     if (tab !== 'b2bsez') return undefined;
// //     const timer = setInterval(loadB2bSez, 30000);
// //     const onFocus = () => loadB2bSez();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadB2bSez]);

// //   /* 11-Nov-26, as the sheet shows it */
// //   function b2bSezDate(value) {
// //     if (!value) return '';
// //     const d = new Date(value);
// //     if (Number.isNaN(d.getTime())) return '';
// //     const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// //     return `${String(d.getDate()).padStart(2, '0')}-${months[d.getMonth()]}-${String(d.getFullYear()).slice(-2)}`;
// //   }

// //   const B2B_SEZ_TITLE = 'Summary For B2B, SEZ, DE (4)';
// //   const B2B_SEZ_HEADERS = [
// //     'GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value',
// //     'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type',
// //     'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount',
// //   ];
// //   const b2bSezCells = (row) => [
// //     row.gstin, row.receiverName, row.invoiceNo, b2bSezDate(row.invoiceDate), amount(row.invoiceValue),
// //     row.placeOfSupply, row.reverseCharge, row.applicablePct, row.invoiceType,
// //     row.ecommerceGstin, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// //   ];

// //   function exportB2bSez() {
// //     download('gst-summary-b2b-sez-de.xls', toXlsHtml(
// //       B2B_SEZ_TITLE,
// //       B2B_SEZ_HEADERS,
// //       b2bSezRows.map(b2bSezCells),
// //       [4, 7, 10, 11]
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* B2BA tab: registered-customer bills from an earlier month that were
// //      edited within the selected dates. Data: /api/reports/gst-summary-b2ba. */
// //   const loadB2ba = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setB2baRows([]);
// //       setB2baTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setB2baLoading(true);
// //     setB2baError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-b2ba?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the B2BA summary.');
// //       setB2baRows(result.rows || []);
// //       setB2baTotals(result.totals || {});
// //     } catch (requestError) {
// //       setB2baRows([]);
// //       setB2baTotals({});
// //       setB2baError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setB2baLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'b2ba') loadB2ba(); }, [tab, loadB2ba]);

// //   useEffect(() => {
// //     if (tab !== 'b2ba') return undefined;
// //     const timer = setInterval(loadB2ba, 30000);
// //     const onFocus = () => loadB2ba();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadB2ba]);

// //   const B2BA_TITLE = 'Summary For B2BA';
// //   const B2BA_HEADERS = [
// //     'GSTIN/UIN of Recipient', 'Receiver Name', 'Original Invoice Number', 'Original Invoice date',
// //     'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value', 'Place Of Supply',
// //     'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type', 'E-Commerce GSTIN',
// //     'Rate', 'Taxable Value', 'Cess Amount',
// //   ];
// //   const B2BA_NUMERIC = [6, 9, 12, 13];
// //   const b2baCells = (row) => [
// //     row.gstin, row.receiverName, row.originalInvoiceNo, b2bSezDate(row.originalInvoiceDate),
// //     row.revisedInvoiceNo, b2bSezDate(row.revisedInvoiceDate), amount(row.invoiceValue), row.placeOfSupply,
// //     row.reverseCharge, row.applicablePct, row.invoiceType, row.ecommerceGstin,
// //     amount(row.rate), amount(row.taxableValue), row.cessAmount,
// //   ];

// //   function exportB2ba() {
// //     download('gst-summary-b2ba.xls', toXlsHtml(
// //       B2BA_TITLE,
// //       B2BA_HEADERS,
// //       b2baRows.map(b2baCells),
// //       B2BA_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* B2CLA tab: un-registered bills above 50,000 from an earlier month that
// //      were edited within the selected dates. Data: /api/reports/gst-summary-b2cla. */
// //   const loadB2cla = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setB2claRows([]);
// //       setB2claTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setB2claLoading(true);
// //     setB2claError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-b2cla?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the B2CLA summary.');
// //       setB2claRows(result.rows || []);
// //       setB2claTotals(result.totals || {});
// //     } catch (requestError) {
// //       setB2claRows([]);
// //       setB2claTotals({});
// //       setB2claError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setB2claLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'b2cla') loadB2cla(); }, [tab, loadB2cla]);

// //   useEffect(() => {
// //     if (tab !== 'b2cla') return undefined;
// //     const timer = setInterval(loadB2cla, 30000);
// //     const onFocus = () => loadB2cla();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadB2cla]);

// //   const B2CLA_TITLE = 'Summary For B2CLA';
// //   const B2CLA_HEADERS = [
// //     'Original Invoice Number', 'Original Invoice date', 'Original Place Of Supply',
// //     'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value',
// //     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
// //   ];
// //   const B2CLA_NUMERIC = [5, 6, 7, 8];
// //   const b2claCells = (row) => [
// //     row.originalInvoiceNo, b2bSezDate(row.originalInvoiceDate), row.originalPlaceOfSupply,
// //     row.revisedInvoiceNo, b2bSezDate(row.revisedInvoiceDate), amount(row.invoiceValue),
// //     row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
// //   ];

// //   function exportB2cla() {
// //     download('gst-summary-b2cla.xls', toXlsHtml(
// //       B2CLA_TITLE,
// //       B2CLA_HEADERS,
// //       b2claRows.map(b2claCells),
// //       B2CLA_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* B2CSA tab: walk-in / un-registered B2C small bills from an earlier
// //      month edited within the selected dates. Data: /api/reports/gst-summary-b2csa. */
// //   const loadB2csa = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setB2csaRows([]);
// //       setB2csaTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setB2csaLoading(true);
// //     setB2csaError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-b2csa?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the B2CSA summary.');
// //       setB2csaRows(result.rows || []);
// //       setB2csaTotals(result.totals || {});
// //     } catch (requestError) {
// //       setB2csaRows([]);
// //       setB2csaTotals({});
// //       setB2csaError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setB2csaLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'b2csa') loadB2csa(); }, [tab, loadB2csa]);

// //   useEffect(() => {
// //     if (tab !== 'b2csa') return undefined;
// //     const timer = setInterval(loadB2csa, 30000);
// //     const onFocus = () => loadB2csa();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadB2csa]);

// //   const B2CSA_TITLE = 'Summary For B2CSA';
// //   const B2CSA_HEADERS = [
// //     'Financial Year', 'Original Month', 'Place Of Supply', 'Type',
// //     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
// //   ];
// //   const B2CSA_NUMERIC = [5, 6];
// //   const b2csaCells = (row) => [
// //     row.finYear, row.originalMonth, row.placeOfSupply, row.type,
// //     row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
// //   ];

// //   function exportB2csa() {
// //     download('gst-summary-b2csa.xls', toXlsHtml(
// //       B2CSA_TITLE,
// //       B2CSA_HEADERS,
// //       b2csaRows.map(b2csaCells),
// //       B2CSA_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* CDNRA tab: registered-customer credit notes from an earlier month edited
// //      within the selected dates. Data: /api/reports/gst-summary-cdnra. */
// //   const loadCdnra = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setCdnraRows([]);
// //       setCdnraTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setCdnraLoading(true);
// //     setCdnraError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-cdnra?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the CDNRA summary.');
// //       setCdnraRows(result.rows || []);
// //       setCdnraTotals(result.totals || {});
// //     } catch (requestError) {
// //       setCdnraRows([]);
// //       setCdnraTotals({});
// //       setCdnraError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setCdnraLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'cdnra') loadCdnra(); }, [tab, loadCdnra]);

// //   useEffect(() => {
// //     if (tab !== 'cdnra') return undefined;
// //     const timer = setInterval(loadCdnra, 30000);
// //     const onFocus = () => loadCdnra();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadCdnra]);

// //   const CDNRA_TITLE = 'Summary For CDNRA';
// //   const CDNRA_HEADERS = [
// //     'GSTIN/UIN of Recipient', 'Receiver Name', 'Original Note Number', 'Original Note Date',
// //     'Revised Note Number', 'Revised Note Date', 'Note Type', 'Place Of Supply', 'Reverse Charge',
// //     'Note Supply Type', 'Note Value', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
// //   ];
// //   const CDNRA_NUMERIC = [10, 12, 13];
// //   const cdnraCells = (row) => [
// //     row.gstin, row.receiverName, row.originalNoteNo, b2bSezDate(row.originalNoteDate),
// //     row.revisedNoteNo, b2bSezDate(row.revisedNoteDate), row.noteType, row.placeOfSupply, row.reverseCharge,
// //     row.noteSupplyType, amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// //   ];

// //   function exportCdnra() {
// //     download('gst-summary-cdnra.xls', toXlsHtml(
// //       CDNRA_TITLE,
// //       CDNRA_HEADERS,
// //       cdnraRows.map(cdnraCells),
// //       CDNRA_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* HSN(B2B) tab: HSN summary of bills to registered customers that have a
// //      GST number. Data: /api/reports/gst-summary-hsn-b2b. */
// //   const loadHsnB2b = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setHsnB2bRows([]);
// //       setHsnB2bTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setHsnB2bLoading(true);
// //     setHsnB2bError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-hsn-b2b?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the HSN(B2B) summary.');
// //       setHsnB2bRows(result.rows || []);
// //       setHsnB2bTotals(result.totals || {});
// //     } catch (requestError) {
// //       setHsnB2bRows([]);
// //       setHsnB2bTotals({});
// //       setHsnB2bError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setHsnB2bLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'hsnb2b') loadHsnB2b(); }, [tab, loadHsnB2b]);

// //   useEffect(() => {
// //     if (tab !== 'hsnb2b') return undefined;
// //     const timer = setInterval(loadHsnB2b, 30000);
// //     const onFocus = () => loadHsnB2b();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadHsnB2b]);

// //   const HSN_B2B_TITLE = 'Summary For HSN(12) - B2B';
// //   const HSN_B2B_HEADERS = [
// //     'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value',
// //     'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
// //   ];
// //   const HSN_B2B_NUMERIC = [3, 4, 5, 6, 7, 8, 9];
// //   const hsnB2bCells = (row) => [
// //     row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue), amount(row.rate),
// //     amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), row.cessAmount,
// //   ];

// //   function exportHsnB2b() {
// //     download('gst-summary-hsn-b2b.xls', toXlsHtml(
// //       HSN_B2B_TITLE,
// //       HSN_B2B_HEADERS,
// //       hsnB2bRows.map(hsnB2bCells),
// //       HSN_B2B_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* HSN(B2C) tab: HSN summary of walk-in / un-registered bills and
// //      registered customers without a GST number. Data: /api/reports/gst-summary-hsn-b2c. */
// //   const loadHsnB2c = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setHsnB2cRows([]);
// //       setHsnB2cTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setHsnB2cLoading(true);
// //     setHsnB2cError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-hsn-b2c?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the HSN(B2C) summary.');
// //       setHsnB2cRows(result.rows || []);
// //       setHsnB2cTotals(result.totals || {});
// //     } catch (requestError) {
// //       setHsnB2cRows([]);
// //       setHsnB2cTotals({});
// //       setHsnB2cError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setHsnB2cLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'hsnb2c') loadHsnB2c(); }, [tab, loadHsnB2c]);

// //   useEffect(() => {
// //     if (tab !== 'hsnb2c') return undefined;
// //     const timer = setInterval(loadHsnB2c, 30000);
// //     const onFocus = () => loadHsnB2c();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadHsnB2c]);

// //   const HSN_B2C_TITLE = 'Summary For HSN(12) - B2C';
// //   const HSN_B2C_HEADERS = [
// //     'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value',
// //     'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
// //   ];
// //   const HSN_B2C_NUMERIC = [3, 4, 5, 6, 7, 8, 9];
// //   const hsnB2cCells = (row) => [
// //     row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue), amount(row.rate),
// //     amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), row.cessAmount,
// //   ];

// //   function exportHsnB2c() {
// //     download('gst-summary-hsn-b2c.xls', toXlsHtml(
// //       HSN_B2C_TITLE,
// //       HSN_B2C_HEADERS,
// //       hsnB2cRows.map(hsnB2cCells),
// //       HSN_B2C_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* CDNURA tab: CDNUR credit notes (un-registered, inter-state bills above
// //      1,00,000) from an earlier month edited within the selected dates.
// //      Data: /api/reports/gst-summary-cdnura. */
// //   const loadCdnura = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setCdnuraRows([]);
// //       setCdnuraTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setCdnuraLoading(true);
// //     setCdnuraError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-cdnura?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the CDNURA summary.');
// //       setCdnuraRows(result.rows || []);
// //       setCdnuraTotals(result.totals || {});
// //     } catch (requestError) {
// //       setCdnuraRows([]);
// //       setCdnuraTotals({});
// //       setCdnuraError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setCdnuraLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'cdnura') loadCdnura(); }, [tab, loadCdnura]);

// //   useEffect(() => {
// //     if (tab !== 'cdnura') return undefined;
// //     const timer = setInterval(loadCdnura, 30000);
// //     const onFocus = () => loadCdnura();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadCdnura]);

// //   const CDNURA_TITLE = 'Summary For CDNURA';
// //   const CDNURA_HEADERS = [
// //     'UR Type', 'Original Note Number', 'Original Note Date', 'Revised Note Number', 'Revised Note Date',
// //     'Note Type', 'Place Of Supply', 'Note Value', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
// //   ];
// //   const CDNURA_NUMERIC = [7, 9, 10];
// //   const cdnuraCells = (row) => [
// //     row.urType, row.originalNoteNo, b2bSezDate(row.originalNoteDate), row.revisedNoteNo, b2bSezDate(row.revisedNoteDate),
// //     row.noteType, row.placeOfSupply, amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// //   ];

// //   function exportCdnura() {
// //     download('gst-summary-cdnura.xls', toXlsHtml(
// //       CDNURA_TITLE,
// //       CDNURA_HEADERS,
// //       cdnuraRows.map(cdnuraCells),
// //       CDNURA_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* ECO tab: orders of the e-commerce website (its own database on the same
// //      cluster), not cancelled, placed within the selected dates.
// //      Data: /api/reports/gst-summary-eco. */
// //   const loadEco = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setEcoRows([]);
// //       setEcoTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setEcoLoading(true);
// //     setEcoError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-eco?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the ECO summary.');
// //       setEcoRows(result.rows || []);
// //       setEcoTotals(result.totals || {});
// //     } catch (requestError) {
// //       setEcoRows([]);
// //       setEcoTotals({});
// //       setEcoError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setEcoLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'eco') loadEco(); }, [tab, loadEco]);

// //   useEffect(() => {
// //     if (tab !== 'eco') return undefined;
// //     const timer = setInterval(loadEco, 30000);
// //     const onFocus = () => loadEco();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadEco]);

// //   const ECO_TITLE = 'Summary For Supplies through ECO-14';
// //   const ECO_HEADERS = [
// //     'Nature of Supply', 'GSTIN of E-Commerce Operator', 'E-Commerce Operator Name',
// //     'Net value of supplies', 'Integrated tax', 'Central tax', 'State/UT tax', 'Cess',
// //   ];
// //   const ECO_NUMERIC = [3, 4, 5, 6, 7];
// //   const ecoCells = (row) => [
// //     row.natureOfSupply, row.ecoGstin, row.ecoName,
// //     amount(row.netValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), amount(row.cess),
// //   ];

// //   function exportEco() {
// //     download('gst-summary-eco.xls', toXlsHtml(
// //       ECO_TITLE,
// //       ECO_HEADERS,
// //       ecoRows.map(ecoCells),
// //       ECO_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* ECOA tab: earlier months of e-commerce website orders where an order
// //      changed status within the selected dates, with each month's revised
// //      totals. Data: /api/reports/gst-summary-ecoa. */
// //   const loadEcoa = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setEcoaRows([]);
// //       setEcoaTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setEcoaLoading(true);
// //     setEcoaError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-ecoa?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the ECOA summary.');
// //       setEcoaRows(result.rows || []);
// //       setEcoaTotals(result.totals || {});
// //     } catch (requestError) {
// //       setEcoaRows([]);
// //       setEcoaTotals({});
// //       setEcoaError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setEcoaLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'ecoa') loadEcoa(); }, [tab, loadEcoa]);

// //   useEffect(() => {
// //     if (tab !== 'ecoa') return undefined;
// //     const timer = setInterval(loadEcoa, 30000);
// //     const onFocus = () => loadEcoa();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadEcoa]);

// //   const ECOA_TITLE = 'Summary For Amended Supplies through ECO-14';
// //   const ECOA_HEADERS = [
// //     'Nature of Supply', 'Financial Year', 'Original Month/Quarter',
// //     'Original GSTIN of E-Commerce Operator', 'Revised GSTIN of E-Commerce Operator', 'E-Commerce Operator Name',
// //     'Revised Net value of supplies', 'Integrated tax', 'Central tax', 'State/UT tax', 'Cess',
// //   ];
// //   const ECOA_NUMERIC = [6, 7, 8, 9, 10];
// //   const ecoaCells = (row) => [
// //     row.natureOfSupply, row.finYear, row.originalMonth,
// //     row.originalGstin, row.revisedGstin, row.ecoName,
// //     amount(row.netValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), amount(row.cess),
// //   ];

// //   function exportEcoa() {
// //     download('gst-summary-ecoa.xls', toXlsHtml(
// //       ECOA_TITLE,
// //       ECOA_HEADERS,
// //       ecoaRows.map(ecoaCells),
// //       ECOA_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* ECOB2B tab: e-commerce website orders of customers with a valid GST
// //      number, one row per order per rate. Data: /api/reports/gst-summary-ecob2b. */
// //   const loadEcob2b = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setEcob2bRows([]);
// //       setEcob2bTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setEcob2bLoading(true);
// //     setEcob2bError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-ecob2b?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the ECOB2B summary.');
// //       setEcob2bRows(result.rows || []);
// //       setEcob2bTotals(result.totals || {});
// //     } catch (requestError) {
// //       setEcob2bRows([]);
// //       setEcob2bTotals({});
// //       setEcob2bError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setEcob2bLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'ecob2b') loadEcob2b(); }, [tab, loadEcob2b]);

// //   useEffect(() => {
// //     if (tab !== 'ecob2b') return undefined;
// //     const timer = setInterval(loadEcob2b, 30000);
// //     const onFocus = () => loadEcob2b();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadEcob2b]);

// //   const ECOB2B_TITLE = 'Summary For Supplies U/s 9(5)-15-B2B';
// //   const ECOB2B_HEADERS = [
// //     'Supplier GSTIN/UIN', 'Supplier Name', 'Recipient GSTIN/UIN', 'Recipient Name', 'Document Number', 'Document Date',
// //     'Value of supplies made', 'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
// //   ];
// //   const ECOB2B_NUMERIC = [6, 9, 10];
// //   const ecob2bCells = (row) => [
// //     row.supplierGstin, row.supplierName, row.recipientGstin, row.recipientName, row.documentNo, b2bSezDate(row.documentDate),
// //     amount(row.value), row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// //   ];

// //   function exportEcob2b() {
// //     download('gst-summary-ecob2b.xls', toXlsHtml(
// //       ECOB2B_TITLE,
// //       ECOB2B_HEADERS,
// //       ecob2bRows.map(ecob2bCells),
// //       ECOB2B_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* ECOURP2B tab: the ECOB2B orders, shown only when the supplier (location /
// //      business) has no GSTIN. Data: /api/reports/gst-summary-ecourp2b. */
// //   const loadEcourp2b = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setEcourp2bRows([]);
// //       setEcourp2bTotals({});
// //       setEcourp2bRegistered(false);
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setEcourp2bLoading(true);
// //     setEcourp2bError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-ecourp2b?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the ECOURP2B summary.');
// //       setEcourp2bRows(result.rows || []);
// //       setEcourp2bTotals(result.totals || {});
// //       setEcourp2bRegistered(Boolean(result.supplierRegistered));
// //     } catch (requestError) {
// //       setEcourp2bRows([]);
// //       setEcourp2bTotals({});
// //       setEcourp2bRegistered(false);
// //       setEcourp2bError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setEcourp2bLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'ecourp2b') loadEcourp2b(); }, [tab, loadEcourp2b]);

// //   useEffect(() => {
// //     if (tab !== 'ecourp2b') return undefined;
// //     const timer = setInterval(loadEcourp2b, 30000);
// //     const onFocus = () => loadEcourp2b();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadEcourp2b]);

// //   const ECOURP2B_TITLE = 'Summary For Supplies U/s 9(5)-15-URP2B';
// //   const ECOURP2B_HEADERS = [
// //     'Recipient GSTIN/UIN', 'Recipient Name', 'Document Number', 'Document Date', 'Value of supplies made',
// //     'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
// //   ];
// //   const ECOURP2B_NUMERIC = [4, 7, 8];
// //   const ecourp2bCells = (row) => [
// //     row.recipientGstin, row.recipientName, row.documentNo, b2bSezDate(row.documentDate), amount(row.value),
// //     row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// //   ];

// //   function exportEcourp2b() {
// //     download('gst-summary-ecourp2b.xls', toXlsHtml(
// //       ECOURP2B_TITLE,
// //       ECOURP2B_HEADERS,
// //       ecourp2bRows.map(ecourp2bCells),
// //       ECOURP2B_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* ECOB2C tab: e-commerce website orders of customers without a valid GST
// //      number, by place of supply and rate. Data: /api/reports/gst-summary-ecob2c. */
// //   const loadEcob2c = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setEcob2cRows([]);
// //       setEcob2cTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setEcob2cLoading(true);
// //     setEcob2cError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-ecob2c?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the ECOB2C summary.');
// //       setEcob2cRows(result.rows || []);
// //       setEcob2cTotals(result.totals || {});
// //     } catch (requestError) {
// //       setEcob2cRows([]);
// //       setEcob2cTotals({});
// //       setEcob2cError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setEcob2cLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'ecob2c') loadEcob2c(); }, [tab, loadEcob2c]);

// //   useEffect(() => {
// //     if (tab !== 'ecob2c') return undefined;
// //     const timer = setInterval(loadEcob2c, 30000);
// //     const onFocus = () => loadEcob2c();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadEcob2c]);

// //   const ECOB2C_TITLE = 'Summary For Supplies U/s 9(5)-15-B2C';
// //   const ECOB2C_HEADERS = ['Supplier GSTIN/UIN', 'Supplier Name', 'Place Of Supply', 'Taxable Value', 'Rate', 'Cess Amount'];
// //   const ECOB2C_NUMERIC = [3, 4];
// //   const ecob2cCells = (row) => [
// //     row.supplierGstin, row.supplierName, row.placeOfSupply, amount(row.taxableValue), amount(row.rate), row.cessAmount,
// //   ];

// //   function exportEcob2c() {
// //     download('gst-summary-ecob2c.xls', toXlsHtml(
// //       ECOB2C_TITLE,
// //       ECOB2C_HEADERS,
// //       ecob2cRows.map(ecob2cCells),
// //       ECOB2C_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* ECOAB2B tab: earlier-month website orders of GST customers whose status
// //      changed within the selected dates. Data: /api/reports/gst-summary-ecoab2b. */
// //   const loadEcoab2b = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setEcoab2bRows([]);
// //       setEcoab2bTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setEcoab2bLoading(true);
// //     setEcoab2bError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-ecoab2b?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the ECOAB2B summary.');
// //       setEcoab2bRows(result.rows || []);
// //       setEcoab2bTotals(result.totals || {});
// //     } catch (requestError) {
// //       setEcoab2bRows([]);
// //       setEcoab2bTotals({});
// //       setEcoab2bError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setEcoab2bLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'ecoab2b') loadEcoab2b(); }, [tab, loadEcoab2b]);

// //   useEffect(() => {
// //     if (tab !== 'ecoab2b') return undefined;
// //     const timer = setInterval(loadEcoab2b, 30000);
// //     const onFocus = () => loadEcoab2b();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadEcoab2b]);

// //   const ECOAB2B_TITLE = 'Summary For Supplies U/s 9(5) - 15A-B2B';
// //   const ECOAB2B_HEADERS = [
// //     'Supplier GSTIN/UIN', 'Supplier Name', 'Recipient GSTIN/UIN', 'Recipient Name',
// //     'Original Document Number', 'Original Document Date', 'Revised Document Number', 'Revised Document Date',
// //     'Value of supplies made', 'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
// //   ];
// //   const ECOAB2B_NUMERIC = [8, 11, 12];
// //   const ecoab2bCells = (row) => [
// //     row.supplierGstin, row.supplierName, row.recipientGstin, row.recipientName,
// //     row.originalDocumentNo, b2bSezDate(row.originalDocumentDate), row.revisedDocumentNo, b2bSezDate(row.revisedDocumentDate),
// //     amount(row.value), row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// //   ];

// //   function exportEcoab2b() {
// //     download('gst-summary-ecoab2b.xls', toXlsHtml(
// //       ECOAB2B_TITLE,
// //       ECOAB2B_HEADERS,
// //       ecoab2bRows.map(ecoab2bCells),
// //       ECOAB2B_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* ECOURP2C tab: the ECOB2C rows, shown only when the supplier (location /
// //      business) has no GSTIN. Data: /api/reports/gst-summary-ecourp2c. */
// //   const loadEcourp2c = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setEcourp2cRows([]);
// //       setEcourp2cTotals({});
// //       setEcourp2cRegistered(false);
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setEcourp2cLoading(true);
// //     setEcourp2cError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-ecourp2c?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the ECOURP2C summary.');
// //       setEcourp2cRows(result.rows || []);
// //       setEcourp2cTotals(result.totals || {});
// //       setEcourp2cRegistered(Boolean(result.supplierRegistered));
// //     } catch (requestError) {
// //       setEcourp2cRows([]);
// //       setEcourp2cTotals({});
// //       setEcourp2cRegistered(false);
// //       setEcourp2cError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setEcourp2cLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'ecourp2c') loadEcourp2c(); }, [tab, loadEcourp2c]);

// //   useEffect(() => {
// //     if (tab !== 'ecourp2c') return undefined;
// //     const timer = setInterval(loadEcourp2c, 30000);
// //     const onFocus = () => loadEcourp2c();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadEcourp2c]);

// //   const ECOURP2C_TITLE = 'Summary For Supplies U/s 9(5)-15-URP2C';
// //   const ECOURP2C_HEADERS = ['Place Of Supply', 'Taxable Value', 'Rate', 'Cess Amount'];
// //   const ECOURP2C_NUMERIC = [1, 2];
// //   const ecourp2cCells = (row) => [row.placeOfSupply, amount(row.taxableValue), amount(row.rate), row.cessAmount];

// //   function exportEcourp2c() {
// //     download('gst-summary-ecourp2c.xls', toXlsHtml(
// //       ECOURP2C_TITLE,
// //       ECOURP2C_HEADERS,
// //       ecourp2cRows.map(ecourp2cCells),
// //       ECOURP2C_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* ECOAB2C tab: earlier-month website orders of customers without GST whose
// //      status changed in this period - each such month's revised ECOB2C rows.
// //      Data: /api/reports/gst-summary-ecoab2c. */
// //   const loadEcoab2c = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setEcoab2cRows([]);
// //       setEcoab2cTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setEcoab2cLoading(true);
// //     setEcoab2cError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-ecoab2c?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the ECOAB2C summary.');
// //       setEcoab2cRows(result.rows || []);
// //       setEcoab2cTotals(result.totals || {});
// //     } catch (requestError) {
// //       setEcoab2cRows([]);
// //       setEcoab2cTotals({});
// //       setEcoab2cError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setEcoab2cLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'ecoab2c') loadEcoab2c(); }, [tab, loadEcoab2c]);

// //   useEffect(() => {
// //     if (tab !== 'ecoab2c') return undefined;
// //     const timer = setInterval(loadEcoab2c, 30000);
// //     const onFocus = () => loadEcoab2c();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadEcoab2c]);

// //   const ECOAB2C_TITLE = 'Summary For Supplies U/s 9(5)-15A-B2C';
// //   const ECOAB2C_HEADERS = ['Financial Year', 'Original Month', 'Supplier GSTIN/UIN', 'Supplier Name',
// //     'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount'];
// //   const ECOAB2C_NUMERIC = [5, 6];
// //   const ecoab2cCells = (row) => [row.finYear, row.originalMonth, row.supplierGstin, row.supplierName,
// //     row.placeOfSupply, amount(row.rate), amount(row.taxableValue), row.cessAmount];

// //   function exportEcoab2c() {
// //     download('gst-summary-ecoab2c.xls', toXlsHtml(
// //       ECOAB2C_TITLE,
// //       ECOAB2C_HEADERS,
// //       ecoab2cRows.map(ecoab2cCells),
// //       ECOAB2C_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* ECOAURP2B tab: the ECOAB2B rows without supplier columns, shown only when
// //      the supplier (location / business) has no GSTIN.
// //      Data: /api/reports/gst-summary-ecoaurp2b. */
// //   const loadEcoaurp2b = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setEcoaurp2bRows([]);
// //       setEcoaurp2bTotals({});
// //       setEcoaurp2bRegistered(false);
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setEcoaurp2bLoading(true);
// //     setEcoaurp2bError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-ecoaurp2b?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the ECOAURP2B summary.');
// //       setEcoaurp2bRows(result.rows || []);
// //       setEcoaurp2bTotals(result.totals || {});
// //       setEcoaurp2bRegistered(Boolean(result.supplierRegistered));
// //     } catch (requestError) {
// //       setEcoaurp2bRows([]);
// //       setEcoaurp2bTotals({});
// //       setEcoaurp2bRegistered(false);
// //       setEcoaurp2bError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setEcoaurp2bLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'ecoaurp2b') loadEcoaurp2b(); }, [tab, loadEcoaurp2b]);

// //   useEffect(() => {
// //     if (tab !== 'ecoaurp2b') return undefined;
// //     const timer = setInterval(loadEcoaurp2b, 30000);
// //     const onFocus = () => loadEcoaurp2b();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadEcoaurp2b]);

// //   const ECOAURP2B_TITLE = 'Summary For Supplies U/s 9(5)-15A-URP2B';
// //   const ECOAURP2B_HEADERS = [
// //     'Recipient GSTIN/UIN', 'Recipient Name', 'Original Document Number', 'Original Document Date',
// //     'Revised Document Number', 'Revised Document Date', 'Value of supplies made', 'Document type',
// //     'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount',
// //   ];
// //   const ECOAURP2B_NUMERIC = [6, 9, 10];
// //   const ecoaurp2bCells = (row) => [
// //     row.recipientGstin, row.recipientName, row.originalDocumentNo, b2bSezDate(row.originalDocumentDate),
// //     row.revisedDocumentNo, b2bSezDate(row.revisedDocumentDate), amount(row.value), row.documentType,
// //     row.placeOfSupply, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// //   ];

// //   function exportEcoaurp2b() {
// //     download('gst-summary-ecoaurp2b.xls', toXlsHtml(
// //       ECOAURP2B_TITLE,
// //       ECOAURP2B_HEADERS,
// //       ecoaurp2bRows.map(ecoaurp2bCells),
// //       ECOAURP2B_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* ECOAURP2C tab: the ECOAB2C rows without supplier columns, shown only when
// //      the supplier (location / business) has no GSTIN.
// //      Data: /api/reports/gst-summary-ecoaurp2c. */
// //   const loadEcoaurp2c = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setEcoaurp2cRows([]);
// //       setEcoaurp2cTotals({});
// //       setEcoaurp2cRegistered(false);
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setEcoaurp2cLoading(true);
// //     setEcoaurp2cError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-ecoaurp2c?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the ECOAURP2C summary.');
// //       setEcoaurp2cRows(result.rows || []);
// //       setEcoaurp2cTotals(result.totals || {});
// //       setEcoaurp2cRegistered(Boolean(result.supplierRegistered));
// //     } catch (requestError) {
// //       setEcoaurp2cRows([]);
// //       setEcoaurp2cTotals({});
// //       setEcoaurp2cRegistered(false);
// //       setEcoaurp2cError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setEcoaurp2cLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'ecoaurp2c') loadEcoaurp2c(); }, [tab, loadEcoaurp2c]);

// //   useEffect(() => {
// //     if (tab !== 'ecoaurp2c') return undefined;
// //     const timer = setInterval(loadEcoaurp2c, 30000);
// //     const onFocus = () => loadEcoaurp2c();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadEcoaurp2c]);

// //   const ECOAURP2C_TITLE = 'Summary For Supplies U/s 9(5)-15A-URP2C';
// //   const ECOAURP2C_HEADERS = ['Financial Year', 'Original Month', 'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount'];
// //   const ECOAURP2C_NUMERIC = [3, 4];
// //   const ecoaurp2cCells = (row) => [row.finYear, row.originalMonth, row.placeOfSupply,
// //     amount(row.rate), amount(row.taxableValue), row.cessAmount];

// //   function exportEcoaurp2c() {
// //     download('gst-summary-ecoaurp2c.xls', toXlsHtml(
// //       ECOAURP2C_TITLE,
// //       ECOAURP2C_HEADERS,
// //       ecoaurp2cRows.map(ecoaurp2cCells),
// //       ECOAURP2C_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   const loadB2cl = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setB2clRows([]);
// //       setB2clTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setB2clLoading(true);
// //     setB2clError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-b2cl?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the B2CL summary.');
// //       setB2clRows(result.rows || []);
// //       setB2clTotals(result.totals || {});
// //     } catch (requestError) {
// //       setB2clRows([]);
// //       setB2clTotals({});
// //       setB2clError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setB2clLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'b2cl') loadB2cl(); }, [tab, loadB2cl]);

// //   /* B2CL stays live too: new bills appear without pressing Search */
// //   useEffect(() => {
// //     if (tab !== 'b2cl') return undefined;
// //     const timer = setInterval(loadB2cl, 30000);
// //     const onFocus = () => loadB2cl();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadB2cl]);

// //   const B2CL_HEADERS = [
// //     'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply',
// //     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
// //   ];
// //   const B2CL_NUMERIC = [2, 4, 5, 6];
// //   const b2clCells = (row) => [
// //     row.invoiceNo, b2bDate(row.invoiceDate), amount(row.invoiceValue), row.placeOfSupply,
// //     row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
// //   ];

// //   function exportB2cl() {
// //     download('gst-summary-b2cl.xls', toXlsHtml(
// //       'Summary For B2CL(5)',
// //       B2CL_HEADERS,
// //       b2clRows.map(b2clCells),
// //       B2CL_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   const loadB2cs = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setB2csRows([]);
// //       setB2csTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setB2csLoading(true);
// //     setB2csError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-b2cs?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the B2CS summary.');
// //       setB2csRows(result.rows || []);
// //       setB2csTotals(result.totals || {});
// //     } catch (requestError) {
// //       setB2csRows([]);
// //       setB2csTotals({});
// //       setB2csError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setB2csLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'b2cs') loadB2cs(); }, [tab, loadB2cs]);

// //   /* B2CS stays live too: new bills appear without pressing Search */
// //   useEffect(() => {
// //     if (tab !== 'b2cs') return undefined;
// //     const timer = setInterval(loadB2cs, 30000);
// //     const onFocus = () => loadB2cs();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadB2cs]);

// //   const B2CS_HEADERS = [
// //     'Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value',
// //     'Cess Amount', 'E-Commerce GSTIN',
// //   ];
// //   const B2CS_NUMERIC = [3, 4];
// //   const b2csCells = (row) => [
// //     row.type, row.placeOfSupply, row.applicablePct, amount(row.rate), amount(row.taxableValue),
// //     row.cessAmount, row.ecommerceGstin,
// //   ];

// //   function exportB2cs() {
// //     download('gst-summary-b2cs.xls', toXlsHtml(
// //       'Summary For B2CS(7)',
// //       B2CS_HEADERS,
// //       b2csRows.map(b2csCells),
// //       B2CS_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   const loadCdnr = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setCdnrRows([]);
// //       setCdnrTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setCdnrLoading(true);
// //     setCdnrError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-cdnr?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the CDNR summary.');
// //       setCdnrRows(result.rows || []);
// //       setCdnrTotals(result.totals || {});
// //     } catch (requestError) {
// //       setCdnrRows([]);
// //       setCdnrTotals({});
// //       setCdnrError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setCdnrLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'cdnr') loadCdnr(); }, [tab, loadCdnr]);

// //   /* CDNR stays live too: new returns appear without pressing Search */
// //   useEffect(() => {
// //     if (tab !== 'cdnr') return undefined;
// //     const timer = setInterval(loadCdnr, 30000);
// //     const onFocus = () => loadCdnr();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadCdnr]);

// //   const CDNR_HEADERS = [
// //     'GSTIN/UIN of Recipient', 'Receiver Name', 'Note Number', 'Note Date', 'Note Type',
// //     'Place Of Supply', 'Reverse Charge', 'Note Supply Type', 'Note Value',
// //     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
// //   ];
// //   const CDNR_NUMERIC = [8, 10, 11];
// //   const cdnrCells = (row) => [
// //     row.gstin, row.receiverName, row.noteNo, b2bDate(row.noteDate), row.noteType,
// //     row.placeOfSupply, row.reverseCharge, row.noteSupplyType, amount(row.noteValue),
// //     row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// //   ];

// //   function exportCdnr() {
// //     download('gst-summary-cdnr.xls', toXlsHtml(
// //       'Summary For CDNR(9B)',
// //       CDNR_HEADERS,
// //       cdnrRows.map(cdnrCells),
// //       CDNR_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   const loadCdnur = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setCdnurRows([]);
// //       setCdnurTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setCdnurLoading(true);
// //     setCdnurError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-cdnur?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the CDNUR summary.');
// //       setCdnurRows(result.rows || []);
// //       setCdnurTotals(result.totals || {});
// //     } catch (requestError) {
// //       setCdnurRows([]);
// //       setCdnurTotals({});
// //       setCdnurError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setCdnurLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'cdnur') loadCdnur(); }, [tab, loadCdnur]);

// //   /* CDNUR stays live too: new returns appear without pressing Search */
// //   useEffect(() => {
// //     if (tab !== 'cdnur') return undefined;
// //     const timer = setInterval(loadCdnur, 30000);
// //     const onFocus = () => loadCdnur();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadCdnur]);

// //   const CDNUR_HEADERS = [
// //     'UR Type', 'Note Number', 'Note Date', 'Note Type', 'Place Of Supply', 'Note Value',
// //     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
// //   ];
// //   const CDNUR_NUMERIC = [5, 7, 8];
// //   const cdnurCells = (row) => [
// //     row.urType, row.noteNo, b2bDate(row.noteDate), row.noteType, row.placeOfSupply,
// //     amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
// //   ];

// //   function exportCdnur() {
// //     download('gst-summary-cdnur.xls', toXlsHtml(
// //       'Summary For CDNUR(9B)',
// //       CDNUR_HEADERS,
// //       cdnurRows.map(cdnurCells),
// //       CDNUR_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   const loadExemp = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setExempRows([]);
// //       setExempTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setExempLoading(true);
// //     setExempError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-exemp?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the EXEMP summary.');
// //       setExempRows(result.rows || []);
// //       setExempTotals(result.totals || {});
// //     } catch (requestError) {
// //       setExempRows([]);
// //       setExempTotals({});
// //       setExempError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setExempLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'exemp') loadExemp(); }, [tab, loadExemp]);

// //   /* EXEMP stays live too: new bills appear without pressing Search */
// //   useEffect(() => {
// //     if (tab !== 'exemp') return undefined;
// //     const timer = setInterval(loadExemp, 30000);
// //     const onFocus = () => loadExemp();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadExemp]);

// //   const EXEMP_HEADERS = [
// //     'Description', 'Nil Rated Supplies', 'Exempted (other than nil rated/non GST supply )', 'Non-GST supplies',
// //   ];
// //   const EXEMP_NUMERIC = [1, 2, 3];
// //   const exempCells = (row) => [
// //     row.description, amount(row.nilRated), amount(row.exempted), amount(row.nonGst),
// //   ];
// //   const EXEMP_TITLE = 'Summary For Nil rated, exempted and non GST outward supplies (8)';

// //   function exportExemp() {
// //     download('gst-summary-exemp.xls', toXlsHtml(
// //       EXEMP_TITLE,
// //       EXEMP_HEADERS,
// //       exempRows.map(exempCells),
// //       EXEMP_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   const loadHsn = useCallback(async () => {
// //     if (!business || !applied.fromDate || !applied.toDate) {
// //       setHsnRows([]);
// //       setHsnTotals({});
// //       return;
// //     }
// //     const params = new URLSearchParams({
// //       business,
// //       location: (isLocationLocked ? location : applied.location) || '',
// //       finYear: finYear || '',
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //     });
// //     setHsnLoading(true);
// //     setHsnError('');
// //     try {
// //       const response = await fetch(`/api/reports/gst-summary-hsn?${params}`, { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not load the HSN summary.');
// //       setHsnRows(result.rows || []);
// //       setHsnTotals(result.totals || {});
// //     } catch (requestError) {
// //       setHsnRows([]);
// //       setHsnTotals({});
// //       setHsnError(requestError.message || 'Could not reach the server.');
// //     } finally {
// //       setHsnLoading(false);
// //     }
// //   }, [business, applied, finYear, isLocationLocked, location]);

// //   useEffect(() => { if (tab === 'hsn') loadHsn(); }, [tab, loadHsn]);

// //   /* HSN stays live too: new bills appear without pressing Search */
// //   useEffect(() => {
// //     if (tab !== 'hsn') return undefined;
// //     const timer = setInterval(loadHsn, 30000);
// //     const onFocus = () => loadHsn();
// //     window.addEventListener('focus', onFocus);
// //     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
// //   }, [tab, loadHsn]);

// //   const HSN_HEADERS = [
// //     'Type', 'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate',
// //     'Taxable Value', 'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
// //   ];
// //   const HSN_NUMERIC = [4, 5, 6, 7, 8, 9, 10];
// //   const hsnCells = (row) => [
// //     row.type, row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue),
// //     amount(row.rate), amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax),
// //     amount(row.stateTax), row.cessAmount,
// //   ];

// //   function exportHsn() {
// //     download('gst-summary-hsn.xls', toXlsHtml(
// //       'Summary For HSN(12)',
// //       HSN_HEADERS,
// //       hsnRows.map(hsnCells),
// //       HSN_NUMERIC
// //     ), 'application/vnd.ms-excel');
// //   }

// //   /* JSON download for the DOCS / B2B / B2CL / HSN tabs (user, 09-12-2026):
// //      the rows exactly as shown, keyed by column name; numeric columns stay
// //      numbers, blank cells stay "". */
// //   function downloadJson(fileName, title, headers, numericIndexes, cellRows) {
// //     const rowsOut = cellRows.map((cells) => Object.fromEntries(headers.map((header, index) => {
// //       const value = cells[index];
// //       const isNumber = numericIndexes.includes(index) && value !== '' && value !== null && value !== undefined
// //         && Number.isFinite(Number(value));
// //       return [header, isNumber ? Number(value) : (value ?? '')];
// //     })));
// //     const payload = {
// //       report: title,
// //       fromDate: applied.fromDate,
// //       toDate: applied.toDate,
// //       generatedAt: new Date().toISOString(),
// //       count: rowsOut.length,
// //       rows: rowsOut,
// //     };
// //     download(fileName, JSON.stringify(payload, null, 2), 'application/json');
// //   }

// //   const DOCS_HEADERS = ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'];
// //   const docsJson = () => downloadJson('gst-summary-docs.json',
// //     'Summary of documents issued during the tax period (13)', DOCS_HEADERS, [3, 4],
// //     docRows.map((row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled]));
// //   const b2bJson = () => downloadJson('gst-summary-b2b.json', 'Summary For B2B(4)',
// //     B2B_HEADERS, [4, 7, 10, 11], b2bRows.map(b2bCells));
// //   const b2bSezJson = () => downloadJson('gst-summary-b2b-sez-de.json', B2B_SEZ_TITLE,
// //     B2B_SEZ_HEADERS, [4, 7, 10, 11], b2bSezRows.map(b2bSezCells));
// //   const b2baJson = () => downloadJson('gst-summary-b2ba.json', B2BA_TITLE,
// //     B2BA_HEADERS, B2BA_NUMERIC, b2baRows.map(b2baCells));
// //   const b2claJson = () => downloadJson('gst-summary-b2cla.json', B2CLA_TITLE,
// //     B2CLA_HEADERS, B2CLA_NUMERIC, b2claRows.map(b2claCells));
// //   const b2csaJson = () => downloadJson('gst-summary-b2csa.json', B2CSA_TITLE,
// //     B2CSA_HEADERS, B2CSA_NUMERIC, b2csaRows.map(b2csaCells));
// //   const cdnraJson = () => downloadJson('gst-summary-cdnra.json', CDNRA_TITLE,
// //     CDNRA_HEADERS, CDNRA_NUMERIC, cdnraRows.map(cdnraCells));
// //   const hsnB2bJson = () => downloadJson('gst-summary-hsn-b2b.json', HSN_B2B_TITLE,
// //     HSN_B2B_HEADERS, HSN_B2B_NUMERIC, hsnB2bRows.map(hsnB2bCells));
// //   const hsnB2cJson = () => downloadJson('gst-summary-hsn-b2c.json', HSN_B2C_TITLE,
// //     HSN_B2C_HEADERS, HSN_B2C_NUMERIC, hsnB2cRows.map(hsnB2cCells));
// //   const cdnuraJson = () => downloadJson('gst-summary-cdnura.json', CDNURA_TITLE,
// //     CDNURA_HEADERS, CDNURA_NUMERIC, cdnuraRows.map(cdnuraCells));
// //   const ecoJson = () => downloadJson('gst-summary-eco.json', ECO_TITLE,
// //     ECO_HEADERS, ECO_NUMERIC, ecoRows.map(ecoCells));
// //   const ecoaJson = () => downloadJson('gst-summary-ecoa.json', ECOA_TITLE,
// //     ECOA_HEADERS, ECOA_NUMERIC, ecoaRows.map(ecoaCells));
// //   const ecob2bJson = () => downloadJson('gst-summary-ecob2b.json', ECOB2B_TITLE,
// //     ECOB2B_HEADERS, ECOB2B_NUMERIC, ecob2bRows.map(ecob2bCells));
// //   const ecourp2bJson = () => downloadJson('gst-summary-ecourp2b.json', ECOURP2B_TITLE,
// //     ECOURP2B_HEADERS, ECOURP2B_NUMERIC, ecourp2bRows.map(ecourp2bCells));
// //   const ecob2cJson = () => downloadJson('gst-summary-ecob2c.json', ECOB2C_TITLE,
// //     ECOB2C_HEADERS, ECOB2C_NUMERIC, ecob2cRows.map(ecob2cCells));
// //   const ecoab2bJson = () => downloadJson('gst-summary-ecoab2b.json', ECOAB2B_TITLE,
// //     ECOAB2B_HEADERS, ECOAB2B_NUMERIC, ecoab2bRows.map(ecoab2bCells));
// //   const ecourp2cJson = () => downloadJson('gst-summary-ecourp2c.json', ECOURP2C_TITLE,
// //     ECOURP2C_HEADERS, ECOURP2C_NUMERIC, ecourp2cRows.map(ecourp2cCells));
// //   const ecoab2cJson = () => downloadJson('gst-summary-ecoab2c.json', ECOAB2C_TITLE,
// //     ECOAB2C_HEADERS, ECOAB2C_NUMERIC, ecoab2cRows.map(ecoab2cCells));
// //   const ecoaurp2bJson = () => downloadJson('gst-summary-ecoaurp2b.json', ECOAURP2B_TITLE,
// //     ECOAURP2B_HEADERS, ECOAURP2B_NUMERIC, ecoaurp2bRows.map(ecoaurp2bCells));
// //   const ecoaurp2cJson = () => downloadJson('gst-summary-ecoaurp2c.json', ECOAURP2C_TITLE,
// //     ECOAURP2C_HEADERS, ECOAURP2C_NUMERIC, ecoaurp2cRows.map(ecoaurp2cCells));
// //   const b2clJson = () => downloadJson('gst-summary-b2cl.json', 'Summary For B2CL(5)',
// //     B2CL_HEADERS, B2CL_NUMERIC, b2clRows.map(b2clCells));
// //   const b2csJson = () => downloadJson('gst-summary-b2cs.json', 'Summary For B2CS(7)',
// //     B2CS_HEADERS, B2CS_NUMERIC, b2csRows.map(b2csCells));
// //   const cdnrJson = () => downloadJson('gst-summary-cdnr.json', 'Summary For CDNR(9B)',
// //     CDNR_HEADERS, CDNR_NUMERIC, cdnrRows.map(cdnrCells));
// //   const cdnurJson = () => downloadJson('gst-summary-cdnur.json', 'Summary For CDNUR(9B)',
// //     CDNUR_HEADERS, CDNUR_NUMERIC, cdnurRows.map(cdnurCells));
// //   const exempJson = () => downloadJson('gst-summary-exemp.json', EXEMP_TITLE,
// //     EXEMP_HEADERS, EXEMP_NUMERIC, exempRows.map(exempCells));
// //   const hsnJson = () => downloadJson('gst-summary-hsn.json', 'Summary For HSN(12)',
// //     HSN_HEADERS, HSN_NUMERIC, hsnRows.map(hsnCells));

// //   function exportDocs() {
// //     download('gst-summary-docs.xls', toXlsHtml(
// //       'Summary of documents issued during the tax period (13)',
// //       ['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled'],
// //       docRows.map((row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled]),
// //       [3, 4]
// //     ), 'application/vnd.ms-excel');
// //   }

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
// //       <div className="mb-3 flex flex-wrap items-start gap-4">
// //         <div>
// //           <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
// //             <Icon name="file" size={18} /> GST Summary Report
// //           </h2>
// //           <p className="text-[13px] text-inkmuted">GST-wise net sales, taxable value and the IGST / CGST / SGST split, per source.</p>
// //         </div>
// //         <div className="flex min-w-0 flex-1 flex-wrap justify-end gap-2">
// //           <button type="button" className={showDocs ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'docs' ? '' : 'docs'))}
// //             title={showDocs ? 'Back to the GST summary' : 'Summary of documents issued during the tax period'}>
// //             <Icon name="file" size={14} /> DOCS
// //           </button>
// //           {/* <button type="button" className={tab === 'b2b' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'b2b' ? '' : 'b2b'))}
// //             title={tab === 'b2b' ? 'Back to the GST summary' : 'B2B invoices of registered customers'}>
// //             <Icon name="file" size={14} /> B2B
// //           </button> */}
// //           <button type="button" className={tab === 'b2bsez' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'b2bsez' ? '' : 'b2bsez'))}
// //             title={tab === 'b2bsez' ? 'Back to the GST summary' : 'B2B, SEZ, DE supplies (GSTR-1 b2b,sez,de sheet)'}>
// //             <Icon name="file" size={14} /> B2B,SEZ,DE
// //           </button>
// //           <button type="button" className={tab === 'b2ba' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'b2ba' ? '' : 'b2ba'))}
// //             title={tab === 'b2ba' ? 'Back to the GST summary' : 'Amended B2B invoices (earlier-month bills edited in this period)'}>
// //             <Icon name="file" size={14} /> B2BA
// //           </button>
// //           <button type="button" className={tab === 'b2cl' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'b2cl' ? '' : 'b2cl'))}
// //             title={tab === 'b2cl' ? 'Back to the GST summary' : 'Inter-state un-registered customer bills above 1,00,000'}>
// //             <Icon name="file" size={14} /> B2CL
// //           </button>
// //           <button type="button" className={tab === 'b2cla' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'b2cla' ? '' : 'b2cla'))}
// //             title={tab === 'b2cla' ? 'Back to the GST summary' : 'Amended B2C Large: inter-state un-registered bills above 1,00,000 edited in this period'}>
// //             <Icon name="file" size={14} /> B2CLA
// //           </button>
// //           <button type="button" className={tab === 'b2cs' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'b2cs' ? '' : 'b2cs'))}
// //             title={tab === 'b2cs' ? 'Back to the GST summary' : 'Walk-in and un-registered bills: intra-state any value, inter-state up to 1,00,000'}>
// //             <Icon name="file" size={14} /> B2CS
// //           </button>
// //           <button type="button" className={tab === 'b2csa' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'b2csa' ? '' : 'b2csa'))}
// //             title={tab === 'b2csa' ? 'Back to the GST summary' : 'Amended B2C Small: earlier-month walk-in / un-registered bills edited in this period'}>
// //             <Icon name="file" size={14} /> B2CSA
// //           </button>
// //           <button type="button" className={tab === 'cdnr' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'cdnr' ? '' : 'cdnr'))}
// //             title={tab === 'cdnr' ? 'Back to the GST summary' : 'Credit notes (returns) of registered customers'}>
// //             <Icon name="file" size={14} /> CDNR
// //           </button>
// //           <button type="button" className={tab === 'cdnra' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'cdnra' ? '' : 'cdnra'))}
// //             title={tab === 'cdnra' ? 'Back to the GST summary' : 'Amended credit notes of registered customers (earlier-month notes edited in this period)'}>
// //             <Icon name="file" size={14} /> CDNRA
// //           </button>
// //           <button type="button" className={tab === 'cdnur' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'cdnur' ? '' : 'cdnur'))}
// //             title={tab === 'cdnur' ? 'Back to the GST summary' : 'Credit notes (returns) of un-registered customers on inter-state bills above 1,00,000'}>
// //             <Icon name="file" size={14} /> CDNUR
// //           </button> 
// //           <button type="button" className={tab === 'cdnura' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'cdnura' ? '' : 'cdnura'))}
// //             title={tab === 'cdnura' ? 'Back to the GST summary' : 'Amended credit notes of un-registered customers (earlier-month notes edited in this period)'}>
// //             <Icon name="file" size={14} /> CDNURA
// //           </button>
// //           {/* <button type="button" className={tab === 'exemp' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'exemp' ? '' : 'exemp'))}
// //             title={tab === 'exemp' ? 'Back to the GST summary' : 'Nil rated, exempted and non-GST supplies'}>
// //             <Icon name="file" size={14} /> EXEMP
// //           </button> */}
// //           {/* <button type="button" className={tab === 'hsn' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'hsn' ? '' : 'hsn'))}
// //             title={tab === 'hsn' ? 'Back to the GST summary' : 'HSN-wise summary (B2B / B2C)'}>
// //             <Icon name="file" size={14} /> HSN
// //           </button> */}
// //           <button type="button" className={tab === 'hsnb2b' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'hsnb2b' ? '' : 'hsnb2b'))}
// //             title={tab === 'hsnb2b' ? 'Back to the GST summary' : 'HSN summary of B2B supplies (registered customers with a GST number)'}>
// //             <Icon name="file" size={14} /> HSN(B2B)
// //           </button>
// //           <button type="button" className={tab === 'hsnb2c' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'hsnb2c' ? '' : 'hsnb2c'))}
// //             title={tab === 'hsnb2c' ? 'Back to the GST summary' : 'HSN summary of B2C supplies (walk-in, un-registered, registered without GST number)'}>
// //             <Icon name="file" size={14} /> HSN(B2C)
// //           </button>
// //           <button type="button" className={tab === 'eco' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'eco' ? '' : 'eco'))}
// //             title={tab === 'eco' ? 'Back to the GST summary' : 'Supplies through the e-commerce website'}>
// //             <Icon name="file" size={14} /> ECO
// //           </button>
// //           <button type="button" className={tab === 'ecoa' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'ecoa' ? '' : 'ecoa'))}
// //             title={tab === 'ecoa' ? 'Back to the GST summary' : 'Amended supplies through the e-commerce website (earlier months changed in this period)'}>
// //             <Icon name="file" size={14} /> ECOA
// //           </button>
// //           <button type="button" className={tab === 'ecob2b' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'ecob2b' ? '' : 'ecob2b'))}
// //             title={tab === 'ecob2b' ? 'Back to the GST summary' : 'E-commerce website orders of customers with a GST number (u/s 9(5) B2B)'}>
// //             <Icon name="file" size={14} /> ECOB2B
// //           </button>
// //           <button type="button" className={tab === 'ecourp2b' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'ecourp2b' ? '' : 'ecourp2b'))}
// //             title={tab === 'ecourp2b' ? 'Back to the GST summary' : 'E-commerce website orders to GST customers when the supplier has no GSTIN (u/s 9(5) URP2B)'}>
// //             <Icon name="file" size={14} /> ECOURP2B
// //           </button>
// //           <button type="button" className={tab === 'ecob2c' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'ecob2c' ? '' : 'ecob2c'))}
// //             title={tab === 'ecob2c' ? 'Back to the GST summary' : 'E-commerce website orders of customers without a GST number (u/s 9(5) B2C)'}>
// //             <Icon name="file" size={14} /> ECOB2C
// //           </button>
// //           <button type="button" className={tab === 'ecoab2b' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'ecoab2b' ? '' : 'ecoab2b'))}
// //             title={tab === 'ecoab2b' ? 'Back to the GST summary' : 'Amended u/s 9(5) B2B: earlier-month website orders of GST customers changed in this period'}>
// //             <Icon name="file" size={14} /> ECOAB2B
// //           </button>
// //           <button type="button" className={tab === 'ecourp2c' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'ecourp2c' ? '' : 'ecourp2c'))}
// //             title={tab === 'ecourp2c' ? 'Back to the GST summary' : 'E-commerce website orders to customers without GST when the supplier has no GSTIN (u/s 9(5) URP2C)'}>
// //             <Icon name="file" size={14} /> ECOURP2C
// //           </button>
// //           <button type="button" className={tab === 'ecoab2c' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'ecoab2c' ? '' : 'ecoab2c'))}
// //             title={tab === 'ecoab2c' ? 'Back to the GST summary' : 'Amended u/s 9(5) B2C: earlier-month website orders of customers without GST changed in this period'}>
// //             <Icon name="file" size={14} /> ECOAB2C
// //           </button>
// //           <button type="button" className={tab === 'ecoaurp2b' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'ecoaurp2b' ? '' : 'ecoaurp2b'))}
// //             title={tab === 'ecoaurp2b' ? 'Back to the GST summary' : 'Amended u/s 9(5) URP2B: earlier-month GST-customer website orders changed in this period, when the supplier has no GSTIN'}>
// //             <Icon name="file" size={14} /> ECOAURP2B
// //           </button>
// //           <button type="button" className={tab === 'ecoaurp2c' ? 'btn btn-primary' : 'btn'}
// //             onClick={() => setTab((current) => (current === 'ecoaurp2c' ? '' : 'ecoaurp2c'))}
// //             title={tab === 'ecoaurp2c' ? 'Back to the GST summary' : 'Amended u/s 9(5) URP2C: earlier-month website orders of customers without GST changed in this period, when the supplier has no GSTIN'}>
// //             <Icon name="file" size={14} /> ECOAURP2C
// //           </button>
// //         </div>
// //       </div>

// //       <section className="card">
// //         <div className="card-head"><span className="card-title">GST Summary Report</span></div>
// //         <div className="card-body">
// //           {error && <div className="flash flash-err mb-3">{error}</div>}
// //           {/* <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
// //             <span className="text-[12px] text-ink">Report Type:</span>
// //             {TYPES.map((type) => (
// //               <label key={type} className="flex items-center gap-1.5 text-[12px] text-ink">
// //                 <input type="checkbox" checked={selectedTypes.includes(type)} onChange={() => toggleType(type)} />
// //                 {type}
// //               </label>
// //             ))}
// //           </div> */}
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

// //       {showDocs ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> Summary of documents issued during the tax period</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportDocs} disabled={!docRows.length || docsLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={docsJson} disabled={!docRows.length || docsLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh documents summary" onClick={loadDocs} disabled={docsLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {docsError && <div className="flash flash-err m-3">{docsError}</div>}
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">NATURE OF DOCUMENT</th>
// //                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">SR. NO. FROM</th>
// //                   <th className="border-b border-line px-2.5 py-2 text-left font-semibold text-ink">SR. NO. TO</th>
// //                   <th className="border-b border-line px-2.5 py-2 text-right font-semibold text-ink">TOTAL NUMBER</th>
// //                   <th className="border-b border-line px-2.5 py-2 text-right font-semibold text-ink">CANCELLED</th>
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {docsLoading ? (
// //                   <tr><td colSpan={5} className="dt-empty">Loading documents summary...</td></tr>
// //                 ) : docRows.length ? docRows.map((row, index) => (
// //                   <tr key={row._id} className={index % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     <td className="border-b border-line px-2.5 py-2 text-left text-ink">{row.nature}</td>
// //                     <td className="border-b border-line px-2.5 py-2 text-left text-inkmuted">{row.fromNo}</td>
// //                     <td className="border-b border-line px-2.5 py-2 text-left text-inkmuted">{row.toNo}</td>
// //                     <td className="border-b border-line px-2.5 py-2 text-right text-inkmuted">{row.totalNumber || ''}</td>
// //                     <td className="border-b border-line px-2.5 py-2 text-right text-inkmuted">{row.totalNumber ? row.cancelled : ''}</td>
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={5} className="dt-empty">No documents found for the selected filters.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'b2b' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> Summary For B2B</span>
// //             <span className="pill pill-blue">{b2bTotals.invoices || 0} invoices</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportB2b} disabled={!b2bRows.length || b2bLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={b2bJson} disabled={!b2bRows.length || b2bLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh B2B summary" onClick={loadB2b} disabled={b2bLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {b2bError && <div className="flash flash-err m-3">{b2bError}</div>}
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {B2B_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {b2bLoading && !b2bRows.length ? (
// //                   <tr><td colSpan={B2B_HEADERS.length} className="dt-empty">Loading B2B summary...</td></tr>
// //                 ) : b2bRows.length ? b2bRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {b2bCells(row).map((cell, index) => (
// //                       <td key={B2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={B2B_HEADERS.length} className="dt-empty">No registered-customer invoices found for the selected filters.</td></tr>
// //                 )}
// //               </tbody>
// //               {b2bRows.length > 0 && (
// //                 <tfoot>
// //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// //                     <td className="border-t border-line px-2.5 py-2">Recipients: {b2bTotals.recipients || 0}</td>
// //                     <td className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2">Invoices: {b2bTotals.invoices || 0}</td>
// //                     <td className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2bTotals.invoiceValue)}</td>
// //                     <td colSpan={6} className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2bTotals.taxableValue)}</td>
// //                     <td className="border-t border-line px-2.5 py-2" />
// //                   </tr>
// //                 </tfoot>
// //               )}
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'b2bsez' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {B2B_SEZ_TITLE}</span>
// //             <span className="pill pill-blue">{b2bSezTotals.invoices || 0} invoices</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportB2bSez} disabled={!b2bSezRows.length || b2bSezLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={b2bSezJson} disabled={!b2bSezRows.length || b2bSezLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh B2B, SEZ, DE summary" onClick={loadB2bSez} disabled={b2bSezLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {b2bSezError && <div className="flash flash-err m-3">{b2bSezError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
// //             {[
// //               ['No. of Recipients', b2bSezTotals.recipients || 0],
// //               ['No. of Invoices', b2bSezTotals.invoices || 0],
// //               ['Total Invoice Value', amount(b2bSezTotals.invoiceValue)],
// //               ['Total Taxable Value', amount(b2bSezTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {B2B_SEZ_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {b2bSezLoading && !b2bSezRows.length ? (
// //                   <tr><td colSpan={B2B_SEZ_HEADERS.length} className="dt-empty">Loading B2B, SEZ, DE summary...</td></tr>
// //                 ) : b2bSezRows.length ? b2bSezRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {b2bSezCells(row).map((cell, index) => (
// //                       <td key={B2B_SEZ_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={B2B_SEZ_HEADERS.length} className="dt-empty">No registered-customer invoices found for the selected filters.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'b2ba' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {B2BA_TITLE}</span>
// //             <span className="pill pill-blue">{b2baTotals.invoices || 0} invoices</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportB2ba} disabled={!b2baRows.length || b2baLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={b2baJson} disabled={!b2baRows.length || b2baLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh B2BA summary" onClick={loadB2ba} disabled={b2baLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {b2baError && <div className="flash flash-err m-3">{b2baError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
// //             {[
// //               ['No. of Recipients', b2baTotals.recipients || 0],
// //               ['No. of Invoices', b2baTotals.invoices || 0],
// //               ['Total Invoice Value', amount(b2baTotals.invoiceValue)],
// //               ['Total Taxable Value', amount(b2baTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
// //                   <th colSpan={11} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
// //                 </tr>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {B2BA_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2BA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {b2baLoading && !b2baRows.length ? (
// //                   <tr><td colSpan={B2BA_HEADERS.length} className="dt-empty">Loading B2BA summary...</td></tr>
// //                 ) : b2baRows.length ? b2baRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {b2baCells(row).map((cell, index) => (
// //                       <td key={B2BA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2BA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={B2BA_HEADERS.length} className="dt-empty">No amended registered-customer invoices for the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'b2cl' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> Summary For B2CL</span>
// //             <span className="pill pill-blue">{b2clTotals.invoices || 0} invoices</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportB2cl} disabled={!b2clRows.length || b2clLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={b2clJson} disabled={!b2clRows.length || b2clLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh B2CL summary" onClick={loadB2cl} disabled={b2clLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {b2clError && <div className="flash flash-err m-3">{b2clError}</div>}
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {B2CL_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CL_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {b2clLoading && !b2clRows.length ? (
// //                   <tr><td colSpan={B2CL_HEADERS.length} className="dt-empty">Loading B2CL summary...</td></tr>
// //                 ) : b2clRows.length ? b2clRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {b2clCells(row).map((cell, index) => (
// //                       <td key={B2CL_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CL_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={B2CL_HEADERS.length} className="dt-empty">No un-registered customer bills above 50,000 for the selected filters.</td></tr>
// //                 )}
// //               </tbody>
// //               {b2clRows.length > 0 && (
// //                 <tfoot>
// //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// //                     <td className="border-t border-line px-2.5 py-2">Invoices: {b2clTotals.invoices || 0}</td>
// //                     <td className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2clTotals.invoiceValue)}</td>
// //                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2clTotals.taxableValue)}</td>
// //                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
// //                   </tr>
// //                 </tfoot>
// //               )}
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'b2cla' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {B2CLA_TITLE}</span>
// //             <span className="pill pill-blue">{b2claTotals.invoices || 0} invoices</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportB2cla} disabled={!b2claRows.length || b2claLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={b2claJson} disabled={!b2claRows.length || b2claLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh B2CLA summary" onClick={loadB2cla} disabled={b2claLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {b2claError && <div className="flash flash-err m-3">{b2claError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4">
// //             {[
// //               ['No. of Invoices', b2claTotals.invoices || 0],
// //               ['Total Inv Value', amount(b2claTotals.invoiceValue)],
// //               ['Total Taxable Value', amount(b2claTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   <th colSpan={3} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
// //                   <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
// //                 </tr>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {B2CLA_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CLA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {b2claLoading && !b2claRows.length ? (
// //                   <tr><td colSpan={B2CLA_HEADERS.length} className="dt-empty">Loading B2CLA summary...</td></tr>
// //                 ) : b2claRows.length ? b2claRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {b2claCells(row).map((cell, index) => (
// //                       <td key={B2CLA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CLA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={B2CLA_HEADERS.length} className="dt-empty">No amended inter-state un-registered invoices above 1,00,000 for the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'b2cs' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> Summary For B2CS</span>
// //             <span className="pill pill-blue">{b2csTotals.bills || 0} bills</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportB2cs} disabled={!b2csRows.length || b2csLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={b2csJson} disabled={!b2csRows.length || b2csLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh B2CS summary" onClick={loadB2cs} disabled={b2csLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {b2csError && <div className="flash flash-err m-3">{b2csError}</div>}
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {B2CS_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CS_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {b2csLoading && !b2csRows.length ? (
// //                   <tr><td colSpan={B2CS_HEADERS.length} className="dt-empty">Loading B2CS summary...</td></tr>
// //                 ) : b2csRows.length ? b2csRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {b2csCells(row).map((cell, index) => (
// //                       <td key={B2CS_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CS_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={B2CS_HEADERS.length} className="dt-empty">No walk-in or un-registered bills up to 50,000 for the selected filters.</td></tr>
// //                 )}
// //               </tbody>
// //               {b2csRows.length > 0 && (
// //                 <tfoot>
// //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// //                     <td className="border-t border-line px-2.5 py-2">Total</td>
// //                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2csTotals.taxableValue)}</td>
// //                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
// //                   </tr>
// //                 </tfoot>
// //               )}
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'b2csa' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {B2CSA_TITLE}</span>
// //             <span className="pill pill-blue">{b2csaTotals.bills || 0} bills</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportB2csa} disabled={!b2csaRows.length || b2csaLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={b2csaJson} disabled={!b2csaRows.length || b2csaLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh B2CSA summary" onClick={loadB2csa} disabled={b2csaLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {b2csaError && <div className="flash flash-err m-3">{b2csaError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px]">
// //             {[
// //               ['Total Taxable Value', amount(b2csaTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   <th colSpan={2} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
// //                   <th colSpan={7} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
// //                 </tr>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {B2CSA_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CSA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {b2csaLoading && !b2csaRows.length ? (
// //                   <tr><td colSpan={B2CSA_HEADERS.length} className="dt-empty">Loading B2CSA summary...</td></tr>
// //                 ) : b2csaRows.length ? b2csaRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {b2csaCells(row).map((cell, index) => (
// //                       <td key={B2CSA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CSA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={B2CSA_HEADERS.length} className="dt-empty">No amended B2C small bills for the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'cdnr' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> Summary For CDNR</span>
// //             <span className="pill pill-blue">{cdnrTotals.notes || 0} notes</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportCdnr} disabled={!cdnrRows.length || cdnrLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={cdnrJson} disabled={!cdnrRows.length || cdnrLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh CDNR summary" onClick={loadCdnr} disabled={cdnrLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {cdnrError && <div className="flash flash-err m-3">{cdnrError}</div>}
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {CDNR_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {cdnrLoading && !cdnrRows.length ? (
// //                   <tr><td colSpan={CDNR_HEADERS.length} className="dt-empty">Loading CDNR summary...</td></tr>
// //                 ) : cdnrRows.length ? cdnrRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {cdnrCells(row).map((cell, index) => (
// //                       <td key={CDNR_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={CDNR_HEADERS.length} className="dt-empty">No credit notes of registered customers for the selected filters.</td></tr>
// //                 )}
// //               </tbody>
// //               {cdnrRows.length > 0 && (
// //                 <tfoot>
// //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// //                     <td className="border-t border-line px-2.5 py-2">Recipients: {cdnrTotals.recipients || 0}</td>
// //                     <td className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2">Notes: {cdnrTotals.notes || 0}</td>
// //                     <td colSpan={5} className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnrTotals.noteValue)}</td>
// //                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnrTotals.taxableValue)}</td>
// //                     <td className="border-t border-line px-2.5 py-2" />
// //                   </tr>
// //                 </tfoot>
// //               )}
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'cdnra' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {CDNRA_TITLE}</span>
// //             <span className="pill pill-blue">{cdnraTotals.notes || 0} notes</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportCdnra} disabled={!cdnraRows.length || cdnraLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={cdnraJson} disabled={!cdnraRows.length || cdnraLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh CDNRA summary" onClick={loadCdnra} disabled={cdnraLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {cdnraError && <div className="flash flash-err m-3">{cdnraError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
// //             {[
// //               ['No. of Recipients', cdnraTotals.recipients || 0],
// //               ['No. of Notes/Vouchers', cdnraTotals.notes || 0],
// //               ['Total Note Value', amount(cdnraTotals.noteValue)],
// //               ['Total Taxable Value', amount(cdnraTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
// //                   <th colSpan={11} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
// //                 </tr>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {CDNRA_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNRA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {cdnraLoading && !cdnraRows.length ? (
// //                   <tr><td colSpan={CDNRA_HEADERS.length} className="dt-empty">Loading CDNRA summary...</td></tr>
// //                 ) : cdnraRows.length ? cdnraRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {cdnraCells(row).map((cell, index) => (
// //                       <td key={CDNRA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNRA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={CDNRA_HEADERS.length} className="dt-empty">No amended registered-customer credit notes for the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'cdnur' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> Summary For CDNUR</span>
// //             <span className="pill pill-blue">{cdnurTotals.notes || 0} notes</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportCdnur} disabled={!cdnurRows.length || cdnurLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={cdnurJson} disabled={!cdnurRows.length || cdnurLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh CDNUR summary" onClick={loadCdnur} disabled={cdnurLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {cdnurError && <div className="flash flash-err m-3">{cdnurError}</div>}
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {CDNUR_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNUR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {cdnurLoading && !cdnurRows.length ? (
// //                   <tr><td colSpan={CDNUR_HEADERS.length} className="dt-empty">Loading CDNUR summary...</td></tr>
// //                 ) : cdnurRows.length ? cdnurRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {cdnurCells(row).map((cell, index) => (
// //                       <td key={CDNUR_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNUR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={CDNUR_HEADERS.length} className="dt-empty">No credit notes of un-registered customers on inter-state bills above 1,00,000 for the selected filters.</td></tr>
// //                 )}
// //               </tbody>
// //               {cdnurRows.length > 0 && (
// //                 <tfoot>
// //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// //                     <td className="border-t border-line px-2.5 py-2">Total</td>
// //                     <td className="border-t border-line px-2.5 py-2">Notes: {cdnurTotals.notes || 0}</td>
// //                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnurTotals.noteValue)}</td>
// //                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnurTotals.taxableValue)}</td>
// //                     <td className="border-t border-line px-2.5 py-2" />
// //                   </tr>
// //                 </tfoot>
// //               )}
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'cdnura' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {CDNURA_TITLE}</span>
// //             <span className="pill pill-blue">{cdnuraTotals.notes || 0} notes</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportCdnura} disabled={!cdnuraRows.length || cdnuraLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={cdnuraJson} disabled={!cdnuraRows.length || cdnuraLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh CDNURA summary" onClick={loadCdnura} disabled={cdnuraLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {cdnuraError && <div className="flash flash-err m-3">{cdnuraError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4">
// //             {[
// //               ['No. of Notes/Vouchers', cdnuraTotals.notes || 0],
// //               ['Total Note Value', amount(cdnuraTotals.noteValue)],
// //               ['Total Taxable Value', amount(cdnuraTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   <th colSpan={3} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
// //                   <th colSpan={9} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
// //                 </tr>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {CDNURA_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNURA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {cdnuraLoading && !cdnuraRows.length ? (
// //                   <tr><td colSpan={CDNURA_HEADERS.length} className="dt-empty">Loading CDNURA summary...</td></tr>
// //                 ) : cdnuraRows.length ? cdnuraRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {cdnuraCells(row).map((cell, index) => (
// //                       <td key={CDNURA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNURA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={CDNURA_HEADERS.length} className="dt-empty">No amended credit notes of un-registered customers for the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'eco' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {ECO_TITLE}</span>
// //             <span className="pill pill-blue">{ecoTotals.orders || 0} orders</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportEco} disabled={!ecoRows.length || ecoLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={ecoJson} disabled={!ecoRows.length || ecoLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh ECO summary" onClick={loadEco} disabled={ecoLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {ecoError && <div className="flash flash-err m-3">{ecoError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-6">
// //             {[
// //               ['No. of E-Commerce Operator', ecoTotals.operators || 0],
// //               ['Total Net Value of Supplies', amount(ecoTotals.netValue)],
// //               ['Total Integrated Tax', amount(ecoTotals.integratedTax)],
// //               ['Total Central Tax', amount(ecoTotals.centralTax)],
// //               ['Total State/UT Tax', amount(ecoTotals.stateTax)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#fbe3d3]">
// //                   {ECO_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECO_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {ecoLoading && !ecoRows.length ? (
// //                   <tr><td colSpan={ECO_HEADERS.length} className="dt-empty">Loading ECO summary...</td></tr>
// //                 ) : ecoRows.length ? ecoRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {ecoCells(row).map((cell, index) => (
// //                       <td key={ECO_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECO_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={ECO_HEADERS.length} className="dt-empty">No e-commerce website orders for the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'ecoa' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {ECOA_TITLE}</span>
// //             <span className="pill pill-blue">{ecoaTotals.months || 0} months</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportEcoa} disabled={!ecoaRows.length || ecoaLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={ecoaJson} disabled={!ecoaRows.length || ecoaLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh ECOA summary" onClick={loadEcoa} disabled={ecoaLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {ecoaError && <div className="flash flash-err m-3">{ecoaError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-6">
// //             {[
// //               ['No. of E-Commerce Operator', ecoaTotals.operators || 0],
// //               ['Total Net Value of Supplies', amount(ecoaTotals.netValue)],
// //               ['Total Integrated Tax', amount(ecoaTotals.integratedTax)],
// //               ['Total Central Tax', amount(ecoaTotals.centralTax)],
// //               ['Total State/UT Tax', amount(ecoaTotals.stateTax)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   <th colSpan={3} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
// //                   <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
// //                 </tr>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {ECOA_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {ecoaLoading && !ecoaRows.length ? (
// //                   <tr><td colSpan={ECOA_HEADERS.length} className="dt-empty">Loading ECOA summary...</td></tr>
// //                 ) : ecoaRows.length ? ecoaRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {ecoaCells(row).map((cell, index) => (
// //                       <td key={ECOA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={ECOA_HEADERS.length} className="dt-empty">No earlier-month e-commerce orders changed in the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'ecob2b' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {ECOB2B_TITLE}</span>
// //             <span className="pill pill-blue">{ecob2bTotals.documents || 0} documents</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportEcob2b} disabled={!ecob2bRows.length || ecob2bLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={ecob2bJson} disabled={!ecob2bRows.length || ecob2bLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh ECOB2B summary" onClick={loadEcob2b} disabled={ecob2bLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {ecob2bError && <div className="flash flash-err m-3">{ecob2bError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
// //             {[
// //               ['No. of Recipients', ecob2bTotals.recipients || 0],
// //               ['No. of Documents', ecob2bTotals.documents || 0],
// //               ['Total value of supplies made', amount(ecob2bTotals.value)],
// //               ['Total Taxable Value', amount(ecob2bTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#fbe3d3]">
// //                   {ECOB2B_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {ecob2bLoading && !ecob2bRows.length ? (
// //                   <tr><td colSpan={ECOB2B_HEADERS.length} className="dt-empty">Loading ECOB2B summary...</td></tr>
// //                 ) : ecob2bRows.length ? ecob2bRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {ecob2bCells(row).map((cell, index) => (
// //                       <td key={ECOB2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={ECOB2B_HEADERS.length} className="dt-empty">No e-commerce website orders of customers with a valid GST number for the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'ecourp2b' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {ECOURP2B_TITLE}</span>
// //             <span className="pill pill-blue">{ecourp2bTotals.documents || 0} documents</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportEcourp2b} disabled={!ecourp2bRows.length || ecourp2bLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={ecourp2bJson} disabled={!ecourp2bRows.length || ecourp2bLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh ECOURP2B summary" onClick={loadEcourp2b} disabled={ecourp2bLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {ecourp2bError && <div className="flash flash-err m-3">{ecourp2bError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
// //             {[
// //               ['No. of Recipients', ecourp2bTotals.recipients || 0],
// //               ['No. of Documents', ecourp2bTotals.documents || 0],
// //               ['Total value of supplies made', amount(ecourp2bTotals.value)],
// //               ['Total Taxable Value', amount(ecourp2bTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#fbe3d3]">
// //                   {ECOURP2B_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {ecourp2bLoading && !ecourp2bRows.length ? (
// //                   <tr><td colSpan={ECOURP2B_HEADERS.length} className="dt-empty">Loading ECOURP2B summary...</td></tr>
// //                 ) : ecourp2bRows.length ? ecourp2bRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {ecourp2bCells(row).map((cell, index) => (
// //                       <td key={ECOURP2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={ECOURP2B_HEADERS.length} className="dt-empty">
// //                     {ecourp2bRegistered
// //                       ? 'This supplier has a GSTIN, so its e-commerce orders to GST customers are shown on the ECOB2B tab.'
// //                       : 'No e-commerce website orders of customers with a valid GST number for the selected dates.'}
// //                   </td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'ecob2c' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {ECOB2C_TITLE}</span>
// //             <span className="pill pill-blue">{ecob2cTotals.orders || 0} orders</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportEcob2c} disabled={!ecob2cRows.length || ecob2cLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={ecob2cJson} disabled={!ecob2cRows.length || ecob2cLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh ECOB2C summary" onClick={loadEcob2c} disabled={ecob2cLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {ecob2cError && <div className="flash flash-err m-3">{ecob2cError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-3">
// //             {[
// //               ['No. of Supplier', ecob2cTotals.suppliers || 0],
// //               ['Total Taxable Value', amount(ecob2cTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#fbe3d3]">
// //                   {ECOB2C_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {ecob2cLoading && !ecob2cRows.length ? (
// //                   <tr><td colSpan={ECOB2C_HEADERS.length} className="dt-empty">Loading ECOB2C summary...</td></tr>
// //                 ) : ecob2cRows.length ? ecob2cRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {ecob2cCells(row).map((cell, index) => (
// //                       <td key={ECOB2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={ECOB2C_HEADERS.length} className="dt-empty">No e-commerce website orders of customers without a GST number for the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'ecoab2b' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {ECOAB2B_TITLE}</span>
// //             <span className="pill pill-blue">{ecoab2bTotals.documents || 0} documents</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportEcoab2b} disabled={!ecoab2bRows.length || ecoab2bLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={ecoab2bJson} disabled={!ecoab2bRows.length || ecoab2bLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh ECOAB2B summary" onClick={loadEcoab2b} disabled={ecoab2bLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {ecoab2bError && <div className="flash flash-err m-3">{ecoab2bError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-6">
// //             {[
// //               ['No. of Supplier', ecoab2bTotals.suppliers || 0],
// //               ['No. of Recipients', ecoab2bTotals.recipients || 0],
// //               ['No. of Documents', ecoab2bTotals.documents || 0],
// //               ['Total value of supplies made', amount(ecoab2bTotals.value)],
// //               ['Total Taxable Value', amount(ecoab2bTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   <th colSpan={6} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
// //                   <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
// //                 </tr>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {ECOAB2B_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {ecoab2bLoading && !ecoab2bRows.length ? (
// //                   <tr><td colSpan={ECOAB2B_HEADERS.length} className="dt-empty">Loading ECOAB2B summary...</td></tr>
// //                 ) : ecoab2bRows.length ? ecoab2bRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {ecoab2bCells(row).map((cell, index) => (
// //                       <td key={ECOAB2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={ECOAB2B_HEADERS.length} className="dt-empty">No earlier-month e-commerce orders of GST customers changed in the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'ecourp2c' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {ECOURP2C_TITLE}</span>
// //             <span className="pill pill-blue">{ecourp2cTotals.orders || 0} orders</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportEcourp2c} disabled={!ecourp2cRows.length || ecourp2cLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={ecourp2cJson} disabled={!ecourp2cRows.length || ecourp2cLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh ECOURP2C summary" onClick={loadEcourp2c} disabled={ecourp2cLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {ecourp2cError && <div className="flash flash-err m-3">{ecourp2cError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px]">
// //             {[
// //               ['Total Taxable Value', amount(ecourp2cTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#fbe3d3]">
// //                   {ECOURP2C_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {ecourp2cLoading && !ecourp2cRows.length ? (
// //                   <tr><td colSpan={ECOURP2C_HEADERS.length} className="dt-empty">Loading ECOURP2C summary...</td></tr>
// //                 ) : ecourp2cRows.length ? ecourp2cRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {ecourp2cCells(row).map((cell, index) => (
// //                       <td key={ECOURP2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={ECOURP2C_HEADERS.length} className="dt-empty">
// //                     {ecourp2cRegistered
// //                       ? 'This supplier has a GSTIN, so its e-commerce orders to customers without GST are shown on the ECOB2C tab.'
// //                       : 'No e-commerce website orders of customers without a GST number for the selected dates.'}
// //                   </td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'ecoab2c' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {ECOAB2C_TITLE}</span>
// //             <span className="pill pill-blue">{ecoab2cTotals.months || 0} months</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportEcoab2c} disabled={!ecoab2cRows.length || ecoab2cLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={ecoab2cJson} disabled={!ecoab2cRows.length || ecoab2cLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh ECOAB2C summary" onClick={loadEcoab2c} disabled={ecoab2cLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {ecoab2cError && <div className="flash flash-err m-3">{ecoab2cError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-3 gap-px border-b border-line bg-line text-[12px]">
// //             {[
// //               ['No. of Supplier', ecoab2cTotals.suppliers || 0],
// //               ['Total Taxable Value', amount(ecoab2cTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
// //                   <th colSpan={4} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
// //                 </tr>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {ECOAB2C_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {ecoab2cLoading && !ecoab2cRows.length ? (
// //                   <tr><td colSpan={ECOAB2C_HEADERS.length} className="dt-empty">Loading ECOAB2C summary...</td></tr>
// //                 ) : ecoab2cRows.length ? ecoab2cRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {ecoab2cCells(row).map((cell, index) => (
// //                       <td key={ECOAB2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={ECOAB2C_HEADERS.length} className="dt-empty">
// //                     No earlier-month e-commerce orders of customers without GST changed within the selected dates.
// //                   </td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'ecoaurp2b' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {ECOAURP2B_TITLE}</span>
// //             <span className="pill pill-blue">{ecoaurp2bTotals.documents || 0} documents</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportEcoaurp2b} disabled={!ecoaurp2bRows.length || ecoaurp2bLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={ecoaurp2bJson} disabled={!ecoaurp2bRows.length || ecoaurp2bLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh ECOAURP2B summary" onClick={loadEcoaurp2b} disabled={ecoaurp2bLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {ecoaurp2bError && <div className="flash flash-err m-3">{ecoaurp2bError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
// //             {[
// //               ['No. of Recipients', ecoaurp2bTotals.recipients || 0],
// //               ['No. of Documents', ecoaurp2bTotals.documents || 0],
// //               ['Total value of supplies made', amount(ecoaurp2bTotals.value)],
// //               ['Total Taxable Value', amount(ecoaurp2bTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
// //                   <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
// //                 </tr>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {ECOAURP2B_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {ecoaurp2bLoading && !ecoaurp2bRows.length ? (
// //                   <tr><td colSpan={ECOAURP2B_HEADERS.length} className="dt-empty">Loading ECOAURP2B summary...</td></tr>
// //                 ) : ecoaurp2bRows.length ? ecoaurp2bRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {ecoaurp2bCells(row).map((cell, index) => (
// //                       <td key={ECOAURP2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={ECOAURP2B_HEADERS.length} className="dt-empty">
// //                     {ecoaurp2bRegistered
// //                       ? 'This supplier has a GSTIN, so its amended e-commerce orders to GST customers are shown on the ECOAB2B tab.'
// //                       : 'No earlier-month e-commerce orders of GST customers changed within the selected dates.'}
// //                   </td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'ecoaurp2c' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {ECOAURP2C_TITLE}</span>
// //             <span className="pill pill-blue">{ecoaurp2cTotals.months || 0} months</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportEcoaurp2c} disabled={!ecoaurp2cRows.length || ecoaurp2cLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={ecoaurp2cJson} disabled={!ecoaurp2cRows.length || ecoaurp2cLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh ECOAURP2C summary" onClick={loadEcoaurp2c} disabled={ecoaurp2cLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {ecoaurp2cError && <div className="flash flash-err m-3">{ecoaurp2cError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px]">
// //             {[
// //               ['Total Taxable Value', amount(ecoaurp2cTotals.taxableValue)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   <th colSpan={2} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
// //                   <th colSpan={4} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
// //                 </tr>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {ECOAURP2C_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {ecoaurp2cLoading && !ecoaurp2cRows.length ? (
// //                   <tr><td colSpan={ECOAURP2C_HEADERS.length} className="dt-empty">Loading ECOAURP2C summary...</td></tr>
// //                 ) : ecoaurp2cRows.length ? ecoaurp2cRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {ecoaurp2cCells(row).map((cell, index) => (
// //                       <td key={ECOAURP2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={ECOAURP2C_HEADERS.length} className="dt-empty">
// //                     {ecoaurp2cRegistered
// //                       ? 'This supplier has a GSTIN, so its amended e-commerce orders to customers without GST are shown on the ECOAB2C tab.'
// //                       : 'No earlier-month e-commerce orders of customers without GST changed within the selected dates.'}
// //                   </td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'exemp' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {EXEMP_TITLE}</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportExemp} disabled={!exempRows.length || exempLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={exempJson} disabled={!exempRows.length || exempLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh EXEMP summary" onClick={loadExemp} disabled={exempLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {exempError && <div className="flash flash-err m-3">{exempError}</div>}
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {EXEMP_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${EXEMP_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {exempLoading && !exempRows.length ? (
// //                   <tr><td colSpan={EXEMP_HEADERS.length} className="dt-empty">Loading EXEMP summary...</td></tr>
// //                 ) : exempRows.length ? exempRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {exempCells(row).map((cell, index) => (
// //                       <td key={EXEMP_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${EXEMP_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={EXEMP_HEADERS.length} className="dt-empty">Select the dates and press Search.</td></tr>
// //                 )}
// //               </tbody>
// //               {exempRows.length > 0 && (
// //                 <tfoot>
// //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// //                     <td className="border-t border-line px-2.5 py-2">Total</td>
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.nilRated)}</td>
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.exempted)}</td>
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.nonGst)}</td>
// //                   </tr>
// //                 </tfoot>
// //               )}
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'hsnb2b' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {HSN_B2B_TITLE}</span>
// //             <span className="pill pill-blue">{hsnB2bRows.length} rows</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportHsnB2b} disabled={!hsnB2bRows.length || hsnB2bLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={hsnB2bJson} disabled={!hsnB2bRows.length || hsnB2bLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh HSN(B2B) summary" onClick={loadHsnB2b} disabled={hsnB2bLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {hsnB2bError && <div className="flash flash-err m-3">{hsnB2bError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4 lg:grid-cols-7">
// //             {[
// //               ['No. of HSN', hsnB2bTotals.hsnCount || 0],
// //               ['Total Value', amount(hsnB2bTotals.totalValue)],
// //               ['Total Taxable Value', amount(hsnB2bTotals.taxableValue)],
// //               ['Total Integrated Tax', amount(hsnB2bTotals.integratedTax)],
// //               ['Total Central Tax', amount(hsnB2bTotals.centralTax)],
// //               ['Total State/UT Tax', amount(hsnB2bTotals.stateTax)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {HSN_B2B_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${HSN_B2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {hsnB2bLoading && !hsnB2bRows.length ? (
// //                   <tr><td colSpan={HSN_B2B_HEADERS.length} className="dt-empty">Loading HSN(B2B) summary...</td></tr>
// //                 ) : hsnB2bRows.length ? hsnB2bRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {hsnB2bCells(row).map((cell, index) => (
// //                       <td key={HSN_B2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${HSN_B2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={HSN_B2B_HEADERS.length} className="dt-empty">No bills of registered customers with a GST number for the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'hsnb2c' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> {HSN_B2C_TITLE}</span>
// //             <span className="pill pill-blue">{hsnB2cRows.length} rows</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportHsnB2c} disabled={!hsnB2cRows.length || hsnB2cLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={hsnB2cJson} disabled={!hsnB2cRows.length || hsnB2cLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh HSN(B2C) summary" onClick={loadHsnB2c} disabled={hsnB2cLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {hsnB2cError && <div className="flash flash-err m-3">{hsnB2cError}</div>}
// //           {/* summary row on top, as in the sheet */}
// //           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4 lg:grid-cols-7">
// //             {[
// //               ['No. of HSN', hsnB2cTotals.hsnCount || 0],
// //               ['Total Value', amount(hsnB2cTotals.totalValue)],
// //               ['Total Taxable Value', amount(hsnB2cTotals.taxableValue)],
// //               ['Total Integrated Tax', amount(hsnB2cTotals.integratedTax)],
// //               ['Total Central Tax', amount(hsnB2cTotals.centralTax)],
// //               ['Total State/UT Tax', amount(hsnB2cTotals.stateTax)],
// //               ['Total Cess', amount(0)],
// //             ].map(([label, value]) => (
// //               <div key={label} className="bg-white px-3 py-2">
// //                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
// //                 <div className="text-[14px] font-bold text-ink">{value}</div>
// //               </div>
// //             ))}
// //           </div>
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {HSN_B2C_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${HSN_B2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {hsnB2cLoading && !hsnB2cRows.length ? (
// //                   <tr><td colSpan={HSN_B2C_HEADERS.length} className="dt-empty">Loading HSN(B2C) summary...</td></tr>
// //                 ) : hsnB2cRows.length ? hsnB2cRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {hsnB2cCells(row).map((cell, index) => (
// //                       <td key={HSN_B2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${HSN_B2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={HSN_B2C_HEADERS.length} className="dt-empty">No walk-in / un-registered bills for the selected dates.</td></tr>
// //                 )}
// //               </tbody>
// //             </table>
// //           </div>
// //         </section>
// //       ) : tab === 'hsn' ? (
// //         <section className="card mt-3 overflow-hidden">
// //           <div className="card-head">
// //             <span className="card-title"><Icon name="file" size={15} /> Summary For HSN</span>
// //             <span className="pill pill-blue">{hsnRows.length} rows</span>
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={exportHsn} disabled={!hsnRows.length || hsnLoading}>
// //               <Icon name="file" size={14} /> Export to Excel
// //             </button>
// //             <button type="button" className="btn" onClick={hsnJson} disabled={!hsnRows.length || hsnLoading}>
// //               <Icon name="file" size={14} /> Download JSON
// //             </button>
// //             <button type="button" className="btn" aria-label="Refresh HSN summary" onClick={loadHsn} disabled={hsnLoading}>
// //               <Icon name="refresh" size={14} />
// //             </button>
// //           </div>
// //           {hsnError && <div className="flash flash-err m-3">{hsnError}</div>}
// //           <div className="overflow-x-auto">
// //             <table className="w-full border-collapse text-[12px]">
// //               <thead>
// //                 <tr className="bg-[#f7f9fc]">
// //                   {HSN_HEADERS.map((label, index) => (
// //                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${HSN_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                       {label}
// //                     </th>
// //                   ))}
// //                 </tr>
// //               </thead>
// //               <tbody>
// //                 {hsnLoading && !hsnRows.length ? (
// //                   <tr><td colSpan={HSN_HEADERS.length} className="dt-empty">Loading HSN summary...</td></tr>
// //                 ) : hsnRows.length ? hsnRows.map((row, rowIndex) => (
// //                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
// //                     {hsnCells(row).map((cell, index) => (
// //                       <td key={HSN_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${HSN_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
// //                         {cell}
// //                       </td>
// //                     ))}
// //                   </tr>
// //                 )) : (
// //                   <tr><td colSpan={HSN_HEADERS.length} className="dt-empty">No HSN data found for the selected filters.</td></tr>
// //                 )}
// //               </tbody>
// //               {hsnRows.length > 0 && (
// //                 <tfoot>
// //                   <tr className="bg-[#eef3fb] font-bold text-ink">
// //                     <td className="border-t border-line px-2.5 py-2">Total</td>
// //                     <td className="border-t border-line px-2.5 py-2">HSN: {hsnTotals.hsnCount || 0}</td>
// //                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.totalValue)}</td>
// //                     <td className="border-t border-line px-2.5 py-2" />
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.taxableValue)}</td>
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.integratedTax)}</td>
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.centralTax)}</td>
// //                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(hsnTotals.stateTax)}</td>
// //                     <td className="border-t border-line px-2.5 py-2" />
// //                   </tr>
// //                 </tfoot>
// //               )}
// //             </table>
// //           </div>
// //         </section>
// //       ) : (<>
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
// //       </>)}

// //     </>
// //   );
// // }












// 'use client';
// import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

// /* Date From and Date To both open on today (user, 10-12-2026) - for the
//    summary and every tab (DOCS, B2B, B2CL, B2CS, CDNR, CDNUR, EXEMP, HSN);
//    Reset returns to today as well.
//    Date From now opens on the 1st of the current month (user, 22-12-2026);
//    Date To stays today. */
// function defaultFilters() {
//   const now = new Date();
//   const today = dateValue(now);
//   const monthStart = dateValue(new Date(now.getFullYear(), now.getMonth(), 1));
//   return { fromDate: monthStart, toDate: today, location: '', business: '' };
// }

// function amount(value) {
//   return Number(value || 0).toFixed(2);
// }


// /* GSTR-1 section tabs, grouped for the page layout (UI, 21-12-2026).
//    Keys, labels and tooltips are the ones the tab buttons always had. */
// const TAB_GROUPS = [
//   { label: 'Documents', icon: 'file', tabs: [
//     { key: 'docs', label: 'DOCS', title: 'Summary of documents issued during the tax period' },
//   ] },
//   { label: 'B2B', icon: 'accounts', tabs: [
//     { key: 'b2bsez', label: 'B2B,SEZ,DE', title: 'B2B, SEZ, DE supplies (GSTR-1 b2b,sez,de sheet)' },
//     { key: 'b2ba', label: 'B2BA', title: 'Amended B2B invoices (earlier-month bills edited in this period)' },
//   ] },
//   { label: 'B2C', icon: 'users', tabs: [
//     { key: 'b2cl', label: 'B2CL', title: 'Inter-state un-registered customer bills above 1,00,000' },
//     { key: 'b2cla', label: 'B2CLA', title: 'Amended B2C Large: inter-state un-registered bills above 1,00,000 edited in this period' },
//     { key: 'b2cs', label: 'B2CS', title: 'Walk-in and un-registered bills: intra-state any value, inter-state up to 1,00,000' },
//     { key: 'b2csa', label: 'B2CSA', title: 'Amended B2C Small: earlier-month walk-in / un-registered bills edited in this period' },
//   ] },
//   { label: 'Credit / Debit Notes', icon: 'shuffle', tabs: [
//     { key: 'cdnr', label: 'CDNR', title: 'Credit notes (returns) of registered customers' },
//     { key: 'cdnra', label: 'CDNRA', title: 'Amended credit notes of registered customers (earlier-month notes edited in this period)' },
//     { key: 'cdnur', label: 'CDNUR', title: 'Credit notes (returns) of un-registered customers on inter-state bills above 1,00,000' },
//     { key: 'cdnura', label: 'CDNURA', title: 'Amended credit notes of un-registered customers (earlier-month notes edited in this period)' },
//   ] },
//   { label: 'HSN Summary', icon: 'grid', tabs: [
//     { key: 'hsnb2b', label: 'HSN(B2B)', title: 'HSN summary of B2B supplies (registered customers with a GST number)' },
//     { key: 'hsnb2c', label: 'HSN(B2C)', title: 'HSN summary of B2C supplies (walk-in, un-registered, registered without GST number)' },
//   ] },
//   { label: 'E-Commerce (u/s 9(5))', icon: 'cart', tabs: [
//     { key: 'eco', label: 'ECO', title: 'Supplies through the e-commerce website' },
//     { key: 'ecoa', label: 'ECOA', title: 'Amended supplies through the e-commerce website (earlier months changed in this period)' },
//     { key: 'ecob2b', label: 'ECOB2B', title: 'E-commerce website orders of customers with a GST number (u/s 9(5) B2B)' },
//     { key: 'ecourp2b', label: 'ECOURP2B', title: 'E-commerce website orders to GST customers when the supplier has no GSTIN (u/s 9(5) URP2B)' },
//     { key: 'ecob2c', label: 'ECOB2C', title: 'E-commerce website orders of customers without a GST number (u/s 9(5) B2C)' },
//     { key: 'ecoab2b', label: 'ECOAB2B', title: 'Amended u/s 9(5) B2B: earlier-month website orders of GST customers changed in this period' },
//     { key: 'ecourp2c', label: 'ECOURP2C', title: 'E-commerce website orders to customers without GST when the supplier has no GSTIN (u/s 9(5) URP2C)' },
//     { key: 'ecoab2c', label: 'ECOAB2C', title: 'Amended u/s 9(5) B2C: earlier-month website orders of customers without GST changed in this period' },
//     { key: 'ecoaurp2b', label: 'ECOAURP2B', title: 'Amended u/s 9(5) URP2B: earlier-month GST-customer website orders changed in this period, when the supplier has no GSTIN' },
//     { key: 'ecoaurp2c', label: 'ECOAURP2C', title: 'Amended u/s 9(5) URP2C: earlier-month website orders of customers without GST changed in this period, when the supplier has no GSTIN' },
//   ] },
// ];
// const TAB_LABELS = Object.fromEntries(TAB_GROUPS.flatMap((group) => group.tabs.map((entry) => [entry.key, entry.label])));
// /* Company filter value meaning every company the user can see (22-12-2026). */
// const ALL_COMPANIES = '__all__';

// export default function GstSummaryView() {
//   const router = useRouter();
//   const { business: headerBusiness, businesses, isCompanyLocked, location, finYear, isLocationLocked } = useScope();
//   const defaults = useMemo(() => defaultFilters(), []);
//   const [filters, setFilters] = useState(defaults);
//   const [applied, setApplied] = useState(defaults);
//   /* Company filter (22-12-2026): the company picked on the filter card. Every
//      report loader reads `business`, so they all follow the chosen company
//      without being changed one by one.
//      The page takes the top-bar company ONCE, when it opens (and again after
//      Reset). Changing the top-bar company or location afterwards does not
//      change this page - only this page's own filters + Search do. */
//   useEffect(() => {
//     if (isCompanyLocked || !headerBusiness || applied.business) return;
//     setFilters((current) => (current.business ? current : { ...current, business: headerBusiness }));
//     setApplied((current) => (current.business ? current : { ...current, business: headerBusiness }));
//   }, [isCompanyLocked, headerBusiness, applied.business]);
//   const business = isCompanyLocked ? headerBusiness : applied.business;
//   const filterBusiness = isCompanyLocked ? headerBusiness : filters.business;
//   const filterAllCompanies = filterBusiness === ALL_COMPANIES;
//   /* The location list follows the company chosen on the filter card
//      (no list for All Companies - every location of every company is used). */
//   const locationOptions = useOptions('companylocations', '', !filterAllCompanies, { business: filterBusiness || '' });

//   /* All Companies (22-12-2026). The report APIs take one company, so for
//      All Companies each report is asked once per company (all locations) and
//      the answers are combined: rows joined, numeric totals added up. For one
//      company this is a plain fetch, exactly as before. */
//   const companiesRef = useRef([]);
//   companiesRef.current = businesses || [];
//   async function reportFetch(url, init) {
//     const [path, query = ''] = String(url).split('?');
//     const sp = new URLSearchParams(query);
//     if (sp.get('business') !== ALL_COMPANIES) return fetch(url, init);
//     const ids = companiesRef.current.map((c) => c.value).filter(Boolean);
//     const parts = await Promise.all(ids.map(async (id) => {
//       const one = new URLSearchParams(sp);
//       one.set('business', id);
//       one.set('location', '');
//       const response = await fetch(`${path}?${one}`, init);
//       const result = await response.json().catch(() => ({}));
//       return { id, response, result };
//     }));
//     const failed = parts.find((p) => !p.response.ok);
//     if (failed) return new Response(JSON.stringify(failed.result), { status: failed.response.status });
//     const merged = { rows: [], totals: {} };
//     parts.forEach(({ id, result }) => {
//       Object.entries(result || {}).forEach(([key, value]) => {
//         if (key === 'rows' || key === 'totals') return;
//         if (!(key in merged)) merged[key] = value;
//       });
//       /* Every company's report uses the same row ids (DOCS is always
//          'invoice' / 'creditnote'), and the tables key rows by _id - so the
//          company id is put in front to keep each row's key unique. */
//       const companyRows = Array.isArray(result?.rows) ? result.rows : [];
//       merged.rows.push(...companyRows.map((row) => ({ ...row, _id: `${id}:${row?._id ?? ''}` })));
//       Object.entries(result?.totals || {}).forEach(([key, value]) => {
//         if (typeof value === 'number') merged.totals[key] = (Number(merged.totals[key]) || 0) + value;
//         else if (!(key in merged.totals)) merged.totals[key] = value;
//       });
//     });
//     return new Response(JSON.stringify(merged), { status: 200, headers: { 'Content-Type': 'application/json' } });
//   }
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
//   /* the page opens on the DOCS tab (user, 10-12-2026) */
//   const [tab, setTab] = useState('docs');
//   const showDocs = tab === 'docs';
//   /* B2B tab (user, 09-12-2026): GSTR-1 "b2b" sheet - POS bills of
//      Registered customers only, from /api/reports/gst-summary-b2b */
//   const [b2bRows, setB2bRows] = useState([]);
//   const [b2bTotals, setB2bTotals] = useState({});
//   const [b2bLoading, setB2bLoading] = useState(false);
//   const [b2bError, setB2bError] = useState('');
//   /* B2B,SEZ,DE tab - GSTR-1 "b2b,sez,de" sheet layout (user, 11-12-2026) */
//   const [b2bSezRows, setB2bSezRows] = useState([]);
//   const [b2bSezTotals, setB2bSezTotals] = useState({});
//   const [b2bSezLoading, setB2bSezLoading] = useState(false);
//   const [b2bSezError, setB2bSezError] = useState('');
//   /* B2BA tab - amended B2B invoices (user, 11-12-2026) */
//   const [b2baRows, setB2baRows] = useState([]);
//   const [b2baTotals, setB2baTotals] = useState({});
//   const [b2baLoading, setB2baLoading] = useState(false);
//   const [b2baError, setB2baError] = useState('');
//   /* B2CLA tab - amended B2C Large invoices (user, 11-12-2026) */
//   const [b2claRows, setB2claRows] = useState([]);
//   const [b2claTotals, setB2claTotals] = useState({});
//   const [b2claLoading, setB2claLoading] = useState(false);
//   const [b2claError, setB2claError] = useState('');
//   /* B2CSA tab - amended B2C Small supplies (user, 11-12-2026) */
//   const [b2csaRows, setB2csaRows] = useState([]);
//   const [b2csaTotals, setB2csaTotals] = useState({});
//   const [b2csaLoading, setB2csaLoading] = useState(false);
//   const [b2csaError, setB2csaError] = useState('');
//   /* CDNRA tab - amended credit notes of registered customers (user, 11-12-2026) */
//   const [cdnraRows, setCdnraRows] = useState([]);
//   const [cdnraTotals, setCdnraTotals] = useState({});
//   const [cdnraLoading, setCdnraLoading] = useState(false);
//   const [cdnraError, setCdnraError] = useState('');
//   /* HSN(B2B) tab - registered customers with a GST number (user, 11-12-2026) */
//   const [hsnB2bRows, setHsnB2bRows] = useState([]);
//   const [hsnB2bTotals, setHsnB2bTotals] = useState({});
//   const [hsnB2bLoading, setHsnB2bLoading] = useState(false);
//   const [hsnB2bError, setHsnB2bError] = useState('');
//   /* HSN(B2C) tab - every bill not in HSN(B2B) (user, 11-12-2026) */
//   const [hsnB2cRows, setHsnB2cRows] = useState([]);
//   const [hsnB2cTotals, setHsnB2cTotals] = useState({});
//   const [hsnB2cLoading, setHsnB2cLoading] = useState(false);
//   const [hsnB2cError, setHsnB2cError] = useState('');
//   /* CDNURA tab - amended credit notes of un-registered persons (user, 11-12-2026) */
//   const [cdnuraRows, setCdnuraRows] = useState([]);
//   const [cdnuraTotals, setCdnuraTotals] = useState({});
//   const [cdnuraLoading, setCdnuraLoading] = useState(false);
//   const [cdnuraError, setCdnuraError] = useState('');
//   /* ECO tab - supplies through the e-commerce website (user, 14-12-2026) */
//   const [ecoRows, setEcoRows] = useState([]);
//   const [ecoTotals, setEcoTotals] = useState({});
//   const [ecoLoading, setEcoLoading] = useState(false);
//   const [ecoError, setEcoError] = useState('');
//   /* ECOA tab - amended supplies through the e-commerce website (user, 14-12-2026) */
//   const [ecoaRows, setEcoaRows] = useState([]);
//   const [ecoaTotals, setEcoaTotals] = useState({});
//   const [ecoaLoading, setEcoaLoading] = useState(false);
//   const [ecoaError, setEcoaError] = useState('');
//   /* ECOB2B tab - website orders of registered customers, u/s 9(5) B2B (user, 14-12-2026) */
//   const [ecob2bRows, setEcob2bRows] = useState([]);
//   const [ecob2bTotals, setEcob2bTotals] = useState({});
//   const [ecob2bLoading, setEcob2bLoading] = useState(false);
//   const [ecob2bError, setEcob2bError] = useState('');
//   /* ECOURP2B tab - u/s 9(5) supplies of an un-registered supplier to registered recipients (user, 14-12-2026) */
//   const [ecourp2bRows, setEcourp2bRows] = useState([]);
//   const [ecourp2bTotals, setEcourp2bTotals] = useState({});
//   const [ecourp2bRegistered, setEcourp2bRegistered] = useState(false);
//   const [ecourp2bLoading, setEcourp2bLoading] = useState(false);
//   const [ecourp2bError, setEcourp2bError] = useState('');
//   /* ECOB2C tab - website orders of customers without a GST number, u/s 9(5) B2C (user, 14-12-2026) */
//   const [ecob2cRows, setEcob2cRows] = useState([]);
//   const [ecob2cTotals, setEcob2cTotals] = useState({});
//   const [ecob2cLoading, setEcob2cLoading] = useState(false);
//   const [ecob2cError, setEcob2cError] = useState('');
//   /* ECOAB2B tab - amended u/s 9(5) B2B website orders (user, 14-12-2026) */
//   const [ecoab2bRows, setEcoab2bRows] = useState([]);
//   const [ecoab2bTotals, setEcoab2bTotals] = useState({});
//   const [ecoab2bLoading, setEcoab2bLoading] = useState(false);
//   const [ecoab2bError, setEcoab2bError] = useState('');
//   /* ECOURP2C tab - u/s 9(5) supplies of an un-registered supplier to un-registered recipients (user, 14-12-2026) */
//   const [ecourp2cRows, setEcourp2cRows] = useState([]);
//   const [ecourp2cTotals, setEcourp2cTotals] = useState({});
//   const [ecourp2cRegistered, setEcourp2cRegistered] = useState(false);
//   const [ecourp2cLoading, setEcourp2cLoading] = useState(false);
//   const [ecourp2cError, setEcourp2cError] = useState('');
//   /* ECOAB2C tab - amended u/s 9(5) B2C supplies of earlier months (user, 14-12-2026) */
//   const [ecoab2cRows, setEcoab2cRows] = useState([]);
//   const [ecoab2cTotals, setEcoab2cTotals] = useState({});
//   const [ecoab2cLoading, setEcoab2cLoading] = useState(false);
//   const [ecoab2cError, setEcoab2cError] = useState('');
//   /* ECOAURP2B tab - amended u/s 9(5) supplies of an un-registered supplier to registered recipients (user, 14-12-2026) */
//   const [ecoaurp2bRows, setEcoaurp2bRows] = useState([]);
//   const [ecoaurp2bTotals, setEcoaurp2bTotals] = useState({});
//   const [ecoaurp2bRegistered, setEcoaurp2bRegistered] = useState(false);
//   const [ecoaurp2bLoading, setEcoaurp2bLoading] = useState(false);
//   const [ecoaurp2bError, setEcoaurp2bError] = useState('');
//   /* ECOAURP2C tab - amended u/s 9(5) supplies of an un-registered supplier to un-registered recipients (user, 14-12-2026) */
//   const [ecoaurp2cRows, setEcoaurp2cRows] = useState([]);
//   const [ecoaurp2cTotals, setEcoaurp2cTotals] = useState({});
//   const [ecoaurp2cRegistered, setEcoaurp2cRegistered] = useState(false);
//   const [ecoaurp2cLoading, setEcoaurp2cLoading] = useState(false);
//   const [ecoaurp2cError, setEcoaurp2cError] = useState('');
//   /* B2CL tab (user, 09-12-2026): GSTR-1 "b2cl" sheet - POS bills of
//      Un-Registered customers above 50,000, from /api/reports/gst-summary-b2cl */
//   const [b2clRows, setB2clRows] = useState([]);
//   const [b2clTotals, setB2clTotals] = useState({});
//   const [b2clLoading, setB2clLoading] = useState(false);
//   const [b2clError, setB2clError] = useState('');
//   /* B2CS tab (user, 10-12-2026): GSTR-1 "b2cs" sheet - walk-in and
//      Un-Registered bills up to 50,000 by place of supply and rate,
//      from /api/reports/gst-summary-b2cs */
//   const [b2csRows, setB2csRows] = useState([]);
//   const [b2csTotals, setB2csTotals] = useState({});
//   const [b2csLoading, setB2csLoading] = useState(false);
//   const [b2csError, setB2csError] = useState('');
//   /* CDNR tab (user, 10-12-2026): GSTR-1 "cdnr" sheet - POS returns
//      (credit notes) of Registered customers, from /api/reports/gst-summary-cdnr */
//   const [cdnrRows, setCdnrRows] = useState([]);
//   const [cdnrTotals, setCdnrTotals] = useState({});
//   const [cdnrLoading, setCdnrLoading] = useState(false);
//   const [cdnrError, setCdnrError] = useState('');
//   /* CDNUR tab (user, 10-12-2026): GSTR-1 "cdnur" sheet - POS returns
//      (credit notes) of Un-Registered customers on B2CL bills (above 50,000),
//      from /api/reports/gst-summary-cdnur */
//   const [cdnurRows, setCdnurRows] = useState([]);
//   const [cdnurTotals, setCdnurTotals] = useState({});
//   const [cdnurLoading, setCdnurLoading] = useState(false);
//   const [cdnurError, setCdnurError] = useState('');
//   /* EXEMP tab (user, 10-12-2026): GSTR-1 "exemp" sheet - nil rated,
//      exempted and non-GST supplies in four fixed rows,
//      from /api/reports/gst-summary-exemp */
//   const [exempRows, setExempRows] = useState([]);
//   const [exempTotals, setExempTotals] = useState({});
//   const [exempLoading, setExempLoading] = useState(false);
//   const [exempError, setExempError] = useState('');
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
//       const response = await reportFetch(`/api/reports/gst-report?${params}`, { cache: 'no-store' });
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
//       const response = await reportFetch(`/api/reports/gst-summary-docs?${params}`, { cache: 'no-store' });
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
//       const response = await reportFetch(`/api/reports/gst-summary-b2b?${params}`, { cache: 'no-store' });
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

//   /* B2B,SEZ,DE tab: same bills as B2B (registered customers - there is no
//      SEZ / deemed-export field on a customer), laid out like the GSTR-1
//      "b2b,sez,de" sheet. Reuses /api/reports/gst-summary-b2b. */
//   const loadB2bSez = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setB2bSezRows([]);
//       setB2bSezTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setB2bSezLoading(true);
//     setB2bSezError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-b2b?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the B2B, SEZ, DE summary.');
//       setB2bSezRows(result.rows || []);
//       setB2bSezTotals(result.totals || {});
//     } catch (requestError) {
//       setB2bSezRows([]);
//       setB2bSezTotals({});
//       setB2bSezError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setB2bSezLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'b2bsez') loadB2bSez(); }, [tab, loadB2bSez]);

//   useEffect(() => {
//     if (tab !== 'b2bsez') return undefined;
//     const timer = setInterval(loadB2bSez, 30000);
//     const onFocus = () => loadB2bSez();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadB2bSez]);

//   /* 11-Nov-26, as the sheet shows it */
//   function b2bSezDate(value) {
//     if (!value) return '';
//     const d = new Date(value);
//     if (Number.isNaN(d.getTime())) return '';
//     const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
//     return `${String(d.getDate()).padStart(2, '0')}-${months[d.getMonth()]}-${String(d.getFullYear()).slice(-2)}`;
//   }

//   const B2B_SEZ_TITLE = 'Summary For B2B, SEZ, DE';
//   const B2B_SEZ_HEADERS = [
//     'GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value',
//     'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type',
//     'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount',
//   ];
//   const b2bSezCells = (row) => [
//     row.gstin, row.receiverName, row.invoiceNo, b2bSezDate(row.invoiceDate), amount(row.invoiceValue),
//     row.placeOfSupply, row.reverseCharge, row.applicablePct, row.invoiceType,
//     row.ecommerceGstin, amount(row.rate), amount(row.taxableValue), row.cessAmount,
//   ];

//   function exportB2bSez() {
//     download('gst-summary-b2b-sez-de.xls', toXlsHtml(
//       B2B_SEZ_TITLE,
//       B2B_SEZ_HEADERS,
//       b2bSezRows.map(b2bSezCells),
//       [4, 7, 10, 11]
//     ), 'application/vnd.ms-excel');
//   }

//   /* B2BA tab: registered-customer bills from an earlier month that were
//      edited within the selected dates. Data: /api/reports/gst-summary-b2ba. */
//   const loadB2ba = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setB2baRows([]);
//       setB2baTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setB2baLoading(true);
//     setB2baError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-b2ba?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the B2BA summary.');
//       setB2baRows(result.rows || []);
//       setB2baTotals(result.totals || {});
//     } catch (requestError) {
//       setB2baRows([]);
//       setB2baTotals({});
//       setB2baError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setB2baLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'b2ba') loadB2ba(); }, [tab, loadB2ba]);

//   useEffect(() => {
//     if (tab !== 'b2ba') return undefined;
//     const timer = setInterval(loadB2ba, 30000);
//     const onFocus = () => loadB2ba();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadB2ba]);

//   const B2BA_TITLE = 'Summary For B2BA';
//   const B2BA_HEADERS = [
//     'GSTIN/UIN of Recipient', 'Receiver Name', 'Original Invoice Number', 'Original Invoice date',
//     'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value', 'Place Of Supply',
//     'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type', 'E-Commerce GSTIN',
//     'Rate', 'Taxable Value', 'Cess Amount',
//   ];
//   const B2BA_NUMERIC = [6, 9, 12, 13];
//   const b2baCells = (row) => [
//     row.gstin, row.receiverName, row.originalInvoiceNo, b2bSezDate(row.originalInvoiceDate),
//     row.revisedInvoiceNo, b2bSezDate(row.revisedInvoiceDate), amount(row.invoiceValue), row.placeOfSupply,
//     row.reverseCharge, row.applicablePct, row.invoiceType, row.ecommerceGstin,
//     amount(row.rate), amount(row.taxableValue), row.cessAmount,
//   ];

//   function exportB2ba() {
//     download('gst-summary-b2ba.xls', toXlsHtml(
//       B2BA_TITLE,
//       B2BA_HEADERS,
//       b2baRows.map(b2baCells),
//       B2BA_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* B2CLA tab: un-registered bills above 50,000 from an earlier month that
//      were edited within the selected dates. Data: /api/reports/gst-summary-b2cla. */
//   const loadB2cla = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setB2claRows([]);
//       setB2claTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setB2claLoading(true);
//     setB2claError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-b2cla?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the B2CLA summary.');
//       setB2claRows(result.rows || []);
//       setB2claTotals(result.totals || {});
//     } catch (requestError) {
//       setB2claRows([]);
//       setB2claTotals({});
//       setB2claError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setB2claLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'b2cla') loadB2cla(); }, [tab, loadB2cla]);

//   useEffect(() => {
//     if (tab !== 'b2cla') return undefined;
//     const timer = setInterval(loadB2cla, 30000);
//     const onFocus = () => loadB2cla();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadB2cla]);

//   const B2CLA_TITLE = 'Summary For B2CLA';
//   const B2CLA_HEADERS = [
//     'Original Invoice Number', 'Original Invoice date', 'Original Place Of Supply',
//     'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value',
//     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
//   ];
//   const B2CLA_NUMERIC = [5, 6, 7, 8];
//   const b2claCells = (row) => [
//     row.originalInvoiceNo, b2bSezDate(row.originalInvoiceDate), row.originalPlaceOfSupply,
//     row.revisedInvoiceNo, b2bSezDate(row.revisedInvoiceDate), amount(row.invoiceValue),
//     row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
//   ];

//   function exportB2cla() {
//     download('gst-summary-b2cla.xls', toXlsHtml(
//       B2CLA_TITLE,
//       B2CLA_HEADERS,
//       b2claRows.map(b2claCells),
//       B2CLA_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* B2CSA tab: walk-in / un-registered B2C small bills from an earlier
//      month edited within the selected dates. Data: /api/reports/gst-summary-b2csa. */
//   const loadB2csa = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setB2csaRows([]);
//       setB2csaTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setB2csaLoading(true);
//     setB2csaError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-b2csa?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the B2CSA summary.');
//       setB2csaRows(result.rows || []);
//       setB2csaTotals(result.totals || {});
//     } catch (requestError) {
//       setB2csaRows([]);
//       setB2csaTotals({});
//       setB2csaError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setB2csaLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'b2csa') loadB2csa(); }, [tab, loadB2csa]);

//   useEffect(() => {
//     if (tab !== 'b2csa') return undefined;
//     const timer = setInterval(loadB2csa, 30000);
//     const onFocus = () => loadB2csa();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadB2csa]);

//   const B2CSA_TITLE = 'Summary For B2CSA';
//   const B2CSA_HEADERS = [
//     'Financial Year', 'Original Month', 'Place Of Supply', 'Type',
//     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
//   ];
//   const B2CSA_NUMERIC = [5, 6];
//   const b2csaCells = (row) => [
//     row.finYear, row.originalMonth, row.placeOfSupply, row.type,
//     row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
//   ];

//   function exportB2csa() {
//     download('gst-summary-b2csa.xls', toXlsHtml(
//       B2CSA_TITLE,
//       B2CSA_HEADERS,
//       b2csaRows.map(b2csaCells),
//       B2CSA_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* CDNRA tab: registered-customer credit notes from an earlier month edited
//      within the selected dates. Data: /api/reports/gst-summary-cdnra. */
//   const loadCdnra = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setCdnraRows([]);
//       setCdnraTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setCdnraLoading(true);
//     setCdnraError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-cdnra?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the CDNRA summary.');
//       setCdnraRows(result.rows || []);
//       setCdnraTotals(result.totals || {});
//     } catch (requestError) {
//       setCdnraRows([]);
//       setCdnraTotals({});
//       setCdnraError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setCdnraLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'cdnra') loadCdnra(); }, [tab, loadCdnra]);

//   useEffect(() => {
//     if (tab !== 'cdnra') return undefined;
//     const timer = setInterval(loadCdnra, 30000);
//     const onFocus = () => loadCdnra();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadCdnra]);

//   const CDNRA_TITLE = 'Summary For CDNRA';
//   const CDNRA_HEADERS = [
//     'GSTIN/UIN of Recipient', 'Receiver Name', 'Original Note Number', 'Original Note Date',
//     'Revised Note Number', 'Revised Note Date', 'Note Type', 'Place Of Supply', 'Reverse Charge',
//     'Note Supply Type', 'Note Value', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
//   ];
//   const CDNRA_NUMERIC = [10, 12, 13];
//   const cdnraCells = (row) => [
//     row.gstin, row.receiverName, row.originalNoteNo, b2bSezDate(row.originalNoteDate),
//     row.revisedNoteNo, b2bSezDate(row.revisedNoteDate), row.noteType, row.placeOfSupply, row.reverseCharge,
//     row.noteSupplyType, amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
//   ];

//   function exportCdnra() {
//     download('gst-summary-cdnra.xls', toXlsHtml(
//       CDNRA_TITLE,
//       CDNRA_HEADERS,
//       cdnraRows.map(cdnraCells),
//       CDNRA_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* HSN(B2B) tab: HSN summary of bills to registered customers that have a
//      GST number. Data: /api/reports/gst-summary-hsn-b2b. */
//   const loadHsnB2b = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setHsnB2bRows([]);
//       setHsnB2bTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setHsnB2bLoading(true);
//     setHsnB2bError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-hsn-b2b?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the HSN(B2B) summary.');
//       setHsnB2bRows(result.rows || []);
//       setHsnB2bTotals(result.totals || {});
//     } catch (requestError) {
//       setHsnB2bRows([]);
//       setHsnB2bTotals({});
//       setHsnB2bError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setHsnB2bLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'hsnb2b') loadHsnB2b(); }, [tab, loadHsnB2b]);

//   useEffect(() => {
//     if (tab !== 'hsnb2b') return undefined;
//     const timer = setInterval(loadHsnB2b, 30000);
//     const onFocus = () => loadHsnB2b();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadHsnB2b]);

//   const HSN_B2B_TITLE = 'Summary For HSN - B2B';
//   const HSN_B2B_HEADERS = [
//     'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value',
//     'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
//   ];
//   const HSN_B2B_NUMERIC = [3, 4, 5, 6, 7, 8, 9];
//   const hsnB2bCells = (row) => [
//     row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue), amount(row.rate),
//     amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), row.cessAmount,
//   ];

//   function exportHsnB2b() {
//     download('gst-summary-hsn-b2b.xls', toXlsHtml(
//       HSN_B2B_TITLE,
//       HSN_B2B_HEADERS,
//       hsnB2bRows.map(hsnB2bCells),
//       HSN_B2B_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* HSN(B2C) tab: HSN summary of walk-in / un-registered bills and
//      registered customers without a GST number. Data: /api/reports/gst-summary-hsn-b2c. */
//   const loadHsnB2c = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setHsnB2cRows([]);
//       setHsnB2cTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setHsnB2cLoading(true);
//     setHsnB2cError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-hsn-b2c?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the HSN(B2C) summary.');
//       setHsnB2cRows(result.rows || []);
//       setHsnB2cTotals(result.totals || {});
//     } catch (requestError) {
//       setHsnB2cRows([]);
//       setHsnB2cTotals({});
//       setHsnB2cError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setHsnB2cLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'hsnb2c') loadHsnB2c(); }, [tab, loadHsnB2c]);

//   useEffect(() => {
//     if (tab !== 'hsnb2c') return undefined;
//     const timer = setInterval(loadHsnB2c, 30000);
//     const onFocus = () => loadHsnB2c();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadHsnB2c]);

//   const HSN_B2C_TITLE = 'Summary For HSN - B2C';
//   const HSN_B2C_HEADERS = [
//     'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value',
//     'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
//   ];
//   const HSN_B2C_NUMERIC = [3, 4, 5, 6, 7, 8, 9];
//   const hsnB2cCells = (row) => [
//     row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue), amount(row.rate),
//     amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), row.cessAmount,
//   ];

//   function exportHsnB2c() {
//     download('gst-summary-hsn-b2c.xls', toXlsHtml(
//       HSN_B2C_TITLE,
//       HSN_B2C_HEADERS,
//       hsnB2cRows.map(hsnB2cCells),
//       HSN_B2C_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* CDNURA tab: CDNUR credit notes (un-registered, inter-state bills above
//      1,00,000) from an earlier month edited within the selected dates.
//      Data: /api/reports/gst-summary-cdnura. */
//   const loadCdnura = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setCdnuraRows([]);
//       setCdnuraTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setCdnuraLoading(true);
//     setCdnuraError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-cdnura?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the CDNURA summary.');
//       setCdnuraRows(result.rows || []);
//       setCdnuraTotals(result.totals || {});
//     } catch (requestError) {
//       setCdnuraRows([]);
//       setCdnuraTotals({});
//       setCdnuraError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setCdnuraLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'cdnura') loadCdnura(); }, [tab, loadCdnura]);

//   useEffect(() => {
//     if (tab !== 'cdnura') return undefined;
//     const timer = setInterval(loadCdnura, 30000);
//     const onFocus = () => loadCdnura();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadCdnura]);

//   const CDNURA_TITLE = 'Summary For CDNURA';
//   const CDNURA_HEADERS = [
//     'UR Type', 'Original Note Number', 'Original Note Date', 'Revised Note Number', 'Revised Note Date',
//     'Note Type', 'Place Of Supply', 'Note Value', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
//   ];
//   const CDNURA_NUMERIC = [7, 9, 10];
//   const cdnuraCells = (row) => [
//     row.urType, row.originalNoteNo, b2bSezDate(row.originalNoteDate), row.revisedNoteNo, b2bSezDate(row.revisedNoteDate),
//     row.noteType, row.placeOfSupply, amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
//   ];

//   function exportCdnura() {
//     download('gst-summary-cdnura.xls', toXlsHtml(
//       CDNURA_TITLE,
//       CDNURA_HEADERS,
//       cdnuraRows.map(cdnuraCells),
//       CDNURA_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* ECO tab: orders of the e-commerce website (its own database on the same
//      cluster), not cancelled, placed within the selected dates.
//      Data: /api/reports/gst-summary-eco. */
//   const loadEco = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setEcoRows([]);
//       setEcoTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setEcoLoading(true);
//     setEcoError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-eco?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the ECO summary.');
//       setEcoRows(result.rows || []);
//       setEcoTotals(result.totals || {});
//     } catch (requestError) {
//       setEcoRows([]);
//       setEcoTotals({});
//       setEcoError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setEcoLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'eco') loadEco(); }, [tab, loadEco]);

//   useEffect(() => {
//     if (tab !== 'eco') return undefined;
//     const timer = setInterval(loadEco, 30000);
//     const onFocus = () => loadEco();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadEco]);

//   const ECO_TITLE = 'Summary For Supplies through ECO';
//   const ECO_HEADERS = [
//     'Nature of Supply', 'GSTIN of E-Commerce Operator', 'E-Commerce Operator Name',
//     'Net value of supplies', 'Integrated tax', 'Central tax', 'State/UT tax', 'Cess',
//   ];
//   const ECO_NUMERIC = [3, 4, 5, 6, 7];
//   const ecoCells = (row) => [
//     row.natureOfSupply, row.ecoGstin, row.ecoName,
//     amount(row.netValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), amount(row.cess),
//   ];

//   function exportEco() {
//     download('gst-summary-eco.xls', toXlsHtml(
//       ECO_TITLE,
//       ECO_HEADERS,
//       ecoRows.map(ecoCells),
//       ECO_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* ECOA tab: earlier months of e-commerce website orders where an order
//      changed status within the selected dates, with each month's revised
//      totals. Data: /api/reports/gst-summary-ecoa. */
//   const loadEcoa = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setEcoaRows([]);
//       setEcoaTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setEcoaLoading(true);
//     setEcoaError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-ecoa?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the ECOA summary.');
//       setEcoaRows(result.rows || []);
//       setEcoaTotals(result.totals || {});
//     } catch (requestError) {
//       setEcoaRows([]);
//       setEcoaTotals({});
//       setEcoaError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setEcoaLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'ecoa') loadEcoa(); }, [tab, loadEcoa]);

//   useEffect(() => {
//     if (tab !== 'ecoa') return undefined;
//     const timer = setInterval(loadEcoa, 30000);
//     const onFocus = () => loadEcoa();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadEcoa]);

//   const ECOA_TITLE = 'Summary For Amended Supplies through ECO';
//   const ECOA_HEADERS = [
//     'Nature of Supply', 'Financial Year', 'Original Month/Quarter',
//     'Original GSTIN of E-Commerce Operator', 'Revised GSTIN of E-Commerce Operator', 'E-Commerce Operator Name',
//     'Revised Net value of supplies', 'Integrated tax', 'Central tax', 'State/UT tax', 'Cess',
//   ];
//   const ECOA_NUMERIC = [6, 7, 8, 9, 10];
//   const ecoaCells = (row) => [
//     row.natureOfSupply, row.finYear, row.originalMonth,
//     row.originalGstin, row.revisedGstin, row.ecoName,
//     amount(row.netValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), amount(row.cess),
//   ];

//   function exportEcoa() {
//     download('gst-summary-ecoa.xls', toXlsHtml(
//       ECOA_TITLE,
//       ECOA_HEADERS,
//       ecoaRows.map(ecoaCells),
//       ECOA_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* ECOB2B tab: e-commerce website orders of customers with a valid GST
//      number, one row per order per rate. Data: /api/reports/gst-summary-ecob2b. */
//   const loadEcob2b = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setEcob2bRows([]);
//       setEcob2bTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setEcob2bLoading(true);
//     setEcob2bError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-ecob2b?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the ECOB2B summary.');
//       setEcob2bRows(result.rows || []);
//       setEcob2bTotals(result.totals || {});
//     } catch (requestError) {
//       setEcob2bRows([]);
//       setEcob2bTotals({});
//       setEcob2bError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setEcob2bLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'ecob2b') loadEcob2b(); }, [tab, loadEcob2b]);

//   useEffect(() => {
//     if (tab !== 'ecob2b') return undefined;
//     const timer = setInterval(loadEcob2b, 30000);
//     const onFocus = () => loadEcob2b();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadEcob2b]);

//   const ECOB2B_TITLE = 'Summary For Supplies U/s 9(5)-15-B2B';
//   const ECOB2B_HEADERS = [
//     'Supplier GSTIN/UIN', 'Supplier Name', 'Recipient GSTIN/UIN', 'Recipient Name', 'Document Number', 'Document Date',
//     'Value of supplies made', 'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
//   ];
//   const ECOB2B_NUMERIC = [6, 9, 10];
//   const ecob2bCells = (row) => [
//     row.supplierGstin, row.supplierName, row.recipientGstin, row.recipientName, row.documentNo, b2bSezDate(row.documentDate),
//     amount(row.value), row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
//   ];

//   function exportEcob2b() {
//     download('gst-summary-ecob2b.xls', toXlsHtml(
//       ECOB2B_TITLE,
//       ECOB2B_HEADERS,
//       ecob2bRows.map(ecob2bCells),
//       ECOB2B_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* ECOURP2B tab: the ECOB2B orders, shown only when the supplier (location /
//      business) has no GSTIN. Data: /api/reports/gst-summary-ecourp2b. */
//   const loadEcourp2b = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setEcourp2bRows([]);
//       setEcourp2bTotals({});
//       setEcourp2bRegistered(false);
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setEcourp2bLoading(true);
//     setEcourp2bError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-ecourp2b?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the ECOURP2B summary.');
//       setEcourp2bRows(result.rows || []);
//       setEcourp2bTotals(result.totals || {});
//       setEcourp2bRegistered(Boolean(result.supplierRegistered));
//     } catch (requestError) {
//       setEcourp2bRows([]);
//       setEcourp2bTotals({});
//       setEcourp2bRegistered(false);
//       setEcourp2bError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setEcourp2bLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'ecourp2b') loadEcourp2b(); }, [tab, loadEcourp2b]);

//   useEffect(() => {
//     if (tab !== 'ecourp2b') return undefined;
//     const timer = setInterval(loadEcourp2b, 30000);
//     const onFocus = () => loadEcourp2b();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadEcourp2b]);

//   const ECOURP2B_TITLE = 'Summary For Supplies U/s 9(5)-15-URP2B';
//   const ECOURP2B_HEADERS = [
//     'Recipient GSTIN/UIN', 'Recipient Name', 'Document Number', 'Document Date', 'Value of supplies made',
//     'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
//   ];
//   const ECOURP2B_NUMERIC = [4, 7, 8];
//   const ecourp2bCells = (row) => [
//     row.recipientGstin, row.recipientName, row.documentNo, b2bSezDate(row.documentDate), amount(row.value),
//     row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
//   ];

//   function exportEcourp2b() {
//     download('gst-summary-ecourp2b.xls', toXlsHtml(
//       ECOURP2B_TITLE,
//       ECOURP2B_HEADERS,
//       ecourp2bRows.map(ecourp2bCells),
//       ECOURP2B_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* ECOB2C tab: e-commerce website orders of customers without a valid GST
//      number, by place of supply and rate. Data: /api/reports/gst-summary-ecob2c. */
//   const loadEcob2c = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setEcob2cRows([]);
//       setEcob2cTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setEcob2cLoading(true);
//     setEcob2cError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-ecob2c?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the ECOB2C summary.');
//       setEcob2cRows(result.rows || []);
//       setEcob2cTotals(result.totals || {});
//     } catch (requestError) {
//       setEcob2cRows([]);
//       setEcob2cTotals({});
//       setEcob2cError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setEcob2cLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'ecob2c') loadEcob2c(); }, [tab, loadEcob2c]);

//   useEffect(() => {
//     if (tab !== 'ecob2c') return undefined;
//     const timer = setInterval(loadEcob2c, 30000);
//     const onFocus = () => loadEcob2c();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadEcob2c]);

//   const ECOB2C_TITLE = 'Summary For Supplies U/s 9(5)-15-B2C';
//   const ECOB2C_HEADERS = ['Supplier GSTIN/UIN', 'Supplier Name', 'Place Of Supply', 'Taxable Value', 'Rate', 'Cess Amount'];
//   const ECOB2C_NUMERIC = [3, 4];
//   const ecob2cCells = (row) => [
//     row.supplierGstin, row.supplierName, row.placeOfSupply, amount(row.taxableValue), amount(row.rate), row.cessAmount,
//   ];

//   function exportEcob2c() {
//     download('gst-summary-ecob2c.xls', toXlsHtml(
//       ECOB2C_TITLE,
//       ECOB2C_HEADERS,
//       ecob2cRows.map(ecob2cCells),
//       ECOB2C_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* ECOAB2B tab: earlier-month website orders of GST customers whose status
//      changed within the selected dates. Data: /api/reports/gst-summary-ecoab2b. */
//   const loadEcoab2b = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setEcoab2bRows([]);
//       setEcoab2bTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setEcoab2bLoading(true);
//     setEcoab2bError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-ecoab2b?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the ECOAB2B summary.');
//       setEcoab2bRows(result.rows || []);
//       setEcoab2bTotals(result.totals || {});
//     } catch (requestError) {
//       setEcoab2bRows([]);
//       setEcoab2bTotals({});
//       setEcoab2bError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setEcoab2bLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'ecoab2b') loadEcoab2b(); }, [tab, loadEcoab2b]);

//   useEffect(() => {
//     if (tab !== 'ecoab2b') return undefined;
//     const timer = setInterval(loadEcoab2b, 30000);
//     const onFocus = () => loadEcoab2b();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadEcoab2b]);

//   const ECOAB2B_TITLE = 'Summary For Supplies U/s 9(5) - 15A-B2B';
//   const ECOAB2B_HEADERS = [
//     'Supplier GSTIN/UIN', 'Supplier Name', 'Recipient GSTIN/UIN', 'Recipient Name',
//     'Original Document Number', 'Original Document Date', 'Revised Document Number', 'Revised Document Date',
//     'Value of supplies made', 'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
//   ];
//   const ECOAB2B_NUMERIC = [8, 11, 12];
//   const ecoab2bCells = (row) => [
//     row.supplierGstin, row.supplierName, row.recipientGstin, row.recipientName,
//     row.originalDocumentNo, b2bSezDate(row.originalDocumentDate), row.revisedDocumentNo, b2bSezDate(row.revisedDocumentDate),
//     amount(row.value), row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
//   ];

//   function exportEcoab2b() {
//     download('gst-summary-ecoab2b.xls', toXlsHtml(
//       ECOAB2B_TITLE,
//       ECOAB2B_HEADERS,
//       ecoab2bRows.map(ecoab2bCells),
//       ECOAB2B_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* ECOURP2C tab: the ECOB2C rows, shown only when the supplier (location /
//      business) has no GSTIN. Data: /api/reports/gst-summary-ecourp2c. */
//   const loadEcourp2c = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setEcourp2cRows([]);
//       setEcourp2cTotals({});
//       setEcourp2cRegistered(false);
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setEcourp2cLoading(true);
//     setEcourp2cError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-ecourp2c?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the ECOURP2C summary.');
//       setEcourp2cRows(result.rows || []);
//       setEcourp2cTotals(result.totals || {});
//       setEcourp2cRegistered(Boolean(result.supplierRegistered));
//     } catch (requestError) {
//       setEcourp2cRows([]);
//       setEcourp2cTotals({});
//       setEcourp2cRegistered(false);
//       setEcourp2cError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setEcourp2cLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'ecourp2c') loadEcourp2c(); }, [tab, loadEcourp2c]);

//   useEffect(() => {
//     if (tab !== 'ecourp2c') return undefined;
//     const timer = setInterval(loadEcourp2c, 30000);
//     const onFocus = () => loadEcourp2c();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadEcourp2c]);

//   const ECOURP2C_TITLE = 'Summary For Supplies U/s 9(5)-15-URP2C';
//   const ECOURP2C_HEADERS = ['Place Of Supply', 'Taxable Value', 'Rate', 'Cess Amount'];
//   const ECOURP2C_NUMERIC = [1, 2];
//   const ecourp2cCells = (row) => [row.placeOfSupply, amount(row.taxableValue), amount(row.rate), row.cessAmount];

//   function exportEcourp2c() {
//     download('gst-summary-ecourp2c.xls', toXlsHtml(
//       ECOURP2C_TITLE,
//       ECOURP2C_HEADERS,
//       ecourp2cRows.map(ecourp2cCells),
//       ECOURP2C_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* ECOAB2C tab: earlier-month website orders of customers without GST whose
//      status changed in this period - each such month's revised ECOB2C rows.
//      Data: /api/reports/gst-summary-ecoab2c. */
//   const loadEcoab2c = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setEcoab2cRows([]);
//       setEcoab2cTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setEcoab2cLoading(true);
//     setEcoab2cError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-ecoab2c?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the ECOAB2C summary.');
//       setEcoab2cRows(result.rows || []);
//       setEcoab2cTotals(result.totals || {});
//     } catch (requestError) {
//       setEcoab2cRows([]);
//       setEcoab2cTotals({});
//       setEcoab2cError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setEcoab2cLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'ecoab2c') loadEcoab2c(); }, [tab, loadEcoab2c]);

//   useEffect(() => {
//     if (tab !== 'ecoab2c') return undefined;
//     const timer = setInterval(loadEcoab2c, 30000);
//     const onFocus = () => loadEcoab2c();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadEcoab2c]);

//   const ECOAB2C_TITLE = 'Summary For Supplies U/s 9(5)-15A-B2C';
//   const ECOAB2C_HEADERS = ['Financial Year', 'Original Month', 'Supplier GSTIN/UIN', 'Supplier Name',
//     'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount'];
//   const ECOAB2C_NUMERIC = [5, 6];
//   const ecoab2cCells = (row) => [row.finYear, row.originalMonth, row.supplierGstin, row.supplierName,
//     row.placeOfSupply, amount(row.rate), amount(row.taxableValue), row.cessAmount];

//   function exportEcoab2c() {
//     download('gst-summary-ecoab2c.xls', toXlsHtml(
//       ECOAB2C_TITLE,
//       ECOAB2C_HEADERS,
//       ecoab2cRows.map(ecoab2cCells),
//       ECOAB2C_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* ECOAURP2B tab: the ECOAB2B rows without supplier columns, shown only when
//      the supplier (location / business) has no GSTIN.
//      Data: /api/reports/gst-summary-ecoaurp2b. */
//   const loadEcoaurp2b = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setEcoaurp2bRows([]);
//       setEcoaurp2bTotals({});
//       setEcoaurp2bRegistered(false);
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setEcoaurp2bLoading(true);
//     setEcoaurp2bError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-ecoaurp2b?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the ECOAURP2B summary.');
//       setEcoaurp2bRows(result.rows || []);
//       setEcoaurp2bTotals(result.totals || {});
//       setEcoaurp2bRegistered(Boolean(result.supplierRegistered));
//     } catch (requestError) {
//       setEcoaurp2bRows([]);
//       setEcoaurp2bTotals({});
//       setEcoaurp2bRegistered(false);
//       setEcoaurp2bError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setEcoaurp2bLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'ecoaurp2b') loadEcoaurp2b(); }, [tab, loadEcoaurp2b]);

//   useEffect(() => {
//     if (tab !== 'ecoaurp2b') return undefined;
//     const timer = setInterval(loadEcoaurp2b, 30000);
//     const onFocus = () => loadEcoaurp2b();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadEcoaurp2b]);

//   const ECOAURP2B_TITLE = 'Summary For Supplies U/s 9(5)-15A-URP2B';
//   const ECOAURP2B_HEADERS = [
//     'Recipient GSTIN/UIN', 'Recipient Name', 'Original Document Number', 'Original Document Date',
//     'Revised Document Number', 'Revised Document Date', 'Value of supplies made', 'Document type',
//     'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount',
//   ];
//   const ECOAURP2B_NUMERIC = [6, 9, 10];
//   const ecoaurp2bCells = (row) => [
//     row.recipientGstin, row.recipientName, row.originalDocumentNo, b2bSezDate(row.originalDocumentDate),
//     row.revisedDocumentNo, b2bSezDate(row.revisedDocumentDate), amount(row.value), row.documentType,
//     row.placeOfSupply, amount(row.rate), amount(row.taxableValue), row.cessAmount,
//   ];

//   function exportEcoaurp2b() {
//     download('gst-summary-ecoaurp2b.xls', toXlsHtml(
//       ECOAURP2B_TITLE,
//       ECOAURP2B_HEADERS,
//       ecoaurp2bRows.map(ecoaurp2bCells),
//       ECOAURP2B_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   /* ECOAURP2C tab: the ECOAB2C rows without supplier columns, shown only when
//      the supplier (location / business) has no GSTIN.
//      Data: /api/reports/gst-summary-ecoaurp2c. */
//   const loadEcoaurp2c = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setEcoaurp2cRows([]);
//       setEcoaurp2cTotals({});
//       setEcoaurp2cRegistered(false);
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setEcoaurp2cLoading(true);
//     setEcoaurp2cError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-ecoaurp2c?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the ECOAURP2C summary.');
//       setEcoaurp2cRows(result.rows || []);
//       setEcoaurp2cTotals(result.totals || {});
//       setEcoaurp2cRegistered(Boolean(result.supplierRegistered));
//     } catch (requestError) {
//       setEcoaurp2cRows([]);
//       setEcoaurp2cTotals({});
//       setEcoaurp2cRegistered(false);
//       setEcoaurp2cError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setEcoaurp2cLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'ecoaurp2c') loadEcoaurp2c(); }, [tab, loadEcoaurp2c]);

//   useEffect(() => {
//     if (tab !== 'ecoaurp2c') return undefined;
//     const timer = setInterval(loadEcoaurp2c, 30000);
//     const onFocus = () => loadEcoaurp2c();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadEcoaurp2c]);

//   const ECOAURP2C_TITLE = 'Summary For Supplies U/s 9(5)-15A-URP2C';
//   const ECOAURP2C_HEADERS = ['Financial Year', 'Original Month', 'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount'];
//   const ECOAURP2C_NUMERIC = [3, 4];
//   const ecoaurp2cCells = (row) => [row.finYear, row.originalMonth, row.placeOfSupply,
//     amount(row.rate), amount(row.taxableValue), row.cessAmount];

//   function exportEcoaurp2c() {
//     download('gst-summary-ecoaurp2c.xls', toXlsHtml(
//       ECOAURP2C_TITLE,
//       ECOAURP2C_HEADERS,
//       ecoaurp2cRows.map(ecoaurp2cCells),
//       ECOAURP2C_NUMERIC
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
//       const response = await reportFetch(`/api/reports/gst-summary-b2cl?${params}`, { cache: 'no-store' });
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

//   const loadB2cs = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setB2csRows([]);
//       setB2csTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setB2csLoading(true);
//     setB2csError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-b2cs?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the B2CS summary.');
//       setB2csRows(result.rows || []);
//       setB2csTotals(result.totals || {});
//     } catch (requestError) {
//       setB2csRows([]);
//       setB2csTotals({});
//       setB2csError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setB2csLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'b2cs') loadB2cs(); }, [tab, loadB2cs]);

//   /* B2CS stays live too: new bills appear without pressing Search */
//   useEffect(() => {
//     if (tab !== 'b2cs') return undefined;
//     const timer = setInterval(loadB2cs, 30000);
//     const onFocus = () => loadB2cs();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadB2cs]);

//   const B2CS_HEADERS = [
//     'Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value',
//     'Cess Amount', 'E-Commerce GSTIN',
//   ];
//   const B2CS_NUMERIC = [3, 4];
//   const b2csCells = (row) => [
//     row.type, row.placeOfSupply, row.applicablePct, amount(row.rate), amount(row.taxableValue),
//     row.cessAmount, row.ecommerceGstin,
//   ];

//   function exportB2cs() {
//     download('gst-summary-b2cs.xls', toXlsHtml(
//       'Summary For B2CS(7)',
//       B2CS_HEADERS,
//       b2csRows.map(b2csCells),
//       B2CS_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   const loadCdnr = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setCdnrRows([]);
//       setCdnrTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setCdnrLoading(true);
//     setCdnrError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-cdnr?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the CDNR summary.');
//       setCdnrRows(result.rows || []);
//       setCdnrTotals(result.totals || {});
//     } catch (requestError) {
//       setCdnrRows([]);
//       setCdnrTotals({});
//       setCdnrError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setCdnrLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'cdnr') loadCdnr(); }, [tab, loadCdnr]);

//   /* CDNR stays live too: new returns appear without pressing Search */
//   useEffect(() => {
//     if (tab !== 'cdnr') return undefined;
//     const timer = setInterval(loadCdnr, 30000);
//     const onFocus = () => loadCdnr();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadCdnr]);

//   const CDNR_HEADERS = [
//     'GSTIN/UIN of Recipient', 'Receiver Name', 'Note Number', 'Note Date', 'Note Type',
//     'Place Of Supply', 'Reverse Charge', 'Note Supply Type', 'Note Value',
//     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
//   ];
//   const CDNR_NUMERIC = [8, 10, 11];
//   const cdnrCells = (row) => [
//     row.gstin, row.receiverName, row.noteNo, b2bDate(row.noteDate), row.noteType,
//     row.placeOfSupply, row.reverseCharge, row.noteSupplyType, amount(row.noteValue),
//     row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
//   ];

//   function exportCdnr() {
//     download('gst-summary-cdnr.xls', toXlsHtml(
//       'Summary For CDNR(9B)',
//       CDNR_HEADERS,
//       cdnrRows.map(cdnrCells),
//       CDNR_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   const loadCdnur = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setCdnurRows([]);
//       setCdnurTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setCdnurLoading(true);
//     setCdnurError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-cdnur?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the CDNUR summary.');
//       setCdnurRows(result.rows || []);
//       setCdnurTotals(result.totals || {});
//     } catch (requestError) {
//       setCdnurRows([]);
//       setCdnurTotals({});
//       setCdnurError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setCdnurLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'cdnur') loadCdnur(); }, [tab, loadCdnur]);

//   /* CDNUR stays live too: new returns appear without pressing Search */
//   useEffect(() => {
//     if (tab !== 'cdnur') return undefined;
//     const timer = setInterval(loadCdnur, 30000);
//     const onFocus = () => loadCdnur();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadCdnur]);

//   const CDNUR_HEADERS = [
//     'UR Type', 'Note Number', 'Note Date', 'Note Type', 'Place Of Supply', 'Note Value',
//     'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
//   ];
//   const CDNUR_NUMERIC = [5, 7, 8];
//   const cdnurCells = (row) => [
//     row.urType, row.noteNo, b2bDate(row.noteDate), row.noteType, row.placeOfSupply,
//     amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
//   ];

//   function exportCdnur() {
//     download('gst-summary-cdnur.xls', toXlsHtml(
//       'Summary For CDNUR(9B)',
//       CDNUR_HEADERS,
//       cdnurRows.map(cdnurCells),
//       CDNUR_NUMERIC
//     ), 'application/vnd.ms-excel');
//   }

//   const loadExemp = useCallback(async () => {
//     if (!business || !applied.fromDate || !applied.toDate) {
//       setExempRows([]);
//       setExempTotals({});
//       return;
//     }
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     setExempLoading(true);
//     setExempError('');
//     try {
//       const response = await reportFetch(`/api/reports/gst-summary-exemp?${params}`, { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not load the EXEMP summary.');
//       setExempRows(result.rows || []);
//       setExempTotals(result.totals || {});
//     } catch (requestError) {
//       setExempRows([]);
//       setExempTotals({});
//       setExempError(requestError.message || 'Could not reach the server.');
//     } finally {
//       setExempLoading(false);
//     }
//   }, [business, applied, finYear, isLocationLocked, location]);

//   useEffect(() => { if (tab === 'exemp') loadExemp(); }, [tab, loadExemp]);

//   /* EXEMP stays live too: new bills appear without pressing Search */
//   useEffect(() => {
//     if (tab !== 'exemp') return undefined;
//     const timer = setInterval(loadExemp, 30000);
//     const onFocus = () => loadExemp();
//     window.addEventListener('focus', onFocus);
//     return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
//   }, [tab, loadExemp]);

//   const EXEMP_HEADERS = [
//     'Description', 'Nil Rated Supplies', 'Exempted (other than nil rated/non GST supply )', 'Non-GST supplies',
//   ];
//   const EXEMP_NUMERIC = [1, 2, 3];
//   const exempCells = (row) => [
//     row.description, amount(row.nilRated), amount(row.exempted), amount(row.nonGst),
//   ];
//   const EXEMP_TITLE = 'Summary For Nil rated, exempted and non GST outward supplies (8)';

//   function exportExemp() {
//     download('gst-summary-exemp.xls', toXlsHtml(
//       EXEMP_TITLE,
//       EXEMP_HEADERS,
//       exempRows.map(exempCells),
//       EXEMP_NUMERIC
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
//       const response = await reportFetch(`/api/reports/gst-summary-hsn?${params}`, { cache: 'no-store' });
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
//       'Summary For HSN',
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
//   const b2bSezJson = () => downloadJson('gst-summary-b2b-sez-de.json', B2B_SEZ_TITLE,
//     B2B_SEZ_HEADERS, [4, 7, 10, 11], b2bSezRows.map(b2bSezCells));
//   const b2baJson = () => downloadJson('gst-summary-b2ba.json', B2BA_TITLE,
//     B2BA_HEADERS, B2BA_NUMERIC, b2baRows.map(b2baCells));
//   const b2claJson = () => downloadJson('gst-summary-b2cla.json', B2CLA_TITLE,
//     B2CLA_HEADERS, B2CLA_NUMERIC, b2claRows.map(b2claCells));
//   const b2csaJson = () => downloadJson('gst-summary-b2csa.json', B2CSA_TITLE,
//     B2CSA_HEADERS, B2CSA_NUMERIC, b2csaRows.map(b2csaCells));
//   const cdnraJson = () => downloadJson('gst-summary-cdnra.json', CDNRA_TITLE,
//     CDNRA_HEADERS, CDNRA_NUMERIC, cdnraRows.map(cdnraCells));
//   const hsnB2bJson = () => downloadJson('gst-summary-hsn-b2b.json', HSN_B2B_TITLE,
//     HSN_B2B_HEADERS, HSN_B2B_NUMERIC, hsnB2bRows.map(hsnB2bCells));
//   const hsnB2cJson = () => downloadJson('gst-summary-hsn-b2c.json', HSN_B2C_TITLE,
//     HSN_B2C_HEADERS, HSN_B2C_NUMERIC, hsnB2cRows.map(hsnB2cCells));
//   const cdnuraJson = () => downloadJson('gst-summary-cdnura.json', CDNURA_TITLE,
//     CDNURA_HEADERS, CDNURA_NUMERIC, cdnuraRows.map(cdnuraCells));
//   const ecoJson = () => downloadJson('gst-summary-eco.json', ECO_TITLE,
//     ECO_HEADERS, ECO_NUMERIC, ecoRows.map(ecoCells));
//   const ecoaJson = () => downloadJson('gst-summary-ecoa.json', ECOA_TITLE,
//     ECOA_HEADERS, ECOA_NUMERIC, ecoaRows.map(ecoaCells));
//   const ecob2bJson = () => downloadJson('gst-summary-ecob2b.json', ECOB2B_TITLE,
//     ECOB2B_HEADERS, ECOB2B_NUMERIC, ecob2bRows.map(ecob2bCells));
//   const ecourp2bJson = () => downloadJson('gst-summary-ecourp2b.json', ECOURP2B_TITLE,
//     ECOURP2B_HEADERS, ECOURP2B_NUMERIC, ecourp2bRows.map(ecourp2bCells));
//   const ecob2cJson = () => downloadJson('gst-summary-ecob2c.json', ECOB2C_TITLE,
//     ECOB2C_HEADERS, ECOB2C_NUMERIC, ecob2cRows.map(ecob2cCells));
//   const ecoab2bJson = () => downloadJson('gst-summary-ecoab2b.json', ECOAB2B_TITLE,
//     ECOAB2B_HEADERS, ECOAB2B_NUMERIC, ecoab2bRows.map(ecoab2bCells));
//   const ecourp2cJson = () => downloadJson('gst-summary-ecourp2c.json', ECOURP2C_TITLE,
//     ECOURP2C_HEADERS, ECOURP2C_NUMERIC, ecourp2cRows.map(ecourp2cCells));
//   const ecoab2cJson = () => downloadJson('gst-summary-ecoab2c.json', ECOAB2C_TITLE,
//     ECOAB2C_HEADERS, ECOAB2C_NUMERIC, ecoab2cRows.map(ecoab2cCells));
//   const ecoaurp2bJson = () => downloadJson('gst-summary-ecoaurp2b.json', ECOAURP2B_TITLE,
//     ECOAURP2B_HEADERS, ECOAURP2B_NUMERIC, ecoaurp2bRows.map(ecoaurp2bCells));
//   const ecoaurp2cJson = () => downloadJson('gst-summary-ecoaurp2c.json', ECOAURP2C_TITLE,
//     ECOAURP2C_HEADERS, ECOAURP2C_NUMERIC, ecoaurp2cRows.map(ecoaurp2cCells));
//   const b2clJson = () => downloadJson('gst-summary-b2cl.json', 'Summary For B2CL',
//     B2CL_HEADERS, B2CL_NUMERIC, b2clRows.map(b2clCells));
//   const b2csJson = () => downloadJson('gst-summary-b2cs.json', 'Summary For B2CS',
//     B2CS_HEADERS, B2CS_NUMERIC, b2csRows.map(b2csCells));
//   const cdnrJson = () => downloadJson('gst-summary-cdnr.json', 'Summary For CDNR',
//     CDNR_HEADERS, CDNR_NUMERIC, cdnrRows.map(cdnrCells));
//   const cdnurJson = () => downloadJson('gst-summary-cdnur.json', 'Summary For CDNUR',
//     CDNUR_HEADERS, CDNUR_NUMERIC, cdnurRows.map(cdnurCells));
//   const exempJson = () => downloadJson('gst-summary-exemp.json', EXEMP_TITLE,
//     EXEMP_HEADERS, EXEMP_NUMERIC, exempRows.map(exempCells));
//   const hsnJson = () => downloadJson('gst-summary-hsn.json', 'Summary For HSN',
//     HSN_HEADERS, HSN_NUMERIC, hsnRows.map(hsnCells));

//   /* DOWNLOAD ALL EXCEL (user, 21-12-2026): one .xlsx with the 23 report tabs
//      as 23 sheets, in the same order as the tab buttons. Each entry reuses the
//      tab's own API, headers, numeric columns and cell mapper, so every sheet
//      matches that tab's single Export to Excel. */
//   const [allExporting, setAllExporting] = useState(false);
//   const ALL_SHEETS = [
//     { sheet: 'docs', api: 'gst-summary-docs', title: 'Summary of documents issued during the tax period (13)',
//       headers: DOCS_HEADERS, numeric: [3, 4],
//       cells: (row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled] },
//     { sheet: 'b2b,sez,de', api: 'gst-summary-b2b', title: B2B_SEZ_TITLE, headers: B2B_SEZ_HEADERS, numeric: [4, 7, 10, 11], cells: b2bSezCells },
//     { sheet: 'b2ba', api: 'gst-summary-b2ba', title: B2BA_TITLE, headers: B2BA_HEADERS, numeric: B2BA_NUMERIC, cells: b2baCells },
//     { sheet: 'b2cl', api: 'gst-summary-b2cl', title: 'Summary For B2CL(5)', headers: B2CL_HEADERS, numeric: B2CL_NUMERIC, cells: b2clCells },
//     { sheet: 'b2cla', api: 'gst-summary-b2cla', title: B2CLA_TITLE, headers: B2CLA_HEADERS, numeric: B2CLA_NUMERIC, cells: b2claCells },
//     { sheet: 'b2cs', api: 'gst-summary-b2cs', title: 'Summary For B2CS(7)', headers: B2CS_HEADERS, numeric: B2CS_NUMERIC, cells: b2csCells },
//     { sheet: 'b2csa', api: 'gst-summary-b2csa', title: B2CSA_TITLE, headers: B2CSA_HEADERS, numeric: B2CSA_NUMERIC, cells: b2csaCells },
//     { sheet: 'cdnr', api: 'gst-summary-cdnr', title: 'Summary For CDNR(9B)', headers: CDNR_HEADERS, numeric: CDNR_NUMERIC, cells: cdnrCells },
//     { sheet: 'cdnra', api: 'gst-summary-cdnra', title: CDNRA_TITLE, headers: CDNRA_HEADERS, numeric: CDNRA_NUMERIC, cells: cdnraCells },
//     { sheet: 'cdnur', api: 'gst-summary-cdnur', title: 'Summary For CDNUR(9B)', headers: CDNUR_HEADERS, numeric: CDNUR_NUMERIC, cells: cdnurCells },
//     { sheet: 'cdnura', api: 'gst-summary-cdnura', title: CDNURA_TITLE, headers: CDNURA_HEADERS, numeric: CDNURA_NUMERIC, cells: cdnuraCells },
//     { sheet: 'hsn(b2b)', api: 'gst-summary-hsn-b2b', title: HSN_B2B_TITLE, headers: HSN_B2B_HEADERS, numeric: HSN_B2B_NUMERIC, cells: hsnB2bCells },
//     { sheet: 'hsn(b2c)', api: 'gst-summary-hsn-b2c', title: HSN_B2C_TITLE, headers: HSN_B2C_HEADERS, numeric: HSN_B2C_NUMERIC, cells: hsnB2cCells },
//     { sheet: 'eco', api: 'gst-summary-eco', title: ECO_TITLE, headers: ECO_HEADERS, numeric: ECO_NUMERIC, cells: ecoCells },
//     { sheet: 'ecoa', api: 'gst-summary-ecoa', title: ECOA_TITLE, headers: ECOA_HEADERS, numeric: ECOA_NUMERIC, cells: ecoaCells },
//     { sheet: 'ecob2b', api: 'gst-summary-ecob2b', title: ECOB2B_TITLE, headers: ECOB2B_HEADERS, numeric: ECOB2B_NUMERIC, cells: ecob2bCells },
//     { sheet: 'ecourp2b', api: 'gst-summary-ecourp2b', title: ECOURP2B_TITLE, headers: ECOURP2B_HEADERS, numeric: ECOURP2B_NUMERIC, cells: ecourp2bCells },
//     { sheet: 'ecob2c', api: 'gst-summary-ecob2c', title: ECOB2C_TITLE, headers: ECOB2C_HEADERS, numeric: ECOB2C_NUMERIC, cells: ecob2cCells },
//     { sheet: 'ecoab2b', api: 'gst-summary-ecoab2b', title: ECOAB2B_TITLE, headers: ECOAB2B_HEADERS, numeric: ECOAB2B_NUMERIC, cells: ecoab2bCells },
//     { sheet: 'ecourp2c', api: 'gst-summary-ecourp2c', title: ECOURP2C_TITLE, headers: ECOURP2C_HEADERS, numeric: ECOURP2C_NUMERIC, cells: ecourp2cCells },
//     { sheet: 'ecoab2c', api: 'gst-summary-ecoab2c', title: ECOAB2C_TITLE, headers: ECOAB2C_HEADERS, numeric: ECOAB2C_NUMERIC, cells: ecoab2cCells },
//     { sheet: 'ecoaurp2b', api: 'gst-summary-ecoaurp2b', title: ECOAURP2B_TITLE, headers: ECOAURP2B_HEADERS, numeric: ECOAURP2B_NUMERIC, cells: ecoaurp2bCells },
//     { sheet: 'ecoaurp2c', api: 'gst-summary-ecoaurp2c', title: ECOAURP2C_TITLE, headers: ECOAURP2C_HEADERS, numeric: ECOAURP2C_NUMERIC, cells: ecoaurp2cCells },
//   ];

//   /* fetch all 23 reports with the applied filters; a failed report comes back
//      with its error and no rows, so the others are still delivered */
//   async function fetchAllReports() {
//     const params = new URLSearchParams({
//       business,
//       location: (isLocationLocked ? location : applied.location) || '',
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//     });
//     return Promise.all(ALL_SHEETS.map(async (entry) => {
//       try {
//         const response = await reportFetch(`/api/reports/${entry.api}?${params}`, { cache: 'no-store' });
//         const result = await response.json().catch(() => ({}));
//         if (!response.ok) throw new Error(result.error || 'Could not load this report.');
//         return { entry, rows: result.rows || [], error: '' };
//       } catch (requestError) {
//         return { entry, rows: [], error: requestError.message || 'Could not reach the server.' };
//       }
//     }));
//   }

//   /* the tab's cells with numeric columns as real numbers (same rule as downloadJson) */
//   function typedCells(entry, row) {
//     return entry.cells(row).map((value, index) => {
//       const isNumber = entry.numeric.includes(index) && value !== '' && value !== null && value !== undefined
//         && Number.isFinite(Number(value));
//       return isNumber ? Number(value) : (value ?? '');
//     });
//   }

//   function canExportAll() {
//     if (!business) { setError('Select a business in the top bar.'); return false; }
//     if (!applied.fromDate || !applied.toDate) { setError('Date From and Date To are required.'); return false; }
//     return true;
//   }

//   /* DOWNLOAD ALL JSON (user, 21-12-2026): one .json holding the 23 reports,
//      each keyed by its sheet name, rows keyed by column name like the per-tab
//      Download JSON */
//   async function exportAllJson() {
//     if (!canExportAll()) return;
//     setAllExporting(true);
//     try {
//       const results = await fetchAllReports();
//       const reports = {};
//       results.forEach(({ entry, rows, error: reportError }) => {
//         const rowsOut = rows.map((row) => {
//           const cells = typedCells(entry, row);
//           return Object.fromEntries(entry.headers.map((header, index) => [header, cells[index] ?? '']));
//         });
//         reports[entry.sheet] = {
//           report: entry.title,
//           count: rowsOut.length,
//           ...(reportError ? { error: reportError } : {}),
//           rows: rowsOut,
//         };
//       });
//       const payload = {
//         fromDate: applied.fromDate,
//         toDate: applied.toDate,
//         generatedAt: new Date().toISOString(),
//         reportCount: results.length,
//         reports,
//       };
//       download(`GST-Summary-All_${applied.fromDate}_to_${applied.toDate}.json`,
//         JSON.stringify(payload, null, 2), 'application/json');
//     } catch (exportError) {
//       setError(exportError.message || 'Could not create the JSON file.');
//     } finally {
//       setAllExporting(false);
//     }
//   }

//   async function exportAllExcel() {
//     if (!canExportAll()) return;
//     setAllExporting(true);
//     try {
//       const results = await fetchAllReports();
//       const XLSX = await import('xlsx');
//       const wb = XLSX.utils.book_new();
//       results.forEach(({ entry, rows, error: sheetError }) => {
//         const data = rows.map((row) => typedCells(entry, row));
//         const aoa = [[entry.title], entry.headers, ...data];
//         if (sheetError) aoa.push([`Error: ${sheetError}`]);
//         const ws = XLSX.utils.aoa_to_sheet(aoa);
//         ws['!cols'] = entry.headers.map((header) => ({ wch: Math.max(12, String(header).length + 2) }));
//         XLSX.utils.book_append_sheet(wb, ws, entry.sheet);
//       });
//       const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
//       download(`GST-Summary-All_${applied.fromDate}_to_${applied.toDate}.xlsx`, out,
//         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
//     } catch (exportError) {
//       setError(exportError.message || 'Could not create the Excel file.');
//     } finally {
//       setAllExporting(false);
//     }
//   }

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
//           <div className="mt-2 flex flex-wrap gap-2">
//             <button type="button" className="btn btn-primary" onClick={exportAllExcel} disabled={allExporting}
//               title="Download all 23 reports in one Excel file, one sheet per report">
//               <Icon name="file" size={14} /> {allExporting ? 'Downloading…' : 'Download All Excel'}
//             </button>
//             <button type="button" className="btn" onClick={exportAllJson} disabled={allExporting}
//               title="Download all 23 reports in one JSON file">
//               <Icon name="file" size={14} /> {allExporting ? 'Downloading…' : 'Download All JSON'}
//             </button>
//           </div>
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
//           <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-[1.1fr_1.1fr_1.1fr_1.1fr_auto]">
//             {/* Company (22-12-2026): pick the company, then its location. A new
//                 company clears the location, since the old one belongs to the
//                 previous company. */}
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Company</span>
//               <MultiSelect mode="single" options={isCompanyLocked ? (businesses || []) : [{ value: ALL_COMPANIES, label: 'All Companies' }, ...(businesses || [])]}
//                 disabled={isCompanyLocked}
//                 value={filterBusiness || ''}
//                 onChange={(value) => { if (!isCompanyLocked) setFilters((current) => ({ ...current, business: value || '', location: '' })); }}
//                 placeholder="Select Company" />
//             </label>
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Business Location</span>
//               {/* "All Locations" option (22-12-2026): picking it clears the
//                   location, and an empty location already means every location. */}
//               <MultiSelect mode="single" options={isLocationLocked ? locationOptions.options : [{ value: '', label: 'All Locations' }, ...locationOptions.options]}
//                 disabled={isLocationLocked || filterAllCompanies}
//                 value={isLocationLocked ? (location || locationOptions.options[0]?.value || '') : (filterAllCompanies ? '' : filters.location)}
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

//       {/* GSTR-1 section tabs (UI, 21-12-2026): the same 23 tab buttons as
//           before, grouped by section. Same toggle, same tooltips. Hidden for
//           reference: B2B, EXEMP, HSN (they were commented out before too). */}
//       <section className="card">
//         <div className="card-head !py-2 !px-4">
//           <span className="card-title text-[13px] uppercase tracking-wide"><Icon name="cols" size={16} /> GSTR-1 Sections</span>
//           <span className="card-sub flex items-center gap-1.5 uppercase tracking-wide">
//             {tab ? <>Showing: <b className="rounded-full bg-[#e6f6ee] px-2.5 py-0.5 text-[11px] text-[#0f9d57]">{TAB_LABELS[tab] || tab.toUpperCase()}</b></> : 'Select a section to open its report'}
//           </span>
//         </div>
//         <div className="!px-4 !py-1">
//           <div className="divide-y divide-line">
//             {TAB_GROUPS.map((group) => (
//               <div key={group.label} className="flex flex-col gap-1.5 py-1.5 sm:flex-row sm:items-center sm:gap-3">
//                 <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-inkmuted sm:w-[190px] sm:shrink-0">
//                   <Icon name={group.icon} size={15} /> {group.label}
//                 </div>
//                 <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
//                   {group.tabs.map((entry) => {
//                     const active = tab === entry.key;
//                     return (
//                       <button key={entry.key} type="button"
//                         className={active
//                           ? 'btn btn-primary h-[26px] rounded-full px-3 text-[11.5px]'
//                           : 'btn h-[26px] rounded-full px-3 text-[11.5px] text-ink hover:border-[#22c56b] hover:text-[#0f9d57]'}
//                         onClick={() => setTab((current) => (current === entry.key ? '' : entry.key))}
//                         title={active ? 'Back to the GST summary' : entry.title}
//                         aria-pressed={active}>
//                         {entry.label}
//                       </button>
//                     );
//                   })}
//                 </div>
//               </div>
//             ))}
//           </div>
//         </div>
//       </section>

//       {showDocs ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> Summary of documents issued during the tax period</span>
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
//             <span className="card-title"><Icon name="file" size={15} /> Summary For B2B</span>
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
//       ) : tab === 'b2bsez' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {B2B_SEZ_TITLE}</span>
//             <span className="pill pill-blue">{b2bSezTotals.invoices || 0} invoices</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportB2bSez} disabled={!b2bSezRows.length || b2bSezLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={b2bSezJson} disabled={!b2bSezRows.length || b2bSezLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh B2B, SEZ, DE summary" onClick={loadB2bSez} disabled={b2bSezLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {b2bSezError && <div className="flash flash-err m-3">{b2bSezError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
//             {[
//               ['No. of Recipients', b2bSezTotals.recipients || 0],
//               ['No. of Invoices', b2bSezTotals.invoices || 0],
//               ['Total Invoice Value', amount(b2bSezTotals.invoiceValue)],
//               ['Total Taxable Value', amount(b2bSezTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   {B2B_SEZ_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {b2bSezLoading && !b2bSezRows.length ? (
//                   <tr><td colSpan={B2B_SEZ_HEADERS.length} className="dt-empty">Loading B2B, SEZ, DE summary...</td></tr>
//                 ) : b2bSezRows.length ? b2bSezRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {b2bSezCells(row).map((cell, index) => (
//                       <td key={B2B_SEZ_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={B2B_SEZ_HEADERS.length} className="dt-empty">No registered-customer invoices found for the selected filters.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'b2ba' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {B2BA_TITLE}</span>
//             <span className="pill pill-blue">{b2baTotals.invoices || 0} invoices</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportB2ba} disabled={!b2baRows.length || b2baLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={b2baJson} disabled={!b2baRows.length || b2baLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh B2BA summary" onClick={loadB2ba} disabled={b2baLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {b2baError && <div className="flash flash-err m-3">{b2baError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
//             {[
//               ['No. of Recipients', b2baTotals.recipients || 0],
//               ['No. of Invoices', b2baTotals.invoices || 0],
//               ['Total Invoice Value', amount(b2baTotals.invoiceValue)],
//               ['Total Taxable Value', amount(b2baTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
//                   <th colSpan={11} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
//                 </tr>
//                 <tr className="bg-[#f7f9fc]">
//                   {B2BA_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2BA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {b2baLoading && !b2baRows.length ? (
//                   <tr><td colSpan={B2BA_HEADERS.length} className="dt-empty">Loading B2BA summary...</td></tr>
//                 ) : b2baRows.length ? b2baRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {b2baCells(row).map((cell, index) => (
//                       <td key={B2BA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2BA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={B2BA_HEADERS.length} className="dt-empty">No amended registered-customer invoices for the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'b2cl' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> Summary For B2CL</span>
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
//       ) : tab === 'b2cla' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {B2CLA_TITLE}</span>
//             <span className="pill pill-blue">{b2claTotals.invoices || 0} invoices</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportB2cla} disabled={!b2claRows.length || b2claLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={b2claJson} disabled={!b2claRows.length || b2claLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh B2CLA summary" onClick={loadB2cla} disabled={b2claLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {b2claError && <div className="flash flash-err m-3">{b2claError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4">
//             {[
//               ['No. of Invoices', b2claTotals.invoices || 0],
//               ['Total Inv Value', amount(b2claTotals.invoiceValue)],
//               ['Total Taxable Value', amount(b2claTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   <th colSpan={3} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
//                   <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
//                 </tr>
//                 <tr className="bg-[#f7f9fc]">
//                   {B2CLA_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CLA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {b2claLoading && !b2claRows.length ? (
//                   <tr><td colSpan={B2CLA_HEADERS.length} className="dt-empty">Loading B2CLA summary...</td></tr>
//                 ) : b2claRows.length ? b2claRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {b2claCells(row).map((cell, index) => (
//                       <td key={B2CLA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CLA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={B2CLA_HEADERS.length} className="dt-empty">No amended inter-state un-registered invoices above 1,00,000 for the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'b2cs' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> Summary For B2CS</span>
//             <span className="pill pill-blue">{b2csTotals.bills || 0} bills</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportB2cs} disabled={!b2csRows.length || b2csLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={b2csJson} disabled={!b2csRows.length || b2csLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh B2CS summary" onClick={loadB2cs} disabled={b2csLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {b2csError && <div className="flash flash-err m-3">{b2csError}</div>}
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   {B2CS_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CS_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {b2csLoading && !b2csRows.length ? (
//                   <tr><td colSpan={B2CS_HEADERS.length} className="dt-empty">Loading B2CS summary...</td></tr>
//                 ) : b2csRows.length ? b2csRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {b2csCells(row).map((cell, index) => (
//                       <td key={B2CS_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CS_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={B2CS_HEADERS.length} className="dt-empty">No walk-in or un-registered bills up to 50,000 for the selected filters.</td></tr>
//                 )}
//               </tbody>
//               {b2csRows.length > 0 && (
//                 <tfoot>
//                   <tr className="bg-[#eef3fb] font-bold text-ink">
//                     <td className="border-t border-line px-2.5 py-2">Total</td>
//                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(b2csTotals.taxableValue)}</td>
//                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
//                   </tr>
//                 </tfoot>
//               )}
//             </table>
//           </div>
//         </section>
//       ) : tab === 'b2csa' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {B2CSA_TITLE}</span>
//             <span className="pill pill-blue">{b2csaTotals.bills || 0} bills</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportB2csa} disabled={!b2csaRows.length || b2csaLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={b2csaJson} disabled={!b2csaRows.length || b2csaLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh B2CSA summary" onClick={loadB2csa} disabled={b2csaLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {b2csaError && <div className="flash flash-err m-3">{b2csaError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px]">
//             {[
//               ['Total Taxable Value', amount(b2csaTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   <th colSpan={2} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
//                   <th colSpan={7} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
//                 </tr>
//                 <tr className="bg-[#f7f9fc]">
//                   {B2CSA_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CSA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {b2csaLoading && !b2csaRows.length ? (
//                   <tr><td colSpan={B2CSA_HEADERS.length} className="dt-empty">Loading B2CSA summary...</td></tr>
//                 ) : b2csaRows.length ? b2csaRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {b2csaCells(row).map((cell, index) => (
//                       <td key={B2CSA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CSA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={B2CSA_HEADERS.length} className="dt-empty">No amended B2C small bills for the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'cdnr' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> Summary For CDNR</span>
//             <span className="pill pill-blue">{cdnrTotals.notes || 0} notes</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportCdnr} disabled={!cdnrRows.length || cdnrLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={cdnrJson} disabled={!cdnrRows.length || cdnrLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh CDNR summary" onClick={loadCdnr} disabled={cdnrLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {cdnrError && <div className="flash flash-err m-3">{cdnrError}</div>}
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   {CDNR_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {cdnrLoading && !cdnrRows.length ? (
//                   <tr><td colSpan={CDNR_HEADERS.length} className="dt-empty">Loading CDNR summary...</td></tr>
//                 ) : cdnrRows.length ? cdnrRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {cdnrCells(row).map((cell, index) => (
//                       <td key={CDNR_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={CDNR_HEADERS.length} className="dt-empty">No credit notes of registered customers for the selected filters.</td></tr>
//                 )}
//               </tbody>
//               {cdnrRows.length > 0 && (
//                 <tfoot>
//                   <tr className="bg-[#eef3fb] font-bold text-ink">
//                     <td className="border-t border-line px-2.5 py-2">Recipients: {cdnrTotals.recipients || 0}</td>
//                     <td className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2">Notes: {cdnrTotals.notes || 0}</td>
//                     <td colSpan={5} className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnrTotals.noteValue)}</td>
//                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnrTotals.taxableValue)}</td>
//                     <td className="border-t border-line px-2.5 py-2" />
//                   </tr>
//                 </tfoot>
//               )}
//             </table>
//           </div>
//         </section>
//       ) : tab === 'cdnra' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {CDNRA_TITLE}</span>
//             <span className="pill pill-blue">{cdnraTotals.notes || 0} notes</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportCdnra} disabled={!cdnraRows.length || cdnraLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={cdnraJson} disabled={!cdnraRows.length || cdnraLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh CDNRA summary" onClick={loadCdnra} disabled={cdnraLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {cdnraError && <div className="flash flash-err m-3">{cdnraError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
//             {[
//               ['No. of Recipients', cdnraTotals.recipients || 0],
//               ['No. of Notes/Vouchers', cdnraTotals.notes || 0],
//               ['Total Note Value', amount(cdnraTotals.noteValue)],
//               ['Total Taxable Value', amount(cdnraTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
//                   <th colSpan={11} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
//                 </tr>
//                 <tr className="bg-[#f7f9fc]">
//                   {CDNRA_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNRA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {cdnraLoading && !cdnraRows.length ? (
//                   <tr><td colSpan={CDNRA_HEADERS.length} className="dt-empty">Loading CDNRA summary...</td></tr>
//                 ) : cdnraRows.length ? cdnraRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {cdnraCells(row).map((cell, index) => (
//                       <td key={CDNRA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNRA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={CDNRA_HEADERS.length} className="dt-empty">No amended registered-customer credit notes for the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'cdnur' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> Summary For CDNUR</span>
//             <span className="pill pill-blue">{cdnurTotals.notes || 0} notes</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportCdnur} disabled={!cdnurRows.length || cdnurLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={cdnurJson} disabled={!cdnurRows.length || cdnurLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh CDNUR summary" onClick={loadCdnur} disabled={cdnurLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {cdnurError && <div className="flash flash-err m-3">{cdnurError}</div>}
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   {CDNUR_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNUR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {cdnurLoading && !cdnurRows.length ? (
//                   <tr><td colSpan={CDNUR_HEADERS.length} className="dt-empty">Loading CDNUR summary...</td></tr>
//                 ) : cdnurRows.length ? cdnurRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {cdnurCells(row).map((cell, index) => (
//                       <td key={CDNUR_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNUR_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={CDNUR_HEADERS.length} className="dt-empty">No credit notes of un-registered customers on inter-state bills above 1,00,000 for the selected filters.</td></tr>
//                 )}
//               </tbody>
//               {cdnurRows.length > 0 && (
//                 <tfoot>
//                   <tr className="bg-[#eef3fb] font-bold text-ink">
//                     <td className="border-t border-line px-2.5 py-2">Total</td>
//                     <td className="border-t border-line px-2.5 py-2">Notes: {cdnurTotals.notes || 0}</td>
//                     <td colSpan={3} className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnurTotals.noteValue)}</td>
//                     <td colSpan={2} className="border-t border-line px-2.5 py-2" />
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(cdnurTotals.taxableValue)}</td>
//                     <td className="border-t border-line px-2.5 py-2" />
//                   </tr>
//                 </tfoot>
//               )}
//             </table>
//           </div>
//         </section>
//       ) : tab === 'cdnura' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {CDNURA_TITLE}</span>
//             <span className="pill pill-blue">{cdnuraTotals.notes || 0} notes</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportCdnura} disabled={!cdnuraRows.length || cdnuraLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={cdnuraJson} disabled={!cdnuraRows.length || cdnuraLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh CDNURA summary" onClick={loadCdnura} disabled={cdnuraLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {cdnuraError && <div className="flash flash-err m-3">{cdnuraError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4">
//             {[
//               ['No. of Notes/Vouchers', cdnuraTotals.notes || 0],
//               ['Total Note Value', amount(cdnuraTotals.noteValue)],
//               ['Total Taxable Value', amount(cdnuraTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   <th colSpan={3} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
//                   <th colSpan={9} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
//                 </tr>
//                 <tr className="bg-[#f7f9fc]">
//                   {CDNURA_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNURA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {cdnuraLoading && !cdnuraRows.length ? (
//                   <tr><td colSpan={CDNURA_HEADERS.length} className="dt-empty">Loading CDNURA summary...</td></tr>
//                 ) : cdnuraRows.length ? cdnuraRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {cdnuraCells(row).map((cell, index) => (
//                       <td key={CDNURA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNURA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={CDNURA_HEADERS.length} className="dt-empty">No amended credit notes of un-registered customers for the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'eco' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {ECO_TITLE}</span>
//             <span className="pill pill-blue">{ecoTotals.orders || 0} orders</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportEco} disabled={!ecoRows.length || ecoLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={ecoJson} disabled={!ecoRows.length || ecoLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh ECO summary" onClick={loadEco} disabled={ecoLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {ecoError && <div className="flash flash-err m-3">{ecoError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-6">
//             {[
//               ['No. of E-Commerce Operator', ecoTotals.operators || 0],
//               ['Total Net Value of Supplies', amount(ecoTotals.netValue)],
//               ['Total Integrated Tax', amount(ecoTotals.integratedTax)],
//               ['Total Central Tax', amount(ecoTotals.centralTax)],
//               ['Total State/UT Tax', amount(ecoTotals.stateTax)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#fbe3d3]">
//                   {ECO_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECO_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {ecoLoading && !ecoRows.length ? (
//                   <tr><td colSpan={ECO_HEADERS.length} className="dt-empty">Loading ECO summary...</td></tr>
//                 ) : ecoRows.length ? ecoRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {ecoCells(row).map((cell, index) => (
//                       <td key={ECO_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECO_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={ECO_HEADERS.length} className="dt-empty">No e-commerce website orders for the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'ecoa' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {ECOA_TITLE}</span>
//             <span className="pill pill-blue">{ecoaTotals.months || 0} months</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportEcoa} disabled={!ecoaRows.length || ecoaLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={ecoaJson} disabled={!ecoaRows.length || ecoaLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh ECOA summary" onClick={loadEcoa} disabled={ecoaLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {ecoaError && <div className="flash flash-err m-3">{ecoaError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-6">
//             {[
//               ['No. of E-Commerce Operator', ecoaTotals.operators || 0],
//               ['Total Net Value of Supplies', amount(ecoaTotals.netValue)],
//               ['Total Integrated Tax', amount(ecoaTotals.integratedTax)],
//               ['Total Central Tax', amount(ecoaTotals.centralTax)],
//               ['Total State/UT Tax', amount(ecoaTotals.stateTax)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   <th colSpan={3} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
//                   <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
//                 </tr>
//                 <tr className="bg-[#f7f9fc]">
//                   {ECOA_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {ecoaLoading && !ecoaRows.length ? (
//                   <tr><td colSpan={ECOA_HEADERS.length} className="dt-empty">Loading ECOA summary...</td></tr>
//                 ) : ecoaRows.length ? ecoaRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {ecoaCells(row).map((cell, index) => (
//                       <td key={ECOA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={ECOA_HEADERS.length} className="dt-empty">No earlier-month e-commerce orders changed in the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'ecob2b' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {ECOB2B_TITLE}</span>
//             <span className="pill pill-blue">{ecob2bTotals.documents || 0} documents</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportEcob2b} disabled={!ecob2bRows.length || ecob2bLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={ecob2bJson} disabled={!ecob2bRows.length || ecob2bLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh ECOB2B summary" onClick={loadEcob2b} disabled={ecob2bLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {ecob2bError && <div className="flash flash-err m-3">{ecob2bError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
//             {[
//               ['No. of Recipients', ecob2bTotals.recipients || 0],
//               ['No. of Documents', ecob2bTotals.documents || 0],
//               ['Total value of supplies made', amount(ecob2bTotals.value)],
//               ['Total Taxable Value', amount(ecob2bTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#fbe3d3]">
//                   {ECOB2B_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {ecob2bLoading && !ecob2bRows.length ? (
//                   <tr><td colSpan={ECOB2B_HEADERS.length} className="dt-empty">Loading ECOB2B summary...</td></tr>
//                 ) : ecob2bRows.length ? ecob2bRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {ecob2bCells(row).map((cell, index) => (
//                       <td key={ECOB2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={ECOB2B_HEADERS.length} className="dt-empty">No e-commerce website orders of customers with a valid GST number for the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'ecourp2b' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {ECOURP2B_TITLE}</span>
//             <span className="pill pill-blue">{ecourp2bTotals.documents || 0} documents</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportEcourp2b} disabled={!ecourp2bRows.length || ecourp2bLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={ecourp2bJson} disabled={!ecourp2bRows.length || ecourp2bLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh ECOURP2B summary" onClick={loadEcourp2b} disabled={ecourp2bLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {ecourp2bError && <div className="flash flash-err m-3">{ecourp2bError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
//             {[
//               ['No. of Recipients', ecourp2bTotals.recipients || 0],
//               ['No. of Documents', ecourp2bTotals.documents || 0],
//               ['Total value of supplies made', amount(ecourp2bTotals.value)],
//               ['Total Taxable Value', amount(ecourp2bTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#fbe3d3]">
//                   {ECOURP2B_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {ecourp2bLoading && !ecourp2bRows.length ? (
//                   <tr><td colSpan={ECOURP2B_HEADERS.length} className="dt-empty">Loading ECOURP2B summary...</td></tr>
//                 ) : ecourp2bRows.length ? ecourp2bRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {ecourp2bCells(row).map((cell, index) => (
//                       <td key={ECOURP2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={ECOURP2B_HEADERS.length} className="dt-empty">
//                     {ecourp2bRegistered
//                       ? 'This supplier has a GSTIN, so its e-commerce orders to GST customers are shown on the ECOB2B tab.'
//                       : 'No e-commerce website orders of customers with a valid GST number for the selected dates.'}
//                   </td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'ecob2c' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {ECOB2C_TITLE}</span>
//             <span className="pill pill-blue">{ecob2cTotals.orders || 0} orders</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportEcob2c} disabled={!ecob2cRows.length || ecob2cLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={ecob2cJson} disabled={!ecob2cRows.length || ecob2cLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh ECOB2C summary" onClick={loadEcob2c} disabled={ecob2cLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {ecob2cError && <div className="flash flash-err m-3">{ecob2cError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-3">
//             {[
//               ['No. of Supplier', ecob2cTotals.suppliers || 0],
//               ['Total Taxable Value', amount(ecob2cTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#fbe3d3]">
//                   {ECOB2C_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {ecob2cLoading && !ecob2cRows.length ? (
//                   <tr><td colSpan={ECOB2C_HEADERS.length} className="dt-empty">Loading ECOB2C summary...</td></tr>
//                 ) : ecob2cRows.length ? ecob2cRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {ecob2cCells(row).map((cell, index) => (
//                       <td key={ECOB2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={ECOB2C_HEADERS.length} className="dt-empty">No e-commerce website orders of customers without a GST number for the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'ecoab2b' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {ECOAB2B_TITLE}</span>
//             <span className="pill pill-blue">{ecoab2bTotals.documents || 0} documents</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportEcoab2b} disabled={!ecoab2bRows.length || ecoab2bLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={ecoab2bJson} disabled={!ecoab2bRows.length || ecoab2bLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh ECOAB2B summary" onClick={loadEcoab2b} disabled={ecoab2bLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {ecoab2bError && <div className="flash flash-err m-3">{ecoab2bError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-6">
//             {[
//               ['No. of Supplier', ecoab2bTotals.suppliers || 0],
//               ['No. of Recipients', ecoab2bTotals.recipients || 0],
//               ['No. of Documents', ecoab2bTotals.documents || 0],
//               ['Total value of supplies made', amount(ecoab2bTotals.value)],
//               ['Total Taxable Value', amount(ecoab2bTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   <th colSpan={6} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
//                   <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
//                 </tr>
//                 <tr className="bg-[#f7f9fc]">
//                   {ECOAB2B_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {ecoab2bLoading && !ecoab2bRows.length ? (
//                   <tr><td colSpan={ECOAB2B_HEADERS.length} className="dt-empty">Loading ECOAB2B summary...</td></tr>
//                 ) : ecoab2bRows.length ? ecoab2bRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {ecoab2bCells(row).map((cell, index) => (
//                       <td key={ECOAB2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={ECOAB2B_HEADERS.length} className="dt-empty">No earlier-month e-commerce orders of GST customers changed in the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'ecourp2c' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {ECOURP2C_TITLE}</span>
//             <span className="pill pill-blue">{ecourp2cTotals.orders || 0} orders</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportEcourp2c} disabled={!ecourp2cRows.length || ecourp2cLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={ecourp2cJson} disabled={!ecourp2cRows.length || ecourp2cLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh ECOURP2C summary" onClick={loadEcourp2c} disabled={ecourp2cLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {ecourp2cError && <div className="flash flash-err m-3">{ecourp2cError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px]">
//             {[
//               ['Total Taxable Value', amount(ecourp2cTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#fbe3d3]">
//                   {ECOURP2C_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {ecourp2cLoading && !ecourp2cRows.length ? (
//                   <tr><td colSpan={ECOURP2C_HEADERS.length} className="dt-empty">Loading ECOURP2C summary...</td></tr>
//                 ) : ecourp2cRows.length ? ecourp2cRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {ecourp2cCells(row).map((cell, index) => (
//                       <td key={ECOURP2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={ECOURP2C_HEADERS.length} className="dt-empty">
//                     {ecourp2cRegistered
//                       ? 'This supplier has a GSTIN, so its e-commerce orders to customers without GST are shown on the ECOB2C tab.'
//                       : 'No e-commerce website orders of customers without a GST number for the selected dates.'}
//                   </td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'ecoab2c' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {ECOAB2C_TITLE}</span>
//             <span className="pill pill-blue">{ecoab2cTotals.months || 0} months</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportEcoab2c} disabled={!ecoab2cRows.length || ecoab2cLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={ecoab2cJson} disabled={!ecoab2cRows.length || ecoab2cLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh ECOAB2C summary" onClick={loadEcoab2c} disabled={ecoab2cLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {ecoab2cError && <div className="flash flash-err m-3">{ecoab2cError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-3 gap-px border-b border-line bg-line text-[12px]">
//             {[
//               ['No. of Supplier', ecoab2cTotals.suppliers || 0],
//               ['Total Taxable Value', amount(ecoab2cTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
//                   <th colSpan={4} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
//                 </tr>
//                 <tr className="bg-[#f7f9fc]">
//                   {ECOAB2C_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {ecoab2cLoading && !ecoab2cRows.length ? (
//                   <tr><td colSpan={ECOAB2C_HEADERS.length} className="dt-empty">Loading ECOAB2C summary...</td></tr>
//                 ) : ecoab2cRows.length ? ecoab2cRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {ecoab2cCells(row).map((cell, index) => (
//                       <td key={ECOAB2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={ECOAB2C_HEADERS.length} className="dt-empty">
//                     No earlier-month e-commerce orders of customers without GST changed within the selected dates.
//                   </td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'ecoaurp2b' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {ECOAURP2B_TITLE}</span>
//             <span className="pill pill-blue">{ecoaurp2bTotals.documents || 0} documents</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportEcoaurp2b} disabled={!ecoaurp2bRows.length || ecoaurp2bLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={ecoaurp2bJson} disabled={!ecoaurp2bRows.length || ecoaurp2bLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh ECOAURP2B summary" onClick={loadEcoaurp2b} disabled={ecoaurp2bLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {ecoaurp2bError && <div className="flash flash-err m-3">{ecoaurp2bError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
//             {[
//               ['No. of Recipients', ecoaurp2bTotals.recipients || 0],
//               ['No. of Documents', ecoaurp2bTotals.documents || 0],
//               ['Total value of supplies made', amount(ecoaurp2bTotals.value)],
//               ['Total Taxable Value', amount(ecoaurp2bTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
//                   <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
//                 </tr>
//                 <tr className="bg-[#f7f9fc]">
//                   {ECOAURP2B_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {ecoaurp2bLoading && !ecoaurp2bRows.length ? (
//                   <tr><td colSpan={ECOAURP2B_HEADERS.length} className="dt-empty">Loading ECOAURP2B summary...</td></tr>
//                 ) : ecoaurp2bRows.length ? ecoaurp2bRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {ecoaurp2bCells(row).map((cell, index) => (
//                       <td key={ECOAURP2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={ECOAURP2B_HEADERS.length} className="dt-empty">
//                     {ecoaurp2bRegistered
//                       ? 'This supplier has a GSTIN, so its amended e-commerce orders to GST customers are shown on the ECOAB2B tab.'
//                       : 'No earlier-month e-commerce orders of GST customers changed within the selected dates.'}
//                   </td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'ecoaurp2c' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {ECOAURP2C_TITLE}</span>
//             <span className="pill pill-blue">{ecoaurp2cTotals.months || 0} months</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportEcoaurp2c} disabled={!ecoaurp2cRows.length || ecoaurp2cLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={ecoaurp2cJson} disabled={!ecoaurp2cRows.length || ecoaurp2cLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh ECOAURP2C summary" onClick={loadEcoaurp2c} disabled={ecoaurp2cLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {ecoaurp2cError && <div className="flash flash-err m-3">{ecoaurp2cError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px]">
//             {[
//               ['Total Taxable Value', amount(ecoaurp2cTotals.taxableValue)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   <th colSpan={2} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
//                   <th colSpan={4} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
//                 </tr>
//                 <tr className="bg-[#f7f9fc]">
//                   {ECOAURP2C_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {ecoaurp2cLoading && !ecoaurp2cRows.length ? (
//                   <tr><td colSpan={ECOAURP2C_HEADERS.length} className="dt-empty">Loading ECOAURP2C summary...</td></tr>
//                 ) : ecoaurp2cRows.length ? ecoaurp2cRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {ecoaurp2cCells(row).map((cell, index) => (
//                       <td key={ECOAURP2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={ECOAURP2C_HEADERS.length} className="dt-empty">
//                     {ecoaurp2cRegistered
//                       ? 'This supplier has a GSTIN, so its amended e-commerce orders to customers without GST are shown on the ECOAB2C tab.'
//                       : 'No earlier-month e-commerce orders of customers without GST changed within the selected dates.'}
//                   </td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'exemp' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {EXEMP_TITLE}</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportExemp} disabled={!exempRows.length || exempLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={exempJson} disabled={!exempRows.length || exempLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh EXEMP summary" onClick={loadExemp} disabled={exempLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {exempError && <div className="flash flash-err m-3">{exempError}</div>}
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   {EXEMP_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${EXEMP_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {exempLoading && !exempRows.length ? (
//                   <tr><td colSpan={EXEMP_HEADERS.length} className="dt-empty">Loading EXEMP summary...</td></tr>
//                 ) : exempRows.length ? exempRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {exempCells(row).map((cell, index) => (
//                       <td key={EXEMP_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${EXEMP_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={EXEMP_HEADERS.length} className="dt-empty">Select the dates and press Search.</td></tr>
//                 )}
//               </tbody>
//               {exempRows.length > 0 && (
//                 <tfoot>
//                   <tr className="bg-[#eef3fb] font-bold text-ink">
//                     <td className="border-t border-line px-2.5 py-2">Total</td>
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.nilRated)}</td>
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.exempted)}</td>
//                     <td className="border-t border-line px-2.5 py-2 text-right">{amount(exempTotals.nonGst)}</td>
//                   </tr>
//                 </tfoot>
//               )}
//             </table>
//           </div>
//         </section>
//       ) : tab === 'hsnb2b' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {HSN_B2B_TITLE}</span>
//             <span className="pill pill-blue">{hsnB2bRows.length} rows</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportHsnB2b} disabled={!hsnB2bRows.length || hsnB2bLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={hsnB2bJson} disabled={!hsnB2bRows.length || hsnB2bLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh HSN(B2B) summary" onClick={loadHsnB2b} disabled={hsnB2bLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {hsnB2bError && <div className="flash flash-err m-3">{hsnB2bError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4 lg:grid-cols-7">
//             {[
//               ['No. of HSN', hsnB2bTotals.hsnCount || 0],
//               ['Total Value', amount(hsnB2bTotals.totalValue)],
//               ['Total Taxable Value', amount(hsnB2bTotals.taxableValue)],
//               ['Total Integrated Tax', amount(hsnB2bTotals.integratedTax)],
//               ['Total Central Tax', amount(hsnB2bTotals.centralTax)],
//               ['Total State/UT Tax', amount(hsnB2bTotals.stateTax)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   {HSN_B2B_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${HSN_B2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {hsnB2bLoading && !hsnB2bRows.length ? (
//                   <tr><td colSpan={HSN_B2B_HEADERS.length} className="dt-empty">Loading HSN(B2B) summary...</td></tr>
//                 ) : hsnB2bRows.length ? hsnB2bRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {hsnB2bCells(row).map((cell, index) => (
//                       <td key={HSN_B2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${HSN_B2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={HSN_B2B_HEADERS.length} className="dt-empty">No bills of registered customers with a GST number for the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'hsnb2c' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> {HSN_B2C_TITLE}</span>
//             <span className="pill pill-blue">{hsnB2cRows.length} rows</span>
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={exportHsnB2c} disabled={!hsnB2cRows.length || hsnB2cLoading}>
//               <Icon name="file" size={14} /> Export to Excel
//             </button>
//             <button type="button" className="btn" onClick={hsnB2cJson} disabled={!hsnB2cRows.length || hsnB2cLoading}>
//               <Icon name="file" size={14} /> Download JSON
//             </button>
//             <button type="button" className="btn" aria-label="Refresh HSN(B2C) summary" onClick={loadHsnB2c} disabled={hsnB2cLoading}>
//               <Icon name="refresh" size={14} />
//             </button>
//           </div>
//           {hsnB2cError && <div className="flash flash-err m-3">{hsnB2cError}</div>}
//           {/* summary row on top, as in the sheet */}
//           <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4 lg:grid-cols-7">
//             {[
//               ['No. of HSN', hsnB2cTotals.hsnCount || 0],
//               ['Total Value', amount(hsnB2cTotals.totalValue)],
//               ['Total Taxable Value', amount(hsnB2cTotals.taxableValue)],
//               ['Total Integrated Tax', amount(hsnB2cTotals.integratedTax)],
//               ['Total Central Tax', amount(hsnB2cTotals.centralTax)],
//               ['Total State/UT Tax', amount(hsnB2cTotals.stateTax)],
//               ['Total Cess', amount(0)],
//             ].map(([label, value]) => (
//               <div key={label} className="bg-white px-3 py-2">
//                 <div className="font-semibold uppercase text-inkmuted">{label}</div>
//                 <div className="text-[14px] font-bold text-ink">{value}</div>
//               </div>
//             ))}
//           </div>
//           <div className="overflow-x-auto">
//             <table className="w-full border-collapse text-[12px]">
//               <thead>
//                 <tr className="bg-[#f7f9fc]">
//                   {HSN_B2C_HEADERS.map((label, index) => (
//                     <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${HSN_B2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                       {label}
//                     </th>
//                   ))}
//                 </tr>
//               </thead>
//               <tbody>
//                 {hsnB2cLoading && !hsnB2cRows.length ? (
//                   <tr><td colSpan={HSN_B2C_HEADERS.length} className="dt-empty">Loading HSN(B2C) summary...</td></tr>
//                 ) : hsnB2cRows.length ? hsnB2cRows.map((row, rowIndex) => (
//                   <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
//                     {hsnB2cCells(row).map((cell, index) => (
//                       <td key={HSN_B2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${HSN_B2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
//                         {cell}
//                       </td>
//                     ))}
//                   </tr>
//                 )) : (
//                   <tr><td colSpan={HSN_B2C_HEADERS.length} className="dt-empty">No walk-in / un-registered bills for the selected dates.</td></tr>
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       ) : tab === 'hsn' ? (
//         <section className="card mt-3 overflow-hidden">
//           <div className="card-head">
//             <span className="card-title"><Icon name="file" size={15} /> Summary For HSN</span>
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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
   Reset returns to today as well.
   Date From now opens on the 1st of the current month (user, 22-12-2026);
   Date To stays today. */
function defaultFilters() {
  const now = new Date();
  const today = dateValue(now);
  const monthStart = dateValue(new Date(now.getFullYear(), now.getMonth(), 1));
  return { fromDate: monthStart, toDate: today, location: '', business: '' };
}

function amount(value) {
  return Number(value || 0).toFixed(2);
}


/* GSTR-1 section tabs, grouped for the page layout (UI, 21-12-2026).
   Keys, labels and tooltips are the ones the tab buttons always had. */
const TAB_GROUPS = [
  { label: 'Documents', icon: 'file', tabs: [
    { key: 'docs', label: 'DOCS', title: 'Summary of documents issued during the tax period' },
  ] },
  { label: 'B2B', icon: 'accounts', tabs: [
    { key: 'b2bsez', label: 'B2B,SEZ,DE', title: 'B2B, SEZ, DE supplies (GSTR-1 b2b,sez,de sheet)' },
    { key: 'b2ba', label: 'B2BA', title: 'Amended B2B invoices (earlier-month bills edited in this period)' },
  ] },
  { label: 'B2C', icon: 'users', tabs: [
    { key: 'b2cl', label: 'B2CL', title: 'Inter-state un-registered customer bills above 1,00,000' },
    { key: 'b2cla', label: 'B2CLA', title: 'Amended B2C Large: inter-state un-registered bills above 1,00,000 edited in this period' },
    { key: 'b2cs', label: 'B2CS', title: 'Walk-in and un-registered bills: intra-state any value, inter-state up to 1,00,000' },
    { key: 'b2csa', label: 'B2CSA', title: 'Amended B2C Small: earlier-month walk-in / un-registered bills edited in this period' },
  ] },
  { label: 'Credit / Debit Notes', icon: 'shuffle', tabs: [
    { key: 'cdnr', label: 'CDNR', title: 'Credit notes (returns) of registered customers' },
    { key: 'cdnra', label: 'CDNRA', title: 'Amended credit notes of registered customers (earlier-month notes edited in this period)' },
    { key: 'cdnur', label: 'CDNUR', title: 'Credit notes (returns) of un-registered customers on inter-state bills above 1,00,000' },
    { key: 'cdnura', label: 'CDNURA', title: 'Amended credit notes of un-registered customers (earlier-month notes edited in this period)' },
  ] },
  { label: 'HSN Summary', icon: 'grid', tabs: [
    { key: 'hsnb2b', label: 'HSN(B2B)', title: 'HSN summary of B2B supplies (registered customers with a GST number)' },
    { key: 'hsnb2c', label: 'HSN(B2C)', title: 'HSN summary of B2C supplies (walk-in, un-registered, registered without GST number)' },
  ] },
  { label: 'E-Commerce (u/s 9(5))', icon: 'cart', tabs: [
    { key: 'eco', label: 'ECO', title: 'Supplies through the e-commerce website' },
    { key: 'ecoa', label: 'ECOA', title: 'Amended supplies through the e-commerce website (earlier months changed in this period)' },
    { key: 'ecob2b', label: 'ECOB2B', title: 'E-commerce website orders of customers with a GST number (u/s 9(5) B2B)' },
    { key: 'ecourp2b', label: 'ECOURP2B', title: 'E-commerce website orders to GST customers when the supplier has no GSTIN (u/s 9(5) URP2B)' },
    { key: 'ecob2c', label: 'ECOB2C', title: 'E-commerce website orders of customers without a GST number (u/s 9(5) B2C)' },
    { key: 'ecoab2b', label: 'ECOAB2B', title: 'Amended u/s 9(5) B2B: earlier-month website orders of GST customers changed in this period' },
    { key: 'ecourp2c', label: 'ECOURP2C', title: 'E-commerce website orders to customers without GST when the supplier has no GSTIN (u/s 9(5) URP2C)' },
    { key: 'ecoab2c', label: 'ECOAB2C', title: 'Amended u/s 9(5) B2C: earlier-month website orders of customers without GST changed in this period' },
    { key: 'ecoaurp2b', label: 'ECOAURP2B', title: 'Amended u/s 9(5) URP2B: earlier-month GST-customer website orders changed in this period, when the supplier has no GSTIN' },
    { key: 'ecoaurp2c', label: 'ECOAURP2C', title: 'Amended u/s 9(5) URP2C: earlier-month website orders of customers without GST changed in this period, when the supplier has no GSTIN' },
  ] },
];
const TAB_LABELS = Object.fromEntries(TAB_GROUPS.flatMap((group) => group.tabs.map((entry) => [entry.key, entry.label])));
/* Company filter value meaning every company the user can see (22-12-2026). */
const ALL_COMPANIES = '__all__';

export default function GstSummaryView() {
  const router = useRouter();
  const { business: headerBusiness, businesses, isCompanyLocked, location, finYear, isLocationLocked } = useScope();
  const defaults = useMemo(() => defaultFilters(), []);
  const [filters, setFilters] = useState(defaults);
  const [applied, setApplied] = useState(defaults);
  /* Company filter (22-12-2026): the company picked on the filter card. Every
     report loader reads `business`, so they all follow the chosen company
     without being changed one by one.
     The page takes the top-bar company ONCE, when it opens (and again after
     Reset). Changing the top-bar company or location afterwards does not
     change this page - only this page's own filters + Search do. */
  useEffect(() => {
    if (isCompanyLocked || !headerBusiness || applied.business) return;
    setFilters((current) => (current.business ? current : { ...current, business: headerBusiness }));
    setApplied((current) => (current.business ? current : { ...current, business: headerBusiness }));
  }, [isCompanyLocked, headerBusiness, applied.business]);
  const business = isCompanyLocked ? headerBusiness : applied.business;
  const filterBusiness = isCompanyLocked ? headerBusiness : filters.business;
  const filterAllCompanies = filterBusiness === ALL_COMPANIES;
  /* The location list follows the company chosen on the filter card
     (no list for All Companies - every location of every company is used). */
  const locationOptions = useOptions('companylocations', '', !filterAllCompanies, { business: filterBusiness || '' });

  /* All Companies (22-12-2026). The report APIs take one company, so for
     All Companies each report is asked once per company (all locations) and
     the answers are combined: rows joined, numeric totals added up. For one
     company this is a plain fetch, exactly as before. */
  const companiesRef = useRef([]);
  companiesRef.current = businesses || [];
  async function reportFetch(url, init) {
    const [path, query = ''] = String(url).split('?');
    const sp = new URLSearchParams(query);
    if (sp.get('business') !== ALL_COMPANIES) return fetch(url, init);
    const ids = companiesRef.current.map((c) => c.value).filter(Boolean);
    const parts = await Promise.all(ids.map(async (id) => {
      const one = new URLSearchParams(sp);
      one.set('business', id);
      one.set('location', '');
      const response = await fetch(`${path}?${one}`, init);
      const result = await response.json().catch(() => ({}));
      return { id, response, result };
    }));
    const failed = parts.find((p) => !p.response.ok);
    if (failed) return new Response(JSON.stringify(failed.result), { status: failed.response.status });
    const merged = { rows: [], totals: {} };
    parts.forEach(({ id, result }) => {
      Object.entries(result || {}).forEach(([key, value]) => {
        if (key === 'rows' || key === 'totals') return;
        if (!(key in merged)) merged[key] = value;
      });
      /* Every company's report uses the same row ids (DOCS is always
         'invoice' / 'creditnote'), and the tables key rows by _id - so the
         company id is put in front to keep each row's key unique. */
      const companyRows = Array.isArray(result?.rows) ? result.rows : [];
      merged.rows.push(...companyRows.map((row) => ({ ...row, _id: `${id}:${row?._id ?? ''}` })));
      Object.entries(result?.totals || {}).forEach(([key, value]) => {
        if (typeof value === 'number') merged.totals[key] = (Number(merged.totals[key]) || 0) + value;
        else if (!(key in merged.totals)) merged.totals[key] = value;
      });
    });
    return new Response(JSON.stringify(merged), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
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
  /* B2B,SEZ,DE tab - GSTR-1 "b2b,sez,de" sheet layout (user, 11-12-2026) */
  const [b2bSezRows, setB2bSezRows] = useState([]);
  const [b2bSezTotals, setB2bSezTotals] = useState({});
  const [b2bSezLoading, setB2bSezLoading] = useState(false);
  const [b2bSezError, setB2bSezError] = useState('');
  /* B2BA tab - amended B2B invoices (user, 11-12-2026) */
  const [b2baRows, setB2baRows] = useState([]);
  const [b2baTotals, setB2baTotals] = useState({});
  const [b2baLoading, setB2baLoading] = useState(false);
  const [b2baError, setB2baError] = useState('');
  /* B2CLA tab - amended B2C Large invoices (user, 11-12-2026) */
  const [b2claRows, setB2claRows] = useState([]);
  const [b2claTotals, setB2claTotals] = useState({});
  const [b2claLoading, setB2claLoading] = useState(false);
  const [b2claError, setB2claError] = useState('');
  /* B2CSA tab - amended B2C Small supplies (user, 11-12-2026) */
  const [b2csaRows, setB2csaRows] = useState([]);
  const [b2csaTotals, setB2csaTotals] = useState({});
  const [b2csaLoading, setB2csaLoading] = useState(false);
  const [b2csaError, setB2csaError] = useState('');
  /* CDNRA tab - amended credit notes of registered customers (user, 11-12-2026) */
  const [cdnraRows, setCdnraRows] = useState([]);
  const [cdnraTotals, setCdnraTotals] = useState({});
  const [cdnraLoading, setCdnraLoading] = useState(false);
  const [cdnraError, setCdnraError] = useState('');
  /* HSN(B2B) tab - registered customers with a GST number (user, 11-12-2026) */
  const [hsnB2bRows, setHsnB2bRows] = useState([]);
  const [hsnB2bTotals, setHsnB2bTotals] = useState({});
  const [hsnB2bLoading, setHsnB2bLoading] = useState(false);
  const [hsnB2bError, setHsnB2bError] = useState('');
  /* HSN(B2C) tab - every bill not in HSN(B2B) (user, 11-12-2026) */
  const [hsnB2cRows, setHsnB2cRows] = useState([]);
  const [hsnB2cTotals, setHsnB2cTotals] = useState({});
  const [hsnB2cLoading, setHsnB2cLoading] = useState(false);
  const [hsnB2cError, setHsnB2cError] = useState('');
  /* CDNURA tab - amended credit notes of un-registered persons (user, 11-12-2026) */
  const [cdnuraRows, setCdnuraRows] = useState([]);
  const [cdnuraTotals, setCdnuraTotals] = useState({});
  const [cdnuraLoading, setCdnuraLoading] = useState(false);
  const [cdnuraError, setCdnuraError] = useState('');
  /* ECO tab - supplies through the e-commerce website (user, 14-12-2026) */
  const [ecoRows, setEcoRows] = useState([]);
  const [ecoTotals, setEcoTotals] = useState({});
  const [ecoLoading, setEcoLoading] = useState(false);
  const [ecoError, setEcoError] = useState('');
  /* ECOA tab - amended supplies through the e-commerce website (user, 14-12-2026) */
  const [ecoaRows, setEcoaRows] = useState([]);
  const [ecoaTotals, setEcoaTotals] = useState({});
  const [ecoaLoading, setEcoaLoading] = useState(false);
  const [ecoaError, setEcoaError] = useState('');
  /* ECOB2B tab - website orders of registered customers, u/s 9(5) B2B (user, 14-12-2026) */
  const [ecob2bRows, setEcob2bRows] = useState([]);
  const [ecob2bTotals, setEcob2bTotals] = useState({});
  const [ecob2bLoading, setEcob2bLoading] = useState(false);
  const [ecob2bError, setEcob2bError] = useState('');
  /* ECOURP2B tab - u/s 9(5) supplies of an un-registered supplier to registered recipients (user, 14-12-2026) */
  const [ecourp2bRows, setEcourp2bRows] = useState([]);
  const [ecourp2bTotals, setEcourp2bTotals] = useState({});
  const [ecourp2bRegistered, setEcourp2bRegistered] = useState(false);
  const [ecourp2bLoading, setEcourp2bLoading] = useState(false);
  const [ecourp2bError, setEcourp2bError] = useState('');
  /* ECOB2C tab - website orders of customers without a GST number, u/s 9(5) B2C (user, 14-12-2026) */
  const [ecob2cRows, setEcob2cRows] = useState([]);
  const [ecob2cTotals, setEcob2cTotals] = useState({});
  const [ecob2cLoading, setEcob2cLoading] = useState(false);
  const [ecob2cError, setEcob2cError] = useState('');
  /* ECOAB2B tab - amended u/s 9(5) B2B website orders (user, 14-12-2026) */
  const [ecoab2bRows, setEcoab2bRows] = useState([]);
  const [ecoab2bTotals, setEcoab2bTotals] = useState({});
  const [ecoab2bLoading, setEcoab2bLoading] = useState(false);
  const [ecoab2bError, setEcoab2bError] = useState('');
  /* ECOURP2C tab - u/s 9(5) supplies of an un-registered supplier to un-registered recipients (user, 14-12-2026) */
  const [ecourp2cRows, setEcourp2cRows] = useState([]);
  const [ecourp2cTotals, setEcourp2cTotals] = useState({});
  const [ecourp2cRegistered, setEcourp2cRegistered] = useState(false);
  const [ecourp2cLoading, setEcourp2cLoading] = useState(false);
  const [ecourp2cError, setEcourp2cError] = useState('');
  /* ECOAB2C tab - amended u/s 9(5) B2C supplies of earlier months (user, 14-12-2026) */
  const [ecoab2cRows, setEcoab2cRows] = useState([]);
  const [ecoab2cTotals, setEcoab2cTotals] = useState({});
  const [ecoab2cLoading, setEcoab2cLoading] = useState(false);
  const [ecoab2cError, setEcoab2cError] = useState('');
  /* ECOAURP2B tab - amended u/s 9(5) supplies of an un-registered supplier to registered recipients (user, 14-12-2026) */
  const [ecoaurp2bRows, setEcoaurp2bRows] = useState([]);
  const [ecoaurp2bTotals, setEcoaurp2bTotals] = useState({});
  const [ecoaurp2bRegistered, setEcoaurp2bRegistered] = useState(false);
  const [ecoaurp2bLoading, setEcoaurp2bLoading] = useState(false);
  const [ecoaurp2bError, setEcoaurp2bError] = useState('');
  /* ECOAURP2C tab - amended u/s 9(5) supplies of an un-registered supplier to un-registered recipients (user, 14-12-2026) */
  const [ecoaurp2cRows, setEcoaurp2cRows] = useState([]);
  const [ecoaurp2cTotals, setEcoaurp2cTotals] = useState({});
  const [ecoaurp2cRegistered, setEcoaurp2cRegistered] = useState(false);
  const [ecoaurp2cLoading, setEcoaurp2cLoading] = useState(false);
  const [ecoaurp2cError, setEcoaurp2cError] = useState('');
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
      const response = await reportFetch(`/api/reports/gst-report?${params}`, { cache: 'no-store' });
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
      const response = await reportFetch(`/api/reports/gst-summary-docs?${params}`, { cache: 'no-store' });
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
      const response = await reportFetch(`/api/reports/gst-summary-b2b?${params}`, { cache: 'no-store' });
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

  /* B2B,SEZ,DE tab: same bills as B2B (registered customers - there is no
     SEZ / deemed-export field on a customer), laid out like the GSTR-1
     "b2b,sez,de" sheet. Reuses /api/reports/gst-summary-b2b. */
  const loadB2bSez = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setB2bSezRows([]);
      setB2bSezTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setB2bSezLoading(true);
    setB2bSezError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-b2b?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the B2B, SEZ, DE summary.');
      setB2bSezRows(result.rows || []);
      setB2bSezTotals(result.totals || {});
    } catch (requestError) {
      setB2bSezRows([]);
      setB2bSezTotals({});
      setB2bSezError(requestError.message || 'Could not reach the server.');
    } finally {
      setB2bSezLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'b2bsez') loadB2bSez(); }, [tab, loadB2bSez]);

  useEffect(() => {
    if (tab !== 'b2bsez') return undefined;
    const timer = setInterval(loadB2bSez, 30000);
    const onFocus = () => loadB2bSez();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadB2bSez]);

  /* 11-Nov-26, as the sheet shows it */
  function b2bSezDate(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${String(d.getDate()).padStart(2, '0')}-${months[d.getMonth()]}-${String(d.getFullYear()).slice(-2)}`;
  }

  const B2B_SEZ_TITLE = 'Summary For B2B, SEZ, DE';
  const B2B_SEZ_HEADERS = [
    'GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value',
    'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type',
    'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount',
  ];
  const b2bSezCells = (row) => [
    row.gstin, row.receiverName, row.invoiceNo, b2bSezDate(row.invoiceDate), amount(row.invoiceValue),
    row.placeOfSupply, row.reverseCharge, row.applicablePct, row.invoiceType,
    row.ecommerceGstin, amount(row.rate), amount(row.taxableValue), row.cessAmount,
  ];

  function exportB2bSez() {
    download('gst-summary-b2b-sez-de.xls', toXlsHtml(
      B2B_SEZ_TITLE,
      B2B_SEZ_HEADERS,
      b2bSezRows.map(b2bSezCells),
      [4, 7, 10, 11]
    ), 'application/vnd.ms-excel');
  }

  /* B2BA tab: registered-customer bills from an earlier month that were
     edited within the selected dates. Data: /api/reports/gst-summary-b2ba. */
  const loadB2ba = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setB2baRows([]);
      setB2baTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setB2baLoading(true);
    setB2baError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-b2ba?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the B2BA summary.');
      setB2baRows(result.rows || []);
      setB2baTotals(result.totals || {});
    } catch (requestError) {
      setB2baRows([]);
      setB2baTotals({});
      setB2baError(requestError.message || 'Could not reach the server.');
    } finally {
      setB2baLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'b2ba') loadB2ba(); }, [tab, loadB2ba]);

  useEffect(() => {
    if (tab !== 'b2ba') return undefined;
    const timer = setInterval(loadB2ba, 30000);
    const onFocus = () => loadB2ba();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadB2ba]);

  const B2BA_TITLE = 'Summary For B2BA';
  const B2BA_HEADERS = [
    'GSTIN/UIN of Recipient', 'Receiver Name', 'Original Invoice Number', 'Original Invoice date',
    'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value', 'Place Of Supply',
    'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type', 'E-Commerce GSTIN',
    'Rate', 'Taxable Value', 'Cess Amount',
  ];
  const B2BA_NUMERIC = [6, 9, 12, 13];
  const b2baCells = (row) => [
    row.gstin, row.receiverName, row.originalInvoiceNo, b2bSezDate(row.originalInvoiceDate),
    row.revisedInvoiceNo, b2bSezDate(row.revisedInvoiceDate), amount(row.invoiceValue), row.placeOfSupply,
    row.reverseCharge, row.applicablePct, row.invoiceType, row.ecommerceGstin,
    amount(row.rate), amount(row.taxableValue), row.cessAmount,
  ];

  function exportB2ba() {
    download('gst-summary-b2ba.xls', toXlsHtml(
      B2BA_TITLE,
      B2BA_HEADERS,
      b2baRows.map(b2baCells),
      B2BA_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* B2CLA tab: un-registered bills above 50,000 from an earlier month that
     were edited within the selected dates. Data: /api/reports/gst-summary-b2cla. */
  const loadB2cla = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setB2claRows([]);
      setB2claTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setB2claLoading(true);
    setB2claError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-b2cla?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the B2CLA summary.');
      setB2claRows(result.rows || []);
      setB2claTotals(result.totals || {});
    } catch (requestError) {
      setB2claRows([]);
      setB2claTotals({});
      setB2claError(requestError.message || 'Could not reach the server.');
    } finally {
      setB2claLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'b2cla') loadB2cla(); }, [tab, loadB2cla]);

  useEffect(() => {
    if (tab !== 'b2cla') return undefined;
    const timer = setInterval(loadB2cla, 30000);
    const onFocus = () => loadB2cla();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadB2cla]);

  const B2CLA_TITLE = 'Summary For B2CLA';
  const B2CLA_HEADERS = [
    'Original Invoice Number', 'Original Invoice date', 'Original Place Of Supply',
    'Revised Invoice Number', 'Revised Invoice date', 'Invoice Value',
    'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
  ];
  const B2CLA_NUMERIC = [5, 6, 7, 8];
  const b2claCells = (row) => [
    row.originalInvoiceNo, b2bSezDate(row.originalInvoiceDate), row.originalPlaceOfSupply,
    row.revisedInvoiceNo, b2bSezDate(row.revisedInvoiceDate), amount(row.invoiceValue),
    row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
  ];

  function exportB2cla() {
    download('gst-summary-b2cla.xls', toXlsHtml(
      B2CLA_TITLE,
      B2CLA_HEADERS,
      b2claRows.map(b2claCells),
      B2CLA_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* B2CSA tab: walk-in / un-registered B2C small bills from an earlier
     month edited within the selected dates. Data: /api/reports/gst-summary-b2csa. */
  const loadB2csa = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setB2csaRows([]);
      setB2csaTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setB2csaLoading(true);
    setB2csaError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-b2csa?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the B2CSA summary.');
      setB2csaRows(result.rows || []);
      setB2csaTotals(result.totals || {});
    } catch (requestError) {
      setB2csaRows([]);
      setB2csaTotals({});
      setB2csaError(requestError.message || 'Could not reach the server.');
    } finally {
      setB2csaLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'b2csa') loadB2csa(); }, [tab, loadB2csa]);

  useEffect(() => {
    if (tab !== 'b2csa') return undefined;
    const timer = setInterval(loadB2csa, 30000);
    const onFocus = () => loadB2csa();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadB2csa]);

  const B2CSA_TITLE = 'Summary For B2CSA';
  const B2CSA_HEADERS = [
    'Financial Year', 'Original Month', 'Place Of Supply', 'Type',
    'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN',
  ];
  const B2CSA_NUMERIC = [5, 6];
  const b2csaCells = (row) => [
    row.finYear, row.originalMonth, row.placeOfSupply, row.type,
    row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount, row.ecommerceGstin,
  ];

  function exportB2csa() {
    download('gst-summary-b2csa.xls', toXlsHtml(
      B2CSA_TITLE,
      B2CSA_HEADERS,
      b2csaRows.map(b2csaCells),
      B2CSA_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* CDNRA tab: registered-customer credit notes from an earlier month edited
     within the selected dates. Data: /api/reports/gst-summary-cdnra. */
  const loadCdnra = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setCdnraRows([]);
      setCdnraTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setCdnraLoading(true);
    setCdnraError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-cdnra?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the CDNRA summary.');
      setCdnraRows(result.rows || []);
      setCdnraTotals(result.totals || {});
    } catch (requestError) {
      setCdnraRows([]);
      setCdnraTotals({});
      setCdnraError(requestError.message || 'Could not reach the server.');
    } finally {
      setCdnraLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'cdnra') loadCdnra(); }, [tab, loadCdnra]);

  useEffect(() => {
    if (tab !== 'cdnra') return undefined;
    const timer = setInterval(loadCdnra, 30000);
    const onFocus = () => loadCdnra();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadCdnra]);

  const CDNRA_TITLE = 'Summary For CDNRA';
  const CDNRA_HEADERS = [
    'GSTIN/UIN of Recipient', 'Receiver Name', 'Original Note Number', 'Original Note Date',
    'Revised Note Number', 'Revised Note Date', 'Note Type', 'Place Of Supply', 'Reverse Charge',
    'Note Supply Type', 'Note Value', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
  ];
  const CDNRA_NUMERIC = [10, 12, 13];
  const cdnraCells = (row) => [
    row.gstin, row.receiverName, row.originalNoteNo, b2bSezDate(row.originalNoteDate),
    row.revisedNoteNo, b2bSezDate(row.revisedNoteDate), row.noteType, row.placeOfSupply, row.reverseCharge,
    row.noteSupplyType, amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
  ];

  function exportCdnra() {
    download('gst-summary-cdnra.xls', toXlsHtml(
      CDNRA_TITLE,
      CDNRA_HEADERS,
      cdnraRows.map(cdnraCells),
      CDNRA_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* HSN(B2B) tab: HSN summary of bills to registered customers that have a
     GST number. Data: /api/reports/gst-summary-hsn-b2b. */
  const loadHsnB2b = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setHsnB2bRows([]);
      setHsnB2bTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setHsnB2bLoading(true);
    setHsnB2bError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-hsn-b2b?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the HSN(B2B) summary.');
      setHsnB2bRows(result.rows || []);
      setHsnB2bTotals(result.totals || {});
    } catch (requestError) {
      setHsnB2bRows([]);
      setHsnB2bTotals({});
      setHsnB2bError(requestError.message || 'Could not reach the server.');
    } finally {
      setHsnB2bLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'hsnb2b') loadHsnB2b(); }, [tab, loadHsnB2b]);

  useEffect(() => {
    if (tab !== 'hsnb2b') return undefined;
    const timer = setInterval(loadHsnB2b, 30000);
    const onFocus = () => loadHsnB2b();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadHsnB2b]);

  const HSN_B2B_TITLE = 'Summary For HSN - B2B';
  const HSN_B2B_HEADERS = [
    'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value',
    'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
  ];
  const HSN_B2B_NUMERIC = [3, 4, 5, 6, 7, 8, 9];
  const hsnB2bCells = (row) => [
    row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue), amount(row.rate),
    amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), row.cessAmount,
  ];

  function exportHsnB2b() {
    download('gst-summary-hsn-b2b.xls', toXlsHtml(
      HSN_B2B_TITLE,
      HSN_B2B_HEADERS,
      hsnB2bRows.map(hsnB2bCells),
      HSN_B2B_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* HSN(B2C) tab: HSN summary of walk-in / un-registered bills and
     registered customers without a GST number. Data: /api/reports/gst-summary-hsn-b2c. */
  const loadHsnB2c = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setHsnB2cRows([]);
      setHsnB2cTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setHsnB2cLoading(true);
    setHsnB2cError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-hsn-b2c?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the HSN(B2C) summary.');
      setHsnB2cRows(result.rows || []);
      setHsnB2cTotals(result.totals || {});
    } catch (requestError) {
      setHsnB2cRows([]);
      setHsnB2cTotals({});
      setHsnB2cError(requestError.message || 'Could not reach the server.');
    } finally {
      setHsnB2cLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'hsnb2c') loadHsnB2c(); }, [tab, loadHsnB2c]);

  useEffect(() => {
    if (tab !== 'hsnb2c') return undefined;
    const timer = setInterval(loadHsnB2c, 30000);
    const onFocus = () => loadHsnB2c();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadHsnB2c]);

  const HSN_B2C_TITLE = 'Summary For HSN - B2C';
  const HSN_B2C_HEADERS = [
    'HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value',
    'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount',
  ];
  const HSN_B2C_NUMERIC = [3, 4, 5, 6, 7, 8, 9];
  const hsnB2cCells = (row) => [
    row.hsn, row.description, row.uqc, amount(row.totalQuantity), amount(row.totalValue), amount(row.rate),
    amount(row.taxableValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), row.cessAmount,
  ];

  function exportHsnB2c() {
    download('gst-summary-hsn-b2c.xls', toXlsHtml(
      HSN_B2C_TITLE,
      HSN_B2C_HEADERS,
      hsnB2cRows.map(hsnB2cCells),
      HSN_B2C_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* CDNURA tab: CDNUR credit notes (un-registered, inter-state bills above
     1,00,000) from an earlier month edited within the selected dates.
     Data: /api/reports/gst-summary-cdnura. */
  const loadCdnura = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setCdnuraRows([]);
      setCdnuraTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setCdnuraLoading(true);
    setCdnuraError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-cdnura?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the CDNURA summary.');
      setCdnuraRows(result.rows || []);
      setCdnuraTotals(result.totals || {});
    } catch (requestError) {
      setCdnuraRows([]);
      setCdnuraTotals({});
      setCdnuraError(requestError.message || 'Could not reach the server.');
    } finally {
      setCdnuraLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'cdnura') loadCdnura(); }, [tab, loadCdnura]);

  useEffect(() => {
    if (tab !== 'cdnura') return undefined;
    const timer = setInterval(loadCdnura, 30000);
    const onFocus = () => loadCdnura();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadCdnura]);

  const CDNURA_TITLE = 'Summary For CDNURA';
  const CDNURA_HEADERS = [
    'UR Type', 'Original Note Number', 'Original Note Date', 'Revised Note Number', 'Revised Note Date',
    'Note Type', 'Place Of Supply', 'Note Value', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount',
  ];
  const CDNURA_NUMERIC = [7, 9, 10];
  const cdnuraCells = (row) => [
    row.urType, row.originalNoteNo, b2bSezDate(row.originalNoteDate), row.revisedNoteNo, b2bSezDate(row.revisedNoteDate),
    row.noteType, row.placeOfSupply, amount(row.noteValue), row.applicablePct, amount(row.rate), amount(row.taxableValue), row.cessAmount,
  ];

  function exportCdnura() {
    download('gst-summary-cdnura.xls', toXlsHtml(
      CDNURA_TITLE,
      CDNURA_HEADERS,
      cdnuraRows.map(cdnuraCells),
      CDNURA_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* ECO tab: orders of the e-commerce website (its own database on the same
     cluster), not cancelled, placed within the selected dates.
     Data: /api/reports/gst-summary-eco. */
  const loadEco = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setEcoRows([]);
      setEcoTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setEcoLoading(true);
    setEcoError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-eco?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the ECO summary.');
      setEcoRows(result.rows || []);
      setEcoTotals(result.totals || {});
    } catch (requestError) {
      setEcoRows([]);
      setEcoTotals({});
      setEcoError(requestError.message || 'Could not reach the server.');
    } finally {
      setEcoLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'eco') loadEco(); }, [tab, loadEco]);

  useEffect(() => {
    if (tab !== 'eco') return undefined;
    const timer = setInterval(loadEco, 30000);
    const onFocus = () => loadEco();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadEco]);

  const ECO_TITLE = 'Summary For Supplies through ECO';
  const ECO_HEADERS = [
    'Nature of Supply', 'GSTIN of E-Commerce Operator', 'E-Commerce Operator Name',
    'Net value of supplies', 'Integrated tax', 'Central tax', 'State/UT tax', 'Cess',
  ];
  const ECO_NUMERIC = [3, 4, 5, 6, 7];
  const ecoCells = (row) => [
    row.natureOfSupply, row.ecoGstin, row.ecoName,
    amount(row.netValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), amount(row.cess),
  ];

  function exportEco() {
    download('gst-summary-eco.xls', toXlsHtml(
      ECO_TITLE,
      ECO_HEADERS,
      ecoRows.map(ecoCells),
      ECO_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* ECOA tab: earlier months of e-commerce website orders where an order
     changed status within the selected dates, with each month's revised
     totals. Data: /api/reports/gst-summary-ecoa. */
  const loadEcoa = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setEcoaRows([]);
      setEcoaTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setEcoaLoading(true);
    setEcoaError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-ecoa?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the ECOA summary.');
      setEcoaRows(result.rows || []);
      setEcoaTotals(result.totals || {});
    } catch (requestError) {
      setEcoaRows([]);
      setEcoaTotals({});
      setEcoaError(requestError.message || 'Could not reach the server.');
    } finally {
      setEcoaLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'ecoa') loadEcoa(); }, [tab, loadEcoa]);

  useEffect(() => {
    if (tab !== 'ecoa') return undefined;
    const timer = setInterval(loadEcoa, 30000);
    const onFocus = () => loadEcoa();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadEcoa]);

  const ECOA_TITLE = 'Summary For Amended Supplies through ECO';
  const ECOA_HEADERS = [
    'Nature of Supply', 'Financial Year', 'Original Month/Quarter',
    'Original GSTIN of E-Commerce Operator', 'Revised GSTIN of E-Commerce Operator', 'E-Commerce Operator Name',
    'Revised Net value of supplies', 'Integrated tax', 'Central tax', 'State/UT tax', 'Cess',
  ];
  const ECOA_NUMERIC = [6, 7, 8, 9, 10];
  const ecoaCells = (row) => [
    row.natureOfSupply, row.finYear, row.originalMonth,
    row.originalGstin, row.revisedGstin, row.ecoName,
    amount(row.netValue), amount(row.integratedTax), amount(row.centralTax), amount(row.stateTax), amount(row.cess),
  ];

  function exportEcoa() {
    download('gst-summary-ecoa.xls', toXlsHtml(
      ECOA_TITLE,
      ECOA_HEADERS,
      ecoaRows.map(ecoaCells),
      ECOA_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* ECOB2B tab: e-commerce website orders of customers with a valid GST
     number, one row per order per rate. Data: /api/reports/gst-summary-ecob2b. */
  const loadEcob2b = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setEcob2bRows([]);
      setEcob2bTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setEcob2bLoading(true);
    setEcob2bError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-ecob2b?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the ECOB2B summary.');
      setEcob2bRows(result.rows || []);
      setEcob2bTotals(result.totals || {});
    } catch (requestError) {
      setEcob2bRows([]);
      setEcob2bTotals({});
      setEcob2bError(requestError.message || 'Could not reach the server.');
    } finally {
      setEcob2bLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'ecob2b') loadEcob2b(); }, [tab, loadEcob2b]);

  useEffect(() => {
    if (tab !== 'ecob2b') return undefined;
    const timer = setInterval(loadEcob2b, 30000);
    const onFocus = () => loadEcob2b();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadEcob2b]);

  const ECOB2B_TITLE = 'Summary For Supplies U/s 9(5)-15-B2B';
  const ECOB2B_HEADERS = [
    'Supplier GSTIN/UIN', 'Supplier Name', 'Recipient GSTIN/UIN', 'Recipient Name', 'Document Number', 'Document Date',
    'Value of supplies made', 'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
  ];
  const ECOB2B_NUMERIC = [6, 9, 10];
  const ecob2bCells = (row) => [
    row.supplierGstin, row.supplierName, row.recipientGstin, row.recipientName, row.documentNo, b2bSezDate(row.documentDate),
    amount(row.value), row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
  ];

  function exportEcob2b() {
    download('gst-summary-ecob2b.xls', toXlsHtml(
      ECOB2B_TITLE,
      ECOB2B_HEADERS,
      ecob2bRows.map(ecob2bCells),
      ECOB2B_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* ECOURP2B tab: the ECOB2B orders, shown only when the supplier (location /
     business) has no GSTIN. Data: /api/reports/gst-summary-ecourp2b. */
  const loadEcourp2b = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setEcourp2bRows([]);
      setEcourp2bTotals({});
      setEcourp2bRegistered(false);
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setEcourp2bLoading(true);
    setEcourp2bError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-ecourp2b?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the ECOURP2B summary.');
      setEcourp2bRows(result.rows || []);
      setEcourp2bTotals(result.totals || {});
      setEcourp2bRegistered(Boolean(result.supplierRegistered));
    } catch (requestError) {
      setEcourp2bRows([]);
      setEcourp2bTotals({});
      setEcourp2bRegistered(false);
      setEcourp2bError(requestError.message || 'Could not reach the server.');
    } finally {
      setEcourp2bLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'ecourp2b') loadEcourp2b(); }, [tab, loadEcourp2b]);

  useEffect(() => {
    if (tab !== 'ecourp2b') return undefined;
    const timer = setInterval(loadEcourp2b, 30000);
    const onFocus = () => loadEcourp2b();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadEcourp2b]);

  const ECOURP2B_TITLE = 'Summary For Supplies U/s 9(5)-15-URP2B';
  const ECOURP2B_HEADERS = [
    'Recipient GSTIN/UIN', 'Recipient Name', 'Document Number', 'Document Date', 'Value of supplies made',
    'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
  ];
  const ECOURP2B_NUMERIC = [4, 7, 8];
  const ecourp2bCells = (row) => [
    row.recipientGstin, row.recipientName, row.documentNo, b2bSezDate(row.documentDate), amount(row.value),
    row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
  ];

  function exportEcourp2b() {
    download('gst-summary-ecourp2b.xls', toXlsHtml(
      ECOURP2B_TITLE,
      ECOURP2B_HEADERS,
      ecourp2bRows.map(ecourp2bCells),
      ECOURP2B_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* ECOB2C tab: e-commerce website orders of customers without a valid GST
     number, by place of supply and rate. Data: /api/reports/gst-summary-ecob2c. */
  const loadEcob2c = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setEcob2cRows([]);
      setEcob2cTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setEcob2cLoading(true);
    setEcob2cError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-ecob2c?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the ECOB2C summary.');
      setEcob2cRows(result.rows || []);
      setEcob2cTotals(result.totals || {});
    } catch (requestError) {
      setEcob2cRows([]);
      setEcob2cTotals({});
      setEcob2cError(requestError.message || 'Could not reach the server.');
    } finally {
      setEcob2cLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'ecob2c') loadEcob2c(); }, [tab, loadEcob2c]);

  useEffect(() => {
    if (tab !== 'ecob2c') return undefined;
    const timer = setInterval(loadEcob2c, 30000);
    const onFocus = () => loadEcob2c();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadEcob2c]);

  const ECOB2C_TITLE = 'Summary For Supplies U/s 9(5)-15-B2C';
  const ECOB2C_HEADERS = ['Supplier GSTIN/UIN', 'Supplier Name', 'Place Of Supply', 'Taxable Value', 'Rate', 'Cess Amount'];
  const ECOB2C_NUMERIC = [3, 4];
  const ecob2cCells = (row) => [
    row.supplierGstin, row.supplierName, row.placeOfSupply, amount(row.taxableValue), amount(row.rate), row.cessAmount,
  ];

  function exportEcob2c() {
    download('gst-summary-ecob2c.xls', toXlsHtml(
      ECOB2C_TITLE,
      ECOB2C_HEADERS,
      ecob2cRows.map(ecob2cCells),
      ECOB2C_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* ECOAB2B tab: earlier-month website orders of GST customers whose status
     changed within the selected dates. Data: /api/reports/gst-summary-ecoab2b. */
  const loadEcoab2b = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setEcoab2bRows([]);
      setEcoab2bTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setEcoab2bLoading(true);
    setEcoab2bError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-ecoab2b?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the ECOAB2B summary.');
      setEcoab2bRows(result.rows || []);
      setEcoab2bTotals(result.totals || {});
    } catch (requestError) {
      setEcoab2bRows([]);
      setEcoab2bTotals({});
      setEcoab2bError(requestError.message || 'Could not reach the server.');
    } finally {
      setEcoab2bLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'ecoab2b') loadEcoab2b(); }, [tab, loadEcoab2b]);

  useEffect(() => {
    if (tab !== 'ecoab2b') return undefined;
    const timer = setInterval(loadEcoab2b, 30000);
    const onFocus = () => loadEcoab2b();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadEcoab2b]);

  const ECOAB2B_TITLE = 'Summary For Supplies U/s 9(5) - 15A-B2B';
  const ECOAB2B_HEADERS = [
    'Supplier GSTIN/UIN', 'Supplier Name', 'Recipient GSTIN/UIN', 'Recipient Name',
    'Original Document Number', 'Original Document Date', 'Revised Document Number', 'Revised Document Date',
    'Value of supplies made', 'Place Of Supply', 'Document type', 'Rate', 'Taxable Value', 'Cess Amount',
  ];
  const ECOAB2B_NUMERIC = [8, 11, 12];
  const ecoab2bCells = (row) => [
    row.supplierGstin, row.supplierName, row.recipientGstin, row.recipientName,
    row.originalDocumentNo, b2bSezDate(row.originalDocumentDate), row.revisedDocumentNo, b2bSezDate(row.revisedDocumentDate),
    amount(row.value), row.placeOfSupply, row.documentType, amount(row.rate), amount(row.taxableValue), row.cessAmount,
  ];

  function exportEcoab2b() {
    download('gst-summary-ecoab2b.xls', toXlsHtml(
      ECOAB2B_TITLE,
      ECOAB2B_HEADERS,
      ecoab2bRows.map(ecoab2bCells),
      ECOAB2B_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* ECOURP2C tab: the ECOB2C rows, shown only when the supplier (location /
     business) has no GSTIN. Data: /api/reports/gst-summary-ecourp2c. */
  const loadEcourp2c = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setEcourp2cRows([]);
      setEcourp2cTotals({});
      setEcourp2cRegistered(false);
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setEcourp2cLoading(true);
    setEcourp2cError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-ecourp2c?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the ECOURP2C summary.');
      setEcourp2cRows(result.rows || []);
      setEcourp2cTotals(result.totals || {});
      setEcourp2cRegistered(Boolean(result.supplierRegistered));
    } catch (requestError) {
      setEcourp2cRows([]);
      setEcourp2cTotals({});
      setEcourp2cRegistered(false);
      setEcourp2cError(requestError.message || 'Could not reach the server.');
    } finally {
      setEcourp2cLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'ecourp2c') loadEcourp2c(); }, [tab, loadEcourp2c]);

  useEffect(() => {
    if (tab !== 'ecourp2c') return undefined;
    const timer = setInterval(loadEcourp2c, 30000);
    const onFocus = () => loadEcourp2c();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadEcourp2c]);

  const ECOURP2C_TITLE = 'Summary For Supplies U/s 9(5)-15-URP2C';
  const ECOURP2C_HEADERS = ['Place Of Supply', 'Taxable Value', 'Rate', 'Cess Amount'];
  const ECOURP2C_NUMERIC = [1, 2];
  const ecourp2cCells = (row) => [row.placeOfSupply, amount(row.taxableValue), amount(row.rate), row.cessAmount];

  function exportEcourp2c() {
    download('gst-summary-ecourp2c.xls', toXlsHtml(
      ECOURP2C_TITLE,
      ECOURP2C_HEADERS,
      ecourp2cRows.map(ecourp2cCells),
      ECOURP2C_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* ECOAB2C tab: earlier-month website orders of customers without GST whose
     status changed in this period - each such month's revised ECOB2C rows.
     Data: /api/reports/gst-summary-ecoab2c. */
  const loadEcoab2c = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setEcoab2cRows([]);
      setEcoab2cTotals({});
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setEcoab2cLoading(true);
    setEcoab2cError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-ecoab2c?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the ECOAB2C summary.');
      setEcoab2cRows(result.rows || []);
      setEcoab2cTotals(result.totals || {});
    } catch (requestError) {
      setEcoab2cRows([]);
      setEcoab2cTotals({});
      setEcoab2cError(requestError.message || 'Could not reach the server.');
    } finally {
      setEcoab2cLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'ecoab2c') loadEcoab2c(); }, [tab, loadEcoab2c]);

  useEffect(() => {
    if (tab !== 'ecoab2c') return undefined;
    const timer = setInterval(loadEcoab2c, 30000);
    const onFocus = () => loadEcoab2c();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadEcoab2c]);

  const ECOAB2C_TITLE = 'Summary For Supplies U/s 9(5)-15A-B2C';
  const ECOAB2C_HEADERS = ['Financial Year', 'Original Month', 'Supplier GSTIN/UIN', 'Supplier Name',
    'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount'];
  const ECOAB2C_NUMERIC = [5, 6];
  const ecoab2cCells = (row) => [row.finYear, row.originalMonth, row.supplierGstin, row.supplierName,
    row.placeOfSupply, amount(row.rate), amount(row.taxableValue), row.cessAmount];

  function exportEcoab2c() {
    download('gst-summary-ecoab2c.xls', toXlsHtml(
      ECOAB2C_TITLE,
      ECOAB2C_HEADERS,
      ecoab2cRows.map(ecoab2cCells),
      ECOAB2C_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* ECOAURP2B tab: the ECOAB2B rows without supplier columns, shown only when
     the supplier (location / business) has no GSTIN.
     Data: /api/reports/gst-summary-ecoaurp2b. */
  const loadEcoaurp2b = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setEcoaurp2bRows([]);
      setEcoaurp2bTotals({});
      setEcoaurp2bRegistered(false);
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setEcoaurp2bLoading(true);
    setEcoaurp2bError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-ecoaurp2b?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the ECOAURP2B summary.');
      setEcoaurp2bRows(result.rows || []);
      setEcoaurp2bTotals(result.totals || {});
      setEcoaurp2bRegistered(Boolean(result.supplierRegistered));
    } catch (requestError) {
      setEcoaurp2bRows([]);
      setEcoaurp2bTotals({});
      setEcoaurp2bRegistered(false);
      setEcoaurp2bError(requestError.message || 'Could not reach the server.');
    } finally {
      setEcoaurp2bLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'ecoaurp2b') loadEcoaurp2b(); }, [tab, loadEcoaurp2b]);

  useEffect(() => {
    if (tab !== 'ecoaurp2b') return undefined;
    const timer = setInterval(loadEcoaurp2b, 30000);
    const onFocus = () => loadEcoaurp2b();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadEcoaurp2b]);

  const ECOAURP2B_TITLE = 'Summary For Supplies U/s 9(5)-15A-URP2B';
  const ECOAURP2B_HEADERS = [
    'Recipient GSTIN/UIN', 'Recipient Name', 'Original Document Number', 'Original Document Date',
    'Revised Document Number', 'Revised Document Date', 'Value of supplies made', 'Document type',
    'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount',
  ];
  const ECOAURP2B_NUMERIC = [6, 9, 10];
  const ecoaurp2bCells = (row) => [
    row.recipientGstin, row.recipientName, row.originalDocumentNo, b2bSezDate(row.originalDocumentDate),
    row.revisedDocumentNo, b2bSezDate(row.revisedDocumentDate), amount(row.value), row.documentType,
    row.placeOfSupply, amount(row.rate), amount(row.taxableValue), row.cessAmount,
  ];

  function exportEcoaurp2b() {
    download('gst-summary-ecoaurp2b.xls', toXlsHtml(
      ECOAURP2B_TITLE,
      ECOAURP2B_HEADERS,
      ecoaurp2bRows.map(ecoaurp2bCells),
      ECOAURP2B_NUMERIC
    ), 'application/vnd.ms-excel');
  }

  /* ECOAURP2C tab: the ECOAB2C rows without supplier columns, shown only when
     the supplier (location / business) has no GSTIN.
     Data: /api/reports/gst-summary-ecoaurp2c. */
  const loadEcoaurp2c = useCallback(async () => {
    if (!business || !applied.fromDate || !applied.toDate) {
      setEcoaurp2cRows([]);
      setEcoaurp2cTotals({});
      setEcoaurp2cRegistered(false);
      return;
    }
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    setEcoaurp2cLoading(true);
    setEcoaurp2cError('');
    try {
      const response = await reportFetch(`/api/reports/gst-summary-ecoaurp2c?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the ECOAURP2C summary.');
      setEcoaurp2cRows(result.rows || []);
      setEcoaurp2cTotals(result.totals || {});
      setEcoaurp2cRegistered(Boolean(result.supplierRegistered));
    } catch (requestError) {
      setEcoaurp2cRows([]);
      setEcoaurp2cTotals({});
      setEcoaurp2cRegistered(false);
      setEcoaurp2cError(requestError.message || 'Could not reach the server.');
    } finally {
      setEcoaurp2cLoading(false);
    }
  }, [business, applied, finYear, isLocationLocked, location]);

  useEffect(() => { if (tab === 'ecoaurp2c') loadEcoaurp2c(); }, [tab, loadEcoaurp2c]);

  useEffect(() => {
    if (tab !== 'ecoaurp2c') return undefined;
    const timer = setInterval(loadEcoaurp2c, 30000);
    const onFocus = () => loadEcoaurp2c();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [tab, loadEcoaurp2c]);

  const ECOAURP2C_TITLE = 'Summary For Supplies U/s 9(5)-15A-URP2C';
  const ECOAURP2C_HEADERS = ['Financial Year', 'Original Month', 'Place Of Supply', 'Rate', 'Taxable Value', 'Cess Amount'];
  const ECOAURP2C_NUMERIC = [3, 4];
  const ecoaurp2cCells = (row) => [row.finYear, row.originalMonth, row.placeOfSupply,
    amount(row.rate), amount(row.taxableValue), row.cessAmount];

  function exportEcoaurp2c() {
    download('gst-summary-ecoaurp2c.xls', toXlsHtml(
      ECOAURP2C_TITLE,
      ECOAURP2C_HEADERS,
      ecoaurp2cRows.map(ecoaurp2cCells),
      ECOAURP2C_NUMERIC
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
      const response = await reportFetch(`/api/reports/gst-summary-b2cl?${params}`, { cache: 'no-store' });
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
      const response = await reportFetch(`/api/reports/gst-summary-b2cs?${params}`, { cache: 'no-store' });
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
      const response = await reportFetch(`/api/reports/gst-summary-cdnr?${params}`, { cache: 'no-store' });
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
      const response = await reportFetch(`/api/reports/gst-summary-cdnur?${params}`, { cache: 'no-store' });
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
      const response = await reportFetch(`/api/reports/gst-summary-exemp?${params}`, { cache: 'no-store' });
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
      const response = await reportFetch(`/api/reports/gst-summary-hsn?${params}`, { cache: 'no-store' });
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
      'Summary For HSN',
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
  const b2bSezJson = () => downloadJson('gst-summary-b2b-sez-de.json', B2B_SEZ_TITLE,
    B2B_SEZ_HEADERS, [4, 7, 10, 11], b2bSezRows.map(b2bSezCells));
  const b2baJson = () => downloadJson('gst-summary-b2ba.json', B2BA_TITLE,
    B2BA_HEADERS, B2BA_NUMERIC, b2baRows.map(b2baCells));
  const b2claJson = () => downloadJson('gst-summary-b2cla.json', B2CLA_TITLE,
    B2CLA_HEADERS, B2CLA_NUMERIC, b2claRows.map(b2claCells));
  const b2csaJson = () => downloadJson('gst-summary-b2csa.json', B2CSA_TITLE,
    B2CSA_HEADERS, B2CSA_NUMERIC, b2csaRows.map(b2csaCells));
  const cdnraJson = () => downloadJson('gst-summary-cdnra.json', CDNRA_TITLE,
    CDNRA_HEADERS, CDNRA_NUMERIC, cdnraRows.map(cdnraCells));
  const hsnB2bJson = () => downloadJson('gst-summary-hsn-b2b.json', HSN_B2B_TITLE,
    HSN_B2B_HEADERS, HSN_B2B_NUMERIC, hsnB2bRows.map(hsnB2bCells));
  const hsnB2cJson = () => downloadJson('gst-summary-hsn-b2c.json', HSN_B2C_TITLE,
    HSN_B2C_HEADERS, HSN_B2C_NUMERIC, hsnB2cRows.map(hsnB2cCells));
  const cdnuraJson = () => downloadJson('gst-summary-cdnura.json', CDNURA_TITLE,
    CDNURA_HEADERS, CDNURA_NUMERIC, cdnuraRows.map(cdnuraCells));
  const ecoJson = () => downloadJson('gst-summary-eco.json', ECO_TITLE,
    ECO_HEADERS, ECO_NUMERIC, ecoRows.map(ecoCells));
  const ecoaJson = () => downloadJson('gst-summary-ecoa.json', ECOA_TITLE,
    ECOA_HEADERS, ECOA_NUMERIC, ecoaRows.map(ecoaCells));
  const ecob2bJson = () => downloadJson('gst-summary-ecob2b.json', ECOB2B_TITLE,
    ECOB2B_HEADERS, ECOB2B_NUMERIC, ecob2bRows.map(ecob2bCells));
  const ecourp2bJson = () => downloadJson('gst-summary-ecourp2b.json', ECOURP2B_TITLE,
    ECOURP2B_HEADERS, ECOURP2B_NUMERIC, ecourp2bRows.map(ecourp2bCells));
  const ecob2cJson = () => downloadJson('gst-summary-ecob2c.json', ECOB2C_TITLE,
    ECOB2C_HEADERS, ECOB2C_NUMERIC, ecob2cRows.map(ecob2cCells));
  const ecoab2bJson = () => downloadJson('gst-summary-ecoab2b.json', ECOAB2B_TITLE,
    ECOAB2B_HEADERS, ECOAB2B_NUMERIC, ecoab2bRows.map(ecoab2bCells));
  const ecourp2cJson = () => downloadJson('gst-summary-ecourp2c.json', ECOURP2C_TITLE,
    ECOURP2C_HEADERS, ECOURP2C_NUMERIC, ecourp2cRows.map(ecourp2cCells));
  const ecoab2cJson = () => downloadJson('gst-summary-ecoab2c.json', ECOAB2C_TITLE,
    ECOAB2C_HEADERS, ECOAB2C_NUMERIC, ecoab2cRows.map(ecoab2cCells));
  const ecoaurp2bJson = () => downloadJson('gst-summary-ecoaurp2b.json', ECOAURP2B_TITLE,
    ECOAURP2B_HEADERS, ECOAURP2B_NUMERIC, ecoaurp2bRows.map(ecoaurp2bCells));
  const ecoaurp2cJson = () => downloadJson('gst-summary-ecoaurp2c.json', ECOAURP2C_TITLE,
    ECOAURP2C_HEADERS, ECOAURP2C_NUMERIC, ecoaurp2cRows.map(ecoaurp2cCells));
  const b2clJson = () => downloadJson('gst-summary-b2cl.json', 'Summary For B2CL',
    B2CL_HEADERS, B2CL_NUMERIC, b2clRows.map(b2clCells));
  const b2csJson = () => downloadJson('gst-summary-b2cs.json', 'Summary For B2CS',
    B2CS_HEADERS, B2CS_NUMERIC, b2csRows.map(b2csCells));
  const cdnrJson = () => downloadJson('gst-summary-cdnr.json', 'Summary For CDNR',
    CDNR_HEADERS, CDNR_NUMERIC, cdnrRows.map(cdnrCells));
  const cdnurJson = () => downloadJson('gst-summary-cdnur.json', 'Summary For CDNUR',
    CDNUR_HEADERS, CDNUR_NUMERIC, cdnurRows.map(cdnurCells));
  const exempJson = () => downloadJson('gst-summary-exemp.json', EXEMP_TITLE,
    EXEMP_HEADERS, EXEMP_NUMERIC, exempRows.map(exempCells));
  const hsnJson = () => downloadJson('gst-summary-hsn.json', 'Summary For HSN',
    HSN_HEADERS, HSN_NUMERIC, hsnRows.map(hsnCells));

  /* DOWNLOAD ALL EXCEL (user, 21-12-2026): one .xlsx with the 23 report tabs
     as 23 sheets, in the same order as the tab buttons. Each entry reuses the
     tab's own API, headers, numeric columns and cell mapper, so every sheet
     matches that tab's single Export to Excel. */
  const [allExporting, setAllExporting] = useState(false);
  /* EMAIL THE REPORT (user, 24-12-2026): type an address, pick Excel / JSON /
     Both, Send - the same files as Download All are mailed by the server. */
  const [emailTo, setEmailTo] = useState('');
  const [emailFormat, setEmailFormat] = useState('excel');
  const [emailSending, setEmailSending] = useState(false);
  const [emailMsg, setEmailMsg] = useState('');
  const ALL_SHEETS = [
    { sheet: 'docs', api: 'gst-summary-docs', title: 'Summary of documents issued during the tax period (13)',
      headers: DOCS_HEADERS, numeric: [3, 4],
      cells: (row) => [row.nature, row.fromNo, row.toNo, row.totalNumber, row.cancelled] },
    { sheet: 'b2b,sez,de', api: 'gst-summary-b2b', title: B2B_SEZ_TITLE, headers: B2B_SEZ_HEADERS, numeric: [4, 7, 10, 11], cells: b2bSezCells },
    { sheet: 'b2ba', api: 'gst-summary-b2ba', title: B2BA_TITLE, headers: B2BA_HEADERS, numeric: B2BA_NUMERIC, cells: b2baCells },
    { sheet: 'b2cl', api: 'gst-summary-b2cl', title: 'Summary For B2CL(5)', headers: B2CL_HEADERS, numeric: B2CL_NUMERIC, cells: b2clCells },
    { sheet: 'b2cla', api: 'gst-summary-b2cla', title: B2CLA_TITLE, headers: B2CLA_HEADERS, numeric: B2CLA_NUMERIC, cells: b2claCells },
    { sheet: 'b2cs', api: 'gst-summary-b2cs', title: 'Summary For B2CS(7)', headers: B2CS_HEADERS, numeric: B2CS_NUMERIC, cells: b2csCells },
    { sheet: 'b2csa', api: 'gst-summary-b2csa', title: B2CSA_TITLE, headers: B2CSA_HEADERS, numeric: B2CSA_NUMERIC, cells: b2csaCells },
    { sheet: 'cdnr', api: 'gst-summary-cdnr', title: 'Summary For CDNR(9B)', headers: CDNR_HEADERS, numeric: CDNR_NUMERIC, cells: cdnrCells },
    { sheet: 'cdnra', api: 'gst-summary-cdnra', title: CDNRA_TITLE, headers: CDNRA_HEADERS, numeric: CDNRA_NUMERIC, cells: cdnraCells },
    { sheet: 'cdnur', api: 'gst-summary-cdnur', title: 'Summary For CDNUR(9B)', headers: CDNUR_HEADERS, numeric: CDNUR_NUMERIC, cells: cdnurCells },
    { sheet: 'cdnura', api: 'gst-summary-cdnura', title: CDNURA_TITLE, headers: CDNURA_HEADERS, numeric: CDNURA_NUMERIC, cells: cdnuraCells },
    { sheet: 'hsn(b2b)', api: 'gst-summary-hsn-b2b', title: HSN_B2B_TITLE, headers: HSN_B2B_HEADERS, numeric: HSN_B2B_NUMERIC, cells: hsnB2bCells },
    { sheet: 'hsn(b2c)', api: 'gst-summary-hsn-b2c', title: HSN_B2C_TITLE, headers: HSN_B2C_HEADERS, numeric: HSN_B2C_NUMERIC, cells: hsnB2cCells },
    { sheet: 'eco', api: 'gst-summary-eco', title: ECO_TITLE, headers: ECO_HEADERS, numeric: ECO_NUMERIC, cells: ecoCells },
    { sheet: 'ecoa', api: 'gst-summary-ecoa', title: ECOA_TITLE, headers: ECOA_HEADERS, numeric: ECOA_NUMERIC, cells: ecoaCells },
    { sheet: 'ecob2b', api: 'gst-summary-ecob2b', title: ECOB2B_TITLE, headers: ECOB2B_HEADERS, numeric: ECOB2B_NUMERIC, cells: ecob2bCells },
    { sheet: 'ecourp2b', api: 'gst-summary-ecourp2b', title: ECOURP2B_TITLE, headers: ECOURP2B_HEADERS, numeric: ECOURP2B_NUMERIC, cells: ecourp2bCells },
    { sheet: 'ecob2c', api: 'gst-summary-ecob2c', title: ECOB2C_TITLE, headers: ECOB2C_HEADERS, numeric: ECOB2C_NUMERIC, cells: ecob2cCells },
    { sheet: 'ecoab2b', api: 'gst-summary-ecoab2b', title: ECOAB2B_TITLE, headers: ECOAB2B_HEADERS, numeric: ECOAB2B_NUMERIC, cells: ecoab2bCells },
    { sheet: 'ecourp2c', api: 'gst-summary-ecourp2c', title: ECOURP2C_TITLE, headers: ECOURP2C_HEADERS, numeric: ECOURP2C_NUMERIC, cells: ecourp2cCells },
    { sheet: 'ecoab2c', api: 'gst-summary-ecoab2c', title: ECOAB2C_TITLE, headers: ECOAB2C_HEADERS, numeric: ECOAB2C_NUMERIC, cells: ecoab2cCells },
    { sheet: 'ecoaurp2b', api: 'gst-summary-ecoaurp2b', title: ECOAURP2B_TITLE, headers: ECOAURP2B_HEADERS, numeric: ECOAURP2B_NUMERIC, cells: ecoaurp2bCells },
    { sheet: 'ecoaurp2c', api: 'gst-summary-ecoaurp2c', title: ECOAURP2C_TITLE, headers: ECOAURP2C_HEADERS, numeric: ECOAURP2C_NUMERIC, cells: ecoaurp2cCells },
  ];

  /* fetch all 23 reports with the applied filters; a failed report comes back
     with its error and no rows, so the others are still delivered */
  async function fetchAllReports() {
    const params = new URLSearchParams({
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
    });
    return Promise.all(ALL_SHEETS.map(async (entry) => {
      try {
        const response = await reportFetch(`/api/reports/${entry.api}?${params}`, { cache: 'no-store' });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Could not load this report.');
        return { entry, rows: result.rows || [], error: '' };
      } catch (requestError) {
        return { entry, rows: [], error: requestError.message || 'Could not reach the server.' };
      }
    }));
  }

  /* the tab's cells with numeric columns as real numbers (same rule as downloadJson) */
  function typedCells(entry, row) {
    return entry.cells(row).map((value, index) => {
      const isNumber = entry.numeric.includes(index) && value !== '' && value !== null && value !== undefined
        && Number.isFinite(Number(value));
      return isNumber ? Number(value) : (value ?? '');
    });
  }

  function canExportAll() {
    if (!business) { setError('Select a business in the top bar.'); return false; }
    if (!applied.fromDate || !applied.toDate) { setError('Date From and Date To are required.'); return false; }
    return true;
  }

  /* DOWNLOAD ALL JSON (user, 21-12-2026): one .json holding the 23 reports,
     each keyed by its sheet name, rows keyed by column name like the per-tab
     Download JSON */
  async function buildAllJson(results) {
      const reports = {};
      results.forEach(({ entry, rows, error: reportError }) => {
        const rowsOut = rows.map((row) => {
          const cells = typedCells(entry, row);
          return Object.fromEntries(entry.headers.map((header, index) => [header, cells[index] ?? '']));
        });
        reports[entry.sheet] = {
          report: entry.title,
          count: rowsOut.length,
          ...(reportError ? { error: reportError } : {}),
          rows: rowsOut,
        };
      });
      const payload = {
        fromDate: applied.fromDate,
        toDate: applied.toDate,
        generatedAt: new Date().toISOString(),
        reportCount: results.length,
        reports,
      };
      return {
        name: `GST-Summary-All_${applied.fromDate}_to_${applied.toDate}.json`,
        data: JSON.stringify(payload, null, 2),
        type: 'application/json',
      };
  }

  async function buildAllExcel(results) {
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();
      results.forEach(({ entry, rows, error: sheetError }) => {
        const data = rows.map((row) => typedCells(entry, row));
        const aoa = [[entry.title], entry.headers, ...data];
        if (sheetError) aoa.push([`Error: ${sheetError}`]);
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        ws['!cols'] = entry.headers.map((header) => ({ wch: Math.max(12, String(header).length + 2) }));
        XLSX.utils.book_append_sheet(wb, ws, entry.sheet);
      });
      return {
        name: `GST-Summary-All_${applied.fromDate}_to_${applied.toDate}.xlsx`,
        data: XLSX.write(wb, { type: 'array', bookType: 'xlsx' }),
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      };
  }

  async function exportAllJson() {
    if (!canExportAll()) return;
    setAllExporting(true);
    try {
      const file = await buildAllJson(await fetchAllReports());
      download(file.name, file.data, file.type);
    } catch (exportError) {
      setError(exportError.message || 'Could not create the JSON file.');
    } finally {
      setAllExporting(false);
    }
  }

  async function exportAllExcel() {
    if (!canExportAll()) return;
    setAllExporting(true);
    try {
      const file = await buildAllExcel(await fetchAllReports());
      download(file.name, file.data, file.type);
    } catch (exportError) {
      setError(exportError.message || 'Could not create the Excel file.');
    } finally {
      setAllExporting(false);
    }
  }

  async function sendEmail() {
    setEmailMsg('');
    if (!canExportAll()) return;
    const to = emailTo.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { setError('Enter a valid email address.'); return; }
    setError('');
    setEmailSending(true);
    try {
      const results = await fetchAllReports();
      const files = [];
      if (emailFormat !== 'json') files.push(await buildAllExcel(results));
      if (emailFormat !== 'excel') files.push(await buildAllJson(results));
      const form = new FormData();
      form.append('to', to);
      form.append('fromDate', applied.fromDate);
      form.append('toDate', applied.toDate);
      files.forEach((file) => form.append('files', new Blob([file.data], { type: file.type }), file.name));
      const res = await fetch('/api/reports/gst-summary/email', { method: 'POST', body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Could not send the email (${res.status}).`);
      setEmailMsg(`Sent to ${to}`);
    } catch (sendError) {
      setError(sendError.message || 'Could not send the email.');
    } finally {
      setEmailSending(false);
    }
  }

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
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={exportAllExcel} disabled={allExporting}
              title="Download all 23 reports in one Excel file, one sheet per report">
              <Icon name="file" size={14} /> {allExporting ? 'Downloading…' : 'Download All Excel'}
            </button>
            <button type="button" className="btn" onClick={exportAllJson} disabled={allExporting}
              title="Download all 23 reports in one JSON file">
              <Icon name="file" size={14} /> {allExporting ? 'Downloading…' : 'Download All JSON'}
            </button>
            <input type="email" className="f-input !w-[240px]" placeholder="Enter email address"
              value={emailTo} onChange={(e) => { setEmailTo(e.target.value); setEmailMsg(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') sendEmail(); }} />
            <select className="f-input !w-[110px]" value={emailFormat} onChange={(e) => setEmailFormat(e.target.value)}
              title="Which file to send">
              <option value="excel">Excel</option>
              <option value="json">JSON</option>
              <option value="both">Both</option>
            </select>
            <button type="button" className="btn btn-primary" onClick={sendEmail}
              disabled={allExporting || emailSending}
              title="Email the GST report for the searched dates to this address">
              <Icon name="mail" size={14} /> {emailSending ? 'Sending…' : 'Send Email'}
            </button>
            {emailMsg && <span className="self-center text-[12.5px] font-semibold text-green-600">{emailMsg}</span>}
          </div>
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
          <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-[1.1fr_1.1fr_1.1fr_1.1fr_auto]">
            {/* Company (22-12-2026): pick the company, then its location. A new
                company clears the location, since the old one belongs to the
                previous company. */}
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Company</span>
              <MultiSelect mode="single" options={isCompanyLocked ? (businesses || []) : [{ value: ALL_COMPANIES, label: 'All Companies' }, ...(businesses || [])]}
                disabled={isCompanyLocked}
                value={filterBusiness || ''}
                onChange={(value) => { if (!isCompanyLocked) setFilters((current) => ({ ...current, business: value || '', location: '' })); }}
                placeholder="Select Company" />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Business Location</span>
              {/* "All Locations" option (22-12-2026): picking it clears the
                  location, and an empty location already means every location. */}
              <MultiSelect mode="single" options={isLocationLocked ? locationOptions.options : [{ value: '', label: 'All Locations' }, ...locationOptions.options]}
                disabled={isLocationLocked || filterAllCompanies}
                value={isLocationLocked ? (location || locationOptions.options[0]?.value || '') : (filterAllCompanies ? '' : filters.location)}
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

      {/* GSTR-1 section tabs (UI, 21-12-2026): the same 23 tab buttons as
          before, grouped by section. Same toggle, same tooltips. Hidden for
          reference: B2B, EXEMP, HSN (they were commented out before too). */}
      <section className="card">
        <div className="card-head !py-2 !px-4">
          <span className="card-title text-[13px] uppercase tracking-wide"><Icon name="cols" size={16} /> GSTR-1 Sections</span>
          <span className="card-sub flex items-center gap-1.5 uppercase tracking-wide">
            {tab ? <>Showing: <b className="rounded-full bg-[#e6f6ee] px-2.5 py-0.5 text-[11px] text-[#0f9d57]">{TAB_LABELS[tab] || tab.toUpperCase()}</b></> : 'Select a section to open its report'}
          </span>
        </div>
        <div className="!px-4 !py-1">
          <div className="divide-y divide-line">
            {TAB_GROUPS.map((group) => (
              <div key={group.label} className="flex flex-col gap-1.5 py-1.5 sm:flex-row sm:items-center sm:gap-3">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-inkmuted sm:w-[190px] sm:shrink-0">
                  <Icon name={group.icon} size={15} /> {group.label}
                </div>
                <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  {group.tabs.map((entry) => {
                    const active = tab === entry.key;
                    return (
                      <button key={entry.key} type="button"
                        className={active
                          ? 'btn btn-primary h-[26px] rounded-full px-3 text-[11.5px]'
                          : 'btn h-[26px] rounded-full px-3 text-[11.5px] text-ink hover:border-[#22c56b] hover:text-[#0f9d57]'}
                        onClick={() => setTab((current) => (current === entry.key ? '' : entry.key))}
                        title={active ? 'Back to the GST summary' : entry.title}
                        aria-pressed={active}>
                        {entry.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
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
      ) : tab === 'b2bsez' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {B2B_SEZ_TITLE}</span>
            <span className="pill pill-blue">{b2bSezTotals.invoices || 0} invoices</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportB2bSez} disabled={!b2bSezRows.length || b2bSezLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={b2bSezJson} disabled={!b2bSezRows.length || b2bSezLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh B2B, SEZ, DE summary" onClick={loadB2bSez} disabled={b2bSezLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {b2bSezError && <div className="flash flash-err m-3">{b2bSezError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
            {[
              ['No. of Recipients', b2bSezTotals.recipients || 0],
              ['No. of Invoices', b2bSezTotals.invoices || 0],
              ['Total Invoice Value', amount(b2bSezTotals.invoiceValue)],
              ['Total Taxable Value', amount(b2bSezTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  {B2B_SEZ_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b2bSezLoading && !b2bSezRows.length ? (
                  <tr><td colSpan={B2B_SEZ_HEADERS.length} className="dt-empty">Loading B2B, SEZ, DE summary...</td></tr>
                ) : b2bSezRows.length ? b2bSezRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {b2bSezCells(row).map((cell, index) => (
                      <td key={B2B_SEZ_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${[4, 7, 10, 11].includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={B2B_SEZ_HEADERS.length} className="dt-empty">No registered-customer invoices found for the selected filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'b2ba' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {B2BA_TITLE}</span>
            <span className="pill pill-blue">{b2baTotals.invoices || 0} invoices</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportB2ba} disabled={!b2baRows.length || b2baLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={b2baJson} disabled={!b2baRows.length || b2baLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh B2BA summary" onClick={loadB2ba} disabled={b2baLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {b2baError && <div className="flash flash-err m-3">{b2baError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
            {[
              ['No. of Recipients', b2baTotals.recipients || 0],
              ['No. of Invoices', b2baTotals.invoices || 0],
              ['Total Invoice Value', amount(b2baTotals.invoiceValue)],
              ['Total Taxable Value', amount(b2baTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
                  <th colSpan={11} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
                </tr>
                <tr className="bg-[#f7f9fc]">
                  {B2BA_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2BA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b2baLoading && !b2baRows.length ? (
                  <tr><td colSpan={B2BA_HEADERS.length} className="dt-empty">Loading B2BA summary...</td></tr>
                ) : b2baRows.length ? b2baRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {b2baCells(row).map((cell, index) => (
                      <td key={B2BA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2BA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={B2BA_HEADERS.length} className="dt-empty">No amended registered-customer invoices for the selected dates.</td></tr>
                )}
              </tbody>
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
      ) : tab === 'b2cla' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {B2CLA_TITLE}</span>
            <span className="pill pill-blue">{b2claTotals.invoices || 0} invoices</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportB2cla} disabled={!b2claRows.length || b2claLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={b2claJson} disabled={!b2claRows.length || b2claLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh B2CLA summary" onClick={loadB2cla} disabled={b2claLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {b2claError && <div className="flash flash-err m-3">{b2claError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4">
            {[
              ['No. of Invoices', b2claTotals.invoices || 0],
              ['Total Inv Value', amount(b2claTotals.invoiceValue)],
              ['Total Taxable Value', amount(b2claTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  <th colSpan={3} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
                  <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
                </tr>
                <tr className="bg-[#f7f9fc]">
                  {B2CLA_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CLA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b2claLoading && !b2claRows.length ? (
                  <tr><td colSpan={B2CLA_HEADERS.length} className="dt-empty">Loading B2CLA summary...</td></tr>
                ) : b2claRows.length ? b2claRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {b2claCells(row).map((cell, index) => (
                      <td key={B2CLA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CLA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={B2CLA_HEADERS.length} className="dt-empty">No amended inter-state un-registered invoices above 1,00,000 for the selected dates.</td></tr>
                )}
              </tbody>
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
      ) : tab === 'b2csa' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {B2CSA_TITLE}</span>
            <span className="pill pill-blue">{b2csaTotals.bills || 0} bills</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportB2csa} disabled={!b2csaRows.length || b2csaLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={b2csaJson} disabled={!b2csaRows.length || b2csaLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh B2CSA summary" onClick={loadB2csa} disabled={b2csaLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {b2csaError && <div className="flash flash-err m-3">{b2csaError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px]">
            {[
              ['Total Taxable Value', amount(b2csaTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  <th colSpan={2} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
                  <th colSpan={7} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
                </tr>
                <tr className="bg-[#f7f9fc]">
                  {B2CSA_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${B2CSA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b2csaLoading && !b2csaRows.length ? (
                  <tr><td colSpan={B2CSA_HEADERS.length} className="dt-empty">Loading B2CSA summary...</td></tr>
                ) : b2csaRows.length ? b2csaRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {b2csaCells(row).map((cell, index) => (
                      <td key={B2CSA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${B2CSA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={B2CSA_HEADERS.length} className="dt-empty">No amended B2C small bills for the selected dates.</td></tr>
                )}
              </tbody>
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
      ) : tab === 'cdnra' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {CDNRA_TITLE}</span>
            <span className="pill pill-blue">{cdnraTotals.notes || 0} notes</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportCdnra} disabled={!cdnraRows.length || cdnraLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={cdnraJson} disabled={!cdnraRows.length || cdnraLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh CDNRA summary" onClick={loadCdnra} disabled={cdnraLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {cdnraError && <div className="flash flash-err m-3">{cdnraError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
            {[
              ['No. of Recipients', cdnraTotals.recipients || 0],
              ['No. of Notes/Vouchers', cdnraTotals.notes || 0],
              ['Total Note Value', amount(cdnraTotals.noteValue)],
              ['Total Taxable Value', amount(cdnraTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
                  <th colSpan={11} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
                </tr>
                <tr className="bg-[#f7f9fc]">
                  {CDNRA_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNRA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cdnraLoading && !cdnraRows.length ? (
                  <tr><td colSpan={CDNRA_HEADERS.length} className="dt-empty">Loading CDNRA summary...</td></tr>
                ) : cdnraRows.length ? cdnraRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {cdnraCells(row).map((cell, index) => (
                      <td key={CDNRA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNRA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={CDNRA_HEADERS.length} className="dt-empty">No amended registered-customer credit notes for the selected dates.</td></tr>
                )}
              </tbody>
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
                  <tr><td colSpan={CDNUR_HEADERS.length} className="dt-empty">No credit notes of un-registered customers on inter-state bills above 1,00,000 for the selected filters.</td></tr>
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
      ) : tab === 'cdnura' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {CDNURA_TITLE}</span>
            <span className="pill pill-blue">{cdnuraTotals.notes || 0} notes</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportCdnura} disabled={!cdnuraRows.length || cdnuraLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={cdnuraJson} disabled={!cdnuraRows.length || cdnuraLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh CDNURA summary" onClick={loadCdnura} disabled={cdnuraLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {cdnuraError && <div className="flash flash-err m-3">{cdnuraError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4">
            {[
              ['No. of Notes/Vouchers', cdnuraTotals.notes || 0],
              ['Total Note Value', amount(cdnuraTotals.noteValue)],
              ['Total Taxable Value', amount(cdnuraTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  <th colSpan={3} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
                  <th colSpan={9} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
                </tr>
                <tr className="bg-[#f7f9fc]">
                  {CDNURA_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${CDNURA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cdnuraLoading && !cdnuraRows.length ? (
                  <tr><td colSpan={CDNURA_HEADERS.length} className="dt-empty">Loading CDNURA summary...</td></tr>
                ) : cdnuraRows.length ? cdnuraRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {cdnuraCells(row).map((cell, index) => (
                      <td key={CDNURA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${CDNURA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={CDNURA_HEADERS.length} className="dt-empty">No amended credit notes of un-registered customers for the selected dates.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'eco' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {ECO_TITLE}</span>
            <span className="pill pill-blue">{ecoTotals.orders || 0} orders</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportEco} disabled={!ecoRows.length || ecoLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={ecoJson} disabled={!ecoRows.length || ecoLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh ECO summary" onClick={loadEco} disabled={ecoLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {ecoError && <div className="flash flash-err m-3">{ecoError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-6">
            {[
              ['No. of E-Commerce Operator', ecoTotals.operators || 0],
              ['Total Net Value of Supplies', amount(ecoTotals.netValue)],
              ['Total Integrated Tax', amount(ecoTotals.integratedTax)],
              ['Total Central Tax', amount(ecoTotals.centralTax)],
              ['Total State/UT Tax', amount(ecoTotals.stateTax)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#fbe3d3]">
                  {ECO_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECO_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ecoLoading && !ecoRows.length ? (
                  <tr><td colSpan={ECO_HEADERS.length} className="dt-empty">Loading ECO summary...</td></tr>
                ) : ecoRows.length ? ecoRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {ecoCells(row).map((cell, index) => (
                      <td key={ECO_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECO_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={ECO_HEADERS.length} className="dt-empty">No e-commerce website orders for the selected dates.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'ecoa' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {ECOA_TITLE}</span>
            <span className="pill pill-blue">{ecoaTotals.months || 0} months</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportEcoa} disabled={!ecoaRows.length || ecoaLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={ecoaJson} disabled={!ecoaRows.length || ecoaLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh ECOA summary" onClick={loadEcoa} disabled={ecoaLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {ecoaError && <div className="flash flash-err m-3">{ecoaError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-6">
            {[
              ['No. of E-Commerce Operator', ecoaTotals.operators || 0],
              ['Total Net Value of Supplies', amount(ecoaTotals.netValue)],
              ['Total Integrated Tax', amount(ecoaTotals.integratedTax)],
              ['Total Central Tax', amount(ecoaTotals.centralTax)],
              ['Total State/UT Tax', amount(ecoaTotals.stateTax)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  <th colSpan={3} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-left font-bold text-ink">Original details</th>
                  <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
                </tr>
                <tr className="bg-[#f7f9fc]">
                  {ECOA_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ecoaLoading && !ecoaRows.length ? (
                  <tr><td colSpan={ECOA_HEADERS.length} className="dt-empty">Loading ECOA summary...</td></tr>
                ) : ecoaRows.length ? ecoaRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {ecoaCells(row).map((cell, index) => (
                      <td key={ECOA_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOA_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={ECOA_HEADERS.length} className="dt-empty">No earlier-month e-commerce orders changed in the selected dates.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'ecob2b' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {ECOB2B_TITLE}</span>
            <span className="pill pill-blue">{ecob2bTotals.documents || 0} documents</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportEcob2b} disabled={!ecob2bRows.length || ecob2bLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={ecob2bJson} disabled={!ecob2bRows.length || ecob2bLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh ECOB2B summary" onClick={loadEcob2b} disabled={ecob2bLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {ecob2bError && <div className="flash flash-err m-3">{ecob2bError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
            {[
              ['No. of Recipients', ecob2bTotals.recipients || 0],
              ['No. of Documents', ecob2bTotals.documents || 0],
              ['Total value of supplies made', amount(ecob2bTotals.value)],
              ['Total Taxable Value', amount(ecob2bTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#fbe3d3]">
                  {ECOB2B_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ecob2bLoading && !ecob2bRows.length ? (
                  <tr><td colSpan={ECOB2B_HEADERS.length} className="dt-empty">Loading ECOB2B summary...</td></tr>
                ) : ecob2bRows.length ? ecob2bRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {ecob2bCells(row).map((cell, index) => (
                      <td key={ECOB2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={ECOB2B_HEADERS.length} className="dt-empty">No e-commerce website orders of customers with a valid GST number for the selected dates.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'ecourp2b' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {ECOURP2B_TITLE}</span>
            <span className="pill pill-blue">{ecourp2bTotals.documents || 0} documents</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportEcourp2b} disabled={!ecourp2bRows.length || ecourp2bLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={ecourp2bJson} disabled={!ecourp2bRows.length || ecourp2bLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh ECOURP2B summary" onClick={loadEcourp2b} disabled={ecourp2bLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {ecourp2bError && <div className="flash flash-err m-3">{ecourp2bError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
            {[
              ['No. of Recipients', ecourp2bTotals.recipients || 0],
              ['No. of Documents', ecourp2bTotals.documents || 0],
              ['Total value of supplies made', amount(ecourp2bTotals.value)],
              ['Total Taxable Value', amount(ecourp2bTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#fbe3d3]">
                  {ECOURP2B_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ecourp2bLoading && !ecourp2bRows.length ? (
                  <tr><td colSpan={ECOURP2B_HEADERS.length} className="dt-empty">Loading ECOURP2B summary...</td></tr>
                ) : ecourp2bRows.length ? ecourp2bRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {ecourp2bCells(row).map((cell, index) => (
                      <td key={ECOURP2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={ECOURP2B_HEADERS.length} className="dt-empty">
                    {ecourp2bRegistered
                      ? 'This supplier has a GSTIN, so its e-commerce orders to GST customers are shown on the ECOB2B tab.'
                      : 'No e-commerce website orders of customers with a valid GST number for the selected dates.'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'ecob2c' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {ECOB2C_TITLE}</span>
            <span className="pill pill-blue">{ecob2cTotals.orders || 0} orders</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportEcob2c} disabled={!ecob2cRows.length || ecob2cLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={ecob2cJson} disabled={!ecob2cRows.length || ecob2cLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh ECOB2C summary" onClick={loadEcob2c} disabled={ecob2cLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {ecob2cError && <div className="flash flash-err m-3">{ecob2cError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-3">
            {[
              ['No. of Supplier', ecob2cTotals.suppliers || 0],
              ['Total Taxable Value', amount(ecob2cTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#fbe3d3]">
                  {ECOB2C_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ecob2cLoading && !ecob2cRows.length ? (
                  <tr><td colSpan={ECOB2C_HEADERS.length} className="dt-empty">Loading ECOB2C summary...</td></tr>
                ) : ecob2cRows.length ? ecob2cRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {ecob2cCells(row).map((cell, index) => (
                      <td key={ECOB2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={ECOB2C_HEADERS.length} className="dt-empty">No e-commerce website orders of customers without a GST number for the selected dates.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'ecoab2b' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {ECOAB2B_TITLE}</span>
            <span className="pill pill-blue">{ecoab2bTotals.documents || 0} documents</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportEcoab2b} disabled={!ecoab2bRows.length || ecoab2bLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={ecoab2bJson} disabled={!ecoab2bRows.length || ecoab2bLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh ECOAB2B summary" onClick={loadEcoab2b} disabled={ecoab2bLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {ecoab2bError && <div className="flash flash-err m-3">{ecoab2bError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-6">
            {[
              ['No. of Supplier', ecoab2bTotals.suppliers || 0],
              ['No. of Recipients', ecoab2bTotals.recipients || 0],
              ['No. of Documents', ecoab2bTotals.documents || 0],
              ['Total value of supplies made', amount(ecoab2bTotals.value)],
              ['Total Taxable Value', amount(ecoab2bTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  <th colSpan={6} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
                  <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
                </tr>
                <tr className="bg-[#f7f9fc]">
                  {ECOAB2B_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ecoab2bLoading && !ecoab2bRows.length ? (
                  <tr><td colSpan={ECOAB2B_HEADERS.length} className="dt-empty">Loading ECOAB2B summary...</td></tr>
                ) : ecoab2bRows.length ? ecoab2bRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {ecoab2bCells(row).map((cell, index) => (
                      <td key={ECOAB2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAB2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={ECOAB2B_HEADERS.length} className="dt-empty">No earlier-month e-commerce orders of GST customers changed in the selected dates.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'ecourp2c' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {ECOURP2C_TITLE}</span>
            <span className="pill pill-blue">{ecourp2cTotals.orders || 0} orders</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportEcourp2c} disabled={!ecourp2cRows.length || ecourp2cLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={ecourp2cJson} disabled={!ecourp2cRows.length || ecourp2cLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh ECOURP2C summary" onClick={loadEcourp2c} disabled={ecourp2cLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {ecourp2cError && <div className="flash flash-err m-3">{ecourp2cError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px]">
            {[
              ['Total Taxable Value', amount(ecourp2cTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#fbe3d3]">
                  {ECOURP2C_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ecourp2cLoading && !ecourp2cRows.length ? (
                  <tr><td colSpan={ECOURP2C_HEADERS.length} className="dt-empty">Loading ECOURP2C summary...</td></tr>
                ) : ecourp2cRows.length ? ecourp2cRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {ecourp2cCells(row).map((cell, index) => (
                      <td key={ECOURP2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={ECOURP2C_HEADERS.length} className="dt-empty">
                    {ecourp2cRegistered
                      ? 'This supplier has a GSTIN, so its e-commerce orders to customers without GST are shown on the ECOB2C tab.'
                      : 'No e-commerce website orders of customers without a GST number for the selected dates.'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'ecoab2c' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {ECOAB2C_TITLE}</span>
            <span className="pill pill-blue">{ecoab2cTotals.months || 0} months</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportEcoab2c} disabled={!ecoab2cRows.length || ecoab2cLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={ecoab2cJson} disabled={!ecoab2cRows.length || ecoab2cLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh ECOAB2C summary" onClick={loadEcoab2c} disabled={ecoab2cLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {ecoab2cError && <div className="flash flash-err m-3">{ecoab2cError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-3 gap-px border-b border-line bg-line text-[12px]">
            {[
              ['No. of Supplier', ecoab2cTotals.suppliers || 0],
              ['Total Taxable Value', amount(ecoab2cTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
                  <th colSpan={4} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
                </tr>
                <tr className="bg-[#f7f9fc]">
                  {ECOAB2C_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ecoab2cLoading && !ecoab2cRows.length ? (
                  <tr><td colSpan={ECOAB2C_HEADERS.length} className="dt-empty">Loading ECOAB2C summary...</td></tr>
                ) : ecoab2cRows.length ? ecoab2cRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {ecoab2cCells(row).map((cell, index) => (
                      <td key={ECOAB2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAB2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={ECOAB2C_HEADERS.length} className="dt-empty">
                    No earlier-month e-commerce orders of customers without GST changed within the selected dates.
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'ecoaurp2b' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {ECOAURP2B_TITLE}</span>
            <span className="pill pill-blue">{ecoaurp2bTotals.documents || 0} documents</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportEcoaurp2b} disabled={!ecoaurp2bRows.length || ecoaurp2bLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={ecoaurp2bJson} disabled={!ecoaurp2bRows.length || ecoaurp2bLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh ECOAURP2B summary" onClick={loadEcoaurp2b} disabled={ecoaurp2bLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {ecoaurp2bError && <div className="flash flash-err m-3">{ecoaurp2bError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-5">
            {[
              ['No. of Recipients', ecoaurp2bTotals.recipients || 0],
              ['No. of Documents', ecoaurp2bTotals.documents || 0],
              ['Total value of supplies made', amount(ecoaurp2bTotals.value)],
              ['Total Taxable Value', amount(ecoaurp2bTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  <th colSpan={4} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
                  <th colSpan={8} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
                </tr>
                <tr className="bg-[#f7f9fc]">
                  {ECOAURP2B_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ecoaurp2bLoading && !ecoaurp2bRows.length ? (
                  <tr><td colSpan={ECOAURP2B_HEADERS.length} className="dt-empty">Loading ECOAURP2B summary...</td></tr>
                ) : ecoaurp2bRows.length ? ecoaurp2bRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {ecoaurp2bCells(row).map((cell, index) => (
                      <td key={ECOAURP2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAURP2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={ECOAURP2B_HEADERS.length} className="dt-empty">
                    {ecoaurp2bRegistered
                      ? 'This supplier has a GSTIN, so its amended e-commerce orders to GST customers are shown on the ECOAB2B tab.'
                      : 'No earlier-month e-commerce orders of GST customers changed within the selected dates.'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'ecoaurp2c' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {ECOAURP2C_TITLE}</span>
            <span className="pill pill-blue">{ecoaurp2cTotals.months || 0} months</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportEcoaurp2c} disabled={!ecoaurp2cRows.length || ecoaurp2cLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={ecoaurp2cJson} disabled={!ecoaurp2cRows.length || ecoaurp2cLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh ECOAURP2C summary" onClick={loadEcoaurp2c} disabled={ecoaurp2cLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {ecoaurp2cError && <div className="flash flash-err m-3">{ecoaurp2cError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px]">
            {[
              ['Total Taxable Value', amount(ecoaurp2cTotals.taxableValue)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  <th colSpan={2} className="border-b border-line bg-[#fbe3d3] px-2.5 py-1.5 text-center font-bold text-ink">Original details</th>
                  <th colSpan={4} className="border-b border-line bg-[#dbe5f5] px-2.5 py-1.5 text-center font-bold text-ink">Revised details</th>
                </tr>
                <tr className="bg-[#f7f9fc]">
                  {ECOAURP2C_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${ECOAURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ecoaurp2cLoading && !ecoaurp2cRows.length ? (
                  <tr><td colSpan={ECOAURP2C_HEADERS.length} className="dt-empty">Loading ECOAURP2C summary...</td></tr>
                ) : ecoaurp2cRows.length ? ecoaurp2cRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {ecoaurp2cCells(row).map((cell, index) => (
                      <td key={ECOAURP2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${ECOAURP2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={ECOAURP2C_HEADERS.length} className="dt-empty">
                    {ecoaurp2cRegistered
                      ? 'This supplier has a GSTIN, so its amended e-commerce orders to customers without GST are shown on the ECOAB2C tab.'
                      : 'No earlier-month e-commerce orders of customers without GST changed within the selected dates.'}
                  </td></tr>
                )}
              </tbody>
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
      ) : tab === 'hsnb2b' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {HSN_B2B_TITLE}</span>
            <span className="pill pill-blue">{hsnB2bRows.length} rows</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportHsnB2b} disabled={!hsnB2bRows.length || hsnB2bLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={hsnB2bJson} disabled={!hsnB2bRows.length || hsnB2bLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh HSN(B2B) summary" onClick={loadHsnB2b} disabled={hsnB2bLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {hsnB2bError && <div className="flash flash-err m-3">{hsnB2bError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4 lg:grid-cols-7">
            {[
              ['No. of HSN', hsnB2bTotals.hsnCount || 0],
              ['Total Value', amount(hsnB2bTotals.totalValue)],
              ['Total Taxable Value', amount(hsnB2bTotals.taxableValue)],
              ['Total Integrated Tax', amount(hsnB2bTotals.integratedTax)],
              ['Total Central Tax', amount(hsnB2bTotals.centralTax)],
              ['Total State/UT Tax', amount(hsnB2bTotals.stateTax)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  {HSN_B2B_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${HSN_B2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {hsnB2bLoading && !hsnB2bRows.length ? (
                  <tr><td colSpan={HSN_B2B_HEADERS.length} className="dt-empty">Loading HSN(B2B) summary...</td></tr>
                ) : hsnB2bRows.length ? hsnB2bRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {hsnB2bCells(row).map((cell, index) => (
                      <td key={HSN_B2B_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${HSN_B2B_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={HSN_B2B_HEADERS.length} className="dt-empty">No bills of registered customers with a GST number for the selected dates.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'hsnb2c' ? (
        <section className="card mt-3 overflow-hidden">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> {HSN_B2C_TITLE}</span>
            <span className="pill pill-blue">{hsnB2cRows.length} rows</span>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={exportHsnB2c} disabled={!hsnB2cRows.length || hsnB2cLoading}>
              <Icon name="file" size={14} /> Export to Excel
            </button>
            <button type="button" className="btn" onClick={hsnB2cJson} disabled={!hsnB2cRows.length || hsnB2cLoading}>
              <Icon name="file" size={14} /> Download JSON
            </button>
            <button type="button" className="btn" aria-label="Refresh HSN(B2C) summary" onClick={loadHsnB2c} disabled={hsnB2cLoading}>
              <Icon name="refresh" size={14} />
            </button>
          </div>
          {hsnB2cError && <div className="flash flash-err m-3">{hsnB2cError}</div>}
          {/* summary row on top, as in the sheet */}
          <div className="grid grid-cols-2 gap-px border-b border-line bg-line text-[12px] sm:grid-cols-4 lg:grid-cols-7">
            {[
              ['No. of HSN', hsnB2cTotals.hsnCount || 0],
              ['Total Value', amount(hsnB2cTotals.totalValue)],
              ['Total Taxable Value', amount(hsnB2cTotals.taxableValue)],
              ['Total Integrated Tax', amount(hsnB2cTotals.integratedTax)],
              ['Total Central Tax', amount(hsnB2cTotals.centralTax)],
              ['Total State/UT Tax', amount(hsnB2cTotals.stateTax)],
              ['Total Cess', amount(0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white px-3 py-2">
                <div className="font-semibold uppercase text-inkmuted">{label}</div>
                <div className="text-[14px] font-bold text-ink">{value}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#f7f9fc]">
                  {HSN_B2C_HEADERS.map((label, index) => (
                    <th key={label} className={`whitespace-nowrap border-b border-line px-2.5 py-2 font-semibold uppercase text-ink ${HSN_B2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {hsnB2cLoading && !hsnB2cRows.length ? (
                  <tr><td colSpan={HSN_B2C_HEADERS.length} className="dt-empty">Loading HSN(B2C) summary...</td></tr>
                ) : hsnB2cRows.length ? hsnB2cRows.map((row, rowIndex) => (
                  <tr key={row._id} className={rowIndex % 2 ? 'bg-[#eef3fb]' : 'bg-white'}>
                    {hsnB2cCells(row).map((cell, index) => (
                      <td key={HSN_B2C_HEADERS[index]} className={`whitespace-nowrap border-b border-line px-2.5 py-2 text-inkmuted ${HSN_B2C_NUMERIC.includes(index) ? 'text-right' : 'text-left'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                )) : (
                  <tr><td colSpan={HSN_B2C_HEADERS.length} className="dt-empty">No walk-in / un-registered bills for the selected dates.</td></tr>
                )}
              </tbody>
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


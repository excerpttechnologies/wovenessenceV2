
// 'use client';
// import { useEffect, useState } from 'react';
// import Icon from '@/components/Icon';
// import MultiSelect from '@/components/MultiSelect';
// import { useOptions } from '@/components/useOptions';
// import { useScope } from '@/components/ScopeContext';

// /* Sales Person Incentive -> "Incentive Sales Report" tab (user, 26-12-2026).
//    Which sales person sold incentive items and the incentive they earned
//    (returns deducted). API: /api/sales-incentive/report (read-only). */

// const ALL_COMPANIES = '__all__';

// function ymd(date) {
//   const y = date.getFullYear();
//   const m = String(date.getMonth() + 1).padStart(2, '0');
//   const d = String(date.getDate()).padStart(2, '0');
//   return `${y}-${m}-${d}`;
// }

// function initialFilters() {
//   const today = new Date();
//   return {
//     businessId: '',
//     locationId: '',
//     fromDate: ymd(new Date(today.getFullYear(), today.getMonth(), 1)),
//     toDate: ymd(today),
//     salesPerson: '',
//   };
// }

// const money = (v) => Number(v || 0).toFixed(2);

// export default function IncentiveReport() {
//   const { business, businesses } = useScope();
//   const [filters, setFilters] = useState(initialFilters);
//   const [data, setData] = useState(null);
//   const [appliedAll, setAppliedAll] = useState(false);
//   const [loading, setLoading] = useState(false);
//   const [error, setError] = useState('');
//   const allCompanies = filters.businessId === ALL_COMPANIES;
//   const locationOptions = useOptions('companylocations', '', Boolean(filters.businessId) && !allCompanies, { business: allCompanies ? '' : (filters.businessId || '') });
//   const personOptions = useOptions('salesperson', '', Boolean(filters.businessId) && !allCompanies, { business: allCompanies ? '' : (filters.businessId || '') });

//   useEffect(() => {
//     if (business) setFilters((c) => (c.businessId ? c : { ...c, businessId: business }));
//   }, [business]);

//   const set = (key) => (e) => setFilters((c) => ({ ...c, [key]: e.target.value }));

//   async function search(e) {
//     e?.preventDefault();
//     setError('');
//     if (!filters.businessId) { setError('Select a company.'); return; }
//     if (!filters.fromDate || !filters.toDate) { setError('Select Date From and Date To.'); return; }
//     if (filters.fromDate > filters.toDate) { setError('Date From must not be after Date To.'); return; }
//     setLoading(true);
//     try {
//       const sp = new URLSearchParams({
//         business: allCompanies ? 'all' : filters.businessId,
//         location: allCompanies ? '' : (filters.locationId || ''),
//         fromDate: filters.fromDate,
//         toDate: filters.toDate,
//         salesPerson: allCompanies ? '' : (filters.salesPerson || ''),
//       });
//       const res = await fetch(`/api/sales-incentive/report?${sp}`, { cache: 'no-store' });
//       const body = await res.json().catch(() => ({}));
//       if (!res.ok) throw new Error(body.error || `Could not load the report (server error ${res.status}).`);
//       setData(body);
//       setAppliedAll(allCompanies);
//     } catch (err) {
//       setData(null);
//       setError(err.message || 'Could not reach the server.');
//     } finally {
//       setLoading(false);
//     }
//   }

//   async function downloadExcel() {
//     if (!data) return;
//     const XLSX = await import('xlsx');
//     const wb = XLSX.utils.book_new();
//     const summary = data.summary.map((r) => ({
//       'Sales Person': r.salesPerson,
//       Bills: r.bills,
//       Qty: r.qty,
//       'Sale Value': r.saleValue,
//       Incentive: r.incentive,
//       'Returned (deducted)': r.returned,
//       'Net Incentive': r.netIncentive,
//     }));
//     summary.push({
//       'Sales Person': 'TOTAL',
//       Bills: data.totals.bills,
//       Qty: data.totals.qty,
//       'Sale Value': data.totals.saleValue,
//       Incentive: data.totals.incentive,
//       'Returned (deducted)': data.totals.returned,
//       'Net Incentive': data.totals.netIncentive,
//     });
//     const details = data.rows.map((r) => ({
//       Type: r.kind,
//       Date: r.date,
//       'Bill No': r.billNo,
//       ...(appliedAll ? { Company: r.company } : {}),
//       Location: r.location,
//       'Sales Person': r.salesPerson,
//       Barcode: r.barcodeNo,
//       Item: r.itemName,
//       Qty: r.qty,
//       'Net Amount': r.netAmount,
//       Rate: r.rate,
//       Incentive: r.incentive,
//     }));
//     XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), 'Summary');
//     XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(details), 'Details');
//     XLSX.writeFile(wb, `Sales-Person-Incentive_${filters.fromDate}_to_${filters.toDate}.xlsx`);
//   }

//   return (
//     <>
//       <section className="card">
//         <div className="card-head"><span className="card-title">Incentive Sales Report</span></div>
//         <form className="card-body" onSubmit={search}>
//           <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-3 xl:grid-cols-6">
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Company <span className="text-red-500">*</span></span>
//               <MultiSelect mode="single" options={[{ value: ALL_COMPANIES, label: 'All Companies' }, ...(businesses || [])]} value={filters.businessId || ''}
//                 onChange={(value) => setFilters((c) => ({ ...c, businessId: value || '', locationId: '', salesPerson: '' }))}
//                 placeholder="Select Company" />
//             </label>
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Location</span>
//               <MultiSelect mode="single" options={[{ value: '', label: 'All Locations' }, ...locationOptions.options]}
//                 value={allCompanies ? '' : filters.locationId} disabled={!filters.businessId || allCompanies}
//                 onChange={(value) => setFilters((c) => ({ ...c, locationId: value || '' }))}
//                 placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
//             </label>
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Date From <span className="text-red-500">*</span></span>
//               <input type="date" className="f-input" value={filters.fromDate} onChange={set('fromDate')} />
//             </label>
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Date To <span className="text-red-500">*</span></span>
//               <input type="date" className="f-input" value={filters.toDate} onChange={set('toDate')} />
//             </label>
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Sales Person</span>
//               <MultiSelect mode="single"
//                 options={[{ value: '', label: 'All Sales Persons' }, ...personOptions.options, { value: 'none', label: 'No Sales Person' }]}
//                 value={allCompanies ? '' : filters.salesPerson} disabled={!filters.businessId || allCompanies}
//                 onChange={(value) => setFilters((c) => ({ ...c, salesPerson: value || '' }))}
//                 placeholder="All Sales Persons" loading={personOptions.loading} error={personOptions.error} />
//             </label>
//             <div className="flex items-center gap-2">
//               <button type="submit" className="btn btn-primary" disabled={loading}>
//                 <Icon name="search" size={14} /> {loading ? 'Loading...' : 'Search'}
//               </button>
//               {data && (
//                 <button type="button" className="btn" onClick={downloadExcel}>
//                   <Icon name="download" size={14} /> Excel
//                 </button>
//               )}
//             </div>
//           </div>
//         </form>
//       </section>

//       {error && <div className="mt-3 text-[13px] text-red-600">{error}</div>}

//       {data && (
//         <>
//           <section className="card mt-3">
//             <div className="card-head"><span className="card-title">Sales Person Wise Incentive</span></div>
//             <div className="card-body overflow-x-auto">
//               {data.summary.length === 0 ? (
//                 <div className="py-6 text-center text-[13px] text-inkmuted">No incentive items were sold in this period.</div>
//               ) : (
//                 <table className="w-full text-[12.5px]">
//                   <thead>
//                     <tr className="border-b border-line text-left text-inkmuted">
//                       <th className="px-2 py-2">Sales Person</th>
//                       <th className="px-2 py-2 text-right">Bills</th>
//                       <th className="px-2 py-2 text-right">Qty</th>
//                       <th className="px-2 py-2 text-right">Sale Value</th>
//                       <th className="px-2 py-2 text-right">Incentive</th>
//                       <th className="px-2 py-2 text-right">Returned</th>
//                       <th className="px-2 py-2 text-right">Net Incentive</th>
//                     </tr>
//                   </thead>
//                   <tbody>
//                     {data.summary.map((r) => (
//                       <tr key={r.personKey || 'none'} className="border-b border-line">
//                         <td className="px-2 py-1.5 font-medium text-ink">{r.salesPerson}</td>
//                         <td className="px-2 py-1.5 text-right">{r.bills}</td>
//                         <td className="px-2 py-1.5 text-right">{r.qty}</td>
//                         <td className="px-2 py-1.5 text-right">{money(r.saleValue)}</td>
//                         <td className="px-2 py-1.5 text-right">{money(r.incentive)}</td>
//                         <td className="px-2 py-1.5 text-right text-red-600">{r.returned ? `-${money(r.returned)}` : '0.00'}</td>
//                         <td className="px-2 py-1.5 text-right font-semibold text-green-700">{money(r.netIncentive)}</td>
//                       </tr>
//                     ))}
//                     <tr className="font-semibold text-ink">
//                       <td className="px-2 py-2">Total</td>
//                       <td className="px-2 py-2 text-right">{data.totals.bills}</td>
//                       <td className="px-2 py-2 text-right">{data.totals.qty}</td>
//                       <td className="px-2 py-2 text-right">{money(data.totals.saleValue)}</td>
//                       <td className="px-2 py-2 text-right">{money(data.totals.incentive)}</td>
//                       <td className="px-2 py-2 text-right text-red-600">{data.totals.returned ? `-${money(data.totals.returned)}` : '0.00'}</td>
//                       <td className="px-2 py-2 text-right text-green-700">{money(data.totals.netIncentive)}</td>
//                     </tr>
//                   </tbody>
//                 </table>
//               )}
//             </div>
//           </section>

//           {data.rows.length > 0 && (
//             <section className="card mt-3">
//               <div className="card-head"><span className="card-title">Details ({data.rows.length})</span></div>
//               <div className="card-body overflow-x-auto">
//                 <table className="w-full text-[12.5px]">
//                   <thead>
//                     <tr className="border-b border-line text-left align-bottom text-inkmuted">
//                       <th className="px-2 py-2">Type</th>
//                       <th className="px-2 py-2 whitespace-nowrap">Date</th>
//                       <th className="px-2 py-2 whitespace-nowrap">Bill No</th>
//                       {appliedAll && <th className="px-2 py-2 min-w-[180px]">Company</th>}
//                       <th className="px-2 py-2 min-w-[160px]">Location</th>
//                       <th className="px-2 py-2 min-w-[120px]">Sales Person</th>
//                       <th className="px-2 py-2 whitespace-nowrap">Barcode</th>
//                       <th className="px-2 py-2 min-w-[220px]">Item</th>
//                       <th className="whitespace-nowrap px-2 py-2 text-right">Qty</th>
//                       <th className="whitespace-nowrap px-2 py-2 text-right">Net Amount</th>
//                       <th className="whitespace-nowrap px-2 py-2 text-right">Rate</th>
//                       <th className="whitespace-nowrap px-2 py-2 text-right">Incentive</th>
//                     </tr>
//                   </thead>
//                   <tbody>
//                     {data.rows.map((r, i) => (
//                       <tr key={`${r.billNo}-${r.barcodeNo}-${i}`} className={'border-b border-line align-top ' + (r.kind === 'Return' ? 'text-red-600' : '')}>
//                         <td className="px-2 py-1.5">{r.kind}</td>
//                         <td className="whitespace-nowrap px-2 py-1.5">{r.date}</td>
//                         <td className="whitespace-nowrap px-2 py-1.5">{r.billNo || '-'}</td>
//                         {appliedAll && <td className="px-2 py-1.5">{r.company || '-'}</td>}
//                         <td className="px-2 py-1.5">{r.location || '-'}</td>
//                         <td className="px-2 py-1.5">{r.salesPerson}</td>
//                         <td className="whitespace-nowrap px-2 py-1.5">{r.barcodeNo || '-'}</td>
//                         <td className="px-2 py-1.5">{r.itemName || '-'}</td>
//                         <td className="whitespace-nowrap px-2 py-1.5 text-right">{r.qty}</td>
//                         <td className="whitespace-nowrap px-2 py-1.5 text-right">{money(r.netAmount)}</td>
//                         <td className="whitespace-nowrap px-2 py-1.5 text-right">{r.rate}</td>
//                         <td className="whitespace-nowrap px-2 py-1.5 text-right font-semibold">{money(r.incentive)}</td>
//                       </tr>
//                     ))}
//                   </tbody>
//                 </table>
//               </div>
//             </section>
//           )}
//         </>
//       )}
//     </>
//   );
// }

'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import MultiSelect from '@/components/MultiSelect';
import { useOptions } from '@/components/useOptions';
import { useScope } from '@/components/ScopeContext';
import { istDateString } from '@/lib/stockAge';

/* Sales Person Incentive -> "Incentive Sales Report" tab (user, 26-12-2026).
   Which sales person sold incentive items and the incentive they earned
   (returns deducted). API: /api/sales-incentive/report (read-only). */

const ALL_COMPANIES = '__all__';

function initialFilters() {
  const today = istDateString(new Date());
  return {
    businessId: '',
    locationId: '',
    fromDate: `${today.slice(0, 7)}-01`,
    toDate: today,
    salesPerson: '',
  };
}

const money = (v) => Number(v || 0).toFixed(2);
const issues = {
  'missing-stock-date': 'Missing original stock ageing date',
  'invalid-stock-date': 'Invalid stock ageing date',
  'invalid-sale-date': 'Invalid sale date',
  'stock-date-after-sale': 'Stock ageing date is later than the sale',
  'unresolved-legacy-incentive': 'Historical incentive could not be verified',
};
const summaryColumns = [
  ['Sales Person', 'salesPerson'], ['Bills', 'bills'], ['Qty', 'qty'], ['Sale Value', 'saleValue'],
  ['Incentive', 'incentive'], ['Returned (deducted)', 'returned'], ['Net Incentive', 'netIncentive'],
];
const detailColumns = [
  ['Type', 'kind'], ['Transaction Date', 'date'], ['Document No', 'billNo'], ['Invoice No', 'originalBillNo'],
  ['Invoice Date', 'saleDate'], ['Company', 'company'], ['Location', 'location'], ['Sales Person', 'salesPerson'],
  ['Barcode', 'barcodeNo'], ['Print Description', 'itemName'], ['Original Stock Ageing Date', 'stockDate'],
  ['Stock Age at Sale', 'stockAge'], ['Applied Slab', 'slab'], ['Qty', 'qty'], ['Net Amount', 'netAmount'],
  ['Eligible Sales Amount', 'taxableAmount'], ['Applied Rate', 'rate'], ['Incentive Amount', 'incentive'], ['Status', 'issue'],
];
const monetary = new Set(['netAmount', 'taxableAmount', 'incentive', 'saleValue', 'returned', 'netIncentive']);

function reportValue(row, key) {
  if (key === 'issue') return issues[row.issue] || '';
  if (key === 'slab') return row.slab ? `${row.slab.minAge}–${row.slab.maxAge ?? 'No maximum'}` : '';
  return row[key] ?? '';
}

function reportCell(row, key) {
  const value = reportValue(row, key);
  return value === '' ? '—' : monetary.has(key) ? money(value) : value;
}

function pdfTable(columns, rows) {
  const table = document.createElement('table');
  table.style.cssText = 'width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:14px';
  const head = table.createTHead().insertRow();
  for (const [label] of columns) {
    const cell = document.createElement('th');
    cell.textContent = label;
    cell.style.cssText = 'padding:4px;background:#e8f3ee;border:1px solid #d6ded9;text-align:left;overflow-wrap:anywhere';
    head.appendChild(cell);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const [, key] of columns) {
      const cell = tr.insertCell();
      cell.textContent = reportCell(row, key);
      cell.style.cssText = 'padding:4px;border:1px solid #d6ded9;vertical-align:top;overflow-wrap:anywhere';
    }
  }
  return table;
}

export default function IncentiveReport() {
  const { business, businesses } = useScope();
  const [filters, setFilters] = useState(initialFilters);
  const [data, setData] = useState(null);
  const [appliedDates, setAppliedDates] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const allCompanies = filters.businessId === ALL_COMPANIES;
  const locationOptions = useOptions('companylocations', '', Boolean(filters.businessId) && !allCompanies, { business: allCompanies ? '' : (filters.businessId || '') });
  const personOptions = useOptions('salesperson', '', Boolean(filters.businessId) && !allCompanies, { business: allCompanies ? '' : (filters.businessId || '') });

  useEffect(() => {
    if (business) setFilters((c) => (c.businessId ? c : { ...c, businessId: business }));
  }, [business]);

  const set = (key) => (e) => setFilters((c) => ({ ...c, [key]: e.target.value }));

  async function search(e) {
    e?.preventDefault();
    setError('');
    if (!filters.businessId) { setError('Select a company.'); return; }
    if (!filters.fromDate || !filters.toDate) { setError('Select Date From and Date To.'); return; }
    if (filters.fromDate > filters.toDate) { setError('Date From must not be after Date To.'); return; }
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        business: allCompanies ? 'all' : filters.businessId,
        location: allCompanies ? '' : (filters.locationId || ''),
        fromDate: filters.fromDate,
        toDate: filters.toDate,
        salesPerson: allCompanies ? '' : (filters.salesPerson || ''),
      });
      const res = await fetch(`/api/sales-incentive/report?${sp}`, { cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Could not load the report (server error ${res.status}).`);
      setData(body);
      setAppliedDates([filters.fromDate, filters.toDate]);
    } catch (err) {
      setData(null);
      setError(err.message || 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  }

  async function downloadExcel() {
    if (!data) return;
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const sheet = (columns, rows) => XLSX.utils.aoa_to_sheet([
      columns.map(([label]) => label), ...rows.map((row) => columns.map(([, key]) => reportValue(row, key))),
    ]);
    XLSX.utils.book_append_sheet(wb, sheet(summaryColumns, [...data.summary, { ...data.totals, salesPerson: 'TOTAL' }]), 'Summary');
    XLSX.utils.book_append_sheet(wb, sheet(detailColumns, data.rows), 'Details');
    XLSX.writeFile(wb, `Sales-Person-Incentive_${appliedDates.join('_to_')}.xlsx`);
  }

  async function downloadPdf() {
    if (!data) return;
    setError('');
    try {
      const { default: html2pdf } = await import('html2pdf.js');
      const options = { margin: 8, html2canvas: { scale: 1.3 }, jsPDF: { format: 'a3', orientation: 'landscape' } };
      const page = (title, columns, rows) => {
        const element = document.createElement('div');
        element.style.cssText = 'width:1527px;padding:8px;font:11px Arial;color:#17221e;background:#fff';
        const heading = document.createElement('h2');
        heading.textContent = `${title} (${appliedDates.join(' to ')})`;
        heading.style.cssText = 'font-size:16px;margin-bottom:8px';
        element.append(heading, pdfTable(columns, rows));
        return element;
      };
      const summary = [...data.summary, { ...data.totals, salesPerson: 'TOTAL' }];
      const groups = [
        { title: 'Sales Person Incentive Summary', columns: summaryColumns, rows: summary },
        { title: 'Sales Person Incentive Details', columns: detailColumns, rows: data.rows },
      ];
      let pdf;
      for (const group of groups) {
        for (let start = 0; start < group.rows.length; start += 25) {
          const element = page(group.title, group.columns, group.rows.slice(start, start + 25));
          const canvas = await html2pdf().set(options).from(element).toCanvas().get('canvas');
          if (!pdf) pdf = await html2pdf().set(options).from(canvas).toPdf().get('pdf');
          else {
            pdf.addPage();
            const width = pdf.internal.pageSize.getWidth() - 16;
            const height = pdf.internal.pageSize.getHeight() - 16;
            const scale = Math.min(width / canvas.width, height / canvas.height);
            pdf.addImage(canvas, 'PNG', 8, 8, canvas.width * scale, canvas.height * scale);
          }
        }
      }
      pdf.save(`Sales-Person-Incentive_${appliedDates.join('_to_')}.pdf`);
    } catch (error) {
      setError(error.message || 'Could not export the incentive report to PDF.');
    }
  }

  return (
    <>
      <section className="card">
        <div className="card-head"><span className="card-title">Incentive Sales Report</span></div>
        <form className="card-body" onSubmit={search}>
          <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-3 xl:grid-cols-6">
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Company <span className="text-red-500">*</span></span>
              <MultiSelect mode="single" options={[{ value: ALL_COMPANIES, label: 'All Companies' }, ...(businesses || [])]} value={filters.businessId || ''}
                onChange={(value) => setFilters((c) => ({ ...c, businessId: value || '', locationId: '', salesPerson: '' }))}
                placeholder="Select Company" />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Location</span>
              <MultiSelect mode="single" options={[{ value: '', label: 'All Locations' }, ...locationOptions.options]}
                value={allCompanies ? '' : filters.locationId} disabled={!filters.businessId || allCompanies}
                onChange={(value) => setFilters((c) => ({ ...c, locationId: value || '' }))}
                placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Date From <span className="text-red-500">*</span></span>
              <input type="date" className="f-input" value={filters.fromDate} onChange={set('fromDate')} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Date To <span className="text-red-500">*</span></span>
              <input type="date" className="f-input" value={filters.toDate} onChange={set('toDate')} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Sales Person</span>
              <MultiSelect mode="single"
                options={[{ value: '', label: 'All Sales Persons' }, ...personOptions.options, { value: 'none', label: 'No Sales Person' }]}
                value={allCompanies ? '' : filters.salesPerson} disabled={!filters.businessId || allCompanies}
                onChange={(value) => setFilters((c) => ({ ...c, salesPerson: value || '' }))}
                placeholder="All Sales Persons" loading={personOptions.loading} error={personOptions.error} />
            </label>
            <div className="flex items-center gap-2">
              <button type="submit" className="btn btn-primary" disabled={loading}>
                <Icon name="search" size={14} /> {loading ? 'Loading...' : 'Search'}
              </button>
              {data && (
                <>
                  <button type="button" className="btn" onClick={downloadExcel}><Icon name="download" size={14} /> Excel</button>
                  <button type="button" className="btn" onClick={downloadPdf}><Icon name="download" size={14} /> PDF</button>
                </>
              )}
            </div>
          </div>
        </form>
      </section>

      {error && <div className="mt-3 text-[13px] text-red-600">{error}</div>}

      {data && (
        <>
          <section className="card mt-3">
            <div className="card-head"><span className="card-title">Sales Person Wise Incentive</span></div>
            <div className="card-body overflow-x-auto">
              {data.summary.length === 0 ? (
                <div className="py-6 text-center text-[13px] text-inkmuted">No incentive items were sold in this period.</div>
              ) : (
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="border-b border-line text-left text-inkmuted">
                      <th className="px-2 py-2">Sales Person</th>
                      <th className="px-2 py-2 text-right">Bills</th>
                      <th className="px-2 py-2 text-right">Qty</th>
                      <th className="px-2 py-2 text-right">Sale Value</th>
                      <th className="px-2 py-2 text-right">Incentive</th>
                      <th className="px-2 py-2 text-right">Returned</th>
                      <th className="px-2 py-2 text-right">Net Incentive</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.summary.map((r) => (
                      <tr key={r.personKey || 'none'} className="border-b border-line">
                        <td className="px-2 py-1.5 font-medium text-ink">{r.salesPerson}</td>
                        <td className="px-2 py-1.5 text-right">{r.bills}</td>
                        <td className="px-2 py-1.5 text-right">{r.qty}</td>
                        <td className="px-2 py-1.5 text-right">{money(r.saleValue)}</td>
                        <td className="px-2 py-1.5 text-right">{money(r.incentive)}</td>
                        <td className="px-2 py-1.5 text-right text-red-600">{r.returned ? `-${money(r.returned)}` : '0.00'}</td>
                        <td className="px-2 py-1.5 text-right font-semibold text-green-700">{money(r.netIncentive)}</td>
                      </tr>
                    ))}
                    <tr className="font-semibold text-ink">
                      <td className="px-2 py-2">Total</td>
                      <td className="px-2 py-2 text-right">{data.totals.bills}</td>
                      <td className="px-2 py-2 text-right">{data.totals.qty}</td>
                      <td className="px-2 py-2 text-right">{money(data.totals.saleValue)}</td>
                      <td className="px-2 py-2 text-right">{money(data.totals.incentive)}</td>
                      <td className="px-2 py-2 text-right text-red-600">{data.totals.returned ? `-${money(data.totals.returned)}` : '0.00'}</td>
                      <td className="px-2 py-2 text-right text-green-700">{money(data.totals.netIncentive)}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          </section>

          {data.rows.length > 0 && (
            <section className="card mt-3">
              <div className="card-head"><span className="card-title">Details ({data.rows.length})</span></div>
              <div className="card-body overflow-x-auto">
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="border-b border-line text-left align-bottom text-inkmuted">
                      {detailColumns.map(([label, key]) => <th key={key} className="px-2 py-2 whitespace-nowrap">{label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r, i) => (
                      <tr key={`${r.billNo}-${r.barcodeNo}-${i}`} className={'border-b border-line align-top ' + (r.kind === 'Return' ? 'text-red-600' : '')}>
                        {detailColumns.map(([, key]) => <td key={key} className={'px-2 py-1.5 ' + (key === 'itemName' || key === 'issue' ? 'min-w-[170px]' : 'whitespace-nowrap')}>
                          {reportCell(r, key)}
                        </td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}

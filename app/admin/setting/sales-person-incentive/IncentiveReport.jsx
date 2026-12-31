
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

/* Sales Person Incentive -> "Incentive Sales Report" tab (user, 26-12-2026).
   Which sales person sold incentive items and the incentive they earned
   (returns deducted). API: /api/sales-incentive/report (read-only). */

const ALL_COMPANIES = '__all__';

function ymd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function initialFilters() {
  const today = new Date();
  return {
    businessId: '',
    locationId: '',
    fromDate: ymd(new Date(today.getFullYear(), today.getMonth(), 1)),
    toDate: ymd(today),
    salesPerson: '',
  };
}

const money = (v) => Number(v || 0).toFixed(2);

export default function IncentiveReport() {
  const { business, businesses } = useScope();
  const [filters, setFilters] = useState(initialFilters);
  const [data, setData] = useState(null);
  const [appliedAll, setAppliedAll] = useState(false);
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
      setAppliedAll(allCompanies);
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
    const summary = data.summary.map((r) => ({
      'Sales Person': r.salesPerson,
      Bills: r.bills,
      Qty: r.qty,
      'Sale Value': r.saleValue,
      Incentive: r.incentive,
      'Returned (deducted)': r.returned,
      'Net Incentive': r.netIncentive,
    }));
    summary.push({
      'Sales Person': 'TOTAL',
      Bills: data.totals.bills,
      Qty: data.totals.qty,
      'Sale Value': data.totals.saleValue,
      Incentive: data.totals.incentive,
      'Returned (deducted)': data.totals.returned,
      'Net Incentive': data.totals.netIncentive,
    });
    const details = data.rows.map((r) => ({
      Type: r.kind,
      Date: r.date,
      'Bill No': r.billNo,
      ...(appliedAll ? { Company: r.company } : {}),
      Location: r.location,
      'Sales Person': r.salesPerson,
      Barcode: r.barcodeNo,
      Item: r.itemName,
      Qty: r.qty,
      'Net Amount': r.netAmount,
      'Taxable Amount': r.taxableAmount, // before GST (31-12-2026)
      Rate: r.rate,
      Incentive: r.incentive,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), 'Summary');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(details), 'Details');
    XLSX.writeFile(wb, `Sales-Person-Incentive_${filters.fromDate}_to_${filters.toDate}.xlsx`);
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
                <button type="button" className="btn" onClick={downloadExcel}>
                  <Icon name="download" size={14} /> Excel
                </button>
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
                      <th className="px-2 py-2">Type</th>
                      <th className="px-2 py-2 whitespace-nowrap">Date</th>
                      <th className="px-2 py-2 whitespace-nowrap">Bill No</th>
                      {appliedAll && <th className="px-2 py-2 min-w-[180px]">Company</th>}
                      <th className="px-2 py-2 min-w-[160px]">Location</th>
                      <th className="px-2 py-2 min-w-[120px]">Sales Person</th>
                      <th className="px-2 py-2 whitespace-nowrap">Barcode</th>
                      <th className="px-2 py-2 min-w-[220px]">Item</th>
                      <th className="whitespace-nowrap px-2 py-2 text-right">Qty</th>
                      <th className="whitespace-nowrap px-2 py-2 text-right">Net Amount</th>
                      <th className="whitespace-nowrap px-2 py-2 text-right">Taxable Amount</th>
                      <th className="whitespace-nowrap px-2 py-2 text-right">Rate</th>
                      <th className="whitespace-nowrap px-2 py-2 text-right">Incentive</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r, i) => (
                      <tr key={`${r.billNo}-${r.barcodeNo}-${i}`} className={'border-b border-line align-top ' + (r.kind === 'Return' ? 'text-red-600' : '')}>
                        <td className="px-2 py-1.5">{r.kind}</td>
                        <td className="whitespace-nowrap px-2 py-1.5">{r.date}</td>
                        <td className="whitespace-nowrap px-2 py-1.5">{r.billNo || '-'}</td>
                        {appliedAll && <td className="px-2 py-1.5">{r.company || '-'}</td>}
                        <td className="px-2 py-1.5">{r.location || '-'}</td>
                        <td className="px-2 py-1.5">{r.salesPerson}</td>
                        <td className="whitespace-nowrap px-2 py-1.5">{r.barcodeNo || '-'}</td>
                        <td className="px-2 py-1.5">{r.itemName || '-'}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right">{r.qty}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right">{money(r.netAmount)}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right">{money(r.taxableAmount)}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right">{r.rate}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right font-semibold">{money(r.incentive)}</td>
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

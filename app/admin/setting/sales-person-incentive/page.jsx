
// // 'use client';
// // import { useCallback, useEffect, useState } from 'react';
// // import Icon from '@/components/Icon';
// // import MultiSelect from '@/components/MultiSelect';
// // import { useOptions } from '@/components/useOptions';
// // import { useScope } from '@/components/ScopeContext';
// // import IncentiveReport from './IncentiveReport';

// // /* Masters -> Sales Person Incentive (user, 26-12-2026)
// //    Filter in-stock barcodes by Stock Age (from - to days, the barcodeLabel
// //    stockAge field), tick barcodes and set an incentive amount on them. When
// //    such a barcode is billed in the POS, the line shows a blinking
// //    "Incentive" label so the sales person knows. API: /api/sales-incentive. */

// // const PER_PAGE = 100;
// // /* Company filter value for All Companies (26-12-2026); the API gets 'all'. */
// // export const ALL_COMPANIES = '__all__';

// // function emptyFilters() {
// //   return { businessId: '', locationId: '', ageFrom: '', ageTo: '', q: '', onlyIncentive: false };
// // }

// // export default function SalesPersonIncentivePage() {
// //   /* tabs (26-12-2026): Set Incentive | Incentive Sales Report */
// //   const [tab, setTab] = useState('set');
// //   const { business, businesses } = useScope();
// //   const [filters, setFilters] = useState(emptyFilters);
// //   const [applied, setApplied] = useState(null);
// //   const [page, setPage] = useState(1);
// //   const [data, setData] = useState(null);
// //   const [loading, setLoading] = useState(false);
// //   const [picked, setPicked] = useState([]);
// //   const [amount, setAmount] = useState('');
// //   /* 26-12-2026: incentive as Rs. amount or % of the sale value */
// //   const [incentiveType, setIncentiveType] = useState('amount');
// //   const [saving, setSaving] = useState(false);
// //   const [error, setError] = useState('');
// //   const [notice, setNotice] = useState('');
// //   const allCompanies = filters.businessId === ALL_COMPANIES;
// //   const locationOptions = useOptions('companylocations', '', Boolean(filters.businessId) && !allCompanies, { business: allCompanies ? '' : (filters.businessId || '') });

// //   useEffect(() => {
// //     if (business) setFilters((c) => (c.businessId ? c : { ...c, businessId: business }));
// //   }, [business]);

// //   const set = (key) => (e) => setFilters((c) => ({ ...c, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

// //   const load = useCallback(async (params, pageNo) => {
// //     setLoading(true);
// //     setError('');
// //     try {
// //       const sp = new URLSearchParams({
// //         business: params.businessId === ALL_COMPANIES ? 'all' : params.businessId,
// //         location: params.businessId === ALL_COMPANIES ? '' : (params.locationId || ''),
// //         ageFrom: params.ageFrom,
// //         ageTo: params.ageTo,
// //         q: params.q,
// //         onlyIncentive: params.onlyIncentive ? '1' : '',
// //         page: String(pageNo),
// //         perPage: String(PER_PAGE),
// //       });
// //       const res = await fetch(`/api/sales-incentive?${sp}`, { cache: 'no-store' });
// //       const body = await res.json().catch(() => ({}));
// //       if (!res.ok) throw new Error(body.error || `Could not load barcodes (server error ${res.status}).`);
// //       setData(body);
// //     } catch (e) {
// //       setData(null);
// //       setError(e.message || 'Could not reach the server.');
// //     } finally {
// //       setLoading(false);
// //     }
// //   }, []);

// //   useEffect(() => {
// //     if (applied) load(applied, page);
// //   }, [applied, page, load]);

// //   function search(e) {
// //     e?.preventDefault();
// //     setNotice('');
// //     if (!filters.businessId) { setError('Select a company.'); return; }
// //     const from = filters.ageFrom === '' ? null : Number(filters.ageFrom);
// //     const to = filters.ageTo === '' ? null : Number(filters.ageTo);
// //     if ((from !== null && (!Number.isFinite(from) || from < 0)) || (to !== null && (!Number.isFinite(to) || to < 0))) {
// //       setError('Stock age must be 0 or more days.');
// //       return;
// //     }
// //     if (from !== null && to !== null && from > to) {
// //       setError('Stock Age From must be less than or equal to Stock Age To.');
// //       return;
// //     }
// //     setPicked([]);
// //     setPage(1);
// //     setApplied({ ...filters });
// //   }

// //   const rows = data?.rows || [];
// //   const allTicked = rows.length > 0 && rows.every((r) => picked.includes(r._id));
// //   const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
// //   const toggleAll = () => setPicked((p) => (allTicked
// //     ? p.filter((id) => !rows.some((r) => r._id === id))
// //     : [...new Set([...p, ...rows.map((r) => r._id)])]));

// //   async function save(method) {
// //     setError('');
// //     setNotice('');
// //     if (!picked.length) { setError('Tick at least one barcode.'); return; }
// //     if (method === 'POST') {
// //       const n = Number(amount);
// //       if (!Number.isFinite(n) || n <= 0) { setError(incentiveType === 'percent' ? 'Enter the incentive %.' : 'Enter the incentive amount.'); return; }
// //       if (incentiveType === 'percent' && n > 100) { setError('Incentive % cannot be more than 100.'); return; }
// //     } else if (!window.confirm(`Remove the incentive from ${picked.length} barcode(s)?`)) {
// //       return;
// //     }
// //     setSaving(true);
// //     try {
// //       const res = await fetch('/api/sales-incentive', {
// //         method,
// //         headers: { 'Content-Type': 'application/json' },
// //         body: JSON.stringify({ business: (applied?.businessId || filters.businessId) === ALL_COMPANIES ? 'all' : (applied?.businessId || filters.businessId), labelIds: picked, amount: Number(amount), type: incentiveType }),
// //       });
// //       const body = await res.json().catch(() => ({}));
// //       if (!res.ok) throw new Error(body.error || `Could not save (server error ${res.status}).`);
// //       setNotice(body.message || 'Saved.');
// //       setPicked([]);
// //       if (applied) load(applied, page);
// //     } catch (e) {
// //       setError(e.message || 'Could not reach the server.');
// //     } finally {
// //       setSaving(false);
// //     }
// //   }

// //   return (
// //     <>
// //       <div className="mb-3">
// //         <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
// //           <Icon name="star" size={18} /> Sales Person Incentive
// //         </h2>
// //         <p className="text-[13px] text-inkmuted">
// //           Find in-stock barcodes by stock age, tick them and set an incentive. The POS shows a blinking Incentive label when they are billed.
// //         </p>
// //       </div>

// //       {/* Tabs (26-12-2026) */}
// //       <div className="mb-3 flex gap-1 border-b border-line">
// //         {[['set', 'Set Incentive'], ['report', 'Incentive Sales Report']].map(([key, label]) => (
// //           <button key={key} type="button" onClick={() => setTab(key)}
// //             className={'-mb-px border-b-2 px-4 py-2 text-[13px] font-semibold ' + (tab === key ? 'border-[#16a34a] text-[#16a34a]' : 'border-transparent text-inkmuted hover:text-ink')}>
// //             {label}
// //           </button>
// //         ))}
// //       </div>

// //       {tab === 'report' && <IncentiveReport />}

// //       {tab === 'set' && (<>
// //       <section className="card">
// //         <div className="card-head"><span className="card-title">Filter Barcodes</span></div>
// //         <form className="card-body" onSubmit={search}>
// //           <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-3 xl:grid-cols-6">
// //             <label className="block text-[13px] text-ink">
// //               <span className="mb-1 block">Company <span className="text-red-500">*</span></span>
// //               <MultiSelect mode="single" options={[{ value: ALL_COMPANIES, label: 'All Companies' }, ...(businesses || [])]} value={filters.businessId || ''}
// //                 onChange={(value) => setFilters((c) => ({ ...c, businessId: value || '', locationId: '' }))}
// //                 placeholder="Select Company" />
// //             </label>
// //             <label className="block text-[13px] text-ink">
// //               <span className="mb-1 block">Location</span>
// //               <MultiSelect mode="single" options={[{ value: '', label: 'All Locations' }, ...locationOptions.options]}
// //                 value={allCompanies ? '' : filters.locationId} disabled={!filters.businessId || allCompanies}
// //                 onChange={(value) => setFilters((c) => ({ ...c, locationId: value || '' }))}
// //                 placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
// //             </label>
// //             <label className="block text-[13px] text-ink">
// //               <span className="mb-1 block">Stock Age From (days)</span>
// //               <input type="number" min="0" className="f-input" placeholder="e.g. 180" value={filters.ageFrom} onChange={set('ageFrom')} />
// //             </label>
// //             <label className="block text-[13px] text-ink">
// //               <span className="mb-1 block">Stock Age To (days)</span>
// //               <input type="number" min="0" className="f-input" placeholder="e.g. 365" value={filters.ageTo} onChange={set('ageTo')} />
// //             </label>
// //             <label className="block text-[13px] text-ink">
// //               <span className="mb-1 block">Barcode / Item</span>
// //               <input type="text" className="f-input" placeholder="Barcode, code or name" value={filters.q} onChange={set('q')} />
// //             </label>
// //             <div className="flex items-center gap-3">
// //               <button type="submit" className="btn btn-primary" disabled={loading}>
// //                 <Icon name="search" size={14} /> {loading ? 'Searching...' : 'Search'}
// //               </button>
// //             </div>
// //           </div>
// //           <label className="mt-3 inline-flex items-center gap-2 text-[13px] text-ink">
// //             <input type="checkbox" checked={filters.onlyIncentive} onChange={set('onlyIncentive')} />
// //             Only barcodes that already have an incentive
// //           </label>
// //         </form>
// //       </section>

// //       {error && <div className="mt-3 text-[13px] text-red-600">{error}</div>}
// //       {notice && <div className="mt-3 text-[13px] text-green-600">{notice}</div>}

// //       {data && (
// //         <section className="card mt-3">
// //           <div className="card-head flex flex-wrap items-center gap-3">
// //             <span className="card-title">Barcodes ({data.total})</span>
// //             <span className="text-[12.5px] text-inkmuted">{picked.length} selected</span>
// //             <div className="ml-auto flex flex-wrap items-center gap-2">
// //               <select className="f-input !w-[150px]" value={incentiveType} onChange={(e) => setIncentiveType(e.target.value)} aria-label="Incentive type">
// //                 <option value="amount">Amount (Rs.)</option>
// //                 <option value="percent">Percent (%)</option>
// //               </select>
// //               <input type="number" min="0" step="0.01" max={incentiveType === 'percent' ? 100 : undefined} className="f-input !w-[140px]"
// //                 placeholder={incentiveType === 'percent' ? 'Incentive %' : 'Incentive Rs.'}
// //                 value={amount} onChange={(e) => setAmount(e.target.value)} />
// //               <button type="button" className="btn btn-primary" disabled={saving || !picked.length} onClick={() => save('POST')}>
// //                 {saving ? 'Saving...' : 'Set Incentive'}
// //               </button>
// //               <button type="button" className="btn" disabled={saving || !picked.length} onClick={() => save('DELETE')}>
// //                 Remove Incentive
// //               </button>
// //             </div>
// //           </div>
// //           <div className="card-body overflow-x-auto">
// //             {rows.length === 0 ? (
// //               <div className="py-6 text-center text-[13px] text-inkmuted">No in-stock barcodes match these filters.</div>
// //             ) : (
// //               <table className="w-full text-[12.5px]">
// //                 <thead>
// //                   <tr className="border-b border-line text-left text-inkmuted">
// //                     <th className="w-8 py-2"><input type="checkbox" checked={allTicked} onChange={toggleAll} aria-label="Select all on this page" /></th>
// //                     {applied?.businessId === ALL_COMPANIES && <th className="py-2">Company</th>}
// //                     <th className="py-2">Barcode</th>
// //                     <th className="py-2">Item Code</th>
// //                     <th className="py-2">Description</th>
// //                     <th className="py-2">Location</th>
// //                     <th className="py-2 text-right">RSP</th>
// //                     <th className="py-2 text-right">Stock Age (days)</th>
// //                     <th className="py-2 text-right">Incentive</th>
// //                   </tr>
// //                 </thead>
// //                 <tbody>
// //                   {rows.map((row) => (
// //                     <tr key={row._id} className="border-b border-line">
// //                       <td className="py-1.5"><input type="checkbox" checked={picked.includes(row._id)} onChange={() => toggle(row._id)} /></td>
// //                       {applied?.businessId === ALL_COMPANIES && <td className="py-1.5">{row.company || '-'}</td>}
// //                       <td className="py-1.5 font-medium text-ink">{row.barcodeNo || '-'}</td>
// //                       <td className="py-1.5">{row.itemCode || '-'}</td>
// //                       <td className="py-1.5">{row.description || '-'}</td>
// //                       <td className="py-1.5">{row.location || '-'}</td>
// //                       <td className="py-1.5 text-right">{row.rsp == null ? '-' : Number(row.rsp).toFixed(2)}</td>
// //                       <td className="py-1.5 text-right">{row.stockAge == null ? '-' : row.stockAge}</td>
// //                       <td className="py-1.5 text-right">
// //                         {row.incentive > 0
// //                           ? <span className="rounded border border-green-200 bg-green-50 px-2 py-0.5 font-semibold text-green-700">{row.incentiveType === 'percent' ? `${Number(row.incentive)}%` : `Rs. ${Number(row.incentive).toFixed(2)}`}</span>
// //                           : '-'}
// //                       </td>
// //                     </tr>
// //                   ))}
// //                 </tbody>
// //               </table>
// //             )}
// //             {data.pages > 1 && (
// //               <div className="mt-3 flex items-center justify-end gap-2 text-[13px]">
// //                 <button type="button" className="btn" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>Prev</button>
// //                 <span>Page {data.page} of {data.pages}</span>
// //                 <button type="button" className="btn" disabled={page >= data.pages || loading} onClick={() => setPage((p) => p + 1)}>Next</button>
// //               </div>
// //             )}
// //           </div>
// //         </section>
// //       )}
// //       </>)}
// //     </>
// //   );
// // }






// 'use client';
// import { useCallback, useEffect, useState } from 'react';
// import Icon from '@/components/Icon';
// import MultiSelect from '@/components/MultiSelect';
// import { useOptions } from '@/components/useOptions';
// import { useScope } from '@/components/ScopeContext';
// import IncentiveReport from './IncentiveReport';

// /* Masters -> Sales Person Incentive (user, 26-12-2026)
//    Filter in-stock barcodes by Stock Date (from - to, the barcodeLabel
//    stockDate field; was Stock Age in days until 31-12-2026), tick barcodes and set an incentive amount on them. When
//    such a barcode is billed in the POS, the line shows a blinking
//    "Incentive" label so the sales person knows. API: /api/sales-incentive. */

// const PER_PAGE = 100;
// /* Company filter value for All Companies (26-12-2026); the API gets 'all'. */
// export const ALL_COMPANIES = '__all__';

// // function emptyFilters() {
// //   return { businessId: '', locationId: '', ageFrom: '', ageTo: '', q: '', onlyIncentive: false };
// // }

// /* Stock Date From / To replace Stock Age (user, 31-12-2026); To starts at today */
// const pad2 = (n) => String(n).padStart(2, '0');
// const ymdLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
// /* yyyy-mm-dd -> dd-mm-yyyy for the table */
// const dmy = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v).split('-').reverse().join('-') : '-');

// function emptyFilters() {
//   return { businessId: '', locationId: '', stockFrom: '', stockTo: ymdLocal(new Date()), q: '', onlyIncentive: false };
// }

// export default function SalesPersonIncentivePage() {
//   /* tabs (26-12-2026): Set Incentive | Incentive Sales Report */
//   const [tab, setTab] = useState('set');
//   const { business, businesses } = useScope();
//   const [filters, setFilters] = useState(emptyFilters);
//   const [applied, setApplied] = useState(null);
//   const [page, setPage] = useState(1);
//   const [data, setData] = useState(null);
//   const [loading, setLoading] = useState(false);
//   const [picked, setPicked] = useState([]);
//   const [amount, setAmount] = useState('');
//   /* 26-12-2026: incentive as Rs. amount or % of the sale value */
//   const [incentiveType, setIncentiveType] = useState('amount');
//   const [saving, setSaving] = useState(false);
//   const [error, setError] = useState('');
//   const [notice, setNotice] = useState('');
//   const allCompanies = filters.businessId === ALL_COMPANIES;
//   const locationOptions = useOptions('companylocations', '', Boolean(filters.businessId) && !allCompanies, { business: allCompanies ? '' : (filters.businessId || '') });

//   useEffect(() => {
//     if (business) setFilters((c) => (c.businessId ? c : { ...c, businessId: business }));
//   }, [business]);

//   const set = (key) => (e) => setFilters((c) => ({ ...c, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

//   const load = useCallback(async (params, pageNo) => {
//     setLoading(true);
//     setError('');
//     try {
//       const sp = new URLSearchParams({
//         business: params.businessId === ALL_COMPANIES ? 'all' : params.businessId,
//         location: params.businessId === ALL_COMPANIES ? '' : (params.locationId || ''),
//         // ageFrom: params.ageFrom,
//         // ageTo: params.ageTo,
//         stockFrom: params.stockFrom || '',
//         stockTo: params.stockTo || '',
//         q: params.q,
//         onlyIncentive: params.onlyIncentive ? '1' : '',
//         page: String(pageNo),
//         perPage: String(PER_PAGE),
//       });
//       const res = await fetch(`/api/sales-incentive?${sp}`, { cache: 'no-store' });
//       const body = await res.json().catch(() => ({}));
//       if (!res.ok) throw new Error(body.error || `Could not load barcodes (server error ${res.status}).`);
//       setData(body);
//     } catch (e) {
//       setData(null);
//       setError(e.message || 'Could not reach the server.');
//     } finally {
//       setLoading(false);
//     }
//   }, []);

//   useEffect(() => {
//     if (applied) load(applied, page);
//   }, [applied, page, load]);

//   function search(e) {
//     e?.preventDefault();
//     setNotice('');
//     if (!filters.businessId) { setError('Select a company.'); return; }
//     // const from = filters.ageFrom === '' ? null : Number(filters.ageFrom);
//     // const to = filters.ageTo === '' ? null : Number(filters.ageTo);
//     // if ((from !== null && (!Number.isFinite(from) || from < 0)) || (to !== null && (!Number.isFinite(to) || to < 0))) {
//     //   setError('Stock age must be 0 or more days.');
//     //   return;
//     // }
//     // if (from !== null && to !== null && from > to) {
//     //   setError('Stock Age From must be less than or equal to Stock Age To.');
//     //   return;
//     // }
//     if (filters.stockFrom && filters.stockTo && filters.stockFrom > filters.stockTo) {
//       setError('Stock Date From must not be after Stock Date To.');
//       return;
//     }
//     setPicked([]);
//     setPage(1);
//     setApplied({ ...filters });
//   }

//   const rows = data?.rows || [];
//   const allTicked = rows.length > 0 && rows.every((r) => picked.includes(r._id));
//   const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
//   const toggleAll = () => setPicked((p) => (allTicked
//     ? p.filter((id) => !rows.some((r) => r._id === id))
//     : [...new Set([...p, ...rows.map((r) => r._id)])]));

//   async function save(method) {
//     setError('');
//     setNotice('');
//     if (!picked.length) { setError('Tick at least one barcode.'); return; }
//     if (method === 'POST') {
//       const n = Number(amount);
//       if (!Number.isFinite(n) || n <= 0) { setError(incentiveType === 'percent' ? 'Enter the incentive %.' : 'Enter the incentive amount.'); return; }
//       if (incentiveType === 'percent' && n > 100) { setError('Incentive % cannot be more than 100.'); return; }
//     } else if (!window.confirm(`Remove the incentive from ${picked.length} barcode(s)?`)) {
//       return;
//     }
//     setSaving(true);
//     try {
//       const res = await fetch('/api/sales-incentive', {
//         method,
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({ business: (applied?.businessId || filters.businessId) === ALL_COMPANIES ? 'all' : (applied?.businessId || filters.businessId), labelIds: picked, amount: Number(amount), type: incentiveType }),
//       });
//       const body = await res.json().catch(() => ({}));
//       if (!res.ok) throw new Error(body.error || `Could not save (server error ${res.status}).`);
//       setNotice(body.message || 'Saved.');
//       setPicked([]);
//       if (applied) load(applied, page);
//     } catch (e) {
//       setError(e.message || 'Could not reach the server.');
//     } finally {
//       setSaving(false);
//     }
//   }

//   return (
//     <>
//       <div className="mb-3">
//         <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
//           <Icon name="star" size={18} /> Sales Person Incentive
//         </h2>
//         <p className="text-[13px] text-inkmuted">
//           Find in-stock barcodes by stock date, tick them and set an incentive. The POS shows a blinking Incentive label when they are billed.
//         </p>
//       </div>

//       {/* Tabs (26-12-2026) */}
//       <div className="mb-3 flex gap-1 border-b border-line">
//         {[['set', 'Set Incentive'], ['report', 'Incentive Sales Report']].map(([key, label]) => (
//           <button key={key} type="button" onClick={() => setTab(key)}
//             className={'-mb-px border-b-2 px-4 py-2 text-[13px] font-semibold ' + (tab === key ? 'border-[#16a34a] text-[#16a34a]' : 'border-transparent text-inkmuted hover:text-ink')}>
//             {label}
//           </button>
//         ))}
//       </div>

//       {tab === 'report' && <IncentiveReport />}

//       {tab === 'set' && (<>
//       <section className="card">
//         <div className="card-head"><span className="card-title">Filter Barcodes</span></div>
//         <form className="card-body" onSubmit={search}>
//           <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-3 xl:grid-cols-6">
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Company <span className="text-red-500">*</span></span>
//               <MultiSelect mode="single" options={[{ value: ALL_COMPANIES, label: 'All Companies' }, ...(businesses || [])]} value={filters.businessId || ''}
//                 onChange={(value) => setFilters((c) => ({ ...c, businessId: value || '', locationId: '' }))}
//                 placeholder="Select Company" />
//             </label>
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Location</span>
//               <MultiSelect mode="single" options={[{ value: '', label: 'All Locations' }, ...locationOptions.options]}
//                 value={allCompanies ? '' : filters.locationId} disabled={!filters.businessId || allCompanies}
//                 onChange={(value) => setFilters((c) => ({ ...c, locationId: value || '' }))}
//                 placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
//             </label>
//             {/* Stock Age From / To (days) replaced by Stock Date From / To (user, 31-12-2026):
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Stock Age From (days)</span>
//               <input type="number" min="0" className="f-input" placeholder="e.g. 180" value={filters.ageFrom} onChange={set('ageFrom')} />
//             </label>
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Stock Age To (days)</span>
//               <input type="number" min="0" className="f-input" placeholder="e.g. 365" value={filters.ageTo} onChange={set('ageTo')} />
//             </label> */}
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Stock Date From</span>
//               <input type="date" className="f-input" value={filters.stockFrom} onChange={set('stockFrom')} />
//             </label>
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Stock Date To</span>
//               <input type="date" className="f-input" value={filters.stockTo} onChange={set('stockTo')} />
//             </label>
//             <label className="block text-[13px] text-ink">
//               <span className="mb-1 block">Barcode / Item</span>
//               <input type="text" className="f-input" placeholder="Barcode, code or name" value={filters.q} onChange={set('q')} />
//             </label>
//             <div className="flex items-center gap-3">
//               <button type="submit" className="btn btn-primary" disabled={loading}>
//                 <Icon name="search" size={14} /> {loading ? 'Searching...' : 'Search'}
//               </button>
//             </div>
//           </div>
//           <label className="mt-3 inline-flex items-center gap-2 text-[13px] text-ink">
//             <input type="checkbox" checked={filters.onlyIncentive} onChange={set('onlyIncentive')} />
//             Only barcodes that already have an incentive
//           </label>
//         </form>
//       </section>

//       {error && <div className="mt-3 text-[13px] text-red-600">{error}</div>}
//       {notice && <div className="mt-3 text-[13px] text-green-600">{notice}</div>}

//       {data && (
//         <section className="card mt-3">
//           <div className="card-head flex flex-wrap items-center gap-3">
//             <span className="card-title">Barcodes ({data.total})</span>
//             <span className="text-[12.5px] text-inkmuted">{picked.length} selected</span>
//             <div className="ml-auto flex flex-wrap items-center gap-2">
//               <select className="f-input !w-[150px]" value={incentiveType} onChange={(e) => setIncentiveType(e.target.value)} aria-label="Incentive type">
//                 <option value="amount">Amount (Rs.)</option>
//                 <option value="percent">Percent (%)</option>
//               </select>
//               <input type="number" min="0" step="0.01" max={incentiveType === 'percent' ? 100 : undefined} className="f-input !w-[140px]"
//                 placeholder={incentiveType === 'percent' ? 'Incentive %' : 'Incentive Rs.'}
//                 value={amount} onChange={(e) => setAmount(e.target.value)} />
//               <button type="button" className="btn btn-primary" disabled={saving || !picked.length} onClick={() => save('POST')}>
//                 {saving ? 'Saving...' : 'Set Incentive'}
//               </button>
//               <button type="button" className="btn" disabled={saving || !picked.length} onClick={() => save('DELETE')}>
//                 Remove Incentive
//               </button>
//             </div>
//           </div>
//           <div className="card-body overflow-x-auto">
//             {rows.length === 0 ? (
//               <div className="py-6 text-center text-[13px] text-inkmuted">No in-stock barcodes match these filters.</div>
//             ) : (
//               <table className="w-full text-[12.5px]">
//                 <thead>
//                   <tr className="border-b border-line text-left text-inkmuted">
//                     <th className="w-8 py-2"><input type="checkbox" checked={allTicked} onChange={toggleAll} aria-label="Select all on this page" /></th>
//                     {applied?.businessId === ALL_COMPANIES && <th className="py-2">Company</th>}
//                     <th className="py-2">Barcode</th>
//                     <th className="py-2">Item Code</th>
//                     <th className="py-2">Description</th>
//                     <th className="py-2">Location</th>
//                     <th className="py-2 text-right">RSP</th>
//                     <th className="py-2 text-right">Stock Date</th>
//                     <th className="py-2 text-right">Stock Age (days)</th>
//                     <th className="py-2 text-right">Incentive</th>
//                   </tr>
//                 </thead>
//                 <tbody>
//                   {rows.map((row) => (
//                     <tr key={row._id} className="border-b border-line">
//                       <td className="py-1.5"><input type="checkbox" checked={picked.includes(row._id)} onChange={() => toggle(row._id)} /></td>
//                       {applied?.businessId === ALL_COMPANIES && <td className="py-1.5">{row.company || '-'}</td>}
//                       <td className="py-1.5 font-medium text-ink">{row.barcodeNo || '-'}</td>
//                       <td className="py-1.5">{row.itemCode || '-'}</td>
//                       <td className="py-1.5">{row.description || '-'}</td>
//                       <td className="py-1.5">{row.location || '-'}</td>
//                       <td className="py-1.5 text-right">{row.rsp == null ? '-' : Number(row.rsp).toFixed(2)}</td>
//                       <td className="py-1.5 text-right">{dmy(row.stockDate)}</td>
//                       <td className="py-1.5 text-right">{row.stockAge == null ? '-' : row.stockAge}</td>
//                       <td className="py-1.5 text-right">
//                         {row.incentive > 0
//                           ? <span className="rounded border border-green-200 bg-green-50 px-2 py-0.5 font-semibold text-green-700">{row.incentiveType === 'percent' ? `${Number(row.incentive)}%` : `Rs. ${Number(row.incentive).toFixed(2)}`}</span>
//                           : '-'}
//                       </td>
//                     </tr>
//                   ))}
//                 </tbody>
//               </table>
//             )}
//             {data.pages > 1 && (
//               <div className="mt-3 flex items-center justify-end gap-2 text-[13px]">
//                 <button type="button" className="btn" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>Prev</button>
//                 <span>Page {data.page} of {data.pages}</span>
//                 <button type="button" className="btn" disabled={page >= data.pages || loading} onClick={() => setPage((p) => p + 1)}>Next</button>
//               </div>
//             )}
//           </div>
//         </section>
//       )}
//       </>)}
//     </>
//   );
// }






'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import MultiSelect from '@/components/MultiSelect';
import { useOptions } from '@/components/useOptions';
import { useScope } from '@/components/ScopeContext';
import IncentiveReport from './IncentiveReport';

/* Masters -> Sales Person Incentive (user, 26-12-2026)
   Filter in-stock barcodes by Stock Date (from - to, the barcodeLabel
   stockDate field; was Stock Age in days until 31-12-2026), tick barcodes and set an incentive amount on them. When
   such a barcode is billed in the POS, the line shows a blinking
   "Incentive" label so the sales person knows. API: /api/sales-incentive. */

const PER_PAGE = 100;
/* Company filter value for All Companies (26-12-2026); the API gets 'all'. */
export const ALL_COMPANIES = '__all__';

// function emptyFilters() {
//   return { businessId: '', locationId: '', ageFrom: '', ageTo: '', q: '', onlyIncentive: false };
// }

/* Stock Date From / To replace Stock Age (user, 31-12-2026); To starts at today */
const pad2 = (n) => String(n).padStart(2, '0');
const ymdLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
/* yyyy-mm-dd -> dd-mm-yyyy for the table */
const dmy = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v).split('-').reverse().join('-') : '-');

function emptyFilters() {
  // return { businessId: '', locationId: '', stockFrom: '', stockTo: ymdLocal(new Date()), q: '', onlyIncentive: false };
  /* Created Date From / To (barcodeLabel.createdAt) replace Stock Date (user, 01-01-2027); both start at today */
  // return { businessId: '', locationId: '', createdFrom: ymdLocal(new Date()), createdTo: ymdLocal(new Date()), q: '', onlyIncentive: false };
  /* Company starts at All Companies (user, 01-01-2027) */
  return { businessId: ALL_COMPANIES, locationId: '', createdFrom: ymdLocal(new Date()), createdTo: ymdLocal(new Date()), q: '', onlyIncentive: false };
}

export default function SalesPersonIncentivePage() {
  /* tabs (26-12-2026): Set Incentive | Incentive Sales Report */
  const [tab, setTab] = useState('set');
  const { business, businesses } = useScope();
  const [filters, setFilters] = useState(emptyFilters);
  const [applied, setApplied] = useState(null);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState([]);
  const [amount, setAmount] = useState('');
  /* 26-12-2026: incentive as Rs. amount or % of the sale value */
  const [incentiveType, setIncentiveType] = useState('amount');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const allCompanies = filters.businessId === ALL_COMPANIES;
  const locationOptions = useOptions('companylocations', '', Boolean(filters.businessId) && !allCompanies, { business: allCompanies ? '' : (filters.businessId || '') });

  /* no longer copies the top-bar company - the filter starts at All Companies (01-01-2027)
  useEffect(() => {
    if (business) setFilters((c) => (c.businessId ? c : { ...c, businessId: business }));
  }, [business]); */

  const set = (key) => (e) => setFilters((c) => ({ ...c, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  /* Barcode suggestions (user, 01-01-2027): type a prefix like 7A / 8A and
     pick a barcode from the list. From /api/sales-incentive/suggest. */
  const [sugg, setSugg] = useState([]);
  const [suggOpen, setSuggOpen] = useState(false);
  const [suggActive, setSuggActive] = useState(-1);
  const suggSeq = useRef(0);
  const suggBox = useRef(null);
  const suggTyped = useRef(false);

  useEffect(() => {
    const q = String(filters.q || '').trim();
    if (!suggTyped.current || !q || !filters.businessId) { setSugg([]); setSuggOpen(false); return undefined; }
    const seq = ++suggSeq.current;
    const timer = setTimeout(async () => {
      try {
        const sp = new URLSearchParams({
          q,
          business: filters.businessId === ALL_COMPANIES ? 'all' : filters.businessId,
          location: filters.businessId === ALL_COMPANIES ? '' : (filters.locationId || ''),
        });
        const res = await fetch(`/api/sales-incentive/suggest?${sp}`, { cache: 'no-store' });
        const body = await res.json().catch(() => ({}));
        if (seq !== suggSeq.current) return;
        const list = res.ok ? (body.options || []) : [];
        setSugg(list);
        setSuggActive(-1);
        setSuggOpen(list.length > 0);
      } catch {
        if (seq === suggSeq.current) { setSugg([]); setSuggOpen(false); }
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [filters.q, filters.businessId, filters.locationId]);

  useEffect(() => {
    if (!suggOpen) return undefined;
    const onDown = (e) => { if (suggBox.current && !suggBox.current.contains(e.target)) setSuggOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [suggOpen]);

  function pickSugg(option) {
    suggTyped.current = false;
    suggSeq.current += 1;
    setFilters((c) => ({ ...c, q: option.value }));
    setSugg([]);
    setSuggOpen(false);
    setSuggActive(-1);
  }

  function onQKey(e) {
    if (!suggOpen || !sugg.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setSuggActive((i) => (i + 1) % sugg.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSuggActive((i) => (i <= 0 ? sugg.length - 1 : i - 1)); }
    else if (e.key === 'Enter' && suggActive >= 0) { e.preventDefault(); pickSugg(sugg[suggActive]); }
    else if (e.key === 'Escape') { e.preventDefault(); setSuggOpen(false); }
  }

  const load = useCallback(async (params, pageNo) => {
    setLoading(true);
    setError('');
    try {
      const sp = new URLSearchParams({
        business: params.businessId === ALL_COMPANIES ? 'all' : params.businessId,
        location: params.businessId === ALL_COMPANIES ? '' : (params.locationId || ''),
        // ageFrom: params.ageFrom,
        // ageTo: params.ageTo,
        // stockFrom: params.stockFrom || '',
        // stockTo: params.stockTo || '',
        createdFrom: params.createdFrom || '',
        createdTo: params.createdTo || '',
        q: params.q,
        onlyIncentive: params.onlyIncentive ? '1' : '',
        page: String(pageNo),
        perPage: String(PER_PAGE),
      });
      const res = await fetch(`/api/sales-incentive?${sp}`, { cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Could not load barcodes (server error ${res.status}).`);
      setData(body);
    } catch (e) {
      setData(null);
      setError(e.message || 'Could not reach the server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (applied) load(applied, page);
  }, [applied, page, load]);

  function search(e) {
    e?.preventDefault();
    setNotice('');
    if (!filters.businessId) { setError('Select a company.'); return; }
    // const from = filters.ageFrom === '' ? null : Number(filters.ageFrom);
    // const to = filters.ageTo === '' ? null : Number(filters.ageTo);
    // if ((from !== null && (!Number.isFinite(from) || from < 0)) || (to !== null && (!Number.isFinite(to) || to < 0))) {
    //   setError('Stock age must be 0 or more days.');
    //   return;
    // }
    // if (from !== null && to !== null && from > to) {
    //   setError('Stock Age From must be less than or equal to Stock Age To.');
    //   return;
    // }
    // if (filters.stockFrom && filters.stockTo && filters.stockFrom > filters.stockTo) {
    //   setError('Stock Date From must not be after Stock Date To.');
    //   return;
    // }
    if (filters.createdFrom && filters.createdTo && filters.createdFrom > filters.createdTo) {
      setError('Created Date From must not be after Created Date To.');
      return;
    }
    setPicked([]);
    setPage(1);
    setApplied({ ...filters });
  }

  const rows = data?.rows || [];
  const allTicked = rows.length > 0 && rows.every((r) => picked.includes(r._id));
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggleAll = () => setPicked((p) => (allTicked
    ? p.filter((id) => !rows.some((r) => r._id === id))
    : [...new Set([...p, ...rows.map((r) => r._id)])]));

  async function save(method) {
    setError('');
    setNotice('');
    if (!picked.length) { setError('Tick at least one barcode.'); return; }
    if (method === 'POST') {
      const n = Number(amount);
      if (!Number.isFinite(n) || n <= 0) { setError(incentiveType === 'percent' ? 'Enter the incentive %.' : 'Enter the incentive amount.'); return; }
      if (incentiveType === 'percent' && n > 100) { setError('Incentive % cannot be more than 100.'); return; }
    } else if (!window.confirm(`Remove the incentive from ${picked.length} barcode(s)?`)) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/sales-incentive', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business: (applied?.businessId || filters.businessId) === ALL_COMPANIES ? 'all' : (applied?.businessId || filters.businessId), labelIds: picked, amount: Number(amount), type: incentiveType }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Could not save (server error ${res.status}).`);
      setNotice(body.message || 'Saved.');
      setPicked([]);
      if (applied) load(applied, page);
    } catch (e) {
      setError(e.message || 'Could not reach the server.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="mb-3">
        <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
          <Icon name="star" size={18} /> Sales Person Incentive
        </h2>
        <p className="text-[13px] text-inkmuted">
          Find in-stock barcodes by stock date, tick them and set an incentive. The POS shows a blinking Incentive label when they are billed.
        </p>
      </div>

      {/* Tabs (26-12-2026) */}
      <div className="mb-3 flex gap-1 border-b border-line">
        {[['set', 'Set Incentive'], ['report', 'Incentive Sales Report']].map(([key, label]) => (
          <button key={key} type="button" onClick={() => setTab(key)}
            className={'-mb-px border-b-2 px-4 py-2 text-[13px] font-semibold ' + (tab === key ? 'border-[#16a34a] text-[#16a34a]' : 'border-transparent text-inkmuted hover:text-ink')}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'report' && <IncentiveReport />}

      {tab === 'set' && (<>
      <section className="card">
        <div className="card-head"><span className="card-title">Filter Barcodes</span></div>
        <form className="card-body" onSubmit={search}>
          <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-3 xl:grid-cols-6">
            {/* div, not label (01-01-2027): a label re-focused the dropdown after a pick, so it stayed open */}
            <div className="block text-[13px] text-ink">
              <span className="mb-1 block">Company <span className="text-red-500">*</span></span>
              <MultiSelect mode="single" options={[{ value: ALL_COMPANIES, label: 'All Companies' }, ...(businesses || [])]} value={filters.businessId || ''}
                onChange={(value) => setFilters((c) => ({ ...c, businessId: value || '', locationId: '' }))}
                placeholder="Select Company" />
            </div>
            <div className="block text-[13px] text-ink">
              <span className="mb-1 block">Location</span>
              <MultiSelect mode="single" options={[{ value: '', label: 'All Locations' }, ...locationOptions.options]}
                value={allCompanies ? '' : filters.locationId} disabled={!filters.businessId || allCompanies}
                onChange={(value) => setFilters((c) => ({ ...c, locationId: value || '' }))}
                placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
            </div>
            {/* Stock Age From / To (days) replaced by Stock Date From / To (user, 31-12-2026):
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Stock Age From (days)</span>
              <input type="number" min="0" className="f-input" placeholder="e.g. 180" value={filters.ageFrom} onChange={set('ageFrom')} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Stock Age To (days)</span>
              <input type="number" min="0" className="f-input" placeholder="e.g. 365" value={filters.ageTo} onChange={set('ageTo')} />
            </label> */}
            {/* Stock Date From / To replaced by Created Date From / To (user, 01-01-2027):
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Stock Date From</span>
              <input type="date" className="f-input" value={filters.stockFrom} onChange={set('stockFrom')} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Stock Date To</span>
              <input type="date" className="f-input" value={filters.stockTo} onChange={set('stockTo')} />
            </label> */}
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Created Date From</span>
              <input type="date" className="f-input" value={filters.createdFrom} onChange={set('createdFrom')} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Created Date To</span>
              <input type="date" className="f-input" value={filters.createdTo} onChange={set('createdTo')} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Barcode / Item</span>
              {/* <input type="text" className="f-input" placeholder="Barcode, code or name" value={filters.q} onChange={set('q')} /> */}
              <div className="relative" ref={suggBox}>
                <input type="text" className="f-input" placeholder="Barcode, code or name" value={filters.q} autoComplete="off"
                  onChange={(e) => { suggTyped.current = true; set('q')(e); }}
                  onKeyDown={onQKey}
                  onFocus={() => { if (sugg.length) setSuggOpen(true); }} />
                {suggOpen && sugg.length > 0 && (
                  <ul className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[260px] overflow-auto rounded-md border border-line bg-white py-1 shadow-lg">
                    {sugg.map((option, index) => (
                      <li key={option.value}>
                        <button type="button"
                          onMouseDown={(e) => { e.preventDefault(); pickSugg(option); }}
                          onMouseEnter={() => setSuggActive(index)}
                          className={'block w-full truncate px-3 py-1.5 text-left text-[12.5px] ' + (index === suggActive ? 'bg-[#16a34a]/10 text-[#16a34a]' : 'text-ink hover:bg-gray-50')}>
                          {option.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </label>
            <div className="flex items-center gap-3">
              <button type="submit" className="btn btn-primary" disabled={loading}>
                <Icon name="search" size={14} /> {loading ? 'Searching...' : 'Search'}
              </button>
            </div>
          </div>
          <label className="mt-3 inline-flex items-center gap-2 text-[13px] text-ink">
            <input type="checkbox" checked={filters.onlyIncentive} onChange={set('onlyIncentive')} />
            Only barcodes that already have an incentive
          </label>
        </form>
      </section>

      {error && <div className="mt-3 text-[13px] text-red-600">{error}</div>}
      {notice && <div className="mt-3 text-[13px] text-green-600">{notice}</div>}

      {data && (
        <section className="card mt-3">
          <div className="card-head flex flex-wrap items-center gap-3">
            <span className="card-title">Barcodes ({data.total})</span>
            <span className="text-[12.5px] text-inkmuted">{picked.length} selected</span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <select className="f-input !w-[150px]" value={incentiveType} onChange={(e) => setIncentiveType(e.target.value)} aria-label="Incentive type">
                <option value="amount">Amount (Rs.)</option>
                <option value="percent">Percent (%)</option>
              </select>
              <input type="number" min="0" step="0.01" max={incentiveType === 'percent' ? 100 : undefined} className="f-input !w-[140px]"
                placeholder={incentiveType === 'percent' ? 'Incentive %' : 'Incentive Rs.'}
                value={amount} onChange={(e) => setAmount(e.target.value)} />
              <button type="button" className="btn btn-primary" disabled={saving || !picked.length} onClick={() => save('POST')}>
                {saving ? 'Saving...' : 'Set Incentive'}
              </button>
              <button type="button" className="btn" disabled={saving || !picked.length} onClick={() => save('DELETE')}>
                Remove Incentive
              </button>
            </div>
          </div>
          <div className="card-body overflow-x-auto">
            {rows.length === 0 ? (
              <div className="py-6 text-center text-[13px] text-inkmuted">No in-stock barcodes match these filters.</div>
            ) : (
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="border-b border-line text-left text-inkmuted">
                    <th className="w-8 py-2"><input type="checkbox" checked={allTicked} onChange={toggleAll} aria-label="Select all on this page" /></th>
                    {applied?.businessId === ALL_COMPANIES && <th className="py-2">Company</th>}
                    <th className="py-2">Barcode</th>
                    <th className="py-2">Item Code</th>
                    <th className="py-2">Description</th>
                    <th className="py-2">Location</th>
                    <th className="py-2 text-right">RSP</th>
                    <th className="py-2 text-right">Stock Date</th>
                    <th className="py-2 text-right">Created Date</th>
                    <th className="py-2 text-right">Stock Age (days)</th>
                    <th className="py-2 text-right">Incentive</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row._id} className="border-b border-line">
                      <td className="py-1.5"><input type="checkbox" checked={picked.includes(row._id)} onChange={() => toggle(row._id)} /></td>
                      {applied?.businessId === ALL_COMPANIES && <td className="py-1.5">{row.company || '-'}</td>}
                      <td className="py-1.5 font-medium text-ink">{row.barcodeNo || '-'}</td>
                      <td className="py-1.5">{row.itemCode || '-'}</td>
                      <td className="py-1.5">{row.description || '-'}</td>
                      <td className="py-1.5">{row.location || '-'}</td>
                      <td className="py-1.5 text-right">{row.rsp == null ? '-' : Number(row.rsp).toFixed(2)}</td>
                      <td className="py-1.5 text-right">{dmy(row.stockDate)}</td>
                      <td className="py-1.5 text-right">{dmy(row.createdDate)}</td>
                      <td className="py-1.5 text-right">{row.stockAge == null ? '-' : row.stockAge}</td>
                      <td className="py-1.5 text-right">
                        {row.incentive > 0
                          ? <span className="rounded border border-green-200 bg-green-50 px-2 py-0.5 font-semibold text-green-700">{row.incentiveType === 'percent' ? `${Number(row.incentive)}%` : `Rs. ${Number(row.incentive).toFixed(2)}`}</span>
                          : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {data.pages > 1 && (
              <div className="mt-3 flex items-center justify-end gap-2 text-[13px]">
                <button type="button" className="btn" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>Prev</button>
                <span>Page {data.page} of {data.pages}</span>
                <button type="button" className="btn" disabled={page >= data.pages || loading} onClick={() => setPage((p) => p + 1)}>Next</button>
              </div>
            )}
          </div>
        </section>
      )}
      </>)}
    </>
  );
}

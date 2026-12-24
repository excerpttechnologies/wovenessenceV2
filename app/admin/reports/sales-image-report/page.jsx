// 'use client';

// import { useEffect, useMemo, useState } from 'react';
// import Icon from '@/components/Icon';
// import MultiSelect from '@/components/MultiSelect';
// import { useOptions } from '@/components/useOptions';
// import { useScope } from '@/components/ScopeContext';
// import { useImageWithFallback } from '@/lib/useImageFallback';

// function dateValue(date) {
//   const year = date.getFullYear();
//   const month = String(date.getMonth() + 1).padStart(2, '0');
//   const day = String(date.getDate()).padStart(2, '0');
//   return `${year}-${month}-${day}`;
// }

// function initialFilters() {
//   const today = new Date();
//   const from = new Date(today);
//   from.setMonth(from.getMonth() - 1);
//   return {
//     location: '',
//     groupId: '',
//     subGroupId: '',
//     itemId: '',
//     fromDate: dateValue(from),
//     toDate: dateValue(today),
//     qohMin: '',
//     qohMax: '',
//     rspMin: '',
//     rspMax: '',
//     rateMin: '',
//     rateMax: '',
//     sellQty: '',
//     age: '',
//     supplierId: '',
//   };
// }

// function RangeField({ label, min, max, onChange }) {
//   return (
//     <div>
//       <label className="mb-1 block text-[12px] text-[#26364b]">{label}</label>
//       <div className="flex gap-1.5">
//         <input
//           type="number"
//           min="0"
//           className="f-input !h-[30px] !rounded-md !text-[12px]"
//           placeholder="Start"
//           value={min}
//           onChange={(event) => onChange('min', event.target.value)}
//         />
//         <input
//           type="number"
//           min="0"
//           className="f-input !h-[30px] !rounded-md !text-[12px]"
//           placeholder="End"
//           value={max}
//           onChange={(event) => onChange('max', event.target.value)}
//         />
//       </div>
//     </div>
//   );
// }

// function SelectField({ label, children }) {
//   return (
//     <label className="block text-[12px] text-[#26364b]">
//       <span className="mb-1 block">{label}</span>
//       {children}
//     </label>
//   );
// }

// function ResultCard({ row }) {
//   const img = useImageWithFallback(row.imageUrl);

//   return (
//     <article className="overflow-hidden rounded-lg border border-line bg-white">
//       {!img.failed && img.src ? (
//         // eslint-disable-next-line @next/next/no-img-element
//         <img
//           src={img.src}
//           alt={row.itemName || row.itemCode || 'Sold item'}
//           className="h-48 w-full bg-[#f2f4f8] object-contain"
//           loading="lazy"
//           onError={img.onError}
//           onLoad={img.onLoad}
//         />
//       ) : (
//         <div className="flex h-48 items-center justify-center bg-[#f2f4f8] text-[#9aa6ba]">
//           <Icon name="image" size={38} />
//         </div>
//       )}
//       <div className="space-y-1.5 p-3 text-[12px]">
//         <h3 className="truncate font-semibold text-ink" title={row.itemName}>
//           {row.itemName || row.itemCode || 'Unnamed item'}
//         </h3>
//         <div className="truncate text-inkmuted">{row.itemCode || '-'}</div>
//         {(row.groupName || row.subgroupName) && (
//           <div className="truncate text-inkmuted">{[row.groupName, row.subgroupName].filter(Boolean).join(' / ')}</div>
//         )}
//         {row.supplier && <div className="truncate text-inkmuted" title={row.supplier}>{row.supplier}</div>}
//         <div className="grid grid-cols-2 gap-x-2 gap-y-1 border-t border-line pt-2">
//           <span className="text-inkmuted">Sell Qty</span><b className="text-right">{row.saleQty}</b>
//           <span className="text-inkmuted">QOH</span><span className="text-right">{row.qoh}</span>
//           <span className="text-inkmuted">RSP</span><span className="text-right">{row.rsp ?? '-'}</span>
//           <span className="text-inkmuted">Purchase Rate</span><span className="text-right">{row.purchaseRate ?? '-'}</span>
//           <span className="text-inkmuted">Sale Amount</span><b className="text-right">{Number(row.saleAmount || 0).toFixed(2)}</b>
//         </div>
//       </div>
//     </article>
//   );
// }

// export default function SalesImagePage() {
//   const { business, location, finYear, isLocationLocked } = useScope();
//   const [filters, setFilters] = useState(initialFilters);
//   const [filtersVisible, setFiltersVisible] = useState(true);
//   const [applied, setApplied] = useState(null);
//   const [result, setResult] = useState(null);
//   const [page, setPage] = useState(1);
//   const [perPage, setPerPage] = useState(24);
//   const [loading, setLoading] = useState(false);
//   const [error, setError] = useState('');
//   const locations = useOptions('companylocations', '', Boolean(business));
//   const groups = useOptions('product/group-parent', '', Boolean(business));
//   const subgroups = useOptions(
//     'product/group',
//     '',
//     Boolean(business && filters.groupId),
//     filters.groupId ? { parentId: filters.groupId } : null
//   );
//   const items = useOptions(
//     'item',
//     '',
//     Boolean(business),
//     filters.subGroupId
//       ? { groupId: filters.subGroupId }
//       : filters.groupId
//         ? { parentGroupId: filters.groupId }
//         : null
//   );
//   const suppliers = useOptions('supplier', '', Boolean(business));

//   const subgroupOptions = useMemo(() => (
//     filters.groupId
//       ? subgroups.options.filter((option) => option.value !== filters.groupId)
//       : subgroups.options
//   ), [filters.groupId, subgroups.options]);

//   useEffect(() => {
//     if (!applied || !business) return undefined;
//     const controller = new AbortController();
//     const params = new URLSearchParams({
//       business,
//       location: applied.location,
//       finYear: finYear || '',
//       fromDate: applied.fromDate,
//       toDate: applied.toDate,
//       page: String(page),
//       perPage: String(perPage),
//     });
//     Object.entries(applied).forEach(([key, value]) => {
//       if (value) params.set(key, value);
//     });

//     setLoading(true);
//     setError('');
//     fetch(`/api/reports/sales-image-report?${params}`, {
//       cache: 'no-store',
//       signal: controller.signal,
//     })
//       .then(async (response) => {
//         const data = await response.json().catch(() => ({}));
//         if (!response.ok) throw new Error(data.error || 'Could not load sales image results.');
//         return data;
//       })
//       .then(setResult)
//       .catch((requestError) => {
//         if (requestError.name === 'AbortError') return;
//         setResult(null);
//         setError(requestError.message || 'Could not reach the server.');
//       })
//       .finally(() => {
//         if (!controller.signal.aborted) setLoading(false);
//       });

//     return () => controller.abort();
//   }, [business, finYear, applied, page, perPage]);

//   function set(key, value) {
//     setFilters((current) => ({ ...current, [key]: value }));
//   }

//   function setRange(prefix, side, value) {
//     set(prefix + (side === 'min' ? 'Min' : 'Max'), value);
//   }

//   function search(event) {
//     event.preventDefault();
//     if (!business) {
//       setError('Select a business in the top bar.');
//       return;
//     }
//     if (!filters.fromDate || !filters.toDate) {
//       setError('Date From and Date To are required.');
//       return;
//     }
//     if (filters.fromDate > filters.toDate) {
//       setError('Date From must be on or before Date To.');
//       return;
//     }
//     for (const [label, min, max] of [
//       ['QOH', filters.qohMin, filters.qohMax],
//       ['RSP', filters.rspMin, filters.rspMax],
//       ['Purchase Rate', filters.rateMin, filters.rateMax],
//     ]) {
//       if ((min && Number(min) < 0) || (max && Number(max) < 0)) {
//         setError(`${label} must be non-negative.`);
//         return;
//       }
//       if (min && max && Number(min) > Number(max)) {
//         setError(`${label} start must be less than or equal to end.`);
//         return;
//       }
//     }
//     if (filters.sellQty && Number(filters.sellQty) < 0) {
//       setError('Sell quantity must be non-negative.');
//       return;
//     }
//     setError('');
//     setPage(1);
//     setApplied({ ...filters });
//   }

//   return (
//     <section className="stock-filter-card overflow-visible rounded-lg border border-[#dce3ed] bg-white shadow-sm">
//       <header className="flex items-center justify-between border-b border-[#e5eaf1] px-3.5 py-3 text-[13px] font-medium text-[#17283e]">
//         <span>Sales Image Report</span>
//         <button type="button" className="btn btn-sm" onClick={() => setFiltersVisible((v) => !v)}>
//           <Icon name={filtersVisible ? 'chevU' : 'chevD'} size={13} />
//           {filtersVisible ? 'Hide Filters' : 'Show Filters'}
//         </button>
//       </header>
//       {filtersVisible && (
//       <form className="p-3.5" onSubmit={search}>
//         {error && <div className="flash flash-err mb-3">{error}</div>}
//         <div className="grid grid-cols-1 gap-x-5 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
//           <SelectField label="Location">
//             <MultiSelect
//               mode="single"
//               options={locations.options}
//               disabled={isLocationLocked}
//               value={isLocationLocked ? (location || locations.options[0]?.value || '') : filters.location}
//               onChange={(value) => { if (!isLocationLocked) set('location', value); }}
//               placeholder={isLocationLocked ? (locations.options[0]?.label || 'Assigned Location') : 'Select...'}
//               loading={locations.loading}
//               error={locations.error}
//             />
//           </SelectField>

//           <SelectField label="Group Name">
//             <MultiSelect
//               mode="single"
//               options={groups.options}
//               value={filters.groupId}
//               onChange={(value) => {
//                 setFilters((current) => ({ ...current, groupId: value, subGroupId: '', itemId: '' }));
//               }}
//               placeholder="Select..."
//               loading={groups.loading}
//               error={groups.error}
//             />
//           </SelectField>

//           <SelectField label="Subgroup Name">
//             <MultiSelect
//               mode="single"
//               options={subgroupOptions}
//               value={filters.subGroupId}
//               onChange={(value) => setFilters((current) => ({ ...current, subGroupId: value, itemId: '' }))}
//               placeholder="Select..."
//               loading={subgroups.loading}
//               error={subgroups.error}
//             />
//           </SelectField>

//           <SelectField label="Items">
//             <MultiSelect
//               mode="single"
//               options={items.options}
//               value={filters.itemId}
//               onChange={(value) => set('itemId', value)}
//               placeholder="Select..."
//               loading={items.loading}
//               error={items.error}
//             />
//           </SelectField>

//           <SelectField label={<>Date From <span className="text-red-600">*</span></>}>
//             <input
//               className="f-input !h-[30px] !rounded-md !text-[12px]"
//               type="date"
//               value={filters.fromDate}
//               onChange={(event) => set('fromDate', event.target.value)}
//               required
//             />
//           </SelectField>

//           <SelectField label={<>Date To <span className="text-red-600">*</span></>}>
//             <input
//               className="f-input !h-[30px] !rounded-md !text-[12px]"
//               type="date"
//               value={filters.toDate}
//               onChange={(event) => set('toDate', event.target.value)}
//               required
//             />
//           </SelectField>

//           <RangeField
//             label="RSP Filter"
//             min={filters.rspMin}
//             max={filters.rspMax}
//             onChange={(side, value) => setRange('rsp', side, value)}
//           />

//           <RangeField
//             label="Purchase Rate Filter"
//             min={filters.rateMin}
//             max={filters.rateMax}
//             onChange={(side, value) => setRange('rate', side, value)}
//           />

//           <RangeField
//             label="QOH"
//             min={filters.qohMin}
//             max={filters.qohMax}
//             onChange={(side, value) => setRange('qoh', side, value)}
//           />

//           <SelectField label="Age">
//             <select
//               className="f-input !h-[30px] !rounded-md !text-[12px]"
//               value={filters.age}
//               onChange={(event) => set('age', event.target.value)}
//             >
//               <option value="">Select...</option>
//               <option value="0-30">0-30 days</option>
//               <option value="31-60">31-60 days</option>
//               <option value="61-90">61-90 days</option>
//               <option value="91+">91+ days</option>
//             </select>
//           </SelectField>

//           <SelectField label="Supplier">
//             <MultiSelect
//               mode="single"
//               options={suppliers.options}
//               value={filters.supplierId}
//               onChange={(value) => set('supplierId', value)}
//               placeholder="Select Supplier"
//               loading={suppliers.loading}
//               error={suppliers.error}
//             />
//           </SelectField>

//           <SelectField label="Sell Qty">
//             <input
//               type="search"
//               className="f-input !h-[30px] !rounded-md !text-[12px]"
//               placeholder="Search by sell quantity."
//               value={filters.sellQty}
//               onChange={(event) => set('sellQty', event.target.value)}
//               inputMode="decimal"
//             />
//           </SelectField>
//         </div>

//         <div className="mt-2 flex justify-center">
//           <button
//             type="submit"
//             disabled={loading}
//             className="flex h-[34px] min-w-[155px] items-center justify-center gap-2 rounded-md bg-[#707980] px-4 text-[13px] font-medium text-white hover:bg-[#5d666e]"
//           >
//             {loading ? <span className="spin" /> : <Icon name="search" size={15} />} Search
//           </button>
//         </div>
//       </form>
//       )}

//       {applied && (
//         <div className="border-t border-[#e5eaf1] p-3.5">
//           {loading ? (
//             <div className="dt-empty"><span className="spin" /></div>
//           ) : result && result.rows.length ? (
//             <>
//               <div className="mb-3 flex flex-wrap items-center gap-3">
//                 <b className="text-[13px] text-ink">{result.total} items found</b>
//                 <span className="text-[12px] text-inkmuted">
//                   Sell Qty {Number(result.totals.saleQty || 0).toLocaleString()} · Sales {Number(result.totals.saleAmount || 0).toFixed(2)}
//                 </span>
//                 <span className="flex-1" />
//                 <select
//                   className="f-input !w-auto"
//                   value={perPage}
//                   onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}
//                   aria-label="Results per page"
//                 >
//                   {[24, 48, 96].map((size) => <option key={size} value={size}>{size} / page</option>)}
//                 </select>
//               </div>
//               <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
//                 {result.rows.map((row) => <ResultCard key={row._id} row={row} />)}
//               </div>
//               <div className="mt-3 flex items-center justify-end gap-2 text-[13px]">
//                 <button type="button" className="btn" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>
//                   Previous
//                 </button>
//                 <span>Page {page} of {result.pages}</span>
//                 <button type="button" className="btn" onClick={() => setPage((current) => Math.min(result.pages, current + 1))} disabled={page >= result.pages}>
//                   Next
//                 </button>
//               </div>
//             </>
//           ) : (
//             <div className="dt-empty">
//               {!result?.sourceDocuments
//                 ? 'No sales documents were found for this business, date range, and location. Check the selected dates, location, and business.'
//                 : !result?.sourceLines
//                   ? 'Sales documents were found, but they do not contain any item lines.'
//                   : 'Sales items were found, but none match these filters. Try clearing some filters.'}
//             </div>
//           )}
//         </div>
//       )}
//     </section>
//   );
// }





'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '@/components/Icon';
import MultiSelect from '@/components/MultiSelect';
import { useOptions } from '@/components/useOptions';
import { useScope } from '@/components/ScopeContext';
import { useImageWithFallback } from '@/lib/useImageFallback';
import { isCashierRole } from '@/lib/roles';

function dateValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function initialFilters() {
  const today = new Date();
  const from = new Date(today);
  from.setMonth(from.getMonth() - 1);
  return {
    business: '',
    location: '',
    groupId: '',
    subGroupId: '',
    itemId: '',
    fromDate: dateValue(from),
    toDate: dateValue(today),
    qohMin: '',
    qohMax: '',
    rspMin: '',
    rspMax: '',
    rateMin: '',
    rateMax: '',
    sellQty: '',
    age: '',
    supplierId: '',
  };
}

/* Company filter value meaning every company the user can see (24-12-2026). */
const ALL_COMPANIES = '__all__';

/* All Companies: the report API answers for one company, so each company is
   fetched in full (500 a page, every page) and the lists are joined and
   sorted the way the server sorts them. Row ids get the company id in front,
   because the cards are keyed by _id. */
async function fetchAllCompanies(companyIds, baseParams, signal) {
  const parts = await Promise.all(companyIds.map(async (id) => {
    const rows = [];
    let sourceDocuments = 0;
    let sourceLines = 0;
    let page = 1;
    let pages = 1;
    do {
      const params = new URLSearchParams(baseParams);
      params.set('business', id);
      params.set('location', '');
      params.set('page', String(page));
      params.set('perPage', '500');
      const response = await fetch(`/api/reports/sales-image-report?${params}`, { cache: 'no-store', signal });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not load sales image results.');
      rows.push(...(data.rows || []).map((row) => ({ ...row, _id: `${id}:${row._id ?? ''}` })));
      if (page === 1) {
        sourceDocuments = Number(data.sourceDocuments || 0);
        sourceLines = Number(data.sourceLines || 0);
      }
      pages = Number(data.pages || 1);
      page += 1;
    } while (page <= pages);
    return { rows, sourceDocuments, sourceLines };
  }));
  const rows = parts.flatMap((part) => part.rows);
  rows.sort((a, b) => (Number(b.saleQty) || 0) - (Number(a.saleQty) || 0)
    || String(a.itemName || '').localeCompare(String(b.itemName || '')));
  return {
    rows,
    sourceDocuments: parts.reduce((sum, part) => sum + part.sourceDocuments, 0),
    sourceLines: parts.reduce((sum, part) => sum + part.sourceLines, 0),
  };
}

function RangeField({ label, min, max, onChange }) {
  return (
    <div>
      <label className="mb-1 block text-[12px] text-[#26364b]">{label}</label>
      <div className="flex gap-1.5">
        <input
          type="number"
          min="0"
          className="f-input !h-[30px] !rounded-md !text-[12px]"
          placeholder="Start"
          value={min}
          onChange={(event) => onChange('min', event.target.value)}
        />
        <input
          type="number"
          min="0"
          className="f-input !h-[30px] !rounded-md !text-[12px]"
          placeholder="End"
          value={max}
          onChange={(event) => onChange('max', event.target.value)}
        />
      </div>
    </div>
  );
}

function SelectField({ label, children }) {
  return (
    <label className="block text-[12px] text-[#26364b]">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

/* Age badge (24-12-2026), as on the reference report. */
function ageBadge(age) {
  if (age === null || age === undefined || age === '') return null;
  const days = Number(age);
  if (!Number.isFinite(days)) return null;
  const [text, cls] = days > 366 ? ['Older (>366)', 'bg-[#d5d8dd] text-white']
    : days > 180 ? ['Very Slow (181-366)', 'bg-[#f59e0b] text-white']
      : days > 90 ? ['Slow (91-180)', 'bg-[#ef4444] text-white']
        : days > 30 ? ['Normal (31-90)', 'bg-[#3b82f6] text-white']
          : ['New (0-30)', 'bg-[#16a34a] text-white'];
  return <span className={`shrink-0 rounded px-2 py-0.5 text-[11.5px] font-medium ${cls}`}>{text}</span>;
}

function ResultCard({ row, number }) {
  const img = useImageWithFallback(row.imageUrl);
  /* Hover preview (24-12-2026): hovering the picture shows it large in the
     middle of the screen, the same way the report tables preview images. */
  const [hover, setHover] = useState(false);

  return (
    <article className="overflow-hidden rounded-lg border border-line bg-white">
      {!img.failed && img.src ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={img.src}
            alt={row.itemName || row.itemCode || 'Sold item'}
            className="block h-48 w-full cursor-zoom-in bg-[#f2f4f8] object-cover"
            loading="lazy"
            onError={img.onError}
            onLoad={img.onLoad}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
          />
          {hover && typeof document !== 'undefined' && createPortal(
            <div className="pointer-events-none fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.src}
                alt={row.itemName || row.itemCode || 'Sold item'}
                className="h-[80vh] w-[min(85vw,900px)] rounded-lg border border-line bg-white object-cover shadow-2xl"
              />
            </div>,
            document.body
          )}
        </>
      ) : (
        <div className="flex h-48 items-center justify-center bg-[#f2f4f8] text-[#9aa6ba]">
          <Icon name="image" size={38} />
        </div>
      )}
      {/* Card details (24-12-2026), laid out like the reference report:
          number) item (barcode) + age badge, RSP + code, Sold / QOH / Age,
          Supplier Design No., Supplier Details, POS Location. Purchase Rate,
          Sale Amount and the group stay, so nothing shown before is lost. */}
      <div className="space-y-1 p-3 text-[12.5px] leading-snug text-[#3d4a5c]">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 truncate text-[14px] font-semibold text-ink" title={row.itemName}>
            {number ? `${number}) ` : ''}{row.itemName || row.itemCode || 'Unnamed item'}
            {row.barcodeNo ? ` (${row.barcodeNo})` : ''}
          </h3>
          {ageBadge(row.age)}
        </div>
        {(row.groupName || row.subgroupName) && (
          <div className="truncate text-inkmuted">{[row.groupName, row.subgroupName].filter(Boolean).join(' / ')}</div>
        )}
        <div className="flex flex-wrap gap-x-6">
          <span>RSP: {row.rsp == null ? '-' : Number(row.rsp).toFixed(2)} /-</span>
          {row.encodedPurRate && <span>{row.encodedPurRate}</span>}
        </div>
        <div className="flex flex-wrap gap-x-5">
          <span>Sold: {Number(row.saleQty || 0).toFixed(2)} ({row.saleLines ?? 0})</span>
          <span>QOH: {Number(row.qoh || 0).toFixed(2)}</span>
          <span>Age: {row.age ?? '-'}</span>
        </div>
        <div>Supplier Design No. : {row.designNo || '-'}</div>
        <div>
          Supplier Details: {[row.supplier, row.supplierCity].filter(Boolean).join(', ') || '-'}
          {row.supplierCode ? ` - ${row.supplierCode}` : ''}
        </div>
        <div>POS Location: {(row.posLocations || []).join(', ') || '-'}</div>
        <div className="flex flex-wrap gap-x-5 border-t border-line pt-1.5">
          <span>Purchase Rate: {row.purchaseRate ?? '-'}</span>
          <span>Sale Amount: <b className="text-ink">{Number(row.saleAmount || 0).toFixed(2)}</b></span>
        </div>
      </div>
    </article>
  );
}

export default function SalesImagePage() {
  const { business: headerBusiness, businesses, isCompanyLocked, location, finYear, isLocationLocked, user } = useScope();
  const cashier = isCashierRole(user?.role);
  const [filters, setFilters] = useState(initialFilters);
  const [filtersVisible, setFiltersVisible] = useState(true);
  const [applied, setApplied] = useState(null);
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(24);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  /* All Companies: the joined list for the applied filters; paging slices it. */
  const [allData, setAllData] = useState(null);

  /* Company filter (24-12-2026). The page takes the top-bar company ONCE,
     when it opens. Changing the top-bar company or location afterwards does
     not change this page - only this page's own filters + Search do. */
  useEffect(() => {
    if (isCompanyLocked || !headerBusiness) return;
    setFilters((current) => (current.business ? current : { ...current, business: headerBusiness }));
  }, [isCompanyLocked, headerBusiness]);
  const business = isCompanyLocked ? headerBusiness : filters.business;
  const allCompanies = business === ALL_COMPANIES;
  const appliedBusiness = isCompanyLocked ? headerBusiness : (applied?.business || '');
  const locations = useOptions('companylocations', '', Boolean(business) && !allCompanies, { business: allCompanies ? '' : business });
  const locationChoices = useMemo(() => (
    isLocationLocked ? locations.options : [{ value: '', label: 'All Locations' }, ...locations.options]
  ), [isLocationLocked, locations.options]);
  const companyChoices = useMemo(() => (
    isCompanyLocked ? (businesses || []) : [{ value: ALL_COMPANIES, label: 'All Companies' }, ...(businesses || [])]
  ), [isCompanyLocked, businesses]);
  const groups = useOptions('product/group-parent', '', Boolean(business));
  const subgroups = useOptions(
    'product/group',
    '',
    Boolean(business && filters.groupId),
    filters.groupId ? { parentId: filters.groupId } : null
  );
  const items = useOptions(
    'item',
    '',
    Boolean(business),
    filters.subGroupId
      ? { groupId: filters.subGroupId }
      : filters.groupId
        ? { parentGroupId: filters.groupId }
        : null
  );
  const suppliers = useOptions('supplier', '', Boolean(business));
  /* Cashier login (24-12-2026): the Supplier dropdown shows only the supplier
     code (e.g. G1340), never the supplier's name. Same values, so the filter
     works exactly as before. Other roles see the full "Name (Code)". */
  const supplierChoices = useMemo(() => (
    cashier
      ? suppliers.options.map((option) => ({ ...option, label: String(option.code || '').trim() || 'No code' }))
      : suppliers.options
  ), [cashier, suppliers.options]);

  const subgroupOptions = useMemo(() => (
    filters.groupId
      ? subgroups.options.filter((option) => option.value !== filters.groupId)
      : subgroups.options
  ), [filters.groupId, subgroups.options]);

  /* All Companies: fetch every company once per Search (not per page). */
  useEffect(() => {
    if (!applied || appliedBusiness !== ALL_COMPANIES) {
      setAllData(null);
      return undefined;
    }
    const controller = new AbortController();
    const base = new URLSearchParams({ finYear: finYear || '' });
    Object.entries(applied).forEach(([key, value]) => {
      if (value && key !== 'business' && key !== 'location') base.set(key, value);
    });
    const ids = (businesses || []).map((option) => option.value).filter(Boolean);
    setLoading(true);
    setError('');
    setAllData(null);
    fetchAllCompanies(ids, base, controller.signal)
      .then(setAllData)
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return;
        setResult(null);
        setError(requestError.message || 'Could not reach the server.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied, appliedBusiness, finYear]);

  /* All Companies: build the same result shape the API returns, for this page. */
  useEffect(() => {
    if (appliedBusiness !== ALL_COMPANIES || !allData) return;
    const total = allData.rows.length;
    setResult({
      rows: allData.rows.slice((page - 1) * perPage, page * perPage),
      total,
      pages: Math.max(1, Math.ceil(total / perPage)),
      page,
      perPage,
      sourceDocuments: allData.sourceDocuments,
      sourceLines: allData.sourceLines,
      totals: {
        items: total,
        saleQty: Math.round(allData.rows.reduce((sum, row) => sum + (Number(row.saleQty) || 0), 0) * 100) / 100,
        saleAmount: Math.round(allData.rows.reduce((sum, row) => sum + (Number(row.saleAmount) || 0), 0) * 100) / 100,
      },
    });
  }, [appliedBusiness, allData, page, perPage]);

  useEffect(() => {
    if (!applied || !appliedBusiness || appliedBusiness === ALL_COMPANIES) return undefined;
    const business = appliedBusiness;
    const controller = new AbortController();
    const params = new URLSearchParams({
      business,
      location: applied.location,
      finYear: finYear || '',
      fromDate: applied.fromDate,
      toDate: applied.toDate,
      page: String(page),
      perPage: String(perPage),
    });
    Object.entries(applied).forEach(([key, value]) => {
      if (value && key !== 'business') params.set(key, value);
    });

    setLoading(true);
    setError('');
    fetch(`/api/reports/sales-image-report?${params}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Could not load sales image results.');
        return data;
      })
      .then(setResult)
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return;
        setResult(null);
        setError(requestError.message || 'Could not reach the server.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [appliedBusiness, finYear, applied, page, perPage]);

  function set(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function setRange(prefix, side, value) {
    set(prefix + (side === 'min' ? 'Min' : 'Max'), value);
  }

  function search(event) {
    event.preventDefault();
    if (!business) {
      setError('Select a company.');
      return;
    }
    if (!filters.fromDate || !filters.toDate) {
      setError('Date From and Date To are required.');
      return;
    }
    if (filters.fromDate > filters.toDate) {
      setError('Date From must be on or before Date To.');
      return;
    }
    for (const [label, min, max] of [
      ['QOH', filters.qohMin, filters.qohMax],
      ['RSP', filters.rspMin, filters.rspMax],
      ['Purchase Rate', filters.rateMin, filters.rateMax],
    ]) {
      if ((min && Number(min) < 0) || (max && Number(max) < 0)) {
        setError(`${label} must be non-negative.`);
        return;
      }
      if (min && max && Number(min) > Number(max)) {
        setError(`${label} start must be less than or equal to end.`);
        return;
      }
    }
    if (filters.sellQty && Number(filters.sellQty) < 0) {
      setError('Sell quantity must be non-negative.');
      return;
    }
    setError('');
    setPage(1);
    setApplied({ ...filters, business, location: allCompanies ? '' : filters.location });
  }

  return (
    <section className="stock-filter-card overflow-visible rounded-lg border border-[#dce3ed] bg-white shadow-sm">
      <header className="flex items-center justify-between border-b border-[#e5eaf1] px-3.5 py-3 text-[13px] font-medium text-[#17283e]">
        <span>Sales Image Report</span>
        <button type="button" className="btn btn-sm" onClick={() => setFiltersVisible((v) => !v)}>
          <Icon name={filtersVisible ? 'chevU' : 'chevD'} size={13} />
          {filtersVisible ? 'Hide Filters' : 'Show Filters'}
        </button>
      </header>
      {filtersVisible && (
      <form className="p-3.5" onSubmit={search}>
        {error && <div className="flash flash-err mb-3">{error}</div>}
        <div className="grid grid-cols-1 gap-x-5 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {/* Company (24-12-2026): pick the company, then its location. A new
              company clears the location, since the old one belongs to the
              previous company. All Companies uses every location. */}
          <SelectField label="Company">
            <MultiSelect
              mode="single"
              options={companyChoices}
              disabled={isCompanyLocked}
              value={business || ''}
              onChange={(value) => {
                if (!isCompanyLocked) setFilters((current) => ({ ...current, business: value || '', location: '' }));
              }}
              placeholder="Select Company"
            />
          </SelectField>

          <SelectField label="Location">
            <MultiSelect
              mode="single"
              options={locationChoices}
              disabled={isLocationLocked || allCompanies}
              value={isLocationLocked ? (location || locations.options[0]?.value || '') : (allCompanies ? '' : filters.location)}
              onChange={(value) => { if (!isLocationLocked) set('location', value || ''); }}
              placeholder={isLocationLocked ? (locations.options[0]?.label || 'Assigned Location') : 'All Locations'}
              loading={locations.loading}
              error={locations.error}
            />
          </SelectField>

          <SelectField label="Group Name">
            <MultiSelect
              mode="single"
              options={groups.options}
              value={filters.groupId}
              onChange={(value) => {
                setFilters((current) => ({ ...current, groupId: value, subGroupId: '', itemId: '' }));
              }}
              placeholder="Select..."
              loading={groups.loading}
              error={groups.error}
            />
          </SelectField>

          {/* <SelectField label="Subgroup Name">
            <MultiSelect
              mode="single"
              options={subgroupOptions}
              value={filters.subGroupId}
              onChange={(value) => setFilters((current) => ({ ...current, subGroupId: value, itemId: '' }))}
              placeholder="Select..."
              loading={subgroups.loading}
              error={subgroups.error}
            />
          </SelectField> */}

          <SelectField label="Items">
            <MultiSelect
              mode="single"
              options={items.options}
              value={filters.itemId}
              onChange={(value) => set('itemId', value)}
              placeholder="Select..."
              loading={items.loading}
              error={items.error}
            />
          </SelectField>

          <SelectField label={<>Date From <span className="text-red-600">*</span></>}>
            <input
              className="f-input !h-[30px] !rounded-md !text-[12px]"
              type="date"
              value={filters.fromDate}
              onChange={(event) => set('fromDate', event.target.value)}
              required
            />
          </SelectField>

          <SelectField label={<>Date To <span className="text-red-600">*</span></>}>
            <input
              className="f-input !h-[30px] !rounded-md !text-[12px]"
              type="date"
              value={filters.toDate}
              onChange={(event) => set('toDate', event.target.value)}
              required
            />
          </SelectField>

          <RangeField
            label="RSP Filter"
            min={filters.rspMin}
            max={filters.rspMax}
            onChange={(side, value) => setRange('rsp', side, value)}
          />

          <RangeField
            label="Purchase Rate Filter"
            min={filters.rateMin}
            max={filters.rateMax}
            onChange={(side, value) => setRange('rate', side, value)}
          />

          <RangeField
            label="QOH"
            min={filters.qohMin}
            max={filters.qohMax}
            onChange={(side, value) => setRange('qoh', side, value)}
          />

          <SelectField label="Age">
            <select
              className="f-input !h-[30px] !rounded-md !text-[12px]"
              value={filters.age}
              onChange={(event) => set('age', event.target.value)}
            >
              <option value="">Select...</option>
              <option value="0-30">0-30 days</option>
              <option value="31-60">31-60 days</option>
              <option value="61-90">61-90 days</option>
              <option value="91+">91+ days</option>
            </select>
          </SelectField>

          <SelectField label="Supplier">
            <MultiSelect
              mode="single"
              options={supplierChoices}
              value={filters.supplierId}
              onChange={(value) => set('supplierId', value)}
              placeholder="Select Supplier"
              loading={suppliers.loading}
              error={suppliers.error}
            />
          </SelectField>

          <SelectField label="Sell Qty">
            <input
              type="search"
              className="f-input !h-[30px] !rounded-md !text-[12px]"
              placeholder="Search by sell quantity."
              value={filters.sellQty}
              onChange={(event) => set('sellQty', event.target.value)}
              inputMode="decimal"
            />
          </SelectField>
        </div>

        <div className="mt-2 flex justify-center">
          <button
            type="submit"
            disabled={loading}
            className="flex h-[34px] min-w-[155px] items-center justify-center gap-2 rounded-md bg-[#707980] px-4 text-[13px] font-medium text-white hover:bg-[#5d666e]"
          >
            {loading ? <span className="spin" /> : <Icon name="search" size={15} />} Search
          </button>
        </div>
      </form>
      )}

      {applied && (
        <div className="border-t border-[#e5eaf1] p-3.5">
          {loading ? (
            <div className="dt-empty"><span className="spin" /></div>
          ) : result && result.rows.length ? (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <b className="text-[13px] text-ink">{result.total} items found</b>
                <span className="text-[12px] text-inkmuted">
                  Sell Qty {Number(result.totals.saleQty || 0).toLocaleString()} · Sales {Number(result.totals.saleAmount || 0).toFixed(2)}
                </span>
                <span className="flex-1" />
                <select
                  className="f-input !w-auto"
                  value={perPage}
                  onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1); }}
                  aria-label="Results per page"
                >
                  {[24, 48, 96].map((size) => <option key={size} value={size}>{size} / page</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {result.rows.map((row, index) => <ResultCard key={row._id} row={row} number={(page - 1) * perPage + index + 1} />)}
              </div>
              <div className="mt-3 flex items-center justify-end gap-2 text-[13px]">
                <button type="button" className="btn" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>
                  Previous
                </button>
                <span>Page {page} of {result.pages}</span>
                <button type="button" className="btn" onClick={() => setPage((current) => Math.min(result.pages, current + 1))} disabled={page >= result.pages}>
                  Next
                </button>
              </div>
            </>
          ) : (
            <div className="dt-empty">
              {!result?.sourceDocuments
                ? 'No sales documents were found for this business, date range, and location. Check the selected dates, location, and business.'
                : !result?.sourceLines
                  ? 'Sales documents were found, but they do not contain any item lines.'
                  : 'Sales items were found, but none match these filters. Try clearing some filters.'}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// 'use client';
// import ReportView from '@/components/ReportView';
// import { REPORT } from './fields';

// /* Reports -> Sales Person Report */

// export default function SalesPersonReportPage() {
//   return <ReportView spec={REPORT} />;
// }




'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import MultiSelect from '@/components/MultiSelect';
import { useOptions } from '@/components/useOptions';
import { useScope } from '@/components/ScopeContext';
import { download, printTable, toCsv, toXlsHtml } from '@/lib/format';
import { REPORT } from './fields';

const EMPTY_FILTERS = {
  location: '',
  fromDate: '',
  toDate: '',
  transactionType: 'both',
  salesPersonIds: [],
  groupId: '',
  subGroupId: '',
  itemId: '',
};

function localDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function defaultFilters() {
  const today = new Date();
  const previousMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const previousMonthLastDay = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
  previousMonth.setDate(Math.min(today.getDate(), previousMonthLastDay));
  return {
    ...EMPTY_FILTERS,
    fromDate: localDate(previousMonth),
    toDate: localDate(today),
  };
}

const numberFormat = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const amount = (value) => numberFormat.format(Number(value) || 0);

function totalsOf(rows) {
  return rows.reduce((totals, row) => {
    totals.saleQty += Number(row.saleQty) || 0;
    totals.taxable += Number(row.taxable) || 0;
    totals.returnQty += Number(row.returnQty) || 0;
    totals.netQty += Number(row.netQty) || 0;
    totals.saleValue += Number(row.saleValue) || 0;
    totals.returnValue += Number(row.returnValue) || 0;
    totals.netValue += Number(row.netValue) || 0;
    return totals;
  }, {
    saleQty: 0,
    taxable: 0,
    returnQty: 0,
    netQty: 0,
    saleValue: 0,
    returnValue: 0,
    netValue: 0,
  });
}

function cellValue(row, column) {
  if (column.numeric) return amount(row[column.key]);
  return row[column.key] ?? '';
}

function rowsForExport(rows, columns, totals) {
  return [
    ...rows.map((row) => columns.map((column) => cellValue(row, column))),
    columns.map((column, index) => {
      if (index === 0) return 'Total';
      if (column.key === 'salesPerson' || column.key === 'billNo') return '';
      return column.numeric ? amount(totals[column.key]) : '';
    }),
  ];
}

export default function SalesPersonReportPage() {
  const { finYear } = useScope();
  const [draft, setDraft] = useState(defaultFilters);
  const [applied, setApplied] = useState(defaultFilters);
  const [ready, setReady] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('general');
  const [groupByLocation, setGroupByLocation] = useState(true);
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState(() => new Set(
    [...REPORT.generalColumns, ...REPORT.billwiseColumns].map((column) => column.key)
  ));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const [salesPersonSearch, setSalesPersonSearch] = useState('');
  const [groupSearch, setGroupSearch] = useState('');
  const [subGroupSearch, setSubGroupSearch] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const locationOptions = useOptions('companylocations', '', true, null, { includeScope: false });
  const salesPersonOptions = useOptions('salesperson', salesPersonSearch, true, null, { includeScope: false });
  const agentOptions = useOptions('agent', salesPersonSearch, true, null, { includeScope: false });
  const groupOptions = useOptions('product/group-parent', groupSearch, true, null, { includeScope: false });
  const subGroupParams = useMemo(
    () => (draft.groupId ? { parentId: draft.groupId } : null),
    [draft.groupId]
  );
  const subGroupOptions = useOptions(
    'product/group',
    subGroupSearch,
    Boolean(draft.groupId),
    subGroupParams,
    { includeScope: false }
  );
  const itemParams = useMemo(() => {
    const params = {};
    if (draft.subGroupId) params.groupId = draft.subGroupId;
    else if (draft.groupId) params.parentGroupId = draft.groupId;
    return Object.keys(params).length ? params : null;
  }, [draft.groupId, draft.subGroupId]);
  const itemOptions = useOptions(
    'item',
    itemSearch,
    true,
    itemParams,
    { includeScope: false }
  );

  const locationChoices = useMemo(() => [
    { value: '', label: 'All Locations' },
    ...locationOptions.options,
  ], [locationOptions.options]);
  const salesPersonChoices = useMemo(() => {
    const unique = new Map();
    [...salesPersonOptions.options, ...agentOptions.options].forEach((option) => {
      if (!unique.has(String(option.value))) unique.set(String(option.value), option);
    });
    return [
      { value: 'ALL', label: 'ALL [ALL]' },
      ...unique.values(),
    ];
  }, [salesPersonOptions.options, agentOptions.options]);
  const groupChoices = useMemo(() => [
    { value: '', label: 'All Groups' },
    ...groupOptions.options,
  ], [groupOptions.options]);
  const subGroupChoices = useMemo(() => [
    { value: '', label: 'All Sub Groups' },
    ...subGroupOptions.options,
  ], [subGroupOptions.options]);
  const itemChoices = useMemo(() => [
    { value: '', label: 'All Items' },
    ...itemOptions.options,
  ], [itemOptions.options]);

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    const id = ++requestId.current;
    const controller = new AbortController();
    const params = new URLSearchParams({
      fromDate: applied.fromDate,
      toDate: applied.toDate,
      transactionType: applied.transactionType,
      salesPersonIds: applied.salesPersonIds.join(','),
      groupId: applied.groupId,
      subGroupId: applied.subGroupId,
      itemId: applied.itemId,
      finYear: finYear || '',
      allLocations: applied.location ? '0' : '1',
      location: applied.location || '',
    });
    setLoading(true);
    setError('');
    setData(null);
    fetch(`/api/reports/sales-person?${params}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Could not load the Sales Person report.');
        return result;
      })
      .then((result) => {
        if (id === requestId.current) setData(result);
      })
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return;
        if (id === requestId.current) setError(requestError.message || 'Could not load the Sales Person report.');
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
    return () => controller.abort();
  }, [ready, applied, finYear]);

  const columns = activeTab === 'general' ? REPORT.generalColumns : REPORT.billwiseColumns;
  const shownColumns = columns.filter((column) => visibleColumns.has(column.key));
  const sourceRows = activeTab === 'general'
    ? (data?.generalRows || [])
    : (data?.billRows || []);
  const filteredRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return sourceRows;
    return sourceRows.filter((row) => [
      row.locationName,
      row.salesPerson,
      row.billNo,
      row.recordType,
      row.date,
    ].some((value) => String(value ?? '').toLocaleLowerCase().includes(term)));
  }, [sourceRows, search]);
  const totals = useMemo(() => totalsOf(filteredRows), [filteredRows]);
  const salesPersonCount = new Set(filteredRows.map((row) => row.salesPersonKey).filter(Boolean)).size;
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const exportRows = rowsForExport(filteredRows, shownColumns, totals);

  useEffect(() => {
    setPage(1);
  }, [search, pageSize, activeTab, applied]);

  function changeDraft(key, value) {
    setDraft((current) => {
      const next = { ...current, [key]: value };
      if (key === 'groupId') {
        next.subGroupId = '';
        next.itemId = '';
      } else if (key === 'subGroupId') {
        next.itemId = '';
      }
      return next;
    });
  }

  function applyFilters(event) {
    event.preventDefault();
    if (!draft.fromDate || !draft.toDate) {
      setError('Date From and Date To are required.');
      return;
    }
    if (draft.fromDate > draft.toDate) {
      setError('Date From must not be after Date To.');
      return;
    }
    setApplied({ ...draft, salesPersonIds: [...draft.salesPersonIds] });
    setPage(1);
  }

  function resetFilters() {
    const defaults = defaultFilters();
    setDraft(defaults);
    setApplied(defaults);
    setSearch('');
    setPage(1);
  }

  function exportFile(kind) {
    const headers = shownColumns.map((column) => column.label);
    if (kind === 'csv') {
      download('sales-person-report.csv', toCsv(headers, exportRows), 'text/csv');
    } else {
      download(
        'sales-person-report.xls',
        toXlsHtml(REPORT.title, headers, exportRows),
        'application/vnd.ms-excel'
      );
    }
  }

  function printReport() {
    printTable(
      REPORT.title,
      shownColumns.map((column) => column.label),
      exportRows
    );
  }

  const optionErrors = [
    locationOptions.error,
    salesPersonOptions.error,
    agentOptions.error,
    groupOptions.error,
    subGroupOptions.error,
    itemOptions.error,
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      <section className="overflow-visible rounded-lg border border-line bg-white shadow-sm">
        <button
          type="button"
          className="flex w-full items-center justify-between px-4 py-3 text-left"
          onClick={() => setFiltersOpen((open) => !open)}
          aria-expanded={filtersOpen}
        >
          <span className="font-semibold text-ink">Sales Person Report Filters</span>
          <span className="text-sm text-inkmuted">{filtersOpen ? 'Hide' : 'Show'}</span>
        </button>
        {filtersOpen && (
          <form onSubmit={applyFilters} className="border-t border-line p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-1 text-xs font-medium text-inkmuted">
                <span>Business Location</span>
                <MultiSelect
                  mode="single"
                  options={locationChoices}
                  value={draft.location}
                  onChange={(value) => changeDraft('location', value)}
                  placeholder="All Locations"
                  loading={locationOptions.loading}
                  error={locationOptions.error}
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-inkmuted">
                <span>Date From *</span>
                <input className="f-input" type="date" required value={draft.fromDate} onChange={(event) => changeDraft('fromDate', event.target.value)} />
              </label>
              <label className="space-y-1 text-xs font-medium text-inkmuted">
                <span>Date To *</span>
                <input className="f-input" type="date" required value={draft.toDate} onChange={(event) => changeDraft('toDate', event.target.value)} />
              </label>
              <label className="space-y-1 text-xs font-medium text-inkmuted">
                <span>Transaction Type *</span>
                <select className="f-input" value={draft.transactionType} onChange={(event) => changeDraft('transactionType', event.target.value)}>
                  <option value="both">Both</option>
                  <option value="sales">Sales Only</option>
                  <option value="returns">Sales Return Only</option>
                </select>
              </label>
              <label className="space-y-1 text-xs font-medium text-inkmuted">
                <span>Sales Person</span>
                <MultiSelect
                  mode="multi"
                  options={salesPersonChoices}
                  value={draft.salesPersonIds}
                  onChange={(value) => changeDraft('salesPersonIds', value)}
                  placeholder="All Sales Persons"
                  loading={salesPersonOptions.loading || agentOptions.loading}
                  error={salesPersonOptions.error || agentOptions.error}
                  onSearch={setSalesPersonSearch}
                  maxOptions={200}
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-inkmuted">
                <span>Group</span>
                <MultiSelect
                  mode="single"
                  options={groupChoices}
                  value={draft.groupId}
                  onChange={(value) => changeDraft('groupId', value)}
                  placeholder="All Groups"
                  loading={groupOptions.loading}
                  error={groupOptions.error}
                  onSearch={setGroupSearch}
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-inkmuted">
                <span>Sub Group</span>
                <MultiSelect
                  mode="single"
                  options={subGroupChoices}
                  value={draft.subGroupId}
                  onChange={(value) => changeDraft('subGroupId', value)}
                  placeholder="All Sub Groups"
                  disabled={!draft.groupId}
                  loading={subGroupOptions.loading}
                  error={subGroupOptions.error}
                  onSearch={setSubGroupSearch}
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-inkmuted">
                <span>Item</span>
                <MultiSelect
                  mode="single"
                  options={itemChoices}
                  value={draft.itemId}
                  onChange={(value) => changeDraft('itemId', value)}
                  placeholder="All Items"
                  loading={itemOptions.loading}
                  error={itemOptions.error}
                  onSearch={setItemSearch}
                />
              </label>
            </div>
            {optionErrors.length > 0 && (
              <p className="mt-3 text-sm text-danger">{[...new Set(optionErrors)].join(' ')}</p>
            )}
            {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" onClick={resetFilters}>Reset</button>
              <button type="submit" className="btn btn-primary">Search</button>
            </div>
          </form>
        )}
      </section>

      <div className="flex flex-wrap gap-2 border-b border-line">
        {REPORT.tabs.map((tab) => (
          <button
            type="button"
            key={tab.key}
            className={`border-b-2 px-4 py-2 text-sm font-medium ${activeTab === tab.key ? 'border-brand text-brand' : 'border-transparent text-inkmuted hover:text-ink'}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ['Sales Persons', String(salesPersonCount)],
          ['Net Qty', amount(totals.netQty)],
          ['Sale Value', amount(totals.saleValue)],
          ['Return Value', amount(totals.returnValue)],
          ['Net Value', amount(totals.netValue)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-line bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-inkmuted">{label}</p>
            <p className="mt-1 text-xl font-semibold text-ink">{value}</p>
          </div>
        ))}
      </section>

      <section className="overflow-hidden rounded-lg border border-line bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-xs text-inkmuted">
              Rows
              <select className="f-input !w-auto" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
                {REPORT.pageSizes.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            <div className="relative">
              <button type="button" className="btn btn-secondary" onClick={() => setColumnsOpen((open) => !open)}>Columns</button>
              {columnsOpen && (
                <div className="absolute left-0 top-full z-30 mt-1 max-h-72 w-56 overflow-auto rounded border border-line bg-white p-2 shadow-lg">
                  {columns.map((column) => (
                    <label key={column.key} className="flex items-center gap-2 px-2 py-1.5 text-xs text-ink">
                      <input
                        type="checkbox"
                        checked={visibleColumns.has(column.key)}
                        onChange={(event) => setVisibleColumns((current) => {
                          if (!event.target.checked && shownColumns.length === 1) return current;
                          const next = new Set(current);
                          if (event.target.checked) next.add(column.key);
                          else next.delete(column.key);
                          return next;
                        })}
                      />
                      {column.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => exportFile('csv')}>Export CSV</button>
            <button type="button" className="btn btn-secondary" onClick={() => exportFile('excel')}>Export Excel</button>
            <button type="button" className="btn btn-secondary" onClick={printReport}>Print</button>
            {activeTab === 'general' && (
              <button type="button" className="btn btn-secondary" onClick={() => setGroupByLocation((value) => !value)}>
                {groupByLocation ? 'Ungroup location' : 'Group by location'}
              </button>
            )}
          </div>
          <input
            type="search"
            className="f-input !w-56"
            placeholder="Search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {error && !filtersOpen && <p role="alert" className="px-4 pt-3 text-sm text-danger">{error}</p>}
        {loading && <p className="px-4 py-3 text-sm text-inkmuted">Loading report...</p>}
        {!loading && !error && !data && <p className="px-4 py-3 text-sm text-inkmuted">No report data.</p>}
        {!loading && data && (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-sm">
                <thead className="bg-[#f5f7fa] text-left text-xs font-semibold text-inkmuted">
                  <tr>{shownColumns.map((column) => <th key={column.key} className="whitespace-nowrap border-b border-line px-3 py-2">{column.label}</th>)}</tr>
                </thead>
                <tbody>
                  {pageRows.length === 0 && (
                    <tr><td className="px-3 py-6 text-center text-inkmuted" colSpan={Math.max(1, shownColumns.length)}>No records found.</td></tr>
                  )}
                  {pageRows.map((row, index) => {
                    const previous = pageRows[index - 1];
                    const showLocation = activeTab === 'general'
                      && groupByLocation
                      && (!previous || previous.locationName !== row.locationName);
                    return (
                      <FragmentRows
                        key={row._id || `${row.locationName}-${row.salesPersonKey}-${index}`}
                        showLocation={showLocation}
                        locationName={row.locationName}
                        row={row}
                        columns={shownColumns}
                      />
                    );
                  })}
                </tbody>
                <tfoot className="bg-[#f5f7fa] font-semibold text-ink">
                  <tr>
                    {shownColumns.map((column, index) => (
                      <td key={column.key} className="whitespace-nowrap border-t border-line px-3 py-2">
                        {index === 0
                          ? 'Total'
                          : (column.numeric ? amount(totals[column.key]) : '')}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2 text-xs text-inkmuted">
              <span>{filteredRows.length ? `${(currentPage - 1) * pageSize + 1}-${Math.min(currentPage * pageSize, filteredRows.length)} of ${filteredRows.length}` : '0 records'}</span>
              <div className="flex gap-2">
                <button type="button" className="btn btn-secondary" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button>
                <span className="self-center">Page {currentPage} of {pageCount}</span>
                <button type="button" className="btn btn-secondary" disabled={currentPage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>Next</button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function FragmentRows({ showLocation, locationName, row, columns }) {
  return (
    <>
      {showLocation && (
        <tr className="bg-[#eaf5ee] text-xs font-semibold uppercase text-[#286344]">
          <td colSpan={Math.max(1, columns.length)} className="px-3 py-2">{locationName}</td>
        </tr>
      )}
      <tr className="border-b border-line last:border-b-0">
        {columns.map((column) => (
          <td key={column.key} className="whitespace-nowrap px-3 py-2 text-ink">
            {cellValue(row, column)}
          </td>
        ))}
      </tr>
    </>
  );
}

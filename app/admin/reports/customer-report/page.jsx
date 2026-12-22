'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LuBuilding2,
  LuCalendar,
  LuFileSpreadsheet,
  LuFilter,
  LuIndianRupee,
  LuLoaderCircle,
  LuPrinter,
  LuReceipt,
  LuRotateCcw,
  LuSearch,
  LuTrendingUp,
  LuUserCheck,
  LuUserRound,
  LuUsers,
  LuWallet,
  LuX,
} from 'react-icons/lu';
import { useScope } from '@/components/ScopeContext';
import { useOptions } from '@/components/useOptions';
import Icon from '@/components/Icon';
import { download, printTable, toCsv, XLSX_MIME } from '@/lib/format';
import * as XLSX from 'xlsx';

const PAGE_SIZE = 25;

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const amount = (value) => new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(Number(value) || 0);

const integer = (value) => new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
}).format(Number(value) || 0);

function dateText(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date).replaceAll('/', '-');
}

function formatName(customer) {
  const name = customer?.name || customer?.customerName || '';
  const code = customer?.code || '';
  const contactId = customer?.contactId || '';
  return `${name}${code ? ` (${code})` : ''}${contactId && contactId !== code ? ` (${contactId})` : ''}`;
}

function KpiTile({ label, value, sub, icon: IconComp, tone = 'brand' }) {
  const tones = {
    brand: { bar: 'bg-brand', iconBg: 'bg-[#eef3fc] text-brand' },
    green: { bar: 'bg-[#0f9d57]', iconBg: 'bg-okgreenbg text-okgreen' },
    blue: { bar: 'bg-brand-link', iconBg: 'bg-[#eef3fc] text-brand-link' },
    amber: { bar: 'bg-warnyellow', iconBg: 'bg-[#fef7e0] text-[#9a7300]' },
    red: { bar: 'bg-danger', iconBg: 'bg-[#fdecec] text-danger' },
    ink: { bar: 'bg-ink', iconBg: 'bg-pillgrey text-ink' },
  };
  const t = tones[tone] || tones.brand;

  return (
    <div className="card relative overflow-hidden">
      <div className={`h-[3px] w-full ${t.bar}`} />
      <div className="flex items-start justify-between gap-2 px-3.5 py-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-inkmuted">{label}</p>
          <p className="mt-1 whitespace-nowrap text-[16px] font-extrabold tabular-nums leading-tight text-ink">{value}</p>
          {sub ? <p className="mt-1 text-[11.5px] font-medium text-inkmuted">{sub}</p> : null}
        </div>
        {IconComp ? (
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${t.iconBg}`}>
            <IconComp size={15} />
          </span>
        ) : null}
      </div>
    </div>
  );
}

function DetailList({ rows }) {
  return (
    <dl className="divide-y divide-line text-[13px]">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-start justify-between gap-4 py-2">
          <dt className="font-semibold text-inkmuted">{label}</dt>
          <dd className="text-right font-semibold text-ink">{value || '-'}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function CustomerReportPage() {
  const { business, location, finYear, businessReady, locationReady, isLocationLocked } = useScope();
  const locationOptions = useOptions('companylocations');

  const [defaultToday] = useState(() => todayIso());
  const [filtersVisible, setFiltersVisible] = useState(true);
  const [filterLocation, setFilterLocation] = useState(() => (isLocationLocked ? (location || '') : ''));
  const [fromDate, setFromDate] = useState(defaultToday);
  const [toDate, setToDate] = useState(defaultToday);
  const [billNo, setBillNo] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [activity, setActivity] = useState('all');

  const [query, setQuery] = useState('');
  const [options, setOptions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeOption, setActiveOption] = useState(-1);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [applied, setApplied] = useState(() => ({
    location: isLocationLocked ? (location || '') : '',
    fromDate: defaultToday,
    toDate: defaultToday,
    billNo: '',
    itemSearch: '',
    activity: 'all',
    customerId: '',
    q: '',
  }));

  const [activeTab, setActiveTab] = useState('customers');
  const [pages, setPages] = useState({ customers: 1, bills: 1, items: 1 });
  const [cache, setCache] = useState({});
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState('');
  const [validation, setValidation] = useState('');
  const [error, setError] = useState('');

  const inputRef = useRef(null);
  const summaryRequestId = useRef(0);
  const reportRequestId = useRef(0);
  const lastBusiness = useRef(business);

  useEffect(() => {
    const nextLoc = isLocationLocked ? (location || '') : '';
    setFilterLocation(nextLoc);
    setApplied((cur) => ({ ...cur, location: nextLoc }));
  }, [isLocationLocked, location]);

  const buildQueryString = useCallback((f) => {
    const p = new URLSearchParams({
      business: business || '',
      location: f.location || '',
      finYear: finYear || '',
    });
    if (f.customerId) p.set('customerId', f.customerId);
    else if (f.q) p.set('q', f.q);
    if (f.fromDate) p.set('fromDate', f.fromDate);
    if (f.toDate) p.set('toDate', f.toDate);
    if (!f.fromDate && !f.toDate) p.set('allTime', '1');
    if (f.billNo) p.set('billNo', f.billNo);
    if (f.itemSearch) p.set('itemSearch', f.itemSearch);
    if (f.activity && f.activity !== 'all') p.set('activity', f.activity);
    return p.toString();
  }, [business, finYear]);

  const scopeQuery = useMemo(() => buildQueryString(applied), [applied, buildQueryString]);
  const scopeKey = `${business}|${finYear}|${applied.location}|${applied.customerId}|${applied.q}|${applied.fromDate}|${applied.toDate}|${applied.billNo}|${applied.itemSearch}|${applied.activity}`;
  const cacheKey = `${scopeKey}:${activeTab}:${pages[activeTab]}`;
  const data = cache[cacheKey] || null;

  const request = useCallback(async (url, signal) => {
    const response = await fetch(url, { cache: 'no-store', ...(signal ? { signal } : {}) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'The request failed.');
    return result;
  }, []);

  const loadSummary = useCallback(async (customerId, f) => {
    if (!business || !customerId) {
      setSummary(null);
      return;
    }
    const requestId = ++summaryRequestId.current;
    setSummaryLoading(true);
    try {
      const qs = buildQueryString({ ...f, customerId });
      const result = await request(`/api/reports/customer-report/summary?${qs}`);
      if (requestId === summaryRequestId.current) {
        setSummary(result);
      }
    } catch (loadError) {
      if (requestId === summaryRequestId.current) {
        setSummary(null);
        setError(loadError.message || 'Unable to load customer details.');
      }
    } finally {
      if (requestId === summaryRequestId.current) setSummaryLoading(false);
    }
  }, [business, buildQueryString, request]);

  const loadTab = useCallback(async (tab, page, f = applied) => {
    if (!business) return;
    const requestId = ++reportRequestId.current;
    const qs = buildQueryString(f);
    const key = `${business}|${finYear}|${f.location}|${f.customerId}|${f.q}|${f.fromDate}|${f.toDate}|${f.billNo}|${f.itemSearch}|${f.activity}:${tab}:${page}`;
    setLoading(true);
    setError('');
    try {
      const endpoint = tab === 'customers' ? 'customers' : tab === 'bills' ? 'bills' : 'items';
      const result = await request(
        `/api/reports/customer-report/${endpoint}?${qs}&page=${page}&pageSize=${PAGE_SIZE}`
      );
      setCache((current) => ({ ...current, [key]: result }));
    } catch (loadError) {
      if (requestId === reportRequestId.current) {
        setError(loadError.message || 'Unable to load the report.');
      }
    } finally {
      if (requestId === reportRequestId.current) setLoading(false);
    }
  }, [applied, buildQueryString, business, finYear, request]);

  useEffect(() => {
    if (!businessReady || !locationReady || !business) return;
    if (lastBusiness.current !== business) {
      lastBusiness.current = business;
      const today = todayIso();
      setSelected(null);
      setSummary(null);
      setQuery('');
      setFromDate(today);
      setToDate(today);
      setActiveTab('customers');
      const resetFilters = {
        location: filterLocation || '',
        fromDate: today,
        toDate: today,
        billNo: '',
        itemSearch: '',
        activity: 'all',
        customerId: '',
        q: '',
      };
      setApplied(resetFilters);
      setCache({});
      setPages({ customers: 1, bills: 1, items: 1 });
      loadTab('customers', 1, resetFilters);
      return;
    }
    setCache({});
    setPages({ customers: 1, bills: 1, items: 1 });
    loadTab(activeTab, 1, applied);
    if (applied.customerId) {
      loadSummary(applied.customerId, applied);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessReady, locationReady, business, finYear]);

  useEffect(() => {
    const term = query.trim();
    if (!business || term.length < 2 || (selected && term === formatName(selected))) {
      setOptions([]);
      setSearchLoading(false);
      setSearchError('');
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      setSearchError('');
      try {
        const result = await request(
          `/api/reports/customers/search?business=${encodeURIComponent(business)}&q=${encodeURIComponent(term)}&limit=30`,
          controller.signal
        );
        if (!controller.signal.aborted) {
          setOptions(Array.isArray(result) ? result : result.rows || []);
          setActiveOption(-1);
        }
      } catch (searchFailure) {
        if (!controller.signal.aborted) {
          setOptions([]);
          setSearchError(searchFailure.message || 'Unable to search customers.');
        }
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [business, query, request, selected]);

  const pushViewHistory = useCallback((customerId, tab) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (customerId) url.searchParams.set('customerId', customerId);
    else url.searchParams.delete('customerId');
    if (tab && tab !== 'customers') url.searchParams.set('tab', tab);
    else url.searchParams.delete('tab');
    const nextUrl = url.pathname + (url.search ? url.search : '');
    if (nextUrl !== window.location.pathname + window.location.search) {
      window.history.pushState({ customerId: customerId || '', tab: tab || 'customers' }, '', nextUrl);
    }
  }, []);

  const applyAndLoad = (nextApplied, targetTab = activeTab, { pushHistory = true } = {}) => {
    setValidation('');
    setApplied(nextApplied);
    setCache({});
    setPages({ customers: 1, bills: 1, items: 1 });
    setActiveTab(targetTab);
    if (pushHistory) pushViewHistory(nextApplied.customerId, targetTab);
    loadTab(targetTab, 1, nextApplied);
    if (nextApplied.customerId) {
      loadSummary(nextApplied.customerId, nextApplied);
    } else {
      setSummary(null);
    }
  };

  useEffect(() => {
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const cid = sp.get('customerId') || '';
      const tab = sp.get('tab') || 'customers';
      if (!cid) {
        setSelected(null);
        setSummary(null);
        setQuery('');
      }
      const nextApplied = { ...applied, customerId: cid };
      setApplied(nextApplied);
      setActiveTab(tab);
      setPages((current) => ({ ...current, [tab]: 1 }));
      loadTab(tab, 1, nextApplied);
      if (cid) loadSummary(cid, nextApplied);
      else setSummary(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [applied, loadSummary, loadTab]);

  const selectCustomer = (customer, switchTab = null) => {
    setSelected(customer);
    setQuery(formatName(customer));
    setDropdownOpen(false);
    const nextApplied = {
      ...applied,
      location: filterLocation || '',
      fromDate,
      toDate,
      billNo: billNo.trim(),
      itemSearch: itemSearch.trim(),
      activity,
      customerId: customer.id,
      q: '',
    };
    applyAndLoad(nextApplied, switchTab || activeTab);
  };

  const clearSelectedCustomer = () => {
    setSelected(null);
    setSummary(null);
    setQuery('');
    const nextApplied = {
      ...applied,
      customerId: '',
      q: '',
    };
    applyAndLoad(nextApplied, 'customers');
  };

  const runSearch = () => {
    if (fromDate && toDate && new Date(fromDate) > new Date(toDate)) {
      setValidation('Date From cannot be after Date To.');
      return;
    }
    const nextApplied = {
      location: filterLocation || '',
      fromDate,
      toDate,
      billNo: billNo.trim(),
      itemSearch: itemSearch.trim(),
      activity,
      customerId: selected?.id || '',
      q: selected ? '' : query.trim(),
    };
    applyAndLoad(nextApplied, activeTab);
  };

  const reset = () => {
    summaryRequestId.current += 1;
    reportRequestId.current += 1;
    const today = todayIso();
    setQuery('');
    setOptions([]);
    setSelected(null);
    setSummary(null);
    const nextLoc = isLocationLocked ? (location || '') : '';
    setFilterLocation(nextLoc);
    setFromDate(today);
    setToDate(today);
    setBillNo('');
    setItemSearch('');
    setActivity('all');
    setValidation('');
    setSearchError('');
    setError('');
    setDropdownOpen(false);
    const nextApplied = {
      location: nextLoc,
      fromDate: today,
      toDate: today,
      billNo: '',
      itemSearch: '',
      activity: 'all',
      customerId: '',
      q: '',
    };
    applyAndLoad(nextApplied, 'customers');
  };

  const viewAllTime = () => {
    setFromDate('');
    setToDate('');
    const nextApplied = {
      ...applied,
      location: filterLocation || '',
      fromDate: '',
      toDate: '',
      billNo: billNo.trim(),
      itemSearch: itemSearch.trim(),
      activity,
      customerId: selected?.id || '',
      q: selected ? '' : query.trim(),
    };
    applyAndLoad(nextApplied, activeTab);
  };

  const changeTab = (tab) => {
    setActiveTab(tab);
    pushViewHistory(applied.customerId, tab);
    const key = `${scopeKey}:${tab}:1`;
    setPages((current) => ({ ...current, [tab]: 1 }));
    if (!cache[key]) loadTab(tab, 1, applied);
  };

  const changePage = (page) => {
    setPages((current) => ({ ...current, [activeTab]: page }));
    const key = `${scopeKey}:${activeTab}:${page}`;
    if (!cache[key]) loadTab(activeTab, page, applied);
  };

  async function runExport(kind) {
    if (exporting || !business) return;
    const win = kind === 'print' ? window.open('', '_blank') : null;
    if (kind === 'print' && !win) {
      setError('Allow pop-ups for this site and press Print again.');
      return;
    }
    if (win) {
      win.document.write('<p style="font-family:Arial;padding:20px">Preparing print...</p>');
      win.document.close();
    }
    setExporting(kind);
    try {
      const endpoint = activeTab === 'customers' ? 'customers' : activeTab === 'bills' ? 'bills' : 'items';
      const result = await request(
        `/api/reports/customer-report/${endpoint}?${scopeQuery}&page=1&pageSize=100&export=1`
      );
      const exportRows = result.records || [];
      let headers = [];
      let matrix = [];

      if (activeTab === 'customers') {
        headers = [
          'Customer Name', 'Code', 'Contact ID', 'Mobile', 'City', 'State', 'GSTIN',
          'First Sale Date', 'First Sale Location', 'Last Visit Date', 'Last Visit Location',
          'Bills', 'Returns', 'Qty', 'Bill Value', 'Taxable Value', 'Tax', 'Returns Value', 'Net Sales', 'Paid', 'Due',
        ];
        matrix = exportRows.map((row) => [
          row.customerName || '',
          row.code || '',
          row.contactId || '',
          row.mobile || '',
          row.city || '',
          row.state || '',
          row.gstin || '',
          dateText(row.firstSaleDate),
          row.firstSaleLocation || '',
          dateText(row.lastVisitDate),
          row.lastVisitLocation || '',
          row.billCount || 0,
          row.returnsCount || 0,
          amount(row.qty),
          amount(row.billValue),
          amount(row.taxableValue),
          amount(row.tax),
          amount(row.returnsValue),
          amount(row.netSales),
          amount(row.paid),
          amount(row.due),
        ]);
      } else if (activeTab === 'bills') {
        headers = ['Location', 'Inv No', 'Date', 'Customer', 'Mobile', 'Qty', 'Bill Value', 'Taxable Value', 'Tax', 'Paid', 'Due'];
        matrix = exportRows.map((row) => [
          row.location || '',
          row.invNo || '',
          dateText(row.date),
          row.customerName || '',
          row.customerMobile || '',
          amount(row.qty),
          amount(row.billValue),
          amount(row.taxableValue),
          amount(row.tax),
          amount(row.paid),
          amount(row.due),
        ]);
      } else {
        headers = ['Location', 'Inv No', 'Date', 'Customer', 'Item Name', 'Qty', 'Rate', 'Taxable Value', 'Tax', 'Amount'];
        matrix = exportRows.map((row) => [
          row.location || '',
          row.invNo || '',
          dateText(row.date),
          row.customerName || '',
          row.itemName || '',
          amount(row.qty),
          amount(row.rate),
          amount(row.taxableValue),
          amount(row.tax),
          amount(row.amount),
        ]);
      }

      if (kind === 'csv') {
        download(`customer-report-${activeTab}.csv`, toCsv(headers, matrix), 'text/csv');
      } else if (kind === 'xls') {
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet([headers, ...matrix]);
        const sheetName = activeTab === 'customers' ? 'All Customers' : activeTab === 'bills' ? 'Bills' : 'Items';
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
        download(`customer-report-${activeTab}.xlsx`, XLSX.write(wb, { type: 'array', bookType: 'xlsx' }), XLSX_MIME);
      } else {
        const title = activeTab === 'customers' ? 'All Customers' : activeTab === 'bills' ? 'Bill Wise' : 'Item Wise';
        printTable(`Customer Report (${title})`, headers, matrix, win);
      }
    } catch (e) {
      if (win) win.close();
      setError(e.message || 'Unable to export customer report.');
    } finally {
      setExporting('');
    }
  }

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setDropdownOpen(true);
      setActiveOption((index) => Math.min(index + 1, options.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveOption((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && dropdownOpen && activeOption >= 0) {
      event.preventDefault();
      selectCustomer(options[activeOption]);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      setDropdownOpen(false);
      runSearch();
    } else if (event.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  const rows = data?.records || [];
  const totals = data?.totals || {};
  const customersTabTotals = cache[`${scopeKey}:customers:1`]?.totals || null;
  const billsTabTotals = cache[`${scopeKey}:bills:1`]?.totals || null;
  const kpiSource = activeTab === 'customers' ? totals : (customersTabTotals || totals);
  const totalPages = Math.max(1, data?.totalPages || 1);
  const currentPage = pages[activeTab];
  const totalRecords = data?.totalRecords ?? 0;
  const startRecord = totalRecords === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endRecord = Math.min(currentPage * PAGE_SIZE, totalRecords);

  return (
    <main className="space-y-4 p-4 md:p-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-extrabold tracking-tight text-ink">Customer Details Report</h1>
          <p className="text-[12.5px] text-inkmuted">
            All-customer summary, bill-wise register, and item-wise breakdown with reconciled totals.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {applied.fromDate || applied.toDate ? (
            <span className="pill pill-grey inline-flex items-center gap-1.5">
              <LuCalendar size={12} /> {dateText(applied.fromDate)} to {dateText(applied.toDate)}
            </span>
          ) : null}
          {finYear ? <span className="pill pill-blue">FY {finYear}</span> : null}
          {selected ? (
            <button
              type="button"
              onClick={clearSelectedCustomer}
              className="pill pill-blue inline-flex cursor-pointer items-center gap-1.5 hover:opacity-85"
            >
              <LuUserCheck size={12} /> {formatName(selected)} <LuX size={12} />
            </button>
          ) : (
            <span className="pill pill-green inline-flex items-center gap-1.5">
              <LuUsers size={12} /> All Customers
            </span>
          )}
        </div>
      </div>

      {/* Filters Card */}
      <section className="card">
        <div className="card-head">
          <span className="card-title">
            <LuFilter size={15} className="text-brand" /> Report Filters
          </span>
          <button
            type="button"
            onClick={() => setFiltersVisible((v) => !v)}
            className="btn ml-auto !h-[30px] !px-2.5 !text-[12px]"
          >
            <Icon name={filtersVisible ? 'chevU' : 'chevD'} size={13} />
            {filtersVisible ? 'Hide Filters' : 'Show Filters'}
          </button>
        </div>

        {filtersVisible && (
          <div className="card-body">
            <div className="form-grid-4">
              <div className="relative min-w-0">
                <label htmlFor="customer-search" className="f-label">
                  <span className="inline-flex items-center gap-1.5"><LuUserRound size={13} className="text-inkmuted" /> Customer (Optional)</span>
                </label>
                <div className="relative">
                  <input
                    ref={inputRef}
                    id="customer-search"
                    type="text"
                    value={query}
                    autoComplete="off"
                    placeholder="All customers or search..."
                    aria-expanded={dropdownOpen}
                    aria-controls="customer-options"
                    aria-autocomplete="list"
                    onFocus={() => setDropdownOpen(true)}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      if (selected) setSelected(null);
                      setOptions([]);
                      setActiveOption(-1);
                      setValidation('');
                      setDropdownOpen(true);
                    }}
                    onKeyDown={handleKeyDown}
                    className="f-input pr-8"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear customer search"
                      onClick={() => {
                        setQuery('');
                        setSelected(null);
                        setOptions([]);
                        setDropdownOpen(false);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-inkmuted hover:text-ink"
                    >
                      <LuX size={14} />
                    </button>
                  )}
                </div>

                {dropdownOpen && query.trim().length >= 2 && (
                  <div id="customer-options" role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-line bg-white shadow-pop">
                    {searchLoading && (
                      <div className="flex items-center gap-2 px-3 py-3 text-sm text-inkmuted">
                        <LuLoaderCircle className="animate-spin" size={16} /> Searching customers...
                      </div>
                    )}
                    {!searchLoading && searchError && <p className="px-3 py-3 text-sm text-danger">{searchError}</p>}
                    {!searchLoading && !searchError && options.length === 0 && (
                      <p className="px-3 py-3 text-xs text-inkmuted">No matching customer. Press Search to filter text.</p>
                    )}
                    {!searchLoading && options.map((customer, index) => (
                      <button
                        type="button"
                        role="option"
                        aria-selected={index === activeOption}
                        key={customer.id}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setActiveOption(index)}
                        onClick={() => selectCustomer(customer)}
                        className={`block w-full border-b border-line px-3 py-2 text-left last:border-0 hover:bg-[#eaf6f0] ${index === activeOption ? 'bg-[#eaf6f0]' : ''}`}
                      >
                        <span className="block truncate text-[13px] font-semibold text-ink">{formatName(customer)}</span>
                        <span className="mt-0.5 block text-[11.5px] text-inkmuted">Mobile: {customer.mobile || '-'}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="customer-location" className="f-label">
                  <span className="inline-flex items-center gap-1.5"><LuBuilding2 size={13} className="text-inkmuted" /> Business Location</span>
                </label>
                <select
                  id="customer-location"
                  value={filterLocation}
                  disabled={isLocationLocked}
                  onChange={(e) => setFilterLocation(e.target.value)}
                  className="f-input disabled:bg-[#f2f4f8]"
                >
                  <option value="">All Locations</option>
                  {(locationOptions.options || []).map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="customer-from" className="f-label">Date From</label>
                <input
                  id="customer-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="f-input"
                />
              </div>

              <div>
                <label htmlFor="customer-to" className="f-label">Date To</label>
                <input
                  id="customer-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="f-input"
                />
              </div>

              <div>
                <label htmlFor="customer-billno" className="f-label">Bill Number</label>
                <input
                  id="customer-billno"
                  type="text"
                  value={billNo}
                  placeholder="Invoice No"
                  onChange={(e) => setBillNo(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') runSearch(); }}
                  className="f-input"
                />
              </div>

              <div>
                <label htmlFor="customer-item" className="f-label">Item Code / Name</label>
                <input
                  id="customer-item"
                  type="text"
                  value={itemSearch}
                  placeholder="Code or item name"
                  onChange={(e) => setItemSearch(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') runSearch(); }}
                  className="f-input"
                />
              </div>

              <div>
                <label htmlFor="customer-activity" className="f-label">Sales Activity</label>
                <select
                  id="customer-activity"
                  value={activity}
                  onChange={(e) => setActivity(e.target.value)}
                  className="f-input"
                >
                  <option value="all">All Customers</option>
                  <option value="with_sales">With Sales Only</option>
                  <option value="no_sales">No Sales (₹ 0.00)</option>
                </select>
              </div>

              <div className="flex items-end justify-end">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={viewAllTime} className="btn">
                    All Time
                  </button>
                  <button type="button" onClick={reset} className="btn">
                    <LuRotateCcw size={14} /> Reset
                  </button>
                  <button type="button" onClick={runSearch} disabled={loading} className="btn btn-primary">
                    {loading ? <LuLoaderCircle className="animate-spin" size={14} /> : <LuSearch size={14} />}
                    Search
                  </button>
                </div>
              </div>
            </div>
            {validation && <p role="alert" className="mt-2.5 text-xs font-semibold text-danger">{validation}</p>}
          </div>
        )}
      </section>

      {/* KPI Summary Tiles */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <KpiTile
          label="Customers"
          value={selected ? '1' : integer(kpiSource?.customers ?? totalRecords)}
          sub={selected ? (summary?.mobile || 'Selected customer') : `${integer(kpiSource?.activeCustomers ?? 0)} with activity`}
          icon={LuUsers}
          tone="ink"
        />
        <KpiTile
          label="Total Bills"
          value={integer(selected && summary ? summary.periodBills : (kpiSource?.billCount ?? (activeTab === 'bills' ? totalRecords : 0)))}
          sub={`${integer(selected && summary ? summary.periodReturnsCount : (kpiSource?.returnsCount ?? 0))} returns`}
          icon={LuReceipt}
          tone="blue"
        />
        <KpiTile
          label="Gross Bill Value"
          value={`₹ ${amount(selected && summary ? summary.periodBillValue : (kpiSource?.billValue ?? billsTabTotals?.billValue ?? 0))}`}
          sub={`Qty: ${amount(selected && summary ? summary.periodQty : (kpiSource?.qty ?? 0))}`}
          icon={LuIndianRupee}
          tone="brand"
        />
        <KpiTile
          label="Taxable & GST"
          value={`₹ ${amount(selected && summary ? summary.periodTaxableValue : (kpiSource?.taxableValue ?? 0))}`}
          sub={`Tax: ₹ ${amount(selected && summary ? summary.periodTax : (kpiSource?.tax ?? 0))}`}
          icon={LuTrendingUp}
          tone="amber"
        />
        <KpiTile
          label="Net Sales"
          value={`₹ ${amount(selected && summary ? summary.periodNetSales : (kpiSource?.netSales ?? kpiSource?.billValue ?? 0))}`}
          sub={`Returns: ₹ ${amount(selected && summary ? summary.periodReturnsValue : (kpiSource?.returnsValue ?? 0))}`}
          icon={LuWallet}
          tone="green"
        />
        <KpiTile
          label="Paid & Due"
          value={`₹ ${amount(selected && summary ? summary.periodPaid : (kpiSource?.paid ?? 0))}`}
          sub={`Due: ₹ ${amount(selected && summary ? summary.periodDue : (kpiSource?.due ?? 0))}`}
          icon={LuIndianRupee}
          tone={(selected && summary ? summary.periodDue : (kpiSource?.due ?? 0)) > 0 ? 'red' : 'ink'}
        />
      </section>

      {/* Selected Customer Profile Card */}
      {selected && (
        <section className="card">
          <div className="card-head">
            <span className="card-title">
              <LuUserCheck size={16} className="text-brand" /> Customer Profile
              {summaryLoading && <LuLoaderCircle className="animate-spin text-brand" size={15} />}
            </span>
            <button
              type="button"
              onClick={clearSelectedCustomer}
              className="btn ml-auto !h-[30px] !px-2.5 !text-[12px]"
            >
              <LuUsers size={13} /> Show All Customers
            </button>
          </div>
          <div className="card-body grid gap-x-10 md:grid-cols-2">
            <DetailList
              rows={[
                ['Customer Name', summary?.customerName || selected.name],
                ['Mobile / Alt', [summary?.mobile || selected.mobile, summary?.altMobile].filter(Boolean).join(' / ')],
                ['Contact ID / Code', [summary?.contactId, summary?.code].filter(Boolean).join(' / ')],
                ['City / State', [summary?.city, summary?.state].filter(Boolean).join(', ')],
                ['GSTIN', summary?.gstin],
              ]}
            />
            <DetailList
              rows={[
                ['Date of First Sale', dateText(summary?.firstSaleDate)],
                ['Location of First Sale', summary?.firstSaleLocation],
                ['Date of Last Visit', dateText(summary?.lastVisitDate)],
                ['Location of Last Visit', summary?.lastVisitLocation],
                ['Lifetime Sale (Till Date)', summary ? `₹ ${amount(summary.totalSaleTillDate)} (${summary.totalBillsTillDate} bills)` : '-'],
              ]}
            />
          </div>
        </section>
      )}

      {/* Main 3-Tab Report Card */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-thead px-4">
          <div className="flex items-center gap-1">
            {[
              ['customers', 'All Customers'],
              ['bills', 'Bill Wise Summary'],
              ['items', 'Item Wise'],
            ].map(([key, label]) => (
              <button
                type="button"
                key={key}
                onClick={() => changeTab(key)}
                className={`border-b-2 px-4 py-3 text-[13px] font-bold transition-colors ${
                  activeTab === key
                    ? 'border-[#0f9d57] text-[#0f9d57]'
                    : 'border-transparent text-inkmuted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 py-2">
            {loading && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-inkmuted">
                <LuLoaderCircle className="animate-spin" size={14} /> Loading...
              </span>
            )}
            <button type="button" className="btn !h-[30px] !px-2.5 !text-[12px]" onClick={() => runExport('csv')} disabled={Boolean(exporting) || loading}>
              CSV
            </button>
            <button type="button" className="btn !h-[30px] !px-2.5 !text-[12px]" onClick={() => runExport('xls')} disabled={Boolean(exporting) || loading}>
              <LuFileSpreadsheet size={13} /> Excel
            </button>
            <button type="button" className="btn !h-[30px] !px-2.5 !text-[12px]" onClick={() => runExport('print')} disabled={Boolean(exporting) || loading}>
              <LuPrinter size={13} /> Print
            </button>
          </div>
        </div>

        <div className="card-body">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <p className="font-bold text-ink">
              Total Records: <span className="text-brand">{integer(totalRecords)}</span>
            </p>
            <p className="text-inkmuted">
              {activeTab === 'customers'
                ? 'Click any customer row to view their profile and bill-wise breakdown.'
                : 'Totals reconcile with the All Customers summary for the selected filters.'}
            </p>
          </div>

          {error && (
            <p role="alert" className="mb-3 rounded-lg border border-danger/20 bg-[#fdecec] px-3 py-2 text-[13px] font-medium text-danger">
              {error}
            </p>
          )}

          {!loading && totalRecords === 0 && (applied.fromDate || applied.toDate) && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-thead px-3.5 py-2.5 text-[12.5px] text-ink">
              <span>
                No records found for <strong>{dateText(applied.fromDate)}</strong> to <strong>{dateText(applied.toDate)}</strong>
                {selected && summary?.totalBillsTillDate > 0
                  ? ` (this customer has ${summary.totalBillsTillDate} lifetime bills).`
                  : '.'}
              </span>
              <button type="button" onClick={viewAllTime} className="btn !h-[28px] !px-2.5 !text-[12px]">
                View All Time
              </button>
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="dt dt-compact dt-nowrap-head">
              <thead>
                {activeTab === 'customers' ? (
                  <tr>
                    <th>Customer</th>
                    <th>Mobile</th>
                    <th>City / State</th>
                    <th>GSTIN</th>
                    <th>First Sale</th>
                    <th>Last Visit</th>
                    <th className="text-right">Bills</th>
                    <th className="text-right">Returns</th>
                    <th className="text-right">Bill Value</th>
                    <th className="text-right">Taxable</th>
                    <th className="text-right">Tax</th>
                    <th className="text-right">Returns Val</th>
                    <th className="text-right">Net Sales</th>
                    <th className="text-right">Paid</th>
                    <th className="text-right">Due</th>
                    <th className="text-center">Action</th>
                  </tr>
                ) : activeTab === 'bills' ? (
                  <tr>
                    <th>Location</th>
                    <th>Inv No</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right">Bill Value</th>
                    <th className="text-right">Taxable Value</th>
                    <th className="text-right">Tax</th>
                    <th className="text-right">Paid</th>
                    <th className="text-right">Due</th>
                  </tr>
                ) : (
                  <tr>
                    <th>Location</th>
                    <th>Inv No</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Item Name</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right">Rate</th>
                    <th className="text-right">Taxable Value</th>
                    <th className="text-right">Tax</th>
                    <th className="text-right">Amount</th>
                  </tr>
                )}
              </thead>

              <tbody>
                {loading && !data && (
                  <tr>
                    <td colSpan={activeTab === 'customers' ? 16 : 10} className="dt-empty py-10">
                      Loading report data...
                    </td>
                  </tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={activeTab === 'customers' ? 16 : 10} className="dt-empty py-10">
                      No Data Found
                    </td>
                  </tr>
                )}

                {activeTab === 'customers' && rows.map((row) => (
                  <tr
                    key={row.rowKey}
                    onClick={() => {
                      if (!row.isWalkIn && row.id) {
                        selectCustomer({
                          id: row.id,
                          name: row.customerName,
                          code: row.code,
                          contactId: row.contactId,
                          mobile: row.mobile,
                        }, 'bills');
                      }
                    }}
                    className={!row.isWalkIn && row.id ? 'cursor-pointer' : ''}
                  >
                    <td>
                      <div className="font-bold text-ink">{row.customerName || '-'}</div>
                      {(row.code || row.contactId) && (
                        <div className="text-[11px] text-inkmuted">{[row.code, row.contactId].filter(Boolean).join(' • ')}</div>
                      )}
                    </td>
                    <td className="whitespace-nowrap">{row.mobile || '-'}</td>
                    <td>{[row.city, row.state].filter(Boolean).join(', ') || '-'}</td>
                    <td className="whitespace-nowrap">{row.gstin || '-'}</td>
                    <td className="whitespace-nowrap">
                      <div>{dateText(row.firstSaleDate)}</div>
                      {row.firstSaleLocation ? <div className="text-[11px] text-inkmuted">{row.firstSaleLocation}</div> : null}
                    </td>
                    <td className="whitespace-nowrap">
                      <div>{dateText(row.lastVisitDate)}</div>
                      {row.lastVisitLocation ? <div className="text-[11px] text-inkmuted">{row.lastVisitLocation}</div> : null}
                    </td>
                    <td className="text-right tabular-nums">{integer(row.billCount)}</td>
                    <td className="text-right tabular-nums">{integer(row.returnsCount)}</td>
                    <td className="text-right font-semibold tabular-nums text-ink">{amount(row.billValue)}</td>
                    <td className="text-right tabular-nums">{amount(row.taxableValue)}</td>
                    <td className="text-right tabular-nums">{amount(row.tax)}</td>
                    <td className="text-right tabular-nums text-danger">{row.returnsValue ? amount(row.returnsValue) : '0.00'}</td>
                    <td className="text-right font-bold tabular-nums text-okgreen">{amount(row.netSales)}</td>
                    <td className="text-right tabular-nums">{amount(row.paid)}</td>
                    <td className={`text-right font-semibold tabular-nums ${row.due > 0 ? 'text-danger' : ''}`}>{amount(row.due)}</td>
                    <td className="text-center">
                      {!row.isWalkIn && row.id ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            selectCustomer({
                              id: row.id,
                              name: row.customerName,
                              code: row.code,
                              contactId: row.contactId,
                              mobile: row.mobile,
                            }, 'bills');
                          }}
                          className="pill pill-blue cursor-pointer hover:opacity-85"
                        >
                          Bills
                        </button>
                      ) : '-'}
                    </td>
                  </tr>
                ))}

                {activeTab === 'bills' && rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.location || '-'}</td>
                    <td className="font-bold text-ink">{row.invNo || '-'}</td>
                    <td className="whitespace-nowrap">{dateText(row.date)}</td>
                    <td className="font-semibold text-ink">{row.customerName || '-'}</td>
                    <td className="text-right tabular-nums">{amount(row.qty)}</td>
                    <td className="text-right font-bold tabular-nums text-ink">{amount(row.billValue)}</td>
                    <td className="text-right tabular-nums">{amount(row.taxableValue)}</td>
                    <td className="text-right tabular-nums">{amount(row.tax)}</td>
                    <td className="text-right tabular-nums">{amount(row.paid)}</td>
                    <td className={`text-right font-semibold tabular-nums ${row.due > 0 ? 'text-danger' : ''}`}>{amount(row.due)}</td>
                  </tr>
                ))}

                {activeTab === 'items' && rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.location || '-'}</td>
                    <td className="font-bold text-ink">{row.invNo || '-'}</td>
                    <td className="whitespace-nowrap">{dateText(row.date)}</td>
                    <td>{row.customerName || '-'}</td>
                    <td>{row.itemName || '-'}</td>
                    <td className="text-right tabular-nums">{amount(row.qty)}</td>
                    <td className="text-right tabular-nums">{amount(row.rate)}</td>
                    <td className="text-right tabular-nums">{amount(row.taxableValue)}</td>
                    <td className="text-right tabular-nums">{amount(row.tax)}</td>
                    <td className="text-right font-bold tabular-nums text-ink">{amount(row.amount)}</td>
                  </tr>
                ))}
              </tbody>

              <tfoot className="border-t-2 border-linestrong bg-thead font-bold text-ink">
                {activeTab === 'customers' ? (
                  <tr>
                    <td className="px-2.5 py-2.5" colSpan={6}>Grand Total</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{integer(totals.billCount)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{integer(totals.returnsCount)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.billValue)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.taxableValue)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.tax)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.returnsValue)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums text-okgreen">{amount(totals.netSales)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.paid)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.due)}</td>
                    <td className="px-2.5 py-2.5" />
                  </tr>
                ) : activeTab === 'bills' ? (
                  <tr>
                    <td className="px-2.5 py-2.5" colSpan={4}>Grand Total</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.qty)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.billValue)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.taxableValue)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.tax)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.paid)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.due)}</td>
                  </tr>
                ) : (
                  <tr>
                    <td className="px-2.5 py-2.5" colSpan={5}>Grand Total</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.qty)}</td>
                    <td className="px-2.5 py-2.5 text-right">-</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.taxableValue)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.tax)}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums">{amount(totals.amount)}</td>
                  </tr>
                )}
              </tfoot>
            </table>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-inkmuted">
            <span>
              Showing <strong className="text-ink">{startRecord}</strong>–<strong className="text-ink">{endRecord}</strong> of <strong className="text-ink">{integer(totalRecords)}</strong>
            </span>
            <div className="flex items-center gap-2">
              <span>Page {currentPage} of {totalPages}</span>
              <button
                type="button"
                disabled={currentPage <= 1 || loading}
                onClick={() => changePage(currentPage - 1)}
                className="btn !h-[30px] !px-2.5 !text-[12px]"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages || loading}
                onClick={() => changePage(currentPage + 1)}
                className="btn !h-[30px] !px-2.5 !text-[12px]"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </section>

      {businessReady && locationReady && !business && (
        <p role="alert" className="text-sm font-semibold text-amber-700">Select a company from the header to view the customer report.</p>
      )}
    </main>
  );
}

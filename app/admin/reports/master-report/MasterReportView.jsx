'use client';

import { useCallback, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import Icon from '@/components/Icon';
import { useScope } from '@/components/ScopeContext';
import { download, printTable } from '@/lib/format';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const EMPTY_SUMMARY = { groups: [], rows: [], hasData: false };

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-IN');
}

function formatPercent(value) {
  return `${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;
}

function formatMoney(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function formatDate(value) {
  if (!value) return '-';
  return new Intl.DateTimeFormat('en-GB').format(new Date(value));
}

function formatOptMoney(value) {
  if (value === null || value === undefined || value === '') return '-';
  return formatMoney(value);
}

function formatOptPct(value) {
  if (value === null || value === undefined || value === '') return '-';
  return formatPercent(value);
}

const ICDC_COLUMNS = [
  { key: 'dcNo', label: 'DC Number', sortable: true },
  { key: 'dcDate', label: 'DC Date', type: 'date', sortable: true },
  { key: 'fromBusinessName', label: 'Sending Business' },
  { key: 'toBusinessName', label: 'Receiving Business' },
  { key: 'customerName', label: 'Customer Name' },
  { key: 'contactTypeName', label: 'Contact Type' },
  { key: 'priceList', label: 'Price List' },
  { key: 'sharePct', label: 'Profit Share %', type: 'optPct', numeric: true, sortable: true },
  { key: 'itemName', label: 'Product Name' },
  { key: 'itemCode', label: 'Item Code' },
  { key: 'barcodeNo', label: 'Barcode No' },
  { key: 'hsn', label: 'HSN' },
  { key: 'qty', label: 'Qty', type: 'qty', numeric: true, sortable: true },
  { key: 'uom', label: 'UOM' },
  { key: 'netCost', label: 'Net Cost', type: 'optMoney', numeric: true },
  { key: 'offerPrice', label: 'Offer Price', type: 'optMoney', numeric: true },
  { key: 'outputGst', label: 'Output GST', type: 'optMoney', numeric: true },
  { key: 'assessableValue', label: 'Assessable Value', type: 'optMoney', numeric: true },
  { key: 'margin', label: 'Margin', type: 'optMoney', numeric: true },
  { key: 'profitShare', label: 'Profit Share / Unit', type: 'optMoney', numeric: true, sortable: true },
  { key: 'lineProfitShare', label: 'Total Profit Share', type: 'optMoney', numeric: true },
  { key: 'transferRate', label: 'Transfer Rate', type: 'money', numeric: true, sortable: true },
  { key: 'gstRate', label: 'GST %', type: 'pct', numeric: true },
  { key: 'dcGstAmount', label: 'DC GST Amount', type: 'money', numeric: true, sortable: true },
  { key: 'taxableAmount', label: 'Taxable Amount', type: 'money', numeric: true, sortable: true },
  { key: 'finalTotal', label: 'Final Total', type: 'money', numeric: true, sortable: true },
];

export default function MasterReportView() {
  const { finYear, businessReady } = useScope();
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [applied, setApplied] = useState(null);
  const [statementRows, setStatementRows] = useState([]);
  const [statementTotal, setStatementTotal] = useState(0);
  const [statementPages, setStatementPages] = useState(1);
  const [statementPage, setStatementPage] = useState(1);
  const [statementLoading, setStatementLoading] = useState(false);
  const [statementError, setStatementError] = useState('');

  /* Inter-Company DC & Profit Sharing Report state */
  const [icFilters, setIcFilters] = useState({
    fromDate: '',
    toDate: '',
    dcNo: '',
    fromBusinessId: '',
    toBusinessId: '',
    customer: '',
    priceList: '',
    priceMode: '',
    search: '',
  });
  const [icApplied, setIcApplied] = useState({
    fromDate: '',
    toDate: '',
    dcNo: '',
    fromBusinessId: '',
    toBusinessId: '',
    customer: '',
    priceList: '',
    priceMode: '',
    search: '',
  });
  const [icSort, setIcSort] = useState({ sortBy: 'dcDate', sortDir: 'desc' });
  const [icRows, setIcRows] = useState([]);
  const [icTotals, setIcTotals] = useState({
    totalDocuments: 0,
    totalLines: 0,
    totalQty: 0,
    totalTaxableValue: 0,
    totalGst: 0,
    totalTransactionValue: 0,
    totalProfitShare: 0,
  });
  const [icBusinesses, setIcBusinesses] = useState([]);
  const [icTotal, setIcTotal] = useState(0);
  const [icPages, setIcPages] = useState(1);
  const [icPage, setIcPage] = useState(1);
  const [icPerPage, setIcPerPage] = useState(25);
  const [icLoading, setIcLoading] = useState(false);
  const [icExporting, setIcExporting] = useState('');
  const [icError, setIcError] = useState('');

  useEffect(() => {
    if (!businessReady) return undefined;

    const controller = new AbortController();
    const params = new URLSearchParams({
      finYear: finYear || '',
      mode: 'summary',
    });
    setSummaryLoading(true);
    setSummaryError('');

    fetch(`/api/reports/master-report?${params}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Could not load the Master Report.');
        return result;
      })
      .then((result) => setSummary(result))
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return;
        setSummary(EMPTY_SUMMARY);
        setSummaryError(requestError.message || 'Could not load the Master Report.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setSummaryLoading(false);
      });

    return () => controller.abort();
  }, [businessReady, finYear]);

  const loadStatement = useCallback(async () => {
    if (!applied || !businessReady) return;
    setStatementLoading(true);
    setStatementError('');
    try {
      const params = new URLSearchParams({
        finYear: finYear || '',
        mode: 'statement',
        fromDate: applied.fromDate,
        toDate: applied.toDate,
        page: String(statementPage),
        perPage: '25',
      });
      const response = await fetch(`/api/reports/master-report?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load the Customer Performance Statement.');
      setStatementRows(result.rows || []);
      setStatementTotal(Number(result.total) || 0);
      setStatementPages(Math.max(1, Number(result.pages) || 1));
    } catch (requestError) {
      setStatementRows([]);
      setStatementTotal(0);
      setStatementPages(1);
      setStatementError(requestError.message || 'Could not load the Customer Performance Statement.');
    } finally {
      setStatementLoading(false);
    }
  }, [applied, businessReady, finYear, statementPage]);

  useEffect(() => {
    loadStatement();
  }, [loadStatement]);

  const buildIcParams = useCallback((extra = {}) => {
    const params = new URLSearchParams({
      finYear: finYear || '',
      mode: 'icdc',
      page: String(icPage),
      perPage: String(icPerPage),
      sortBy: icSort.sortBy,
      sortDir: icSort.sortDir,
    });
    Object.entries(icApplied).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    Object.entries(extra).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
    });
    return params;
  }, [finYear, icPage, icPerPage, icSort, icApplied]);

  const loadIcDc = useCallback(async () => {
    if (!businessReady) return;
    setIcLoading(true);
    setIcError('');
    try {
      const params = buildIcParams();
      const response = await fetch(`/api/reports/master-report?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load Inter-Company DC records.');
      setIcRows(result.rows || []);
      setIcTotals(result.totals || {
        totalDocuments: 0,
        totalLines: 0,
        totalQty: 0,
        totalTaxableValue: 0,
        totalGst: 0,
        totalTransactionValue: 0,
        totalProfitShare: 0,
      });
      setIcTotal(Number(result.total) || 0);
      setIcPages(Math.max(1, Number(result.pages) || 1));
      if (result.options?.businesses) setIcBusinesses(result.options.businesses);
    } catch (requestError) {
      setIcRows([]);
      setIcTotal(0);
      setIcPages(1);
      setIcError(requestError.message || 'Could not load Inter-Company DC records.');
    } finally {
      setIcLoading(false);
    }
  }, [businessReady, buildIcParams]);

  useEffect(() => {
    loadIcDc();
  }, [loadIcDc]);

  function searchIcDc(event) {
    event.preventDefault();
    if (icFilters.fromDate && icFilters.toDate && icFilters.fromDate > icFilters.toDate) {
      setIcError('Date From must be on or before Date To.');
      return;
    }
    setIcPage(1);
    setIcApplied({ ...icFilters });
  }

  function resetIcDc() {
    const empty = {
      fromDate: '',
      toDate: '',
      dcNo: '',
      fromBusinessId: '',
      toBusinessId: '',
      customer: '',
      priceList: '',
      priceMode: '',
      search: '',
    };
    setIcFilters(empty);
    setIcApplied(empty);
    setIcPage(1);
    setIcError('');
  }

  function toggleIcSort(colKey) {
    setIcPage(1);
    setIcSort((prev) => ({
      sortBy: colKey,
      sortDir: prev.sortBy === colKey && prev.sortDir === 'desc' ? 'asc' : 'desc',
    }));
  }

  async function exportIcDc(kind) {
    if (icExporting) return;
    const win = kind === 'print' ? window.open('', '_blank') : null;
    if (kind === 'print' && !win) {
      setIcError('Pop-up blocked. Allow pop-ups to print / export PDF.');
      return;
    }
    if (win) {
      win.document.write('<p style="font-family:Arial;padding:20px">Preparing print...</p>');
      win.document.close();
    }
    setIcExporting(kind);
    setIcError('');
    try {
      const params = buildIcParams({ export: '1', page: 1 });
      const response = await fetch(`/api/reports/master-report?${params}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not export Inter-Company DC report.');
      const allRows = result.rows || [];
      const totals = result.totals || icTotals;

      const headers = ICDC_COLUMNS.map((c) => c.label);
      if (kind === 'xls') {
        const sheetRows = allRows.map((row) => ICDC_COLUMNS.map((col) => {
          const v = row[col.key];
          if (col.type === 'date') return formatDate(v);
          if (col.numeric) return v === null || v === undefined || v === '' ? null : Number(v);
          return v || '';
        }));
        const totalsRow = ICDC_COLUMNS.map((col, idx) => {
          if (idx === 0) return 'TOTAL';
          if (col.key === 'qty') return Number(totals.totalQty || 0);
          if (col.key === 'lineProfitShare') return Number(totals.totalProfitShare || 0);
          if (col.key === 'dcGstAmount') return Number(totals.totalGst || 0);
          if (col.key === 'taxableAmount') return Number(totals.totalTaxableValue || 0);
          if (col.key === 'finalTotal') return Number(totals.totalTransactionValue || 0);
          return '';
        });
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet([headers, ...sheetRows, totalsRow]);
        ws['!cols'] = headers.map((h, ci) => {
          const maxLen = Math.max(String(h).length, ...sheetRows.map((r) => String(r[ci] ?? '').length), 10);
          return { wch: Math.min(40, maxLen + 2) };
        });
        XLSX.utils.book_append_sheet(wb, ws, 'IC DC Profit Sharing');
        const xlsxData = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
        download('master-report-ic-dc-profit-sharing.xlsx', xlsxData, XLSX_MIME);
      } else {
        const printRows = allRows.map((row) => ICDC_COLUMNS.map((col) => {
          const v = row[col.key];
          if (col.type === 'date') return formatDate(v);
          if (col.type === 'optMoney') return formatOptMoney(v);
          if (col.type === 'optPct') return formatOptPct(v);
          if (col.type === 'money') return formatMoney(v);
          if (col.type === 'pct') return formatPercent(v);
          if (col.type === 'qty') return Number(v || 0).toFixed(2);
          return v || '-';
        }));
        const totalsPrintRow = ICDC_COLUMNS.map((col, idx) => {
          if (idx === 0) return 'TOTAL';
          if (col.key === 'qty') return Number(totals.totalQty || 0).toFixed(2);
          if (col.key === 'lineProfitShare') return formatMoney(totals.totalProfitShare || 0);
          if (col.key === 'dcGstAmount') return formatMoney(totals.totalGst || 0);
          if (col.key === 'taxableAmount') return formatMoney(totals.totalTaxableValue || 0);
          if (col.key === 'finalTotal') return formatMoney(totals.totalTransactionValue || 0);
          return '';
        });
        printTable('Master Report - Inter-Company DC & Profit Sharing', headers, [...printRows, totalsPrintRow], win);
      }
    } catch (exportErr) {
      if (win) win.close();
      setIcError(exportErr.message || 'Export failed.');
    } finally {
      setIcExporting('');
    }
  }

  function search(event) {
    event.preventDefault();
    if (!fromDate || !toDate) {
      setStatementError('Date From and Date To are required.');
      return;
    }
    if (fromDate > toDate) {
      setStatementError('Date From must be on or before Date To.');
      return;
    }
    setStatementPage(1);
    setApplied({ fromDate, toDate });
  }

  function reset() {
    setFromDate('');
    setToDate('');
    setApplied(null);
    setStatementRows([]);
    setStatementTotal(0);
    setStatementPages(1);
    setStatementPage(1);
    setStatementError('');
  }

  const groups = summary.groups || [];

  return (
    <div className="space-y-5">
      <section className="card overflow-hidden">
        <div className="card-head">
          <span className="card-title">Master Report</span>
          <span className="pill pill-blue">{finYear || 'Financial year'}</span>
        </div>
        {summaryError && <div role="alert" className="flash flash-err mx-3 mt-3">{summaryError}</div>}
        <div className="overflow-x-auto p-3">
          <table className="dt min-w-[1050px] text-center">
            <thead>
              <tr>
                <th rowSpan={2} className="text-left">Business Name</th>
                {groups.map((group) => (
                  <th key={group.id} colSpan={4}>{group.label}</th>
                ))}
              </tr>
              <tr>
                {groups.flatMap((group) => (
                  ['Volume', '%', 'Value', '%'].map((column, index) => (
                    <th key={`${group.id}-${index}`}>{column}</th>
                  ))
                ))}
              </tr>
            </thead>
            <tbody>
              {summaryLoading ? (
                <tr><td colSpan={1 + groups.length * 4} className="dt-empty">Loading...</td></tr>
              ) : summary.rows?.length ? summary.rows.map((row) => (
                <tr key={row.key}>
                  <td className="text-left">{row.label}</td>
                  {groups.flatMap((group) => {
                    const value = row.values?.[group.id] || {};
                    return [
                      <td key={`${group.id}-volume`}>{formatNumber(value.volume)}</td>,
                      <td key={`${group.id}-volume-percent`}>{formatPercent(value.volumePercent)}</td>,
                      <td key={`${group.id}-value`}>{formatMoney(value.value)}</td>,
                      <td key={`${group.id}-value-percent`}>{formatPercent(value.valuePercent)}</td>,
                    ];
                  })}
                </tr>
              )) : (
                <tr>
                  <td colSpan={1 + groups.length * 4} className="dt-empty">
                    No POS invoices with customer records were found for this financial year.
                  </td>
                </tr>
              )}
              {!summaryLoading && summary.rows?.length > 0 && !summary.hasData && (
                <tr>
                  <td colSpan={1 + groups.length * 4} className="dt-empty">
                    No POS invoices with customer records were found for this financial year.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <span className="card-title">Customer Performance Statement</span>
        </div>
        <form onSubmit={search} className="card-body">
          {statementError && <div role="alert" className="flash flash-err mb-3">{statementError}</div>}
          <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_1fr_auto_auto]">
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Date From</span>
              <input
                type="date"
                className="f-input"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Date To</span>
              <input
                type="date"
                className="f-input"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
              />
            </label>
            <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700" disabled={statementLoading}>
              Search
            </button>
            <button type="button" onClick={reset} className="rounded bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">
              Reset
            </button>
          </div>
        </form>

        {applied && (
          <div className="overflow-x-auto">
            <div className="border-t border-line px-3 py-2 text-[13px] font-medium text-ink">
              Total Records: {statementTotal}
            </div>
            <table className="dt dt-nowrap-head">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Location</th>
                  <th>Customer Type</th>
                  <th className="text-right">Bills</th>
                  <th className="text-right">Sales Value</th>
                  <th>First Purchase</th>
                  <th>Last Purchase</th>
                </tr>
              </thead>
              <tbody>
                {statementLoading ? (
                  <tr><td colSpan={7} className="dt-empty">Loading...</td></tr>
                ) : statementRows.length ? statementRows.map((row) => (
                  <tr key={row.key}>
                    <td>{row.customer}</td>
                    <td>{row.location}</td>
                    <td>{row.type}</td>
                    <td className="text-right">{formatNumber(row.invoiceCount)}</td>
                    <td className="text-right">{formatMoney(row.value)}</td>
                    <td>{formatDate(row.firstPurchaseAt)}</td>
                    <td>{formatDate(row.lastPurchaseAt)}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="dt-empty">No customer sales found for the selected dates.</td></tr>
                )}
              </tbody>
            </table>
            <div className="flex items-center justify-end gap-2 border-t border-line bg-[#f7f9fc] px-3 py-2.5 text-[12px] text-inkmuted">
              <span>Page {statementPage} of {statementPages}</span>
              <button type="button" className="btn !px-2.5 !py-1" disabled={statementPage <= 1 || statementLoading}
                onClick={() => setStatementPage((current) => Math.max(1, current - 1))}>Previous</button>
              <button type="button" className="btn !px-2.5 !py-1" disabled={statementPage >= statementPages || statementLoading}
                onClick={() => setStatementPage((current) => Math.min(statementPages, current + 1))}>Next</button>
            </div>
          </div>
        )}
      </section>

      {/* ====================================================================
          Inter-Company Delivery Challan & Profit Sharing Register
          ==================================================================== */}
      <section className="card overflow-hidden">
        <div className="card-head">
          <span className="card-title">Inter-Company DC &amp; Profit Sharing Report</span>
          <span className="pill pill-blue">{icTotal} lines</span>
          <span className="flex-1" />
          <button
            type="button"
            className="btn"
            disabled={icLoading || Boolean(icExporting) || icTotal === 0}
            onClick={() => exportIcDc('xls')}
          >
            <Icon name="file" size={14} /> {icExporting === 'xls' ? 'Exporting...' : 'Export Excel'}
          </button>
          <button
            type="button"
            className="btn ml-2"
            disabled={icLoading || Boolean(icExporting) || icTotal === 0}
            onClick={() => exportIcDc('print')}
          >
            <Icon name="printer" size={14} /> {icExporting === 'print' ? 'Preparing...' : 'Print / PDF'}
          </button>
        </div>

        <form onSubmit={searchIcDc} className="card-body border-b border-line">
          {icError && <div role="alert" className="flash flash-err mb-3">{icError}</div>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">DC Date From</span>
              <input
                type="date"
                className="f-input"
                value={icFilters.fromDate}
                onChange={(e) => setIcFilters((f) => ({ ...f, fromDate: e.target.value }))}
              />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">DC Date To</span>
              <input
                type="date"
                className="f-input"
                value={icFilters.toDate}
                onChange={(e) => setIcFilters((f) => ({ ...f, toDate: e.target.value }))}
              />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">DC Number</span>
              <input
                type="text"
                className="f-input"
                placeholder="e.g. DC/26-27/..."
                value={icFilters.dcNo}
                onChange={(e) => setIcFilters((f) => ({ ...f, dcNo: e.target.value }))}
              />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Pricing Mode</span>
              <select
                className="f-input"
                value={icFilters.priceMode}
                onChange={(e) => setIcFilters((f) => ({ ...f, priceMode: e.target.value }))}
              >
                <option value="">All Transactions</option>
                <option value="PROFIT_SHARING">PROFIT_SHARING Only</option>
                <option value="STANDARD">Non-Profit-Sharing</option>
              </select>
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Sending Company</span>
              <select
                className="f-input"
                value={icFilters.fromBusinessId}
                onChange={(e) => setIcFilters((f) => ({ ...f, fromBusinessId: e.target.value }))}
              >
                <option value="">All Sending Companies</option>
                {icBusinesses.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Receiving Company</span>
              <select
                className="f-input"
                value={icFilters.toBusinessId}
                onChange={(e) => setIcFilters((f) => ({ ...f, toBusinessId: e.target.value }))}
              >
                <option value="">All Receiving Companies</option>
                {icBusinesses.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Customer</span>
              <input
                type="text"
                className="f-input"
                placeholder="Receiving customer name"
                value={icFilters.customer}
                onChange={(e) => setIcFilters((f) => ({ ...f, customer: e.target.value }))}
              />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Price List</span>
              <select
                className="f-input"
                value={icFilters.priceList}
                onChange={(e) => setIcFilters((f) => ({ ...f, priceList: e.target.value }))}
              >
                <option value="">All Price Lists</option>
                <option value="ON Profit Sharing">ON Profit Sharing</option>
                <option value="ON RSP">ON RSP</option>
                <option value="ON WSP">ON WSP</option>
                <option value="ON DP">ON DP</option>
                <option value="ON MRP">ON MRP</option>
              </select>
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input
              type="search"
              className="f-input max-w-[340px]"
              placeholder="Search DC No, barcode, item code/name, customer..."
              value={icFilters.search}
              onChange={(e) => setIcFilters((f) => ({ ...f, search: e.target.value }))}
            />
            <span className="flex-1" />
            <button type="button" onClick={resetIcDc} className="btn">Reset</button>
            <button type="submit" className="btn btn-primary" disabled={icLoading}>
              {icLoading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
            </button>
          </div>
        </form>

        {/* Totals Summary Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-line bg-[#f7f9fc] p-3 text-[12.5px] sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <div className="text-inkmuted">DCs / Lines</div>
            <div className="font-bold text-ink">{icTotals.totalDocuments} / {icTotals.totalLines}</div>
          </div>
          <div>
            <div className="text-inkmuted">Total Qty</div>
            <div className="font-bold text-ink">{Number(icTotals.totalQty || 0).toFixed(2)}</div>
          </div>
          <div>
            <div className="text-inkmuted">Total Profit Share</div>
            <div className="font-bold text-[#1d4ed8]">{formatMoney(icTotals.totalProfitShare)}</div>
          </div>
          <div>
            <div className="text-inkmuted">Total Taxable Value</div>
            <div className="font-bold text-ink">{formatMoney(icTotals.totalTaxableValue)}</div>
          </div>
          <div>
            <div className="text-inkmuted">Total GST</div>
            <div className="font-bold text-ink">{formatMoney(icTotals.totalGst)}</div>
          </div>
          <div>
            <div className="text-inkmuted">Total Transaction Value</div>
            <div className="font-bold text-ink">{formatMoney(icTotals.totalTransactionValue)}</div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="dt dt-nowrap-head">
            <thead>
              <tr>
                {ICDC_COLUMNS.map((col) => (
                  <th key={col.key} className={col.numeric ? 'text-right' : ''}>
                    {col.sortable ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 font-semibold hover:underline"
                        onClick={() => toggleIcSort(col.key)}
                      >
                        {col.label}
                        {icSort.sortBy === col.key ? (icSort.sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                      </button>
                    ) : col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {icLoading ? (
                <tr><td colSpan={ICDC_COLUMNS.length} className="dt-empty">Loading...</td></tr>
              ) : icRows.length ? icRows.map((row) => (
                <tr key={row.key}>
                  <td>{row.dcNo || '-'}</td>
                  <td>{formatDate(row.dcDate)}</td>
                  <td>{row.fromBusinessName || '-'}</td>
                  <td>{row.toBusinessName || '-'}</td>
                  <td>{row.customerName || '-'}</td>
                  <td>{row.contactTypeName || '-'}</td>
                  <td>
                    <span className={row.priceMode === 'PROFIT_SHARING' ? 'pill pill-blue' : ''}>
                      {row.priceList || '-'}
                    </span>
                  </td>
                  <td className="text-right">{formatOptPct(row.sharePct)}</td>
                  <td>{row.itemName || '-'}</td>
                  <td>{row.itemCode || '-'}</td>
                  <td>
                    <div>{row.barcodeNo || '-'}</div>
                    {row.warning && <div className="text-[11px] font-semibold text-[#c07b2a]">{row.warning}</div>}
                  </td>
                  <td>{row.hsn || '-'}</td>
                  <td className="text-right">{Number(row.qty || 0).toFixed(2)}</td>
                  <td>{row.uom || '-'}</td>
                  <td className="text-right">{formatOptMoney(row.netCost)}</td>
                  <td className="text-right">{formatOptMoney(row.offerPrice)}</td>
                  <td className="text-right">{formatOptMoney(row.outputGst)}</td>
                  <td className="text-right">{formatOptMoney(row.assessableValue)}</td>
                  <td className="text-right">{formatOptMoney(row.margin)}</td>
                  <td className="text-right">{formatOptMoney(row.profitShare)}</td>
                  <td className="text-right">{formatOptMoney(row.lineProfitShare)}</td>
                  <td className="text-right font-semibold">{formatMoney(row.transferRate)}</td>
                  <td className="text-right">{formatPercent(row.gstRate)}</td>
                  <td className="text-right">{formatMoney(row.dcGstAmount)}</td>
                  <td className="text-right">{formatMoney(row.taxableAmount)}</td>
                  <td className="text-right font-bold">{formatMoney(row.finalTotal)}</td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={ICDC_COLUMNS.length} className="dt-empty">
                    No Inter-Company Delivery Challan lines match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
            {!icLoading && icRows.length > 0 && (
              <tfoot>
                <tr className="bg-[#f7f9fc] font-bold">
                  <td>Total</td>
                  <td colSpan={11} />
                  <td className="text-right">{Number(icTotals.totalQty || 0).toFixed(2)}</td>
                  <td colSpan={7} />
                  <td className="text-right text-[#1d4ed8]">{formatMoney(icTotals.totalProfitShare)}</td>
                  <td colSpan={2} />
                  <td className="text-right">{formatMoney(icTotals.totalGst)}</td>
                  <td className="text-right">{formatMoney(icTotals.totalTaxableValue)}</td>
                  <td className="text-right">{formatMoney(icTotals.totalTransactionValue)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-[#f7f9fc] px-3 py-2.5 text-[12px] text-inkmuted">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              className="f-input !w-auto !py-1"
              value={icPerPage}
              onChange={(e) => { setIcPerPage(Number(e.target.value)); setIcPage(1); }}
            >
              {[15, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span>Page {icPage} of {icPages} ({icTotal} records)</span>
            <button type="button" className="btn !px-2.5 !py-1" disabled={icPage <= 1 || icLoading}
              onClick={() => setIcPage((c) => Math.max(1, c - 1))}>Previous</button>
            <button type="button" className="btn !px-2.5 !py-1" disabled={icPage >= icPages || icLoading}
              onClick={() => setIcPage((c) => Math.min(icPages, c + 1))}>Next</button>
          </div>
        </div>
      </section>
    </div>
  );
}

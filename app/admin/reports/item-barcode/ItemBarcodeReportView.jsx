'use client';

import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import MultiSelect from '@/components/MultiSelect';
import { useOptions } from '@/components/useOptions';
import { useScope } from '@/components/ScopeContext';
import { download, printTable, toCsv, toXlsHtml } from '@/lib/format';
import { getLocalFallbackImageUrl } from '@/lib/imageUrl';

const EMPTY_FILTERS = {
  location: '',
  itemId: '',
  grcNo: '',
  billNo: '',
  supplierId: '',
};

function Field({ label, children }) {
  return (
    <label className="block min-w-0 text-[12px] text-[#26364b]">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

function amount(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toFixed(2) : '0.00';
}

function ItemImageCell({ row }) {
  const rawSources = [row.imageUrl, row.itemImageUrl, row.legacyImageUrl].filter(Boolean);
  const sources = [...new Set(
    rawSources.flatMap((u) => {
      const local = getLocalFallbackImageUrl(u);
      return local && local !== u ? [u, local] : [u];
    })
  )];
  const sourceKey = [row._id, ...sources].join('|');
  const [failed, setFailed] = useState({ key: '', count: 0 });
  const failedCount = failed.key === sourceKey ? failed.count : 0;

  const source = sources[failedCount];
  if (!source) return '-';

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={source}
      alt={row.itemName || row.itemCode || 'Item'}
      className="h-10 w-10 rounded object-cover"
      loading="lazy"
      onError={() => setFailed((current) => ({
        key: sourceKey,
        count: (current.key === sourceKey ? current.count : 0) + 1,
      }))}
    />
  );
}

export default function ItemBarcodeReportView() {
  const { business, location, finYear, isLocationLocked } = useScope();
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [filtersVisible, setFiltersVisible] = useState(true);
  const [applied, setApplied] = useState(null);
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const locations = useOptions('companylocations', '', Boolean(business));
  const items = useOptions('item', '', Boolean(business));
  const suppliers = useOptions('supplier', '', Boolean(business));

  useEffect(() => {
    if (!applied || !business) return undefined;
    const controller = new AbortController();
    const params = new URLSearchParams({
      reportType: 'item-barcode',
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      page: String(page),
      perPage: '15',
      itemId: applied.itemId,
      grcNo: applied.grcNo,
      billNo: applied.billNo,
      supplierId: applied.supplierId,
    });

    setLoading(true);
    setError('');
    fetch(`/api/reports/barcode-report?${params}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Could not load item barcodes.');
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
  }, [applied, business, finYear, page]);

  function setFilter(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function search(event) {
    event.preventDefault();
    if (!business) {
      setError('Select a business in the top bar.');
      return;
    }
    setError('');
    setPage(1);
    setApplied({ ...draft });
  }

  async function fetchExportRows() {
    if (!applied || !business) return null;
    const params = new URLSearchParams({
      reportType: 'item-barcode',
      business,
      location: (isLocationLocked ? location : applied.location) || '',
      finYear: finYear || '',
      itemId: applied.itemId,
      grcNo: applied.grcNo,
      billNo: applied.billNo,
      supplierId: applied.supplierId,
      export: '1',
    });
    const res = await fetch(`/api/reports/barcode-report?${params}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Could not export item barcodes.');
      return null;
    }
    return data?.sections?.[0]?.rows || [];
  }

  function formatExportRows(list) {
    const headers = ['Barcode', 'Item', 'GRC Number', 'Bill No.', 'Supplier', 'Qty', 'Purchase Rate', 'RSP'];
    const dataRows = list.map((row) => [
      row.barcodeNo || row.barcodeGenerated || '',
      row.itemName || row.itemCode || '',
      row.grcNo || '',
      row.billNo || '',
      row.supplier || '',
      row.qty || '',
      amount(row.purRate),
      amount(row.retailPrice),
    ]);
    return { headers, dataRows, numeric: [5, 6, 7] };
  }

  async function exportCsv() {
    const list = await fetchExportRows();
    if (!list) return;
    const { headers, dataRows, numeric } = formatExportRows(list);
    download('item-barcode-report.csv', toCsv(headers, dataRows, numeric), 'text/csv');
  }

  async function exportExcel() {
    const list = await fetchExportRows();
    if (!list) return;
    const { headers, dataRows, numeric } = formatExportRows(list);
    download(
      'item-barcode-report.xls',
      toXlsHtml('Get Item Barcode Report', headers, dataRows, numeric),
      'application/vnd.ms-excel',
    );
  }

  async function printReport() {
    const list = await fetchExportRows();
    if (!list) return;
    const { headers, dataRows } = formatExportRows(list);
    printTable('Get Item Barcode Report', headers, dataRows);
  }

  function reset() {
    setDraft(EMPTY_FILTERS);
    setApplied(null);
    setResult(null);
    setError('');
    setPage(1);
  }

  const rows = result?.sections?.[0]?.rows || [];
  const total = Number(result?.total) || 0;
  const pages = Math.max(1, Number(result?.pages) || 1);
  const first = total ? (page - 1) * 15 + 1 : 0;
  const last = Math.min(page * 15, total);

  return (
    <>
      <section className="card">
        <header className="card-head">
          <span className="card-title"><Icon name="filter" size={15} /> Item Barcode Report</span>
          <button type="button" className="btn btn-sm" onClick={() => setFiltersVisible((v) => !v)}>
            <Icon name={filtersVisible ? 'chevU' : 'chevD'} size={13} />
            {filtersVisible ? 'Hide Filters' : 'Show Filters'}
          </button>
        </header>
        {filtersVisible && (
        <form className="card-body" onSubmit={search}>
          {error && <div className="flash flash-err mb-3">{error}</div>}
          <div className="grid grid-cols-1 gap-x-5 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
            <Field label="Business Location">
              <MultiSelect
                mode="single"
                options={locations.options}
                loading={locations.loading}
                error={locations.error}
                disabled={isLocationLocked}
                value={isLocationLocked ? (location || locations.options[0]?.value || '') : draft.location}
                placeholder={isLocationLocked ? (locations.options[0]?.label || 'Assigned Location') : 'All Locations'}
                onChange={(value) => { if (!isLocationLocked) setFilter('location', value); }}
              />
            </Field>
            <Field label="Items">
              <MultiSelect
                mode="single"
                options={items.options}
                loading={items.loading}
                error={items.error}
                value={draft.itemId}
                placeholder="Select..."
                onChange={(value) => setFilter('itemId', value)}
              />
            </Field>
            <Field label="GRC Number">
              <input
                className="f-input"
                value={draft.grcNo}
                placeholder="Enter GRC Number"
                onChange={(event) => setFilter('grcNo', event.target.value)}
              />
            </Field>
            <Field label="Bill No.">
              <input
                className="f-input"
                value={draft.billNo}
                placeholder="Enter Bill No"
                onChange={(event) => setFilter('billNo', event.target.value)}
              />
            </Field>
            <Field label="Supplier">
              <MultiSelect
                mode="single"
                options={suppliers.options}
                loading={suppliers.loading}
                error={suppliers.error}
                value={draft.supplierId}
                placeholder="Select Supplier"
                onChange={(value) => setFilter('supplierId', value)}
              />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary min-w-[140px]" disabled={loading || !business}>
              {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
            </button>
            <button type="button" className="btn" onClick={reset} disabled={loading}>
              <Icon name="refresh" size={14} /> Reset
            </button>
          </div>
        </form>
        )}
      </section>

      {applied && (
        <section className="card mt-4">
          <header className="card-head flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="card-title">Barcodes</span>
              <span className="pill pill-blue">{total} records</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-sm" onClick={exportCsv} disabled={loading || !rows.length}>
                <Icon name="file" size={13} /> Export CSV
              </button>
              <button type="button" className="btn btn-sm" onClick={exportExcel} disabled={loading || !rows.length}>
                <Icon name="download" size={13} /> Export Excel
              </button>
              <button type="button" className="btn btn-sm" onClick={printReport} disabled={loading || !rows.length}>
                <Icon name="printer" size={13} /> Print
              </button>
            </div>
          </header>
          <div className="card-body">
            <div className="overflow-x-auto">
              <table className="dt dt-nowrap-head">
                <thead>
                  <tr>
                    <th>Image</th>
                    <th>Barcode</th>
                    <th>Item</th>
                    <th>GRC Number</th>
                    <th>Bill No.</th>
                    <th>Supplier</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right">Purchase Rate</th>
                    <th className="text-right">RSP</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={9} className="dt-empty"><span className="spin" /></td></tr>
                  ) : rows.length ? rows.map((row) => (
                    <tr key={row._id}>
                      <td>
                        <ItemImageCell row={row} />
                      </td>
                      <td>{row.barcodeNo || row.barcodeGenerated || '-'}</td>
                      <td>{row.itemName || row.itemCode || '-'}</td>
                      <td>{row.grcNo || '-'}</td>
                      <td>{row.billNo || '-'}</td>
                      <td>{row.supplier || '-'}</td>
                      <td className="text-right">{row.qty || '-'}</td>
                      <td className="text-right">{amount(row.purRate)}</td>
                      <td className="text-right">{amount(row.retailPrice)}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan={9} className="dt-empty">No item barcodes match these filters.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[13px]">
              <span>Showing {first}–{last} of {total}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </button>
                <span>Page {page} of {pages}</span>
                <button
                  type="button"
                  className="btn"
                  disabled={page >= pages || loading}
                  onClick={() => setPage((current) => Math.min(pages, current + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}

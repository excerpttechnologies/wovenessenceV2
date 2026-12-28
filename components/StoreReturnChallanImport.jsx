'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { quantityByUom } from '@/lib/storeInvoiceDisplay';

const numFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const totalsText = (items = []) => quantityByUom(items)
  .map(({ qty, uom }) => [numFmt.format(qty), uom].filter(Boolean).join(' '))
  .join(' · ') || '0';

const pcMtrText = (pcs, mtr) => {
  const parts = [];
  if (Number(pcs) > 0) parts.push(`${numFmt.format(pcs)} PC`);
  if (Number(mtr) > 0) parts.push(`${numFmt.format(mtr)} MTR`);
  return parts.join(' · ') || '0';
};

const STATUS_LABELS = {
  sales_return_pending: 'Sales Return Pending',
  sales_return_generated: 'Partially Processed',
  purchase_return_generated: 'Partially Processed',
};

const PAGE_SIZE = 10;

export function rdcSelectionCompatibilityError(selectedRows = [], receivingContext = {}) {
  if (!Array.isArray(selectedRows) || selectedRows.length === 0) return '';
  const { businessId: ctxBiz, locationId: ctxLoc } = receivingContext || {};
  for (const row of selectedRows) {
    if (row.legacyMissingInvoiceLink) {
      return `${row.dcNo} is a legacy RDC missing original Sales/Purchase Invoice links on its line items and cannot be imported until linked.`;
    }
    if (ctxLoc && String(row.toLocationId || '') !== String(ctxLoc)) {
      return `${row.dcNo} is addressed to ${row.toLocationName || 'another Warehouse'} — it does not match the active Sales Return receiving Warehouse.`;
    }
    if (ctxBiz && row.toBusinessId && String(row.toBusinessId) !== String(ctxBiz)) {
      return `${row.dcNo} belongs to ${row.toBusinessName || 'another receiving company'} — it does not match the active Sales Return receiving company.`;
    }
  }
  if (selectedRows.length <= 1) return '';
  const first = selectedRows[0];
  const fy = String(first.finYear || '');
  const mode = String(first.gstMode || '');
  const firstDstGstin = String(first.customerGstn || '').trim().toUpperCase();
  const firstSrcGstin = String(first.fromBusinessGstin || '').trim().toUpperCase();
  for (const row of selectedRows.slice(1)) {
    if (String(row.businessId || '') !== String(first.businessId || '')
      || String(row.locationId || '') !== String(first.locationId || '')) {
      return 'Selected Return DCs must belong to the same returning business and branch location.';
    }
    if (String(row.toBusinessId || '') !== String(first.toBusinessId || '')
      || String(row.toLocationId || '') !== String(first.toLocationId || '')) {
      return 'Selected Return DCs must be addressed to the same receiving Warehouse.';
    }
    if (fy && row.finYear && String(row.finYear) !== fy) {
      return 'Selected Return DCs must belong to the same financial year.';
    }
    if (mode && row.gstMode && String(row.gstMode) !== mode) {
      return 'Selected Return DCs have incompatible GST modes.';
    }
    const rowDstGstin = String(row.customerGstn || '').trim().toUpperCase();
    if (firstDstGstin && rowDstGstin && rowDstGstin !== firstDstGstin) {
      return 'Selected Return DCs carry incompatible receiving GSTINs.';
    }
    const rowSrcGstin = String(row.fromBusinessGstin || '').trim().toUpperCase();
    if (firstSrcGstin && rowSrcGstin && rowSrcGstin !== firstSrcGstin) {
      return 'Selected Return DCs belong to different returning GST registrations.';
    }
  }
  return '';
}

function rowCompatibilityReason(anchor, candidate, receivingContext = {}) {
  if (!candidate) return '';
  if (candidate.legacyMissingInvoiceLink) {
    return 'Legacy RDC — link original invoices first';
  }
  const { businessId: ctxBiz, locationId: ctxLoc } = receivingContext || {};
  if (ctxLoc && String(candidate.toLocationId || '') !== String(ctxLoc)) {
    return `Different receiving Warehouse (${candidate.toLocationName || 'other'})`;
  }
  if (ctxBiz && candidate.toBusinessId && String(candidate.toBusinessId) !== String(ctxBiz)) {
    return `Different receiving company (${candidate.toBusinessName || 'other'})`;
  }
  if (!anchor || String(anchor._id) === String(candidate._id)) return '';
  if (String(candidate.businessId || '') !== String(anchor.businessId || '')
    || String(candidate.locationId || '') !== String(anchor.locationId || '')) {
    return `Different returning branch (${candidate.fromLocationName || 'other'})`;
  }
  if (String(candidate.toBusinessId || '') !== String(anchor.toBusinessId || '')
    || String(candidate.toLocationId || '') !== String(anchor.toLocationId || '')) {
    return 'Different receiving Warehouse';
  }
  if (anchor.finYear && candidate.finYear && String(candidate.finYear) !== String(anchor.finYear)) {
    return `Different FY (${candidate.finYear})`;
  }
  if (anchor.gstMode && candidate.gstMode && String(candidate.gstMode) !== String(anchor.gstMode)) {
    return 'Different GST mode';
  }
  const aGstin = String(anchor.fromBusinessGstin || '').trim().toUpperCase();
  const cGstin = String(candidate.fromBusinessGstin || '').trim().toUpperCase();
  if (aGstin && cGstin && aGstin !== cGstin) {
    return 'Different returning GSTIN';
  }
  return '';
}

export default function StoreReturnChallanImport({
  rows = [],
  business = '',
  location = '',
  options: initialOptions = null,
  pendingAcceptanceCount: initialPendingCount = 0,
  pendingAcceptanceByLocation: initialPendingByLoc = [],
  loadError = '',
  disabled = false,
  onImport,
  importedNumbers = '',
  importedIds = [],
}) {
  const picker = useRef(null);
  const abortRef = useRef(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Independent modal filter state (never mutates global top-bar company/location)
  const [sourceBusinessId, setSourceBusinessId] = useState('');
  const [sourceLocationId, setSourceLocationId] = useState('');
  const [destBusinessId, setDestBusinessId] = useState(business || '');
  const [destLocationId, setDestLocationId] = useState(location || '');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  // Remote state for modal
  const [fetchedRows, setFetchedRows] = useState(rows);
  const [filterOptions, setFilterOptions] = useState(initialOptions || {
    sourceCompanies: [],
    sourceLocations: [],
    destinationCompanies: [],
    destinationLocations: [],
  });
  const [pendingInfo, setPendingInfo] = useState({
    count: initialPendingCount,
    byLocation: initialPendingByLoc,
  });
  const [fetching, setFetching] = useState(false);
  const [apiError, setApiError] = useState('');

  // Persists selected RDC objects across search, filter changes, and pagination
  const [selectedMap, setSelectedMap] = useState(() => new Map());

  const receivingContext = useMemo(
    () => ({ businessId: business || '', locationId: location || '' }),
    [business, location]
  );

  // Keep fallback data synced when closed
  useEffect(() => {
    if (!modalOpen) setFetchedRows(rows);
  }, [rows, modalOpen]);
  useEffect(() => {
    if (initialOptions) setFilterOptions(initialOptions);
  }, [initialOptions]);
  useEffect(() => {
    setPendingInfo({ count: initialPendingCount, byLocation: initialPendingByLoc });
  }, [initialPendingCount, initialPendingByLoc]);

  const fetchModalRdcs = useCallback(async (filters) => {
    if (!business || !location) return;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setFetching(true);
    setApiError('');
    try {
      const qs = new URLSearchParams({
        mode: 'acceptedRdcs',
        business,
        location,
        includeCompleted: '0',
        destinationBusinessId: filters.destBusinessId || '',
        destinationLocationId: filters.destLocationId || '',
      });
      if (filters.sourceBusinessId) qs.set('sourceBusinessId', filters.sourceBusinessId);
      if (filters.sourceLocationId) qs.set('sourceLocationId', filters.sourceLocationId);
      if (filters.search.trim()) qs.set('search', filters.search.trim());
      if (filters.from) qs.set('from', filters.from);
      if (filters.to) qs.set('to', filters.to);
      if (filters.status) qs.set('status', filters.status);

      const res = await fetch('/api/is-sales-return?' + qs, {
        cache: 'no-store',
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load eligible Return Delivery Challans.');
      setFetchedRows(Array.isArray(data.rows) ? data.rows : []);
      if (data.options) setFilterOptions(data.options);
      setPendingInfo({
        count: Number(data.pendingAcceptanceCount) || 0,
        byLocation: Array.isArray(data.pendingAcceptanceByLocation) ? data.pendingAcceptanceByLocation : [],
      });
    } catch (err) {
      if (err.name === 'AbortError') return;
      setApiError(err.message || 'Could not load eligible Return Delivery Challans.');
    } finally {
      if (abortRef.current === controller) setFetching(false);
    }
  }, [business, location]);

  // Refetch whenever modal is open and any independent filter changes
  useEffect(() => {
    if (!modalOpen) return undefined;
    const timer = setTimeout(() => {
      fetchModalRdcs({
        sourceBusinessId,
        sourceLocationId,
        destBusinessId,
        destLocationId,
        search,
        from,
        to,
        status,
      });
    }, search ? 200 : 0);
    return () => clearTimeout(timer);
  }, [modalOpen, sourceBusinessId, sourceLocationId, destBusinessId, destLocationId, search, from, to, status, fetchModalRdcs]);

  const filteredSourceLocations = useMemo(() => {
    const all = filterOptions.sourceLocations || [];
    return sourceBusinessId ? all.filter((l) => l.businessId === sourceBusinessId) : all;
  }, [filterOptions.sourceLocations, sourceBusinessId]);

  const filteredDestLocations = useMemo(() => {
    const all = filterOptions.destinationLocations || [];
    return destBusinessId ? all.filter((l) => l.businessId === destBusinessId) : all;
  }, [filterOptions.destinationLocations, destBusinessId]);

  const totalPages = Math.max(1, Math.ceil(fetchedRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = fetchedRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const selectedRows = useMemo(() => [...selectedMap.values()], [selectedMap]);
  const selectedIds = useMemo(() => [...selectedMap.keys()], [selectedMap]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const anchorRow = selectedRows[0] || null;

  const compatibilityError = useMemo(
    () => rdcSelectionCompatibilityError(selectedRows, receivingContext),
    [selectedRows, receivingContext]
  );

  const destinationMismatch = Boolean(
    (destLocationId && location && destLocationId !== location)
    || (destBusinessId && business && destBusinessId !== business)
  );

  const summary = useMemo(() => {
    let items = 0;
    let pcs = 0;
    let mtr = 0;
    for (const r of selectedRows) {
      items += Number(r.itemCount ?? (r.items || []).length) || 0;
      pcs += Number(r.pendingPcs ?? r.totalPcs) || 0;
      mtr += Number(r.pendingMtr ?? r.totalMtr) || 0;
    }
    return {
      rdcs: selectedRows.length,
      items,
      pcs: Math.round(pcs * 100) / 100,
      mtr: Math.round(mtr * 100) / 100,
    };
  }, [selectedRows]);

  const eligiblePageRows = useMemo(
    () => pageRows.filter((r) => selectedSet.has(String(r._id)) || !rowCompatibilityReason(anchorRow, r, receivingContext)),
    [pageRows, selectedSet, anchorRow, receivingContext]
  );
  const eligibleFilteredRows = useMemo(
    () => fetchedRows.filter((r) => selectedSet.has(String(r._id)) || !rowCompatibilityReason(anchorRow, r, receivingContext)),
    [fetchedRows, selectedSet, anchorRow, receivingContext]
  );

  const pageAllChecked = eligiblePageRows.length > 0 && eligiblePageRows.every((r) => selectedSet.has(String(r._id)));
  const filteredAllChecked = eligibleFilteredRows.length > 0 && eligibleFilteredRows.every((r) => selectedSet.has(String(r._id)));

  function toggleRow(row, checked) {
    const id = String(row._id);
    setSelectedMap((cur) => {
      const next = new Map(cur);
      if (checked) next.set(id, row);
      else next.delete(id);
      return next;
    });
  }

  function toggleCurrentPage(checked) {
    setSelectedMap((cur) => {
      const next = new Map(cur);
      for (const r of eligiblePageRows) {
        const id = String(r._id);
        if (checked) next.set(id, r);
        else next.delete(id);
      }
      return next;
    });
  }

  function selectAllFiltered() {
    const compatibleAnchor = anchorRow || fetchedRows.find((r) => !rowCompatibilityReason(null, r, receivingContext));
    if (!compatibleAnchor) return;
    setSelectedMap((cur) => {
      const next = new Map(cur);
      for (const r of fetchedRows) {
        if (!rowCompatibilityReason(compatibleAnchor, r, receivingContext)) {
          next.set(String(r._id), r);
        }
      }
      return next;
    });
  }

  function resetFilters() {
    setSourceBusinessId('');
    setSourceLocationId('');
    setDestBusinessId(business || '');
    setDestLocationId(location || '');
    setSearch('');
    setFrom('');
    setTo('');
    setStatus('');
    setPage(1);
  }

  function openModal() {
    const byId = new Map(rows.map((r) => [String(r._id), r]));
    const nextMap = new Map();
    for (const id of (Array.isArray(importedIds) ? importedIds : [])) {
      const s = String(id);
      const existing = byId.get(s) || selectedMap.get(s);
      if (existing) nextMap.set(s, existing);
    }
    setSelectedMap(nextMap);
    setSourceBusinessId('');
    setSourceLocationId('');
    setDestBusinessId(business || '');
    setDestLocationId(location || '');
    setSearch('');
    setFrom('');
    setTo('');
    setStatus('');
    setPage(1);
    setApiError(loadError || '');
    setModalOpen(true);
    picker.current.showModal();
  }

  function closeModal() {
    if (abortRef.current) abortRef.current.abort();
    setModalOpen(false);
    picker.current.close();
  }

  function importSelected() {
    if (!selectedRows.length || compatibilityError) return;
    closeModal();
    onImport(selectedRows.map((r) => String(r._id)));
  }

  const displayError = apiError || (!modalOpen ? loadError : '');

  return (
    <>
      <button
        type="button"
        className="btn btn-outline"
        disabled={disabled}
        onClick={openModal}
      >
        Select Return DCs
      </button>
      {importedNumbers && <span className="ml-2 text-sm font-semibold">{importedNumbers}</span>}

      <dialog
        ref={picker}
        aria-labelledby="store-rdc-import-title"
        onClose={() => setModalOpen(false)}
        className="m-auto max-h-[92vh] w-full max-w-7xl rounded-lg border border-line p-5 backdrop:bg-black/40"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="store-rdc-import-title" className="text-base font-bold uppercase">
              Import Return Delivery Challans
            </h2>
            <p className="text-xs text-inkmuted">
              Select one or more compatible accepted Return Delivery Challans addressed to the active receiving Warehouse.
              Modal filters are independent and do not change the top bar selection.
            </p>
          </div>
          <button className="btn btn-ghost" type="button" onClick={closeModal}>
            Close
          </button>
        </div>

        {/* Row 1: Source & Destination Company / Location filters */}
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <label className="text-xs font-medium">
            Source Company
            <select
              className="f-input mt-1"
              value={sourceBusinessId}
              onChange={(e) => {
                setSourceBusinessId(e.target.value);
                setSourceLocationId('');
                setPage(1);
              }}
            >
              <option value="">All Eligible Companies</option>
              {(filterOptions.sourceCompanies || []).map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium">
            Source Location
            <select
              className="f-input mt-1"
              value={sourceLocationId}
              onChange={(e) => { setSourceLocationId(e.target.value); setPage(1); }}
            >
              <option value="">All Locations</option>
              {filteredSourceLocations.map((l) => (
                <option key={l._id} value={l._id}>{l.name}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium">
            Destination Company
            <select
              className="f-input mt-1"
              value={destBusinessId}
              onChange={(e) => {
                const nextBiz = e.target.value;
                setDestBusinessId(nextBiz);
                setDestLocationId('');
                setPage(1);
              }}
            >
              <option value="">All Authorized Companies</option>
              {(filterOptions.destinationCompanies || []).map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium">
            Destination Location
            <select
              className="f-input mt-1"
              value={destLocationId}
              onChange={(e) => { setDestLocationId(e.target.value); setPage(1); }}
            >
              <option value="">All Authorized Locations</option>
              {filteredDestLocations.map((l) => (
                <option key={l._id} value={l._id}>{l.name}</option>
              ))}
            </select>
          </label>
        </div>

        {/* Row 2: Search, Date Range, Status */}
        <div className="my-3 grid gap-3 md:grid-cols-4">
          <label className="text-xs font-medium">
            Search
            <input
              className="f-input mt-1"
              placeholder="RDC, original DC, barcode or item code"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </label>
          <label className="text-xs font-medium">
            From Date
            <input
              className="f-input mt-1"
              type="date"
              value={from}
              onChange={(e) => { setFrom(e.target.value); setPage(1); }}
            />
          </label>
          <label className="text-xs font-medium">
            To Date
            <input
              className="f-input mt-1"
              type="date"
              value={to}
              onChange={(e) => { setTo(e.target.value); setPage(1); }}
            />
          </label>
          <label className="text-xs font-medium">
            Status
            <select
              className="f-input mt-1"
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            >
              <option value="">All Eligible</option>
              <option value="pending">Sales Return Pending</option>
              <option value="partial">Partially Processed</option>
            </select>
          </label>
        </div>

        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-inkmuted">
          <span>
            Header checkbox selects the <strong>current page</strong> ({eligiblePageRows.length} eligible row{eligiblePageRows.length === 1 ? '' : 's'}).
            {fetching && <span className="ml-2 font-medium text-ink">Loading RDCs…</span>}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
              Reset Filters
            </button>
            {fetchedRows.length > pageRows.length && !filteredAllChecked && eligibleFilteredRows.length > 0 && (
              <button type="button" className="btn btn-outline btn-sm" onClick={selectAllFiltered}>
                Select All Filtered ({eligibleFilteredRows.length})
              </button>
            )}
            {selectedIds.length > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedMap(new Map())}>
                Deselect All ({selectedIds.length})
              </button>
            )}
          </div>
        </div>

        {destinationMismatch && (
          <div role="note" className="mb-2 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            You are viewing RDCs for a different destination than the active Sales Return receiving Warehouse.
            They are read-only here — switch the top bar company/location to generate a Sales Return for another Warehouse.
          </div>
        )}

        {compatibilityError && (
          <div role="alert" className="mb-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
            {compatibilityError}
          </div>
        )}

        {displayError && (
          <div role="alert" className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
            <span>{displayError}</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => fetchModalRdcs({
                sourceBusinessId, sourceLocationId, destBusinessId, destLocationId, search, from, to, status,
              })}
            >
              Retry
            </button>
          </div>
        )}

        <div className="max-h-[44vh] overflow-auto rounded border border-line">
          <table className="dt dt-nowrap-head w-full">
            <thead>
              <tr>
                <th>
                  <label className="inline-flex cursor-pointer items-center gap-1.5" title="Select all eligible rows on current page">
                    <input
                      type="checkbox"
                      aria-label="Select all eligible on current page"
                      checked={pageAllChecked}
                      disabled={fetching || !eligiblePageRows.length}
                      onChange={(e) => toggleCurrentPage(e.target.checked)}
                    />
                    <span>Page</span>
                  </label>
                </th>
                <th>RDC Number</th>
                <th>RDC Date</th>
                <th>Source Company</th>
                <th>Source Location</th>
                <th>Destination Company</th>
                <th>Destination Location</th>
                <th>Total Items</th>
                <th>Total Quantity</th>
                <th>Pending Return Quantity</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row) => {
                const rowId = String(row._id);
                const checked = selectedSet.has(rowId);
                const incompat = !checked ? rowCompatibilityReason(anchorRow, row, receivingContext) : '';
                const totalQtyDisplay = (Number(row.totalPcs) > 0 || Number(row.totalMtr) > 0)
                  ? pcMtrText(row.totalPcs, row.totalMtr)
                  : totalsText(row.items || []);
                const pendingQtyDisplay = (Number(row.pendingPcs) > 0 || Number(row.pendingMtr) > 0)
                  ? pcMtrText(row.pendingPcs, row.pendingMtr)
                  : totalQtyDisplay;
                return (
                  <tr
                    key={rowId}
                    className={checked ? 'bg-blue-50/40' : incompat ? 'opacity-65' : undefined}
                    title={row.legacyNote || incompat || undefined}
                  >
                    <td>
                      <input
                        type="checkbox"
                        aria-label={'Select ' + row.dcNo}
                        checked={checked}
                        disabled={Boolean(incompat)}
                        title={row.legacyNote || incompat || undefined}
                        onChange={(e) => toggleRow(row, e.target.checked)}
                      />
                    </td>
                    <td className="font-semibold whitespace-nowrap">
                      <div>{row.dcNo}</div>
                      {incompat && <div className="max-w-[190px] whitespace-normal text-[10px] font-normal text-danger">{incompat}</div>}
                    </td>
                    <td className="whitespace-nowrap">{row.dcDate ? new Date(row.dcDate).toLocaleDateString('en-GB') : '—'}</td>
                    <td className="max-w-[160px] whitespace-normal text-xs">{row.fromBusinessName || '—'}</td>
                    <td className="max-w-[160px] whitespace-normal text-xs">{row.fromLocationName || '—'}</td>
                    <td className="max-w-[160px] whitespace-normal text-xs">{row.toBusinessName || '—'}</td>
                    <td className="max-w-[160px] whitespace-normal text-xs">{row.toLocationName || '—'}</td>
                    <td className="text-right">{row.itemCount ?? (row.items || []).length}</td>
                    <td className="whitespace-nowrap text-right">{totalQtyDisplay}</td>
                    <td className="whitespace-nowrap text-right font-semibold">{pendingQtyDisplay}</td>
                    <td className="whitespace-nowrap text-xs">
                      {row.legacyMissingInvoiceLink
                        ? <span className="pill pill-amber">Legacy — Link Invoice</span>
                        : (STATUS_LABELS[row.financialStatus] || 'Sales Return Pending')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {!fetching && !displayError && !fetchedRows.length && (
            <div className="space-y-2 p-4 text-sm">
              <p>No eligible accepted Return Delivery Challans match these filters.</p>
              {pendingInfo.count > 0 && (
                <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <strong>{pendingInfo.count} RDC{pendingInfo.count === 1 ? ' is' : 's are'} currently pending acceptance</strong>
                  {pendingInfo.byLocation.length > 0 && (
                    <span>
                      {' '}({pendingInfo.byLocation.map((p) => `${p.locationName}: ${p.count}`).join(', ')})
                    </span>
                  )}
                  . Accept them in{' '}
                  <Link className="font-semibold underline" href="/admin/transaction/interstoresell/receivedeliverychallan" onClick={closeModal}>
                    Receive Delivery Challan
                  </Link>{' '}
                  before generating a Sales Return.
                </div>
              )}
            </div>
          )}
          {fetching && !fetchedRows.length && (
            <p className="p-4 text-sm text-inkmuted">Loading eligible Return Delivery Challans…</p>
          )}
        </div>

        {totalPages > 1 && (
          <div className="mt-2 flex items-center justify-between text-xs text-inkmuted">
            <span>Showing page {safePage} of {totalPages} ({fetchedRows.length} eligible RDC{fetchedRows.length === 1 ? '' : 's'})</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-sm">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span>Selected RDCs: <strong>{summary.rdcs}</strong></span>
            <span>Selected Items: <strong>{summary.items}</strong></span>
            <span>Selected PC Qty: <strong>{numFmt.format(summary.pcs)}</strong></span>
            <span>Selected MTR Qty: <strong>{numFmt.format(summary.mtr)}</strong></span>
          </div>
          <button
            className="btn btn-primary"
            type="button"
            disabled={!selectedRows.length || Boolean(compatibilityError)}
            onClick={importSelected}
          >
            Import Selected RDCs ({selectedRows.length})
          </button>
        </div>
      </dialog>
    </>
  );
}

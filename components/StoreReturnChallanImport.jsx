'use client';

import { useMemo, useRef, useState } from 'react';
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

export function rdcSelectionCompatibilityError(selectedRows = []) {
  if (!Array.isArray(selectedRows) || selectedRows.length <= 1) return '';
  const first = selectedRows[0];
  const fy = String(first.finYear || '');
  const mode = String(first.gstMode || '');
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
  }
  return '';
}

function rowCompatibilityReason(anchor, candidate) {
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
  return '';
}

export default function StoreReturnChallanImport({
  rows = [],
  disabled = false,
  onImport,
  importedNumbers = '',
  importedIds = [],
}) {
  const picker = useRef(null);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);

  const term = search.trim().toLowerCase();
  const matches = useMemo(() => rows.filter((row) => {
    const date = String(row.dcDate || '').slice(0, 10);
    const finStatus = row.financialStatus || 'sales_return_pending';
    const isPartial = finStatus === 'sales_return_generated' || finStatus === 'purchase_return_generated';
    const statusOk = !status
      || (status === 'pending' && finStatus === 'sales_return_pending')
      || (status === 'partial' && isPartial);
    const searchOk = !term
      || [
        row.dcNo,
        ...(row.originalDcNos || []),
        ...(row.items || []).flatMap((line) => [line.barcodeNo, line.itemCode]),
      ].some((value) => String(value || '').toLowerCase().includes(term));
    return statusOk && (!from || date >= from) && (!to || date <= to) && searchOk;
  }), [rows, status, from, to, term]);

  const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = matches.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const rowById = useMemo(() => new Map(rows.map((r) => [String(r._id), r])), [rows]);
  const selectedRows = useMemo(
    () => selectedIds.map((id) => rowById.get(id)).filter(Boolean),
    [selectedIds, rowById]
  );
  const anchorRow = selectedRows[0] || null;

  const compatibilityError = useMemo(
    () => rdcSelectionCompatibilityError(selectedRows),
    [selectedRows]
  );

  const summary = useMemo(() => {
    let items = 0;
    let pcs = 0;
    let mtr = 0;
    for (const r of selectedRows) {
      items += Number(r.itemCount ?? (r.items || []).length) || 0;
      pcs += Number(r.totalPcs) || 0;
      mtr += Number(r.totalMtr) || 0;
    }
    return {
      rdcs: selectedRows.length,
      items,
      pcs: Math.round(pcs * 100) / 100,
      mtr: Math.round(mtr * 100) / 100,
    };
  }, [selectedRows]);

  const eligiblePageRows = useMemo(
    () => pageRows.filter((r) => selectedSet.has(String(r._id)) || !rowCompatibilityReason(anchorRow, r)),
    [pageRows, selectedSet, anchorRow]
  );
  const eligibleFilteredRows = useMemo(
    () => matches.filter((r) => selectedSet.has(String(r._id)) || !rowCompatibilityReason(anchorRow, r)),
    [matches, selectedSet, anchorRow]
  );

  const pageAllChecked = eligiblePageRows.length > 0 && eligiblePageRows.every((r) => selectedSet.has(String(r._id)));
  const filteredAllChecked = eligibleFilteredRows.length > 0 && eligibleFilteredRows.every((r) => selectedSet.has(String(r._id)));

  function toggleRow(id, checked) {
    setSelectedIds((cur) => {
      const next = cur.filter((x) => x !== id);
      return checked ? [...next, id] : next;
    });
  }

  function toggleCurrentPage(checked) {
    const idsToToggle = eligiblePageRows.map((r) => String(r._id));
    setSelectedIds((cur) => {
      const rest = cur.filter((id) => !idsToToggle.includes(id));
      return checked ? [...rest, ...idsToToggle] : rest;
    });
  }

  function selectAllFiltered() {
    const compatibleAnchor = anchorRow || matches[0];
    if (!compatibleAnchor) return;
    const idsToAdd = matches
      .filter((r) => !rowCompatibilityReason(compatibleAnchor, r))
      .map((r) => String(r._id));
    setSelectedIds((cur) => [...new Set([...cur, ...idsToAdd])]);
  }

  function openModal() {
    const initial = Array.isArray(importedIds) && importedIds.length
      ? importedIds.filter((id) => rowById.has(String(id)))
      : [];
    setSelectedIds(initial);
    setPage(1);
    picker.current.showModal();
  }

  function importSelected() {
    if (!selectedRows.length || compatibilityError) return;
    picker.current.close();
    onImport(selectedRows.map((r) => String(r._id)));
  }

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
        className="m-auto max-h-[92vh] w-full max-w-6xl rounded-lg border border-line p-5 backdrop:bg-black/40"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="store-rdc-import-title" className="text-base font-bold uppercase">
              Import Return Delivery Challans
            </h2>
            <p className="text-xs text-inkmuted">
              Select one or more compatible Return Delivery Challans to generate Sales Return. Selections persist across searches and pages.
            </p>
          </div>
          <button className="btn btn-ghost" type="button" onClick={() => picker.current.close()}>
            Close
          </button>
        </div>

        <div className="my-3 grid gap-3 md:grid-cols-4">
          <label>
            Search
            <input
              className="f-input"
              placeholder="RDC, barcode or item code"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </label>
          <label>
            From
            <input
              className="f-input"
              type="date"
              value={from}
              onChange={(e) => { setFrom(e.target.value); setPage(1); }}
            />
          </label>
          <label>
            To
            <input
              className="f-input"
              type="date"
              value={to}
              onChange={(e) => { setTo(e.target.value); setPage(1); }}
            />
          </label>
          <label>
            Status
            <select
              className="f-input"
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
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {matches.length > pageRows.length && !filteredAllChecked && (
              <button type="button" className="btn btn-outline btn-sm" onClick={selectAllFiltered}>
                Select All Filtered ({eligibleFilteredRows.length})
              </button>
            )}
            {selectedIds.length > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedIds([])}>
                Deselect All ({selectedIds.length})
              </button>
            )}
          </div>
        </div>

        {compatibilityError && (
          <div role="alert" className="mb-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
            {compatibilityError}
          </div>
        )}

        <div className="max-h-[46vh] overflow-auto rounded border border-line">
          <table className="dt dt-nowrap-head w-full">
            <thead>
              <tr>
                <th>
                  <label className="inline-flex cursor-pointer items-center gap-1.5" title="Select all eligible rows on current page">
                    <input
                      type="checkbox"
                      aria-label="Select all eligible on current page"
                      checked={pageAllChecked}
                      onChange={(e) => toggleCurrentPage(e.target.checked)}
                    />
                    <span>Page</span>
                  </label>
                </th>
                <th>RDC Number</th>
                <th>RDC Date</th>
                <th>Source Location</th>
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
                const incompat = !checked ? rowCompatibilityReason(anchorRow, row) : '';
                const qtyDisplay = (Number(row.totalPcs) > 0 || Number(row.totalMtr) > 0)
                  ? pcMtrText(row.totalPcs, row.totalMtr)
                  : totalsText(row.items || []);
                return (
                  <tr
                    key={rowId}
                    className={checked ? 'bg-blue-50/40' : incompat ? 'opacity-60' : undefined}
                    title={incompat || undefined}
                  >
                    <td>
                      <input
                        type="checkbox"
                        aria-label={'Select ' + row.dcNo}
                        checked={checked}
                        disabled={Boolean(incompat)}
                        title={incompat || undefined}
                        onChange={(e) => toggleRow(rowId, e.target.checked)}
                      />
                    </td>
                    <td className="font-semibold">
                      <div>{row.dcNo}</div>
                      {incompat && <div className="text-[10px] font-normal text-danger">{incompat}</div>}
                    </td>
                    <td>{row.dcDate ? new Date(row.dcDate).toLocaleDateString('en-GB') : '—'}</td>
                    <td>{row.fromLocationName || '—'}</td>
                    <td>{row.toLocationName || '—'}</td>
                    <td>{row.itemCount ?? (row.items || []).length}</td>
                    <td>{qtyDisplay}</td>
                    <td>{qtyDisplay}</td>
                    <td>{STATUS_LABELS[row.financialStatus] || 'Sales Return Pending'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!matches.length && <p className="p-3 text-sm">No eligible accepted Return Delivery Challans match these filters.</p>}
        </div>

        {totalPages > 1 && (
          <div className="mt-2 flex items-center justify-between text-xs text-inkmuted">
            <span>Showing page {safePage} of {totalPages} ({matches.length} eligible RDC{matches.length === 1 ? '' : 's'})</span>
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

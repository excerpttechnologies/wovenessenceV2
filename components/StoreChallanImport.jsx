'use client';

import { useMemo, useRef, useState } from 'react';
import { quantityByUom } from '@/lib/storeInvoiceDisplay';
import { multiDcCompatibilityError } from '@/lib/storeSell';

export { multiDcCompatibilityError };

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const totalsText = (items) => quantityByUom(items)
  .map(({ qty, uom }) => [number.format(qty), uom].filter(Boolean).join(' ')).join(' · ') || '0';

const PAGE_SIZE = 10;

export default function StoreChallanImport({ rows = [], disabled, onImport, importedNumber, importedIds = [] }) {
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
    const partial = (row.items || []).some((line) => (line.billedQty || 0) > 0);
    return (!status || (status === 'partial') === partial)
      && (!from || date >= from) && (!to || date <= to)
      && (!term || [row.dcNo, ...(row.items || []).flatMap((line) => [line.barcodeNo, line.itemCode])]
        .some((value) => String(value || '').toLowerCase().includes(term)));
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

  const compatibilityError = useMemo(() => multiDcCompatibilityError(selectedRows), [selectedRows]);

  const selectedPendingItems = useMemo(() => selectedRows.flatMap((row) => (
    (row.items || [])
      .map((line) => ({ ...line, qty: Math.max(0, Number(line.qty || 0) - Number(line.billedQty || 0)) }))
      .filter((line) => line.qty > 0)
  )), [selectedRows]);

  const pageAllChecked = pageRows.length > 0 && pageRows.every((r) => selectedSet.has(String(r._id)));
  const filteredAllChecked = matches.length > 0 && matches.every((r) => selectedSet.has(String(r._id)));

  function toggleRow(id, checked) {
    setSelectedIds((cur) => {
      const next = cur.filter((x) => x !== id);
      return checked ? [...next, id] : next;
    });
  }

  function toggleCurrentPage(checked) {
    const pageIds = pageRows.map((r) => String(r._id));
    setSelectedIds((cur) => {
      const rest = cur.filter((id) => !pageIds.includes(id));
      return checked ? [...rest, ...pageIds] : rest;
    });
  }

  function selectAllFiltered() {
    const filteredIds = matches.map((r) => String(r._id));
    setSelectedIds((cur) => [...new Set([...cur, ...filteredIds])]);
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
        Import DC
      </button>
      {importedNumber && <span className="ml-2 text-sm font-semibold">{importedNumber}</span>}

      <dialog
        ref={picker}
        aria-labelledby="store-import-title"
        className="m-auto max-h-[92vh] w-full max-w-6xl rounded-lg border border-line p-5 backdrop:bg-black/40"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="store-import-title" className="text-base font-bold">Import Delivery Challans</h2>
            <p className="text-xs text-inkmuted">
              Select one or more compatible Delivery Challans to consolidate into one Sales Invoice. Selections persist across searches and pages.
            </p>
          </div>
          <button className="btn btn-ghost" type="button" onClick={() => picker.current.close()}>Close</button>
        </div>

        <div className="my-3 grid gap-3 md:grid-cols-4">
          <label>
            Search
            <input
              className="f-input"
              placeholder="DC, barcode or item code"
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
              <option value="">All eligible</option>
              <option value="pending">Pending Invoice</option>
              <option value="partial">Partially Invoiced</option>
            </select>
          </label>
        </div>

        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-inkmuted">
          <span>
            Header checkbox selects the <strong>current page</strong> ({pageRows.length} row{pageRows.length === 1 ? '' : 's'}).
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {matches.length > pageRows.length && !filteredAllChecked && (
              <button type="button" className="btn btn-outline btn-sm" onClick={selectAllFiltered}>
                Select All Filtered ({matches.length})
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

        <div className="max-h-[46vh] overflow-auto border border-line rounded">
          <table className="dt dt-nowrap-head w-full">
            <thead>
              <tr>
                <th>
                  <label className="inline-flex cursor-pointer items-center gap-1.5" title="Select all rows on current page">
                    <input
                      type="checkbox"
                      aria-label="Select all on current page"
                      checked={pageAllChecked}
                      onChange={(e) => toggleCurrentPage(e.target.checked)}
                    />
                    <span>Page</span>
                  </label>
                </th>
                <th>DC Number</th>
                <th>DC Date</th>
                <th>Source Location</th>
                <th>Destination Location</th>
                <th>Total Items</th>
                <th>Total Quantity</th>
                <th>Pending Invoice Quantity</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row) => {
                const pending = (row.items || [])
                  .map((line) => ({ ...line, qty: Math.max(0, Number(line.qty || 0) - Number(line.billedQty || 0)) }))
                  .filter((line) => line.qty > 0);
                const checked = selectedSet.has(String(row._id));
                return (
                  <tr key={row._id} className={checked ? 'bg-blue-50/40' : undefined}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={'Select ' + row.dcNo}
                        checked={checked}
                        onChange={(e) => toggleRow(String(row._id), e.target.checked)}
                      />
                    </td>
                    <td className="font-semibold">{row.dcNo}</td>
                    <td>{row.dcDate ? new Date(row.dcDate).toLocaleDateString('en-GB') : '—'}</td>
                    <td>{row.sourceLocationName || '—'}</td>
                    <td>{row.toLocationName || '—'}</td>
                    <td>{(row.items || []).length}</td>
                    <td>{totalsText(row.items || [])}</td>
                    <td>{totalsText(pending)}</td>
                    <td>{(row.items || []).some((line) => (line.billedQty || 0) > 0) ? 'Partially Invoiced' : 'Pending Invoice'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!matches.length && <p className="p-3 text-sm">No eligible challans match these filters.</p>}
        </div>

        {totalPages > 1 && (
          <div className="mt-2 flex items-center justify-between text-xs text-inkmuted">
            <span>Showing page {safePage} of {totalPages} ({matches.length} eligible DC{matches.length === 1 ? '' : 's'})</span>
            <div className="flex items-center gap-1.5">
              <button type="button" className="btn btn-outline btn-sm" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Prev
              </button>
              <button type="button" className="btn btn-outline btn-sm" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                Next
              </button>
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-sm">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span>Selected DCs: <strong>{selectedRows.length}</strong></span>
            <span>Selected Items: <strong>{selectedPendingItems.length}</strong></span>
            <span>Selected Qty: <strong>{totalsText(selectedPendingItems)}</strong></span>
          </div>
          <button
            className="btn btn-primary"
            type="button"
            disabled={!selectedRows.length || Boolean(compatibilityError)}
            onClick={importSelected}
          >
            Import Selected DCs ({selectedRows.length})
          </button>
        </div>
      </dialog>
    </>
  );
}

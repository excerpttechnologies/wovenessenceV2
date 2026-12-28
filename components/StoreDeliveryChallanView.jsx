'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import Toolbar from './Toolbar';
import NumberedPager, { SortHeader } from './NumberedPager';
import FilterPanel from './FilterPanel';
import StoreReceivePanel from './StoreReceivePanel';
import StoreTradeDocument from './StoreTradeDocument';
import { useScope } from './ScopeContext';
import { fmt, toCsv, toXlsHtml, download, printTable, exportFullData, formatFileSize } from '@/lib/format';

/* ==========================================================================
   Inter Store Delivery Challan list - two tables on one page, laid out exactly
   like /admin/transport/delivery (Pending above Completed).

   Each grid owns its search, column visibility, sorting, paging, refresh and
   exports, so the two sections never disturb each other. The Filter card and
   the top-bar scope are shared and applied to BOTH grids and the summary
   cards. The Pending/Completed split is the API's `tab` parameter - Pending
   is everything not fully invoiced, Completed is status 'invoiced', which the
   Sales Invoice route sets only after billing AND stock moves complete.
   ========================================================================== */

const ENDPOINT = '/api/is-delivery-challan';
const BASE = '/admin/transaction/interstoresell/deliverychallan';
const SCREEN = BASE;
const EXPORT_PAGE = 500;
const EXPORT_MAX = 50000;

const COLUMNS = [
  { k: 'dcNo', t: 'DC No' },
  { k: 'dcDate', t: 'DC Date', f: 'date' },
  { k: 'locationId', t: 'From Store', f: 'ref' },
  { k: 'toLocationId', t: 'To Store', f: 'ref' },
  { k: 'stockPointId', t: 'Stock Point', f: 'ref' },
  { k: 'totalQty', t: 'Total Qty', f: 'amount' },
  { k: 'status', t: 'Status' },
];

/* Display labels only - the stored status values are unchanged. 'invoiced'
   is reachable solely through a fully posted Sales Invoice. */
const statusLabel = (r) => {
  if (r.receivingStatus === 'rejected') return 'Rejected';
  if (r.dcType === 'return') return r.receivingStatus === 'accepted' ? 'Return Accepted' : 'Return Pending';
  if (r.status === 'invoiced') return 'Completed DC';
  if (r.status === 'cancelled') return 'Cancelled';
  return 'Pending DC';
};
const statusTone = (r) => {
  if (r.receivingStatus === 'rejected' || r.status === 'cancelled') return 'red';
  if (r.status === 'invoiced' || r.receivingStatus === 'accepted') return 'green';
  return 'yellow';
};

/* Same eligibility the listing always applied: an invoiced, received or
   cancelled challan keeps View and Print only. */
const editEligible = (r) => !(r.status === 'cancelled' || r.salesInvoiceId || r.hasSalesInvoice || r.status === 'invoiced');
const deleteEligible = (r) => !(r.receivedAt || r.salesInvoiceId || r.hasSalesInvoice || r.status === 'cancelled' || r.status === 'invoiced');

const FILTERS = [
  { k: 'toLocationId', label: 'Destination Store', type: 'ref', ref: 'companylocations', placeholder: 'Select Store' },
  { k: 'startDate', label: 'Start Date', type: 'date' },
  { k: 'endDate', label: 'End Date', type: 'date' },
];

const SUMMARY_CARDS = [
  { k: 'totalCount', label: 'Total DC' },
  { k: 'pendingCount', label: 'Pending DC' },
  { k: 'completedCount', label: 'Completed DC' },
  { k: 'pcsQty', label: 'Total PCS', qty: true },
  { k: 'mtrQty', label: 'Total MTR', qty: true },
];

/* One grid: its own search, column visibility, exports, paging and fetch -
   the same shape as DeliveryView's DeliveryGrid. */
function DcGrid({
  tab, title, emptyText, applied, business, location, finYear,
  refreshKey, onView, onChanged, mayCreate, mayUpdate, mayDelete, showAdd = true,
}) {
  const router = useRouter();
  const [state, setState] = useState({ rows: [], labels: {}, page: 1, pages: 1, total: 0, perPage: null });
  const [search, setSearch] = useState('');
  const [hidden, setHidden] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(null);
  const [sort, setSort] = useState({ key: null, dir: null });
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState(null);

  const visible = COLUMNS.filter((c) => !hidden.includes(c.t));

  /* the query both the pager and the exports share, so they can never ask
     for different rows */
  const buildQs = useCallback((pageNo, size) => {
    const qs = new URLSearchParams({
      page: String(pageNo),
      search,
      tab,
      business: business || '',
      location: location || '',
      finYear: finYear || '',
    });
    if (applied.toLocationId) qs.set('toLocationId', applied.toLocationId);
    if (applied.startDate) qs.set('startDate', applied.startDate);
    if (applied.endDate) qs.set('endDate', applied.endDate);
    if (size) qs.set('perPage', String(size));
    if (sort.key && sort.dir) {
      qs.set('sortBy', sort.key);
      qs.set('sortDir', sort.dir);
    }
    return qs;
  }, [search, tab, business, location, finYear, applied, sort]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(ENDPOINT + '?' + buildQs(page, perPage || undefined), { cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setExportMessage({ tone: 'err', text: d.error || `Could not load ${title} (${r.status}).` });
        return;
      }
      setExportMessage(null);
      setState({
        rows: d.rows || [], labels: d.labels || {},
        page: d.page || 1, pages: d.pages || 1, total: d.total || 0,
        perPage: Number(d.perPage) || null,
      });
    } catch {
      setExportMessage({ tone: 'err', text: 'Network error - could not reach the server.' });
    } finally {
      setLoading(false);
    }
  /* refreshKey sits in the deps unread: bumping it gives load a new identity
     so the effect refetches - the same contract DeliveryView's grids keep */
  }, [buildQs, page, perPage, title, refreshKey]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [search, business, location, finYear, applied]);

  const cellText = (row, col, labels = state.labels) => {
    if (col.k === 'status') return statusLabel(row);
    if (col.f === 'ref') return labels[String(row[col.k])] || '';
    return col.f ? fmt(col.f, row[col.k]) : (row[col.k] ?? '');
  };

  const cell = (row, col) => {
    if (col.k === 'status') {
      return (
        <div className="flex flex-col gap-0.5">
          <span className={'pill pill-' + statusTone(row)}>{statusLabel(row)}</span>
          {row.receivingStatus === 'rejected' && row.rejectionReason && (
            <span className="max-w-[200px] truncate text-[11px] text-danger" title={row.rejectionReason}>
              Reason: {row.rejectionReason}
            </span>
          )}
          {row.dcType === 'return' && (
            <span className="text-[11px] text-inkmuted">Return DC</span>
          )}
        </div>
      );
    }
    return cellText(row, col);
  };

  const exportHeaders = () => visible.map((c) => c.t);
  const exportRows = (rows, labels) => rows.map((r) => visible.map((c) => cellText(r, c, labels)));
  const fileBase = tab === 'completed' ? 'completed-delivery-challans' : 'pending-delivery-challans';

  /* CSV / Excel / PDF collect EVERY row the current search + filters match,
     not just the page on screen - the same contract ListView's export kept. */
  async function fetchAllRows() {
    let rows = [];
    let labels = {};
    let pageNo = 1;
    let pages = 1;
    do {
      const r = await fetch(ENDPOINT + '?' + buildQs(pageNo, EXPORT_PAGE), { cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `the server answered ${r.status}`);
      rows = rows.concat(d.rows || []);
      labels = { ...labels, ...(d.labels || {}) };
      pages = Number(d.pages) || 1;
      pageNo += 1;
    } while (pageNo <= pages && rows.length < EXPORT_MAX);
    return { rows, labels, truncated: pageNo <= pages };
  }

  async function runExport(kind) {
    if (exporting) return;
    setExporting(true);
    setExportMessage(null);
    try {
      const { rows, labels, truncated } = await fetchAllRows();
      const headers = exportHeaders();
      const body = exportRows(rows, labels);
      if (kind === 'csv') {
        download(fileBase + '.csv', toCsv(headers, body), 'text/csv');
      } else if (kind === 'excel') {
        download(fileBase + '.xls', toXlsHtml(title, headers, body), 'application/vnd.ms-excel');
      } else {
        printTable(title, headers, body);
      }
      setExportMessage(truncated
        ? { tone: 'warn', text: `Exported the first ${body.length} rows. Narrow the filter to take the rest.` }
        : null);
    } catch (e) {
      setExportMessage({ tone: 'err', text: `Could not build the export - ${e.message || 'the server did not answer.'}` });
    } finally {
      setExporting(false);
    }
  }

  function fullExportParams(mode) {
    const params = { tab };
    if (business) params.business = business;
    if (location) params.location = location;
    if (finYear) params.finYear = finYear;
    if (mode !== 'all') {
      if (search) params.search = search;
      if (applied.toLocationId) params.toLocationId = applied.toLocationId;
      if (applied.startDate) params.startDate = applied.startDate;
      if (applied.endDate) params.endDate = applied.endDate;
    }
    if (sort.key && sort.dir) {
      params.sortBy = sort.key;
      params.sortDir = sort.dir;
    }
    return params;
  }

  async function runFullExport(mode) {
    if (exporting) return;
    setExporting(true);
    setExportMessage(null);
    try {
      const result = await exportFullData({
        endpoint: ENDPOINT,
        params: fullExportParams(mode),
        title,
        fileBase: title,
      });
      const size = formatFileSize(result.bytes);
      setExportMessage({
        tone: result.truncated ? 'warn' : 'ok',
        text: `${result.filename}${size ? ` (${size})` : ''} - ${result.rows.toLocaleString('en-IN')} record${result.rows === 1 ? '' : 's'}.`
          + (result.truncated ? ' The server capped the export; narrow the filter to take the rest.' : ''),
      });
    } catch (e) {
      setExportMessage({ tone: 'err', text: `Could not build the full export - ${e.message || 'the server did not answer.'}` });
    } finally {
      setExporting(false);
    }
  }

  async function remove(row) {
    const label = row.dcNo ? `DC ${row.dcNo}` : 'this Delivery Challan';
    if (!window.confirm(`Cancel ${label}? It will no longer be invoiced.`)) return;
    const r = await fetch(ENDPOINT + '/' + row._id, { method: 'DELETE' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      window.alert(d.error || 'Could not cancel this Delivery Challan.');
      return;
    }
    onChanged();
  }

  const addHref = () => {
    const qs = new URLSearchParams();
    if (business) qs.set('business', business);
    if (location) qs.set('location', location);
    if (finYear) qs.set('finYear', finYear);
    const s = qs.toString();
    return BASE + '/add' + (s ? '?' + s : '');
  };

  return (
    <div className="card">
      <div className="card-head">
        <span className="card-title">{title}</span>
        <span className="flex-1" />
        <button type="button" className="btn btn-ghost" onClick={load}>
          <Icon name="refresh" size={14} /> Refresh
        </button>
      </div>

      <div className="card-body">
        <Toolbar
          columns={COLUMNS}
          hidden={hidden}
          onToggleColumn={(t) => setHidden((h) => (h.includes(t) ? h.filter((x) => x !== t) : [...h, t]))}
          search={search}
          onSearch={setSearch}
          {...(showAdd ? { onAdd: () => window.open(addHref(), '_blank', 'noopener') } : {})}
          showAdd={showAdd}
          addDisabled={!mayCreate}
          addDisabledReason="You do not have Create permission for this screen."
          onExportCsv={() => runExport('csv')}
          onExportExcel={() => runExport('excel')}
          onExportPdf={() => runExport('pdf')}
          onExportFull={runFullExport}
          exporting={exporting}
          exportingLabel={`Building the full ${title} export...`}
        />

        {exportMessage && (
          <div className={'mt-2 text-[12.5px] ' + (exportMessage.tone === 'err' ? 'text-danger' : exportMessage.tone === 'warn' ? 'text-[#9a6700]' : 'text-okgreen')}>
            {exportMessage.text}
          </div>
        )}

        <div className="mt-3 overflow-x-auto">
          <table className="dt dt-nowrap-head">
            <thead>
              <tr>
                <th>Action</th>
                {visible.map((c, i) => (
                  <SortHeader
                    key={c.t + i}
                    label={c.t}
                    sortKey={c.k}
                    sort={sort}
                    onSort={(next) => { setSort(next); setPage(1); }}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={visible.length + 1} className="dt-empty"><span className="spin" /></td></tr>
              )}
              {!loading && state.rows.length === 0 && (
                <tr><td colSpan={visible.length + 1} className="dt-empty">{emptyText}</td></tr>
              )}
              {!loading && state.rows.map((row) => (
                <tr key={row._id}>
                  <td>
                    <span className="inline-flex items-center gap-1.5">
                      <button className="act-btn act-blue" title="View" onClick={() => onView(row)}>
                        <Icon name="eye" size={12} />
                      </button>
                      {mayUpdate && editEligible(row) && (
                        <button
                          className="act-btn act-amber" title="Edit"
                          onClick={() => window.open(BASE + '/' + row._id, '_blank', 'noopener')}
                        >
                          <Icon name="pencil" size={12} />
                        </button>
                      )}
                      <button
                        className="btn btn-sm"
                        title="Print"
                        onClick={() => router.push(BASE + '/print/' + row._id)}
                      >
                        <Icon name="file" size={14} /> Print
                      </button>
                      {mayDelete && deleteEligible(row) && (
                        <button className="act-btn act-red" title="Cancel DC" onClick={() => remove(row)}>
                          <Icon name="trash" size={12} />
                        </button>
                      )}
                    </span>
                  </td>
                  {visible.map((c, i) => <td key={c.t + i}>{cell(row, c)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <NumberedPager
          page={state.page}
          pages={state.pages}
          total={state.total}
          shown={state.rows.length}
          perPage={perPage || state.perPage || 10}
          onPage={setPage}
          onPerPage={(n) => { setPerPage(n); setPage(1); }}
        />
      </div>
    </div>
  );
}

export default function StoreDeliveryChallanView() {
  const { business, location, finYear, businessReady, locationReady, can, perms } = useScope();
  const router = useRouter();
  const interStoreMenuMode = perms?.capabilities?.interStoreMenuMode;
  const [applied, setApplied] = useState({ toLocationId: '', startDate: '', endDate: '' });
  const [summary, setSummary] = useState(null);
  const [viewRow, setViewRow] = useState(null);
  /* bumped after a cancel so BOTH grids refetch - a cancelled challan keeps
     its Pending badge, but an invoiced one posted elsewhere must move */
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshAll = useCallback(() => setRefreshKey((k) => k + 1), []);

  const scopePending = !businessReady || !locationReady;
  const noBusiness = !scopePending && !business;

  /* summary cards describe the whole filtered set - fetched once here with
     tab=all so neither table's own search narrows them */
  useEffect(() => {
    if (scopePending || noBusiness) return;
    const qs = new URLSearchParams({
      tab: 'all', perPage: '1',
      business: business || '', location: location || '', finYear: finYear || '',
    });
    if (applied.toLocationId) qs.set('toLocationId', applied.toLocationId);
    if (applied.startDate) qs.set('startDate', applied.startDate);
    if (applied.endDate) qs.set('endDate', applied.endDate);
    let live = true;
    fetch(ENDPOINT + '?' + qs, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (live) setSummary(d.summary || null); })
      .catch(() => {});
    return () => { live = false; };
  }, [business, location, finYear, applied, scopePending, noBusiness, refreshKey]);

  const mayCreate = can(SCREEN, 'create');
  const mayUpdate = can(SCREEN, 'update');
  const mayDelete = can(SCREEN, 'delete');

  const shared = {
    applied, business, location, finYear, refreshKey,
    onView: (row) => setViewRow(row),
    onChanged: refreshAll,
    mayCreate, mayUpdate, mayDelete,
  };

  return (
    <>
      {summary && (
        <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {SUMMARY_CARDS.map((c) => (
            <div key={c.k} className="card flex items-center gap-4 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-inkmuted">
                  {c.label}
                </div>
                <div className="mt-1 text-[20px] font-bold text-brand">
                  {c.qty
                    ? Math.round(Number(summary[c.k] || 0) * 100) / 100
                    : (summary[c.k] ?? 0)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <FilterPanel filters={FILTERS} onSearch={setApplied} />

      {/* the destination store accepts its deliveries here, above the lists -
         the same slot ListView's beforeTable occupied */}
      <StoreReceivePanel />

      {!scopePending && !noBusiness && (
        <>
          <div className="mt-3">
            {interStoreMenuMode === 'different_gstin' && mayCreate && (
              <div className="mb-3 flex justify-end">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => router.push('/admin/transaction/interstoresell/dcreturn/add')}
                >
                  <Icon name="plus" size={14} /> DC Return (RDC)
                </button>
              </div>
            )}
            <DcGrid
              {...shared}
              tab="pending"
              title="Pending Delivery Challans"
              emptyText="NO PENDING DELIVERY CHALLAN RECORDS FOUND."
              showAdd
            />
          </div>
          <div className="mt-4">
            <DcGrid
              {...shared}
              tab="completed"
              title="Completed Delivery Challans"
              emptyText="NO COMPLETED DELIVERY CHALLAN RECORDS FOUND."
              showAdd={false}
            />
          </div>
        </>
      )}

      {viewRow && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onMouseDown={() => setViewRow(null)}
        >
          <div className="my-4 w-full max-w-6xl" onMouseDown={(e) => e.stopPropagation()}>
            <StoreTradeDocument kind="challan" id={viewRow._id} onClose={() => setViewRow(null)} />
          </div>
        </div>
      )}
    </>
  );
}

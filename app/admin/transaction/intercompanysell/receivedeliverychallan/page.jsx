'use client';
import { useCallback, useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import { useScope } from '@/components/ScopeContext';
import { useClientTable } from '@/components/NumberedPager';

/* Inter Company Sell -> Receive Delivery Challan.

   The INBOX of whichever branch is selected in the top bar: challans another
   branch raised and addressed HERE, each with one button to accept it.

   Not a ListView. This screen creates nothing - there is no ADD - and its row
   action is "Receive", which ListView has no hook for. Bending a component
   every other list depends on, for one screen, is the worse trade; this calls
   /api/ic-receive-delivery-challan directly instead.

   Changing Business or Location in the top bar changes whose inbox this is.

   RECEIPT IS AN APPROVAL, not an automatic consequence of sending. The
   sending branch's despatch takes the goods off ITS stock and leaves them in
   transit; nothing exists at this end until someone here approves the
   challan. That is what the To Receive tab is for.

   Two tabs, and the first one holds both halves of the story:

     Received  challans WAITING for this branch to approve sit at the top,
               each with an Approve button; approving one drops it into the
               received list below. One screen, so the operator never has to
               remember to look in a second place for work to do.
               Each received line can be PART-returned from here, for the
               damaged quantity only.
     Returns   what has come back on challans THIS branch sent, so the
               sender sees damaged goods without a screen of their own

   Receiving DOES move stock - it creates barcodeLabel rows under this branch,
   which is what lets it sell the goods. See lib/icReceive.js. */

const money = (v) => Number(v || 0).toFixed(2);
const day = (v) => (v ? new Date(v).toLocaleDateString('en-GB') : '-');

export default function ReceiveDeliveryChallanPage() {
  const scope = useScope();

  const [rows, setRows] = useState([]);
  const [labels, setLabels] = useState({});
  const [loading, setLoading] = useState(false);
  const [flash, setFlash] = useState(null);
  /* the challan whose lines are open in the popup */
  const [detailRow, setDetailRow] = useState(null);
  const [busy, setBusy] = useState('');
  const [tab, setTab] = useState('received');
  /* Challans addressed here that nobody has approved yet. Kept apart from
     `rows` so they can be shown first and styled as work to do, rather
     than mixed into the archive and sorted by date like everything else. */
  const [pending, setPending] = useState([]);
  /* returnQty is keyed challanId|barcodeNo so two challans carrying the same
     barcode cannot share a box */
  const [returnQty, setReturnQty] = useState({});
  /* Delete confirmation state */
  const [deleteCandidate, setDeleteCandidate] = useState(null);

  const label = (id) => labels[String(id)] || '-';

  const load = useCallback(async () => {
    if (!scope.business || !scope.locationReady) { setRows([]); setPending([]); return; }
    setLoading(true);

    /* The endpoint answers one state at a time - receivedAt is either null or
       set, never both - so the Received tab asks twice and shows the two
       groups together. Two small reads beat teaching the route a third
       meaning of `received`. */
    const ask = (view, received) => {
      const qs = new URLSearchParams({
        business: scope.business,
        location: scope.location || '',
        finYear: scope.finYear || '',
        view,
        received,
        perPage: '100',
      });
      return fetch('/api/ic-receive-delivery-challan?' + qs, { cache: 'no-store' })
        .then((r) => r.json());
    };

    try {
      if (tab === 'returns') {
        const d = await ask('returns', 'no');
        setRows(Array.isArray(d.rows) ? d.rows : []);
        setPending([]);
        setLabels(d.labels || {});
        return;
      }

      const [waiting, done] = await Promise.all([
        ask('incoming', 'no'),
        ask('incoming', 'yes'),
      ]);
      /* `awaiting` is what renderRow reads to colour the row, say
         "Awaiting approval" and offer the Approve button. It is set here
         rather than in the markup because it is a fact about WHICH LIST a
         challan came from - the unapproved read - and the row itself carries
         nothing that distinguishes it. */
      setPending((Array.isArray(waiting.rows) ? waiting.rows : [])
        .map((r) => ({ ...r, awaiting: true })));
      setRows(Array.isArray(done.rows) ? done.rows : []);
      /* both halves carry their own business and location names */
      setLabels({ ...(waiting.labels || {}), ...(done.labels || {}) });
    } catch {
      setRows([]);
      setPending([]);
      setFlash({ type: 'err', msg: 'Could not load incoming challans.' });
    } finally {
      setLoading(false);
    }
  }, [scope.business, scope.location, scope.locationReady, scope.finYear, tab]);

  useEffect(() => { load(); }, [load]);

  /* Approve = receive. Posting without an `action` reaches the RECEIVE
     branch of /api/ic-receive-delivery-challan, which calls the one
     definition of receiving in lib/icReceive.js - the same helper the retry
     path and the backfill script use, so the three cannot drift apart.

     That endpoint is idempotent: a challan already approved answers 409
     rather than landing the stock twice, which is what makes a double-click
     harmless. */
  async function approve(row) {
    setBusy(row._id);
    setFlash(null);
    try {
      const r = await fetch('/api/ic-receive-delivery-challan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row._id, business: scope.business, location: scope.location }),
      });
      const d = await r.json();
      if (!r.ok) {
        setFlash({ type: 'err', msg: d.error || 'Could not approve that challan.' });
        return;
      }
      setFlash({ type: 'ok', msg: 'Challan ' + (row.dcNo || '') + ' approved - the goods are now in this branch.' });
      load();
    } catch {
      setFlash({ type: 'err', msg: 'Could not approve that challan.' });
    } finally {
      setBusy('');
    }
  }

  /* Receive All pending challans at once */
  async function approveAll() {
    const receivable = pending.filter(row => row.transactionType !== 'consignment' || scope.location === String(row.toLocationId));
    if (!receivable.length) {
      setFlash({ type: 'err', msg: 'No pending challans to receive.' });
      return;
    }
    setBusy('all');
    setFlash(null);
    try {
      const results = await Promise.allSettled(
        receivable.map((row) =>
          fetch('/api/ic-receive-delivery-challan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: row._id, business: scope.business, location: scope.location }),
          }).then((r) => r.json())
        )
      );
      const failed = results.filter((r) => r.status === 'rejected' || !r.value?.ok);
      if (failed.length > 0) {
        setFlash({ type: 'err', msg: `Failed to receive ${failed.length} of ${receivable.length} challans.` });
      } else {
        setFlash({ type: 'ok', msg: `All ${receivable.length} challans received successfully.` });
        load();
      }
    } catch {
      setFlash({ type: 'err', msg: 'Could not receive challans.' });
    } finally {
      setBusy('');
    }
  }

  /* A confirmation is about the action just taken, so it should not sit on
     screen afterwards - it read as if every tab had just returned something.
     Errors stay until the next action, since they need acting on. */
  useEffect(() => {
    if (!flash || flash.type !== 'ok') return undefined;
    const timer = setTimeout(() => setFlash(null), 4000);
    return () => clearTimeout(timer);
  }, [flash]);

  const qtyKey = (row, line) => row._id + '|' + (line.barcodeNo || '');

  /* On the Returns tab this branch can be at EITHER end of the challan, so
     the Business column shows the OTHER party and says which way the goods
     are travelling. */
  const weSent = (row) => String(row.businessId) === String(scope.business);
  const other = (row) => (weSent(row)
    ? { businessId: row.toBusinessId, locationId: row.toLocationId, way: '' }
    : { businessId: row.businessId, locationId: row.locationId, way: 'we returned' });
  /* what may still be REQUESTED: the physical remainder, less what is
     already sitting in a pending request awaiting the sender (the two-step
     return, 01-10-2026) */
  const pendingOf = (row, line) => (row.returnRequests || [])
    .filter((r) => r.status === 'pending')
    .reduce((a, r) => a + (r.lines || [])
      .filter((l) => String(l.barcodeNo || '').trim().toLowerCase() === String(line.barcodeNo || '').trim().toLowerCase())
      .reduce((n, l) => n + (Number(l.qty) || 0), 0), 0);
  /* capped at what the store still holds from this challan (row.stockLeft,
     from the API): a piece already SOLD at the POS cannot be returned */
  const leftToReturn = (row, line) => {
    const byChallan = (Number(line.qty) || 0) - (Number(line.returnedQty) || 0);
    const key = String(line.barcodeNo || '').trim().toLowerCase();
    const onHand = row.stockLeft ? (Number(row.stockLeft[key]) || 0) : byChallan;
    return Math.max(0, Math.min(byChallan, onHand) - pendingOf(row, line));
  };

  /* Send back only the lines with a quantity typed against them. */
  async function sendReturn(row) {
    const lines = (row.items || [])
      .map((line) => ({ barcodeNo: line.barcodeNo, qty: Number(returnQty[qtyKey(row, line)]) || 0 }))
      .filter((l) => l.qty > 0);

    if (!lines.length) {
      setFlash({ type: 'err', msg: 'Enter how many to return against a line first.' });
      return;
    }

    setBusy(row._id);
    setFlash(null);
    try {
      const r = await fetch('/api/ic-receive-delivery-challan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row._id, business: scope.business, action: 'return', lines }),
      });
      const d = await r.json();
      if (!r.ok) {
        setFlash({ type: 'err', msg: d.error || 'Could not record the return.' });
        return;
      }
      const total = lines.reduce((a, l) => a + l.qty, 0);
      setFlash({ type: 'ok', msg: 'Return request for ' + total + ' sent to the sender for approval - challan ' + (row.dcNo || '') + '.' });
      setReturnQty({});
      /* the request is sent - close the popup so the success message on the
         page is what the operator sees */
      setDetailRow(null);
      load();
    } catch {
      setFlash({ type: 'err', msg: 'Could not record the return.' });
    } finally {
      setBusy('');
    }
  }

  /* Show delete confirmation dialog */
  function confirmDelete(row) {
    setDeleteCandidate(row);
  }

  /* Delete received delivery challan */
  async function deleteReceivedDC() {
    if (!deleteCandidate) return;
    setBusy(deleteCandidate._id);
    setFlash(null);
    try {
      const r = await fetch(`/api/ic-receive-delivery-challan/${deleteCandidate._id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business: scope.business }),
      });
      const d = await r.json();
      if (!r.ok) {
        setFlash({ type: 'err', msg: d.error || 'Could not delete the received delivery challan.' });
        setDeleteCandidate(null);
        return;
      }
      setFlash({ type: 'ok', msg: d.message || 'Receive Delivery Challan deleted successfully.' });
      setDeleteCandidate(null);
      load();
    } catch {
      setFlash({ type: 'err', msg: 'Could not delete the received delivery challan.' });
      setDeleteCandidate(null);
    } finally {
      setBusy('');
    }
  }

  /* Sorting and paging (19-10-2026) over the rows already loaded - one per
     table, so each keeps its own order and page. The value is what the
     cell shows. */
  const shownValue = (row, key) => {
    if (key === 'business') return label(tab === 'returns' ? other(row).businessId : row.businessId);
    if (key === 'location') return label(tab === 'returns' ? other(row).locationId : row.locationId);
    if (key === 'dcNo') return row.dcNo || '';
    if (key === 'dcDate') return row.dcDate ? new Date(row.dcDate) : '';
    if (key === 'totalQty') return Number(row.totalQty || 0);
    if (key === 'netValue') return Number(row.netValue || 0);
    if (key === 'last') {
      if (tab === 'returns') {
        return (row.returns || []).reduce((a, ev) => a + (ev.lines || []).reduce((n, l) => n + (Number(l.qty) || 0), 0), 0);
      }
      return row.awaiting || !row.receivedAt ? '' : new Date(row.receivedAt);
    }
    return '';
  };
  const pendingView = useClientTable(pending, shownValue);
  const rowsView = useClientTable(rows, shownValue);

  /* ONE ROW RENDERER, TWO TABLES.

     The waiting challans and the approved ones are separate sections on
     screen - the same shape Purchase > Goods Received uses for Pending and
     Completed - but they are the same kind of row, so they are drawn by
     one function. Two copies of this markup would drift the moment a
     column changed. */
  const renderRow = (row, i) => {
    /* Determine if Edit/Delete should be shown:
       - Only for received (not awaiting) challans
       - Not if linked to invoice or has returns/return requests
       - Not if deleted */
    const canModify = !row.awaiting 
      && row.receivedAt 
      && !row.deletedAt 
      && !row.icSalesInvoiceId
      && !(Array.isArray(row.returns) && row.returns.length)
      && !(Array.isArray(row.returnRequests) && row.returnRequests.some(r => r?.status === 'approved' || r?.status === 'pending'));

    return (
      <tr key={row._id} className={row.awaiting ? 'bg-[#fff8e6]' : undefined}>
                  <td>
                    <span className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        className="act-btn act-blue"
                        title="View"
                        onClick={() => setDetailRow(row)}
                      >
                        <Icon name="eye" size={12} />
                      </button>
                      {/* Approve only where there is something to approve.
                          Disabled while its own request is in flight, so a
                          second click cannot start a second receipt. */}
                      {row.awaiting && (
                        <button
                          type="button"
                          className="act-btn act-green disabled:opacity-50"
                          title={'Approve challan ' + (row.dcNo || '')}
                          disabled={busy === row._id || (row.transactionType === 'consignment' && scope.location !== String(row.toLocationId))}
                          onClick={() => approve(row)}
                        >
                          <Icon name="check" size={12} />
                        </button>
                      )}
                      {/* Edit and Delete for received challans */}
                      {canModify && (
                        <>
                          <button
                            type="button"
                            className="act-btn act-primary"
                            title="Edit Received Delivery Challan"
                            onClick={() => window.location.href = `/admin/transaction/intercompanysell/receivedeliverychallan/${row._id}`}
                          >
                            <Icon name="edit" size={12} />
                          </button>
                          <button
                            type="button"
                            className="act-btn act-danger"
                            title="Delete Received Delivery Challan"
                            onClick={() => confirmDelete(row)}
                          >
                            <Icon name="trash" size={12} />
                          </button>
                        </>
                      )}
                    </span>
                  </td>
                  <td className="text-center">{i + 1}</td>
                  <td>
                    {label(tab === 'returns' ? other(row).businessId : row.businessId)}
                    {tab === 'returns' && (
                      <div className={'text-[11px] ' + (weSent(row) ? 'text-danger' : 'text-inkmuted')}>
                        {other(row).way}
                      </div>
                    )}
                  </td>
                  <td>{row.dcNo || '-'}</td>
                  <td>{day(row.dcDate)}</td>
                  <td>{label(tab === 'returns' ? other(row).locationId : row.locationId)}</td>
                  <td className="whitespace-nowrap px-3 text-center">{money(row.totalQty)}</td>
                  <td className="whitespace-nowrap px-3 text-center">{row.transactionType === 'consignment' ? '?' : money(row.netValue)}</td>
                  <td className="whitespace-nowrap">
                    {tab === 'returns' ? (
                      <span className="font-semibold text-danger">
                        {(row.returns || []).reduce(
                          (a, ev) => a + (ev.lines || []).reduce((n, l) => n + (Number(l.qty) || 0), 0), 0
                        )}
                      </span>
                    ) : row.awaiting
                      ? <span className="whitespace-nowrap text-[12px] font-semibold text-warnyellow">Awaiting approval</span>
                      : day(row.receivedAt)}
                  </td>
              </tr>
  );
  };

  /* The table both sections use. `list` decides what is in it; awaiting
     rows carry their own flag, set where the list is built. */
  const grid = (list, emptyText, view) => (
    <div className="overflow-x-auto">
      <table className="dt dt-nowrap-head">
        <thead>
          <tr>
            <th>Action</th>
            <th>#</th>
            {view.th(tab === 'returns' ? 'Business' : 'From Business', 'business')}
            {view.th('DC No', 'dcNo')}
            {view.th('DC Date', 'dcDate')}
            {view.th(tab === 'returns' ? 'Location' : 'From Location', 'location')}
            {view.th('Total Qty', 'totalQty', 'whitespace-nowrap text-center')}
            {view.th('Total Value', 'netValue', 'whitespace-nowrap text-center')}
            {view.th(tab === 'returns' ? 'Returned' : 'Received On', 'last', 'whitespace-nowrap')}
          </tr>
        </thead>
        <tbody>
          {loading && <tr><td colSpan={9} className="dt-empty">Loading...</td></tr>}

          {!loading && !scope.business && (
            <tr><td colSpan={9} className="dt-empty">
              Select a Business in the top bar to see what is addressed to it.
            </td></tr>
          )}

          {!loading && scope.business && !list.length && (
            <tr><td colSpan={9} className="dt-empty">{emptyText}</td></tr>
          )}

          {!loading && view.rows.map((row, i) => renderRow(row, view.offset + i))}
        </tbody>
      </table>
      {view.pager}
    </div>
  );

  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center border-b border-line pb-2">
        <span className="card-title">Receive Delivery Challans</span>
        <span className="flex-1" />
        <button type="button" className="btn" onClick={load}>
          <Icon name="refresh" size={14} /> Refresh
        </button>
      </div>

      {flash && (
        <div
          className={'mb-3 rounded border px-3 py-2 text-[13px] '
            + (flash.type === 'ok'
              ? 'border-green-300 bg-green-50 text-green-800'
              : 'border-danger bg-[#fdf1f1] text-danger')}
        >
          {flash.msg}
        </div>
      )}

      {/* The Returns tab that sat here moved to its own page - Inter
          Company Sell > Consignment (user, 01-10-2026). `tab` stays, fixed
          on 'received', so the branches below need no rework; returning
          damaged goods is still done HERE, inside a received challan's
          popup. */}

      {/* WAITING FOR APPROVAL - its own section, above the list, so work to
          do is never mixed in with work already done. Only on the Received
          tab: a return is not something to approve. */}
      {tab === 'received' && (
        <div className="mb-5">
          <div className="mb-2 flex items-center justify-between border-b border-line pb-2">
            <div className="flex items-center gap-2">
              <span className="card-title">Pending Delivery Challans</span>
              {pending.length > 0 && (
                <span className="rounded bg-[#fff3cd] px-2 py-0.5 text-[11.5px] font-semibold text-warnyellow">
                  {pending.length} awaiting approval
                </span>
              )}
            </div>
            {pending.length > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={approveAll}
                disabled={busy === 'all'}
              >
                {busy === 'all' ? 'Receiving...' : 'Receive All'}
              </button>
            )}
          </div>
          {grid(pending, 'Nothing waiting for approval.', pendingView)}
        </div>
      )}

      <div className="mb-2 flex items-center border-b border-line pb-2">
        <span className="card-title">
          {tab === 'returns' ? 'Returns' : 'Received Delivery Challans'}
        </span>
      </div>
      {grid(rows, tab === 'returns'
        ? 'No returns involving this branch.'
        : 'Nothing approved into this branch yet.', rowsView)}

      {/* Challan detail.

          Was an inline expanding row; a popup keeps the list compact and gives
          the lines the full width, which matters once the Return Qty column is
          on them. The Return controls live INSIDE here, so returning is done
          from the same place the lines are read. */}
      {detailRow && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onMouseDown={() => setDetailRow(null)}
        >
          <div
            className="my-6 w-full max-w-6xl rounded-lg bg-white shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-line px-5 py-3">
              <span className="card-title">Challan {detailRow.dcNo || ''}</span>
              <span className="text-[12px] text-inkmuted">
                {day(detailRow.dcDate)} &middot;{' '}
                {label(tab === 'returns' ? other(detailRow).businessId : detailRow.businessId)}
              </span>
              <span className="flex-1" />
              <button type="button" className="btn" onClick={() => setDetailRow(null)}>Close</button>
            </div>

            <div className="overflow-x-auto p-5">
        <table className="dt dt-nowrap-head">
          <thead>
            <tr>
              <th>Sl No.</th>
              <th>Barcode</th>
              <th>Qty</th>
              <th>UOM</th>
              <th>HSN</th>
              <th>Item Name / Description</th>
              <th>{detailRow.transactionType === 'consignment' ? 'Item Code' : detailRow.priceMode === 'PROFIT_SHARING' ? 'Transfer Rate' : 'RSP Price'}</th>
              <th className="text-center">Returned</th>
              {tab === 'received' && <th className="text-center">Return Qty</th>}
            </tr>
          </thead>
          <tbody>
            {!(detailRow.items || []).length && (
              <tr><td colSpan={9} className="dt-empty">No items on this challan.</td></tr>
            )}
            {(detailRow.items || []).map((line, n) => {
              const left = leftToReturn(detailRow, line);
              return (
                <tr key={n}>
                  <td className="text-center">{n + 1}</td>
                  <td>{line.barcodeNo || '-'}</td>
                  <td className="text-center">{money(line.qty)}</td>
                  <td>{line.uom || '-'}</td>
                  <td>{line.hsn || '-'}</td>
                  <td>{line.itemName || '-'}</td>
                  <td className="text-center">{detailRow.transactionType === 'consignment' ? (line.itemCode || '-') : money(line.unitRate)}</td>
                  <td className="text-center">
                    {Number(line.returnedQty)
                      ? <span className="font-semibold text-danger">{money(line.returnedQty)}</span>
                      : '-'}
                  </td>

                  {/* Only what is left is returnable, so a line
                      cannot be returned twice over. A fully
                      returned line has no box at all.

                      Keyed on the challan's own receivedAt, not on the tab:
                      waiting challans now sit on the Received tab too, and
                      nothing can be returned from goods that have not been
                      approved into this branch yet - the API refuses it
                      with "Receive the challan before returning anything
                      from it." */}
                  {tab === 'received' && detailRow.receivedAt && (
                    <td className="text-center">
                      {left > 0 ? (
                        <input
                          type="number"
                          min="0"
                          max={left}
                          placeholder={'max ' + left}
                          className="f-input h-8 w-24 text-center"
                          value={returnQty[qtyKey(detailRow, line)] ?? ''}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => {
                            const v = e.target.value;
                            const capped = v === '' ? '' : Math.min(left, Math.max(0, Number(v)));
                            setReturnQty((cur) => ({ ...cur, [qtyKey(detailRow, line)]: capped }));
                          }}
                        />
                      ) : (Number(line.qty) || 0) - (Number(line.returnedQty) || 0) > 0
                        ? <span className="text-warnyellow">awaiting approval</span>
                        : <span className="text-inkmuted">all returned</span>}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>

        {tab === 'received' && detailRow.receivedAt
          && (detailRow.items || []).some((l) => leftToReturn(detailRow, l) > 0) && (
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              className="btn btn-primary h-8 px-3 text-[12px]"
              disabled={busy === detailRow._id}
              onClick={() => sendReturn(detailRow)}
            >
              {busy === detailRow._id
                ? <span className="spin" />
                : <Icon name="undo" size={12} />} Request Return
            </button>
            <span className="text-[12px] text-inkmuted">
              Enter the damaged quantity against each line - the request goes to the sender for approval before anything moves.
            </span>
          </div>
        )}

        {/* what has already gone back, newest first */}
        {!!(detailRow.returns || []).length && (
          <div className="mt-3 border-t border-line pt-2">
            <div className="mb-1 text-[12px] font-semibold">Returns</div>
            {[...(detailRow.returns || [])].reverse().map((ev, k) => (
              <div key={k} className="text-[12px] text-inkmuted">
                {day(ev.at)}{ev.by ? ' - ' + ev.by : ''}:{' '}
                {(ev.lines || []).map((l) => l.barcodeNo + ' x ' + l.qty).join(', ')}
              </div>
            ))}
          </div>
        )}

        {/* the requests and where each one stands */}
        {!!(detailRow.returnRequests || []).length && (
          <div className="mt-3 border-t border-line pt-2">
            <div className="mb-1 text-[12px] font-semibold">Return Requests</div>
            {[...(detailRow.returnRequests || [])].reverse().map((r, k) => (
              <div key={k} className="text-[12px] text-inkmuted">
                {day(r.at)}{r.by ? ' - ' + r.by : ''}:{' '}
                {(r.lines || []).map((l) => l.barcodeNo + ' x ' + l.qty).join(', ')}
                {' - '}
                <span className={
                  r.status === 'pending' ? 'font-semibold text-warnyellow'
                    : r.status === 'approved' ? 'font-semibold text-okgreen'
                      : 'font-semibold text-danger'
                }>{r.status}</span>
              </div>
            ))}
          </div>
        )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteCandidate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4"
          onMouseDown={() => setDeleteCandidate(null)}
        >
          <div
            className="w-full max-w-lg rounded-lg bg-white shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="border-b border-line px-5 py-3">
              <span className="card-title">Delete Received Delivery Challan</span>
            </div>
            <div className="p-5">
              <p className="mb-4 text-[13px] text-ink">
                Are you sure you want to delete this Received Delivery Challan? The received stock will be withdrawn from the destination location if no downstream transactions have consumed it.
              </p>
              <div className="mb-4 space-y-2 rounded border border-line bg-[#f8f9fa] p-3 text-[12px]">
                <div><strong>DC Number:</strong> {deleteCandidate.dcNo || '-'}</div>
                <div><strong>DC Date:</strong> {day(deleteCandidate.dcDate)}</div>
                <div><strong>From Business:</strong> {label(deleteCandidate.businessId)}</div>
                <div><strong>From Location:</strong> {label(deleteCandidate.locationId)}</div>
                <div><strong>To Business:</strong> {label(deleteCandidate.toBusinessId)}</div>
                <div><strong>To Location:</strong> {label(deleteCandidate.toLocationId)}</div>
                <div><strong>Total Items:</strong> {(deleteCandidate.items || []).length}</div>
                <div><strong>Total Quantity:</strong> {money(deleteCandidate.totalQty)}</div>
                <div><strong>Received On:</strong> {day(deleteCandidate.receivedAt)}</div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setDeleteCandidate(null)}
                  disabled={busy === deleteCandidate._id}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={deleteReceivedDC}
                  disabled={busy === deleteCandidate._id}
                >
                  {busy === deleteCandidate._id ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

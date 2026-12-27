'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Icon from './Icon';
import ProductImage from './ProductImage';
import { useScope } from './ScopeContext';
import { useScanner, useScanSound, useBarcodeLookup } from './useScanner';
import { sameBarcode } from '@/lib/barcodeValue';
import { proratedReturnValue } from '@/lib/posFinancials';
import { notifyPosTransactionChanged } from '@/lib/posRefresh';

/* ==========================================================================
   Customer return and refund.

   The flow the requirement describes, in the order it happens at a counter:

     find the sale  ->  pick or scan the items  ->  confirm  ->  refund

   Every guard is on the server (app/api/sell-pos-return/route.js) - a unit
   must have been sold on the invoice being credited, must not already have
   been credited, and the refund cannot exceed what was charged. This screen
   simply never OFFERS an action the server would refuse: a line that has
   already come back is shown greyed with the credit note it went back on,
   rather than being hidden, because "we already refunded that on CN/26/0031"
   is what the operator needs to tell the customer.
   ========================================================================== */

const REASONS = ['Damaged', 'Wrong Size', 'Wrong Item', 'Not Satisfied', 'Other'];
const PAYOUT_MODES = ['Cash', 'UPI', 'Card', 'Bank Deposit'];
const REFUND_MODES = [...PAYOUT_MODES, 'Split', 'Customer Credit'];

const round2 = (v) => Math.round(((Number(v) || 0) + Number.EPSILON) * 100) / 100;
const round3 = (v) => Math.round(((Number(v) || 0) + Number.EPSILON) * 1000) / 1000;
const money = (v) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateText = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '-');

function lineRefundForQty(line, qty) {
  const soldQty = Number(line?.soldQty ?? line?.qty) || 1;
  const fullNet = Number(line?.creditValue ?? line?.netAmount ?? line?.refundValue ?? 0) || 0;
  const q = Number(qty) || 0;
  if (q <= 0 || soldQty <= 0) return 0;
  return proratedReturnValue(fullNet, soldQty, q, line.returnedQty);
}

export default function PosReturnForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const scope = useScope();

  const business = sp.get('business') || scope.business;
  const location = sp.get('location') || scope.location;
  const finYear = sp.get('finYear') || scope.finYear;
  /* the customer or invoice passed when opened from the POS till */
  const customerId = sp.get('customer') || '';
  const invoiceParam = sp.get('invoice') || '';
  const barcodeParam = sp.get('barcode') || '';

  const [query, setQuery] = useState(invoiceParam);
  const [customerSearch, setCustomerSearch] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [sale, setSale] = useState(null);
  const [pickedQtys, setPickedQtys] = useState({});
  const [reason, setReason] = useState(REASONS[0]);
  const [notes, setNotes] = useState('');
  const [refundMode, setRefundMode] = useState(REFUND_MODES[0]);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundSplit, setRefundSplit] = useState({});
  const returnRequestId = useRef('');
  const returnSaving = useRef(false);
  const [flash, setFlash] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null);
  /* { customer, bills } for customerId, and which bill is ticked */
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState('');
  const [pickedBill, setPickedBill] = useState(invoiceParam);
  const autoLoadedRef = useRef(false);
  const beep = useScanSound();
  const { lookup } = useBarcodeLookup({ business, location, intent: 'LOOKUP' });

  /* The line of a sale a scanned code means. A line holds the unit's own
     number (and its composed value, from the lookup route); a label may
     encode either spelling of that value, or carry an old vendor number no
     line holds - for that, the server says which unit the code is and the
     line is found by the unit's number. */
  const lineFor = useCallback(async (lines, code) => {
    const local = (lines || []).find((l) => l.barcodeNo && (
      l.barcodeNo === code || sameBarcode(l.barcodeNo, code) || sameBarcode(l.barcodeGenerated, code)));
    if (local) return local;
    const res = await lookup(code);
    if (!res.ok || !res.unit) return null;
    return (lines || []).find((l) => l.barcodeNo && (
      (l.barcodeId && String(l.barcodeId) === String(res.unit._id)) || sameBarcode(l.barcodeNo, res.unit.barcodeNo))) || null;
  }, [lookup]);

  /* --------------------------------------------------------- find sale -- */
  /* `selectAll` ticks every line still returnable; `preselectBarcode` picks
     one specific line (used when opened from an existing POS invoice row) */
  const find = useCallback(async (text, byBarcode = false, selectAll = false, preselectBarcode = '') => {
    const term = String(text || '').trim();
    if (!term) return;
    setLoading(true);
    setFlash(null);
    try {
      const qs = new URLSearchParams({ business: business || '', location: location || '' });
      qs.set(byBarcode ? 'barcode' : 'invoice', term);
      const r = await fetch('/api/sell-pos-return/lookup?' + qs, { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok) { setFlash({ type: 'err', msg: d.error }); beep('err'); return; }

      /* the scanned piece is ticked by its line's own number, whichever
         spelling the label carried */
      const targetCode = preselectBarcode || (byBarcode ? term : '');
      const line = targetCode ? await lineFor(d.lines, targetCode) : null;
      const nextPicked = {};
      if (line && line.returnable && line.barcodeNo) {
        nextPicked[line.barcodeNo] = line.availableQty ?? line.qty;
      } else if (selectAll) {
        (d.lines || []).filter((l) => l.returnable && l.barcodeNo).forEach((l) => {
          nextPicked[l.barcodeNo] = l.availableQty ?? l.qty;
        });
      }
      setSale(d);
      if (d?.invoice?._id) setPickedBill(d.invoice._id);
      setPickedQtys(nextPicked);
      setRefundAmount('');
      beep('ok');
    } catch {
      setFlash({ type: 'err', msg: 'Could not reach the server.' });
      beep('err');
    } finally {
      setLoading(false);
    }
  }, [business, location, beep, lineFor]);

  /* Auto-load the invoice when navigated from /admin/pos/add?invoice=<id> */
  useEffect(() => {
    if (!invoiceParam || !business || !location || autoLoadedRef.current) return;
    autoLoadedRef.current = true;
    find(invoiceParam, false, !barcodeParam, barcodeParam);
  }, [invoiceParam, barcodeParam, business, location, find]);

  /* The customer's bills, loaded once when the screen opens from the till
     with a customer selected. */
  useEffect(() => {
    if (!customerId) return undefined;
    let off = false;
    const qs = new URLSearchParams({ customer: customerId, business: business || '', location: location || '' });
    fetch('/api/sell-pos-return/lookup?' + qs, { cache: 'no-store' })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (off) return;
        if (!ok) { setHistoryError(d.error || "Could not load this customer's bills."); return; }
        setHistory(d);
      })
      .catch(() => { if (!off) setHistoryError('Could not reach the server.'); });
    return () => { off = true; };
  }, [customerId, business, location]);

  /* Ticking a bill opens it for return exactly as typing its number and
     pressing Find does. One bill at a time - a return is against one
     invoice - so ticking another switches to it, and unticking clears it. */
  async function searchBills(event) {
    event.preventDefault();
    setLoading(true);
    setHistoryError('');
    try {
      const params = new URLSearchParams({ business, location, customerSearch, invoiceDate });
      const response = await fetch('/api/sell-pos-return/lookup?' + params, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not search original bills.');
      setHistory(data);
    } catch (error) {
      setHistoryError(error.message);
    } finally {
      setLoading(false);
    }
  }

  function tickBill(bill) {
    if (pickedBill === bill._id) {
      setPickedBill('');
      setSale(null);
      setPickedQtys({});
      return;
    }
    setPickedBill(bill._id);
    find(bill._id, false, true);
  }

  /* A scan either finds the sale (nothing loaded yet) or ticks a line on the
     sale already open - which is exactly how an operator works through a bag
     of returned goods. */
  const onScan = useCallback(async (codeText) => {
    if (!sale) return find(codeText, true);

    const line = await lineFor(sale.lines, codeText);
    if (!line) {
      setFlash({ type: 'err', msg: 'Barcode ' + codeText + ' is not on invoice ' + sale.invoice.invoiceNo + '.' });
      beep('err');
      return undefined;
    }
    if (!line.returnable) {
      setFlash({ type: 'err', msg: line.blockedReason });
      beep('err');
      return undefined;
    }
    /* the selection holds the line's own number - what the return sends */
    const no = line.barcodeNo;
    setPickedQtys((p) => (p[no] !== undefined ? p : { ...p, [no]: line.availableQty ?? line.qty }));
    setFlash({ type: 'ok', msg: line.itemName + ' selected' });
    beep('ok');
    return undefined;
  }, [sale, find, beep, lineFor]);

  useScanner(onScan, { enabled: !saving });

  /* ---------------------------------------------------------- totals ---- */
  const pickedEntries = useMemo(() => Object.entries(pickedQtys), [pickedQtys]);

  const invalidQtyMsg = useMemo(() => {
    if (!sale) return '';
    for (const [codeNo, rawQ] of pickedEntries) {
      const line = sale.lines.find((l) => l.barcodeNo === codeNo);
      if (!line) continue;
      const q = round3(Number(rawQ));
      const avail = round3(Number(line.availableQty ?? line.qty ?? 0));
      if (!Number.isFinite(q) || q <= 0) {
        return `Return quantity for ${codeNo} must be greater than zero.`;
      }
      if (q > avail + 0.0005) {
        return `Cannot return ${q} of ${codeNo}. Only ${avail} available (Sold: ${line.soldQty ?? line.qty}, Previously returned: ${line.returnedQty ?? 0}).`;
      }
    }
    return '';
  }, [sale, pickedEntries]);

  const maxRefund = useMemo(() => {
    if (!sale) return 0;
    return round2(sale.lines
      .filter((l) => pickedQtys[l.barcodeNo] !== undefined)
      .reduce((a, l) => {
        const q = round3(Number(pickedQtys[l.barcodeNo]) || 0);
        return a + lineRefundForQty(l, Math.min(q, Number(l.availableQty ?? l.qty ?? 0)));
      }, 0));
  }, [sale, pickedQtys]);

  const refundPayments = PAYOUT_MODES.map(method => ({ method, amount: Number(refundSplit[method]) || 0 }))
    .filter(row => row.amount !== 0);
  const refund = refundMode === 'Customer Credit' ? 0 : refundMode === 'Split'
    ? round2(refundPayments.reduce((sum, row) => sum + row.amount, 0))
    : refundAmount === '' ? maxRefund : Number(refundAmount) || 0;
  const overRefund = refund > maxRefund;

  /* ---------------------------------------------------------- submit ---- */
  async function submit() {
    if (returnSaving.current) return;
    setFlash(null);
    if (!pickedEntries.length) { setFlash({ type: 'err', msg: 'Select the items being returned.' }); return; }
    if (invalidQtyMsg) { setFlash({ type: 'err', msg: invalidQtyMsg }); beep('err'); return; }
    if (overRefund) { setFlash({ type: 'err', msg: 'The refund cannot exceed ' + money(maxRefund) + '.' }); return; }
    if (refundMode === 'Split' && (refundPayments.length < 2 || refundPayments.some(row => row.amount <= 0))) {
      setFlash({ type: 'err', msg: 'Enter positive amounts for at least two refund methods.' });
      return;
    }

    returnSaving.current = true;
    returnRequestId.current ||= globalThis.crypto?.randomUUID?.() || '';
    setSaving(true);
    try {
      const r = await fetch('/api/sell-pos-return', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business, location, finYear,
          data: {
            parentInvoiceId: sale.invoice._id,
            items: pickedEntries.map(([barcodeNo, rawQ]) => ({
              barcodeNo,
              qty: round3(Number(rawQ)),
            })),
            reason, notes, refundMode,
            refundAmount: refundAmount === '' ? undefined : refund,
            refundPayments: refundMode === 'Split' ? refundPayments : undefined,
            returnRequestId: returnRequestId.current,
            customerName: sale.invoice.customerSnapshot?.businessName || '',
          },
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setFlash({ type: 'err', msg: d.error || Object.values(d.errors || {})[0] || 'The return could not be saved.' });
        beep('err');
        return;
      }
      setDone(d);
      notifyPosTransactionChanged();
      beep('ok');
    } finally {
      returnSaving.current = false;
      setSaving(false);
    }
  }

  /* ------------------------------------------------------------ done ---- */
  if (done) {
    return (
      <div className="card">
        <div className="card-head"><span className="card-title"><Icon name="check" size={15} /> Return completed</span></div>
        <div className="card-body">
          <div className="flash flash-ok">
            Credit note <b>{done.invoiceNo}</b> raised for {done.returnedCount} item(s) ({done.returnedQty ?? done.returnedCount} qty).
            {done.refundAmount > 0 && <>Refund <b>{money(done.refundAmount)}</b> by {refundMode}. </>}
            {done.customerCreditAmount > 0 && <>Customer credit <b>{money(done.customerCreditAmount)}</b>. </>}
            The items are back in stock at this location.
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {done.customerCreditAmount > 0 && <button
              type="button"
              className="btn btn-primary"
              onClick={() => router.push(`/admin/pos/add?business=${business || ''}&location=${location || ''}&finYear=${finYear || ''}&exchangeReturn=${done.id}`)}
            >
              <Icon name="shuffle" size={14} /> Create Exchange Sale
            </button>}
            <button type="button" className="btn" onClick={() => router.push('/admin/transaction/sell/pos-return')}>
              View POS Returns
            </button>
            <button type="button" className="btn btn-primary"
              onClick={() => router.push(`/admin/transaction/sell/pos-return/print/${done.id}?source=return`)}>
              Print Credit Note
            </button>
            {sale?.invoice?.canViewOriginal && (
              <button type="button" className="btn" onClick={() => router.push(`/admin/transaction/sell/pos/view/${sale.invoice._id}`)}>
                View Original Invoice
              </button>
            )}
            <button
              type="button"
              className="btn"
              onClick={() => {
                returnRequestId.current = '';
                setDone(null);
                setSale(null);
                setPickedQtys({});
                setQuery('');
                setNotes('');
                setRefundAmount('');
                setPickedBill('');
                setHistory(null);
                setHistoryError('');
                if (customerId) {
                  const qs = new URLSearchParams({ customer: customerId, business: business || '', location: location || '' });
                  fetch('/api/sell-pos-return/lookup?' + qs, { cache: 'no-store' }).then((r) => r.json()).then((d) => setHistory(d.bills ? d : null)).catch(() => {});
                }
              }}
            >
              Process another return
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-head">
        <span className="card-title"><Icon name="undo" size={15} /> Customer Return / Refund</span>
        <span className="flex-1" />
        {loading && <span className="text-[12px] text-inkmuted">Looking up...</span>}
        {/* Close (21-10-2026): back to the POS Return list without saving */}
        <button
          type="button"
          className="btn ml-2 border-danger bg-danger text-white hover:border-[#9f1d17] hover:bg-[#9f1d17]"
          title="Close"
          aria-label="Close"
          onClick={() => router.push('/admin/transaction/sell/pos-return')}
        >
          <Icon name="x" size={16} />
        </button>
      </div>

      <div className="card-body">
        {flash && <div className={'flash ' + (flash.type === 'err' ? 'flash-err' : 'flash-ok')}>{flash.msg}</div>}

        {/* --------------------------------------- customer's bills ---- */}
        <form className="form-section flex flex-wrap items-center gap-2" onSubmit={searchBills}>
          <input className="f-input max-w-64" aria-label="Customer name or mobile"
            placeholder="Customer name or mobile" value={customerSearch}
            onChange={event => setCustomerSearch(event.target.value)} />
          <input type="date" className="f-input w-auto" aria-label="Original invoice date"
            value={invoiceDate} onChange={event => setInvoiceDate(event.target.value)} />
          <button type="submit" className="btn" disabled={loading || !(customerSearch.trim() || invoiceDate)}>
            Find original bills
          </button>
        </form>
        {(customerId || history || historyError) && (
          <div className="form-section">
            <div className="form-section-title">
              {history?.customer?.name ? 'Bills for ' + history.customer.name : 'Original bills'}
              {history?.customer?.contact ? ' - ' + history.customer.contact : ''}
            </div>
            {historyError && <div className="flash flash-err">{historyError}</div>}
            {!history && !historyError && <div className="text-[13px] text-inkmuted">Loading bills...</div>}
            {history && (
              <div className="overflow-x-auto">
                <table className="dt">
                  <thead>
                    <tr>
                      <th style={{ width: 44 }} />
                      <th>Invoice No</th>
                      <th>Date</th>
                      <th>Customer</th>
                      <th className="text-right">Items</th>
                      <th className="text-right">Bill Value</th>
                      <th className="text-right">Paid</th>
                      <th>Returns</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.bills.length === 0 && (
                      <tr><td colSpan="8" className="dt-empty">No matching original bills.</td></tr>
                    )}
                    {history.bills.map((b) => {
                      const nothingLeft = b.returnableCount === 0;
                      return (
                        <tr
                          key={b._id}
                          className={pickedBill === b._id ? 'bg-[#f0f7ff]' : (nothingLeft ? 'opacity-60' : 'cursor-pointer')}
                          onClick={() => { if (!nothingLeft) tickBill(b); }}
                        >
                          <td onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              aria-label={'Return against ' + b.invoiceNo}
                              disabled={nothingLeft || loading}
                              checked={pickedBill === b._id}
                              onChange={() => tickBill(b)}
                            />
                          </td>
                          <td className="font-semibold">{b.invoiceNo || '-'}</td>
                          <td>{dateText(b.date)}</td>
                          <td>{b.customerName || '-'}</td>
                          <td className="text-right">{b.itemCount}</td>
                          <td className="text-right">{money(b.totalAmount)}</td>
                          <td className="text-right">{money(b.paid)}</td>
                          <td className={'text-[12px] ' + (nothingLeft ? 'text-danger' : 'text-inkmuted')}>
                            {nothingLeft
                              ? (b.returnedCount ? 'All returned' : 'No barcoded items')
                              : b.returnedCount ? b.returnedCount + ' returned' : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ---------------------------------------------------- find ---- */}
        <div className="form-section">
          <div className="form-section-title">Find the original sale</div>
          <div className="kbd-hint">
            <Icon name="eye" size={13} /> Scan any item from the bill to find it automatically, or type the invoice number.
          </div>
          <div className="flex max-w-xl">
            <input
              data-scan-target=""
              className="f-input rounded-r-none"
              placeholder="Invoice number, or scan an item"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); find(query); } }}
            />
            <button type="button" className="btn btn-dark rounded-l-none" disabled={loading} onClick={() => find(query)}>
              <Icon name="search" size={14} /> Find
            </button>
          </div>
        </div>

        {sale && (
          <>
            {/* ------------------------------------------ the sale ---- */}
            <div className="form-section">
              <div className="form-section-title">Invoice {sale.invoice.invoiceNo}</div>
              <div className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2 lg:grid-cols-4">
                <Info label="Sold on" value={dateText(sale.invoice.date)} />
                <Info label="Billing cashier" value={sale.invoice.cashierName || '-'} />
                <Info label="Bill Value" value={money(sale.invoice.totalAmount)} />
                <Info label="Contact" value={sale.invoice.customerContact || '-'} />
                <Info label="Returnable items" value={sale.summary.returnableCount + ' of ' + sale.summary.soldCount} />
              </div>

              {sale.priorReturns.length > 0 && (
                <div className="mt-2 rounded border border-line bg-[#fff4d6] p-2 text-[12px]">
                  <b>Earlier returns on this bill:</b>{' '}
                  {sale.priorReturns.map((r) => r.invoiceNo + ' (' + r.count + ' items, ' + money(r.refundAmount) + ')').join(', ')}
                </div>
              )}
            </div>

            {/* --------------------------------------------- lines ---- */}
            <div className="overflow-x-auto">
              <table className="dt">
                <thead>
                  <tr>
                    <th style={{ width: 36 }} />
                    <th style={{ width: 70 }}>Image</th>
                    <th>Barcode</th>
                    <th>Item</th>
                    <th className="text-right">Sold Qty</th>
                    <th className="text-right">Returned</th>
                    <th className="text-right">Available</th>
                    <th className="text-right">Return Qty</th>
                    <th className="text-right">Rate</th>
                    <th className="text-right">Refund</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sale.lines.map((l, i) => {
                    const isPicked = pickedQtys[l.barcodeNo] !== undefined;
                    const chosenQty = isPicked ? pickedQtys[l.barcodeNo] : (l.availableQty ?? l.qty);
                    const lineRefund = l.returnable
                      ? lineRefundForQty(l, isPicked ? chosenQty : (l.availableQty ?? l.qty))
                      : 0;
                    return (
                      <tr
                        key={l.barcodeNo || i}
                        className={isPicked ? 'bg-[#f0f7ff]' : (!l.returnable ? 'opacity-60' : '')}
                      >
                        <td>
                          <input
                            type="checkbox"
                            aria-label={'Return ' + (l.itemName || l.barcodeNo)}
                            disabled={!l.returnable}
                            checked={isPicked}
                            onChange={() => setPickedQtys((prev) => {
                              if (prev[l.barcodeNo] !== undefined) {
                                const next = { ...prev };
                                delete next[l.barcodeNo];
                                return next;
                              }
                              return { ...prev, [l.barcodeNo]: l.availableQty ?? l.qty };
                            })}
                          />
                        </td>
                        <td><ProductImage src={l.image} alt={l.itemName} size={52} /></td>
                        <td className="font-mono text-[12px]">{l.barcodeNo || '-'}</td>
                        <td>
                          <div className="font-semibold">{l.itemName || l.itemCode}</div>
                          {l.itemCode && <div className="text-[11px] text-inkmuted">{l.itemCode}</div>}
                        </td>
                        <td className="text-right">{l.soldQty ?? l.qty}{l.uom ? ' ' + l.uom : ''}</td>
                        <td className="text-right">{l.returnedQty ?? 0}</td>
                        <td className="text-right font-semibold">{l.availableQty ?? (l.returnable ? l.qty : 0)}</td>
                        <td className="text-right">
                          {l.returnable ? (
                            <input
                              type="number"
                              className="f-input w-20 text-right"
                              disabled={!isPicked}
                              min={l.allowDecimal ? '0.001' : '1'}
                              max={l.availableQty ?? l.qty}
                              step={l.allowDecimal ? '0.01' : '1'}
                              value={isPicked ? chosenQty : ''}
                              placeholder={String(l.availableQty ?? l.qty)}
                              onWheel={(e) => e.currentTarget.blur()}
                              onChange={(e) => {
                                const val = e.target.value;
                                setPickedQtys((prev) => ({ ...prev, [l.barcodeNo]: val }));
                              }}
                            />
                          ) : '-'}
                        </td>
                        <td className="text-right">{money(l.rate)}</td>
                        <td className="text-right">{money(lineRefund)}</td>
                        <td className={'text-[12px] ' + (l.returnable ? 'text-[#0b7a3e]' : 'text-danger')}>
                          {l.returnable ? 'Returnable' : l.blockedReason}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* -------------------------------------------- refund ---- */}
            <div className="form-section mt-4">
              <div className="form-section-title">Refund</div>
              <div className="form-grid">
                <label className="field-label">
                  Reason<span className="f-req">*</span>
                  <select className="f-input" value={reason} onChange={(e) => setReason(e.target.value)}>
                    {REASONS.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </label>

                <label className="field-label">
                  Refund Mode
                  <select className="f-input" value={refundMode} onChange={(e) => setRefundMode(e.target.value)}>
                    {REFUND_MODES.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </label>

                {refundMode === 'Split' && PAYOUT_MODES.map(method => (
                  <label className="field-label" key={method}>{method} refund
                    <input className="f-input" type="number" min="0" step="0.01" value={refundSplit[method] || ''}
                      onChange={event => setRefundSplit({ ...refundSplit, [method]: event.target.value })} />
                  </label>
                ))}
                {refundMode !== 'Split' && refundMode !== 'Customer Credit' && <label className="field-label">
                  Refund Amount
                  <input
                    className="f-input"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder={money(maxRefund)}
                    value={refundAmount}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setRefundAmount(e.target.value)}
                  />
                  <span className={'mt-0.5 block text-[11px] ' + (overRefund ? 'text-danger' : 'text-inkmuted')}>
                    {overRefund
                      ? 'More than the ' + money(maxRefund) + ' these items were billed at.'
                      : 'Leave blank to refund the full ' + money(maxRefund) + '.'}
                  </span>
                </label>}

                <label className="field-label">
                  Notes
                  <input className="f-input" value={notes} onChange={(e) => setNotes(e.target.value)} />
                </label>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Tile label="Items selected" value={pickedEntries.length} />
                <Tile label="Max refundable" value={money(maxRefund)} />
                <Tile label="Refunding" value={money(refund)} tone={overRefund || invalidQtyMsg ? 'err' : 'ok'} />
                <Tile label="Mode" value={refundMode} />
              </div>
              {invalidQtyMsg && <div className="mt-2 text-[12px] font-medium text-danger">{invalidQtyMsg}</div>}
            </div>

            <button
              type="button"
              className="btn btn-primary btn-submit"
              disabled={saving || !pickedEntries.length || Boolean(invalidQtyMsg) || overRefund}
              onClick={submit}
            >
              {saving ? <span className="spin" /> : <Icon name="undo" size={14} />}
              {saving ? ' Processing...' : ' Confirm Return & Refund'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const Info = ({ label, value }) => (
  <div><span className="text-inkmuted">{label}: </span><span className="font-medium text-ink">{value}</span></div>
);

const Tile = ({ label, value, tone }) => (
  <div className={'rounded-md border border-line p-3 ' +
    (tone === 'ok' ? 'bg-[#e6f7ed]' : tone === 'err' ? 'bg-[#ffe9e9]' : 'bg-[#f7f9fc]')}>
    <div className="text-[11px] font-semibold uppercase tracking-wide text-inkmuted">{label}</div>
    <div className="text-lg font-bold text-ink">{value}</div>
  </div>
);

'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import { sameBarcode } from '@/lib/barcodeValue';
import { proratedReturnValue } from '@/lib/posFinancials';
import { notifyPosTransactionChanged } from '@/lib/posRefresh';

const REASONS = ['Damaged', 'Wrong Size', 'Wrong Item', 'Not Satisfied', 'Other'];
const REFUND_MODES = ['Cash', 'UPI', 'Card', 'Bank Deposit'];

const round2 = (v) => Math.round(((Number(v) || 0) + Number.EPSILON) * 100) / 100;
const round3 = (v) => Math.round(((Number(v) || 0) + Number.EPSILON) * 1000) / 1000;
const money = (v) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function lineRefundForQty(line, qty) {
  const soldQty = Number(line?.soldQty ?? line?.qty) || 1;
  const fullNet = Number(line?.creditValue ?? line?.netAmount ?? line?.refundValue ?? 0) || 0;
  const q = Number(qty) || 0;
  if (q <= 0 || soldQty <= 0) return 0;
  return proratedReturnValue(fullNet, soldQty, q, line.returnedQty);
}

/**
 * In-till Return / Refund / Exchange modal for an existing POS invoice.
 * Reuses `/api/sell-pos-return/lookup` and `POST /api/sell-pos-return`,
 * enforces remaining available quantity (`sold - returned`), and can either
 * finalize a refund or hand off selected return lines into a new exchange sale.
 */
export default function PosInvoiceReturnModal({
  invoiceId,
  business,
  location,
  finYear,
  initialBarcode = '',
  startAsExchange = false,
  onClose,
  onReturnCompleted,
  onStartExchange,
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [sale, setSale] = useState(null);
  const [error, setError] = useState('');
  const [pickedQtys, setPickedQtys] = useState({});
  const [reason, setReason] = useState(REASONS[0]);
  const [refundMode, setRefundMode] = useState(REFUND_MODES[0]);
  const returnRequestId = useRef('');
  const returnSaving = useRef(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    if (!invoiceId) return undefined;
    let off = false;
    setLoading(true);
    setError('');
    const qs = new URLSearchParams({
      invoice: invoiceId,
      business: business || '',
      location: location || '',
    });
    fetch('/api/sell-pos-return/lookup?' + qs, { cache: 'no-store' })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (off) return;
        if (!ok) {
          setError(d?.error || 'Could not load invoice return details.');
          setLoading(false);
          return;
        }
        setSale(d);
        const lines = d.lines || [];
        const returnables = lines.filter((l) => l.returnable && l.barcodeNo);
        const init = {};
        if (initialBarcode) {
          const match = returnables.find(
            (l) => sameBarcode(l.barcodeNo, initialBarcode) || sameBarcode(l.barcodeGenerated, initialBarcode)
          );
          if (match) init[match.barcodeNo] = match.availableQty ?? match.qty;
        } else if (returnables.length === 1) {
          init[returnables[0].barcodeNo] = returnables[0].availableQty ?? returnables[0].qty;
        }
        setPickedQtys(init);
        setLoading(false);
      })
      .catch(() => {
        if (!off) {
          setError('Could not reach the server.');
          setLoading(false);
        }
      });
    return () => { off = true; };
  }, [invoiceId, business, location, initialBarcode]);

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
        return `Cannot return ${q} of ${codeNo}. Only ${avail} available (Sold: ${line.soldQty ?? line.qty}, Returned: ${line.returnedQty ?? 0}).`;
      }
    }
    return '';
  }, [sale, pickedEntries]);

  const maxRefund = useMemo(() => {
    if (!sale) return 0;
    return round2(
      (sale.lines || [])
        .filter((l) => pickedQtys[l.barcodeNo] !== undefined)
        .reduce((sum, l) => {
          const q = round3(Number(pickedQtys[l.barcodeNo]) || 0);
          return sum + lineRefundForQty(l, Math.min(q, Number(l.availableQty ?? l.qty ?? 0)));
        }, 0)
    );
  }, [sale, pickedQtys]);

  const refund = refundAmount === '' ? maxRefund : Number(refundAmount) || 0;
  const overRefund = refund > maxRefund + 0.01;
  const negativeRefund = refund < 0;

  async function submitRefund() {
    if (returnSaving.current || !sale) return;
    setError('');
    if (!pickedEntries.length) {
      setError('Select at least one returnable barcode.');
      return;
    }
    if (invalidQtyMsg) {
      setError(invalidQtyMsg);
      return;
    }
    if (overRefund || negativeRefund) {
      setError(`Refund amount must be between 0 and ${money(maxRefund)}.`);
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
          business: business || sale.invoice?.businessId,
          location: location || sale.invoice?.locationId,
          finYear,
          data: {
            parentInvoiceId: sale.invoice._id,
            stockPointId: sale.invoice.stockPointId || null,
            items: pickedEntries.map(([barcodeNo, rawQ]) => ({
              barcodeNo,
              qty: round3(Number(rawQ)),
            })),
            reason,
            notes,
            refundMode,
            refundAmount: refundAmount === '' ? undefined : refund,
            returnRequestId: returnRequestId.current,
            customerName: sale.invoice.customerSnapshot?.businessName || '',
          },
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error || Object.values(d.errors || {})[0] || 'Could not process the return.');
        return;
      }
      setDone(d);
      notifyPosTransactionChanged();
      onReturnCompleted?.(d);
    } catch {
      setError('Could not reach the server.');
    } finally {
      returnSaving.current = false;
      setSaving(false);
    }
  }

  function handleStartExchange() {
    if (!sale || !pickedEntries.length || invalidQtyMsg) return;
    const selectedLines = pickedEntries
      .map(([barcodeNo, rawQ]) => {
        const line = (sale.lines || []).find((l) => l.barcodeNo === barcodeNo);
        if (!line) return null;
        return { ...line, returnQty: round3(Number(rawQ)) };
      })
      .filter(Boolean);
    if (!selectedLines.length) return;
    onStartExchange?.({ invoice: sale.invoice, selectedLines, reason });
  }

  return (
    <div className="fixed inset-0 z-[85] flex items-start justify-center overflow-y-auto bg-black/50 p-4 pt-12" onClick={onClose}>
      <div className="w-full max-w-5xl rounded-lg bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <Icon name="undo" size={16} />
            <h2 className="text-[15px] font-semibold">
              {startAsExchange ? 'Return & Exchange' : 'Return / Refund'}
              {sale?.invoice?.invoiceNo ? ` — ${sale.invoice.invoiceNo}` : ''}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {invoiceId && (
              <button
                type="button"
                className="btn h-7 px-2 text-[12px]"
                onClick={() => {
                  const qs = new URLSearchParams({
                    business: business || '',
                    location: location || '',
                    finYear: finYear || '',
                    invoice: invoiceId,
                  });
                  if (initialBarcode) qs.set('barcode', initialBarcode);
                  window.open('/admin/transaction/sell/pos-return/add?' + qs, '_blank');
                }}
              >
                Open Full Return Screen
              </button>
            )}
            <button type="button" aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white" onClick={onClose}>
              <Icon name="x" size={14} />
            </button>
          </div>
        </div>

        <div className="max-h-[82vh] overflow-y-auto p-4">
          {loading && <div className="py-8 text-center text-[13px] text-inkmuted">Loading invoice lines and return eligibility...</div>}

          {error && <div className="flash flash-err mb-3">{error}</div>}

          {!loading && done && (
            <div className="space-y-3">
              <div className="flash flash-ok">
                Credit Note <b>{done.invoiceNo}</b> created for {done.returnedCount} line(s) ({done.returnedQty} qty).
                Refund <b>{money(done.refundAmount)}</b> via {refundMode}. Returned stock restored to inventory.
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    onClose();
                    router.push(`/admin/pos/add?business=${business || ''}&location=${location || ''}&finYear=${finYear || ''}&exchangeReturn=${done.id}`);
                  }}
                >
                  <Icon name="shuffle" size={14} /> Create Exchange Sale With Credit
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    onClose();
                    router.push(`/admin/transaction/sell/pos/view/${sale?.invoice?._id || invoiceId}`);
                  }}
                >
                  View Original Invoice
                </button>
                <button type="button" className="btn" onClick={onClose}>Done</button>
              </div>
            </div>
          )}

          {!loading && !done && sale && (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-4 rounded border border-line bg-[#f8fafc] px-3 py-2 text-[12.5px]">
                <span><b>Bill Total:</b> {money(sale.invoice.totalAmount)}</span>
                <span><b>Returnable:</b> {sale.summary.returnableCount} of {sale.summary.soldCount}</span>
                {sale.priorReturns?.length > 0 && (
                  <span className="text-[#92400e]">
                    <b>Earlier Returns:</b>{' '}
                    {sale.priorReturns.map((r) => `${r.invoiceNo} (${money(r.refundAmount)})`).join(', ')}
                  </span>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="dt">
                  <thead>
                    <tr>
                      <th style={{ width: 34 }} />
                      <th>Barcode</th>
                      <th>Item</th>
                      <th className="text-right">Sold</th>
                      <th className="text-right">Returned</th>
                      <th className="text-right">Avail</th>
                      <th className="text-right">Return Qty</th>
                      <th className="text-right">Credit</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(sale.lines || []).map((l, idx) => {
                      const isPicked = pickedQtys[l.barcodeNo] !== undefined;
                      const chosenQty = isPicked ? pickedQtys[l.barcodeNo] : (l.availableQty ?? l.qty);
                      const lineCredit = l.returnable
                        ? lineRefundForQty(l, isPicked ? chosenQty : (l.availableQty ?? l.qty))
                        : 0;
                      return (
                        <tr key={l.barcodeNo || idx} className={isPicked ? 'bg-[#f0f7ff]' : (!l.returnable ? 'opacity-60' : '')}>
                          <td>
                            <input
                              type="checkbox"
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
                          <td className="font-mono text-[12px]">{l.barcodeNo || '-'}</td>
                          <td>
                            <div className="font-semibold">{l.itemName || l.itemCode || '-'}</div>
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
                                onChange={(e) => setPickedQtys((prev) => ({ ...prev, [l.barcodeNo]: e.target.value }))}
                              />
                            ) : '-'}
                          </td>
                          <td className="text-right font-semibold">{money(lineCredit)}</td>
                          <td className={'text-[12px] ' + (l.returnable ? 'text-[#0b7a3e]' : 'text-danger')}>
                            {l.returnable ? 'Returnable' : l.blockedReason}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {invalidQtyMsg && <div className="mt-2 text-[12px] font-medium text-danger">{invalidQtyMsg}</div>}

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="field-label">
                  Reason<span className="f-req">*</span>
                  <select className="f-input" value={reason} onChange={(e) => setReason(e.target.value)}>
                    {REASONS.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </label>
                <label className="field-label">
                  Refund Mode
                  <select className="f-input" value={refundMode} onChange={(e) => setRefundMode(e.target.value)}>
                    {REFUND_MODES.map((m) => <option key={m}>{m}</option>)}
                  </select>
                </label>
                <label className="field-label">
                  Refund Amount
                  <input
                    type="number"
                    className="f-input"
                    min="0"
                    step="0.01"
                    placeholder={money(maxRefund)}
                    value={refundAmount}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setRefundAmount(e.target.value)}
                  />
                  <span className={'mt-0.5 block text-[11px] ' + (overRefund ? 'text-danger' : 'text-inkmuted')}>
                    Max refundable: {money(maxRefund)}
                  </span>
                </label>
                <label className="field-label">
                  Notes
                  <input className="f-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional note" />
                </label>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                <button type="button" className="btn" onClick={onClose}>Cancel</button>
                {onStartExchange && (
                  <button
                    type="button"
                    className="btn bg-[#2563a9] text-white disabled:opacity-50"
                    disabled={saving || !pickedEntries.length || Boolean(invalidQtyMsg)}
                    onClick={handleStartExchange}
                  >
                    <Icon name="shuffle" size={14} /> Return &amp; Start Exchange Sale
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary disabled:opacity-50"
                  disabled={saving || !pickedEntries.length || Boolean(invalidQtyMsg) || overRefund || negativeRefund}
                  onClick={submitRefund}
                >
                  <Icon name="undo" size={14} /> {saving ? 'Processing...' : `Confirm Return & Refund (${money(refund)})`}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

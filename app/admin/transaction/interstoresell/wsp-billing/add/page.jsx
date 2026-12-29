'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Icon from '@/components/Icon';
import ProductImage from '@/components/ProductImage';
import { useScope } from '@/components/ScopeContext';
import { useOptions } from '@/components/useOptions';
import { computeStoreLine, computeStoreTotals, finalPayableRounding, GST_MODE, num, r2 } from '@/lib/storeSell';
import { uomBucketOf, uomTypeOf } from '@/lib/barcodeUnits';

const SCREEN = '/admin/transaction/interstoresell/wsp-billing';
const today = () => new Date().toISOString().slice(0, 10);
const money = (v) => Number(v || 0).toFixed(2);

function AddWspBillInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const scope = useScope();
  const { can } = scope;

  const canModifyWspRate = can(SCREEN, 'modifyWspRate');
  const canApplyDiscount = can(SCREEN, 'applyDiscount');

  const postingKey = useRef(null);
  useEffect(() => {
    postingKey.current = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }, []);

  const [draftId, setDraftId] = useState(searchParams.get('draft') || '');
  const [header, setHeader] = useState({
    invoiceDate: today(),
    customerId: '',
    customerName: '',
    customerGstn: '',
    customerPhone: '',
    customerState: '',
    customerAddress: '',
    stockPointId: '',
    remarks: '',
  });
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerOptions, setCustomerOptions] = useState([]);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);

  const [showTransport, setShowTransport] = useState(false);
  const [transport, setTransport] = useState({});
  const [lines, setLines] = useState([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(null);
  const [result, setResult] = useState(null);

  // Source stock point
  const sourcePoints = useOptions('stockpoint', '', Boolean(scope.business && scope.location));
  useEffect(() => {
    const opts = sourcePoints.options || [];
    if (!opts.length) return;
    setHeader((h) => (opts.some((o) => String(o.value) === String(h.stockPointId))
      ? h
      : { ...h, stockPointId: opts.length === 1 ? opts[0].value : '' }));
  }, [sourcePoints.options]);

  // Search Customers from real Customer master
  useEffect(() => {
    if (!scope.business) return undefined;
    let off = false;
    const timer = setTimeout(() => {
      setCustomerLoading(true);
      const qs = new URLSearchParams({ business: scope.business });
      if (customerSearch.trim()) qs.set('q', customerSearch.trim());
      fetch('/api/is-wsp-billing/customers?' + qs, { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => { if (!off) setCustomerOptions(d.customers || []); })
        .catch(() => { if (!off) setCustomerOptions([]); })
        .finally(() => { if (!off) setCustomerLoading(false); });
    }, 180);
    return () => { off = true; clearTimeout(timer); };
  }, [scope.business, customerSearch]);

  const selectCustomer = (c) => {
    setHeader((h) => ({
      ...h,
      customerId: c.value,
      customerName: c.label,
      customerGstn: c.gstin || '',
      customerPhone: c.phone || '',
      customerState: c.state || '',
      customerAddress: c.address || '',
    }));
    setCustomerSearch(c.label);
    setShowCustomerDropdown(false);
    setFlash(null);
  };

  // Load saved draft if ?draft=<id> is provided
  useEffect(() => {
    const dId = searchParams.get('draft');
    if (!dId) return;
    fetch('/api/is-wsp-billing/' + encodeURIComponent(dId), { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (!d.draft) return;
        const dr = d.draft;
        setDraftId(String(dr._id));
        setHeader({
          invoiceDate: dr.invoiceDate ? String(dr.invoiceDate).slice(0, 10) : today(),
          customerId: String(dr.customerId || ''),
          customerName: String(dr.customerName || ''),
          customerGstn: String(dr.customerGstn || ''),
          customerPhone: String(dr.customerPhone || ''),
          customerState: String(dr.customerState || ''),
          customerAddress: String(dr.customerAddress || ''),
          stockPointId: String(dr.stockPointId || ''),
          remarks: String(dr.remarks || ''),
        });
        setCustomerSearch(String(dr.customerName || ''));
        if (dr.transport) {
          setTransport(dr.transport);
          setShowTransport(true);
        }
        setLines((dr.items || []).map((it) => ({
          ...it,
          wspMissing: !(Number(it.wspRate) > 0),
        })));
      })
      .catch(() => {});
  }, [searchParams]);

  // GST mode from source location vs customer state/GSTIN
  const sourceStore = (scope.locations || []).find((l) => String(l.value) === String(scope.location || ''));
  const sourceBusiness = (scope.businesses || []).find((b) => String(b.value) === String(scope.business || ''));
  const gstMode = useMemo(() => {
    const srcState = String(sourceStore?.state || '').trim().toLowerCase();
    const custState = String(header.customerState || '').trim().toLowerCase();
    if (!srcState || !custState) return GST_MODE.CGST_SGST;
    return srcState === custState ? GST_MODE.CGST_SGST : GST_MODE.IGST;
  }, [sourceStore, header.customerState]);

  // Live barcode/item search suggestions
  useEffect(() => {
    const q = barcodeInput.trim();
    if (q.length < 2 || !scope.business || !scope.location) {
      setSuggestions([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({
          business: scope.business,
          location: scope.location,
          stockPoint: header.stockPointId || '',
          barcode: q,
          suggest: '1',
        });
        const r = await fetch('/api/is-wsp-billing/item-lookup?' + qs, { cache: 'no-store' });
        const d = await r.json().catch(() => ({}));
        if (r.ok) setSuggestions(d.choices || []);
      } catch {
        setSuggestions([]);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [barcodeInput, scope.business, scope.location, header.stockPointId]);

  const addBarcode = useCallback(async (rawCode) => {
    const code = String(rawCode ?? barcodeInput).trim();
    if (!code || !scope.business || !scope.location) return;
    if (lines.some((l) => String(l.barcodeNo).toLowerCase() === code.toLowerCase())) {
      setFlash({ type: 'err', msg: `Barcode ${code} is already added to this WSP bill.` });
      return;
    }
    setScanning(true);
    setSuggestions([]);
    try {
      const qs = new URLSearchParams({
        business: scope.business,
        location: scope.location,
        stockPoint: header.stockPointId || '',
        customerId: header.customerId || '',
        barcode: code,
      });
      const r = await fetch('/api/is-wsp-billing/item-lookup?' + qs, { cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setFlash({ type: 'err', msg: d.error || 'Could not look up barcode.' });
        return;
      }
      if (!d.found) {
        setFlash({ type: 'err', msg: `No stock found for barcode ${code} at this source location.` });
        return;
      }
      const f = d.found;
      if (lines.some((l) => String(l.barcodeNo).toLowerCase() === String(f.barcodeNo).toLowerCase())) {
        setFlash({ type: 'err', msg: `Barcode ${f.barcodeNo} is already added to this WSP bill.` });
        return;
      }
      const isMeter = String(f.uomType || '').toUpperCase() === 'MTR' || uomTypeOf(f.uom || '') === 'MTR';
      const defaultQty = isMeter ? Number(f.availableQty) || 0 : 1;

      setLines((prev) => [{
        barcodeNo: f.barcodeNo,
        itemCode: f.itemCode || '',
        itemName: f.itemName || '',
        supplierDescription: f.supplierDescription || f.printDescription || '',
        hsn: f.hsn || '',
        image: f.image || '',
        uom: f.uom || '',
        uomType: f.uomType || '',
        availableQty: Number(f.availableQty) || 0,
        qty: Math.min(defaultQty, Number(f.availableQty) || defaultQty),
        wspRate: f.wspRate === null ? '' : Number(f.wspRate),
        masterWspRate: f.wspRate,
        wspMissing: Boolean(f.wspMissing),
        discountPct: 0,
        roffDiscount: 0,
        gstPct: Number(f.gstPct) || 0,
        taxName: f.taxName || '',
        remarks: '',
      }, ...prev]);

      setBarcodeInput('');
      if (f.wspMissing) {
        setFlash({ type: 'err', msg: 'WSP rate is not configured for this barcode.' });
      } else {
        setFlash(null);
      }
    } catch {
      setFlash({ type: 'err', msg: 'Could not reach the server.' });
    } finally {
      setScanning(false);
    }
  }, [barcodeInput, scope.business, scope.location, header.stockPointId, header.customerId, lines]);

  const updateLine = (idx, field, val) => {
    setLines((prev) => prev.map((l, i) => {
      if (i !== idx) return l;
      const next = { ...l, [field]: val };
      if (field === 'wspRate') next.wspMissing = !(Number(val) > 0);
      return next;
    }));
  };

  const removeLine = (idx) => setLines((prev) => prev.filter((_, i) => i !== idx));

  const calcLines = useMemo(() => lines.map((l) => {
    const rate = num(l.wspRate);
    const qty = num(l.qty);
    const c = computeStoreLine({ qty, unitRate: rate, discountPct: num(l.discountPct), roffDiscount: num(l.roffDiscount), gstPct: num(l.gstPct) }, { mode: gstMode });
    const gross = r2(qty * rate);
    const gstAmt = r2(c.igst + c.cgst + c.sgst);
    const discAmt = r2(c.discount * qty);
    return { ...l, gross, discAmt, netRate: c.finalRate, taxable: c.beforeTax, gstAmt, lineTotal: c.netAmount };
  }), [lines, gstMode]);

  const totals = useMemo(() => {
    const t = computeStoreTotals(
      lines.map((l) => ({ qty: num(l.qty), unitRate: num(l.wspRate), discountPct: num(l.discountPct), roffDiscount: num(l.roffDiscount), gstPct: num(l.gstPct) })),
      { mode: gstMode }
    );
    const payable = finalPayableRounding(t.netValue);
    return { ...t, payableRounding: payable.adjustment, grandTotal: payable.payableAmount };
  }, [lines, gstMode]);

  const qtyByUom = useMemo(() => {
    const map = new Map();
    for (const l of lines) {
      const k = uomBucketOf(l);
      map.set(k, r2((map.get(k) || 0) + num(l.qty)));
    }
    return [...map.entries()];
  }, [lines]);

  const submit = async (intent = 'post', autoPrint = false) => {
    if (busy) return;
    setFlash(null);

    if (intent === 'post') {
      if (!scope.business || !scope.location) { setFlash({ type: 'err', msg: 'Select Source Company and Location in the top bar.' }); return; }
      if (!header.customerId) { setFlash({ type: 'err', msg: 'Select a Customer for WSP Billing.' }); return; }
      if (!header.stockPointId) { setFlash({ type: 'err', msg: 'Select the Source Stock Point.' }); return; }
      if (!lines.length) { setFlash({ type: 'err', msg: 'Add at least one barcode item.' }); return; }

      for (const l of lines) {
        if (!(num(l.qty) > 0)) { setFlash({ type: 'err', msg: `Billing quantity must be greater than 0 for ${l.barcodeNo}.` }); return; }
        if (num(l.qty) > num(l.availableQty)) { setFlash({ type: 'err', msg: `Billing quantity exceeds available stock (${l.availableQty}) for ${l.barcodeNo}.` }); return; }
        if (!(num(l.wspRate) > 0)) { setFlash({ type: 'err', msg: `WSP rate is not configured for this barcode (${l.barcodeNo}).` }); return; }
      }
    }

    setBusy(true);
    try {
      const transportEntered = Object.values(transport || {}).some((v) => String(v || '').trim());
      const res = await fetch('/api/is-wsp-billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business: scope.business,
          location: scope.location,
          finYear: scope.finYear,
          data: {
            intent,
            draftId: draftId || undefined,
            postingKey: postingKey.current,
            invoiceDate: header.invoiceDate,
            customerId: header.customerId,
            customerName: header.customerName,
            customerGstn: header.customerGstn,
            customerPhone: header.customerPhone,
            customerState: header.customerState,
            customerAddress: header.customerAddress,
            stockPointId: header.stockPointId,
            remarks: header.remarks,
            ...(transportEntered ? { transport } : {}),
            items: lines.map((l) => ({
              barcodeNo: l.barcodeNo,
              itemCode: l.itemCode,
              itemName: l.itemName,
              supplierDescription: l.supplierDescription,
              hsn: l.hsn,
              uom: l.uom,
              uomType: l.uomType,
              availableQty: l.availableQty,
              qty: num(l.qty),
              wspRate: num(l.wspRate),
              discountPct: num(l.discountPct),
              roffDiscount: num(l.roffDiscount),
              gstPct: num(l.gstPct),
              image: l.image || '',
              remarks: l.remarks || '',
            })),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFlash({ type: 'err', msg: data.error || 'Could not save WSP Bill.' });
        return;
      }
      if (data.draft) {
        setDraftId(data.draftId || draftId);
        setFlash({ type: 'ok', msg: 'WSP Bill draft saved. No stock was moved and no document numbers were consumed.' });
        return;
      }
      setResult(data);
      setFlash({ type: 'ok', msg: `Customer WSP Bill ${data.invoiceNo} and linked Delivery Challan ${data.dcNo} generated successfully.` });
      if (autoPrint && data.id) {
        window.open(`/admin/transaction/interstoresell/salesinvoice/print/${data.id}`, '_blank', 'noopener,noreferrer');
      }
    } catch {
      setFlash({ type: 'err', msg: 'Could not reach the server.' });
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="card">
        <div className="card-head">
          <span className="card-title text-emerald-700">Customer WSP Bill Generated Successfully</span>
        </div>
        <div className="card-body space-y-4">
          {flash && <div className="flash flash-ok">{flash.msg}</div>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-line bg-slate-50 p-3">
              <div className="text-[11px] uppercase text-inkmuted">WSP Bill / Sales Invoice No</div>
              <div className="mt-1 text-base font-bold">{result.invoiceNo}</div>
            </div>
            <div className="rounded-lg border border-line bg-slate-50 p-3">
              <div className="text-[11px] uppercase text-inkmuted">Linked Delivery Challan No</div>
              <div className="mt-1 text-base font-bold">{result.dcNo}</div>
            </div>
            <div className="rounded-lg border border-line bg-slate-50 p-3">
              <div className="text-[11px] uppercase text-inkmuted">Customer</div>
              <div className="mt-1 text-base font-bold">{result.customerName || header.customerName}</div>
            </div>
            <div className="rounded-lg border border-line bg-slate-50 p-3">
              <div className="text-[11px] uppercase text-inkmuted">Grand Total</div>
              <div className="mt-1 text-base font-bold text-brand">₹{money(result.netValue)}</div>
            </div>
          </div>
          <p className="text-xs text-inkmuted">
            Stock has been deducted directly from the source location and linked to Delivery Challan <strong>{result.dcNo}</strong> and Sales Invoice <strong>{result.invoiceNo}</strong>.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link className="btn btn-primary" href={`/admin/transaction/interstoresell/salesinvoice/print/${result.id}`}>
              <Icon name="printer" size={14} /> Print WSP Bill / Sales Invoice
            </Link>
            {result.dcId && (
              <Link className="btn btn-outline" href={`/admin/transaction/interstoresell/deliverychallan/print/${result.dcId}`}>
                <Icon name="file" size={14} /> Print Delivery Challan
              </Link>
            )}
            <button type="button" className="btn btn-outline" onClick={() => window.location.reload()}>
              + New WSP Bill
            </button>
            <Link className="btn btn-ghost" href="/admin/transaction/interstoresell/wsp-billing">
              Back to WSP Billing List
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-head">
        <span className="card-title">Add Customer WSP Bill</span>
        <span className="flex-1" />
        <Link className="btn btn-ghost btn-sm" href="/admin/transaction/interstoresell/wsp-billing">
          <Icon name="back" size={14} /> Back
        </Link>
      </div>

      <div className="card-body space-y-4">
        {flash && <div className={'flash ' + (flash.type === 'err' ? 'flash-err' : 'flash-ok')}>{flash.msg}</div>}

        {/* Source & Customer Header */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="f-label">Source Company</label>
            <input className="f-input bg-slate-100" readOnly value={sourceBusiness?.label || 'Select in top bar'} />
          </div>
          <div>
            <label className="f-label">Source Location</label>
            <input className="f-input bg-slate-100" readOnly value={sourceStore?.label || 'Select in top bar'} />
          </div>
          <div>
            <label className="f-label">Source Stock Point<span className="f-req">*</span></label>
            <select className="f-input" value={header.stockPointId} onChange={(e) => setHeader((h) => ({ ...h, stockPointId: e.target.value }))}>
              <option value="">--Select--</option>
              {(sourcePoints.options || []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label className="f-label">Billing Date<span className="f-req">*</span></label>
            <input type="date" className="f-input" value={header.invoiceDate} onChange={(e) => setHeader((h) => ({ ...h, invoiceDate: e.target.value }))} />
          </div>

          <div className="relative sm:col-span-2">
            <label className="f-label">Customer<span className="f-req">*</span></label>
            <div className="flex gap-2">
              <input
                className="f-input"
                placeholder="Search customer by name, phone, or GSTIN..."
                value={customerSearch}
                onFocus={() => setShowCustomerDropdown(true)}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomerSearch(val);
                  setShowCustomerDropdown(true);
                  if (header.customerId && val !== header.customerName) {
                    setHeader((h) => ({ ...h, customerId: '', customerName: '', customerGstn: '', customerPhone: '', customerState: '', customerAddress: '' }));
                  }
                }}
              />
              <Link href="/admin/contact/customer/add" target="_blank" className="btn btn-outline btn-sm shrink-0 flex items-center" title="Add New Customer">
                + New
              </Link>
            </div>
            {showCustomerDropdown && (
              <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-auto rounded-lg border border-slate-300 bg-white shadow-lg">
                {customerLoading && <div className="px-3 py-2 text-xs text-inkmuted">Loading customers...</div>}
                {!customerLoading && customerOptions.length === 0 && (
                  <div className="px-3 py-2 text-xs text-inkmuted">No matching customers found.</div>
                )}
                {!customerLoading && customerOptions.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => selectCustomer(c)}
                    className="flex w-full flex-col border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-slate-50"
                  >
                    <span className="font-semibold text-slate-900">
                      {c.label} {c.phone ? <span className="font-normal text-inkmuted">· {c.phone}</span> : null}
                    </span>
                    <span className="text-[11px] text-inkmuted">
                      {[c.gstin ? `GSTIN: ${c.gstin}` : '', c.city, c.state].filter(Boolean).join(' · ') || 'No GSTIN / address'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="f-label">Remarks</label>
            <input className="f-input" value={header.remarks} onChange={(e) => setHeader((h) => ({ ...h, remarks: e.target.value }))} placeholder="Optional remarks" />
          </div>
        </div>

        {/* Selected Customer Summary Card */}
        {header.customerId && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs">
            <div>
              <strong className="text-slate-900">{header.customerName}</strong>
              {header.customerPhone && <span className="ml-2 text-slate-600">Phone: {header.customerPhone}</span>}
              {header.customerGstn && <span className="ml-2 text-slate-600">GSTIN: {header.customerGstn}</span>}
              {header.customerState && <span className="ml-2 text-slate-600">State: {header.customerState}</span>}
              {header.customerAddress && <div className="mt-0.5 text-[11px] text-slate-600">{header.customerAddress}</div>}
            </div>
            <button
              type="button"
              className="text-xs font-semibold text-slate-600 hover:text-red-600"
              onClick={() => {
                setHeader((h) => ({ ...h, customerId: '', customerName: '', customerGstn: '', customerPhone: '', customerState: '', customerAddress: '' }));
                setCustomerSearch('');
              }}
            >
              Change Customer
            </button>
          </div>
        )}

        {/* Transport Details Toggle */}
        <div>
          <button type="button" className="text-xs font-semibold text-brand hover:underline" onClick={() => setShowTransport((v) => !v)}>
            {showTransport ? '− Hide Transport Details' : '+ Add Transport Details (for E-Way Bill)'}
          </button>
          {showTransport && (
            <div className="mt-2 grid gap-3 rounded-lg border border-line bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="f-label">Transport Mode</label>
                <select className="f-input" value={transport.mode || '1'} onChange={(e) => setTransport((t) => ({ ...t, mode: e.target.value }))}>
                  <option value="1">Road</option>
                  <option value="2">Rail</option>
                  <option value="3">Air</option>
                  <option value="4">Ship</option>
                </select>
              </div>
              <div>
                <label className="f-label">Distance (KM)</label>
                <input className="f-input" value={transport.distance || ''} onChange={(e) => setTransport((t) => ({ ...t, distance: e.target.value }))} />
              </div>
              <div>
                <label className="f-label">Vehicle No</label>
                <input className="f-input" value={transport.vehicleNo || ''} onChange={(e) => setTransport((t) => ({ ...t, vehicleNo: e.target.value.toUpperCase() }))} />
              </div>
              <div>
                <label className="f-label">Transporter Name</label>
                <input className="f-input" value={transport.transporterName || ''} onChange={(e) => setTransport((t) => ({ ...t, transporterName: e.target.value }))} />
              </div>
              <div>
                <label className="f-label">Transporter ID / GSTIN</label>
                <input className="f-input" value={transport.transporterId || ''} onChange={(e) => setTransport((t) => ({ ...t, transporterId: e.target.value.toUpperCase() }))} />
              </div>
              <div>
                <label className="f-label">Doc / LR No</label>
                <input className="f-input" value={transport.documentNo || ''} onChange={(e) => setTransport((t) => ({ ...t, documentNo: e.target.value }))} />
              </div>
              <div>
                <label className="f-label">Doc / LR Date</label>
                <input type="date" className="f-input" value={transport.documentDate || ''} onChange={(e) => setTransport((t) => ({ ...t, documentDate: e.target.value }))} />
              </div>
            </div>
          )}
        </div>

        {/* Barcode Scanner / Search */}
        <div className="relative rounded-lg border border-line bg-slate-50 p-3">
          <label className="f-label">Scan or Search Barcode (Fetches WSP Rate Only)</label>
          <div className="flex gap-2">
            <input
              className="f-input font-mono normal-case"
              placeholder="Scan barcode number or type item code / description..."
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addBarcode(barcodeInput);
                }
              }}
            />
            <button type="button" className="btn btn-primary" disabled={scanning || !barcodeInput.trim()} onClick={() => addBarcode(barcodeInput)}>
              {scanning ? 'Checking...' : 'Add'}
            </button>
          </div>
          {suggestions.length > 0 && (
            <div className="absolute left-3 right-3 top-full z-20 mt-1 max-h-56 overflow-auto rounded-lg border border-slate-300 bg-white shadow-lg">
              {suggestions.map((c) => (
                <button
                  key={c.barcodeNo}
                  type="button"
                  onClick={() => addBarcode(c.barcodeNo)}
                  className="flex w-full items-center justify-between border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-slate-50"
                >
                  <span>
                    <strong className="font-mono normal-case">{c.barcodeNo}</strong> · {c.itemCode} · <span className="text-inkmuted">{c.description}</span>
                  </span>
                  <span className="shrink-0 pl-3 font-medium">
                    {c.qty} {c.uom} · {c.wspRate ? `WSP ₹${c.wspRate}` : <span className="text-red-600">No WSP</span>}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 18-Column Product Table */}
        <div className="overflow-x-auto">
          <table className="dt">
            <thead>
              <tr className="whitespace-nowrap">
                <th>SL No.</th>
                <th>Image</th>
                <th>Barcode No</th>
                <th>Item Code</th>
                <th>Supplier Description</th>
                <th>HSN</th>
                <th className="text-right">Avail. Qty</th>
                <th>UOM</th>
                <th className="text-right">Billing Qty</th>
                <th className="text-right">WSP Rate</th>
                <th className="text-right">Disc %</th>
                <th className="text-right">Disc Amt</th>
                <th className="text-right">Net Rate</th>
                <th className="text-right">Taxable Amt</th>
                <th className="text-right">GST %</th>
                <th className="text-right">GST Amt</th>
                <th className="text-right">Total Amt</th>
                <th>Remove</th>
              </tr>
            </thead>
            <tbody>
              {calcLines.length === 0 && (
                <tr><td colSpan={18} className="py-8 text-center text-inkmuted">Scan or search barcodes to build the WSP bill.</td></tr>
              )}
              {calcLines.map((l, idx) => (
                <tr key={l.barcodeNo} className={l.wspMissing ? 'bg-red-50/60' : ''}>
                  <td>{idx + 1}</td>
                  <td><ProductImage src={l.image} alt={l.barcodeNo} size={34} /></td>
                  <td className="font-mono font-semibold normal-case whitespace-nowrap">{l.barcodeNo}</td>
                  <td className="whitespace-nowrap">{l.itemCode}</td>
                  <td className="min-w-[160px] text-xs">{l.supplierDescription || l.itemName}</td>
                  <td className="whitespace-nowrap">{l.hsn}</td>
                  <td className="text-right whitespace-nowrap">{l.availableQty}</td>
                  <td className="whitespace-nowrap">{l.uom}</td>
                  <td className="text-right">
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      max={l.availableQty}
                      className="f-input w-20 text-right"
                      value={l.qty}
                      onChange={(e) => updateLine(idx, 'qty', e.target.value)}
                    />
                  </td>
                  <td className="text-right">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      readOnly={!canModifyWspRate}
                      className={`f-input w-24 text-right ${!canModifyWspRate ? 'bg-slate-100' : ''} ${l.wspMissing ? 'border-red-500' : ''}`}
                      value={l.wspRate}
                      placeholder="Missing"
                      onChange={(e) => updateLine(idx, 'wspRate', e.target.value)}
                    />
                    {l.wspMissing && <div className="text-[10px] text-red-600 whitespace-nowrap">WSP not configured</div>}
                  </td>
                  <td className="text-right">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      readOnly={!canApplyDiscount}
                      className={`f-input w-16 text-right ${!canApplyDiscount ? 'bg-slate-100' : ''}`}
                      value={l.discountPct}
                      onChange={(e) => updateLine(idx, 'discountPct', e.target.value)}
                    />
                  </td>
                  <td className="text-right whitespace-nowrap">{money(l.discAmt)}</td>
                  <td className="text-right whitespace-nowrap">{money(l.netRate)}</td>
                  <td className="text-right whitespace-nowrap">{money(l.taxable)}</td>
                  <td className="text-right whitespace-nowrap">{l.gstPct}%</td>
                  <td className="text-right whitespace-nowrap">{money(l.gstAmt)}</td>
                  <td className="text-right font-semibold whitespace-nowrap">{money(l.lineTotal)}</td>
                  <td>
                    <button type="button" className="ico-btn text-red-600" title="Remove item" onClick={() => removeLine(idx)}>
                      <Icon name="trash" size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals Summary */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-line bg-slate-50 p-3 text-xs">
            <div className="font-bold uppercase text-inkmuted">Total Quantity</div>
            <div className="mt-1 text-sm font-semibold">
              {qtyByUom.length ? qtyByUom.map(([u, q]) => `${q} ${u}`).join(' · ') : '0'}
            </div>
            <div className="mt-2 text-inkmuted">
              GST Mode: <strong>{gstMode === GST_MODE.IGST ? 'IGST (Inter-State)' : 'CGST + SGST (Intra-State)'}</strong>
            </div>
          </div>

          <div className="rounded-lg border border-line bg-slate-50 p-3 text-xs space-y-1">
            <div className="flex justify-between"><span>Taxable Amount</span><span>₹{money(totals.taxableValue)}</span></div>
            {gstMode === GST_MODE.IGST ? (
              <div className="flex justify-between"><span>IGST</span><span>₹{money(totals.igstTotal)}</span></div>
            ) : (
              <>
                <div className="flex justify-between"><span>CGST</span><span>₹{money(totals.cgstTotal)}</span></div>
                <div className="flex justify-between"><span>SGST</span><span>₹{money(totals.sgstTotal)}</span></div>
              </>
            )}
            <div className="flex justify-between"><span>Round Off</span><span>₹{money(r2(totals.roundOff + totals.payableRounding))}</span></div>
            <div className="flex justify-between border-t border-slate-300 pt-1.5 text-sm font-bold">
              <span>Grand Total</span><span className="text-brand">₹{money(totals.grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => router.push('/admin/transaction/interstoresell/wsp-billing')}>
            Cancel
          </button>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={() => submit('draft', false)}>
            Save Draft
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => submit('post', false)}>
            {busy ? 'Generating...' : 'Generate WSP Bill'}
          </button>
          <button type="button" className="btn btn-primary bg-emerald-600 border-emerald-600 hover:bg-emerald-700" disabled={busy} onClick={() => submit('post', true)}>
            {busy ? 'Generating...' : 'Generate & Print'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AddWspBillPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-inkmuted">Loading Customer WSP Billing...</div>}>
      <AddWspBillInner />
    </Suspense>
  );
}

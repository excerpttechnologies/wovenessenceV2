'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import ProductImage from './ProductImage';
import StoreChallanImport, { multiDcCompatibilityError } from './StoreChallanImport';
import { useScope } from './ScopeContext';
import { useOptions } from './useOptions';
import { applyStoreTotals, computeStoreLine, computeStoreTotals, finalPayableRounding, GST_MODE, num, quotedStoreInvoiceLines, r2 } from '@/lib/storeSell';
import { salesInvoiceRounding } from '@/lib/gstzen/salesInvoiceRounding';
import { uomBucketOf, uomTypeOf } from '@/lib/barcodeUnits';

const TITLES = {
  challan: 'Add Inter Store Delivery Challan',
  invoice: 'Add Inter Store Sales Invoice',
  debitnote: 'Add Received Debit Note',
  return: 'Add Inter Store Sales Return',
};

const DATE_KEY = {
  challan: 'dcDate',
  invoice: 'invoiceDate',
  debitnote: 'debitNoteDate',
  return: 'returnDate',
};

const today = () => new Date().toISOString().slice(0, 10);
const money = (v) => Number(v || 0).toFixed(2);
const uniqueValues = (lines, field, format) => [...new Set(lines.map(line => format(line[field])))].join(' / ') || '—';
const qtyText = (v) => String(Math.round((Number(v) || 0) * 100) / 100);
const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('en-GB') : '-');
/* the ref options arrive as plain objects; keep the extra master fields the
   challan header needs (GSTN, state) without changing the shared option shape */
const asStore = (o) => ({
  value: String(o.value),
  label: String(o.label || 'Store'),
  gstin: String(o.gstin || ''),
  businessId: String(o.businessId || ''), businessName: o.businessName || '',
  state: String(o.state || ''),
});

export default function StoreSellDocForm({ kind }) {
  const router = useRouter();
  const scope = useScope();

  const [header, setHeader] = useState(() => ({
    [DATE_KEY[kind]]: today(),
    toBusinessId: '', toStockPointId: '',
    toLocationId: '',
    stockPointId: '',
    remarks: '',
  }));
  const [lines, setLines] = useState([]);
  const [barcode, setBarcode] = useState('');
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(null);
  const postingKey = useRef(null);
  const importRequest = useRef(0);
  const sourceVersion = useRef(0);
  const { registerSourceChangeGuard } = scope;

  const [stores, setStores] = useState([]);
  const [upstreamAll, setUpstreamAll] = useState([]);
  const [upstreamId, setUpstreamId] = useState('');
  const [requestedDc, setRequestedDc] = useState('');
  useEffect(() => {
    if (kind === 'invoice') setRequestedDc(new URLSearchParams(window.location.search).get('dc') || '');
  }, [kind]);
  const [upstreamDoc, setUpstreamDoc] = useState(null);
  const [importedDocs, setImportedDocs] = useState([]);
  const [loadingUpstream, setLoadingUpstream] = useState(false);
  const [showTransport, setShowTransport] = useState(false);
  const [transport, setTransport] = useState({});

  useEffect(() => {
    if (kind !== 'challan') return;
    return registerSourceChangeGuard((apply) => {
      if (busy || (lines.length && !window.confirm('Change source and clear the items on this challan?'))) return;
      sourceVersion.current += 1;
      setHeader((h) => ({ ...h, toLocationId: '', stockPointId: '' }));
      setStores([]);
      setLines([]);
      setBarcode('');
      setFlash(null);
      apply();
    });
  }, [kind, registerSourceChangeGuard, busy, lines.length]);

  /* ------------------------------------------------- destination stores -- */
  /* The destination is any OTHER store of this company - see
     lib/storeLocations.js: the branch itself, its sibling branches and the
     master rows left behind by a deleted branch. Asking for one business's
     locations here is what used to leave the picker showing a single store
     (or none) on a branch that keeps its stock in several places.
     The top bar's location is the source, so it is left out of the list. */
  const [storesLoading, setStoresLoading] = useState(false);
  const [storesError, setStoresError] = useState('');
  useEffect(() => {
    if (kind !== 'challan' || !scope.business || !scope.locationReady) { setStores([]); return undefined; }
    let off = false;
    setStoresLoading(true);
    setStoresError('');
    fetch('/api/is-delivery-challan?destinations=1&business=' + scope.business + '&location=' + scope.location, { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error('Could not load the store list.');
        return r.json();
      })
      .then((d) => {
        if (off) return;
        const list = (d.options || [])
          .map(asStore)
          .filter((o) => o.value !== String(scope.location || ''));
        setStores(list);
        /* one destination and nothing to choose - pick it, so the operator is
           not asked a question with a single answer (same as the IC form) */
        setHeader((h) => (list.some((o) => o.value === h.toLocationId)
          ? h
          : { ...h, toLocationId: '', toStockPointId: '' }));
      })
      .catch(() => {
        if (off) return;
        setStores([]);
        setStoresError('Could not load the store list.');
      })
      .finally(() => { if (!off) setStoresLoading(false); });
    return () => { off = true; };
  }, [kind, scope.business, scope.location, scope.locationReady]);

  /* ---------------------------------------------------------- stock point -- */
  /* Same rule as the IC challan: stock points are locationScoped, so this is
     the dispatching store's list. Auto-pick the first, and replace a choice
     that no longer belongs to the current store. */
  const stockPointOptions = useOptions('stockpoint', '', kind === 'challan');

  useEffect(() => {
    const options = stockPointOptions.options || [];
    if (!options.length) return;
    setHeader((h) => {
      const chosen = String(h.stockPointId || '');
      if (chosen && options.some((o) => String(o.value) === chosen)) return h;
      /* auto-pick only when there is exactly ONE answer - with several stock
         points the operator chooses (same rule as the destination point) */
      return { ...h, stockPointId: options.length === 1 ? options[0].value : '' };
    });
  }, [stockPointOptions.options]);

  /* ---------------------------------------------------------- upstream -- */

  const loadUpstream = useCallback(async () => {
    if (kind === 'challan') return;
    if (!scope.business || !scope.location) { setUpstreamAll([]); return; }
    setLoadingUpstream(true);
    try {
      const qs = new URLSearchParams({ business: scope.business, perPage: '200' });
      if (scope.finYear) qs.set('finYear', scope.finYear);

      /* The invoice is raised by the SELLING store, so its challans are the
         ones it despatched - filtered by the SOURCE explicitly (`fromLocationId`,
         not `location`, which the list screens match against either end of the
         document). The two adjustments are raised by the BUYING store, so the
         invoices are the ones addressed TO it - filtered by `toLocationId`.
         Asking for the wrong side is what would leave both screens empty. */
      if (kind === 'invoice') { qs.set('location', scope.location); qs.set('invoiceImport', '1'); }
      else qs.set('toLocationId', scope.location);

      const url = kind === 'invoice'
        ? '/api/is-delivery-challan?' + qs
        : '/api/is-sales-invoice?' + qs;

      const r = await fetch(url, { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok) {
        setUpstreamAll([]);
        setFlash({ type: 'err', msg: d.error || 'Could not load documents.' });
        return;
      }

      const rows = (d.rows || []).filter((row) => {
        if (kind === 'invoice') {
          if (row.status === 'cancelled' || (!row.receivedAt && row.postingStage !== 'invoice')) return false;
          return (row.items || []).some((l) => r2(num(l.qty) - num(l.billedQty)) > 0);
        }
        return (row.items || []).some((l) => r2(num(l.qty) - num(l.returnedQty) - num(l.debitedQty)) > 0);
      });
      setUpstreamAll(rows);
    } catch {
      setUpstreamAll([]);
      setFlash({ type: 'err', msg: 'Could not reach the server.' });
    } finally {
      setLoadingUpstream(false);
    }
  }, [kind, scope.business, scope.location, scope.finYear]);

  useEffect(() => { loadUpstream(); }, [loadUpstream]);

  /* The stores that actually have something to invoice - derived from the
     eligible challans, so picking one can never produce an empty list. */
  const buyingStores = useMemo(() => {
    const seen = new Map();
    upstreamAll.forEach((row) => {
      const id = String(row.toLocationId || '');
      if (!id || seen.has(id)) return;
      seen.set(id, row.toLocationName || 'Store');
    });
    return [...seen.entries()].map(([value, label]) => ({ value, label }));
  }, [upstreamAll]);

  useEffect(() => {
    if (kind !== 'invoice') return;
    setHeader((h) => (buyingStores.some((s) => s.value === h.toLocationId)
      ? h
      : { ...h, toLocationId: buyingStores.length === 1 ? buyingStores[0].value : '' }));
  }, [kind, buyingStores]);

  const upstream = useMemo(() => (
    kind === 'invoice' && header.toLocationId
      ? upstreamAll.filter((row) => String(row.toLocationId) === header.toLocationId)
      : upstreamAll
  ), [kind, header.toLocationId, upstreamAll]);

  const pickUpstream = useCallback(async (input) => {
    const request = ++importRequest.current;
    postingKey.current = kind === 'invoice' ? crypto.randomUUID() : null;

    if (kind === 'invoice') {
      const ids = [...new Set((Array.isArray(input) ? input : input ? [input] : []).map((x) => String(x || '').trim()).filter(Boolean))];
      if (!ids.length) {
        setUpstreamId('');
        setUpstreamDoc(null);
        setImportedDocs([]);
        setLines([]);
        return;
      }

      try {
        const loaded = await Promise.all(ids.map(async (dcId) => {
          const r = await fetch('/api/is-delivery-challan/' + dcId + '?invoicePreview=1', { cache: 'no-store' });
          const d = await r.json().catch(() => ({}));
          if (!r.ok || !d.doc) throw new Error(d.error || 'Could not load Delivery Challan.');
          return d.doc;
        }));
        if (request !== importRequest.current) return;

        const compatErr = multiDcCompatibilityError(loaded);
        if (compatErr) {
          setFlash({ type: 'err', msg: compatErr });
          return;
        }

        const first = loaded[0];
        setImportedDocs(loaded);
        setUpstreamDoc(first);
        setUpstreamId(String(first._id));
        setHeader((h) => ({ ...h, toLocationId: String(first.toLocationId) }));

        const rows = loaded.flatMap((doc) =>
          (doc.items || [])
            .map((l) => {
              const remaining = r2(num(l.qty) - num(l.billedQty));
              return {
                ...l,
                challanId: String(doc._id),
                dcNo: doc.dcNo || '',
                lineId: String(l.lineId || l.challanLineId || ''),
                qty: remaining,
                maxQty: remaining,
              };
            })
            .filter((l) => l.maxQty > 0)
        );

        if (loaded.length === 1 && first.draft) {
          const draft = first.draft;
          setHeader((h) => ({ ...h, invoiceDate: String(draft.invoiceDate).slice(0, 10), remarks: draft.remarks || '' }));
          setLines(rows.map((l) => ({ ...l, qty: Math.min(l.maxQty, draft.lines.find((saved) => saved.lineId === l.lineId)?.qty || 0) })));
        } else {
          setLines(rows);
        }
        setFlash(null);
      } catch (err) {
        if (request === importRequest.current) {
          setFlash({ type: 'err', msg: err?.message || 'Could not load selected Delivery Challans.' });
        }
      }
      return;
    }

    const id = String(input || '');
    setUpstreamId(id);
    setUpstreamDoc(null);
    setImportedDocs([]);
    setLines([]);
    if (!id) return;

    const url = '/api/is-sales-invoice/' + id;
    try {
      const r = await fetch(url, { cache: 'no-store' });
      const d = await r.json();
      if (request !== importRequest.current) return;
      if (!r.ok || !d.doc) { setFlash({ type: 'err', msg: d.error || 'Could not load that document.' }); return; }
      setUpstreamDoc(d.doc);

      const rows = (d.doc.items || []).map((l) => {
        const remaining = r2(num(l.qty) - num(l.returnedQty) - num(l.debitedQty));
        return {
          ...l,
          lineId: String(l.lineId || l.challanLineId || ''),
          qty: 0,
          maxQty: remaining,
        };
      }).filter((l) => l.maxQty > 0);
      setLines(rows);
    } catch {
      setFlash({ type: 'err', msg: 'Could not reach the server.' });
    }
  }, [kind]);

  const removeImportedDc = useCallback((dcId) => {
    const key = String(dcId);
    postingKey.current = crypto.randomUUID();
    const next = importedDocs.filter((doc) => String(doc._id) !== key);
    setImportedDocs(next);
    setUpstreamDoc(next[0] || null);
    setUpstreamId(next[0] ? String(next[0]._id) : '');
    setLines((prev) => prev.filter((l) => String(l.challanId) !== key));
  }, [importedDocs]);

  useEffect(() => {
    if (kind === 'invoice') {
      setUpstreamAll([]);
      pickUpstream('');
    }
  }, [kind, scope.business, scope.location, scope.finYear, pickUpstream]);

  useEffect(() => {
    if (requestedDc && upstreamAll.some(row => row._id === requestedDc)) {
      setRequestedDc('');
      pickUpstream(requestedDc);
    }
  }, [requestedDc, upstreamAll, pickUpstream]);

  /* ------------------------------------------------------------ barcode -- */

  async function scan() {
    const code = barcode.trim();
    if (!code || !scope.business || !scope.location || !scope.locationReady) return;
    if (lines.some((l) => String(l.barcodeNo).toLowerCase() === code.toLowerCase())) {
      setFlash({ type: 'err', msg: 'That barcode is already on the challan.' });
      return;
    }
    const version = sourceVersion.current;
    try {
      const qs = new URLSearchParams({ business: scope.business, location: scope.location, stockPoint: header.stockPointId, barcode: code });
      const r = await fetch('/api/is-delivery-challan/item-lookup?' + qs, { cache: 'no-store' });
      const d = await r.json();
      if (version !== sourceVersion.current) return;
      if (!r.ok) { setFlash({ type: 'err', msg: d.error || 'Lookup failed.' }); return; }
      if (!d.found) { setFlash({ type: 'err', msg: 'No stock for barcode ' + code + ' at this store.' }); return; }

      /* MTR barcodes despatch in metres, so the useful default is the FULL
         closing quantity at this store/stock point - not 1. The field stays
         editable and maxQty still caps it at what is actually available. */
      const isMeter = String(d.found.uomType || '').toUpperCase() === 'MTR'
        || uomTypeOf(d.found.uom || '') === 'MTR';
      /* newest scan on top - the operator verifies the last item added
         without scrolling the whole bill */
      setLines((cur) => [{
        lineId: '',
        barcodeNo: d.found.barcodeNo,
        itemCode: d.found.itemCode,
        itemName: d.found.itemName,
        hsn: d.found.hsn,
        uom: d.found.uom,
        uomType: d.found.uomType || '',
        qty: isMeter ? num(d.found.availableQty) : 1,
        maxQty: d.found.availableQty,
        unitRate: d.found.unitRate,
        printDescription: d.found.printDescription || '',
        discountPct: 0,
        roffDiscount: 0,
        gstPct: 0,
        image: d.found.image || '',
        remarks: '',
      }, ...cur]);
      setBarcode('');
      setFlash(null);
    } catch {
      if (version === sourceVersion.current) setFlash({ type: 'err', msg: 'Could not reach the server.' });
    }
  }

  const setLine = (i, key, value) => setLines((cur) => cur.map((l, n) => (
    n === i ? { ...l, [key]: value } : l
  )));

  const removeLine = (i) => setLines((cur) => cur.filter((_, n) => n !== i));

  const changeBuyingStore = (next) => {
    setHeader((h) => ({ ...h, toLocationId: next }));
    setUpstreamId('');
    setUpstreamDoc(null);
    setImportedDocs([]);
    setLines([]);
  };

  /* ------------------------------------------------------------- totals -- */

  const sourceBusiness = scope.businesses.find((o) => o.value === scope.business);
  const sourceStore = (scope.locations || []).find((o) => String(o.value) === String(scope.location || ''));
  const destStore = stores.find((o) => o.value === header.toLocationId);
  const destinationBusinesses = new Map(stores.map(o => [o.businessId, o.businessName]));
  const destPoints = useOptions('stockpoint', '', kind === 'challan' && !!destStore, {
    business: destStore?.businessId, location: header.toLocationId, transferTarget: '1',
  });

  /* ------------------------------------------------- auto-selection -- */
  /* A destination business with exactly ONE eligible store has nothing to
     choose - select it for the operator. Several stores stay manual, and a
     stale pick that no longer belongs to the chosen business is cleared so a
     late stores response cannot resurrect it. */
  useEffect(() => {
    if (kind !== 'challan') return;
    setHeader((h) => {
      const eligible = stores.filter((o) => o.businessId === h.toBusinessId);
      if (eligible.some((o) => o.value === h.toLocationId)) return h;
      return {
        ...h,
        toLocationId: eligible.length === 1 ? eligible[0].value : '',
        toStockPointId: '',
      };
    });
  }, [kind, stores, header.toBusinessId]);

  /* Same rule one level down: the destination store's stock points. One
     point selects itself; several stay a manual choice; an emptied option
     list leaves the field alone so a reload cannot wipe a valid pick. */
  useEffect(() => {
    if (kind !== 'challan') return;
    const options = destPoints.options || [];
    if (!options.length) return;
    setHeader((h) => {
      const chosen = String(h.toStockPointId || '');
      if (chosen && options.some((o) => String(o.value) === chosen)) return h;
      return { ...h, toStockPointId: options.length === 1 ? options[0].value : '' };
    });
  }, [kind, destPoints.options]);


  /* Intra-state (CGST + SGST) unless the two stores record different states -
     the same rule lib/storeGst.js applies on save, so the preview matches. */
  const mode = useMemo(() => {
    if (kind !== 'challan') return upstreamDoc?.gstMode || GST_MODE.CGST_SGST;
    const a = String(sourceStore?.state || '').trim().toLowerCase();
    const b = String(destStore?.state || '').trim().toLowerCase();
    if (!a || !b) return GST_MODE.CGST_SGST;
    return a === b ? GST_MODE.CGST_SGST : GST_MODE.IGST;
  }, [kind, upstreamDoc, sourceStore, destStore]);

  const usesInvoiceRates = kind === 'invoice' && importedDocs.some((d) => Boolean(d.usesInvoiceRates));
  const invoiceQuotes = useMemo(() => usesInvoiceRates ? lines.map(quotedStoreInvoiceLines) : null, [usesInvoiceRates, lines]);
  const unpricedIndex = invoiceQuotes ? invoiceQuotes.findIndex((quote) => !quote.complete) : -1;
  const unpriced = unpricedIndex >= 0 ? invoiceQuotes[unpricedIndex] : null;
  const unpricedLine = unpricedIndex >= 0 ? lines[unpricedIndex] : null;
  const pricingProblem = kind === 'invoice' && (importedDocs.find((d) => d.invoicePricingError)?.invoicePricingError || upstreamDoc?.invoicePricingError ||
    (unpriced && (unpriced.error || ('Reduce the selected quantity to the available source stock'
      + (unpricedLine?.barcodeNo ? ` (${unpricedLine.barcodeNo}${unpricedLine.dcNo ? ' · ' + unpricedLine.dcNo : ''})` : '') + '.'))));
  const pricedLines = invoiceQuotes ? invoiceQuotes.flatMap(quote => quote.items) : lines;
  const quotedTotals = (items, roundInvoice) => {
    const saved = applyStoreTotals(items, { mode, roundInvoice });
    const corrected = { ...saved, ...salesInvoiceRounding(saved)?.fields };
    const payable = finalPayableRounding(corrected.netValue);
    return { ...corrected, payableRounding: payable.adjustment, netValue: payable.payableAmount };
  };
  const totals = kind === 'invoice'
    ? quotedTotals(pricedLines, !usesInvoiceRates)
    : computeStoreTotals(lines, { mode });
  const invoiceAmount = (amount) => pricingProblem ? '—' : money(amount);

  const qtyByUom = useMemo(() => {
    const map = new Map();
    for (const l of lines) {
      const key = uomBucketOf(l);
      map.set(key, r2((map.get(key) || 0) + num(l.qty)));
    }
    const rank = (k) => (k === 'PCS' ? 0 : k === 'MTR' ? 1 : 2);
    return [...map.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
  }, [lines]);

  async function save(draft = false) {
    if (busy || (!draft && pricingProblem)) return;
    setBusy(true);
    setFlash(null);

    try {
      let url = '';
      let payload = null;

      if (kind === 'challan') {
        if (!scope.business) { setFlash({ type: 'err', msg: 'Select a Business in the top bar first.' }); setBusy(false); return; }
        if (!header.toLocationId) { setFlash({ type: 'err', msg: 'Select the destination store.' }); setBusy(false); return; }
        if (!lines.length) { setFlash({ type: 'err', msg: 'Add at least one barcode.' }); setBusy(false); return; }
        /* quantity sanity before the API round-trip: positive, and never more
           than the closing stock the lookup reported for that barcode */
        for (const l of lines) {
          if (!(num(l.qty) > 0)) {
            setFlash({ type: 'err', msg: 'Quantity must be greater than zero for ' + (l.barcodeNo || 'an item') + '.' });
            setBusy(false); return;
          }
          if (l.maxQty !== undefined && num(l.qty) > num(l.maxQty)) {
            setFlash({ type: 'err', msg: 'Entered quantity exceeds available stock of ' + qtyText(l.maxQty) + ' ' + (l.uom || '') + ' for ' + (l.barcodeNo || 'an item') + '.' });
            setBusy(false); return;
          }
        }
        url = '/api/is-delivery-challan';
        payload = {
          business: scope.business,
          location: scope.location,
          finYear: scope.finYear,
          data: {
            toLocationId: header.toLocationId,
            dcDate: header.dcDate,
            toStockPointId: header.toStockPointId,
            stockPointId: header.stockPointId || undefined,
            remarks: header.remarks,
            items: lines.map((l) => ({
              barcodeNo: l.barcodeNo,
              itemCode: l.itemCode,
              itemName: l.itemName,
              hsn: l.hsn,
              uom: l.uom,
              qty: num(l.qty),
              unitRate: num(l.unitRate),
              discountPct: num(l.discountPct),
              roffDiscount: num(l.roffDiscount),
              image: l.image || '',
              remarks: l.remarks || '',
            })),
          },
        };
      } else if (kind === 'invoice') {
        if (!header.toLocationId) { setFlash({ type: 'err', msg: 'Select the Buying Store.' }); setBusy(false); return; }
        if (!importedDocs.length) { setFlash({ type: 'err', msg: 'Select at least one Delivery Challan to invoice.' }); setBusy(false); return; }

        /* PARTIAL INVOICING. Each line defaults to what is still unbilled, and
           the operator may lower it. Only lines with a quantity are sent; the
           API caps every one at the challan's remaining and refuses more, so
           a reduced line here cannot become an over-bill there. */
        const picked = lines
          .filter((l) => num(l.qty) > 0)
          .map((l) => ({ challanId: l.challanId || upstreamId, lineId: l.lineId, qty: num(l.qty) }));

        if (!picked.length) {
          setFlash({ type: 'err', msg: 'Enter a quantity on at least one line.' });
          setBusy(false);
          return;
        }

        const transportEntered = Object.values(transport || {}).some((v) => String(v || '').trim());
        url = '/api/is-sales-invoice';
        payload = {
          business: scope.business,
          location: scope.location,
          finYear: scope.finYear,
          data: {
            toLocationId: header.toLocationId,
            postingKey: postingKey.current, intent: draft === true ? 'draft' : 'post',
            deliveryChallanIds: importedDocs.map((doc) => String(doc._id)),
            invoiceDate: header.invoiceDate,
            remarks: header.remarks,
            lines: picked,
            ...(transportEntered ? { transport } : {}),
          },
        };
      } else {
        if (!upstreamId) { setFlash({ type: 'err', msg: 'Select the Sales Invoice.' }); setBusy(false); return; }
        const picked = lines
          .filter((l) => num(l.qty) > 0)
          .map((l) => ({ lineId: l.lineId, qty: num(l.qty) }));
        if (!picked.length) { setFlash({ type: 'err', msg: 'Enter a quantity on at least one line.' }); setBusy(false); return; }

        url = kind === 'debitnote' ? '/api/is-debit-note' : '/api/is-sales-return';
        payload = {
          business: scope.business,
          location: scope.location,
          finYear: scope.finYear,
          data: {
            salesInvoiceId: upstreamId,
            [kind === 'debitnote' ? 'debitNoteDate' : 'returnDate']: header[DATE_KEY[kind]],
            reason: header.remarks,
            lines: picked,
          },
        };
      }

      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await r.json().catch(() => ({}));

      if (!r.ok) {
        const firstError = d.errors ? Object.values(d.errors)[0] : d.error;
        setFlash({ type: 'err', msg: firstError || 'Could not save.' });
        return;
      }

      if (d.draft) { setFlash({ type: 'ok', msg: 'Draft saved. Import this DC again to resume.' }); return; }
      router.push('/admin/transaction/interstoresell/' + (
        kind === 'challan' ? 'deliverychallan'
        : kind === 'invoice' ? 'salesinvoice'
        : kind === 'debitnote' ? 'receiveddebitnote'
        : 'salesreturn'
      ));
    } catch {
      setFlash({ type: 'err', msg: 'Could not reach the server.' });
    } finally {
      setBusy(false);
    }
  }

  const listHref = '/admin/transaction/interstoresell/' + (
    kind === 'challan' ? 'deliverychallan'
    : kind === 'invoice' ? 'salesinvoice'
    : kind === 'debitnote' ? 'receiveddebitnote'
    : 'salesreturn'
  );

  const columns = kind === 'challan' ? 11 : 16;

  return (
    <div className="card">
      <div className="card-head">
        <span className="card-title">{TITLES[kind]}</span>
        <span className="flex-1" />
        <button type="button" className="btn btn-ghost" onClick={() => router.push(listHref)}>
          <Icon name="back" size={14} /> Back
        </button>
      </div>

      <div className="card-body space-y-4">
        {flash && (
          <div className={'flash ' + (flash.type === 'err' ? 'flash-err' : 'flash-ok')}>{flash.msg}</div>
        )}

        {!scope.business && (
          <div className="flash flash-err">Select a Business in the top bar first.</div>
        )}

        {/* -------------------------------------------------- header -- */}
        {kind === 'challan' ? (
          <div className="form-grid-4">
            <div>
              <label htmlFor="store-challan-business" className="f-label">Destination Business *</label>
              <select id="store-challan-business" className="f-input" value={header.toBusinessId}
                onChange={e => setHeader(h => ({ ...h, toBusinessId: e.target.value, toLocationId: '', toStockPointId: '' }))}>
                <option value="">--Select--</option>
                {[...destinationBusinesses].map(([id,name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </div>

            <div>
              <label htmlFor="store-challan-destination" className="f-label">Location Name<span className="f-req">*</span></label>
              <select
                className="f-input"
                id="store-challan-destination"
                value={header.toLocationId}
                disabled={!scope.business || !scope.locationReady || storesLoading || stores.length === 0}
                onChange={(e) => setHeader((h) => ({ ...h, toLocationId: e.target.value, toStockPointId: '' }))}
              >
                <option value="">
                  {!scope.business ? 'Select a business first'
                    : storesLoading || !scope.locationReady ? 'Loading stores...'
                    : storesError ? 'Store list unavailable'
                    : stores.length ? '--Select--'
                    : 'No other store in this company'}
                </option>
                {stores.filter(o => o.businessId === header.toBusinessId).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {storesError && <div className="f-err">{storesError}</div>}
            </div>

            <div>
              <label htmlFor="store-challan-target-point" className="f-label">Destination Stock Point *</label>
              <select id="store-challan-target-point" className="f-input" value={header.toStockPointId} onChange={e => setHeader(h => ({ ...h, toStockPointId: e.target.value }))}>
                <option value="">--Select--</option>
                {destPoints.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="f-label">DC Date<span className="f-req">*</span></label>
              <input
                type="date"
                className="f-input"
                value={header.dcDate || ''}
                onChange={(e) => setHeader((h) => ({ ...h, dcDate: e.target.value }))}
              />
            </div>

            <div>
              <label className="f-label">Stock Point<span className="f-req">*</span></label>
              <select
                className="f-input"
                value={header.stockPointId}
                onChange={(e) => setHeader((h) => ({ ...h, stockPointId: e.target.value }))}
              >
                <option value="">--Select--</option>
                {(stockPointOptions.options || []).map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="f-label">Remarks</label>
              <input
                className="f-input"
                value={header.remarks}
                onChange={(e) => setHeader((h) => ({ ...h, remarks: e.target.value }))}
              />
            </div>
          </div>
        ) : (
          <div className="form-grid-4">
            <div>
              <label className="f-label">
                {kind === 'invoice' ? 'Buying Store' : 'Invoice Store'}
                {kind === 'invoice' && <span className="f-req">*</span>}
              </label>
              {kind === 'invoice' ? (
                <>
                  <select
                    className="f-input"
                    value={header.toLocationId}
                    disabled={loadingUpstream}
                    onChange={(e) => changeBuyingStore(e.target.value)}
                  >
                    <option value="">{loadingUpstream ? 'Loading stores...' : '--Select--'}</option>
                    {buyingStores.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  {!loadingUpstream && !buyingStores.length && (
                    <div className="f-hint">No eligible Delivery Challan is waiting to be invoiced.</div>
                  )}
                </>
              ) : (
                <input
                  className="f-input bg-[#eff2f7] text-inkmuted"
                  readOnly
                  value={upstreamDoc ? (upstreamDoc.toLocationName || '') : (sourceStore?.label || '')}
                />
              )}
            </div>

            <div>
              <label className="f-label">
                {kind === 'invoice' ? 'Invoice Date' : kind === 'debitnote' ? 'Debit Note Date' : 'Return Date'}
                <span className="f-req">*</span>
              </label>
              <input
                type="date"
                className="f-input"
                value={header[DATE_KEY[kind]] || ''}
                onChange={(e) => setHeader((h) => ({ ...h, [DATE_KEY[kind]]: e.target.value }))}
              />
            </div>

            <div>
              <label className="f-label">Reason / Remarks</label>
              <input
                className="f-input"
                value={header.remarks}
                onChange={(e) => setHeader((h) => ({ ...h, remarks: e.target.value }))}
              />
            </div>
          </div>
        )}

        {/* ------------------------------------------- upstream picker -- */}
        {kind !== 'challan' && (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="f-label">
                {kind === 'invoice' ? 'Delivery Challan' : 'Sales Invoice'}
                <span className="f-req">*</span>
              </label>
              {kind === 'invoice' ? (
                <div className="space-y-2">
                  <StoreChallanImport rows={upstream} disabled={loadingUpstream || busy}
                    importedIds={importedDocs.map((d) => String(d._id))}
                    importedNumber={importedDocs.length ? importedDocs.map((d) => d.dcNo).filter(Boolean).join(', ') : ''}
                    onImport={pickUpstream} />
                  {importedDocs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[12px]">
                      <span className="font-semibold text-inkmuted">Delivery Challan References:</span>
                      {importedDocs.map((doc) => (
                        <span key={doc._id} className="inline-flex items-center gap-1 rounded border border-line bg-slate-50 px-2 py-0.5 font-medium">
                          {doc.dcNo}
                          <button
                            type="button"
                            className="ml-0.5 text-inkmuted hover:text-danger"
                            aria-label={'Remove ' + doc.dcNo}
                            onClick={() => removeImportedDc(doc._id)}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
              <select
                className="f-input"
                value={upstreamId}
                disabled={loadingUpstream}
                onChange={(e) => pickUpstream(e.target.value)}
              >
                <option value="">
                  {loadingUpstream ? 'Loading...'
                    : upstream.length ? 'Select...'
                    : 'No eligible documents'}
                </option>
                {upstream.map((row) => (
                  <option key={row._id} value={row._id}>
                    {(row.dcNo || row.invoiceNo)}
                    {' | '}
                    {fmtDate(row.dcDate || row.invoiceDate)}
                    {' | '}
                    {row.toLocationName || 'store'}
                    {' | '}
                    {money(row.netValue)}
                  </option>
                ))}
              </select>)}
            </div>

            {upstreamDoc && (
              <div className="text-[13px] text-inkmuted">
                <div><b>Date</b> : {importedDocs.length > 1 ? importedDocs.map((d) => fmtDate(d.dcDate)).join(', ') : fmtDate(upstreamDoc.dcDate || upstreamDoc.invoiceDate)}</div>
                <div><b>Financial Year</b> : {upstreamDoc.finYear || '-'}</div>
                <div><b>GST</b> : {upstreamDoc.gstMode === 'igst' ? 'IGST' : 'CGST + SGST'}</div>
                {pricingProblem && <div role="alert" className="text-danger">{pricingProblem}</div>}
              </div>
            )}
          </div>
        )}

        {kind === 'invoice' && (
          <div className="rounded border border-line/70 px-3 py-2">
            <button
              type="button"
              className="text-[13px] font-medium text-ink hover:underline"
              onClick={() => setShowTransport((v) => !v)}
            >
              {showTransport ? '▾ Hide Transport / E-Way Bill Details (Optional)' : '▸ Add Transport / E-Way Bill Details (Optional)'}
            </button>
            {showTransport && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-4">
                <div>
                  <label className="f-label">Transport Mode</label>
                  <select className="f-input" value={transport.mode || ''} onChange={(e) => setTransport((t) => ({ ...t, mode: e.target.value }))}>
                    <option value="">Select</option>
                    <option value="1">Road</option>
                    <option value="2">Rail</option>
                    <option value="3">Air</option>
                    <option value="4">Ship</option>
                  </select>
                </div>
                <div>
                  <label className="f-label">Distance (km)</label>
                  <input type="number" className="f-input" value={transport.distance || ''} onChange={(e) => setTransport((t) => ({ ...t, distance: e.target.value }))} />
                </div>
                <div>
                  <label className="f-label">Vehicle Number</label>
                  <input className="f-input" value={transport.vehicleNo || ''} onChange={(e) => setTransport((t) => ({ ...t, vehicleNo: e.target.value }))} />
                </div>
                <div>
                  <label className="f-label">Vehicle Type</label>
                  <select className="f-input" value={transport.vehicleType || ''} onChange={(e) => setTransport((t) => ({ ...t, vehicleType: e.target.value }))}>
                    <option value="">Select</option>
                    <option value="R">Regular</option>
                    <option value="O">Over-dimensional</option>
                  </select>
                </div>
                <div>
                  <label className="f-label">Transporter ID</label>
                  <input className="f-input" value={transport.transporterId || ''} onChange={(e) => setTransport((t) => ({ ...t, transporterId: e.target.value }))} />
                </div>
                <div>
                  <label className="f-label">Transporter Name</label>
                  <input className="f-input" value={transport.transporterName || ''} onChange={(e) => setTransport((t) => ({ ...t, transporterName: e.target.value }))} />
                </div>
                <div>
                  <label className="f-label">Transport Doc No</label>
                  <input className="f-input" value={transport.documentNo || ''} onChange={(e) => setTransport((t) => ({ ...t, documentNo: e.target.value }))} />
                </div>
                <div>
                  <label className="f-label">Transport Doc Date</label>
                  <input type="date" className="f-input" value={transport.documentDate || ''} onChange={(e) => setTransport((t) => ({ ...t, documentDate: e.target.value }))} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* -------------------------------------------------- barcode -- */}
        {kind === 'challan' && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-[260px] flex-1 flex-col gap-1">
              <span className="field-label">Barcode</span>
              <input
                className="f-input"
                placeholder="Enter a barcode or item code"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); scan(); } }}
              />
            </label>
            <button type="button" className="btn btn-dark" onClick={scan}>
              <Icon name="barcode" size={14} /> Add Item
            </button>
          </div>
        )}

        {/* ----------------------------------------------------- lines -- */}
        <div className="overflow-x-auto">
          <table className="dt dt-nowrap-head">
            <thead>
              <tr>
                <th style={{ width: 44 }}>Sl</th>
                {kind === 'challan' && <th style={{ width: 56 }}>Image</th>}
                <th style={{ width: 120 }}>Barcode</th>
                <th>Item</th>
                <th style={{ width: 90 }}>HSN</th>
                <th style={{ width: 60 }}>UOM</th>
                <th className="!text-right" style={{ width: 90 }}>Qty</th>
                <th className="!text-right" style={{ width: 105 }}>{kind === 'challan' ? 'RSP' : 'Rate'}</th>
                {kind !== 'challan' && <th className="!text-right" style={{ width: 80 }}>Disc %</th>}
                {kind !== 'challan' && <th className="!text-right" style={{ width: 90 }}>GST %</th>}
                {kind !== 'challan' && <th className="!text-right" style={{ width: 100 }}>Taxable</th>}
                {kind !== 'challan' && <th className="!text-right" style={{ width: 90 }}>IGST</th>}
                {kind !== 'challan' && <th className="!text-right" style={{ width: 90 }}>CGST</th>}
                {kind !== 'challan' && <th className="!text-right" style={{ width: 90 }}>SGST</th>}
                {kind === 'challan'
                  ? <th style={{ width: 220 }}>Print Description</th>
                  : <th className="!text-right" style={{ width: 100 }}>Net</th>}
                <th style={{ width: 180 }}>Remarks</th>
                {kind !== 'challan' && <th style={{ width: 56 }}>Image</th>}
                {kind === 'challan' && <th style={{ width: 50 }}>Del</th>}
              </tr>
            </thead>
            <tbody>
              {!lines.length && (
                <tr>
                  <td colSpan={columns} className="dt-empty">
                    {kind === 'challan' ? 'Scan a barcode to add the first item.'
                      : 'Select a document above to load its lines.'}
                  </td>
                </tr>
              )}
              {lines.map((l, i) => {
                const quote = invoiceQuotes?.[i];
                const quoted = quote && quotedTotals(quote.items, false);
                const c = quoted ? { beforeTax: quoted.taxableValue, igst: quoted.igstTotal, cgst: quoted.cgstTotal,
                  sgst: quoted.sgstTotal, netAmount: r2(quoted.netValue - quoted.roundOff) }
                  : kind === 'invoice' ? totals.items[i] : computeStoreLine(l, { mode });
                const lineDocError = kind === 'invoice' && l.challanId
                  ? importedDocs.find((d) => String(d._id) === String(l.challanId))?.invoicePricingError
                  : upstreamDoc?.invoicePricingError;
                const showLineMoney = (amount) => (quote && !quote.complete) || lineDocError || upstreamDoc?.invoicePricingError ? '—' : money(amount);
                return (
                  <tr key={(l.challanId ? l.challanId + '-' : '') + (l.lineId || l.barcodeNo || i)}>
                    <td className="text-center">{i + 1}</td>
                    {kind === 'challan' && (
                      <td>
                        {l.image ? <ProductImage src={l.image} alt={l.itemName || l.itemCode} size={28} /> : '-'}
                      </td>
                    )}
                    <td className="font-mono text-[12px]">{l.barcodeNo || '-'}</td>
                    <td>{l.itemName || l.itemCode || '-'}</td>
                    <td>{l.hsn || '-'}</td>
                    <td>{l.uom || '-'}</td>
                    <td className="!text-right">
                      <input
                        className="f-input !w-[80px] !text-right"
                        type="number"
                        min="0"
                        max={l.maxQty ?? undefined}
                        value={l.qty}
                        onChange={(e) => setLine(i, 'qty', e.target.value)}
                      />
                      {l.maxQty !== undefined && (
                        <div className="text-[11px] text-inkmuted">{kind === 'invoice' ? 'Pending' : 'Max'}: {qtyText(l.maxQty)}</div>
                      )}
                    </td>
                    <td className="!text-right">
                      {kind === 'challan' ? (
                        <span className="font-semibold">{money(l.unitRate)}</span>
                      ) : quote ? uniqueValues(quote.items, 'unitRate', money) : showLineMoney(l.unitRate)}
                    </td>
                    {kind !== 'challan' && <td className="!text-right">{showLineMoney(usesInvoiceRates ? 0 : l.discountPct)}</td>}
                    {kind !== 'challan' && <td className="!text-right">{quote ? uniqueValues(quote.items, 'gstPct', value => `${value}%`) : upstreamDoc?.invoicePricingError ? '—' : `${num(l.gstPct)}%`}</td>}
                    {kind !== 'challan' && <td className="!text-right">{showLineMoney(c.beforeTax)}</td>}
                    {kind !== 'challan' && <td className="!text-right">{showLineMoney(c.igst)}</td>}
                    {kind !== 'challan' && <td className="!text-right">{showLineMoney(c.cgst)}</td>}
                    {kind !== 'challan' && <td className="!text-right">{showLineMoney(c.sgst)}</td>}
                    {kind === 'challan' ? (
                      <td className="text-[12px]">{l.printDescription || l.itemName || '-'}</td>
                    ) : (
                      <td className="!text-right font-semibold">{showLineMoney(c.netAmount)}</td>
                    )}
                    <td>
                      {kind === 'challan' ? (
                        <input
                          className="f-input !w-[170px]"
                          type="text"
                          placeholder="Remarks"
                          maxLength={200}
                          value={l.remarks || ''}
                          onChange={(e) => setLine(i, 'remarks', e.target.value)}
                        />
                      ) : (l.remarks || '-')}
                    </td>
                    {kind !== 'challan' && (
                      <td>
                        {l.image ? <ProductImage src={l.image} alt={l.itemName || l.itemCode} size={28} /> : '-'}
                      </td>
                    )}
                    {kind === 'challan' && (
                      <td>
                        <button type="button" className="act-btn act-red" title="Remove" onClick={() => removeLine(i)}>
                          <Icon name="trash" size={12} />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* ---------------------------------------------------- totals -- */}
        <div className="flex flex-wrap justify-end gap-4">
          <div className="min-w-[320px] rounded border border-line p-3 text-[13px]">
            <div className="flex justify-between gap-6"><span>Taxable Value</span><span>{invoiceAmount(totals.taxableValue)}</span></div>
            {kind !== 'challan' && (mode === GST_MODE.IGST ? (
              <div className="flex justify-between gap-6"><span>IGST</span><span>{invoiceAmount(totals.igstTotal)}</span></div>
            ) : (
              <>
                <div className="flex justify-between gap-6"><span>CGST</span><span>{invoiceAmount(totals.cgstTotal)}</span></div>
                <div className="flex justify-between gap-6"><span>SGST</span><span>{invoiceAmount(totals.sgstTotal)}</span></div>
              </>
            ))}
            {(!usesInvoiceRates || totals.roundOff !== 0) && <div className="flex justify-between gap-6"><span>Round Off</span><span>{invoiceAmount(totals.roundOff)}</span></div>}
            {num(totals.payableRounding) !== 0 && <div className="flex justify-between gap-6"><span>Final Rounding</span><span>{invoiceAmount(totals.payableRounding)}</span></div>}
            <div className="mt-1 flex justify-between gap-6 border-t border-line pt-1 text-[14px] font-bold">
              <span>Net Value</span><span>{invoiceAmount(totals.netValue)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
          {kind === 'invoice' && importedDocs.length === 1 && upstreamDoc?.postingStage === 'invoice' && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => save(true)}>Save draft</button>}
          <button type="button" className="btn btn-primary" disabled={busy || !scope.business || Boolean(pricingProblem)} onClick={() => save(false)}>
            {busy ? <span className="spin" /> : <Icon name="save" size={14} />} {kind === 'invoice' ? 'Post Sales Invoice' : 'Save'}
          </button>
          <span className="text-[13px] text-inkmuted">
            {kind === 'challan' ? (
              <>
                {lines.length ? (
                  <>
                    {qtyByUom.map(([uom, qty], i) => (
                      <span key={uom}>{i ? ' | ' : ''}Total {uom}: <span className="font-bold text-ink">{qtyText(qty)}</span></span>
                    ))}
                    {' | '}Total Lines: <span className="font-bold text-ink">{lines.length}</span>.
                  </>
                ) : 'No lines yet.'}
                {' '}Stock moves when the Sales Invoice is posted.
              </>
            ) : (
              <>
                {totals.totalQty ? qtyText(totals.totalQty) + ' qty, ' + lines.length + ' line(s).' : 'No lines yet.'}
                {' '}GST follows the invoice tax rules.
              </>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

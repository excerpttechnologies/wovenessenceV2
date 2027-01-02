'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import { useScope } from './ScopeContext';
import { BarcodeImageInput, BarcodeImageThumb, uploadBarcodeImage } from './BarcodeImagePicker';
import { FallbackImg } from './ProductImage';
import MultiSelect from './MultiSelect';
import { useOptions } from './useOptions';
import { computeFinalRate, derivePricing, num, round2 } from '@/lib/barcodePricing';

/* Barcode Report, opened for ONE barcode.

   The Master Stock Report links every barcode number here, so this is the
   "what happened to this piece" screen: the item it is, what it cost and
   sells for, where it came from, where it is now, and every movement it has
   been part of. The original card / band layout, headings, action buttons,
   image column and movement-table placement are preserved; the changes are
   in-place enhancements (compact spacing, diff-only editing, permissions,
   simplified movement columns with a detailed ledger toggle, audit history).

   The list form of the Barcode Report - many barcodes for one item code -
   stays where it was; this renders instead only when ?barcodeNo= is present.
   See app/admin/reports/barcode-report/page.jsx. */

const money = (v) => {
  if (v === null || v === undefined || String(v).trim() === '') return '-';
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(2) : '-';
};

/* Profit amounts use the app's INR convention (en-IN grouping, 2 decimals,
   "Rs." prefix); a negative value carries its sign before the prefix. */
const inr = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '-';
  const abs = Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < 0 ? `-Rs. ${abs}` : `Rs. ${abs}`;
};

/* Profit cell for one detailed movement row. Only realized sale / return
   movements carry a number; a missing purchase cost or selling value reads
   N/A so it is never mistaken for zero. */
function profitDisplay(m) {
  const status = String(m?.profitStatus || '');
  if (status === 'missing_cost' || status === 'missing_data') {
    return { text: 'N/A', className: 'text-[#8a5a00]' };
  }
  if (status === 'ok' && typeof m?.profit === 'number' && Number.isFinite(m.profit)) {
    const n = round2(m.profit);
    const className = n > 0 ? 'text-[#1e7a3b]' : n < 0 ? 'text-[#b42318]' : 'text-ink';
    return { text: inr(n), className };
  }
  return { text: '-', className: 'text-inkmuted' };
}
const text = (v) => (v === null || v === undefined || String(v).trim() === '' ? '-' : String(v));
const pct = (v) => {
  if (v === null || v === undefined || String(v).trim() === '') return '-';
  const n = Number(v);
  return Number.isFinite(n) ? round2(n) + ' %' : '-';
};
const pad2 = (n) => String(n).padStart(2, '0');
const valStr = (v) => (v === null || v === undefined ? '' : String(v));

/* ------------------------------- dates ------------------------------------ */

/* Every timestamp is shown in IST (Asia/Kolkata). The stored instant is never
   altered - only its presentation - so a date-only record stored at midnight
   UTC reads 05:30 AM IST and the API flags that in its warnings. */
function istDate(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric',
    }).format(d);
  } catch { return '-'; }
}
function istTime(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true,
    }).format(d).toUpperCase();
  } catch { return '-'; }
}
function istDateTime(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return `${istDate(d)} ${istTime(d)}`;
}

function istYmdOf(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d);
}

/* Always derive elapsed Age from GRC Date when present so age never freezes on
   a stale imported stockAge snapshot; fall back to stockAge only when date is missing. */
function displayAge(stockAge, dateValue) {
  const calculated = ageInDays(dateValue);
  if (calculated !== null) return calculated === 1 ? '1 DAY' : `${calculated} DAYS`;
  if (stockAge !== null && stockAge !== undefined && stockAge !== '') {
    const days = Number(stockAge);
    if (Number.isFinite(days)) return days === 1 ? '1 DAY' : `${days} DAYS`;
  }
  return '-';
}

/* Age in whole days from GRC/stock date to today (Asia/Kolkata, date-only). */
function ageInDays(dateValue) {
  const startYmd = istYmdOf(dateValue);
  const todayYmd = istYmdOf(new Date());
  if (!startYmd || !todayYmd) return null;
  const [sy, sm, sd] = startYmd.split('-').map(Number);
  const [ty, tm, td] = todayYmd.split('-').map(Number);
  const diffDays = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(sy, sm - 1, sd)) / 86400000);
  return Math.max(0, diffDays);
}

/* The value a <input type="datetime-local"> wants, in the operator's own clock. */
function dateTimeLocalValue(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
    + `T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

/* ------------------------------ small UI ---------------------------------- */

function statusTone(label) {
  const s = String(label || '').toUpperCase();
  if (s === 'IN STOCK') return 'border-[#bfe3c8] bg-[#e6f4ea] text-[#1e7a3b]';
  if (s === 'SOLD' || s === 'OUT OF STOCK' || s === 'RETURNED / VOID' || s === 'VOID') return 'border-[#f5c2c0] bg-[#fdecec] text-[#b42318]';
  if (s === 'IN TRANSIT' || s === 'RETURN IN TRANSIT') return 'border-[#f5d9a8] bg-[#fff4e5] text-[#8a5a00]';
  if (s === 'RECONCILIATION REQUIRED') return 'border-[#e7b7b3] bg-[#fdecec] text-[#8a1c14]';
  return 'border-line bg-[#eef1f6] text-[#536275]';
}

/* Barcode Status dropdown for the Details view. It lists every status the
   system actually supports (stored + calculated), keeps the current status
   selected, and disables transitions the backend will reject, showing the
   reason beside the disabled option. The menu is fixed-positioned so the
   card's rounded overflow container does not clip it. */
function StatusDropdown({ controls, statusText, disabled, busy, onPick }) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const canOpen = Boolean(controls) && Boolean(controls.canEdit) && !disabled && !busy;
  const hint = !controls?.canEdit
    ? (controls?.denyReason || 'You do not have permission to change barcode status.')
    : (disabled ? 'Finish the current edit before changing the barcode status.' : 'Change barcode status');

  useEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    const onDown = (event) => {
      if (btnRef.current?.contains(event.target)) return;
      if (menuRef.current?.contains(event.target)) return;
      close();
    };
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);

  useEffect(() => { if (!canOpen) setOpen(false); }, [canOpen]);

  function toggle() {
    if (!canOpen) return;
    if (open) { setOpen(false); return; }
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const width = 340;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      setMenuPos({
        top: rect.bottom + 4,
        left,
        width,
        maxHeight: Math.max(160, window.innerHeight - rect.bottom - 16),
      });
    }
    setOpen(true);
  }

  return (
    <span title={hint}>
      <button
        ref={btnRef}
        type="button"
        className={'inline-flex max-w-full items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f4f8f] '
          + statusTone(statusText) + (canOpen ? ' cursor-pointer hover:brightness-95' : ' cursor-not-allowed opacity-85')}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={'Barcode status: ' + statusText}
        disabled={!canOpen}
        onClick={toggle}
      >
        <span className="truncate">{statusText}</span>
        <span aria-hidden="true" className="text-[9px] leading-none">&#9662;</span>
      </button>
      {open && menuPos && controls && (
        <div
          ref={menuRef}
          role="listbox"
          aria-label="Barcode statuses"
          className="fixed z-[80] overflow-y-auto rounded-lg border border-line bg-white py-1 shadow-xl"
          style={{ top: menuPos.top, left: menuPos.left, width: menuPos.width, maxHeight: menuPos.maxHeight }}
        >
          {controls.options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.isCurrent}
              aria-disabled={option.disabled}
              disabled={option.disabled}
              title={option.reason || option.description}
              className={'block w-full px-3 py-1.5 text-left ' + (option.disabled ? 'cursor-not-allowed bg-[#fafbfc]' : 'cursor-pointer hover:bg-[#f4f7fb]')}
              onClick={() => { setOpen(false); onPick(option); }}
            >
              <span className="flex flex-wrap items-center gap-1.5">
                <span className={'inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ' + statusTone(option.label)}>
                  {option.label}
                </span>
                {option.isCurrent && (
                  <span className="rounded bg-[#eef1f6] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#536275]">Current</span>
                )}
                {option.derived && !option.isCurrent && (
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-inkmuted">System calculated</span>
                )}
              </span>
              {option.isCurrent ? (
                <span className="mt-0.5 block text-[10.5px] text-inkmuted">
                  {option.derived ? option.description : 'Currently selected status.'}
                </span>
              ) : option.disabled ? (
                <span className="mt-0.5 block text-[10.5px] text-[#8a5a00]">{option.reason}</span>
              ) : (
                <span className="mt-0.5 block text-[10.5px] text-inkmuted">{option.description}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

const MOVEMENT_LABELS = {
  POS_OUT: 'POS Sale',
  TRANSFER_OUT: 'Stock Sent',
  TRANSFER_IN: 'Stock Received',
  ADJUST_IN: 'Stock Adjustment',
  ADJUST_OUT: 'Stock Adjustment',
  ORIGIN_CORRECTION: 'Origin Correction',
  GRC_IN: 'Purchase Inward',
  GRC_VOID: 'Purchase Return',
  POS_RETURN_IN: 'POS Return',
  TRANSFER_RETURN_OUT: 'Stock Return Sent',
  TRANSFER_RETURN_IN: 'Stock Return Received',
  ECOM_OUT: 'E-commerce Sale / Transfer',
};

function movementLabel(m) {
  if (m?.typeLabel) return m.typeLabel;
  const raw = String(m?.message || m?.type || '');
  if (MOVEMENT_LABELS[raw]) return MOVEMENT_LABELS[raw];
  return raw ? raw.replace(/_/g, ' ') : 'Movement';
}

function movementRoute(m) {
  const from = String(m?.fromLocation || '').trim();
  const to = String(m?.toLocation || '').trim();
  if (from && to && from !== to) return `${from} \u2192 ${to}`;
  return text(from || to || m?.location);
}

const TRANSFER_PAIR = {
  TRANSFER_OUT: 'TRANSFER_IN',
  TRANSFER_RETURN_OUT: 'TRANSFER_RETURN_IN',
};

/* Collapse the Sent + Received legs of one stock transfer into a single row
   for the summary table. The detailed table still lists every ledger leg. */
function summarizeMovements(rows) {
  const out = [];
  const used = new Set();
  for (let i = 0; i < rows.length; i += 1) {
    if (used.has(i)) continue;
    const m = rows[i];
    const type = String(m.message || m.type || '');
    const pairType = TRANSFER_PAIR[type];
    if (pairType) {
      let j = -1;
      for (let k = i + 1; k < rows.length; k += 1) {
        if (used.has(k)) continue;
        const n = rows[k];
        if (String(n.message || n.type || '') !== pairType) continue;
        const refM = String(m.docNo || '');
        const refN = String(n.docNo || '');
        if (refM && refN && refM !== refN) continue;
        if (!refM) continue;
        j = k;
        break;
      }
      if (j !== -1) {
        const n = rows[j];
        used.add(i);
        used.add(j);
        out.push({
          ...m,
          _id: `${m._id}+${n._id}`,
          typeLabel: type === 'TRANSFER_OUT' ? 'Stock Transfer' : 'Stock Return',
          fromLocation: m.fromLocation || m.location || '',
          toLocation: n.toLocation || m.toLocation || n.fromLocation || '',
          receipts: n.receipts ?? null,
          issues: m.issues ?? null,
          balanceQty: n.balanceQty,
        });
        continue;
      }
    }
    used.add(i);
    out.push(m);
  }
  return out;
}

/* One labelled value. The label sits above its value so a long branch name
   does not push the column out of shape. `editing` is true only when this
   field is both being edited AND editable for the signed-in role. */
function Cell({ label, value, wide = false, editing = false, type = 'text', onChange, bold = false, suffix = '', step, selectOptions = null }) {
  return (
    <div className={'min-w-0 px-3 py-2.5 ' + (wide ? 'sm:col-span-2' : '')}>
      <div className="text-[11px] uppercase tracking-wide text-inkmuted">{label}</div>
      {editing && selectOptions ? (
        <div className="mt-1 flex items-center gap-1.5">
          <select
            aria-label={label}
            className="f-input !h-[28px] max-w-[110px]"
            value={value ?? ''}
            onChange={(event) => onChange(event.target.value)}
          >
            {selectOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      ) : editing ? (
        <div className="mt-1 flex items-center gap-1.5">
          <input
            aria-label={label}
            type={type}
            min={type === 'number' ? '0' : undefined}
            step={step !== undefined ? step : (type === 'number' ? 'any' : undefined)}
            className="f-input !h-[28px] w-full max-w-[180px]"
            value={value ?? ''}
            onChange={(event) => onChange(event.target.value)}
          />
          {suffix && <span className="text-[12px] font-semibold text-inkmuted">{suffix}</span>}
        </div>
      ) : (
        <div className={'mt-0.5 break-words text-[13.5px] text-ink' + (bold ? ' font-semibold' : '')}>{value}</div>
      )}
    </div>
  );
}

/* Dropdown cell that fetches options from API using useOptions */
function DropdownCell({ label, value, editing, optionsRef, selectedId, onChange, bold = false, params = null, emptyText = '', disabled = false }) {
  const { options, loading, error } = useOptions(optionsRef, '', Boolean(editing && !disabled), params);
  const shown = selectedId && value && value !== '-'
    && !options.some((opt) => String(opt.value) === String(selectedId))
    ? [{ value: selectedId, label: value }, ...options]
    : options;
  return (
    <div className="min-w-0 px-3 py-2.5">
      <div className="text-[11px] uppercase tracking-wide text-inkmuted">{label}</div>
      {editing ? (
        <>
          <MultiSelect
            aria-label={label}
            mode="single"
            options={shown}
            value={selectedId || ''}
            onChange={(nextValue) => {
              const picked = shown.find((opt) => String(opt.value) === String(nextValue)) || null;
              onChange(nextValue, picked);
            }}
            loading={loading}
            disabled={disabled}
            className="mt-1"
          />
          {!loading && !error && options.length === 0 && emptyText && (
            <div className="mt-1 text-xs text-inkmuted">{emptyText}</div>
          )}
          {!loading && error && <div className="mt-1 text-xs text-red-700" role="alert">{error}</div>}
        </>
      ) : (
        <div className={'mt-0.5 break-words text-[13.5px] text-ink' + (bold ? ' font-semibold' : '')}>{value}</div>
      )}
    </div>
  );
}

/* A band of the card: its name down the left, its values to the right. */
function Band({ title, children, last = false }) {
  return (
    <div className={'grid grid-cols-1 sm:grid-cols-[160px_1fr] ' + (last ? '' : 'border-b border-line')}>
      <div className="bg-[#f4f7fb] px-3 py-2.5 text-[12px] font-semibold uppercase tracking-wide text-inkmuted">
        {title}
      </div>
      <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-y-0">
        {children}
      </div>
    </div>
  );
}

function SupplierPicker({ business, displayName, selectedId, editing, onSelect }) {
  const [query, setQuery] = useState(displayName || '');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => { setQuery(displayName || ''); }, [displayName, editing]);

  useEffect(() => {
    if (!editing) { setRows([]); setLoading(false); setError(''); return undefined; }
    let off = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ search: query.trim(), perPage: '15' });
        if (business) params.set('business', business);
        const response = await fetch('/api/supplier?' + params, { cache: 'no-store' });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Could not load suppliers.');
        if (!off) setRows(result.rows || []);
      } catch (requestError) {
        if (!off) { setRows([]); setError(requestError.message || 'Could not load suppliers.'); }
      } finally {
        if (!off) setLoading(false);
      }
    }, 250);
    return () => { off = true; clearTimeout(timer); };
  }, [business, editing, query]);

  function choose(row) {
    const name = row.businessName || [row.firstName, row.lastName].filter(Boolean).join(' ');
    onSelect({
      id: String(row._id),
      displayName: name,
      code: row.contactId || '',
      gstin: row.gstNo || '',
      contact: row.billingMobile || '',
      email: row.billingEmail || '',
      address: [
        row.billingAddressLine1, row.billingAddressLine2, row.billingCity,
        row.billingState, row.billingZipCode,
      ].filter(Boolean).join(', '),
      state: row.billingState || '',
    });
    setQuery(name);
    setOpen(false);
  }

  return (
    <div className="min-w-0 px-3 py-2.5">
      <label htmlFor="barcode-supplier-picker" className="text-[11px] uppercase tracking-wide text-inkmuted">Supplier</label>
      {editing ? (
        <div className="relative mt-1">
          <input
            id="barcode-supplier-picker"
            aria-label="Supplier"
            aria-expanded={open}
            aria-controls="barcode-supplier-options"
            role="combobox"
            autoComplete="off"
            className="f-input !h-[28px] w-full"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              if (selectedId) onSelect(null);
            }}
          />
          {open && (
            <div id="barcode-supplier-options" role="listbox" className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded border border-line bg-white shadow-lg">
              {loading && <div className="px-3 py-2 text-sm text-inkmuted">Loading suppliers...</div>}
              {!loading && error && <div className="px-3 py-2 text-sm text-red-700" role="alert">{error}</div>}
              {!loading && !error && rows.length === 0 && <div className="px-3 py-2 text-sm text-inkmuted">No suppliers found.</div>}
              {!loading && !error && rows.map((row) => {
                const name = row.businessName || [row.firstName, row.lastName].filter(Boolean).join(' ');
                return (
                  <button
                    key={row._id}
                    type="button"
                    role="option"
                    aria-selected={String(row._id) === String(selectedId || '')}
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-[#f4f7fb]"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(row)}
                  >
                    {name || 'Unnamed supplier'}{row.contactId ? ` (${row.contactId})` : ''}
                  </button>
                );
              })}
            </div>
          )}
          {!selectedId && <div className="mt-1 text-xs text-red-700">Select a supplier from the results.</div>}
        </div>
      ) : (
        <div className="mt-0.5 break-words text-[13.5px] text-ink">{displayName || '-'}</div>
      )}
    </div>
  );
}

function supplierForEdit(detail) {
  if (!detail?.supplierId) return null;
  return {
    id: String(detail.supplierId),
    displayName: String(detail.supplierDisplayName ?? ''),
    code: String(detail.supplierCode ?? ''),
    gstin: String(detail.supplierGstin ?? ''),
    contact: String(detail.supplierContact ?? ''),
    email: String(detail.supplierEmail ?? ''),
    address: String(detail.supplierAddress ?? ''),
    state: String(detail.taxRegion ?? ''),
  };
}

/* ------------------------------ edit helpers ------------------------------ */

function buildForm(detail) {
  const ageParts = detail.stockAge !== null && detail.stockAge !== undefined && String(detail.stockAge).trim() !== ''
    ? String(detail.stockAge)
    : String(ageInDays(detail.grcDate) ?? '');
  return {
    itemName: valStr(detail.itemName),
    itemCode: valStr(detail.itemCode),
    barcodeNo: valStr(detail.barcodeNo),
    description: valStr(detail.description),
    printDescription: valStr(detail.printDescription),
    hsnId: valStr(detail.hsnId),
    hsn: valStr(detail.hsn),
    gstSlabId: valStr(detail.gstSlabId),
    gst: valStr(detail.gst),
    pma: valStr(detail.pma),
    designNo: valStr(detail.designNo),
    purchaseRate: valStr(detail.purchaseRate),
    discountType: detail.discountType === 'Flat' ? 'Flat' : '%',
    discount: valStr(detail.discount),
    finalRate: valStr(detail.finalRate),
    rsp: valStr(detail.rsp),
    offerPrice: valStr(detail.offerPrice),
    offerDiscountPct: valStr(detail.offerDiscountPct),
    wsp: valStr(detail.wsp),
    dp: valStr(detail.dp),
    markupRSP: valStr(detail.markupRSP),
    markupWSP: valStr(detail.markupWSP),
    markupDP: valStr(detail.markupDP),
    supplierId: valStr(detail.supplierId),
    taxRegion: valStr(detail.taxRegion),
    grcNo: valStr(detail.grcNo),
    grcDate: dateTimeLocalValue(detail.grcDate),
    age: ageParts,
    quantity: valStr(detail.availableQty ?? detail.quantity),
  };
}

function numSame(a, b) {
  const sa = String(a ?? '').trim();
  const sb = String(b ?? '').trim();
  if (sa === '' && sb === '') return true;
  if (sa === '' || sb === '') return false;
  const na = Number(sa);
  const nb = Number(sb);
  if (Number.isFinite(na) && Number.isFinite(nb)) return round2(na) === round2(nb);
  return sa === sb;
}

/* Only fields the operator may edit AND actually changed become part of the
   request, so a section the role cannot touch is never sent - the API checks
   each section by the presence of its keys. */
function computeChanges(form, initial, caps, detail) {
  const changes = [];
  const addText = (key, label, category, oldV, newV, critical = false) => {
    const a = String(oldV ?? '');
    const b = String(newV ?? '');
    if (a === b) return;
    changes.push({ key, label, category, oldText: a, newText: b, critical });
  };
  const addNum = (key, label, category, oldV, newV, critical = false) => {
    if (numSame(oldV, newV)) return;
    changes.push({ key, label, category, oldText: String(oldV ?? ''), newText: String(newV ?? ''), critical });
  };

  if (caps.canEditProduct) {
    addText('itemName', 'Product Name', 'product', initial.itemName, form.itemName.trim());
    addText('itemCode', 'Item Code', 'product', initial.itemCode, form.itemCode.trim());
    addText('description', 'Description', 'product', initial.description, form.description.trim());
    addText('printDescription', 'Print Description', 'product', initial.printDescription, form.printDescription.trim());
    addText('pma', 'PM / PMA', 'product', initial.pma, form.pma.trim());
    addText('designNo', 'Design Number', 'product', initial.designNo, form.designNo.trim());
    addText('hsnId', 'HSN', 'product', initial.hsnId, form.hsnId);
    addText('gstSlabId', 'GST Slab', 'product', initial.gstSlabId, form.gstSlabId);
    addNum('gst', 'GST %', 'product', initial.gst, form.gst);
    addText('age', 'Product Age (days)', 'additional', initial.age, form.age.trim());
  }
  if (caps.canEditPricing) {
    addNum('purchaseRate', 'Purchase Rate', 'pricing', initial.purchaseRate, form.purchaseRate, true);
    addText('discountType', 'Discount Type', 'pricing', initial.discountType, form.discountType, true);
    addNum('discount', 'Purchase Discount', 'pricing', initial.discount, form.discount, true);
    addNum('finalRate', 'Final Rate', 'pricing', initial.finalRate, form.finalRate, true);
    addNum('rsp', 'RSP', 'pricing', initial.rsp, form.rsp, true);
    addNum('offerPrice', 'Offer Price', 'pricing', initial.offerPrice, form.offerPrice, true);
    addNum('offerDiscountPct', 'Offer Discount %', 'pricing', initial.offerDiscountPct, form.offerDiscountPct, true);
    addNum('wsp', 'WSP', 'pricing', initial.wsp, form.wsp, true);
    addNum('dp', 'DP', 'pricing', initial.dp, form.dp, true);
    addNum('markupRSP', 'RSP Markup %', 'pricing', initial.markupRSP, form.markupRSP, true);
    addNum('markupWSP', 'WSP Markup %', 'pricing', initial.markupWSP, form.markupWSP, true);
    addNum('markupDP', 'DP Markup %', 'pricing', initial.markupDP, form.markupDP, true);
  }
  if (caps.canEditSupplier) {
    addText('supplierId', 'Supplier', 'supplier', initial.supplierId, form.supplierId);
    addText('taxRegion', 'Tax Region', 'supplier', initial.taxRegion, form.taxRegion.trim());
  }
  if (caps.canCorrectOrigin) {
    addText('barcodeNo', 'Barcode Number', 'barcode', initial.barcodeNo, form.barcodeNo.trim(), true);
    addText('grcNo', 'GRC Number', 'origin', initial.grcNo, form.grcNo.trim(), true);
    if (form.grcDate !== initial.grcDate) {
      const oldT = initial.grcDate ? new Date(initial.grcDate).getTime() : null;
      const newT = form.grcDate ? new Date(form.grcDate).getTime() : NaN;
      if (!(Number.isFinite(newT) && oldT !== null && Math.abs(newT - oldT) < 1000)) {
        changes.push({
          key: 'grcDate', label: 'GRC Date', category: 'origin',
          oldText: initial.grcDate ? istDateTime(initial.grcDate) : '',
          newText: Number.isFinite(newT) ? istDateTime(newT) : form.grcDate,
          critical: true,
        });
      }
    }
  }
  if (caps.canPerformStockCorrection && detail.status === 'IN_STOCK') {
    addNum('quantity', 'Current Available Quantity', 'stock', initial.quantity, form.quantity, true);
  }

  const payload = {};
  for (const c of changes) {
    if (c.key === 'hsnId') {
      payload.hsnId = form.hsnId;
    } else if (c.key === 'gstSlabId') {
      /* send only the slab id here - the API fills GST % from the tax master
         unless the operator also edited GST % (that key is added separately) */
      payload.gstSlabId = form.gstSlabId;
    } else if (c.key === 'grcDate') {
      payload.grcDate = new Date(form.grcDate).toISOString();
    } else if (c.key === 'age') {
      payload.age = form.age.trim();
    } else {
      const raw = form[c.key];
      payload[c.key] = typeof raw === 'string' ? raw.trim() : raw;
    }
  }
  return { changes, payload };
}

function validationMessage({ form, initial, changes, caps, detail, supplierPending, reason }) {
  if (supplierPending) return 'Select a supplier from the results before saving.';
  if (initial.supplierId && !form.supplierId) return 'Select a supplier from the results before saving.';
  if (!changes.length) return 'No changes to save.';
  const has = (key) => changes.some((c) => c.key === key);
  if (changes.some((c) => c.critical) && !reason.trim()) return 'Enter a reason for this correction.';
  if (caps.canEditProduct) {
    if (has('itemName') && !form.itemName.trim()) return 'Product Name cannot be empty.';
    if (has('itemCode') && !form.itemCode.trim()) return 'Item Code cannot be empty.';
    if (String(form.age).trim() !== '') {
      const ageN = Number(form.age);
      if (!Number.isInteger(ageN) || ageN < 0) return 'Age must be a whole number of days, 0 or more.';
      if (ageN > 36500) return 'Age must be 36500 days or fewer.';
    }
  }
  if (caps.canEditSupplier && form.taxRegion.trim().length > 120) return 'Tax Region must be 120 characters or fewer.';
  if (caps.canCorrectOrigin) {
    if (has('barcodeNo') && !form.barcodeNo.trim()) return 'Barcode number cannot be empty.';
    if (has('grcNo') && !form.grcNo.trim()) return 'Enter the GRC Number.';
    if (has('grcDate')) {
      if (!form.grcDate) return 'Enter the GRC Date.';
      const grcDate = new Date(form.grcDate);
      if (Number.isNaN(grcDate.getTime())) return 'Enter a valid GRC Date.';
      if (grcDate.getTime() > Date.now() + 24 * 60 * 60 * 1000) return 'The GRC Date cannot be in the future.';
    }
  }
  if (caps.canEditPricing) {
    const checks = [
      ['purchaseRate', 'Purchase Rate'], ['discount', 'Purchase Discount'], ['finalRate', 'Final Rate'],
      ['rsp', 'RSP'], ['offerPrice', 'Offer Price'], ['offerDiscountPct', 'Offer Discount %'],
      ['wsp', 'WSP'], ['dp', 'DP'],
    ];
    for (const [key, label] of checks) {
      const raw = String(form[key] ?? '').trim();
      if (raw === '') continue;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) return `${label} must be a valid non-negative number.`;
    }
  }
  if (caps.canPerformStockCorrection && detail.status === 'IN_STOCK') {
    const rawQty = String(form.quantity ?? '').trim();
    if (rawQty === '' || !Number.isFinite(Number(rawQty)) || Number(rawQty) < 0) {
      return 'Current Available Quantity must be a valid non-negative number.';
    }
  }
  return '';
}

function mergeLocal(detail, form, saved, supplier) {
  return {
    ...detail,
    companyId: String(saved.companyId),
    currentCompanyId: String(saved.companyId),
    companyName: saved.companyName || detail.companyName,
    currentCompanyName: saved.companyName || detail.currentCompanyName,
    locationId: saved.currentLocationId || detail.locationId,
    currentLocationId: saved.currentLocationId || detail.currentLocationId,
    currentLocation: saved.locationName || detail.currentLocation,
    grcDate: saved.grcDate || detail.grcDate,
    stockAge: saved.stockAge ?? detail.stockAge,
    serialNo: saved.serialNo ?? detail.serialNo,
    itemName: form.itemName, itemCode: form.itemCode, description: form.description,
    printDescription: form.printDescription, pma: form.pma, designNo: form.designNo,
    hsnId: form.hsnId, hsn: form.hsn,
    gstSlabId: form.gstSlabId, gst: form.gst,
    purchaseRate: form.purchaseRate, discountType: form.discountType, discount: form.discount,
    finalRate: form.finalRate, rsp: form.rsp, offerPrice: form.offerPrice,
    offerDiscountPct: form.offerDiscountPct, wsp: form.wsp, dp: form.dp,
    supplierId: form.supplierId, taxRegion: form.taxRegion,
    supplierDisplayName: supplier?.displayName ?? detail.supplierDisplayName,
    supplierCode: supplier?.code ?? detail.supplierCode,
    supplierGstin: supplier?.gstin ?? detail.supplierGstin,
    supplierContact: supplier?.contact ?? detail.supplierContact,
    supplierEmail: supplier?.email ?? detail.supplierEmail,
    supplierAddress: supplier?.address ?? detail.supplierAddress,
    barcodeNo: form.barcodeNo,
    grcNo: form.grcNo,
    quantity: form.quantity, availableQty: form.quantity,
  };
}

const NO_CAPS = {};

export default function BarcodeDetailView({ barcodeNo, onBack, onSearch }) {
  const { business } = useScope();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState(barcodeNo);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [editSupplier, setEditSupplier] = useState(null);
  const [editSupplierPending, setEditSupplierPending] = useState(false);
  const [editAgeTouched, setEditAgeTouched] = useState(false);
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [reloadCount, setReloadCount] = useState(0);
  const [showDetailed, setShowDetailed] = useState(false);
  const [modalImage, setModalImage] = useState({ open: false, src: '', alt: '' });
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState('');

  useEffect(() => {
    setSearchTerm(barcodeNo);
    setEditing(false);
    setForm(null);
    setConfirming(false);
    setEditSupplierPending(false);
    setSaveError('');
    setSaveSuccess('');
    setShowDetailed(false);
    setStatusTarget(null);
    setStatusReason('');
    setStatusError('');
    setStatusSaving(false);
  }, [barcodeNo]);

  useEffect(() => {
    if (!barcodeNo) return undefined;
    let off = false;
    setLoading(true);
    setError('');

    /* movements + audit are asked for together: the API decides which of the
       two the signed-in role may see (and masks the rest). */
    const qs = new URLSearchParams({ barcodeNo, business: business || '', include: 'movements,audit' });
    fetch('/api/reports/barcode-detail?' + qs, { cache: 'no-store' })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (off) return;
        if (!ok) { setError(d.error || 'Could not load that barcode.'); setData(null); return; }
        setData(d);
      })
      .catch(() => { if (!off) setError('Could not reach the server.'); })
      .finally(() => { if (!off) setLoading(false); });

    return () => { off = true; };
  }, [barcodeNo, business, reloadCount]);

  useEffect(() => {
    if (!modalImage.open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setModalImage((m) => ({ ...m, open: false }));
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalImage.open]);

  useEffect(() => {
    if (!statusTarget) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape' && !statusSaving) {
        event.preventDefault();
        setStatusTarget(null);
        setStatusError('');
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [statusTarget, statusSaving]);

  const initialForm = useMemo(() => buildForm(data?.detail || {}), [data?.detail]);
  const caps = data?.permissions || NO_CAPS;
  const { changes, payload } = useMemo(
    () => (editing && form ? computeChanges(form, initialForm, caps, data?.detail || {}) : { changes: [], payload: {} }),
    [editing, form, initialForm, caps, data?.detail],
  );
  const activeForm = editing && form ? form : initialForm;
  const derived = useMemo(() => derivePricing({
    purchaseRate: activeForm.purchaseRate,
    discountType: activeForm.discountType,
    purchaseDiscount: activeForm.discount,
    finalRate: activeForm.finalRate,
    rsp: activeForm.rsp,
    offerPrice: activeForm.offerPrice,
    offerDiscountPct: activeForm.offerDiscountPct,
    wsp: activeForm.wsp,
    dp: activeForm.dp,
    markupRSP: activeForm.markupRSP,
    markupWSP: activeForm.markupWSP,
    markupDP: activeForm.markupDP,
  }), [activeForm]);

  if (loading) return <div className="card"><div className="card-body">Loading barcode {barcodeNo}...</div></div>;
  if (error) {
    return (
      <div className="card">
        <div className="card-body">
          <div className="flash flash-err">{error}</div>
          <button type="button" className="btn mt-3" onClick={onBack}>
            <Icon name="back" size={14} /> Back to Barcode Report
          </button>
        </div>
      </div>
    );
  }

  const d = data?.detail || {};
  const f = activeForm;
  const supplierInfo = editing ? editSupplier : supplierForEdit(d);
  const movementsLoaded = Array.isArray(data?.movements);
  const rows = movementsLoaded ? data.movements : [];
  const canViewMovements = Boolean(caps.canViewDetailedMovements);
  const history = data?.history || null;
  const reconciliation = data?.reconciliation || null;
  const warnings = data?.warnings || [];
  const summaryRows = summarizeMovements(rows);
  const lastMovement = rows[rows.length - 1];
  const canViewProfit = Boolean(caps.canViewCost);
  const profitSummary = data?.profitSummary || null;
  const totalProfit = profitSummary ? round2(profitSummary.totalProfit) : null;
  const totalProfitTone = totalProfit === null ? ''
    : totalProfit > 0 ? 'text-[#1e7a3b]' : totalProfit < 0 ? 'text-[#b42318]' : '';
  const incompleteNote = profitSummary
    ? [
      profitSummary.missingCostCount ? `${profitSummary.missingCostCount} transaction(s) missing purchase cost` : '',
      profitSummary.missingPriceCount ? `${profitSummary.missingPriceCount} transaction(s) missing selling value` : '',
    ].filter(Boolean).join('; ')
    : '';
  const detailHeaders = ['Location', 'Doc Date', 'Doc No', 'Message', 'Stock Point',
    'Receipts', 'Issues', 'Balance Qty', ...(canViewProfit ? ['Profit'] : []), 'Final Price', 'Net Amount'];
  const totalReceipts = rows.reduce((total, row) => total + Number(row.receipts || 0), 0);
  const totalIssues = rows.reduce((total, row) => total + Number(row.issues || 0), 0);
  const statusText = d.statusLabel || d.status || '-';
  const statusControls = data?.statusControls || null;

  const pEd = editing && Boolean(caps.canEditProduct);
  const prEd = editing && Boolean(caps.canEditPricing);
  const sEd = editing && Boolean(caps.canEditSupplier);
  const oEd = editing && Boolean(caps.canCorrectOrigin);
  const stockEd = editing && Boolean(caps.canPerformStockCorrection) && d.status === 'IN_STOCK';
  const canEditDetails = Boolean(caps.canEditProduct || caps.canEditPricing || caps.canEditSupplier
    || caps.canCorrectOrigin || caps.canPerformStockCorrection);

  const openEnlarge = (src, alt) => setModalImage({ open: true, src, alt });

  function patch(partial) {
    setForm((cur) => ({ ...(cur || {}), ...partial }));
    setConfirming(false);
  }

  function setPricing(key, value) {
    setForm((cur) => {
      const base = cur || initialForm;
      const next = { ...base, [key]: value };
      if (key === 'purchaseRate' || key === 'discount' || key === 'discountType') {
        next.finalRate = num(next.purchaseRate) > 0
          ? String(computeFinalRate(next.purchaseRate, next.discount, next.discountType))
          : '';
      }
      if (key === 'rsp') {
        const rspN = num(value);
        if (rspN > 0 && String(next.offerDiscountPct).trim() !== '' && num(next.offerDiscountPct) > 0) {
          next.offerPrice = String(round2(rspN * (1 - num(next.offerDiscountPct) / 100)));
        } else if (rspN > 0 && String(next.offerPrice).trim() !== '' && num(next.offerPrice) > 0) {
          next.offerDiscountPct = String(round2(((rspN - num(next.offerPrice)) / rspN) * 100));
        }
      }
      /* Offer values derive from RSP / offer discount; RSP itself is never
         replaced by the Offer Price. */
      if (key === 'offerPrice') {
        const rspN = num(next.rsp);
        const offerN = num(value);
        next.offerDiscountPct = rspN > 0 && offerN > 0 ? String(round2(((rspN - offerN) / rspN) * 100)) : '';
      }
      if (key === 'offerDiscountPct') {
        const rspN = num(next.rsp);
        const pctN = num(value);
        next.offerPrice = rspN > 0 && pctN > 0 ? String(round2(rspN * (1 - pctN / 100))) : '';
      }
      return next;
    });
    setConfirming(false);
  }

  function startEditing() {
    setForm(buildForm(d));
    setEditSupplier(supplierForEdit(d));
    setEditSupplierPending(false);
    setEditAgeTouched(false);
    setReason('');
    setConfirming(false);
    setSaveError('');
    setSaveSuccess('');
    setEditing(true);
  }

  function cancelEditing() {
    setForm(null);
    setEditing(false);
    setConfirming(false);
    setEditSupplierPending(false);
    setSaveError('');
    setSaveSuccess('');
  }

  function handleSaveClick() {
    if (!form || saving) return;
    const message = validationMessage({
      form, initial: initialForm, changes, caps, detail: d,
      supplierPending: editSupplierPending, reason,
    });
    if (message) { setSaveError(message); return; }
    setSaveError('');
    if (changes.some((c) => c.critical)) { setConfirming(true); return; }
    doSave();
  }

  async function doSave() {
    if (!form || saving) return;
    const message = validationMessage({
      form, initial: initialForm, changes, caps, detail: d,
      supplierPending: editSupplierPending, reason,
    });
    if (message) { setSaveError(message); setConfirming(false); return; }
    setConfirming(false);
    setSaveError('');
    setSaveSuccess('');
    setSaving(true);
    try {
      const body = {
        unitId: d.unitId,
        business: d.businessId || business || '',
        ...(d.updatedAt ? { expectedUpdatedAt: d.updatedAt } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
        ...payload,
      };
      const response = await fetch('/api/reports/barcode-detail', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not save barcode details.');

      const saved = result.saved || {};
      const companyMoved = Boolean(saved.companyId) && String(saved.companyId) !== String(d.companyId || '');
      setEditing(false);
      setForm(null);
      if (companyMoved) {
        setData((cur) => (cur ? { ...cur, detail: mergeLocal(cur.detail, form, saved, editSupplier) } : cur));
        setSaveSuccess('Saved. This barcode now belongs to '
          + (saved.companyName || 'another company')
          + ' - choose that company in the top bar to carry on working on it.');
      } else {
        const count = Array.isArray(result.changed) ? result.changed.length : 0;
        setSaveSuccess(count > 0 ? `Saved ${count} change${count === 1 ? '' : 's'}.` : (result.message || 'Barcode details saved successfully.'));
        setReloadCount((countReload) => countReload + 1);
      }
    } catch (saveErr) {
      setSaveError(saveErr.message || 'Could not save barcode details.');
    } finally {
      setSaving(false);
    }
  }

  function openStatusChange(option) {
    if (!option || option.disabled || option.isCurrent) return;
    setStatusError('');
    setStatusReason('');
    setStatusTarget(option);
  }

  function closeStatusChange() {
    if (statusSaving) return;
    setStatusTarget(null);
    setStatusError('');
  }

  async function confirmStatusChange() {
    if (!statusTarget || statusSaving) return;
    const cleaned = statusReason.trim();
    if (!cleaned) {
      setStatusError('Enter a reason for changing the barcode status.');
      return;
    }
    setStatusSaving(true);
    setStatusError('');
    try {
      const body = {
        unitId: d.unitId,
        business: d.businessId || business || '',
        ...(d.updatedAt ? { expectedUpdatedAt: d.updatedAt } : {}),
        status: statusTarget.value,
        reason: cleaned,
      };
      const response = await fetch('/api/reports/barcode-detail', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'Could not update the barcode status.');
      setStatusTarget(null);
      setStatusReason('');
      setSaveError('');
      setSaveSuccess(result.message || 'Barcode status updated successfully.');
      setReloadCount((statusReload) => statusReload + 1);
    } catch (statusErr) {
      setStatusError(statusErr.message || 'Could not update the barcode status.');
    } finally {
      setStatusSaving(false);
    }
  }

  const criticalChanges = changes.filter((c) => c.critical);
  const showRecon = Boolean(reconciliation && (reconciliation.discrepancy || warnings.length > 0));

  return (
    <>
      <div className="card">
        <div className="card-head flex flex-wrap items-center justify-between gap-2">
          <span className="card-title"><Icon name="barcode" size={15} /> Details</span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <form
              className="flex items-center gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                const value = searchTerm.trim();
                if (value) onSearch?.(value);
              }}
            >
              <input
                aria-label="Barcode number"
                className="f-input !h-[30px] !w-[132px] text-[11px]"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
              <button type="submit" className="btn !h-[30px] !px-2.5">
                <Icon name="search" size={13} /> Search
              </button>
            </form>
            {editing ? (
              <>
                <button type="button" className="btn btn-primary !h-[30px] !px-2.5" onClick={handleSaveClick} disabled={saving}>
                  {saving ? <span className="spin" /> : <Icon name="save" size={13} />} Save
                </button>
                <button type="button" className="btn !h-[30px] !px-2.5" onClick={cancelEditing} disabled={saving}>
                  Cancel
                </button>
              </>
            ) : canEditDetails ? (
              <button type="button" className="btn !h-[30px] !px-2.5" onClick={startEditing}>
                <Icon name="pencil" size={13} /> Edit
              </button>
            ) : null}
            <button type="button" className="btn !h-[30px] !px-2.5" onClick={onBack}>
              <Icon name="back" size={13} /> Back
            </button>
          </div>
        </div>

        <div className="card-body">
          {saveError && <div className="flash flash-err" role="alert">{saveError}</div>}
          {saveSuccess && <div className="flash flash-ok" role="status">{saveSuccess}</div>}

          {editing && (
            <div className="mb-3 rounded border border-line bg-[#f7f9fc] px-3 py-2">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[240px] flex-1">
                  <label htmlFor="barcode-edit-reason" className="text-[11px] font-semibold uppercase tracking-wide text-inkmuted">
                    Reason for correction <span className="font-normal normal-case tracking-normal">(required for pricing, stock, origin or barcode changes)</span>
                  </label>
                  <input
                    id="barcode-edit-reason"
                    className="f-input !h-[30px] mt-1 w-full max-w-[560px]"
                    value={reason}
                    onChange={(event) => { setReason(event.target.value); setConfirming(false); }}
                    placeholder="e.g. Correcting supplier invoice price"
                    disabled={saving}
                  />
                </div>
                <div className="text-[12px] text-inkmuted">
                  {changes.length > 0
                    ? <><span className="font-semibold text-ink">{changes.length}</span> change(s) pending</>
                    : 'No changes yet'}
                </div>
              </div>
            </div>
          )}

          {editing && confirming && (
            <div className="mb-3 rounded border border-[#f5d9a8] bg-[#fff8e6] px-3 py-2 text-[12.5px] text-[#8a5a00]">
              <div className="font-semibold">Confirm correction to {criticalChanges.map((c) => c.label).join(', ')}</div>
              <ul className="mt-1 list-disc pl-5">
                {criticalChanges.map((c) => (
                  <li key={c.key}><span className="font-semibold">{c.label}:</span> {text(c.oldText)} &rarr; {text(c.newText)}</li>
                ))}
              </ul>
              <div className="mt-2 flex gap-2">
                <button type="button" className="btn btn-primary !h-[28px] !px-2.5" onClick={doSave} disabled={saving}>
                  {saving ? <span className="spin" /> : <Icon name="check" size={13} />} Confirm &amp; Save
                </button>
                <button type="button" className="btn !h-[28px] !px-2.5" onClick={() => setConfirming(false)} disabled={saving}>
                  Go Back
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-4 lg:flex-row">
            <div className="min-w-0 flex-1 overflow-hidden rounded border border-line">
              <Band title="Item Info">
                <Cell
                  label="Product Name"
                  value={pEd ? f.itemName : text(d.itemName)}
                  editing={pEd}
                  type="text"
                  onChange={(v) => patch({ itemName: v })}
                />
                <Cell
                  label="Item Code"
                  value={pEd ? f.itemCode : text(d.itemCode)}
                  editing={pEd}
                  type="text"
                  onChange={(v) => patch({ itemCode: v })}
                />
                <Cell
                  label="Barcode Number"
                  value={oEd ? f.barcodeNo : text(d.barcodeNo)}
                  editing={oEd}
                  type="text"
                  onChange={(v) => patch({ barcodeNo: v })}
                />
                <Cell label="Group" value={text(d.group)} />
                <DropdownCell
                  label="HSN"
                  value={text(d.hsn)}
                  editing={pEd}
                  optionsRef="hsn"
                  selectedId={f.hsnId}
                  onChange={(v) => patch({ hsnId: v || '' })}
                />
                <DropdownCell
                  label="GST Slab"
                  value={text(d.gstSlab)}
                  editing={pEd}
                  optionsRef="tax"
                  selectedId={f.gstSlabId}
                  onChange={(v, picked) => {
                    const next = { gstSlabId: v || '' };
                    /* mirror the slab's rate on screen so GST % follows the
                       chosen master; the API also fills it from the tax
                       master when GST % itself was not sent */
                    if (v) {
                      const match = String(picked?.label || picked?.name || '').match(/[\d.]+/);
                      if (match) next.gst = String(Number(match[0]));
                    }
                    patch(next);
                  }}
                />
                <Cell
                  label="GST %"
                  value={pEd ? f.gst : text(d.gst)}
                  editing={pEd}
                  type="number"
                  onChange={(v) => patch({ gst: v })}
                />
                <Cell
                  label="Description"
                  value={pEd ? f.description : text(d.description)}
                  editing={pEd}
                  type="text"
                  onChange={(v) => patch({ description: v })}
                />
                <Cell
                  label="Print Description"
                  value={pEd ? f.printDescription : text(d.printDescription)}
                  editing={pEd}
                  type="text"
                  onChange={(v) => patch({ printDescription: v })}
                />
                <div className="min-w-0 px-3 py-2.5">
                  <div className="text-[11px] uppercase tracking-wide text-inkmuted">Status</div>
                  <div className="mt-0.5">
                    {statusControls?.canEdit ? (
                      <>
                        <StatusDropdown
                          key={d.unitId + '|' + (statusControls.selectedValue || '')}
                          controls={statusControls}
                          statusText={statusText}
                          disabled={false}
                          busy={statusSaving}
                          onPick={openStatusChange}
                        />
                        {editing && (
                          <div className="mt-0.5 text-[10.5px] text-inkmuted">
                            Status changes save separately with a mandatory reason.
                          </div>
                        )}
                      </>
                    ) : (
                      <span className={'inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ' + statusTone(statusText)}>
                        {statusText}
                      </span>
                    )}
                  </div>
                </div>
                <Cell label="Original Generated Qty" value={text(d.originalQty)} />
                <Cell
                  label="Current Available Qty"
                  value={stockEd ? f.quantity : text(d.availableQty)}
                  editing={stockEd}
                  type="number"
                  step="any"
                  onChange={(v) => patch({ quantity: v })}
                />
              </Band>

              <Band title="Other Info">
                <Cell
                  label="PM / PMA"
                  value={pEd ? f.pma : text(d.pma)}
                  editing={pEd}
                  type="text"
                  onChange={(v) => patch({ pma: v })}
                />
              </Band>

              <Band title="Price Info">
                <Cell
                  label="Purchase Rate"
                  value={prEd ? f.purchaseRate : money(d.purchaseRate)}
                  editing={prEd}
                  type="number"
                  onChange={(v) => setPricing('purchaseRate', v)}
                />
                <Cell
                  label="Purchase Discount"
                  value={prEd ? f.discount : money(d.discount)}
                  editing={prEd}
                  type="number"
                  onChange={(v) => setPricing('discount', v)}
                />
                {prEd ? (
                  <Cell
                    label="Discount Type"
                    value={f.discountType}
                    editing={prEd}
                    selectOptions={[{ value: '%', label: '%' }, { value: 'Flat', label: 'Flat' }]}
                    onChange={(v) => setPricing('discountType', v)}
                  />
                ) : null}
                <Cell
                  label="Final Rate"
                  value={prEd ? f.finalRate : money(d.finalRate)}
                  editing={prEd}
                  type="number"
                  onChange={(v) => setPricing('finalRate', v)}
                />
                <Cell
                  label="RSP"
                  value={prEd ? f.rsp : money(d.rsp)}
                  editing={prEd}
                  type="number"
                  onChange={(v) => setPricing('rsp', v)}
                />
                <Cell
                  label="Offer Price"
                  value={prEd ? f.offerPrice : money(d.offerPrice)}
                  editing={prEd}
                  type="number"
                  onChange={(v) => setPricing('offerPrice', v)}
                />
                <Cell
                  label="Offer Discount %"
                  value={prEd ? f.offerDiscountPct : pct(d.offerDiscountPct)}
                  editing={prEd}
                  type="number"
                  onChange={(v) => setPricing('offerDiscountPct', v)}
                />
                <Cell
                  label="Offer Discount Amount"
                  value={money(prEd ? derived.offerDiscountAmount : d.offerDiscountAmount)}
                />
                <Cell
                  label="WSP"
                  value={prEd ? f.wsp : money(d.wsp)}
                  editing={prEd}
                  type="number"
                  onChange={(v) => setPricing('wsp', v)}
                />
                <Cell
                  label="DP"
                  value={prEd ? f.dp : money(d.dp)}
                  editing={prEd}
                  type="number"
                  onChange={(v) => setPricing('dp', v)}
                />
              </Band>

              <Band title="Design Info">
                <Cell
                  label="Design Number"
                  value={pEd ? f.designNo : (text(d.designNo) !== '-' ? text(d.designNo) : text(d.description))}
                  editing={pEd}
                  type="text"
                  onChange={(v) => patch({ designNo: v })}
                />
              </Band>

              <Band title="Supplier Details" last>
                <SupplierPicker
                  business={business}
                  displayName={editing ? (supplierInfo?.displayName || '') : (d.supplierDisplayName || d.supplierName || '')}
                  selectedId={editing ? (f.supplierId || '') : String(d.supplierId || '')}
                  editing={sEd}
                  onSelect={(supplier) => {
                    setEditSupplier(supplier);
                    patch({ supplierId: supplier?.id || '', taxRegion: supplier?.state || '' });
                    setEditSupplierPending(!supplier);
                  }}
                />
                <Cell label="Supplier Code" value={text(supplierInfo?.code)} />
                <Cell label="GSTIN" value={text(supplierInfo?.gstin)} />
                <Cell label="Contact" value={text(supplierInfo?.contact)} />
                <Cell label="Email" value={text(supplierInfo?.email)} />
                <Cell label="Address" value={text(supplierInfo?.address)} wide />
                <Cell
                  label="Tax Region"
                  value={sEd ? f.taxRegion : text(d.taxRegion)}
                  editing={sEd}
                  type="text"
                  onChange={(v) => patch({ taxRegion: v })}
                />

                <Cell
                  label="GRC Number"
                  value={oEd ? f.grcNo : text(d.grcNo)}
                  editing={oEd}
                  type="text"
                  bold
                  onChange={(v) => patch({ grcNo: v })}
                />
                <Cell
                  label="GRC Date"
                  value={oEd ? f.grcDate : istDateTime(d.grcDate)}
                  editing={oEd}
                  type="datetime-local"
                  bold
                  onChange={(value) => {
                    setForm((cur) => {
                      const base = cur || initialForm;
                      return {
                        ...base,
                        grcDate: value,
                        ...(!editAgeTouched ? { age: String(ageInDays(value) ?? '') } : {}),
                      };
                    });
                    setConfirming(false);
                  }}
                />
                <Cell
                  label="Age"
                  value={pEd ? f.age : displayAge(d.stockAge, d.grcDate)}
                  editing={pEd}
                  type="number"
                  step="1"
                  suffix="DAYS"
                  bold
                  onChange={(value) => {
                    patch({ age: value });
                    setEditAgeTouched(true);
                  }}
                />
              </Band>
            </div>

            {/* THE BARCODE IMAGE - this barcode's own picture, kept on it; the
                item's (Item Master) is apart from it, below */}
            <div className="w-full shrink-0 lg:w-[260px]">
              <BarcodeImagePanel
                detail={d}
                business={business}
                canEdit={Boolean(caps.canEditImage)}
                onEnlarge={openEnlarge}
                onSaved={(image) => setData((cur) => (cur ? { ...cur, detail: { ...cur.detail, ...image } } : cur))}
              />
              {d.itemImageUrl && (
                <div className="mt-3">
                  <BarcodeImageThumb
                    label="Item image (Item Master)"
                    src={d.itemImageUrl}
                    alt={`Item image of ${text(d.itemName)}`}
                    height={120}
                    emptyText="No item image."
                    onClick={() => openEnlarge(d.itemImageUrl, `Item image of ${text(d.itemName)}`)}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="card mt-4">
        <div className="card-body">
          {showRecon && (
            <div className={'mb-2 rounded border px-3 py-2 text-[12px] ' + (reconciliation.discrepancy ? 'border-[#e7b7b3] bg-[#fdf3f2] text-[#8a1c14]' : 'border-[#f5d9a8] bg-[#fff8e6] text-[#8a5a00]')}>
              <div className="font-semibold">
                {reconciliation.discrepancy ? 'Stock reconciliation required' : 'Ledger notes'}
              </div>
              <div className="mt-0.5">
                Stored status: {text(reconciliation.storedStatus)} &middot; Status shown: {text(reconciliation.statusLabel)} &middot;
                Available qty: {text(reconciliation.availableQty)} &middot; Ledger balance: {text(reconciliation.ledgerBalance)}
                (receipts {text(reconciliation.receipts)}, issues {text(reconciliation.issues)}) &middot;
                Original generated qty: {text(reconciliation.originalQty)}
              </div>
              {warnings.length > 0 && (
                <ul className="mt-1 list-disc pl-5">
                  {warnings.map((w) => <li key={w.code}>{w.message}</li>)}
                </ul>
              )}
            </div>
          )}

          {canViewMovements ? (
            <div className="mb-1 flex justify-end">
              <button
                type="button"
                className="text-[12px] font-semibold text-brand hover:underline"
                aria-expanded={showDetailed}
                onClick={() => setShowDetailed((v) => !v)}
              >
                {showDetailed ? 'Hide Detailed Movements' : 'View Detailed Movements'}
              </button>
            </div>
          ) : null}

          {!showDetailed ? (
            <div className="overflow-x-auto">
              <table className="dt">
                <thead>
                  <tr>
                    {['Date', 'Transaction', 'Location / From \u2192 To', 'Document Number', 'Inward Qty', 'Outward Qty', 'Balance Qty']
                      .map((h) => <th key={h} className="!bg-[#edf4f1] !text-[#536275]">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {summaryRows.length === 0
                    ? (
                      <tr>
                        <td colSpan="7" className="dt-empty">
                          {canViewMovements ? 'No movements recorded for this barcode.' : 'Detailed stock movements are not available for your role.'}
                        </td>
                      </tr>
                    )
                    : summaryRows.map((m) => (
                      <tr key={m._id}>
                        <td className="whitespace-nowrap">{istDateTime(m.docDate)}</td>
                        <td title={m.message || ''}>{text(movementLabel(m))}</td>
                        <td>{movementRoute(m)}</td>
                        <td>{text(m.docNo)}</td>
                        <td>{m.receipts ?? '-'}</td>
                        <td>{m.issues ?? '-'}</td>
                        <td>{m.balanceQty}</td>
                      </tr>
                    ))}
                </tbody>
                {rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-[#eef1f6] font-bold">
                      <td colSpan={4} className="text-right">TOTAL</td>
                      <td>{text(totalReceipts)}</td>
                      <td>{text(totalIssues)}</td>
                      <td>{text(lastMovement.balanceQty)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="dt">
                <thead>
                  <tr>
                    {detailHeaders.map((h) => (
                      <th key={h} className={'!bg-[#edf4f1] !text-[#536275]' + (h === 'Profit' ? ' !text-right' : '')}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0
                    ? <tr><td colSpan={detailHeaders.length} className="dt-empty">No movements recorded for this barcode.</td></tr>
                    : rows.map((m) => {
                      const pf = profitDisplay(m);
                      return (
                        <tr key={m._id}>
                          <td>{text(m.location)}</td>
                          <td className="whitespace-nowrap">{istDateTime(m.docDate)}</td>
                          <td>{text(m.docNo)}</td>
                          <td title={m.message || ''}>{text(movementLabel(m))}</td>
                          <td>{text(m.stockPoint)}</td>
                          <td>{m.receipts ?? '-'}</td>
                          <td>{m.issues ?? '-'}</td>
                          <td>{m.balanceQty}</td>
                          {canViewProfit && <td className={'whitespace-nowrap text-right ' + pf.className}>{pf.text}</td>}
                          <td>{money(m.finalPrice)}</td>
                          <td>{money(m.netAmount)}</td>
                        </tr>
                      );
                    })}
                </tbody>
                {rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-[#eef1f6] font-bold">
                      <td colSpan={5} className="text-right">TOTAL</td>
                      <td>{text(totalReceipts)}</td>
                      <td>{text(totalIssues)}</td>
                      <td>{text(lastMovement.balanceQty)}</td>
                      {canViewProfit && (
                        <td className="whitespace-nowrap text-right" title={incompleteNote || undefined}>
                          {profitSummary ? (
                            <>
                              <span className={totalProfitTone}>{inr(totalProfit)}</span>
                              {profitSummary.incomplete && (
                                <span className="ml-1 text-[11px] text-[#8a5a00]">Incomplete</span>
                              )}
                            </>
                          ) : '-'}
                        </td>
                      )}
                      <td />
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}

          {rows.length > 0 && (
            <table className="dt mt-2">
              <thead>
                <tr>
                  <th className="!bg-[#747e86] !text-white">Location</th>
                  <th className="!bg-[#747e86] !text-white">Stock Point</th>
                  <th className="!bg-[#747e86] !text-white">Qty</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{text(d.currentLocation)}</td>
                  <td>{text(lastMovement.stockPoint)}</td>
                  <td>{text(lastMovement ? lastMovement.balanceQty : d.availableQty)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>

      {caps.canViewAuditHistory && (
        <div className="card mt-4">
          <div className="card-head">
            <span className="card-title"><Icon name="file" size={15} /> Modification History</span>
          </div>
          <div className="card-body">
            <div className="overflow-x-auto">
              <table className="dt">
                <thead>
                  <tr>
                    {['Modified Field', 'Previous Value', 'New Value', 'Modified By', 'Modified Date/Time', 'Business', 'Location', 'Reason']
                      .map((h) => <th key={h} className="!bg-[#edf4f1] !text-[#536275]">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {!(data?.audit || []).length
                    ? <tr><td colSpan="8" className="dt-empty">No modifications recorded for this barcode.</td></tr>
                    : data.audit.map((a) => (
                      <tr key={a._id}>
                        <td>{text(a.fieldLabel)}</td>
                        <td>{text(a.oldValue)}</td>
                        <td>{text(a.newValue)}</td>
                        <td>{text(a.changedBy)}</td>
                        <td className="whitespace-nowrap">{istDateTime(a.changedAt)}</td>
                        <td>{text(a.business)}</td>
                        <td>{text(a.location)}</td>
                        <td>{text(a.reason)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {history && <SourceHistory history={history} />}

      {modalImage.open && modalImage.src && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-label="Expanded image"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setModalImage((m) => ({ ...m, open: false })); }}
        >
          <div className="relative flex max-h-[calc(100vh-2rem)] max-w-[calc(100vw-2rem)] items-center justify-center">
            <button
              type="button"
              onClick={() => setModalImage((m) => ({ ...m, open: false }))}
              aria-label="Close"
              className="absolute -top-8 right-0 rounded bg-white/10 px-2 py-1 text-2xl leading-none text-white hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              &times;
            </button>
            <FallbackImg
              src={modalImage.src}
              alt={modalImage.alt}
              className="max-h-[calc(100vh-2rem)] max-w-[calc(100vw-2rem)] object-contain"
            />
          </div>
        </div>
      )}
      {statusTarget && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Change Barcode Status"
          onMouseDown={(event) => { if (event.target === event.currentTarget) closeStatusChange(); }}
        >
          <div className="w-full max-w-[460px] rounded-lg bg-white shadow-xl">
            <div className="border-b border-line px-5 py-3 text-[15px] font-bold uppercase tracking-wide">Change Barcode Status</div>
            <div className="space-y-3 p-5 text-[13px]">
              <div className="flex items-center gap-2">
                <span className="w-[112px] shrink-0 text-inkmuted">Barcode:</span>
                <span className="font-mono font-semibold">{text(d.barcodeNo)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-[112px] shrink-0 text-inkmuted">Current Status:</span>
                <span className={'inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ' + statusTone(statusText)}>
                  {statusText}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-[112px] shrink-0 text-inkmuted">New Status:</span>
                <span className={'inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ' + statusTone(statusTarget.label)}>
                  {statusTarget.label}
                </span>
              </div>
              <div>
                <label htmlFor="barcode-status-reason" className="text-[11px] font-semibold uppercase tracking-wide text-inkmuted">
                  Reason for Change <span className="text-[#b42318]">*</span>
                </label>
                <textarea
                  id="barcode-status-reason"
                  className="f-input mt-1 min-h-[70px] w-full"
                  value={statusReason}
                  onChange={(event) => { setStatusReason(event.target.value); setStatusError(''); }}
                  placeholder="Explain why the barcode status is being changed"
                  required
                  disabled={statusSaving}
                  autoFocus
                />
              </div>
              <p className="text-[12.5px] text-ink">Are you sure you want to update this barcode status?</p>
              {statusError && <div className="flash flash-err text-[12.5px]" role="alert">{statusError}</div>}
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
              <button type="button" className="btn" onClick={closeStatusChange} disabled={statusSaving}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={confirmStatusChange} disabled={statusSaving}>
                {statusSaving ? <span className="spin" /> : <Icon name="check" size={14} />} Confirm &amp; Update
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* BARCODE IMAGE - the picture of this barcode, kept on it
   (barcodeLabel.imageUrl; lib/barcodeImage.js). Shown from the URL it is
   saved under - never a local file - and never as a broken image. A new
   picture (upload, paste or drag & drop) waits as "Pending upload" until
   Save; over a saved one it asks Keep Existing / Replace Image first; Remove
   asks too. Only then is anything uploaded (POST /api/upload) and saved
   (/api/barcode-image), and only while the barcode still holds the image this
   screen showed. `onSaved({ barcodeImageUrl, barcodeImageStored })`. */
function BarcodeImagePanel({ detail, business, onSaved, canEdit = false, onEnlarge = null }) {
  const saved = String(detail.barcodeImageStored || '').trim() !== '';
  const [pending, setPending] = useState(null);     // { file, url, name }
  const [picking, setPicking] = useState(false);    // the input open (Upload / Replace)
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  /* a different barcode opened: nothing of the last one's picture stays */
  useEffect(() => {
    setPending((p) => { if (p) URL.revokeObjectURL(p.url); return null; });
    setPicking(false); setConfirmRemove(false); setError(''); setStatus('');
  }, [detail.unitId]);

  const enlarge = (src, alt) => { if (src && onEnlarge) onEnlarge(src, alt); };

  const pick = (file) => {
    setPending((p) => { if (p) URL.revokeObjectURL(p.url); return { file, url: URL.createObjectURL(file), name: file.name || 'barcode-image' }; });
    setPicking(false); setError(''); setStatus('');
  };
  const discard = () => { setPending((p) => { if (p) URL.revokeObjectURL(p.url); return null; }); setError(''); };

  async function send(method, payload) {
    const r = await fetch('/api/barcode-image', {
      method, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unitId: detail.unitId, business: business || '', seen: detail.barcodeImageStored ?? '', ...payload }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'The server could not do that.');
    return d;
  }

  async function save() {
    if (!pending) return;
    setBusy(true); setError(''); setStatus('');
    try {
      const up = await uploadBarcodeImage(pending.file);
      const d = await send('POST', { url: up.url, name: pending.name });
      onSaved?.({ barcodeImageUrl: d.barcodeImageUrl, barcodeImageStored: d.barcodeImageStored });
      discard();
      setStatus('Saved');
    } catch (e) {
      setError(e.message || 'Barcode image upload failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true); setError(''); setStatus('');
    try {
      const d = await send('DELETE', {});
      onSaved?.({ barcodeImageUrl: d.barcodeImageUrl, barcodeImageStored: d.barcodeImageStored });
      setConfirmRemove(false);
      setStatus('Barcode image removed.');
    } catch (e) {
      setError(e.message || 'Could not remove the barcode image.');
      setConfirmRemove(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overflow-hidden rounded border border-line" aria-label="Barcode image">
      <div className="flex items-center justify-between bg-[#f4f7fb] px-3 py-2.5">
        <span className="text-[12px] font-semibold uppercase tracking-wide text-inkmuted">Barcode Image</span>
        {!canEdit ? <span className="text-[10.5px] font-semibold uppercase tracking-wide text-inkmuted">Read only</span> : null}
      </div>
      <div className="space-y-2 p-3">
        {pending && saved ? (
          <>
            <div className="text-[12px] font-bold uppercase tracking-wide text-[#8a5a00]">Existing barcode image found</div>
            <div className="grid grid-cols-2 gap-2">
              <BarcodeImageThumb label="Existing image" src={detail.barcodeImageUrl} alt={`Existing barcode image of ${detail.barcodeNo}`} height={110} onClick={() => enlarge(detail.barcodeImageUrl, `Existing barcode image of ${detail.barcodeNo}`)} />
              <BarcodeImageThumb label="New image" src={pending.url} alt={`New barcode image of ${detail.barcodeNo}`} height={110} />
            </div>
            <div className="text-[12.5px] text-ink">Do you want to replace the existing barcode image?</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn" onClick={discard} disabled={busy}>Keep Existing</button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
                {busy ? <span className="spin" /> : null} Replace Image
              </button>
            </div>
          </>
        ) : pending ? (
          <>
            <BarcodeImageThumb label="Selected image" src={pending.url} alt={`New barcode image of ${detail.barcodeNo}`} height={170} />
            <div className="text-[12px] text-inkmuted">Status: Pending upload</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
                {busy ? <span className="spin" /> : <Icon name="check" size={14} />} Save Image
              </button>
              <button type="button" className="btn" onClick={discard} disabled={busy}>Cancel</button>
            </div>
          </>
        ) : (
          <>
            <BarcodeImageThumb
              src={detail.barcodeImageUrl}
              fallbackSrc={detail.itemImageUrl}
              alt={`Barcode image of ${detail.barcodeNo}`}
              height={170}
              onClick={detail.barcodeImageUrl || detail.itemImageUrl ? () => enlarge(
                detail.barcodeImageUrl || detail.itemImageUrl,
                `Barcode image of ${detail.barcodeNo}`,
              ) : null}
            />
            {status && <div className={'text-[12px] font-semibold ' + (status === 'Saved' || status === 'Barcode image removed.' ? 'text-okgreen' : 'text-inkmuted')} role="status">{status}</div>}
            {canEdit ? (
              saved ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn" onClick={() => { setPicking(true); setError(''); }} disabled={busy}>
                    <Icon name="upload" size={14} /> Replace Image
                  </button>
                  <button type="button" className="btn" onClick={() => setConfirmRemove(true)} disabled={busy}>
                    <Icon name="trash" size={14} /> Remove Image
                  </button>
                </div>
              ) : (
                <>
                  {!picking && (
                    <button type="button" className="btn" onClick={() => { setPicking(true); setError(''); }} disabled={busy}>
                      <Icon name="upload" size={14} /> Upload Barcode Image
                    </button>
                  )}
                  {picking && (
                    <>
                      <BarcodeImageInput onPicked={pick} disabled={busy} />
                      <button type="button" className="btn h-8" onClick={() => setPicking(false)} disabled={busy}>Cancel</button>
                    </>
                  )}
                </>
              )
            ) : (
              <div className="text-[12px] text-inkmuted">You do not have permission to change the barcode image.</div>
            )}
          </>
        )}
        {error && <div className="flash flash-err text-[12.5px]" role="alert">{error}</div>}
      </div>

      {confirmRemove && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-label="Remove barcode image?">
          <div className="w-full max-w-[440px] rounded-lg bg-white shadow-xl">
            <div className="border-b border-line px-5 py-3 text-[15px] font-bold uppercase tracking-wide">Remove barcode image?</div>
            <div className="space-y-2 p-5 text-[13px]">
              <p>This will remove the barcode image associated with this barcode (<span className="font-mono">{detail.barcodeNo}</span>).</p>
              <div className="w-[160px]"><BarcodeImageThumb src={detail.barcodeImageUrl} alt={`Barcode image of ${detail.barcodeNo}`} height={100} onClick={() => enlarge(detail.barcodeImageUrl, `Barcode image of ${detail.barcodeNo}`)} /></div>
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
              <button type="button" className="btn" onClick={() => setConfirmRemove(false)} disabled={busy}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={remove} disabled={busy}>
                {busy ? <span className="spin" /> : <Icon name="trash" size={14} />} Remove Image
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* A unit imported from the other ERP's Barcode Report (Barcode Report ->
   Import): that ERP's own movement list, its totals and its stock by
   location, as its Details page showed them. History only - this ERP's
   ledger is the table above. */
function SourceHistory({ history }) {
  const moves = history.movements || [];
  const totals = history.totals || {};
  const shown = totals.printed && Object.keys(totals.printed).length ? totals.printed : totals.computed || {};
  return (
    <div className="card mt-4">
      <div className="card-head">
        <span className="card-title"><Icon name="file" size={15} /> Movements on erp.orbiteerp.com</span>
      </div>
      <div className="card-body">
        <div className="overflow-x-auto">
          <table className="dt">
            <thead>
              <tr>
                {['Location', 'Doc Date', 'Type', 'Doc No', 'Supplier/Cust/Location', 'Particulars', 'Stock Point',
                  'Receipts', 'Issues', 'Balance', 'Qty', 'Final Price', 'Net Amt'].map((h) => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {moves.length === 0
                ? <tr><td colSpan="13" className="dt-empty">No movements were imported for this barcode.</td></tr>
                : moves.map((m) => (
                  <tr key={m.key}>
                    <td>{text(m.location)}</td>
                    <td>{istDateTime(m.docDate)}</td>
                    <td>{text(m.docType)}</td>
                    <td>{text(m.docNo)}</td>
                    <td>{text(m.party)}</td>
                    <td>{text(m.particulars)}</td>
                    <td>{text(m.stockPoint)}</td>
                    <td>{m.receipts}</td>
                    <td>{m.issues}</td>
                    <td>{m.balance}</td>
                    <td>{m.qty}</td>
                    <td>{money(m.finalPrice)}</td>
                    <td>{money(m.netAmount)}</td>
                  </tr>
                ))}
            </tbody>
            {moves.length > 0 && (
              <tfoot>
                <tr className="font-semibold">
                  <td colSpan="7">Total</td>
                  <td>{text(shown.receipts)}</td>
                  <td>{text(shown.issues)}</td>
                  <td>{text(shown.balance)}</td>
                  <td />
                  <td />
                  <td>{money(shown.netAmount)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {totals.mismatches?.length > 0 && (
          <div className="flash flash-err mt-2">
            The rows add up to {totals.mismatches.map((k) => `${k} ${totals.computed[k]}`).join(', ')} - the page&apos;s totals said otherwise.
          </div>
        )}
        {(history.stock || []).length > 0 && (
          <table className="dt mt-4">
            <thead><tr><th>Location</th><th>Stock Point</th><th>Stock</th></tr></thead>
            <tbody>
              {history.stock.map((s) => (
                <tr key={s.location + '|' + s.stockPoint}>
                  <td>{text(s.location)}</td><td>{text(s.stockPoint)}</td><td>{money(s.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

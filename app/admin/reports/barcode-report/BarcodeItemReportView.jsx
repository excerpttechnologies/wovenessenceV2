'use client';

import { useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import MultiSelect from '@/components/MultiSelect';
import { useOptions } from '@/components/useOptions';
import { useScope } from '@/components/ScopeContext';
import BarcodeSvg from '@/components/BarcodeSvg';
import BarcodeReportImport from '@/components/BarcodeReportImport';

/* Reports -> Barcode Report

   ONE ITEM, IN FULL: the item master, its prices and supplier, the product
   picture, every barcode unit the item has, the stock ledger across those
   units, and where the stock currently sits.

   The barcode GRAPHIC is not optional. Every unit is drawn by the same
   components/BarcodeSvg.jsx the label printer uses, from the value its bars
   encode (`encodedValue`, from lib/barcodeValue.js) - not from the composed
   reference printed beside it. When an item has no barcode record the screen
   says "Barcode Not Available" instead of leaving an empty column.

   Compact and Details are two renderings of the SAME answer: switching view
   never re-queries, so the search, location and data stay exactly where the
   operator put them. */

const STATUS_LABELS = {
  IN_STOCK: 'In Stock',
  IN_TRANSIT: 'In Transit',
  SOLD: 'Sold',
  RETURN_IN_TRANSIT: 'Return In Transit',
  VOID: 'Void',
};

const STATUS_PILL = {
  IN_STOCK: 'pill-green',
  IN_TRANSIT: 'pill-yellow',
  SOLD: 'pill-grey',
  RETURN_IN_TRANSIT: 'pill-yellow',
  VOID: 'pill-red',
};

const text = (v) => (v === null || v === undefined || String(v).trim() === '' ? '-' : String(v));
const money = (v) => (v === null || v === undefined || v === '' ? '-' : Number(v).toFixed(2));
const qty = (v) => (v === null || v === undefined || v === '' ? '-' : Number(v));
const when = (v) => (v ? new Date(v).toLocaleString('en-GB') : '-');
const statusLabel = (status) => STATUS_LABELS[status] || status || '-';
const pillFor = (status) => STATUS_PILL[status] || 'pill-grey';

function Field({ label, children }) {
  return (
    <label className="block min-w-0 text-[12px] text-[#26364b]">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

function Cell({ label, value, wide = false, bold = false }) {
  return (
    <div className={'min-w-0 ' + (wide ? 'sm:col-span-2' : '')}>
      <div className="text-[11px] uppercase tracking-wide text-inkmuted">{label}</div>
      <div className={'mt-0.5 break-words text-[13.5px] text-ink' + (bold ? ' font-semibold' : '')}>
        {value}
      </div>
    </div>
  );
}

function ProductImage({ src, alt }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="flex h-[150px] w-[130px] shrink-0 items-center justify-center rounded border border-dashed border-line bg-[#f8fafc] text-center text-[11px] text-inkmuted">
        No product image
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt || 'Product'}
      className="h-[150px] w-[130px] shrink-0 rounded border border-line object-cover"
      onError={() => setFailed(true)}
    />
  );
}

/* The one place a barcode is drawn. A unit with no number is not drawn: a
   blank bar is a lie, and the caller says why beside it. */
function BarcodeGraphic({ value, height = 42, className = '' }) {
  if (!value) {
    return (
      <div className="rounded border border-dashed border-line px-2 py-3 text-center text-[11px] text-inkmuted">
        Barcode Not Available
      </div>
    );
  }

  return (
    <BarcodeSvg
      value={value}
      height={height}
      width={1.25}
      quietZone={6}
      preserveAspectRatio="none"
      className={'block w-full ' + className}
    />
  );
}

function ViewToggle({ view, onChange }) {
  const button = (key, label, icon) => (
    <button
      type="button"
      className={
        'inline-flex h-[30px] items-center gap-1.5 rounded px-2.5 text-[12px] font-semibold '
        + (view === key ? 'bg-brand text-white' : 'text-[#536275] hover:bg-[#f2f5fa]')
      }
      onClick={() => onChange(key)}
    >
      <Icon name={icon} size={13} /> {label}
    </button>
  );

  return (
    <div className="inline-flex items-center gap-0.5 rounded border border-line bg-white p-0.5">
      {button('compact', 'Compact', 'filter')}
      {button('details', 'Details', 'grid')}
    </div>
  );
}

function BarcodeCard({ row, onOpen }) {
  const value = row.encodedValue || row.barcodeNo;
  return (
    <article className="min-w-0 rounded border border-line bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-wide text-inkmuted">Barcode Number</div>
          <button
            type="button"
            className="mt-0.5 max-w-full truncate text-left text-[14px] font-semibold text-brand-link hover:underline"
            onClick={() => onOpen(row.barcodeNo || value)}
            title="Open this barcode's details"
          >
            {text(row.barcodeNo)}
          </button>
        </div>
        <span className={'pill shrink-0 ' + pillFor(row.status)}>{statusLabel(row.status)}</span>
      </div>

      <div className="mt-2 rounded border border-line bg-white px-2 py-1">
        <BarcodeGraphic value={value} height={44} />
      </div>
      <div className="mt-1 text-center text-[12px] font-medium text-ink">{text(value)}</div>
      {row.barcodeGenerated && row.barcodeGenerated !== value && (
        <div className="text-center text-[11px] text-inkmuted">{row.barcodeGenerated}</div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
        <Cell label="Quantity" value={qty(row.qty)} bold />
        <Cell label="Location" value={text(row.location)} />
        <Cell label="GRC No" value={text(row.grcNo)} />
        <Cell label="GRC Date" value={when(row.grcDate)} />
        <Cell label="Design No" value={text(row.designNo)} />
        <Cell label="UOM" value={text(row.uom)} />
        <Cell label="Purchase Rate" value={money(row.purchaseRate)} />
        <Cell label="RSP" value={money(row.rsp)} />
        <Cell label="WSP" value={money(row.wsp)} />
        <Cell label="Offer Price" value={money(row.offerPrice)} />
      </div>
    </article>
  );
}

export default function BarcodeItemReportView({ mayImport = true, onOpenBarcode }) {
  const { business, location, finYear, isLocationLocked } = useScope();
  const [draft, setDraft] = useState({ q: '', location: '' });
  const [applied, setApplied] = useState(null);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [view, setView] = useState('details');

  const locations = useOptions('companylocations', '', Boolean(business));
  /* An explicit All Locations row, so a pick can be undone without reloading:
     the single-select control has no clear button of its own. */
  const locationOptions = [{ value: '', label: 'All Locations' }, ...locations.options];

  useEffect(() => {
    if (!applied || !business) return undefined;

    const controller = new AbortController();
    const params = new URLSearchParams({
      q: applied.q,
      business,
      finYear: finYear || '',
    });

    const chosenLocation = isLocationLocked ? location : applied.location;
    if (chosenLocation) params.set('location', chosenLocation);
    else if (!isLocationLocked) params.set('allLocations', '1');

    setLoading(true);
    setError('');

    fetch('/api/reports/barcode-report/item-report?' + params, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Could not load the barcode report.');
        return data;
      })
      .then((data) => {
        setResult(data);
      })
      .catch((requestError) => {
        if (requestError.name === 'AbortError') return;
        setResult(null);
        setError(requestError.message || 'Could not reach the server.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [applied, reload, business, finYear, isLocationLocked, location]);

  function submitSearch(event) {
    event.preventDefault();
    const q = draft.q.trim();
    if (!business) {
      setFormError('Select a business in the top bar.');
      return;
    }
    if (!q) {
      setFormError('Enter an Item Code or E-Com ID.');
      return;
    }
    setFormError('');
    setError('');
    setApplied({ q, location: draft.location });
  }

  /* The Import dialog's hook into this screen. An import seeds barcodes and
     then asks the report to show them again; `searchFor({})` refreshes the
     search already on screen. */
  const importApi = {
    filters: { itemCode: applied?.q || draft.q || '' },
    searched: Boolean(applied),
    searchFor(filters = {}) {
      const next = String(filters.itemCode || '').trim();
      const q = next || draft.q.trim() || applied?.q || '';
      if (!q) return;
      if (next) setDraft((current) => ({ ...current, q: next }));
      setApplied({ q, location: draft.location });
      setReload((current) => current + 1);
    },
  };

  const item = result?.item || {};
  const prices = result?.prices || {};
  const supplier = result?.supplier || {};
  const barcodes = result?.barcodes || [];
  const movements = result?.movements || [];
  const totals = result?.totals || {};
  const stockSummary = result?.stockSummary || [];
  const statusCounts = result?.statusCounts || {};

  return (
    <>
      <section className="card">
        <header className="card-head flex flex-wrap items-center justify-between gap-2">
          <span className="card-title"><Icon name="barcode" size={15} /> Barcode Report</span>
          {mayImport && <BarcodeReportImport api={importApi} />}
        </header>

        <form className="card-body" onSubmit={submitSearch}>
          {formError && <div className="flash flash-err mb-3">{formError}</div>}
          <div className="grid grid-cols-1 gap-x-5 gap-y-3 md:grid-cols-2">
            <Field label="Item Code / E-Com ID">
              <input
                className="f-input"
                value={draft.q}
                placeholder="Enter Item Code or E-Com ID"
                autoComplete="off"
                onChange={(event) => {
                  const value = event.target.value;
                  setDraft((current) => ({ ...current, q: value }));
                  if (formError) setFormError('');
                }}
              />
            </Field>
            <Field label="Business Location">
              <MultiSelect
                mode="single"
                options={locationOptions}
                loading={locations.loading}
                error={locations.error}
                disabled={isLocationLocked}
                value={isLocationLocked
                  ? (location || locations.options[0]?.value || '')
                  : draft.location}
                placeholder={isLocationLocked
                  ? (locations.options[0]?.label || 'Assigned Location')
                  : 'All Locations'}
                onChange={(value) => {
                  if (!isLocationLocked) setDraft((current) => ({ ...current, location: value }));
                }}
              />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="submit" className="btn btn-primary min-w-[155px]" disabled={loading || !business}>
              {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
            </button>
            <span className="text-[12px] text-inkmuted">
              Item Code, E-Com ID or a barcode number
            </span>
          </div>
        </form>
      </section>

      {!applied && (
        <section className="card mt-4">
          <div className="card-body text-[13px] text-inkmuted">
            Search an item to see its barcodes, prices, supplier, stock movements and location summary.
          </div>
        </section>
      )}

      {applied && loading && (
        <section className="card mt-4">
          <div className="card-body flex items-center gap-2 text-[13px] text-inkmuted">
            <span className="spin" /> Loading {applied.q}...
          </div>
        </section>
      )}

      {applied && !loading && error && (
        <section className="card mt-4">
          <div className="card-body">
            <div className="flash flash-err">{error}</div>
          </div>
        </section>
      )}

      {applied && !loading && !error && result && (
        <>
          <section className="card mt-4">
            <header className="card-head flex flex-wrap items-center justify-between gap-2">
              <span className="card-title">
                <Icon name="grid" size={15} /> {text(item.name || applied.q)}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="pill pill-blue">{barcodes.length} barcode{barcodes.length === 1 ? '' : 's'}</span>
                <span className="pill pill-green">Stock on hand: {qty(result.stockOnHand)}</span>
              </div>
            </header>
            <div className="card-body">
              <div className="flex flex-col gap-4 sm:flex-row">
                <ProductImage src={item.imageUrl} alt={item.name || item.itemCode || 'Product'} />
                <div className="grid min-w-0 flex-1 grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
                  <Cell label="Item Name" value={text(item.name)} bold />
                  <Cell label="Item Code" value={text(item.itemCode)} bold />
                  <Cell label="E-Com ID" value={text(item.ecommItemCode)} />
                  <Cell label="Description" value={text(item.description)} wide />
                  <Cell label="Group" value={text(item.group)} />
                  <Cell label="Sub Group" value={text(item.subGroup)} />
                  <Cell label="HSN" value={text(item.hsn)} />
                  <Cell label="GST Slab" value={text(item.gstSlab)} />
                  <Cell label="GST %" value={text(item.gst)} />
                  <Cell label="UOM" value={text(item.uom)} />
                  <Cell label="Design No" value={text(item.designNo)} />
                  <Cell label="PMA" value={text(item.pma)} />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {Object.entries(statusCounts).map(([status, count]) => (
                  <span key={status} className={'pill ' + pillFor(status)}>
                    {statusLabel(status)}: {count}
                  </span>
                ))}
              </div>
            </div>
          </section>

          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
            <section className="card">
              <header className="card-head">
                <span className="card-title"><Icon name="voucher" size={15} /> Price Info</span>
              </header>
              <div className="card-body grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
                <Cell label="Purchase Rate" value={money(prices.purchaseRate)} bold />
                <Cell label="Final Net" value={money(prices.finalNet)} />
                <Cell label="Discount" value={money(prices.discount)} />
                <Cell label="GST %" value={text(prices.gst)} />
                <Cell label="RSP" value={money(prices.rsp)} bold />
                <Cell label="Offer Price" value={money(prices.offerPrice)} />
                <Cell label="WSP" value={money(prices.wsp)} />
                <Cell label="DP" value={money(prices.dp)} />
                {prices.source?.barcodeNo && (
                  <Cell label="Price taken from barcode" value={text(prices.source.barcodeNo)} wide />
                )}
              </div>
            </section>

            <section className="card">
              <header className="card-head">
                <span className="card-title"><Icon name="users" size={15} /> Supplier Details</span>
              </header>
              <div className="card-body grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
                {supplier.detailsRestricted ? (
                  <div className="sm:col-span-2 text-[13px] text-inkmuted">
                    Supplier contact details are not available to this role.
                  </div>
                ) : (
                  <>
                    <Cell label="Supplier" value={text(supplier.name)} bold />
                    <Cell label="Supplier Code" value={text(supplier.code)} />
                    <Cell label="GSTIN" value={text(supplier.gstin)} />
                    <Cell label="Contact" value={text(supplier.contact)} />
                    <Cell label="Email" value={text(supplier.email)} />
                    <Cell label="Tax Region" value={text(supplier.taxRegion)} />
                    <Cell label="Address" value={text(supplier.address)} wide />
                  </>
                )}
              </div>
            </section>
          </div>

          <section className="card mt-4">
            <header className="card-head flex flex-wrap items-center justify-between gap-2">
              <span className="card-title"><Icon name="barcode" size={15} /> Barcodes</span>
              <div className="flex items-center gap-2">
                <span className="pill pill-blue">{barcodes.length} records</span>
                <ViewToggle view={view} onChange={setView} />
              </div>
            </header>

            <div className="card-body">
              {barcodes.length === 0 ? (
                <div className="rounded border border-dashed border-line bg-[#f8fafc] px-4 py-8 text-center">
                  <div className="text-[15px] font-semibold text-ink">Barcode Not Available</div>
                  <div className="mt-1 text-[12.5px] text-inkmuted">
                    No barcode record exists for this item in the selected business location.
                  </div>
                </div>
              ) : view === 'compact' ? (
                <div className="overflow-x-auto">
                  <table className="dt dt-nowrap-head">
                    <thead>
                      <tr>
                        <th className="min-w-[200px]">Barcode</th>
                        <th>Barcode No</th>
                        <th className="text-right">Qty</th>
                        <th>Status</th>
                        <th>Location</th>
                        <th>GRC No</th>
                        <th>Supplier</th>
                        <th className="text-right">Pur Rate</th>
                        <th className="text-right">RSP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {barcodes.map((row) => {
                        const value = row.encodedValue || row.barcodeNo;
                        return (
                          <tr key={row._id}>
                            <td className="min-w-[200px]">
                              <BarcodeGraphic value={value} height={32} />
                              <div className="mt-0.5 text-center text-[11px] text-inkmuted">{text(value)}</div>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="font-semibold text-brand-link hover:underline"
                                onClick={() => onOpenBarcode?.(row.barcodeNo || value)}
                              >
                                {text(row.barcodeNo)}
                              </button>
                            </td>
                            <td className="text-right">{qty(row.qty)}</td>
                            <td><span className={'pill ' + pillFor(row.status)}>{statusLabel(row.status)}</span></td>
                            <td>{text(row.location)}</td>
                            <td>{text(row.grcNo)}</td>
                            <td>{text(row.supplierName || row.supplier)}</td>
                            <td className="text-right">{money(row.purchaseRate)}</td>
                            <td className="text-right">{money(row.rsp)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {barcodes.map((row) => (
                    <BarcodeCard key={row._id} row={row} onOpen={onOpenBarcode} />
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="card mt-4">
            <header className="card-head flex flex-wrap items-center justify-between gap-2">
              <span className="card-title"><Icon name="filter" size={15} /> Stock Movements</span>
              <span className="pill pill-grey">{movements.length} movements</span>
            </header>
            <div className="card-body">
              <div className="overflow-x-auto">
                <table className="dt dt-nowrap-head">
                  <thead>
                    <tr>
                      <th>Barcode</th>
                      {['Location', 'Doc Date', 'Doc No', 'Message', 'Stock Point',
                        'Receipts', 'Issues', 'Balance Qty', 'Final Price', 'Net Amt']
                        .map((heading) => (
                          <th key={heading} className={['Receipts', 'Issues', 'Balance Qty', 'Final Price', 'Net Amt'].includes(heading) ? 'text-right' : ''}>
                            {heading}
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody>
                    {movements.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="dt-empty">
                          No stock movements recorded for this item.
                        </td>
                      </tr>
                    ) : movements.map((movement) => (
                      <tr key={movement._id}>
                        <td>{text(movement.barcodeNo)}</td>
                        <td>{text(movement.location)}</td>
                        <td>{when(movement.docDate)}</td>
                        <td>{text(movement.docNo)}</td>
                        <td>{text(movement.message)}</td>
                        <td>{text(movement.stockPoint)}</td>
                        <td className="text-right">{movement.receipts ?? '-'}</td>
                        <td className="text-right">{movement.issues ?? '-'}</td>
                        <td className="text-right">{qty(movement.balanceQty)}</td>
                        <td className="text-right">{money(movement.finalPrice)}</td>
                        <td className="text-right">{money(movement.netAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                  {movements.length > 0 && (
                    <tfoot>
                      <tr className="bg-[#eef1f6] font-bold">
                        <td colSpan={6} className="text-right">TOTAL</td>
                        <td className="text-right">{qty(totals.receipts)}</td>
                        <td className="text-right">{qty(totals.issues)}</td>
                        <td className="text-right">{qty(totals.closingBalance)}</td>
                        <td />
                        <td className="text-right">{money(totals.netAmount)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </section>

          <section className="card mt-4">
            <header className="card-head flex flex-wrap items-center justify-between gap-2">
              <span className="card-title"><Icon name="home" size={15} /> Location / Stock Point Summary</span>
              <span className="pill pill-blue">{stockSummary.length} groups</span>
            </header>
            <div className="card-body">
              <div className="overflow-x-auto">
                <table className="dt dt-nowrap-head">
                  <thead>
                    <tr>
                      <th>Location</th>
                      <th>Stock Point</th>
                      <th className="text-right">Barcodes</th>
                      <th className="text-right">Quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stockSummary.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="dt-empty">
                          No in-stock barcode is held for this item in the selected location.
                        </td>
                      </tr>
                    ) : stockSummary.map((group) => (
                      <tr key={(group.locationId || group.location) + '||' + group.stockPoint}>
                        <td>{text(group.location)}</td>
                        <td>{text(group.stockPoint)}</td>
                        <td className="text-right">{group.barcodes}</td>
                        <td className="text-right font-semibold">{qty(group.qty)}</td>
                      </tr>
                    ))}
                  </tbody>
                  {stockSummary.length > 0 && (
                    <tfoot>
                      <tr className="bg-[#eef1f6] font-bold">
                        <td colSpan={2} className="text-right">TOTAL</td>
                        <td className="text-right">{stockSummary.reduce((sum, group) => sum + group.barcodes, 0)}</td>
                        <td className="text-right">{qty(result.stockOnHand)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </section>
        </>
      )}
    </>
  );
}

'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import MultiSelect from './MultiSelect';
import NumberedPager from './NumberedPager';
import BarcodeSvg from './BarcodeSvg';
import { useOptions } from './useOptions';
import { useScope } from './ScopeContext';
import { download, fmt, printTable, toCsv, toXlsHtml } from '@/lib/format';
import { useImageWithFallback } from '@/lib/useImageFallback';
import { getLocalFallbackImageUrl } from '@/lib/imageUrl';
import { FallbackImg } from './ProductImage';

/* ==========================================================================
   STOCK GALLERY - the visual inventory screen.

   A card per item in stock, from /api/reports/stock-gallery, which aggregates
   the same units Master Stock Report lists: barcode rows still IN_STOCK. The
   image is the unit's own photo, then the Item master's, then a lettered
   placeholder - an item with no photograph shows that it has none rather
   than a stock photo of something else.

   This is NOT built on components/ReportView.jsx. ReportView renders tables;
   a responsive card grid, and a drawer that lists the units behind a card,
   are a different shape of screen. Both still answer to the same two
   conventions every report follows: the route does the filtering, sorting
   and paging server-side, and the top-bar scope (business / location /
   financial year) is on every request.

   Sorting is a SERVER sort (?sort=value|qoh|name|rsp|rate|age) because the
   page only holds one window of the result - sorting what is on screen would
   sort the window, not the report.
   ========================================================================== */

const SORTS = [
  { k: 'value', label: 'Stock Value (high to low)' },
  { k: 'qoh', label: 'Quantity (high to low)' },
  { k: 'name', label: 'Item Name (A to Z)' },
  { k: 'rsp', label: 'RSP (high to low)' },
  { k: 'rate', label: 'Purchase Rate (high to low)' },
  { k: 'age', label: 'Age (oldest first)' },
];

/* Exports are collected in windows because a single response holding every
   card can exceed MongoDB's 16 MB document limit for a large location. */
const EXPORT_PAGE_SIZE = 20000;
const EXPORT_MAX_PAGES = 1000;

const BLANK = {
   location: '', groupId: '', subGroupId: '', itemId: [], supplierId: [], search: '',
  qohMin: '', qohMax: '', rspMin: '', rspMax: '',
  rateMin: '', rateMax: '', ageMin: '', ageMax: '', age: '',
};


const IMAGE_REPORT_BLANK = {
  ...BLANK,
  itemId: '',
  supplierId: '',
};

const AGE_FILTERS = [
  { value: '0-30', label: '0 - 30 Days', min: 0, max: 30 },
  { value: '31-60', label: '31 - 60 Days', min: 31, max: 60 },
  { value: '61-90', label: '61 - 90 Days', min: 61, max: 90 },
  { value: '91-180', label: '91 - 180 Days', min: 91, max: 180 },
  { value: '181+', label: '181+ Days', min: 181 },
];
/* price / quantity / age bounds - typed, not picked: the useful bounds are
   numbers a person has in mind, and a picker of every value would be the
   warehouse itself */
// function Bound({ label, minKey, maxKey, f, set }) {
//   return (
//     <div className="min-w-0">
//       <label className="mb-[5px] block text-[12.5px] text-ink">{label}</label>
//       <div className="flex items-center gap-1.5">
//         <input
//           className="f-input"
//           placeholder="Min"
//           inputMode="decimal"
//           value={f[minKey]}
//           onChange={(e) => set(minKey, e.target.value)}
//         />
//         <span className="text-inkmuted">-</span>
//         <input
//           className="f-input"
//           placeholder="Max"
//           inputMode="decimal"
//           value={f[maxKey]}
//           onChange={(e) => set(maxKey, e.target.value)}
//         />
//       </div>
//     </div>
//   );
// }

function Bound({ label, minKey, maxKey, f, set, startEnd = false }) {
  return (
    <div className="min-w-0">
      <label className="mb-[5px] block text-[12.5px] text-ink">{label}</label>
      <div className="flex items-center gap-1.5">
        <input
          className="f-input"
          placeholder={startEnd ? 'Start' : 'Min'}
          inputMode="decimal"
          value={f[minKey]}
          onChange={(e) => set(minKey, e.target.value)}
        />
        <span className="text-inkmuted">-</span>
        <input
          className="f-input"
          placeholder={startEnd ? 'End' : 'Max'}
          inputMode="decimal"
          value={f[maxKey]}
          onChange={(e) => set(maxKey, e.target.value)}
        />
      </div>
    </div>
  );
}



function ReportField({ label, children }) {
  return (
    <div className="min-w-0">
      <label className="mb-[5px] block text-[12.5px] text-ink">{label}</label>
      {children}
    </div>
  );
}


function money(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

const NO_PHOTOS = [];
const failedGalleryPhotos = new Map();
const photoFailed = url => (failedGalleryPhotos.get(url) || 0) > Date.now();

function GalleryCardPhoto({ card, onZoom }) {
  const paths = useMemo(() => [...new Set((card.imageCandidates || NO_PHOTOS)
    .flatMap(url => [url, getLocalFallbackImageUrl(url)]).filter(Boolean))], [card.imageCandidates]);
  const [failed, setFailed] = useState(() => new Set());
  const [loaded, setLoaded] = useState('');
  const source = paths.find(url => !failed.has(url) && !photoFailed(url));
  const label = card.itemName || card.itemCode;
  return (
    <button
      type="button"
      disabled={!source || loaded !== source}
      aria-label={source ? `Preview image for ${label}` : `No image available for ${card.itemCode}`}
      onClick={() => onZoom({ ...card, imageUrl: source })}
      className="group relative block h-[100px] w-full shrink-0 overflow-hidden bg-[#f4f3ef] sm:h-32 lg:h-36"
    >
      {source ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={source} src={source} alt={label} loading="lazy" decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center"
          onLoad={() => setLoaded(source)}
          onError={() => {
            if (failedGalleryPhotos.size >= 1000) failedGalleryPhotos.delete(failedGalleryPhotos.keys().next().value);
            failedGalleryPhotos.set(source, Date.now() + 300000);
            setFailed(current => new Set([...current, source]));
          }}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 border-b border-dashed border-[#cbd3dd] bg-[#f7f8fa] text-[#7b8797]">
          <span className="text-base font-bold">{card.itemCode || 'Product image'}</span>
          <span className="text-xs">Image not available</span>
        </div>
      )}
      {source && loaded === source && (
        <span className="absolute bottom-2 right-2 rounded-full bg-black/65 px-2 py-1 text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
          Click to enlarge
        </span>
      )}
    </button>
  );
}

function Card({ card, onOpen, onZoom, showSupplier = false, compact = false }) {
  const img = useImageWithFallback(compact ? '' : card.imageUrl);
  const showImage = !img.failed;
  return (
    <article className={`min-w-0 overflow-hidden rounded-xl border border-line bg-white text-left shadow-sm transition hover:border-brand hover:shadow-md ${compact ? 'flex h-full flex-col' : ''}`}>
      {compact ? <GalleryCardPhoto key={JSON.stringify(card.imageCandidates || NO_PHOTOS)} card={card} onZoom={onZoom} /> : <button
        type="button"
        onClick={() => showImage && onZoom({ ...card, imageUrl: img.src })}
        disabled={!showImage}
        aria-label={showImage ? `Preview image for ${card.itemName || card.itemCode}` : `No image available for ${card.itemCode}`}
        className={`group relative block w-full shrink-0 overflow-hidden bg-[#f4f3ef] ${compact ? 'h-[100px] p-1' : 'h-[360px] p-3 sm:h-[400px] lg:h-[450px]'}`}
      >
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={img.src}
            alt={card.itemName || card.itemCode}
            loading="lazy"
            decoding="async"
            className="h-full w-full rounded-lg object-contain transition-transform duration-300 group-hover:scale-[1.02]"
            onError={img.onError}
            onLoad={img.onLoad}
          />
        ) : (
          <div className={`flex h-full w-full flex-col items-center justify-center rounded-lg border border-dashed border-[#cbd3dd] bg-[#f7f8fa] text-[#7b8797] ${compact ? 'gap-1' : 'gap-3'}`}>
            <span className={`${compact ? 'text-base' : 'text-2xl'} font-bold`}>{card.itemCode || 'Product image'}</span>
            <span className={compact ? 'text-xs' : 'text-sm'}>Image not available</span>
          </div>
        )}
        {showImage ? (
          <span className={`absolute rounded-full bg-black/65 font-semibold text-white opacity-0 transition group-hover:opacity-100 ${compact ? 'bottom-2 right-2 px-2 py-1 text-[10px]' : 'bottom-5 right-5 px-3 py-1.5 text-xs'}`}>
            Click to enlarge
          </span>
        ) : null}
      </button>}

      <div className={compact ? 'flex flex-1 flex-col gap-1.5 p-2' : 'space-y-4 p-4 sm:p-5'}>
        <section>
          <div className={`${compact ? 'text-[11px]' : 'text-xs'} font-bold uppercase tracking-[0.12em] text-brand`}>
            {card.itemCode || 'Item code unavailable'}
          </div>
          <h3 className={`${compact ? 'mt-0.5 text-sm' : 'mt-1 text-lg'} break-words font-bold leading-snug text-ink`} title={card.itemName}>
            {card.itemName || card.itemCode || '(untitled)'}
          </h3>
          {(card.groupName || card.subGroupName) ? (
            <p className={`${compact ? 'mt-0.5 text-xs' : 'mt-1 text-sm'} break-words text-inkmuted`}>
              {[card.groupName, card.subGroupName].filter(Boolean).join(' / ')}
            </p>
          ) : null}
        </section>

        {compact && card.barcodeNo ? (
          <div className="flex min-w-0 items-center justify-between gap-2 border-t border-line pt-1 text-[11px] leading-tight">
            <span className="shrink-0 text-inkmuted">Barcode</span>
            <span className="min-w-0 break-all text-right font-mono font-semibold text-ink" title={card.barcodeNo}>
              {card.barcodeNo}
            </span>
          </div>
        ) : null}
        {compact && card.locationName ? (
          <div className="flex min-w-0 items-center justify-between gap-2 text-[11px] leading-tight">
            <span className="shrink-0 text-inkmuted">Location</span>
            <span className="min-w-0 truncate text-right font-medium text-ink" title={card.locationName}>
              {card.locationName}
            </span>
          </div>
        ) : null}

        {!compact ? (
          <section className="border-t border-line pt-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-inkmuted">Barcode</h4>
              {card.barcodeNo ? (
                <span className="break-all text-right font-mono text-xs font-semibold text-ink">{card.barcodeNo}</span>
              ) : null}
            </div>
            {card.barcodeValue ? (
              <div className="rounded-md border border-line bg-white px-2 py-2">
                <BarcodeSvg
                  value={card.barcodeValue}
                  height={48}
                  width={1.5}
                  quietZone={10}
                  className="block h-[64px] w-full"
                />
                {card.barcodeValue !== card.barcodeNo ? (
                  <p className="mt-1 break-all text-center font-mono text-[11px] text-inkmuted">{card.barcodeValue}</p>
                ) : null}
              </div>
            ) : (
              <p className="rounded-md bg-[#f7f8fa] px-3 py-4 text-center text-sm text-inkmuted">Barcode Not Available</p>
            )}
          </section>
        ) : null}

        {showSupplier ? (
          <section className="border-t border-line pt-4">
            <h4 className="text-xs font-bold uppercase tracking-wide text-inkmuted">Supplier</h4>
            {card.suppliers?.length ? (
              <div className="mt-2 space-y-2">
                {card.suppliers.map((supplier) => (
                  <div key={supplier.id || supplier.code || supplier.name} className="min-w-0">
                    <p className="break-words text-sm font-semibold text-ink">{supplier.name || 'Supplier name unavailable'}</p>
                    {supplier.code ? <p className="text-xs text-inkmuted">Code: {supplier.code}</p> : null}
                    {supplier.number ? <p className="text-xs text-inkmuted">Phone: {supplier.number}</p> : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-inkmuted">Supplier Not Assigned</p>
            )}
          </section>
        ) : null}

        <section className={`border-t border-line ${compact ? 'pt-1' : 'pt-4'}`}>
          <div className={`rounded-lg bg-[#f5f8fc] ${compact ? 'mb-1 px-1.5 py-1.5' : 'mb-3 px-4 py-3'}`}>
            <p className="text-xs font-bold uppercase tracking-wide text-inkmuted">Current stock</p>
            <p className={`${compact ? 'mt-0.5 text-base' : 'mt-1 text-2xl'} font-extrabold text-ink`}>
              {Number(card.qoh).toLocaleString('en-IN')} <span className={`${compact ? 'text-sm' : 'text-base'} font-bold`}>{card.uom || 'PC'}</span>
            </p>
          </div>
          {compact ? (
            <dl className="space-y-1 text-[11px] leading-tight">
              <div className="flex items-center justify-between gap-2">
                <dt className="min-w-0 text-inkmuted">Purchase Rate</dt>
                <dd className="shrink-0 whitespace-nowrap text-right font-semibold text-ink">{money(card.purchaseRate)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="min-w-0 text-inkmuted">RSP / Selling Price</dt>
                <dd className="shrink-0 whitespace-nowrap text-right font-semibold text-ink">{money(card.rsp)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="min-w-0 text-inkmuted">Stock Value</dt>
                <dd className="shrink-0 whitespace-nowrap text-right font-bold text-ink">{money(card.stockValue)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="min-w-0 text-inkmuted">Stock Age</dt>
                <dd className="shrink-0 whitespace-nowrap text-right font-semibold text-ink">{card.age === null ? '—' : `${card.age} days`}</dd>
              </div>
            </dl>
          ) : (
            <dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
              <dt className="text-inkmuted">Purchase Rate</dt>
              <dd className="text-right font-semibold text-ink">{money(card.purchaseRate)}</dd>
              <dt className="text-inkmuted">RSP / Selling Price</dt>
              <dd className="text-right font-semibold text-ink">{money(card.rsp)}</dd>
              <dt className="text-inkmuted">Stock Value</dt>
              <dd className="text-right font-bold text-ink">{money(card.stockValue)}</dd>
              <dt className="text-inkmuted">Stock Age</dt>
              <dd className="text-right font-semibold text-ink">{card.age === null ? '—' : `${card.age} days`}</dd>
            </dl>
          )}
        </section>

        <button type="button" className={`btn w-full justify-center ${compact ? 'mt-auto px-2 py-1.5 text-xs' : ''}`} onClick={() => onOpen(card)}>
          View stock units
        </button>
      </div>
    </article>
  );
}

// function UnitsDrawer({ card, business, onClose }) {
//   const [state, setState] = useState({ loading: true, units: [], note: '', error: '' });

//   useEffect(() => {
//     let off = false;
//     const q = new URLSearchParams({ units: '1', itemCode: card.itemCode || '', business: business || '' });
//     if (card.itemId) q.set('itemId', card.itemId);
//     fetch('/api/reports/stock-gallery?' + q.toString(), { cache: 'no-store' })
//       .then(async (r) => {
//         const d = await r.json().catch(() => ({}));
//         if (off) return;
//         if (!r.ok) { setState({ loading: false, units: [], note: '', error: d.error || 'Could not open that item.' }); return; }
//         setState({ loading: false, units: d.units || [], note: d.note || '', error: '' });
//       })
//       .catch(() => { if (!off) setState({ loading: false, units: [], note: '', error: 'Could not reach the server.' }); });
//     return () => { off = true; };
//   }, [card.itemCode, card.itemId, business]);

//   return (
//     <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
//       <div
//         className="h-full w-full max-w-[560px] overflow-auto bg-white p-4"
//         onClick={(e) => e.stopPropagation()}
//       >
//         <div className="mb-3 flex items-start gap-2">
//           <div className="min-w-0">
//             <h3 className="truncate text-[15px] font-bold text-ink">{card.itemName || card.itemCode}</h3>
//             <p className="text-[12.5px] text-inkmuted">
//               {card.itemCode} - {card.qoh} in stock, {card.stockValue.toFixed(2)} value
//             </p>
//           </div>
//           <span className="flex-1" />
//           <button type="button" className="btn" onClick={onClose}>
//             <Icon name="x" size={13} /> Close
//           </button>
//         </div>
//         {state.error && <div className="flash flash-err">{state.error}</div>}
//         {state.loading ? (
//           <div className="dt-empty"><span className="spin" /></div>
//         ) : (
//           <table className="dt">
//             <thead>
//               <tr>
//                 <th>Barcode</th>
//                 <th className="text-right">Qty</th>
//                 <th className="text-right">Cost</th>
//                 <th className="text-right">RSP</th>
//                 <th className="text-right">Age</th>
//                 <th>Received</th>
//               </tr>
//             </thead>
//             <tbody>
//               {state.units.length === 0 && (
//                 <tr><td colSpan={6} className="dt-empty">No units in stock.</td></tr>
//               )}
//               {state.units.map((u) => (
//                 <tr key={u.barcodeNo}>
//                   <td>{u.barcodeNo}</td>
//                   <td className="text-right">{u.qty}</td>
//                   <td className="text-right">{u.cost.toFixed(2)}</td>
//                   <td className="text-right">{u.rsp.toFixed(2)}</td>
//                   <td className="text-right">{u.age === null ? '-' : u.age}</td>
//                   <td>{u.stockDate ? String(u.stockDate).slice(0, 10) : '-'}</td>
//                 </tr>
//               ))}
//             </tbody>
//           </table>
//         )}
//         {state.note && <p className="mt-2 text-[12.5px] text-inkmuted">{state.note}</p>}
//       </div>
//     </div>
//   );
// }



function UnitsDrawer({
  card, business, location, finYear, allLocations, stockImageReport, onClose,
}) {
  const [state, setState] = useState({ loading: true, units: [], note: '', error: '' });

  useEffect(() => {
    let off = false;
    const q = new URLSearchParams({
      units: '1',
      itemCode: card.itemCode || '',
      business: business || '',
      location: location || '',
      finYear: finYear || '',
    });
    if (allLocations) q.set('allLocations', '1');
    if (stockImageReport) q.set('screen', 'stock-image');
    if (stockImageReport) {
      if (card.itemId) q.set('itemId', card.itemId);
    } else {
      if (card.barcodeNo) q.set('barcodeNo', card.barcodeNo);
      if (card.stockRowId) q.set('stockRowId', card.stockRowId);
      q.set('stockLocationId', card.locationId || '');
      q.set('stockUom', card.uom || 'PC');
    }
    fetch('/api/reports/stock-gallery?' + q.toString(), { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (off) return;
        if (!r.ok) { setState({ loading: false, units: [], note: '', error: d.error || 'Could not open that item.' }); return; }
        setState({ loading: false, units: d.units || [], note: d.note || '', error: '' });
      })
      .catch(() => { if (!off) setState({ loading: false, units: [], note: '', error: 'Could not reach the server.' }); });
    return () => { off = true; };
  }, [card.itemCode, card.itemId, card.barcodeNo, card.stockRowId, card.locationId, business, location, finYear, allLocations, stockImageReport]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <div
        className="h-full w-full max-w-[560px] overflow-auto bg-white p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-bold text-ink">{card.itemName || card.itemCode}</h3>
            <p className="text-[12.5px] text-inkmuted">
              {stockImageReport
                ? `${card.itemCode} - ${card.qoh} in stock, ${card.stockValue.toFixed(2)} value`
                : `${card.itemCode} - ${card.barcodeNo || ''} - ${card.qoh} ${card.uom || 'PC'} in stock, ${card.stockValue.toFixed(2)} value${card.locationName ? ` - ${card.locationName}` : ''}`}
            </p>
          </div>
          <span className="flex-1" />
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="x" size={13} /> Close
          </button>
        </div>
        {state.error && <div className="flash flash-err">{state.error}</div>}
        {state.loading ? (
          <div className="dt-empty"><span className="spin" /></div>
        ) : (
          <div className={!stockImageReport ? 'overflow-x-auto' : ''}>
          <table className={stockImageReport ? 'dt' : 'dt min-w-[700px]'}>
            <thead>
              <tr>
                <th>Barcode</th>
                {!stockImageReport && <th>Batch</th>}
                <th className="text-right">Qty / UOM</th>
                <th className="text-right">Cost</th>
                {!stockImageReport && <th className="text-right">Value</th>}
                <th className="text-right">RSP</th>
                <th className="text-right">Age</th>
                {!stockImageReport && <th>Location</th>}
                <th>Received</th>
              </tr>
            </thead>
            <tbody>
              {state.units.length === 0 && (
                <tr><td colSpan={stockImageReport ? 6 : 9} className="dt-empty">No units in stock.</td></tr>
              )}
              {state.units.map((u) => (
                <tr key={u.id || `${u.barcodeNo}-${u.stockDate || ''}`}>
                  <td>{u.barcodeNo}</td>
                  {!stockImageReport && <td>{u.batchNo || '-'}</td>}
                  <td className="text-right">{u.qty} {u.uom}</td>
                  <td className="text-right">{u.cost.toFixed(2)}</td>
                  {!stockImageReport && <td className="text-right">{Number(u.value || 0).toFixed(2)}</td>}
                  <td className="text-right">{u.rsp.toFixed(2)}</td>
                  <td className="text-right">{u.age === null ? '-' : u.age}</td>
                  {!stockImageReport && <td>{u.locationName || u.locationId || 'Unassigned'}</td>}
                  <td>{u.stockDate ? String(u.stockDate).slice(0, 10) : '-'}</td>
                </tr>
              ))}
            </tbody>
            {!stockImageReport && state.units.length > 0 && (
              <tfoot>
                <tr className="font-bold">
                  <td colSpan={2}>Total</td>
                  <td className="text-right">
                    {state.units.reduce((total, unit) => total + Number(unit.qty || 0), 0)
                      .toLocaleString('en-IN', { maximumFractionDigits: 2 })} {card.uom || 'PC'}
                  </td>
                  <td />
                  <td className="text-right">
                    {state.units.reduce((total, unit) => total + Number(unit.value || 0), 0).toFixed(2)}
                  </td>
                  <td colSpan={4} />
                </tr>
              </tfoot>
            )}
          </table>
          </div>
        )}
        {state.note && <p className="mt-2 text-[12.5px] text-inkmuted">{state.note}</p>}
      </div>
    </div>
  );
}

// export default function StockGallery() {
//   const { business, location, finYear, isLocationLocked } = useScope();

//   const [draft, setDraft] = useState(BLANK);
//   const [applied, setApplied] = useState(BLANK);
//   const [sort, setSort] = useState('value');
//   const [page, setPage] = useState(1);
//   const [perPage, setPerPage] = useState(24);
//   const [data, setData] = useState(null);
//   const [loading, setLoading] = useState(false);
//   const [error, setError] = useState('');
//   const [open, setOpen] = useState(null);

//   const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

//   const locations = useOptions('companylocations', '', Boolean(business));
//   const groups = useOptions('product/group', '', Boolean(business));
//   const items = useOptions('item', '', Boolean(business));
//   const suppliers = useOptions('supplier', '', Boolean(business));

//   const query = useCallback((pg) => {
//     const q = new URLSearchParams({
//       business: business || '',
//       location: location || '',
//       finYear: finYear || '',
//       page: String(pg),
//       perPage: String(perPage),
//       sort,
//     });
//     /* the screen's own Location filter says All Locations */
//     if (!applied.location) q.set('allLocations', '1');
//     Object.entries(applied).forEach(([k, v]) => {
//       if (Array.isArray(v)) { if (v.length) q.set(k, v.join(',')); }
//       else if (String(v || '').trim()) q.set(k, v);
//     });
//     return q.toString();
//   }, [business, location, finYear, page, perPage, sort, applied]);

//   useEffect(() => {
//     if (!business) { setData(null); return undefined; }
//     let off = false;
//     setLoading(true);
//     setError('');
//     fetch('/api/reports/stock-gallery?' + query(page), { cache: 'no-store' })
//       .then(async (r) => {
//         const d = await r.json().catch(() => ({}));
//         if (off) return;
//         if (!r.ok) { setError(d.error || 'Could not run that report.'); setData(null); return; }
//         setData(d);
//       })
//       .catch(() => { if (!off) { setError('Could not reach the server.'); setData(null); } })
//       .finally(() => { if (!off) setLoading(false); });
//     return () => { off = true; };
//   }, [business, query, page]);

//   const cards = data?.sections?.[0]?.rows || [];
//   const total = Number(data?.total) || 0;
//   const pages = Number(data?.pages) || 1;
//   const shown = Math.max(0, Math.min(perPage, total - (page - 1) * perPage));

//   function search() {
//     setApplied({ ...draft });
//     setPage(1);
//   }
//   function reset() {
//     setDraft(BLANK);
//     setApplied(BLANK);
//     setSort('value');
//     setPage(1);
//   }

//   function exportCsv() {
//     const headers = ['Item Code', 'Item Name', 'Group', 'Sub Group', 'Supplier', 'QOH', 'Purchase Rate', 'RSP', 'Stock Value', 'Age'];
//     const rows = cards.map((c) => [
//       c.itemCode, c.itemName, c.groupName, c.subGroupName, c.supplier,
//       c.qoh, c.purchaseRate.toFixed(2), c.rsp.toFixed(2), c.stockValue.toFixed(2),
//       c.age === null ? '' : c.age,
//     ]);
//     download('stock-gallery.csv', toCsv(headers, rows), 'text/csv');
//   }

//   const tiles = useMemo(() => ([
//     { label: 'Total Products', value: fmt('count', data?.tiles?.totalProducts ?? 0) },
//     { label: 'Total Quantity', value: fmt('amount', data?.tiles?.totalQty ?? 0) },
//     { label: 'Total Stock Value', value: fmt('amount', data?.tiles?.totalValue ?? 0) },
//   ]), [data]);

//   return (
//     <>
//       <div className="mb-3">
//         <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
//           <Icon name="grid" size={18} /> Stock Gallery View
//         </h2>
//         <p className="text-[13px] text-inkmuted">
//           Every item currently in stock, as a card - quantity, cost, RSP, value and age, with its own photo where one exists.
//         </p>
//       </div>

//       <div className="card">
//         <div className="card-body">
//           {error && <div className="flash flash-err">{error}</div>}
//           {!business && <div className="flash flash-err">Select a business in the top bar.</div>}

//           <div className="grid grid-cols-1 gap-x-5 gap-y-3 md:grid-cols-2 xl:grid-cols-4">
//             <div>
//               <label className="mb-[5px] block text-[12.5px] text-ink">Business Location</label>
//               <MultiSelect
//                 mode="single"
//                 options={locations.options}
//                 loading={locations.loading}
//                 value={draft.location}
//                 placeholder="All Locations"
//                 onChange={(v) => set('location', v)}
//               />
//             </div>
//             <div>
//               <label className="mb-[5px] block text-[12.5px] text-ink">Group / Sub Group</label>
//               <MultiSelect
//                 mode="single"
//                 options={groups.options}
//                 loading={groups.loading}
//                 value={draft.groupId}
//                 placeholder="All Groups"
//                 onChange={(v) => set('groupId', v)}
//               />
//             </div>
//             <div>
//               <label className="mb-[5px] block text-[12.5px] text-ink">Items</label>
//               <MultiSelect
//                 mode="multi"
//                 options={items.options}
//                 loading={items.loading}
//                 value={draft.itemId}
//                 placeholder="Type to search"
//                 onChange={(v) => set('itemId', v)}
//               />
//             </div>
//             <div>
//               <label className="mb-[5px] block text-[12.5px] text-ink">Supplier</label>
//               <MultiSelect
//                 mode="multi"
//                 options={suppliers.options}
//                 loading={suppliers.loading}
//                 value={draft.supplierId}
//                 placeholder="Type to search"
//                 onChange={(v) => set('supplierId', v)}
//               />
//             </div>
//             <Bound label="QOH" minKey="qohMin" maxKey="qohMax" f={draft} set={set} />
//             <Bound label="RSP" minKey="rspMin" maxKey="rspMax" f={draft} set={set} />
//             <Bound label="Purchase Rate" minKey="rateMin" maxKey="rateMax" f={draft} set={set} />
//             <Bound label="Age (days)" minKey="ageMin" maxKey="ageMax" f={draft} set={set} />
//             <div className="md:col-span-2">
//               <label className="mb-[5px] block text-[12.5px] text-ink">Search</label>
//               <input
//                 className="f-input"
//                 placeholder="Item code, name or barcode"
//                 value={draft.search}
//                 onChange={(e) => set('search', e.target.value)}
//                 onKeyDown={(e) => { if (e.key === 'Enter') search(); }}
//               />
//             </div>
//           </div>

//           <div className="mt-4 flex items-center gap-2">
//             <span className="flex-1" />
//             <button type="button" className="btn" onClick={reset}>
//               <Icon name="refresh" size={14} /> Reset
//             </button>
//             <button type="button" className="btn btn-primary" onClick={search} disabled={loading}>
//               {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
//             </button>
//           </div>
//         </div>
//       </div>

//       <div className="mb-3 mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
//         {tiles.map((t) => (
//           <div key={t.label} className="rounded-lg border border-line bg-white px-3 py-3">
//             <small className="block text-[11.5px] uppercase tracking-wide text-[#5d6b83]">{t.label}</small>
//             <b className="text-[20px]">{t.value}</b>
//           </div>
//         ))}
//       </div>

//       <div className="mb-3 flex flex-wrap items-center gap-2.5">
//         <span className="text-[13.5px] font-semibold">Total Products {total}</span>
//         <span className="flex-1" />
//         <label className="flex items-center gap-2 text-[12.5px] text-inkmuted">
//           Sort
//           <select
//             className="f-input !w-[220px]"
//             value={sort}
//             onChange={(e) => { setSort(e.target.value); setPage(1); }}
//           >
//             {SORTS.map((o) => <option key={o.k} value={o.k}>{o.label}</option>)}
//           </select>
//         </label>
//         <button type="button" className="btn" onClick={exportCsv} disabled={!cards.length}>
//           <Icon name="file" size={14} /> Export CSV
//         </button>
//       </div>

//       {loading && <div className="card"><div className="card-body dt-empty"><span className="spin" /></div></div>}

//       {!loading && cards.length === 0 && (
//         <div className="card"><div className="card-body dt-empty">No data found</div></div>
//       )}

//       {!loading && cards.length > 0 && (
//         <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
//           {cards.map((c) => (
//             <Card key={(c.itemId || c.itemCode) + '|' + c.itemName} card={c} onOpen={setOpen} />
//           ))}
//         </div>
//       )}

//       {data && (
//         <NumberedPager
//           page={Number(data.page) || 1}
//           pages={pages}
//           total={total}
//           shown={shown}
//           perPage={perPage}
//           onPage={(n) => setPage(n)}
//           onPerPage={(n) => { setPerPage(n); setPage(1); }}
//         />
//       )}

//       {open && <UnitsDrawer card={open} business={business} onClose={() => setOpen(null)} />}
//     </>
//   );
// }


export default function StockGallery({ stockImageReport = false }) {
  const { business, location, finYear, isLocationLocked } = useScope();

  const [draft, setDraft] = useState(stockImageReport ? IMAGE_REPORT_BLANK : BLANK);
  const [applied, setApplied] = useState(stockImageReport ? null : BLANK);
  const [sort, setSort] = useState('value');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(24);
  const [response, setData] = useState(null);
  const [responseQuery, setResponseQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewZoomed, setPreviewZoomed] = useState(false);
  const [exporting, setExporting] = useState('');

  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  const locations = useOptions('companylocations', '', Boolean(business));
  const groups = useOptions(
    stockImageReport ? 'product/group-parent' : 'product/group',
    '',
    Boolean(business)
  );
  const subgroups = useOptions(
    'product/group',
    '',
    Boolean(stockImageReport && business && draft.groupId),
    stockImageReport && draft.groupId ? { parentId: draft.groupId } : null
  );
  const items = useOptions(
    'item',
    '',
    Boolean(business),
    stockImageReport && draft.subGroupId
      ? { groupId: draft.subGroupId }
      : stockImageReport && draft.groupId
        ? { parentGroupId: draft.groupId }
        : null
  );
  const suppliers = useOptions('supplier', '', Boolean(business));

  useEffect(() => {
    if (!preview) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setPreview(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [preview]);

  const query = useCallback((pg) => {
    const q = new URLSearchParams({
      business: business || '',
      location: location || '',
      finYear: finYear || '',
      page: String(pg),
      perPage: String(perPage),
      sort,
    });
    /* the screen's own Location filter says All Locations */
    if (stockImageReport) q.set('screen', 'stock-image');
    if (!isLocationLocked && !applied?.location) q.set('allLocations', '1');
    Object.entries(applied || {}).forEach(([k, v]) => {
      if (k === 'age') return;
      if (Array.isArray(v)) { if (v.length) q.set(k, v.join(',')); }
      else if (String(v || '').trim()) q.set(k, v);
    });
    const ageRange = AGE_FILTERS.find((range) => range.value === applied?.age);
    if (ageRange) {
      q.set('ageMin', String(ageRange.min));
      if (ageRange.max !== undefined) q.set('ageMax', String(ageRange.max));
    }
    return q.toString();
  }, [business, location, finYear, perPage, sort, applied, stockImageReport]);
  const requestQuery = query(page);
  const data = stockImageReport || responseQuery === requestQuery ? response : null;
  const galleryScopeKey = JSON.stringify([business, location, finYear, applied?.location]);
  useEffect(() => {
    if (!stockImageReport) {
      setOpen(null);
      setPreview(null);
    }
  }, [galleryScopeKey, stockImageReport]);

  useEffect(() => {
    if (!business || (stockImageReport && !applied)) {
      setData(null);
      setLoading(false);
      return undefined;
    }
    let off = false;
    setLoading(true);
    setError('');
    const controller = new AbortController();
    fetch('/api/reports/stock-gallery?' + requestQuery, { cache: 'no-store', signal: controller.signal })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (off) return;
        if (!r.ok) { setError(d.error || 'Could not run that report.'); setData(null); return; }
        setData(d);
        setResponseQuery(requestQuery);
      })
      .catch(() => { if (!off) { setError('Could not reach the server.'); setData(null); } })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; controller.abort(); };
  }, [business, requestQuery, applied, stockImageReport]);

  const cards = data?.sections?.[0]?.rows || [];
  const total = Number(data?.total) || 0;
  const pages = Number(data?.pages) || 1;
  const shown = Math.max(0, Math.min(perPage, total - (page - 1) * perPage));

  function search() {
    if (stockImageReport) {
      for (const [label, minKey, maxKey] of [
        ['QOH', 'qohMin', 'qohMax'],
        ['RSP', 'rspMin', 'rspMax'],
        ['Purchase Rate', 'rateMin', 'rateMax'],
      ]) {
        const minText = String(draft[minKey] || '').trim();
        const maxText = String(draft[maxKey] || '').trim();
        const min = Number(minText);
        const max = Number(maxText);
        if ((minText && (!Number.isFinite(min) || min < 0))
          || (maxText && (!Number.isFinite(max) || max < 0))) {
          setError(`${label} must use non-negative numbers.`);
          return;
        }
        if (minText && maxText && min > max) {
          setError(`${label} Start must be less than or equal to End.`);
          return;
        }
      }
    }
    setError('');
    setApplied({ ...draft });
    setPage(1);
  }
  function reset() {
    const next = stockImageReport ? IMAGE_REPORT_BLANK : BLANK;
    setDraft(next);
    setApplied(stockImageReport ? null : BLANK);
    setSort('value');
    setPage(1);
    setError('');
  }

  async function fetchExportCards() {
    const collected = [];
    let expected = 0;
    for (let exportPage = 1; exportPage <= EXPORT_MAX_PAGES; exportPage += 1) {
      let res;
      try {
        res = await fetch(
          '/api/reports/stock-gallery?' + query(exportPage)
            + `&export=1&exportPerPage=${EXPORT_PAGE_SIZE}`,
          { cache: 'no-store' },
        );
      } catch {
        setError('Could not reach the server.');
        return null;
      }
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || 'Could not export Stock Gallery.');
        return null;
      }
      const chunk = d?.sections?.[0]?.rows || [];
      const serverPageSize = Number(d?.exportPerPage) || EXPORT_PAGE_SIZE;
      expected = Number(d?.total) || expected;
      collected.push(...chunk);
      /* A short window means the server had nothing more to give (including
         the Stock Image Report's 20,000-row cap); a full window means there
         may be another page. */
      if (!chunk.length || collected.length >= expected || chunk.length < serverPageSize) break;
    }
    return collected;
  }

  function formatExportRows(list) {
    const headers = [
      'Item Code', 'Item Name', 'Group', 'Sub Group', 'Barcode',
      ...(!stockImageReport ? ['Location'] : []),
      'Supplier', 'Supplier Code', 'QOH', 'UOM', 'Purchase Rate', 'RSP', 'Stock Value', 'Age',
    ];
    const rows = list.map((c) => [
      c.itemCode, c.itemName, c.groupName, c.subGroupName, c.barcodeNo,
      ...(!stockImageReport ? [c.locationName] : []),
      c.supplier, c.supplierCode,
      c.qoh, c.uom, Number(c.purchaseRate || 0).toFixed(2), Number(c.rsp || 0).toFixed(2),
      Number(c.stockValue || 0).toFixed(2), c.age === null || c.age === undefined ? '' : c.age,
    ]);
    const offset = stockImageReport ? 0 : 1;
    return { headers, rows, numeric: [7 + offset, 9 + offset, 10 + offset, 11 + offset, 12 + offset] };
  }

  async function exportCsv() {
    setError('');
    setExporting('csv');
    try {
      const list = await fetchExportCards();
      if (!list) return;
      const { headers, rows, numeric } = formatExportRows(list);
      download('stock-gallery.csv', toCsv(headers, rows, numeric), 'text/csv');
    } finally {
      setExporting('');
    }
  }

  async function exportExcel() {
    setError('');
    setExporting('excel');
    try {
      const list = await fetchExportCards();
      if (!list) return;
      const { headers, rows, numeric } = formatExportRows(list);
      download(
        'stock-gallery.xls',
        toXlsHtml(stockImageReport ? 'Stock Image Report' : 'Stock Gallery View', headers, rows, numeric),
        'application/vnd.ms-excel',
      );
    } finally {
      setExporting('');
    }
  }

  async function printReport() {
    /* Open the print window while the click is still a user gesture. Waiting
       for a full export first made the browser treat window.open() as a
       pop-up on a large location, so the print silently did nothing. */
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      try {
        printWindow.document.title = 'Preparing print view...';
        printWindow.document.body.innerHTML = '<p style="font-family:Arial;padding:20px">Preparing the print view...</p>';
      } catch {
        /* the blank window is enough - printTable will fill it below */
      }
    }
    setError('');
    setExporting('print');
    try {
      const list = await fetchExportCards();
      if (!list) {
        if (printWindow) printWindow.close();
        return;
      }
      const { headers, rows } = formatExportRows(list);
      printTable(stockImageReport ? 'Stock Image Report' : 'Stock Gallery View', headers, rows, printWindow);
    } finally {
      setExporting('');
    }
  }

  const quantities = data?.tiles?.totalQtyByUom || [];
  const tiles = useMemo(() => ([
    { label: 'Total Products', value: fmt('count', data?.tiles?.totalProducts ?? 0) },
    { label: 'Total Quantity', quantities },
    { label: 'Total Stock Value', value: fmt('amount', data?.tiles?.totalValue ?? 0) },
  ]), [data, quantities]);

  return (
    <>
      {stockImageReport ? (
        <section className="card">
          <header className="card-head">
            <span className="card-title"><Icon name="image" size={16} /> Stock Image Report</span>
          </header>
          <div className="card-body">
            {error && <div className="flash flash-err mb-3">{error}</div>}
            {!business && <div className="flash flash-err mb-3">Select a business in the top bar.</div>}
            <div className="grid grid-cols-1 gap-x-5 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
              <ReportField label="Location">
                <MultiSelect
                  mode="single"
                  options={locations.options}
                  loading={locations.loading}
                  disabled={isLocationLocked}
                  value={isLocationLocked ? (location || locations.options[0]?.value || '') : draft.location}
                  placeholder={isLocationLocked ? (locations.options[0]?.label || 'Assigned Location') : 'Select...'}
                  onChange={isLocationLocked ? () => {} : (v) => set('location', v)}
                />
              </ReportField>
              <ReportField label="Group Name">
                <MultiSelect
                  mode="single"
                  options={groups.options}
                  loading={groups.loading}
                  value={draft.groupId}
                  placeholder="Select..."
                  onChange={(v) => setDraft((current) => ({
                    ...current, groupId: v, subGroupId: '', itemId: '',
                  }))}
                />
              </ReportField>
              <ReportField label="Subgroup Name">
                <MultiSelect
                  mode="single"
                  options={subgroups.options.filter((option) => option.value !== draft.groupId)}
                  loading={subgroups.loading}
                  value={draft.subGroupId}
                  placeholder="Select..."
                  onChange={(v) => setDraft((current) => ({
                    ...current, subGroupId: v, itemId: '',
                  }))}
                />
              </ReportField>
              <ReportField label="Items">
                <MultiSelect
                  mode="single"
                  options={items.options}
                  loading={items.loading}
                  value={draft.itemId}
                  placeholder="Select..."
                  onChange={(v) => set('itemId', v)}
                />
              </ReportField>
              <Bound label="QOH" minKey="qohMin" maxKey="qohMax" f={draft} set={set} startEnd />
              <Bound label="RSP Filter" minKey="rspMin" maxKey="rspMax" f={draft} set={set} startEnd />
              <Bound label="Purchase Rate Filter" minKey="rateMin" maxKey="rateMax" f={draft} set={set} startEnd />
              <ReportField label="Age">
                <select
                  className="f-input"
                  value={draft.age}
                  onChange={(event) => set('age', event.target.value)}
                >
                  <option value="">Select...</option>
                  {AGE_FILTERS.map((range) => (
                    <option key={range.value} value={range.value}>{range.label}</option>
                  ))}
                </select>
              </ReportField>
              <ReportField label="Supplier">
                <MultiSelect
                  mode="single"
                  options={suppliers.options}
                  loading={suppliers.loading}
                  value={draft.supplierId}
                  placeholder="Select Supplier"
                  onChange={(v) => set('supplierId', v)}
                />
              </ReportField>
            </div>
            <div className="mt-3 flex justify-center border-t border-line pt-3">
              <button type="button" className="btn btn-primary min-w-[155px]" onClick={search} disabled={loading || !business}>
                {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          <div className="mb-3">
            <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
              <Icon name="grid" size={18} /> Stock Gallery View
            </h2>
            <p className="text-[13px] text-inkmuted">
              One card per barcode currently in stock, with its quantity, cost, RSP, value and age.
            </p>
          </div>
          <div className="card">
            <div className="card-body">
              {error && <div className="flash flash-err">{error}</div>}
              {!business && <div className="flash flash-err">Select a business in the top bar.</div>}
              <div className="grid grid-cols-1 gap-x-5 gap-y-3 md:grid-cols-2 xl:grid-cols-4">
                <ReportField label="Business Location">
                  <MultiSelect
                    mode="single"
                    options={locations.options}
                    loading={locations.loading}
                    value={draft.location}
                    placeholder="All Locations"
                    onChange={(v) => set('location', v)}
                  />
                </ReportField>
                <ReportField label="Group / Sub Group">
                  <MultiSelect
                    mode="single"
                    options={groups.options}
                    loading={groups.loading}
                    value={draft.groupId}
                    placeholder="All Groups"
                    onChange={(v) => set('groupId', v)}
                  />
                </ReportField>
                <ReportField label="Items">
                  <MultiSelect
                    mode="multi"
                    options={items.options}
                    loading={items.loading}
                    value={draft.itemId}
                    placeholder="Type to search"
                    onChange={(v) => set('itemId', v)}
                  />
                </ReportField>
                <ReportField label="Supplier">
                  <MultiSelect
                    mode="multi"
                    options={suppliers.options}
                    loading={suppliers.loading}
                    value={draft.supplierId}
                    placeholder="Type to search"
                    onChange={(v) => set('supplierId', v)}
                  />
                </ReportField>
                <Bound label="QOH" minKey="qohMin" maxKey="qohMax" f={draft} set={set} />
                <Bound label="RSP" minKey="rspMin" maxKey="rspMax" f={draft} set={set} />
                <Bound label="Purchase Rate" minKey="rateMin" maxKey="rateMax" f={draft} set={set} />
                <Bound label="Age (days)" minKey="ageMin" maxKey="ageMax" f={draft} set={set} />
                <div className="md:col-span-2">
                  <label className="mb-[5px] block text-[12.5px] text-ink">Search</label>
                  <input
                    className="f-input"
                    placeholder="Item code, name, barcode or supplier"
                    value={draft.search}
                    onChange={(e) => set('search', e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') search(); }}
                  />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <span className="flex-1" />
                <button type="button" className="btn" onClick={reset}>
                  <Icon name="refresh" size={14} /> Reset
                </button>
                <button type="button" className="btn btn-primary" onClick={search} disabled={loading}>
                  {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {!stockImageReport && (
        <div className="mb-3 mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-lg border border-line bg-white px-3 py-3">
              <small className="block text-[11.5px] uppercase tracking-wide text-[#5d6b83]">{t.label}</small>
              {t.quantities?.length ? (
                <ul className="mt-1 space-y-0.5">
                  {t.quantities.map(({ quantity, uom }) => (
                    <li key={uom} className="flex items-baseline gap-2">
                      <b className="text-[20px] tabular-nums">{Number(quantity).toLocaleString('en-IN')}</b>
                      <span className="text-xs font-semibold text-inkmuted">{uom}</span>
                    </li>
                  ))}
                </ul>
              ) : <b className="text-[20px]">{t.value ?? '0'}</b>}
            </div>
          ))}
        </div>
      )}

      {(!stockImageReport || applied) && (
        <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <span className="text-[13.5px] font-semibold">Total Products {total}</span>
        <span className="flex-1" />
        <label className="flex items-center gap-2 text-[12.5px] text-inkmuted">
          Sort
          <select
            className="f-input !w-[220px]"
            value={sort}
            onChange={(e) => { setSort(e.target.value); setPage(1); }}
          >
            {SORTS.map((o) => <option key={o.k} value={o.k}>{o.label}</option>)}
          </select>
        </label>
        <button type="button" className="btn" onClick={exportCsv} disabled={!cards.length || Boolean(exporting)}>
          {exporting === 'csv' ? <span className="spin" /> : <Icon name="file" size={14} />} Export CSV
        </button>
        <button type="button" className="btn" onClick={exportExcel} disabled={!cards.length || Boolean(exporting)}>
          {exporting === 'excel' ? <span className="spin" /> : <Icon name="download" size={14} />} Export Excel
        </button>
        <button type="button" className="btn" onClick={printReport} disabled={!cards.length || Boolean(exporting)}>
          {exporting === 'print' ? <span className="spin" /> : <Icon name="printer" size={14} />} Print
        </button>
        </div>
      )}

      {loading && <div className="card"><div className="card-body dt-empty"><span className="spin" /></div></div>}

      {!loading && (!stockImageReport || applied) && cards.length === 0 && (
        <div className="card">
          <div className="card-body dt-empty">
            {stockImageReport ? 'No stock items match these filters.' : 'No data found'}
          </div>
        </div>
      )}

      {!loading && cards.length > 0 && (
        <div className={stockImageReport
          ? 'grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3'
          : 'grid w-full min-w-0 grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'}
        >
          {cards.map((c) => (
            <Card
              key={c.cardKey || `${c.itemId || c.itemCode}|${c.itemName}|${c.uom}`}
              card={c}
              onOpen={(card) => setOpen({ ...card, galleryScopeKey })}
              showSupplier={stockImageReport}
              compact={!stockImageReport}
              onZoom={(card) => {
                setPreview({ ...card, galleryScopeKey });
                setPreviewZoomed(false);
              }}
            />
          ))}
        </div>
      )}

      {data && (
        <NumberedPager
          page={Number(data.page) || 1}
          pages={pages}
          total={total}
          shown={shown}
          perPage={perPage}
          onPage={(n) => setPage(n)}
          onPerPage={(n) => { setPerPage(n); setPage(1); }}
        />
      )}

      {open && (stockImageReport || open.galleryScopeKey === galleryScopeKey) && (
        <UnitsDrawer
          card={open}
          business={business}
          location={applied?.location || location}
          finYear={finYear}
          allLocations={!isLocationLocked && !applied?.location}
          stockImageReport={stockImageReport}
          onClose={() => setOpen(null)}
        />
      )}

      {preview && (stockImageReport || preview.galleryScopeKey === galleryScopeKey) && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-3 sm:p-6"
          role="presentation"
          onClick={() => setPreview(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`Image preview: ${preview.itemName || preview.itemCode}`}
            className="flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-center gap-3 border-b border-line p-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-bold text-ink">{preview.itemName || preview.itemCode}</h2>
                <p className="text-sm text-inkmuted">{preview.itemCode}</p>
              </div>
              <button type="button" className="btn" onClick={() => setPreviewZoomed((zoomed) => !zoomed)}>
                {previewZoomed ? 'Fit image' : 'Zoom'}
              </button>
              <button type="button" className="btn" onClick={() => setPreview(null)} aria-label="Close image preview">
                <Icon name="x" size={14} /> Close
              </button>
            </header>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#f4f3ef] p-3 sm:p-6">
              <FallbackImg
                src={preview.imageUrl}
                alt={preview.itemName || preview.itemCode}
                className={`max-h-full max-w-full object-contain transition-transform duration-200 ${previewZoomed ? 'scale-150' : ''}`}
              />
            </div>
          </section>
        </div>
      )}
    </>
  );
}

// 'use client';
// import { useCallback, useEffect, useMemo, useState } from 'react';
// import Icon from './Icon';
// import MultiSelect from './MultiSelect';
// import NumberedPager from './NumberedPager';
// import BarcodeSvg from './BarcodeSvg';
// import { useOptions } from './useOptions';
// import { useScope } from './ScopeContext';
// import { download, fmt, printTable, toCsv, toXlsHtml } from '@/lib/format';
// import { useImageWithFallback } from '@/lib/useImageFallback';
// import { getLocalFallbackImageUrl } from '@/lib/imageUrl';
// import { FallbackImg } from './ProductImage';

// /* ==========================================================================
//    STOCK GALLERY - the visual inventory screen.

//    A card per item in stock, from /api/reports/stock-gallery, which aggregates
//    the same units Master Stock Report lists: barcode rows still IN_STOCK. The
//    image is the unit's own photo, then the Item master's, then a lettered
//    placeholder - an item with no photograph shows that it has none rather
//    than a stock photo of something else.

//    This is NOT built on components/ReportView.jsx. ReportView renders tables;
//    a responsive card grid, and a drawer that lists the units behind a card,
//    are a different shape of screen. Both still answer to the same two
//    conventions every report follows: the route does the filtering, sorting
//    and paging server-side, and the top-bar scope (business / location /
//    financial year) is on every request.

//    Sorting is a SERVER sort (?sort=value|qoh|name|rsp|rate|age) because the
//    page only holds one window of the result - sorting what is on screen would
//    sort the window, not the report.
//    ========================================================================== */

// const SORTS = [
//   { k: 'value', label: 'Stock Value (high to low)', pricingOnly: true },
//   { k: 'qoh', label: 'Quantity (high to low)', pricingOnly: false },
//   { k: 'name', label: 'Item Name (A to Z)', pricingOnly: false },
//   { k: 'rsp', label: 'RSP (high to low)', pricingOnly: false },
//   { k: 'rate', label: 'Purchase Rate (high to low)', pricingOnly: true },
//   { k: 'age', label: 'Age (oldest first)', pricingOnly: false },
// ];

// const ADMIN_PRICING_ROLES = new Set(['Super Admin', 'Admin']);
// const ADMIN_ONLY_TIP = 'Available for Admin users only.';

// /* Exports are collected in windows because a single response holding every
//    card can exceed MongoDB's 16 MB document limit for a large location. */
// const EXPORT_PAGE_SIZE = 20000;
// const EXPORT_MAX_PAGES = 1000;

// const BLANK = {
//   businessIds: [], location: [], groupId: '', subGroupId: '', itemId: [], supplierId: [], search: '',
//   qohMin: '', qohMax: '', rspMin: '', rspMax: '',
//   rateMin: '', rateMax: '', ageMin: '', ageMax: '', age: '',
//   designNo: '', supplierDescription: '',
//   noImage: false, zeroStock: false, barcodeNo: '', grcNo: '',
// };

// const IMAGE_REPORT_BLANK = {
//   location: '', groupId: '', subGroupId: '', itemId: '', supplierId: '', search: '',
//   qohMin: '', qohMax: '', rspMin: '', rspMax: '',
//   rateMin: '', rateMax: '', ageMin: '', ageMax: '', age: '',
// };

// const AGE_FILTERS = [
//   { value: '0-30', label: '0 - 30 Days', min: 0, max: 30 },
//   { value: '31-60', label: '31 - 60 Days', min: 31, max: 60 },
//   { value: '61-90', label: '61 - 90 Days', min: 61, max: 90 },
//   { value: '91-180', label: '91 - 180 Days', min: 91, max: 180 },
//   { value: '181+', label: '181+ Days', min: 181 },
// ];

// const LIBRARY_AGE_FILTERS = [
//   { value: 'fast', label: 'Fast (0–30 days)', short: 'Fast' },
//   { value: 'med', label: 'Med (31–90 days)', short: 'Med' },
//   { value: 'slow', label: 'Slow (91–180 days)', short: 'Slow' },
//   { value: 'old', label: 'Old (181–365 days)', short: 'Old' },
//   { value: 'older', label: 'Older (366+ days)', short: 'Older' },
// ];

// const AGE_BADGE_STYLES = {
//   Fast: 'bg-emerald-50 text-emerald-700 border-emerald-200',
//   Med: 'bg-sky-50 text-sky-700 border-sky-200',
//   Slow: 'bg-amber-50 text-amber-700 border-amber-200',
//   Old: 'bg-orange-50 text-orange-700 border-orange-200',
//   Older: 'bg-rose-50 text-rose-700 border-rose-200',
// };

// const safeText = (v, fallback = '—') => {
//   if (v === null || v === undefined) return fallback;
//   const t = String(v).trim();
//   if (!t || t === 'null' || t === 'undefined' || t === 'NaN') return fallback;
//   return t;
// };

// const formatCount = (v) => {
//   const n = Number(v);
//   return Number.isFinite(n) ? n.toLocaleString('en-IN') : '0';
// };

// function ageCategoryClient(days) {
//   if (days === null || days === undefined || days === '') return '';
//   const n = Number(days);
//   if (!Number.isFinite(n)) return '';
//   const d = Math.max(0, Math.round(n));
//   if (d <= 30) return 'Fast';
//   if (d <= 90) return 'Med';
//   if (d <= 180) return 'Slow';
//   if (d <= 365) return 'Old';
//   return 'Older';
// }
// /* price / quantity / age bounds - typed, not picked: the useful bounds are
//    numbers a person has in mind, and a picker of every value would be the
//    warehouse itself */
// // function Bound({ label, minKey, maxKey, f, set }) {
// //   return (
// //     <div className="min-w-0">
// //       <label className="mb-[5px] block text-[12.5px] text-ink">{label}</label>
// //       <div className="flex items-center gap-1.5">
// //         <input
// //           className="f-input"
// //           placeholder="Min"
// //           inputMode="decimal"
// //           value={f[minKey]}
// //           onChange={(e) => set(minKey, e.target.value)}
// //         />
// //         <span className="text-inkmuted">-</span>
// //         <input
// //           className="f-input"
// //           placeholder="Max"
// //           inputMode="decimal"
// //           value={f[maxKey]}
// //           onChange={(e) => set(maxKey, e.target.value)}
// //         />
// //       </div>
// //     </div>
// //   );
// // }

// function Bound({ label, minKey, maxKey, f, set, startEnd = false, compact = false, disabled = false, title = '', onEnter }) {
//   return (
//     <div className="min-w-0" title={title || undefined}>
//       <label className={compact ? 'mb-[2px] block truncate text-[11px] font-medium text-ink' : 'mb-[5px] block text-[12.5px] text-ink'}>
//         {label}
//       </label>
//       <div className="flex items-center gap-1">
//         <input
//           className={compact
//             ? 'f-input !h-[30px] !min-w-0 !px-2 !py-0.5 !text-[12px] disabled:cursor-not-allowed disabled:bg-[#f2f4f8] disabled:text-inkmuted'
//             : 'f-input'}
//           placeholder={startEnd ? 'Start' : compact ? 'From' : 'Min'}
//           inputMode="decimal"
//           disabled={disabled}
//           title={title || undefined}
//           value={disabled ? '' : f[minKey]}
//           onChange={(e) => set(minKey, e.target.value)}
//           onKeyDown={onEnter ? (e) => { if (e.key === 'Enter') onEnter(); } : undefined}
//         />
//         <span className="shrink-0 text-[11px] text-inkmuted">-</span>
//         <input
//           className={compact
//             ? 'f-input !h-[30px] !min-w-0 !px-2 !py-0.5 !text-[12px] disabled:cursor-not-allowed disabled:bg-[#f2f4f8] disabled:text-inkmuted'
//             : 'f-input'}
//           placeholder={startEnd ? 'End' : compact ? 'To' : 'Max'}
//           inputMode="decimal"
//           disabled={disabled}
//           title={title || undefined}
//           value={disabled ? '' : f[maxKey]}
//           onChange={(e) => set(maxKey, e.target.value)}
//           onKeyDown={onEnter ? (e) => { if (e.key === 'Enter') onEnter(); } : undefined}
//         />
//       </div>
//     </div>
//   );
// }

// function ReportField({ label, children, compact = false, title = '' }) {
//   return (
//     <div className="min-w-0" title={title || undefined}>
//       <label className={compact ? 'mb-[2px] block truncate text-[11px] font-medium text-ink' : 'mb-[5px] block text-[12.5px] text-ink'}>
//         {label}
//       </label>
//       {children}
//     </div>
//   );
// }

// function money(value) {
//   const n = Number(value);
//   return new Intl.NumberFormat('en-IN', {
//     style: 'currency',
//     currency: 'INR',
//     minimumFractionDigits: 2,
//     maximumFractionDigits: 2,
//   }).format(Number.isFinite(n) ? n : 0);
// }

// const NO_PHOTOS = [];
// const failedGalleryPhotos = new Map();
// const photoFailed = url => (failedGalleryPhotos.get(url) || 0) > Date.now();

// function GalleryCardPhoto({ card, onZoom, onHoverPreview }) {
//   const paths = useMemo(() => [...new Set((card.imageCandidates || NO_PHOTOS)
//     .flatMap(url => [url, getLocalFallbackImageUrl(url)]).filter(Boolean))], [card.imageCandidates]);
//   const [failed, setFailed] = useState(() => new Set());
//   const [loaded, setLoaded] = useState('');
//   const source = paths.find(url => !failed.has(url) && !photoFailed(url));
//   const label = safeText(card.itemName || card.itemCode, 'Product image');
//   const isReady = Boolean(source && loaded === source);

//   const showHover = (event) => {
//     if (!isReady || !onHoverPreview) return;
//     const rect = event.currentTarget.getBoundingClientRect();
//     const popupW = Math.min(360, window.innerWidth - 24);
//     const popupH = Math.min(430, window.innerHeight - 24);
//     const spaceRight = window.innerWidth - rect.right - 16;
//     const left = spaceRight >= popupW
//       ? rect.right + 12
//       : rect.left - 16 >= popupW
//         ? rect.left - popupW - 12
//         : Math.max(12, Math.min(rect.left, window.innerWidth - popupW - 12));
//     const top = Math.max(12, Math.min(rect.top, window.innerHeight - popupH - 12));
//     onHoverPreview({ card, src: source, label, left, top, width: popupW });
//   };

//   return (
//     <button
//       type="button"
//       disabled={!isReady}
//       aria-label={source ? `Preview image for ${label}` : `No image available for ${safeText(card.itemCode, '')}`}
//       onMouseEnter={showHover}
//       onMouseLeave={() => onHoverPreview?.(null)}
//       onClick={() => {
//         onHoverPreview?.(null);
//         onZoom({ ...card, imageUrl: source });
//       }}
//       style={{
//         position: 'relative',
//         display: 'flex',
//         aspectRatio: '4 / 5',
//         width: '100%',
//         flexShrink: 0,
//         alignItems: 'center',
//         justifyContent: 'center',
//         overflow: 'hidden',
//         backgroundColor: '#f4f3ef',
//         padding: 0,
//         border: 'none',
//         cursor: isReady ? 'pointer' : 'default',
//       }}
//     >
//       {source ? (
//         // eslint-disable-next-line @next/next/no-img-element
//         <img
//           key={source}
//           src={source}
//           alt={label}
//           loading="lazy"
//           decoding="async"
//           style={{
//             display: 'block',
//             width: '100%',
//             height: '100%',
//             objectFit: 'contain',
//             objectPosition: 'center',
//           }}
//           onLoad={() => setLoaded(source)}
//           onError={() => {
//             if (failedGalleryPhotos.size >= 1000) failedGalleryPhotos.delete(failedGalleryPhotos.keys().next().value);
//             failedGalleryPhotos.set(source, Date.now() + 300000);
//             setFailed(current => new Set([...current, source]));
//           }}
//         />
//       ) : (
//         <div
//           style={{
//             display: 'flex',
//             height: '100%',
//             width: '100%',
//             flexDirection: 'column',
//             alignItems: 'center',
//             justifyContent: 'center',
//             gap: '4px',
//             borderRadius: '4px',
//             border: '1px dashed #cbd3dd',
//             backgroundColor: '#f7f8fa',
//             padding: '8px',
//             textAlign: 'center',
//             color: '#7b8797',
//           }}
//         >
//           <span style={{ wordBreak: 'break-all', fontSize: '12px', fontWeight: 700 }}>{safeText(card.itemCode, 'Product image')}</span>
//           <span style={{ fontSize: '11px' }}>Image not available</span>
//         </div>
//       )}
//     </button>
//   );
// }

// function Card({
//   card, onOpen, onZoom, onHoverPreview, showSupplier = false, compact = false,
//   canViewPurchasePricing = true, canViewSupplierDescription = false,
// }) {
//   const img = useImageWithFallback(compact ? '' : card.imageUrl);
//   const showImage = !img.failed;
//   const ageDays = card.age === null || card.age === undefined || !Number.isFinite(Number(card.age))
//     ? null
//     : Math.max(0, Math.round(Number(card.age)));
//   const ageCat = card.ageCategory || ageCategoryClient(ageDays);
//   const ageBadge = AGE_BADGE_STYLES[ageCat] || 'bg-slate-50 text-slate-600 border-slate-200';
//   const groupLabel = [safeText(card.groupName, ''), safeText(card.subGroupName, '')].filter(Boolean).join(' / ');
//   const hasOffer = Number.isFinite(Number(card.offerPrice)) && Number(card.offerPrice) > 0;
//   return (
//     <article className={`min-w-0 overflow-hidden rounded-xl border border-line bg-white text-left shadow-sm transition hover:border-brand hover:shadow-md ${compact ? 'flex h-full flex-col' : ''}`}>
//       {compact ? <GalleryCardPhoto key={JSON.stringify(card.imageCandidates || NO_PHOTOS)} card={card} onZoom={onZoom} onHoverPreview={onHoverPreview} /> : <button
//         type="button"
//         onClick={() => showImage && onZoom({ ...card, imageUrl: img.src })}
//         disabled={!showImage}
//         aria-label={showImage ? `Preview image for ${card.itemName || card.itemCode}` : `No image available for ${card.itemCode}`}
//         className="group relative block h-[360px] w-full shrink-0 overflow-hidden bg-[#f4f3ef] p-3 sm:h-[400px] lg:h-[450px]"
//       >
//         {showImage ? (
//           // eslint-disable-next-line @next/next/no-img-element
//           <img
//             src={img.src}
//             alt={card.itemName || card.itemCode}
//             loading="lazy"
//             decoding="async"
//             className="h-full w-full rounded-lg object-contain transition-transform duration-300 group-hover:scale-[1.02]"
//             onError={img.onError}
//             onLoad={img.onLoad}
//           />
//         ) : (
//           <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-[#cbd3dd] bg-[#f7f8fa] text-[#7b8797]">
//             <span className="text-2xl font-bold">{card.itemCode || 'Product image'}</span>
//             <span className="text-sm">Image not available</span>
//           </div>
//         )}
//         {showImage ? (
//           <span className="absolute bottom-5 right-5 rounded-full bg-black/65 px-3 py-1.5 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">
//             Click to enlarge
//           </span>
//         ) : null}
//       </button>}

//       {compact ? (
//         <div className="flex flex-1 flex-col gap-1 p-2">
//           <div className="flex items-start justify-between gap-1">
//             <span className="min-w-0 truncate text-[10.5px] font-semibold uppercase tracking-wide text-inkmuted" title={groupLabel}>
//               {groupLabel || '—'}
//             </span>
//             {ageCat ? (
//               <span className={`shrink-0 rounded border px-1.5 py-[1px] text-[10px] font-bold leading-tight ${ageBadge}`}>
//                 {ageCat}
//               </span>
//             ) : null}
//           </div>

//           <div className="min-w-0">
//             <div className="flex items-center justify-between gap-1">
//               <span className="truncate font-mono text-[11px] font-bold text-ink" title={safeText(card.barcodeNo, '')}>
//                 {safeText(card.barcodeNo)}
//               </span>
//               <span className="shrink-0 truncate text-[10.5px] font-bold text-brand" title={safeText(card.itemCode, '')}>
//                 {safeText(card.itemCode)}
//               </span>
//             </div>
//             <p className="truncate text-[11px] font-medium text-ink" title={safeText(card.itemName, '')}>
//               {safeText(card.itemName || card.itemCode)}
//             </p>
//           </div>

//           <div className="flex items-center justify-between gap-1 rounded bg-[#f5f8fc] px-1.5 py-1 text-[11px]">
//             <span className="font-extrabold text-ink">
//               {formatCount(card.qoh)} <span className="text-[10px] font-bold">{safeText(card.uom, 'PC')}</span>
//             </span>
//             <span className="shrink-0 text-[10.5px] font-semibold text-inkmuted">
//               {ageDays === null ? '—' : `${ageDays} d`}
//             </span>
//           </div>

//           <dl className="space-y-[3px] border-t border-line pt-1 text-[10.5px] leading-tight">
//             <div className="flex items-center justify-between gap-1">
//               <dt className="shrink-0 text-inkmuted">RSP</dt>
//               <dd className="truncate text-right font-semibold text-ink">{money(card.rsp)}</dd>
//             </div>
//             {hasOffer ? (
//               <div className="flex items-center justify-between gap-1">
//                 <dt className="shrink-0 text-emerald-700">Offer</dt>
//                 <dd className="truncate text-right font-bold text-emerald-700">{money(card.offerPrice)}</dd>
//               </div>
//             ) : null}
//             {canViewPurchasePricing && (
//               <>
//                 <div className="flex items-center justify-between gap-1">
//                   <dt className="shrink-0 text-inkmuted">Pur. Rate</dt>
//                   <dd className="truncate text-right font-semibold text-ink">{money(card.purchaseRate)}</dd>
//                 </div>
//                 <div className="flex items-center justify-between gap-1">
//                   <dt className="shrink-0 text-inkmuted">Stock Val</dt>
//                   <dd className="truncate text-right font-bold text-ink">{money(card.stockValue)}</dd>
//                 </div>
//                 <div className="flex items-center justify-between gap-1">
//                   <dt className="shrink-0 text-inkmuted">Cost Price Code</dt>
//                   <dd className="truncate text-right font-mono font-bold text-ink" title={safeText(card.costPriceCode, '')}>
//                     {safeText(card.costPriceCode)}
//                   </dd>
//                 </div>
//                 <div className="flex items-center justify-between gap-1">
//                   <dt className="shrink-0 text-inkmuted">Sup. Code</dt>
//                   <dd className="truncate text-right font-medium text-ink" title={safeText(card.supplierCode, '')}>
//                     {safeText(card.supplierCode)}
//                   </dd>
//                 </div>
//               </>
//             )}
//             <div className="flex items-center justify-between gap-1">
//               <dt className="shrink-0 text-inkmuted">Design No.</dt>
//               <dd className="truncate text-right font-medium text-ink" title={safeText(card.designNo, '')}>
//                 {safeText(card.designNo)}
//               </dd>
//             </div>
//             <div className="flex items-center justify-between gap-1">
//               <dt className="shrink-0 text-inkmuted">GRC No.</dt>
//               <dd className="truncate text-right font-medium text-ink" title={safeText(card.grcNo, '')}>
//                 {safeText(card.grcNo)}
//               </dd>
//             </div>
//             {canViewSupplierDescription && (
//               <div className="flex items-start justify-between gap-1">
//                 <dt className="shrink-0 text-inkmuted">Sup. Desc</dt>
//                 <dd className="min-w-0 truncate text-right text-ink" title={safeText(card.supplierDescription, '')}>
//                   {safeText(card.supplierDescription)}
//                 </dd>
//               </div>
//             )}
//             <div className="flex items-center justify-between gap-1">
//               <dt className="shrink-0 text-inkmuted">Location</dt>
//               <dd className="min-w-0 truncate text-right font-medium text-ink" title={safeText(card.locationName, '')}>
//                 {safeText(card.locationName)}
//               </dd>
//             </div>
//             <div className="flex items-start justify-between gap-1">
//               <dt className="shrink-0 text-inkmuted">Print Desc</dt>
//               <dd className="min-w-0 truncate text-right text-ink" title={safeText(card.printDescription, '')}>
//                 {safeText(card.printDescription)}
//               </dd>
//             </div>
//           </dl>

//           <button type="button" className="btn mt-auto w-full justify-center !px-2 !py-1 !text-[11px]" onClick={() => onOpen(card)}>
//             View stock units
//           </button>
//         </div>
//       ) : (
//         <div className="space-y-4 p-4 sm:p-5">
//           <section>
//             <div className="text-xs font-bold uppercase tracking-[0.12em] text-brand">
//               {card.itemCode || 'Item code unavailable'}
//             </div>
//             <h3 className="mt-1 break-words text-lg font-bold leading-snug text-ink" title={card.itemName}>
//               {card.itemName || card.itemCode || '(untitled)'}
//             </h3>
//             {(card.groupName || card.subGroupName) ? (
//               <p className="mt-1 break-words text-sm text-inkmuted">
//                 {[card.groupName, card.subGroupName].filter(Boolean).join(' / ')}
//               </p>
//             ) : null}
//           </section>

//           <section className="border-t border-line pt-4">
//             <div className="mb-2 flex items-center justify-between gap-2">
//               <h4 className="text-xs font-bold uppercase tracking-wide text-inkmuted">Barcode</h4>
//               {card.barcodeNo ? (
//                 <span className="break-all text-right font-mono text-xs font-semibold text-ink">{card.barcodeNo}</span>
//               ) : null}
//             </div>
//             {card.barcodeValue ? (
//               <div className="rounded-md border border-line bg-white px-2 py-2">
//                 <BarcodeSvg
//                   value={card.barcodeValue}
//                   height={48}
//                   width={1.5}
//                   quietZone={10}
//                   className="block h-[64px] w-full"
//                 />
//                 {card.barcodeValue !== card.barcodeNo ? (
//                   <p className="mt-1 break-all text-center font-mono text-[11px] text-inkmuted">{card.barcodeValue}</p>
//                 ) : null}
//               </div>
//             ) : (
//               <p className="rounded-md bg-[#f7f8fa] px-3 py-4 text-center text-sm text-inkmuted">Barcode Not Available</p>
//             )}
//           </section>

//           {showSupplier ? (
//             <section className="border-t border-line pt-4">
//               <h4 className="text-xs font-bold uppercase tracking-wide text-inkmuted">Supplier</h4>
//               {card.suppliers?.length ? (
//                 <div className="mt-2 space-y-2">
//                   {card.suppliers.map((supplier) => (
//                     <div key={supplier.id || supplier.code || supplier.name} className="min-w-0">
//                       <p className="break-words text-sm font-semibold text-ink">{supplier.name || 'Supplier name unavailable'}</p>
//                       {supplier.code ? <p className="text-xs text-inkmuted">Code: {supplier.code}</p> : null}
//                       {supplier.number ? <p className="text-xs text-inkmuted">Phone: {supplier.number}</p> : null}
//                     </div>
//                   ))}
//                 </div>
//               ) : (
//                 <p className="mt-2 text-sm text-inkmuted">Supplier Not Assigned</p>
//               )}
//             </section>
//           ) : null}

//           <section className="border-t border-line pt-4">
//             <div className="mb-3 rounded-lg bg-[#f5f8fc] px-4 py-3">
//               <p className="text-xs font-bold uppercase tracking-wide text-inkmuted">Current stock</p>
//               <p className="mt-1 text-2xl font-extrabold text-ink">
//                 {Number(card.qoh).toLocaleString('en-IN')} <span className="text-base font-bold">{card.uom || 'PC'}</span>
//               </p>
//             </div>
//             <dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
//               <dt className="text-inkmuted">Purchase Rate</dt>
//               <dd className="text-right font-semibold text-ink">{money(card.purchaseRate)}</dd>
//               <dt className="text-inkmuted">RSP / Selling Price</dt>
//               <dd className="text-right font-semibold text-ink">{money(card.rsp)}</dd>
//               <dt className="text-inkmuted">Stock Value</dt>
//               <dd className="text-right font-bold text-ink">{money(card.stockValue)}</dd>
//               <dt className="text-inkmuted">Stock Age</dt>
//               <dd className="text-right font-semibold text-ink">{card.age === null ? '—' : `${card.age} days`}</dd>
//             </dl>
//           </section>

//           <button type="button" className="btn w-full justify-center" onClick={() => onOpen(card)}>
//             View stock units
//           </button>
//         </div>
//       )}
//     </article>
//   );
// }

// // function UnitsDrawer({ card, business, onClose }) {
// //   const [state, setState] = useState({ loading: true, units: [], note: '', error: '' });

// //   useEffect(() => {
// //     let off = false;
// //     const q = new URLSearchParams({ units: '1', itemCode: card.itemCode || '', business: business || '' });
// //     if (card.itemId) q.set('itemId', card.itemId);
// //     fetch('/api/reports/stock-gallery?' + q.toString(), { cache: 'no-store' })
// //       .then(async (r) => {
// //         const d = await r.json().catch(() => ({}));
// //         if (off) return;
// //         if (!r.ok) { setState({ loading: false, units: [], note: '', error: d.error || 'Could not open that item.' }); return; }
// //         setState({ loading: false, units: d.units || [], note: d.note || '', error: '' });
// //       })
// //       .catch(() => { if (!off) setState({ loading: false, units: [], note: '', error: 'Could not reach the server.' }); });
// //     return () => { off = true; };
// //   }, [card.itemCode, card.itemId, business]);

// //   return (
// //     <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
// //       <div
// //         className="h-full w-full max-w-[560px] overflow-auto bg-white p-4"
// //         onClick={(e) => e.stopPropagation()}
// //       >
// //         <div className="mb-3 flex items-start gap-2">
// //           <div className="min-w-0">
// //             <h3 className="truncate text-[15px] font-bold text-ink">{card.itemName || card.itemCode}</h3>
// //             <p className="text-[12.5px] text-inkmuted">
// //               {card.itemCode} - {card.qoh} in stock, {card.stockValue.toFixed(2)} value
// //             </p>
// //           </div>
// //           <span className="flex-1" />
// //           <button type="button" className="btn" onClick={onClose}>
// //             <Icon name="x" size={13} /> Close
// //           </button>
// //         </div>
// //         {state.error && <div className="flash flash-err">{state.error}</div>}
// //         {state.loading ? (
// //           <div className="dt-empty"><span className="spin" /></div>
// //         ) : (
// //           <table className="dt">
// //             <thead>
// //               <tr>
// //                 <th>Barcode</th>
// //                 <th className="text-right">Qty</th>
// //                 <th className="text-right">Cost</th>
// //                 <th className="text-right">RSP</th>
// //                 <th className="text-right">Age</th>
// //                 <th>Received</th>
// //               </tr>
// //             </thead>
// //             <tbody>
// //               {state.units.length === 0 && (
// //                 <tr><td colSpan={6} className="dt-empty">No units in stock.</td></tr>
// //               )}
// //               {state.units.map((u) => (
// //                 <tr key={u.barcodeNo}>
// //                   <td>{u.barcodeNo}</td>
// //                   <td className="text-right">{u.qty}</td>
// //                   <td className="text-right">{u.cost.toFixed(2)}</td>
// //                   <td className="text-right">{u.rsp.toFixed(2)}</td>
// //                   <td className="text-right">{u.age === null ? '-' : u.age}</td>
// //                   <td>{u.stockDate ? String(u.stockDate).slice(0, 10) : '-'}</td>
// //                 </tr>
// //               ))}
// //             </tbody>
// //           </table>
// //         )}
// //         {state.note && <p className="mt-2 text-[12.5px] text-inkmuted">{state.note}</p>}
// //       </div>
// //     </div>
// //   );
// // }



// function UnitsDrawer({
//   card, business, location, finYear, allLocations, zeroStock = false, grcNo = '', stockImageReport, canViewPurchasePricing = true, onClose,
// }) {
//   const [state, setState] = useState({ loading: true, units: [], note: '', error: '' });
//   const showCost = stockImageReport || canViewPurchasePricing;

//   useEffect(() => {
//     let off = false;
//     const q = new URLSearchParams({
//       units: '1',
//       itemCode: card.itemCode || '',
//       business: stockImageReport ? (business || '') : (card.businessId || business || ''),
//       location: location || '',
//       finYear: finYear || '',
//     });
//     if (allLocations) q.set('allLocations', '1');
//     if (!stockImageReport && zeroStock) q.set('zeroStock', '1');
//     if (!stockImageReport && String(grcNo || '').trim()) q.set('grcNo', String(grcNo).trim());
//     if (stockImageReport) q.set('screen', 'stock-image');
//     if (stockImageReport) {
//       if (card.itemId) q.set('itemId', card.itemId);
//     } else {
//       if (card.barcodeNo) q.set('barcodeNo', card.barcodeNo);
//       if (card.stockRowId) q.set('stockRowId', card.stockRowId);
//       q.set('stockLocationId', card.locationId || '');
//       q.set('stockUom', card.uom || 'PC');
//     }
//     fetch('/api/reports/stock-gallery?' + q.toString(), { cache: 'no-store' })
//       .then(async (r) => {
//         const d = await r.json().catch(() => ({}));
//         if (off) return;
//         if (!r.ok) { setState({ loading: false, units: [], note: '', error: d.error || 'Could not open that item.' }); return; }
//         setState({ loading: false, units: d.units || [], note: d.note || '', error: '' });
//       })
//       .catch(() => { if (!off) setState({ loading: false, units: [], note: '', error: 'Could not reach the server.' }); });
//     return () => { off = true; };
//   }, [card.itemCode, card.itemId, card.barcodeNo, card.stockRowId, card.businessId, card.locationId, card.uom, business, location, finYear, allLocations, zeroStock, grcNo, stockImageReport]);

//   return (
//     <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
//       <div
//         className="h-full w-full max-w-[620px] overflow-auto bg-white p-4"
//         onClick={(e) => e.stopPropagation()}
//       >
//         <div className="mb-3 flex items-start gap-2">
//           <div className="min-w-0">
//             <h3 className="truncate text-[15px] font-bold text-ink">{safeText(card.itemName || card.itemCode)}</h3>
//             <p className="text-[12.5px] text-inkmuted">
//               {stockImageReport
//                 ? `${card.itemCode} - ${card.qoh} in stock, ${Number(card.stockValue || 0).toFixed(2)} value`
//                 : `${safeText(card.itemCode, '')}${card.barcodeNo ? ` - ${card.barcodeNo}` : ''} - ${formatCount(card.qoh)} ${safeText(card.uom, 'PC')} in stock${showCost ? `, ${Number(card.stockValue || 0).toFixed(2)} value` : ''}${card.locationName ? ` - ${card.locationName}` : ''}`}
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
//           <div className={!stockImageReport ? 'overflow-x-auto' : ''}>
//           <table className={stockImageReport ? 'dt' : 'dt min-w-[640px]'}>
//             <thead>
//               <tr>
//                 <th>Barcode</th>
//                 {!stockImageReport && <th>GRC No</th>}
//                 {!stockImageReport && <th>Batch</th>}
//                 <th className="text-right">Qty / UOM</th>
//                 {showCost && <th className="text-right">Cost</th>}
//                 {!stockImageReport && showCost && <th className="text-right">Value</th>}
//                 <th className="text-right">RSP</th>
//                 <th className="text-right">Age</th>
//                 {!stockImageReport && <th>Location</th>}
//                 <th>Received</th>
//               </tr>
//             </thead>
//             <tbody>
//               {state.units.length === 0 && (
//                 <tr><td colSpan={stockImageReport ? 6 : (showCost ? 10 : 8)} className="dt-empty">No units in stock.</td></tr>
//               )}
//               {state.units.map((u) => (
//                 <tr key={u.id || `${u.barcodeNo}-${u.stockDate || ''}`}>
//                   <td>{safeText(u.barcodeNo)}</td>
//                   {!stockImageReport && <td>{safeText(u.grcNo, '-')}</td>}
//                   {!stockImageReport && <td>{safeText(u.batchNo, '-')}</td>}
//                   <td className="text-right">{u.qty} {safeText(u.uom, 'PC')}</td>
//                   {showCost && <td className="text-right">{Number(u.cost || 0).toFixed(2)}</td>}
//                   {!stockImageReport && showCost && <td className="text-right">{Number(u.value || 0).toFixed(2)}</td>}
//                   <td className="text-right">{Number(u.rsp || 0).toFixed(2)}</td>
//                   <td className="text-right">{u.age === null || u.age === undefined ? '-' : u.age}</td>
//                   {!stockImageReport && <td>{u.locationName || u.locationId || 'Unassigned'}</td>}
//                   <td>{u.stockDate ? String(u.stockDate).slice(0, 10) : '-'}</td>
//                 </tr>
//               ))}
//             </tbody>
//             {!stockImageReport && state.units.length > 0 && (
//               <tfoot>
//                 <tr className="font-bold">
//                   <td colSpan={3}>Total</td>
//                   <td className="text-right">
//                     {state.units.reduce((total, unit) => total + Number(unit.qty || 0), 0)
//                       .toLocaleString('en-IN', { maximumFractionDigits: 2 })} {safeText(card.uom, 'PC')}
//                   </td>
//                   {showCost && <td />}
//                   {showCost && (
//                     <td className="text-right">
//                       {state.units.reduce((total, unit) => total + Number(unit.value || 0), 0).toFixed(2)}
//                     </td>
//                   )}
//                   <td colSpan={4} />
//                 </tr>
//               </tfoot>
//             )}
//           </table>
//           </div>
//         )}
//         {state.note && <p className="mt-2 text-[12.5px] text-inkmuted">{state.note}</p>}
//       </div>
//     </div>
//   );
// }

// // export default function StockGallery() {
// //   const { business, location, finYear, isLocationLocked } = useScope();

// //   const [draft, setDraft] = useState(BLANK);
// //   const [applied, setApplied] = useState(BLANK);
// //   const [sort, setSort] = useState('value');
// //   const [page, setPage] = useState(1);
// //   const [perPage, setPerPage] = useState(24);
// //   const [data, setData] = useState(null);
// //   const [loading, setLoading] = useState(false);
// //   const [error, setError] = useState('');
// //   const [open, setOpen] = useState(null);

// //   const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

// //   const locations = useOptions('companylocations', '', Boolean(business));
// //   const groups = useOptions('product/group', '', Boolean(business));
// //   const items = useOptions('item', '', Boolean(business));
// //   const suppliers = useOptions('supplier', '', Boolean(business));

// //   const query = useCallback((pg) => {
// //     const q = new URLSearchParams({
// //       business: business || '',
// //       location: location || '',
// //       finYear: finYear || '',
// //       page: String(pg),
// //       perPage: String(perPage),
// //       sort,
// //     });
// //     /* the screen's own Location filter says All Locations */
// //     if (!applied.location) q.set('allLocations', '1');
// //     Object.entries(applied).forEach(([k, v]) => {
// //       if (Array.isArray(v)) { if (v.length) q.set(k, v.join(',')); }
// //       else if (String(v || '').trim()) q.set(k, v);
// //     });
// //     return q.toString();
// //   }, [business, location, finYear, page, perPage, sort, applied]);

// //   useEffect(() => {
// //     if (!business) { setData(null); return undefined; }
// //     let off = false;
// //     setLoading(true);
// //     setError('');
// //     fetch('/api/reports/stock-gallery?' + query(page), { cache: 'no-store' })
// //       .then(async (r) => {
// //         const d = await r.json().catch(() => ({}));
// //         if (off) return;
// //         if (!r.ok) { setError(d.error || 'Could not run that report.'); setData(null); return; }
// //         setData(d);
// //       })
// //       .catch(() => { if (!off) { setError('Could not reach the server.'); setData(null); } })
// //       .finally(() => { if (!off) setLoading(false); });
// //     return () => { off = true; };
// //   }, [business, query, page]);

// //   const cards = data?.sections?.[0]?.rows || [];
// //   const total = Number(data?.total) || 0;
// //   const pages = Number(data?.pages) || 1;
// //   const shown = Math.max(0, Math.min(perPage, total - (page - 1) * perPage));

// //   function search() {
// //     setApplied({ ...draft });
// //     setPage(1);
// //   }
// //   function reset() {
// //     setDraft(BLANK);
// //     setApplied(BLANK);
// //     setSort('value');
// //     setPage(1);
// //   }

// //   function exportCsv() {
// //     const headers = ['Item Code', 'Item Name', 'Group', 'Sub Group', 'Supplier', 'QOH', 'Purchase Rate', 'RSP', 'Stock Value', 'Age'];
// //     const rows = cards.map((c) => [
// //       c.itemCode, c.itemName, c.groupName, c.subGroupName, c.supplier,
// //       c.qoh, c.purchaseRate.toFixed(2), c.rsp.toFixed(2), c.stockValue.toFixed(2),
// //       c.age === null ? '' : c.age,
// //     ]);
// //     download('stock-gallery.csv', toCsv(headers, rows), 'text/csv');
// //   }

// //   const tiles = useMemo(() => ([
// //     { label: 'Total Products', value: fmt('count', data?.tiles?.totalProducts ?? 0) },
// //     { label: 'Total Quantity', value: fmt('amount', data?.tiles?.totalQty ?? 0) },
// //     { label: 'Total Stock Value', value: fmt('amount', data?.tiles?.totalValue ?? 0) },
// //   ]), [data]);

// //   return (
// //     <>
// //       <div className="mb-3">
// //         <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
// //           <Icon name="grid" size={18} /> Stock Gallery View
// //         </h2>
// //         <p className="text-[13px] text-inkmuted">
// //           Every item currently in stock, as a card - quantity, cost, RSP, value and age, with its own photo where one exists.
// //         </p>
// //       </div>

// //       <div className="card">
// //         <div className="card-body">
// //           {error && <div className="flash flash-err">{error}</div>}
// //           {!business && <div className="flash flash-err">Select a business in the top bar.</div>}

// //           <div className="grid grid-cols-1 gap-x-5 gap-y-3 md:grid-cols-2 xl:grid-cols-4">
// //             <div>
// //               <label className="mb-[5px] block text-[12.5px] text-ink">Business Location</label>
// //               <MultiSelect
// //                 mode="single"
// //                 options={locations.options}
// //                 loading={locations.loading}
// //                 value={draft.location}
// //                 placeholder="All Locations"
// //                 onChange={(v) => set('location', v)}
// //               />
// //             </div>
// //             <div>
// //               <label className="mb-[5px] block text-[12.5px] text-ink">Group / Sub Group</label>
// //               <MultiSelect
// //                 mode="single"
// //                 options={groups.options}
// //                 loading={groups.loading}
// //                 value={draft.groupId}
// //                 placeholder="All Groups"
// //                 onChange={(v) => set('groupId', v)}
// //               />
// //             </div>
// //             <div>
// //               <label className="mb-[5px] block text-[12.5px] text-ink">Items</label>
// //               <MultiSelect
// //                 mode="multi"
// //                 options={items.options}
// //                 loading={items.loading}
// //                 value={draft.itemId}
// //                 placeholder="Type to search"
// //                 onChange={(v) => set('itemId', v)}
// //               />
// //             </div>
// //             <div>
// //               <label className="mb-[5px] block text-[12.5px] text-ink">Supplier</label>
// //               <MultiSelect
// //                 mode="multi"
// //                 options={suppliers.options}
// //                 loading={suppliers.loading}
// //                 value={draft.supplierId}
// //                 placeholder="Type to search"
// //                 onChange={(v) => set('supplierId', v)}
// //               />
// //             </div>
// //             <Bound label="QOH" minKey="qohMin" maxKey="qohMax" f={draft} set={set} />
// //             <Bound label="RSP" minKey="rspMin" maxKey="rspMax" f={draft} set={set} />
// //             <Bound label="Purchase Rate" minKey="rateMin" maxKey="rateMax" f={draft} set={set} />
// //             <Bound label="Age (days)" minKey="ageMin" maxKey="ageMax" f={draft} set={set} />
// //             <div className="md:col-span-2">
// //               <label className="mb-[5px] block text-[12.5px] text-ink">Search</label>
// //               <input
// //                 className="f-input"
// //                 placeholder="Item code, name or barcode"
// //                 value={draft.search}
// //                 onChange={(e) => set('search', e.target.value)}
// //                 onKeyDown={(e) => { if (e.key === 'Enter') search(); }}
// //               />
// //             </div>
// //           </div>

// //           <div className="mt-4 flex items-center gap-2">
// //             <span className="flex-1" />
// //             <button type="button" className="btn" onClick={reset}>
// //               <Icon name="refresh" size={14} /> Reset
// //             </button>
// //             <button type="button" className="btn btn-primary" onClick={search} disabled={loading}>
// //               {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
// //             </button>
// //           </div>
// //         </div>
// //       </div>

// //       <div className="mb-3 mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
// //         {tiles.map((t) => (
// //           <div key={t.label} className="rounded-lg border border-line bg-white px-3 py-3">
// //             <small className="block text-[11.5px] uppercase tracking-wide text-[#5d6b83]">{t.label}</small>
// //             <b className="text-[20px]">{t.value}</b>
// //           </div>
// //         ))}
// //       </div>

// //       <div className="mb-3 flex flex-wrap items-center gap-2.5">
// //         <span className="text-[13.5px] font-semibold">Total Products {total}</span>
// //         <span className="flex-1" />
// //         <label className="flex items-center gap-2 text-[12.5px] text-inkmuted">
// //           Sort
// //           <select
// //             className="f-input !w-[220px]"
// //             value={sort}
// //             onChange={(e) => { setSort(e.target.value); setPage(1); }}
// //           >
// //             {SORTS.map((o) => <option key={o.k} value={o.k}>{o.label}</option>)}
// //           </select>
// //         </label>
// //         <button type="button" className="btn" onClick={exportCsv} disabled={!cards.length}>
// //           <Icon name="file" size={14} /> Export CSV
// //         </button>
// //       </div>

// //       {loading && <div className="card"><div className="card-body dt-empty"><span className="spin" /></div></div>}

// //       {!loading && cards.length === 0 && (
// //         <div className="card"><div className="card-body dt-empty">No data found</div></div>
// //       )}

// //       {!loading && cards.length > 0 && (
// //         <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
// //           {cards.map((c) => (
// //             <Card key={(c.itemId || c.itemCode) + '|' + c.itemName} card={c} onOpen={setOpen} />
// //           ))}
// //         </div>
// //       )}

// //       {data && (
// //         <NumberedPager
// //           page={Number(data.page) || 1}
// //           pages={pages}
// //           total={total}
// //           shown={shown}
// //           perPage={perPage}
// //           onPage={(n) => setPage(n)}
// //           onPerPage={(n) => { setPerPage(n); setPage(1); }}
// //         />
// //       )}

// //       {open && <UnitsDrawer card={open} business={business} onClose={() => setOpen(null)} />}
// //     </>
// //   );
// // }


// export default function StockGallery({ stockImageReport = false }) {
//   const { user, business, location, finYear, isLocationLocked } = useScope();
//   const isRoleAdmin = ADMIN_PRICING_ROLES.has(String(user?.role || '').trim());
//   const isRoleCashier = String(user?.role || '').trim() === 'Cashier';

//   const [meta, setMeta] = useState({
//     loaded: false,
//     businesses: [],
//     locations: [],
//     canViewPurchasePricing: isRoleAdmin,
//     canViewSupplierDescription: isRoleAdmin,
//   });
//   const canViewPurchasePricing = !isRoleCashier
//     && (stockImageReport || (meta.loaded ? Boolean(meta.canViewPurchasePricing) : isRoleAdmin));
//   const canViewSupplierDescription = !stockImageReport && !isRoleCashier
//     && (meta.loaded ? Boolean(meta.canViewSupplierDescription) : isRoleAdmin);

//   const [draft, setDraft] = useState(stockImageReport ? IMAGE_REPORT_BLANK : BLANK);
//   const [applied, setApplied] = useState(stockImageReport ? null : BLANK);
//   const [sort, setSort] = useState(stockImageReport || isRoleAdmin ? 'value' : 'qoh');
//   const [page, setPage] = useState(1);
//   const [perPage, setPerPage] = useState(24);
//   const [response, setData] = useState(null);
//   const [responseQuery, setResponseQuery] = useState('');
//   const [loading, setLoading] = useState(false);
//   const [error, setError] = useState('');
//   const [open, setOpen] = useState(null);
//   const [preview, setPreview] = useState(null);
//   const [hoverPreview, setHoverPreview] = useState(null);
//   const [previewZoomed, setPreviewZoomed] = useState(false);
//   const [exporting, setExporting] = useState('');

//   const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

//   /* Load authorized companies & locations locally for Library (never mutates topbar scope). */
//   useEffect(() => {
//     if (stockImageReport) return undefined;
//     let off = false;
//     fetch('/api/reports/stock-gallery?meta=1', { cache: 'no-store' })
//       .then(async (r) => {
//         const d = await r.json().catch(() => ({}));
//         if (off) return;
//         if (!r.ok) {
//           setMeta((cur) => ({
//             ...cur,
//             loaded: true,
//             canViewPurchasePricing: isRoleAdmin,
//             canViewSupplierDescription: isRoleAdmin,
//           }));
//           return;
//         }
//         setMeta({
//           loaded: true,
//           businesses: Array.isArray(d.businesses) ? d.businesses : [],
//           locations: Array.isArray(d.locations) ? d.locations : [],
//           canViewPurchasePricing: Boolean(d.canViewPurchasePricing),
//           canViewSupplierDescription: Boolean(d.canViewSupplierDescription),
//         });
//       })
//       .catch(() => {
//         if (!off) {
//           setMeta((cur) => ({
//             ...cur,
//             loaded: true,
//             canViewPurchasePricing: isRoleAdmin,
//             canViewSupplierDescription: isRoleAdmin,
//           }));
//         }
//       });
//     return () => { off = true; };
//   }, [stockImageReport, isRoleAdmin, user?.role]);

//   /* Clear restricted pricing filter values & sort immediately if role cannot view pricing. */
//   useEffect(() => {
//     if (stockImageReport || canViewPurchasePricing) return;
//     setDraft((cur) => (
//       cur.rateMin || cur.rateMax
//         ? { ...cur, rateMin: '', rateMax: '' }
//         : cur
//     ));
//     setApplied((cur) => (
//       cur && (cur.rateMin || cur.rateMax)
//         ? { ...cur, rateMin: '', rateMax: '' }
//         : cur
//     ));
//     setSort((cur) => (['value', 'rate'].includes(cur) ? 'qoh' : cur));
//   }, [stockImageReport, canViewPurchasePricing]);

//   const availableLocations = useMemo(() => {
//     if (stockImageReport) return [];
//     const picked = Array.isArray(draft.businessIds) ? draft.businessIds : [];
//     if (!picked.length) return meta.locations;
//     const setIds = new Set(picked.map(String));
//     return meta.locations.filter((loc) => setIds.has(String(loc.businessId)));
//   }, [stockImageReport, draft.businessIds, meta.locations]);

//   const locations = useOptions('companylocations', '', Boolean(stockImageReport && business));
//   const groups = useOptions(
//     'product/group-parent',
//     '',
//     Boolean(stockImageReport ? business : true),
//   );
//   const subgroups = useOptions(
//     'product/group',
//     '',
//     Boolean((!stockImageReport || business) && draft.groupId),
//     draft.groupId ? { parentId: draft.groupId } : null,
//   );
//   const items = useOptions(
//     stockImageReport ? 'item' : 'item-code',
//     '',
//     Boolean(stockImageReport ? business : true),
//     draft.subGroupId
//       ? { groupId: draft.subGroupId }
//       : draft.groupId
//         ? (stockImageReport ? { parentGroupId: draft.groupId } : { groupId: draft.groupId })
//         : null,
//   );
//   const uniqueLabelOptions = useCallback((list) => {
//     const seen = new Set();
//     const out = [];
//     for (const opt of list || []) {
//       const label = String(opt?.label || '').trim();
//       if (!label) continue;
//       const key = label.toLowerCase();
//       if (seen.has(key)) continue;
//       seen.add(key);
//       out.push({ ...opt, label });
//     }
//     return out;
//   }, []);
//   const libraryGroupOptions = useMemo(
//     () => (stockImageReport ? groups.options : uniqueLabelOptions(groups.options)),
//     [stockImageReport, groups.options, uniqueLabelOptions],
//   );
//   const supplierCodeOnly = !stockImageReport && !canViewPurchasePricing;
//   const suppliersRaw = useOptions(
//     'supplier',
//     '',
//     Boolean(stockImageReport ? business : true),
//     !stockImageReport
//       ? (supplierCodeOnly ? { codeOnly: '1', all: '1' } : { all: '1' })
//       : null,
//   );
//   const supplierOptions = useMemo(() => {
//     if (stockImageReport) return suppliersRaw.options;
//     if (supplierCodeOnly) {
//       return suppliersRaw.options.flatMap((o) => {
//         const code = String(o.code || '').trim();
//         return code ? [{ value: code, label: `[${code}]` }] : [];
//       });
//     }
//     return suppliersRaw.options.map((o) => ({
//       ...o,
//       label: o.code ? `${o.name || o.label} [${o.code}]` : (o.name || o.label),
//     }));
//   }, [stockImageReport, supplierCodeOnly, suppliersRaw.options]);

//   const visibleSorts = useMemo(() => (
//     stockImageReport || canViewPurchasePricing
//       ? SORTS
//       : SORTS.filter((o) => !o.pricingOnly)
//   ), [stockImageReport, canViewPurchasePricing]);

//   useEffect(() => {
//     if (!hoverPreview) return undefined;
//     const hideHover = () => setHoverPreview(null);
//     window.addEventListener('scroll', hideHover, true);
//     return () => window.removeEventListener('scroll', hideHover, true);
//   }, [hoverPreview]);

//   useEffect(() => {
//     if (!preview) return undefined;
//     const closeOnEscape = (event) => {
//       if (event.key === 'Escape') setPreview(null);
//     };
//     document.addEventListener('keydown', closeOnEscape);
//     return () => document.removeEventListener('keydown', closeOnEscape);
//   }, [preview]);

//   const query = useCallback((pg) => {
//     if (stockImageReport) {
//       const q = new URLSearchParams({
//         business: business || '',
//         location: location || '',
//         finYear: finYear || '',
//         page: String(pg),
//         perPage: String(perPage),
//         sort,
//         screen: 'stock-image',
//       });
//       if (!isLocationLocked && !applied?.location) q.set('allLocations', '1');
//       Object.entries(applied || {}).forEach(([k, v]) => {
//         if (k === 'age') return;
//         if (Array.isArray(v)) { if (v.length) q.set(k, v.join(',')); }
//         else if (String(v || '').trim()) q.set(k, v);
//       });
//       const ageRange = AGE_FILTERS.find((range) => range.value === applied?.age);
//       if (ageRange) {
//         q.set('ageMin', String(ageRange.min));
//         if (ageRange.max !== undefined) q.set('ageMax', String(ageRange.max));
//       }
//       return q.toString();
//     }

//     const q = new URLSearchParams({
//       finYear: finYear || '',
//       page: String(pg),
//       perPage: String(perPage),
//       sort,
//     });
//     const bizList = Array.isArray(applied?.businessIds) ? applied.businessIds.filter(Boolean) : [];
//     if (bizList.length) q.set('businessIds', bizList.join(','));
//     else q.set('allCompanies', '1');

//     const locList = Array.isArray(applied?.location) ? applied.location.filter(Boolean) : [];
//     if (locList.length) q.set('location', locList.join(','));
//     else q.set('allLocations', '1');

//     const skipKeys = new Set([
//       'businessIds', 'location', 'age', 'rateMin', 'rateMax',
//       'noImage', 'zeroStock', 'supplierDescription',
//     ]);
//     Object.entries(applied || {}).forEach(([k, v]) => {
//       if (skipKeys.has(k)) return;
//       if (Array.isArray(v)) { if (v.length) q.set(k, v.join(',')); }
//       else {
//         const trimmed = String(v || '').trim();
//         if (trimmed) q.set(k, trimmed);
//       }
//     });
//     if (canViewSupplierDescription) {
//       const desc = String(applied?.supplierDescription || '').trim();
//       if (desc) q.set('supplierDescription', desc);
//     }
//     if (applied?.noImage) q.set('noImage', '1');
//     if (applied?.zeroStock) q.set('zeroStock', '1');
//     if (canViewPurchasePricing) {
//       for (const k of ['rateMin', 'rateMax']) {
//         const trimmed = String(applied?.[k] || '').trim();
//         if (trimmed) q.set(k, trimmed);
//       }
//     }
//     if (applied?.age) q.set('ageCategory', applied.age);
//     return q.toString();
//   }, [business, location, finYear, perPage, sort, applied, stockImageReport, isLocationLocked, canViewPurchasePricing, canViewSupplierDescription]);

//   const requestQuery = query(page);
//   const data = stockImageReport || responseQuery === requestQuery ? response : null;
//   const galleryScopeKey = JSON.stringify([finYear, applied?.businessIds, applied?.location]);
//   useEffect(() => {
//     if (!stockImageReport) {
//       setOpen(null);
//       setPreview(null);
//     }
//   }, [galleryScopeKey, stockImageReport]);

//   useEffect(() => {
//     if (stockImageReport && (!business || !applied)) {
//       setData(null);
//       setLoading(false);
//       return undefined;
//     }
//     let off = false;
//     setLoading(true);
//     setError('');
//     const controller = new AbortController();
//     fetch('/api/reports/stock-gallery?' + requestQuery, { cache: 'no-store', signal: controller.signal })
//       .then(async (r) => {
//         const d = await r.json().catch(() => ({}));
//         if (off) return;
//         if (!r.ok) { setError(d.error || 'Could not run that report.'); setData(null); return; }
//         setData(d);
//         setResponseQuery(requestQuery);
//       })
//       .catch((err) => {
//         if (!off && err?.name !== 'AbortError') { setError('Could not reach the server.'); setData(null); }
//       })
//       .finally(() => { if (!off) setLoading(false); });
//     return () => { off = true; controller.abort(); };
//   }, [business, requestQuery, applied, stockImageReport]);

//   const cards = data?.sections?.[0]?.rows || [];
//   const total = Number(data?.total) || 0;
//   const pages = Number(data?.pages) || 1;
//   const shown = Math.max(0, Math.min(perPage, total - (page - 1) * perPage));

//   function search() {
//     const boundChecks = stockImageReport
//       ? [
//         ['QOH', 'qohMin', 'qohMax'],
//         ['RSP', 'rspMin', 'rspMax'],
//         ['Purchase Rate', 'rateMin', 'rateMax'],
//       ]
//       : [
//         ['QOH', 'qohMin', 'qohMax'],
//         ['RSP', 'rspMin', 'rspMax'],
//         ...(canViewPurchasePricing ? [['Purchase Rate', 'rateMin', 'rateMax']] : []),
//       ];
//     for (const [label, minKey, maxKey] of boundChecks) {
//       const minText = String(draft[minKey] || '').trim();
//       const maxText = String(draft[maxKey] || '').trim();
//       const min = Number(minText);
//       const max = Number(maxText);
//       if ((minText && (!Number.isFinite(min) || min < 0))
//         || (maxText && (!Number.isFinite(max) || max < 0))) {
//         setError(`${label} must use non-negative numbers.`);
//         return;
//       }
//       if (minText && maxText && min > max) {
//         setError(`${label} From must be less than or equal to To.`);
//         return;
//       }
//     }
//     setError('');
//     setApplied({
//       ...draft,
//       ...(!stockImageReport && !canViewPurchasePricing ? { rateMin: '', rateMax: '' } : {}),
//       supplierDescription: canViewSupplierDescription ? String(draft.supplierDescription || '').trim() : '',
//       designNo: String(draft.designNo || '').trim(),
//       barcodeNo: String(draft.barcodeNo || '').trim(),
//       grcNo: String(draft.grcNo || '').trim(),
//     });
//     setPage(1);
//   }
//   function applyQuickFilter(patch) {
//     setError('');
//     setDraft((cur) => ({ ...cur, ...patch }));
//     setApplied((cur) => ({ ...(cur || BLANK), ...patch }));
//     setPage(1);
//   }
//   function reset() {
//     const next = stockImageReport ? IMAGE_REPORT_BLANK : BLANK;
//     setDraft(next);
//     setApplied(stockImageReport ? null : BLANK);
//     setSort(stockImageReport || canViewPurchasePricing ? 'value' : 'qoh');
//     setPage(1);
//     setError('');
//   }

//   async function fetchExportCards() {
//     const collected = [];
//     let expected = 0;
//     for (let exportPage = 1; exportPage <= EXPORT_MAX_PAGES; exportPage += 1) {
//       let res;
//       try {
//         res = await fetch(
//           '/api/reports/stock-gallery?' + query(exportPage)
//             + `&export=1&exportPerPage=${EXPORT_PAGE_SIZE}`,
//           { cache: 'no-store' },
//         );
//       } catch {
//         setError('Could not reach the server.');
//         return null;
//       }
//       const d = await res.json().catch(() => ({}));
//       if (!res.ok) {
//         setError(d.error || `Could not export ${stockImageReport ? 'Stock Image Report' : 'Library'}.`);
//         return null;
//       }
//       const chunk = d?.sections?.[0]?.rows || [];
//       const serverPageSize = Number(d?.exportPerPage) || EXPORT_PAGE_SIZE;
//       expected = Number(d?.total) || expected;
//       collected.push(...chunk);
//       /* A short window means the server had nothing more to give (including
//          the Stock Image Report's 20,000-row cap); a full window means there
//          may be another page. */
//       if (!chunk.length || collected.length >= expected || chunk.length < serverPageSize) break;
//     }
//     return collected;
//   }

//   function formatExportRows(list) {
//     if (stockImageReport) {
//       const headers = [
//         'Item Code', 'Item Name', 'Group', 'Sub Group', 'Barcode',
//         'Supplier', 'Supplier Code', 'QOH', 'UOM', 'Purchase Rate', 'RSP', 'Stock Value', 'Age',
//       ];
//       const rows = list.map((c) => [
//         c.itemCode, c.itemName, c.groupName, c.subGroupName, c.barcodeNo,
//         c.supplier, c.supplierCode,
//         c.qoh, c.uom, Number(c.purchaseRate || 0).toFixed(2), Number(c.rsp || 0).toFixed(2),
//         Number(c.stockValue || 0).toFixed(2), c.age === null || c.age === undefined ? '' : c.age,
//       ]);
//       return { headers, rows, numeric: [7, 9, 10, 11, 12] };
//     }

//     const cols = [
//       { h: 'Item Code', get: (c) => safeText(c.itemCode, '') },
//       { h: 'Item Name', get: (c) => safeText(c.itemName, '') },
//       { h: 'Group', get: (c) => safeText(c.groupName, '') },
//       { h: 'Sub Group', get: (c) => safeText(c.subGroupName, '') },
//       { h: 'Barcode', get: (c) => safeText(c.barcodeNo, '') },
//       { h: 'Design No.', get: (c) => safeText(c.designNo, '') },
//       { h: 'GRC No.', get: (c) => safeText(c.grcNo, '') },
//       { h: 'Location', get: (c) => safeText(c.locationName, '') },
//       ...(canViewPurchasePricing ? [
//         { h: 'Supplier', get: (c) => safeText(c.supplier, '') },
//         { h: 'Supplier Code', get: (c) => safeText(c.supplierCode, '') },
//       ] : []),
//       ...(canViewSupplierDescription ? [
//         { h: 'Supplier Description', get: (c) => safeText(c.supplierDescription, '') },
//       ] : []),
//       { h: 'Print Description', get: (c) => safeText(c.printDescription, '') },
//       { h: 'QOH', get: (c) => Number(c.qoh || 0), num: true },
//       { h: 'UOM', get: (c) => safeText(c.uom, 'PC') },
//       ...(canViewPurchasePricing ? [
//         { h: 'Purchase Rate', get: (c) => Number(c.purchaseRate || 0).toFixed(2), num: true },
//         { h: 'Cost Price Code', get: (c) => safeText(c.costPriceCode, '') },
//       ] : []),
//       { h: 'RSP', get: (c) => Number(c.rsp || 0).toFixed(2), num: true },
//       { h: 'Offer Price', get: (c) => (Number(c.offerPrice || 0) > 0 ? Number(c.offerPrice).toFixed(2) : ''), num: true },
//       ...(canViewPurchasePricing ? [
//         { h: 'Stock Value', get: (c) => Number(c.stockValue || 0).toFixed(2), num: true },
//       ] : []),
//       { h: 'Age (days)', get: (c) => (c.age === null || c.age === undefined ? '' : c.age), num: true },
//       { h: 'Age Category', get: (c) => safeText(c.ageCategory || ageCategoryClient(c.age), '') },
//     ];
//     return {
//       headers: cols.map((col) => col.h),
//       rows: list.map((c) => cols.map((col) => col.get(c))),
//       numeric: cols.map((col, idx) => (col.num ? idx : -1)).filter((idx) => idx >= 0),
//     };
//   }

//   async function exportCsv() {
//     setError('');
//     setExporting('csv');
//     try {
//       const list = await fetchExportCards();
//       if (!list) return;
//       const { headers, rows, numeric } = formatExportRows(list);
//       download(stockImageReport ? 'stock-gallery.csv' : 'library.csv', toCsv(headers, rows, numeric), 'text/csv');
//     } finally {
//       setExporting('');
//     }
//   }

//   async function exportExcel() {
//     setError('');
//     setExporting('excel');
//     try {
//       const list = await fetchExportCards();
//       if (!list) return;
//       const { headers, rows, numeric } = formatExportRows(list);
//       download(
//         stockImageReport ? 'stock-gallery.xls' : 'library.xls',
//         toXlsHtml(stockImageReport ? 'Stock Image Report' : 'Library', headers, rows, numeric),
//         'application/vnd.ms-excel',
//       );
//     } finally {
//       setExporting('');
//     }
//   }

//   async function printReport() {
//     /* Open the print window while the click is still a user gesture. Waiting
//        for a full export first made the browser treat window.open() as a
//        pop-up on a large location, so the print silently did nothing. */
//     const printWindow = window.open('', '_blank');
//     if (printWindow) {
//       try {
//         printWindow.document.title = 'Preparing print view...';
//         printWindow.document.body.innerHTML = '<p style="font-family:Arial;padding:20px">Preparing the print view...</p>';
//       } catch {
//         /* the blank window is enough - printTable will fill it below */
//       }
//     }
//     setError('');
//     setExporting('print');
//     try {
//       const list = await fetchExportCards();
//       if (!list) {
//         if (printWindow) printWindow.close();
//         return;
//       }
//       const { headers, rows } = formatExportRows(list);
//       printTable(stockImageReport ? 'Stock Image Report' : 'Library', headers, rows, printWindow);
//     } finally {
//       setExporting('');
//     }
//   }

//   const quantities = data?.tiles?.totalQtyByUom || [];
//   const tiles = useMemo(() => ([
//     { label: 'Total Products', value: fmt('count', data?.tiles?.totalProducts ?? 0) },
//     { label: 'Total Quantity', quantities },
//     ...(stockImageReport || canViewPurchasePricing
//       ? [{ label: 'Total Stock Value', value: fmt('amount', data?.tiles?.totalValue ?? 0) }]
//       : []),
//   ]), [data, quantities, stockImageReport, canViewPurchasePricing]);

//   return (
//     <>
//       {stockImageReport ? (
//         <section className="card">
//           <header className="card-head">
//             <span className="card-title"><Icon name="image" size={16} /> Stock Image Report</span>
//           </header>
//           <div className="card-body">
//             {error && <div className="flash flash-err mb-3">{error}</div>}
//             {!business && <div className="flash flash-err mb-3">Select a business in the top bar.</div>}
//             <div className="grid grid-cols-1 gap-x-5 gap-y-3 md:grid-cols-2 xl:grid-cols-3">
//               <ReportField label="Location">
//                 <MultiSelect
//                   mode="single"
//                   options={locations.options}
//                   loading={locations.loading}
//                   disabled={isLocationLocked}
//                   value={isLocationLocked ? (location || locations.options[0]?.value || '') : draft.location}
//                   placeholder={isLocationLocked ? (locations.options[0]?.label || 'Assigned Location') : 'Select...'}
//                   onChange={isLocationLocked ? () => {} : (v) => set('location', v)}
//                 />
//               </ReportField>
//               <ReportField label="Group Name">
//                 <MultiSelect
//                   mode="single"
//                   options={groups.options}
//                   loading={groups.loading}
//                   value={draft.groupId}
//                   placeholder="Select..."
//                   onChange={(v) => setDraft((current) => ({
//                     ...current, groupId: v, subGroupId: '', itemId: '',
//                   }))}
//                 />
//               </ReportField>
//               <ReportField label="Subgroup Name">
//                 <MultiSelect
//                   mode="single"
//                   options={subgroups.options.filter((option) => option.value !== draft.groupId)}
//                   loading={subgroups.loading}
//                   value={draft.subGroupId}
//                   placeholder="Select..."
//                   onChange={(v) => setDraft((current) => ({
//                     ...current, subGroupId: v, itemId: '',
//                   }))}
//                 />
//               </ReportField>
//               <ReportField label="Items">
//                 <MultiSelect
//                   mode="single"
//                   options={items.options}
//                   loading={items.loading}
//                   value={draft.itemId}
//                   placeholder="Select..."
//                   onChange={(v) => set('itemId', v)}
//                 />
//               </ReportField>
//               <Bound label="QOH" minKey="qohMin" maxKey="qohMax" f={draft} set={set} startEnd />
//               <Bound label="RSP Filter" minKey="rspMin" maxKey="rspMax" f={draft} set={set} startEnd />
//               <Bound label="Purchase Rate Filter" minKey="rateMin" maxKey="rateMax" f={draft} set={set} startEnd />
//               <ReportField label="Age">
//                 <select
//                   className="f-input"
//                   value={draft.age}
//                   onChange={(event) => set('age', event.target.value)}
//                 >
//                   <option value="">Select...</option>
//                   {AGE_FILTERS.map((range) => (
//                     <option key={range.value} value={range.value}>{range.label}</option>
//                   ))}
//                 </select>
//               </ReportField>
//               <ReportField label="Supplier">
//                 <MultiSelect
//                   mode="single"
//                   options={suppliersRaw.options}
//                   loading={suppliersRaw.loading}
//                   value={draft.supplierId}
//                   placeholder="Select Supplier"
//                   onChange={(v) => set('supplierId', v)}
//                 />
//               </ReportField>
//             </div>
//             <div className="mt-3 flex justify-center border-t border-line pt-3">
//               <button type="button" className="btn btn-primary min-w-[155px]" onClick={search} disabled={loading || !business}>
//                 {loading ? <span className="spin" /> : <Icon name="search" size={14} />} Search
//               </button>
//             </div>
//           </div>
//         </section>
//       ) : (
//         <>
//           <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
//             <div>
//               <nav className="text-[11px] text-inkmuted" aria-label="Breadcrumb">
//                 <span>Reports</span> <span className="mx-1">/</span> <span className="font-semibold text-ink">Library</span>
//               </nav>
//               <h2 className="flex items-center gap-1.5 text-[16px] font-bold leading-tight text-ink">
//                 <Icon name="grid" size={16} /> Library
//               </h2>
//             </div>
//             <p className="text-[11.5px] text-inkmuted">
//               One card per barcode in stock with image, classification, pricing and age.
//             </p>
//           </div>
//           <div className="card mb-2.5">
//             <div className="card-body !p-2.5 [&_.ms-chip]:!py-0 [&_.ms-chip]:!text-[10.5px] [&_.ms-control]:!min-h-[30px] [&_.ms-control]:!py-[1px] [&_.ms-input]:!h-[24px] [&_.ms-input]:!text-[12px] [&_.ms-value]:!text-[12px]">
//               {error && <div className="flash flash-err mb-2 !py-1.5 !text-[12px]">{error}</div>}
//               <div className="grid grid-cols-1 gap-x-2 gap-y-1.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
//                 <ReportField label="Business Company" compact>
//                   <MultiSelect
//                     mode="multi"
//                     options={meta.businesses}
//                     loading={!meta.loaded}
//                     value={draft.businessIds}
//                     placeholder="All Companies"
//                     onChange={(nextBiz) => {
//                       const bizList = Array.isArray(nextBiz) ? nextBiz : [];
//                       setDraft((cur) => {
//                         if (!bizList.length) return { ...cur, businessIds: [] };
//                         const allowedBiz = new Set(bizList.map(String));
//                         const validLocs = meta.locations
//                           .filter((l) => allowedBiz.has(String(l.businessId)))
//                           .map((l) => String(l.value));
//                         const validLocSet = new Set(validLocs);
//                         return {
//                           ...cur,
//                           businessIds: bizList,
//                           location: (cur.location || []).filter((id) => validLocSet.has(String(id))),
//                         };
//                       });
//                     }}
//                   />
//                 </ReportField>
//                 <ReportField label="Business Location" compact>
//                   <MultiSelect
//                     mode="multi"
//                     options={availableLocations}
//                     loading={!meta.loaded}
//                     value={draft.location}
//                     placeholder="All Locations"
//                     onChange={(v) => set('location', v)}
//                   />
//                 </ReportField>
//                 <ReportField label="Group Name" compact>
//                   <MultiSelect
//                     mode="single"
//                     options={libraryGroupOptions}
//                     loading={groups.loading}
//                     value={draft.groupId}
//                     placeholder="All Groups"
//                     maxOptions={Infinity}
//                     onChange={(v) => setDraft((cur) => ({ ...cur, groupId: v, subGroupId: '', itemId: [] }))}
//                   />
//                 </ReportField>
//                 <ReportField label="Subgroup Name" compact>
//                   <MultiSelect
//                     mode="single"
//                     options={subgroups.options.filter((o) => o.value !== draft.groupId)}
//                     loading={subgroups.loading}
//                     value={draft.subGroupId}
//                     placeholder="All Subgroups"
//                     onChange={(v) => setDraft((cur) => ({ ...cur, subGroupId: v, itemId: [] }))}
//                   />
//                 </ReportField>
//                 <ReportField label="Item Code" compact>
//                   <MultiSelect
//                     mode="multi"
//                     options={items.options}
//                     loading={items.loading}
//                     value={draft.itemId}
//                     placeholder="Search item..."
//                     maxOptions={Infinity}
//                     onChange={(v) => set('itemId', v)}
//                   />
//                 </ReportField>
//                 <ReportField
//                   label="Supplier"
//                   compact
//                   title={supplierCodeOnly ? 'Filter by supplier code' : undefined}
//                 >
//                   <MultiSelect
//                     mode="multi"
//                     options={supplierOptions}
//                     loading={suppliersRaw.loading}
//                     value={draft.supplierId}
//                     placeholder={canViewPurchasePricing ? 'Name [Code]' : '[Code]'}
//                     maxOptions={Infinity}
//                     onChange={(v) => set('supplierId', v)}
//                   />
//                 </ReportField>
//               </div>
//               <div
//                 className={`mt-1.5 grid grid-cols-1 items-end gap-x-2 gap-y-1.5 sm:grid-cols-2 md:grid-cols-3 ${
//                   isRoleCashier
//                     ? 'lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]'
//                     : 'lg:grid-cols-[repeat(6,minmax(0,1fr))_auto]'
//                 }`}
//               >
//                 <Bound label="QOH (From - To)" minKey="qohMin" maxKey="qohMax" f={draft} set={set} compact onEnter={search} />
//                 <Bound label="RSP (From - To)" minKey="rspMin" maxKey="rspMax" f={draft} set={set} compact onEnter={search} />
//                 {!isRoleCashier && (
//                   <Bound
//                     label="Purchase Rate (From - To)"
//                     minKey="rateMin"
//                     maxKey="rateMax"
//                     f={draft}
//                     set={set}
//                     compact
//                     disabled={!canViewPurchasePricing}
//                     title={!canViewPurchasePricing ? ADMIN_ONLY_TIP : undefined}
//                     onEnter={search}
//                   />
//                 )}
//                 <ReportField label="Age" compact>
//                   <select
//                     className="f-input !h-[30px] !px-2 !py-0.5 !text-[12px]"
//                     value={draft.age}
//                     onChange={(e) => set('age', e.target.value)}
//                   >
//                     <option value="">All Ages</option>
//                     {LIBRARY_AGE_FILTERS.map((range) => (
//                       <option key={range.value} value={range.value}>{range.label}</option>
//                     ))}
//                   </select>
//                 </ReportField>
//                 <ReportField label="Design No." compact>
//                   <input
//                     className="f-input !h-[30px] !px-2 !py-0.5 !text-[12px]"
//                     placeholder="Design no."
//                     value={draft.designNo}
//                     onChange={(e) => set('designNo', e.target.value)}
//                     onKeyDown={(e) => { if (e.key === 'Enter') search(); }}
//                   />
//                 </ReportField>
//                 {!isRoleCashier && (
//                   <ReportField label="Supplier Description" compact>
//                     <input
//                       className="f-input !h-[30px] !px-2 !py-0.5 !text-[12px] disabled:bg-[#f2f4f8]"
//                       placeholder={canViewSupplierDescription ? 'Search supplier description...' : 'Admin only'}
//                       disabled={!canViewSupplierDescription}
//                       title={!canViewSupplierDescription ? ADMIN_ONLY_TIP : undefined}
//                       value={canViewSupplierDescription ? draft.supplierDescription : ''}
//                       onChange={(e) => set('supplierDescription', e.target.value)}
//                       onKeyDown={(e) => { if (e.key === 'Enter') search(); }}
//                     />
//                   </ReportField>
//                 )}
//                 <div className="flex items-center gap-1.5 whitespace-nowrap">
//                   <button type="button" className="btn btn-primary !h-[30px] !px-3 !text-[12px]" onClick={search} disabled={loading}>
//                     {loading ? <span className="spin" /> : <Icon name="search" size={13} />} Search
//                   </button>
//                   <button type="button" className="btn !h-[30px] !px-2.5 !text-[12px]" onClick={reset}>
//                     <Icon name="refresh" size={13} /> Reset
//                   </button>
//                 </div>
//               </div>
//             </div>
//           </div>
//         </>
//       )}

//       {!stockImageReport && (
//         <div className={`mb-2.5 grid grid-cols-1 gap-2.5 ${tiles.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
//           {tiles.map((t) => (
//             <div key={t.label} className="rounded-lg border border-line bg-white px-3 py-2">
//               <small className="block text-[10.5px] uppercase tracking-wide text-[#5d6b83]">{t.label}</small>
//               {t.quantities?.length ? (
//                 <ul className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5">
//                   {t.quantities.map(({ quantity, uom }) => (
//                     <li key={uom} className="flex items-baseline gap-1.5">
//                       <b className="text-[17px] tabular-nums">{Number(quantity).toLocaleString('en-IN')}</b>
//                       <span className="text-[11px] font-semibold text-inkmuted">{uom}</span>
//                     </li>
//                   ))}
//                 </ul>
//               ) : <b className="text-[17px]">{t.value ?? '0'}</b>}
//             </div>
//           ))}
//         </div>
//       )}

//       {!stockImageReport && (
//         <div
//           style={{
//             marginBottom: '10px',
//             display: 'flex',
//             flexWrap: 'wrap',
//             alignItems: 'center',
//             gap: '12px',
//             borderRadius: '8px',
//             border: '1px solid #d9e1ec',
//             backgroundColor: '#ffffff',
//             padding: '8px 12px',
//           }}
//         >
//           <label
//             style={{
//               display: 'inline-flex',
//               alignItems: 'center',
//               gap: '6px',
//               cursor: 'pointer',
//               fontSize: '12.5px',
//               fontWeight: 500,
//               color: draft.noImage ? '#0f4c81' : '#1e293b',
//               userSelect: 'none',
//             }}
//           >
//             <input
//               type="checkbox"
//               checked={Boolean(draft.noImage)}
//               onChange={(e) => applyQuickFilter({ noImage: e.target.checked })}
//               style={{ width: '15px', height: '15px', accentColor: '#2563a9', cursor: 'pointer' }}
//             />
//             <span>Barcode Without Image</span>
//           </label>

//           <label
//             style={{
//               display: 'inline-flex',
//               alignItems: 'center',
//               gap: '6px',
//               cursor: 'pointer',
//               fontSize: '12.5px',
//               fontWeight: 500,
//               color: draft.zeroStock ? '#0f4c81' : '#1e293b',
//               userSelect: 'none',
//             }}
//           >
//             <input
//               type="checkbox"
//               checked={Boolean(draft.zeroStock)}
//               onChange={(e) => applyQuickFilter({ zeroStock: e.target.checked })}
//               style={{ width: '15px', height: '15px', accentColor: '#2563a9', cursor: 'pointer' }}
//             />
//             <span>Enable Zero Stock</span>
//           </label>

//           <div
//             style={{
//               display: 'inline-flex',
//               alignItems: 'center',
//               gap: '6px',
//             }}
//           >
//             <label
//               htmlFor="library-barcode-no-filter"
//               style={{
//                 fontSize: '12px',
//                 fontWeight: 500,
//                 color: '#475569',
//                 whiteSpace: 'nowrap',
//               }}
//             >
//               Barcode
//             </label>
//             <input
//               id="library-barcode-no-filter"
//               type="text"
//               placeholder="Enter Barcode (e.g. 9A1135)"
//               value={draft.barcodeNo || ''}
//               onChange={(e) => set('barcodeNo', e.target.value)}
//               onKeyDown={(e) => {
//                 if (e.key === 'Enter') {
//                   applyQuickFilter({
//                     barcodeNo: String(draft.barcodeNo || '').trim(),
//                     grcNo: String(draft.grcNo || '').trim(),
//                   });
//                 }
//               }}
//               style={{
//                 height: '30px',
//                 width: '175px',
//                 borderRadius: '6px',
//                 border: '1px solid #cbd5e1',
//                 backgroundColor: '#ffffff',
//                 padding: '0 8px',
//                 fontSize: '12px',
//                 color: '#0f172a',
//                 outline: 'none',
//               }}
//             />
//           </div>

//           <div
//             style={{
//               display: 'inline-flex',
//               alignItems: 'center',
//               gap: '6px',
//             }}
//           >
//             <label
//               htmlFor="library-grc-no-filter"
//               style={{
//                 fontSize: '12px',
//                 fontWeight: 500,
//                 color: '#475569',
//                 whiteSpace: 'nowrap',
//               }}
//             >
//               GRCNO
//             </label>
//             <input
//               id="library-grc-no-filter"
//               type="text"
//               placeholder="Enter GRC No (e.g. 05178)"
//               value={draft.grcNo || ''}
//               onChange={(e) => set('grcNo', e.target.value)}
//               onKeyDown={(e) => {
//                 if (e.key === 'Enter') {
//                   applyQuickFilter({
//                     barcodeNo: String(draft.barcodeNo || '').trim(),
//                     grcNo: String(draft.grcNo || '').trim(),
//                   });
//                 }
//               }}
//               style={{
//                 height: '30px',
//                 width: '175px',
//                 borderRadius: '6px',
//                 border: '1px solid #cbd5e1',
//                 backgroundColor: '#ffffff',
//                 padding: '0 8px',
//                 fontSize: '12px',
//                 color: '#0f172a',
//                 outline: 'none',
//               }}
//             />
//             <button
//               type="button"
//               onClick={() => applyQuickFilter({
//                 barcodeNo: String(draft.barcodeNo || '').trim(),
//                 grcNo: String(draft.grcNo || '').trim(),
//               })}
//               disabled={loading}
//               style={{
//                 height: '30px',
//                 borderRadius: '6px',
//                 border: '1px solid #2563a9',
//                 backgroundColor: '#2563a9',
//                 color: '#ffffff',
//                 padding: '0 10px',
//                 fontSize: '12px',
//                 fontWeight: 600,
//                 cursor: loading ? 'not-allowed' : 'pointer',
//                 opacity: loading ? 0.65 : 1,
//               }}
//             >
//               Apply
//             </button>
//             {(draft.barcodeNo || applied?.barcodeNo || draft.grcNo || applied?.grcNo) ? (
//               <button
//                 type="button"
//                 onClick={() => applyQuickFilter({ barcodeNo: '', grcNo: '' })}
//                 title="Clear Barcode and GRCNO filters"
//                 style={{
//                   height: '30px',
//                   borderRadius: '6px',
//                   border: '1px solid #cbd5e1',
//                   backgroundColor: '#f8fafc',
//                   color: '#475569',
//                   padding: '0 8px',
//                   fontSize: '12px',
//                   cursor: 'pointer',
//                 }}
//               >
//                 Clear
//               </button>
//             ) : null}
//           </div>
//         </div>
//       )}

//       {(!stockImageReport || applied) && (
//         <div className="mb-2.5 flex flex-wrap items-center gap-2">
//         <span className="text-[13px] font-semibold">Total Products {formatCount(total)}</span>
//         <span className="flex-1" />
//         <label className="flex items-center gap-2 text-[12px] text-inkmuted">
//           Sort
//           <select
//             className="f-input !h-[30px] !w-[200px] !py-0.5 !text-[12px]"
//             value={sort}
//             onChange={(e) => { setSort(e.target.value); setPage(1); }}
//           >
//             {visibleSorts.map((o) => <option key={o.k} value={o.k}>{o.label}</option>)}
//           </select>
//         </label>
//         <button type="button" className="btn !h-[30px] !text-[12px]" onClick={exportCsv} disabled={!cards.length || Boolean(exporting)}>
//           {exporting === 'csv' ? <span className="spin" /> : <Icon name="file" size={13} />} Export CSV
//         </button>
//         <button type="button" className="btn !h-[30px] !text-[12px]" onClick={exportExcel} disabled={!cards.length || Boolean(exporting)}>
//           {exporting === 'excel' ? <span className="spin" /> : <Icon name="download" size={13} />} Export Excel
//         </button>
//         <button type="button" className="btn !h-[30px] !text-[12px]" onClick={printReport} disabled={!cards.length || Boolean(exporting)}>
//           {exporting === 'print' ? <span className="spin" /> : <Icon name="printer" size={13} />} Print
//         </button>
//         </div>
//       )}

//       {loading && (stockImageReport ? (
//         <div className="card"><div className="card-body dt-empty"><span className="spin" /></div></div>
//       ) : (
//         <div className="grid w-full min-w-0 grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
//           {Array.from({ length: 12 }).map((_, idx) => (
//             <div key={idx} className="overflow-hidden rounded-xl border border-line bg-white">
//               <div className="aspect-[4/5] w-full animate-pulse bg-[#eef1f5]" />
//               <div className="space-y-2 p-2">
//                 <div className="h-3 w-2/3 animate-pulse rounded bg-[#eef1f5]" />
//                 <div className="h-3 w-full animate-pulse rounded bg-[#eef1f5]" />
//                 <div className="h-6 w-full animate-pulse rounded bg-[#f5f8fc]" />
//                 <div className="h-16 w-full animate-pulse rounded bg-[#f7f8fa]" />
//               </div>
//             </div>
//           ))}
//         </div>
//       ))}

//       {!loading && (!stockImageReport || applied) && cards.length === 0 && (
//         <div className="card">
//           <div className="card-body dt-empty">
//             {stockImageReport ? 'No stock items match these filters.' : 'No stock items match the selected Library filters.'}
//           </div>
//         </div>
//       )}

//       {!loading && cards.length > 0 && (
//         <div className={stockImageReport
//           ? 'grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3'
//           : 'grid w-full min-w-0 grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'}
//         >
//           {cards.map((c) => (
//             <Card
//               key={c.cardKey || `${c.itemId || c.itemCode}|${c.itemName}|${c.uom}`}
//               card={c}
//               onOpen={(card) => setOpen({ ...card, galleryScopeKey })}
//               showSupplier={stockImageReport}
//               compact={!stockImageReport}
//               canViewPurchasePricing={stockImageReport || canViewPurchasePricing}
//               canViewSupplierDescription={!stockImageReport && canViewSupplierDescription}
//               onHoverPreview={setHoverPreview}
//               onZoom={(card) => {
//                 setHoverPreview(null);
//                 setPreview({ ...card, galleryScopeKey });
//                 setPreviewZoomed(false);
//               }}
//             />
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

//       {open && (stockImageReport || open.galleryScopeKey === galleryScopeKey) && (
//         <UnitsDrawer
//           card={open}
//           business={stockImageReport ? business : (open.businessId || business)}
//           location={stockImageReport ? (applied?.location || location) : (Array.isArray(applied?.location) ? applied.location.join(',') : '')}
//           finYear={finYear}
//           allLocations={stockImageReport ? (!isLocationLocked && !applied?.location) : (!applied?.location?.length)}
//           zeroStock={Boolean(applied?.zeroStock)}
//           grcNo={applied?.grcNo || ''}
//           stockImageReport={stockImageReport}
//           canViewPurchasePricing={stockImageReport || canViewPurchasePricing}
//           onClose={() => setOpen(null)}
//         />
//       )}

//       {hoverPreview && !preview && (
//         <>
//           <div
//             style={{
//               position: 'fixed',
//               inset: 0,
//               zIndex: 9998,
//               backgroundColor: 'rgba(15, 23, 42, 0.55)',
//               pointerEvents: 'none',
//             }}
//           />
//           <div
//             style={{
//               position: 'fixed',
//               left: `${hoverPreview.left}px`,
//               top: `${hoverPreview.top}px`,
//               width: `${hoverPreview.width}px`,
//               zIndex: 9999,
//               pointerEvents: 'none',
//               borderRadius: '10px',
//               border: '1px solid #cbd5e1',
//               backgroundColor: '#ffffff',
//               boxShadow: '0 22px 50px rgba(15, 23, 42, 0.45)',
//               overflow: 'hidden',
//             }}
//           >
//           <div
//             style={{
//               backgroundColor: '#f4f3ef',
//               display: 'flex',
//               alignItems: 'center',
//               justifyContent: 'center',
//               padding: '8px',
//             }}
//           >
//             {/* eslint-disable-next-line @next/next/no-img-element */}
//             <img
//               src={hoverPreview.src}
//               alt={hoverPreview.label}
//               style={{
//                 display: 'block',
//                 maxWidth: '100%',
//                 maxHeight: '340px',
//                 width: 'auto',
//                 height: 'auto',
//                 objectFit: 'contain',
//                 borderRadius: '6px',
//               }}
//             />
//           </div>
//           <div
//             style={{
//               borderTop: '1px solid #e2e8f0',
//               padding: '6px 10px',
//               backgroundColor: '#ffffff',
//               display: 'flex',
//               alignItems: 'center',
//               justifyContent: 'space-between',
//               gap: '8px',
//               fontSize: '12px',
//             }}
//           >
//             <span
//               style={{
//                 fontWeight: 600,
//                 color: '#0f172a',
//                 overflow: 'hidden',
//                 textOverflow: 'ellipsis',
//                 whiteSpace: 'nowrap',
//               }}
//             >
//               {hoverPreview.label}
//             </span>
//             {hoverPreview.card?.barcodeNo ? (
//               <span
//                 style={{
//                   fontFamily: 'monospace',
//                   fontWeight: 700,
//                   color: '#2563a9',
//                   flexShrink: 0,
//                 }}
//               >
//                 {hoverPreview.card.barcodeNo}
//               </span>
//             ) : null}
//           </div>
//           </div>
//         </>
//       )}

//       {preview && (stockImageReport || preview.galleryScopeKey === galleryScopeKey) && (
//         <div
//           className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-3 sm:p-6"
//           role="presentation"
//           onClick={() => setPreview(null)}
//         >
//           <section
//             role="dialog"
//             aria-modal="true"
//             aria-label={`Image preview: ${preview.itemName || preview.itemCode}`}
//             className="flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white"
//             onClick={(event) => event.stopPropagation()}
//           >
//             <header className="flex items-center gap-3 border-b border-line p-3 sm:px-5">
//               <div className="min-w-0 flex-1">
//                 <h2 className="truncate font-bold text-ink">{preview.itemName || preview.itemCode}</h2>
//                 <p className="text-sm text-inkmuted">{preview.itemCode}</p>
//               </div>
//               <button type="button" className="btn" onClick={() => setPreviewZoomed((zoomed) => !zoomed)}>
//                 {previewZoomed ? 'Fit image' : 'Zoom'}
//               </button>
//               <button type="button" className="btn" onClick={() => setPreview(null)} aria-label="Close image preview">
//                 <Icon name="x" size={14} /> Close
//               </button>
//             </header>
//             <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#f4f3ef] p-3 sm:p-6">
//               <FallbackImg
//                 src={preview.imageUrl}
//                 alt={preview.itemName || preview.itemCode}
//                 className={`max-h-full max-w-full object-contain transition-transform duration-200 ${previewZoomed ? 'scale-150' : ''}`}
//               />
//             </div>
//           </section>
//         </div>
//       )}
//     </>
//   );
// }



'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  { k: 'value', label: 'Stock Value (high to low)', pricingOnly: true },
  { k: 'qoh', label: 'Quantity (high to low)', pricingOnly: false },
  { k: 'name', label: 'Item Name (A to Z)', pricingOnly: false },
  { k: 'rsp', label: 'RSP (high to low)', pricingOnly: false },
  { k: 'rate', label: 'Purchase Rate (high to low)', pricingOnly: true },
  { k: 'age', label: 'Age (oldest first)', pricingOnly: false },
];

const ADMIN_PRICING_ROLES = new Set(['Super Admin', 'Admin']);
const ADMIN_ONLY_TIP = 'Available for Admin users only.';
const SUPER_ADMIN_ONLY_TIP = 'Available for Super Admin only.';

/* Exports are collected in windows because a single response holding every
   card can exceed MongoDB's 16 MB document limit for a large location. */
const EXPORT_PAGE_SIZE = 20000;
const EXPORT_MAX_PAGES = 1000;

const BLANK = {
  businessIds: [], location: [], groupId: '', itemId: [], supplierId: [], search: '',
  qohMin: '', qohMax: '', rspMin: '', rspMax: '',
  rateMin: '', rateMax: '', ageMin: '', ageMax: '', age: '',
  supplierDescription: '',
  noImage: false, zeroStock: false, barcodeNo: '', grcNo: '',
};

const IMAGE_REPORT_BLANK = {
  location: '', groupId: '', subGroupId: '', itemId: '', supplierId: '', search: '',
  qohMin: '', qohMax: '', rspMin: '', rspMax: '',
  rateMin: '', rateMax: '', ageMin: '', ageMax: '', age: '',
};

const AGE_FILTERS = [
  { value: '0-30', label: '0 - 30 Days', min: 0, max: 30 },
  { value: '31-60', label: '31 - 60 Days', min: 31, max: 60 },
  { value: '61-90', label: '61 - 90 Days', min: 61, max: 90 },
  { value: '91-180', label: '91 - 180 Days', min: 91, max: 180 },
  { value: '181+', label: '181+ Days', min: 181 },
];

const LIBRARY_AGE_FILTERS = [
  { value: 'fast', label: 'Fast (0–30 days)', short: 'Fast' },
  { value: 'med', label: 'Med (31–90 days)', short: 'Med' },
  { value: 'slow', label: 'Slow (91–180 days)', short: 'Slow' },
  { value: 'old', label: 'Old (181–365 days)', short: 'Old' },
  { value: 'older', label: 'Older (366+ days)', short: 'Older' },
];

const AGE_BADGE_STYLES = {
  Fast: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Med: 'bg-sky-50 text-sky-700 border-sky-200',
  Slow: 'bg-amber-50 text-amber-700 border-amber-200',
  Old: 'bg-orange-50 text-orange-700 border-orange-200',
  Older: 'bg-rose-50 text-rose-700 border-rose-200',
};

const safeText = (v, fallback = '—') => {
  if (v === null || v === undefined) return fallback;
  const t = String(v).trim();
  if (!t || t === 'null' || t === 'undefined' || t === 'NaN') return fallback;
  return t;
};

const formatCount = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString('en-IN') : '0';
};

function ageCategoryClient(days) {
  if (days === null || days === undefined || days === '') return '';
  const n = Number(days);
  if (!Number.isFinite(n)) return '';
  const d = Math.max(0, Math.round(n));
  if (d <= 30) return 'Fast';
  if (d <= 90) return 'Med';
  if (d <= 180) return 'Slow';
  if (d <= 365) return 'Old';
  return 'Older';
}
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

function Bound({ label, minKey, maxKey, f, set, startEnd = false, compact = false, disabled = false, title = '', onEnter }) {
  return (
    <div className="min-w-0" title={title || undefined}>
      <label className={compact ? 'mb-[2px] block truncate text-[11px] font-medium text-ink' : 'mb-[5px] block text-[12.5px] text-ink'}>
        {label}
      </label>
      <div className="flex items-center gap-1">
        <input
          className={compact
            ? 'f-input !h-[30px] !min-w-0 !px-2 !py-0.5 !text-[12px] disabled:cursor-not-allowed disabled:bg-[#f2f4f8] disabled:text-inkmuted'
            : 'f-input'}
          placeholder={startEnd ? 'Start' : compact ? 'From' : 'Min'}
          inputMode="decimal"
          disabled={disabled}
          title={title || undefined}
          value={disabled ? '' : f[minKey]}
          onChange={(e) => set(minKey, e.target.value)}
          onKeyDown={onEnter ? (e) => { if (e.key === 'Enter') onEnter(); } : undefined}
        />
        <span className="shrink-0 text-[11px] text-inkmuted">-</span>
        <input
          className={compact
            ? 'f-input !h-[30px] !min-w-0 !px-2 !py-0.5 !text-[12px] disabled:cursor-not-allowed disabled:bg-[#f2f4f8] disabled:text-inkmuted'
            : 'f-input'}
          placeholder={startEnd ? 'End' : compact ? 'To' : 'Max'}
          inputMode="decimal"
          disabled={disabled}
          title={title || undefined}
          value={disabled ? '' : f[maxKey]}
          onChange={(e) => set(maxKey, e.target.value)}
          onKeyDown={onEnter ? (e) => { if (e.key === 'Enter') onEnter(); } : undefined}
        />
      </div>
    </div>
  );
}

function ReportField({ label, children, compact = false, title = '' }) {
  return (
    <div className="min-w-0" title={title || undefined}>
      <label className={compact ? 'mb-[2px] block truncate text-[11px] font-medium text-ink' : 'mb-[5px] block text-[12.5px] text-ink'}>
        {label}
      </label>
      {children}
    </div>
  );
}

/** Reusable multi-select dropdown with checkboxes (used by Business Company and Card Fields). */
function CheckboxDropdown({
  options = [],
  value = [],
  loading = false,
  placeholder = 'Select...',
  formatSummary = null,
  selectAllMode = false,
  alignRight = false,
  buttonWidthClass = 'w-full',
  onChange,
}) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    const closeOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, []);

  const selectedIds = Array.isArray(value) ? value.map(String).filter(Boolean) : [];
  const selectedSet = new Set(selectedIds);
  const selectedLabels = options
    .filter((o) => selectedSet.has(String(o.value)))
    .map((o) => o.label);
  const displayText = loading
    ? 'Loading...'
    : formatSummary
      ? formatSummary(selectedLabels, selectedIds.length, options.length)
      : (selectedLabels.length ? selectedLabels.join(', ') : placeholder);

  const allSelected = options.length > 0 && selectedIds.length === options.length;

  const toggleOption = (id) => {
    const key = String(id);
    const next = selectedSet.has(key)
      ? selectedIds.filter((v) => v !== key)
      : [...selectedIds, key];
    onChange(next);
  };

  return (
    <div ref={boxRef} className={`relative ${open ? 'z-50' : 'z-auto'}`}>
      <button
        type="button"
        disabled={loading}
        title={displayText}
        onClick={() => setOpen((cur) => !cur)}
        className={`f-input flex !h-[30px] ${buttonWidthClass} items-center justify-between gap-2 bg-white !px-2 !py-0.5 text-left !text-[12px] disabled:cursor-not-allowed disabled:bg-[#f2f4f8]`}
      >
        <span className={`truncate ${selectedLabels.length || formatSummary ? 'text-ink' : 'text-inkmuted'}`}>
          {displayText}
        </span>
        <Icon name={open ? 'chevU' : 'chevD'} size={12} />
      </button>
      {open && (
        <div
          className={`absolute ${alignRight ? 'right-0' : 'left-0'} top-[calc(100%+4px)] z-[60] max-h-72 w-full min-w-[240px] overflow-auto rounded-md border border-linestrong bg-white py-1 shadow-pop`}
        >
          {selectAllMode ? (
            <div className="flex items-center justify-between gap-2 border-b border-line px-2.5 py-1.5 text-[12px] font-medium text-ink">
              <label className="flex cursor-pointer items-center gap-2 hover:text-brand">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() => onChange(allSelected ? [] : options.map((o) => String(o.value)))}
                  className="h-3.5 w-3.5 cursor-pointer accent-brand"
                />
                <span>Select All</span>
              </label>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => onChange([])}
                className="text-[11.5px] font-semibold text-brand hover:underline disabled:cursor-not-allowed disabled:text-inkmuted disabled:no-underline"
              >
                Clear All
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center gap-2 border-b border-line px-2.5 py-1.5 text-[12px] font-medium text-ink hover:bg-[#f4f7fb]">
              <input
                type="checkbox"
                checked={selectedIds.length === 0}
                onChange={() => onChange([])}
                className="h-3.5 w-3.5 cursor-pointer accent-brand"
              />
              <span>{placeholder}</span>
            </label>
          )}
          {options.map((b) => {
            const checked = selectedSet.has(String(b.value));
            return (
              <label
                key={b.value}
                className="flex cursor-pointer items-center gap-2 px-2.5 py-1.5 text-[12px] text-ink hover:bg-[#f4f7fb]"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleOption(b.value)}
                  className="h-3.5 w-3.5 cursor-pointer accent-brand"
                />
                <span className="truncate" title={b.label}>{b.label}</span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

const LIBRARY_CARD_FIELD_OPTIONS = [
  { value: 'group', label: 'Group Name' },
  { value: 'ageBadge', label: 'Age Badge' },
  { value: 'barcode', label: 'Barcode No.' },
  { value: 'itemCode', label: 'Item Code' },
  { value: 'itemName', label: 'Item Name' },
  { value: 'qoh', label: 'Quantity (QOH)' },
  { value: 'ageDays', label: 'Age (Days)' },
  { value: 'rsp', label: 'RSP', pricingOnly: true },
  { value: 'offer', label: 'Offer Price', pricingOnly: true },
  { value: 'purchaseRate', label: 'Pur. Rate', pricingOnly: true },
  { value: 'stockValue', label: 'Stock Val', pricingOnly: true },
  { value: 'costPriceCode', label: 'Cost Price Code', pricingOnly: true },
  { value: 'supplierCode', label: 'Sup. Code', pricingOnly: true },
  { value: 'grcNo', label: 'GRC No.' },
  { value: 'supplierDescription', label: 'Sup. Desc', superAdminOnly: true },
  { value: 'locationName', label: 'Location' },
  { value: 'printDescription', label: 'Print Desc' },
  { value: 'stockUnits', label: 'View stock units' },
];

function money(value) {
  const n = Number(value);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);
}

const NO_PHOTOS = [];
const failedGalleryPhotos = new Map();
const photoFailed = url => (failedGalleryPhotos.get(url) || 0) > Date.now();

function GalleryCardPhoto({ card, onZoom, onHoverPreview }) {
  const paths = useMemo(() => [...new Set((card.imageCandidates || NO_PHOTOS)
    .flatMap(url => [url, getLocalFallbackImageUrl(url)]).filter(Boolean))], [card.imageCandidates]);
  const [failed, setFailed] = useState(() => new Set());
  const [loaded, setLoaded] = useState('');
  const source = paths.find(url => !failed.has(url) && !photoFailed(url));
  const label = safeText(card.itemName || card.itemCode, 'Product image');
  const isReady = Boolean(source && loaded === source);

  const showHover = (event) => {
    if (!isReady || !onHoverPreview) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const imgEl = event.currentTarget.querySelector('img');
    const natW = imgEl?.naturalWidth || rect.width || 620;
    const natH = imgEl?.naturalHeight || rect.height || 560;
    const maxW = Math.min(620, window.innerWidth - 32);
    const maxImgH = Math.min(560, window.innerHeight - 104);
    const scale = Math.min(maxW / natW, maxImgH / natH);
    const imgW = Math.max(260, Math.min(maxW, Math.round(natW * scale)));
    const imgH = Math.max(180, Math.min(maxImgH, Math.round(natH * scale)));
    const popupW = imgW;
    const popupH = imgH + 40;
    const spaceRight = window.innerWidth - rect.right - 16;
    const left = spaceRight >= popupW
      ? rect.right + 12
      : rect.left - 16 >= popupW
        ? rect.left - popupW - 12
        : Math.max(16, Math.min(rect.left + rect.width / 2 - popupW / 2, window.innerWidth - popupW - 16));
    const top = Math.max(16, Math.min(rect.top - 40, window.innerHeight - popupH - 16));
    onHoverPreview({ card, src: source, label, left, top, width: popupW, imgHeight: imgH });
  };

  return (
    <button
      type="button"
      disabled={!isReady}
      aria-label={source ? `Preview image for ${label}` : `No image available for ${safeText(card.itemCode, '')}`}
      onMouseEnter={showHover}
      onMouseLeave={() => onHoverPreview?.(null)}
      onClick={() => {
        onHoverPreview?.(null);
        onZoom({ ...card, imageUrl: source });
      }}
      style={{
        position: 'relative',
        display: 'flex',
        aspectRatio: '4 / 5',
        width: '100%',
        flexShrink: 0,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        backgroundColor: '#f4f3ef',
        padding: 0,
        border: 'none',
        cursor: isReady ? 'pointer' : 'default',
      }}
    >
      {source ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={source}
          src={source}
          alt={label}
          loading="lazy"
          decoding="async"
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center',
          }}
          onLoad={() => setLoaded(source)}
          onError={() => {
            if (failedGalleryPhotos.size >= 1000) failedGalleryPhotos.delete(failedGalleryPhotos.keys().next().value);
            failedGalleryPhotos.set(source, Date.now() + 300000);
            setFailed(current => new Set([...current, source]));
          }}
        />
      ) : (
        <div
          style={{
            display: 'flex',
            height: '100%',
            width: '100%',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            borderRadius: '4px',
            border: '1px dashed #cbd3dd',
            backgroundColor: '#f7f8fa',
            padding: '8px',
            textAlign: 'center',
            color: '#7b8797',
          }}
        >
          <span style={{ wordBreak: 'break-all', fontSize: '12px', fontWeight: 700 }}>{safeText(card.itemCode, 'Product image')}</span>
          <span style={{ fontSize: '11px' }}>Image not available</span>
        </div>
      )}
    </button>
  );
}

function Card({
  card, onOpen, onZoom, onHoverPreview, showSupplier = false, compact = false,
  canViewPurchasePricing = true, canViewSupplierDescription = false, visibleFields = null,
}) {
  const img = useImageWithFallback(compact ? '' : card.imageUrl);
  const showImage = !img.failed;
  const ageDays = card.age === null || card.age === undefined || !Number.isFinite(Number(card.age))
    ? null
    : Math.max(0, Math.round(Number(card.age)));
  const ageCat = card.ageCategory || ageCategoryClient(ageDays);
  const ageBadge = AGE_BADGE_STYLES[ageCat] || 'bg-slate-50 text-slate-600 border-slate-200';
  const groupLabel = [safeText(card.groupName, ''), safeText(card.subGroupName, '')].filter(Boolean).join(' / ');
  const hasOffer = Number.isFinite(Number(card.offerPrice)) && Number(card.offerPrice) > 0;
  const showFieldSet = compact && Array.isArray(visibleFields) ? new Set(visibleFields) : null;
  const show = (key) => (showFieldSet ? showFieldSet.has(key) : true);
  const showGroupRow = show('group') || (show('ageBadge') && Boolean(ageCat));
  const showHeaderRow = show('barcode') || show('itemCode') || show('itemName');
  const showQohRow = show('qoh') || show('ageDays');
  const showDetailsList = (canViewPurchasePricing && (
    show('rsp')
    || (show('offer') && hasOffer)
    || show('purchaseRate')
    || show('stockValue')
    || show('costPriceCode')
    || show('supplierCode')
  ))
    || show('grcNo')
    || (canViewSupplierDescription && show('supplierDescription'))
    || show('locationName')
    || show('printDescription');
  const showUnitsButton = show('stockUnits');
  const hasCompactBody = showGroupRow || showHeaderRow || showQohRow || showDetailsList || showUnitsButton;
  return (
    <article className={`min-w-0 overflow-hidden rounded-xl border border-line bg-white text-left shadow-sm transition hover:border-brand hover:shadow-md ${compact ? 'flex h-full flex-col' : ''}`}>
      {compact ? <GalleryCardPhoto key={JSON.stringify(card.imageCandidates || NO_PHOTOS)} card={card} onZoom={onZoom} onHoverPreview={onHoverPreview} /> : <button
        type="button"
        onClick={() => showImage && onZoom({ ...card, imageUrl: img.src })}
        disabled={!showImage}
        aria-label={showImage ? `Preview image for ${card.itemName || card.itemCode}` : `No image available for ${card.itemCode}`}
        className="group relative block h-[360px] w-full shrink-0 overflow-hidden bg-[#f4f3ef] p-3 sm:h-[400px] lg:h-[450px]"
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
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-[#cbd3dd] bg-[#f7f8fa] text-[#7b8797]">
            <span className="text-2xl font-bold">{card.itemCode || 'Product image'}</span>
            <span className="text-sm">Image not available</span>
          </div>
        )}
        {showImage ? (
          <span className="absolute bottom-5 right-5 rounded-full bg-black/65 px-3 py-1.5 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100">
            Click to enlarge
          </span>
        ) : null}
      </button>}

      {compact ? (hasCompactBody ? (
        <div className="flex flex-1 flex-col gap-1 p-2">
          {showGroupRow && (
            <div className="flex items-start justify-between gap-1">
              {show('group') ? (
                <span className="min-w-0 truncate text-[10.5px] font-semibold uppercase tracking-wide text-inkmuted" title={groupLabel}>
                  {groupLabel || '—'}
                </span>
              ) : <span />}
              {show('ageBadge') && ageCat ? (
                <span className={`shrink-0 rounded border px-1.5 py-[1px] text-[10px] font-bold leading-tight ${ageBadge}`}>
                  {ageCat}
                </span>
              ) : null}
            </div>
          )}

          {showHeaderRow && (
            <div className="min-w-0">
              {(show('barcode') || show('itemCode')) && (
                <div className="flex items-center justify-between gap-1">
                  {show('barcode') ? (
                    <span className="truncate font-mono text-[11px] font-bold text-ink" title={safeText(card.barcodeNo, '')}>
                      {safeText(card.barcodeNo)}
                    </span>
                  ) : <span />}
                  {show('itemCode') ? (
                    <span className="shrink-0 truncate text-[10.5px] font-bold text-brand" title={safeText(card.itemCode, '')}>
                      {safeText(card.itemCode)}
                    </span>
                  ) : null}
                </div>
              )}
              {show('itemName') && (
                <p className="truncate text-[11px] font-medium text-ink" title={safeText(card.itemName, '')}>
                  {safeText(card.itemName || card.itemCode)}
                </p>
              )}
            </div>
          )}

          {showQohRow && (
            <div className="flex items-center justify-between gap-1 rounded bg-[#f5f8fc] px-1.5 py-1 text-[11px]">
              {show('qoh') ? (
                <span className="font-extrabold text-ink">
                  {formatCount(card.qoh)} <span className="text-[10px] font-bold">{safeText(card.uom, 'PC')}</span>
                </span>
              ) : <span />}
              {show('ageDays') ? (
                <span className="shrink-0 text-[10.5px] font-semibold text-inkmuted">
                  {ageDays === null ? '—' : `${ageDays} d`}
                </span>
              ) : null}
            </div>
          )}

          {showDetailsList && (
            <dl className="space-y-[3px] border-t border-line pt-1 text-[10.5px] leading-tight">
              {canViewPurchasePricing && (
                <>
                  {show('rsp') && (
                    <div className="flex items-center justify-between gap-1">
                      <dt className="shrink-0 text-inkmuted">RSP</dt>
                      <dd className="truncate text-right font-semibold text-ink">{money(card.rsp)}</dd>
                    </div>
                  )}
                  {show('offer') && hasOffer ? (
                    <div className="flex items-center justify-between gap-1">
                      <dt className="shrink-0 text-emerald-700">Offer</dt>
                      <dd className="truncate text-right font-bold text-emerald-700">{money(card.offerPrice)}</dd>
                    </div>
                  ) : null}
                  {show('purchaseRate') && (
                    <div className="flex items-center justify-between gap-1">
                      <dt className="shrink-0 text-inkmuted">Pur. Rate</dt>
                      <dd className="truncate text-right font-semibold text-ink">{money(card.purchaseRate)}</dd>
                    </div>
                  )}
                  {show('stockValue') && (
                    <div className="flex items-center justify-between gap-1">
                      <dt className="shrink-0 text-inkmuted">Stock Val</dt>
                      <dd className="truncate text-right font-bold text-ink">{money(card.stockValue)}</dd>
                    </div>
                  )}
                  {show('costPriceCode') && (
                    <div className="flex items-center justify-between gap-1">
                      <dt className="shrink-0 text-inkmuted">Cost Price Code</dt>
                      <dd className="truncate text-right font-mono font-bold text-ink" title={safeText(card.costPriceCode, '')}>
                        {safeText(card.costPriceCode)}
                      </dd>
                    </div>
                  )}
                  {show('supplierCode') && (
                    <div className="flex items-center justify-between gap-1">
                      <dt className="shrink-0 text-inkmuted">Sup. Code</dt>
                      <dd className="truncate text-right font-medium text-ink" title={safeText(card.supplierCode, '')}>
                        {safeText(card.supplierCode)}
                      </dd>
                    </div>
                  )}
                </>
              )}
              {show('grcNo') && (
                <div className="flex items-center justify-between gap-1">
                  <dt className="shrink-0 text-inkmuted">GRC No.</dt>
                  <dd className="truncate text-right font-medium text-ink" title={safeText(card.grcNo, '')}>
                    {safeText(card.grcNo)}
                  </dd>
                </div>
              )}
              {canViewSupplierDescription && show('supplierDescription') && (
                <div className="flex items-start justify-between gap-1">
                  <dt className="shrink-0 text-inkmuted">Sup. Desc</dt>
                  <dd className="min-w-0 truncate text-right text-ink" title={safeText(card.supplierDescription, '')}>
                    {safeText(card.supplierDescription)}
                  </dd>
                </div>
              )}
              {show('locationName') && (
                <div className="flex items-center justify-between gap-1">
                  <dt className="shrink-0 text-inkmuted">Location</dt>
                  <dd className="min-w-0 truncate text-right font-medium text-ink" title={safeText(card.locationName, '')}>
                    {safeText(card.locationName)}
                  </dd>
                </div>
              )}
              {show('printDescription') && (
                <div className="flex items-start justify-between gap-1">
                  <dt className="shrink-0 text-inkmuted">Print Desc</dt>
                  <dd className="min-w-0 truncate text-right text-ink" title={safeText(card.printDescription, '')}>
                    {safeText(card.printDescription)}
                  </dd>
                </div>
              )}
            </dl>
          )}

          {showUnitsButton && (
            <button type="button" className="btn mt-auto w-full justify-center !px-2 !py-1 !text-[11px]" onClick={() => onOpen(card)}>
              View stock units
            </button>
          )}
        </div>
      ) : null) : (
        <div className="space-y-4 p-4 sm:p-5">
          <section>
            <div className="text-xs font-bold uppercase tracking-[0.12em] text-brand">
              {card.itemCode || 'Item code unavailable'}
            </div>
            <h3 className="mt-1 break-words text-lg font-bold leading-snug text-ink" title={card.itemName}>
              {card.itemName || card.itemCode || '(untitled)'}
            </h3>
            {(card.groupName || card.subGroupName) ? (
              <p className="mt-1 break-words text-sm text-inkmuted">
                {[card.groupName, card.subGroupName].filter(Boolean).join(' / ')}
              </p>
            ) : null}
          </section>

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

          <section className="border-t border-line pt-4">
            <div className="mb-3 rounded-lg bg-[#f5f8fc] px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-wide text-inkmuted">Current stock</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">
                {Number(card.qoh).toLocaleString('en-IN')} <span className="text-base font-bold">{card.uom || 'PC'}</span>
              </p>
            </div>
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
          </section>

          <button type="button" className="btn w-full justify-center" onClick={() => onOpen(card)}>
            View stock units
          </button>
        </div>
      )}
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
  card, business, businessIds = [], location, finYear, allLocations, zeroStock = false, grcNo = '', stockImageReport, canViewPurchasePricing = true, onClose,
}) {
  const [state, setState] = useState({ loading: true, units: [], note: '', error: '' });
  const showCost = stockImageReport || canViewPurchasePricing;
  const bizKey = Array.isArray(businessIds) ? businessIds.filter(Boolean).join(',') : '';

  useEffect(() => {
    let off = false;
    const isCombined = !stockImageReport && Boolean(card.combined);
    const q = new URLSearchParams({
      units: '1',
      itemCode: card.itemCode || '',
      location: location || '',
      finYear: finYear || '',
    });
    if (stockImageReport) {
      q.set('business', business || '');
    } else if (isCombined) {
      q.set('combined', '1');
      if (bizKey) q.set('businessIds', bizKey);
      else q.set('allCompanies', '1');
    } else {
      q.set('business', card.businessId || business || '');
    }
    if (allLocations) q.set('allLocations', '1');
    if (!stockImageReport && zeroStock) q.set('zeroStock', '1');
    if (!stockImageReport && String(grcNo || '').trim()) q.set('grcNo', String(grcNo).trim());
    if (stockImageReport) q.set('screen', 'stock-image');
    if (stockImageReport) {
      if (card.itemId) q.set('itemId', card.itemId);
    } else {
      if (card.barcodeNo) q.set('barcodeNo', card.barcodeNo);
      if (card.stockRowId) q.set('stockRowId', card.stockRowId);
      if (!isCombined) q.set('stockLocationId', card.locationId || '');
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
  }, [card.itemCode, card.itemId, card.barcodeNo, card.stockRowId, card.businessId, card.locationId, card.uom, card.combined, business, bizKey, location, finYear, allLocations, zeroStock, grcNo, stockImageReport]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <div
        className="h-full w-full max-w-[620px] overflow-auto bg-white p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-bold text-ink">{safeText(card.itemName || card.itemCode)}</h3>
            <p className="text-[12.5px] text-inkmuted">
              {stockImageReport
                ? `${card.itemCode} - ${card.qoh} in stock, ${Number(card.stockValue || 0).toFixed(2)} value`
                : `${safeText(card.itemCode, '')}${card.barcodeNo ? ` - ${card.barcodeNo}` : ''} - ${formatCount(card.qoh)} ${safeText(card.uom, 'PC')} in stock${showCost ? `, ${Number(card.stockValue || 0).toFixed(2)} value` : ''}${card.locationName ? ` - ${card.locationName}` : ''}`}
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
          <table className={stockImageReport ? 'dt' : 'dt min-w-[640px]'}>
            <thead>
              <tr>
                <th>Barcode</th>
                {!stockImageReport && <th>GRC No</th>}
                {!stockImageReport && <th>Batch</th>}
                <th className="text-right">Qty / UOM</th>
                {showCost && <th className="text-right">Cost</th>}
                {!stockImageReport && showCost && <th className="text-right">Value</th>}
                {showCost && <th className="text-right">RSP</th>}
                <th className="text-right">Age</th>
                {!stockImageReport && <th>Location</th>}
                <th>Received</th>
              </tr>
            </thead>
            <tbody>
              {state.units.length === 0 && (
                <tr><td colSpan={stockImageReport ? 6 : (showCost ? 10 : 7)} className="dt-empty">No units in stock.</td></tr>
              )}
              {state.units.map((u) => (
                <tr key={u.id || `${u.barcodeNo}-${u.stockDate || ''}`}>
                  <td>{safeText(u.barcodeNo)}</td>
                  {!stockImageReport && <td>{safeText(u.grcNo, '-')}</td>}
                  {!stockImageReport && <td>{safeText(u.batchNo, '-')}</td>}
                  <td className="text-right">{u.qty} {safeText(u.uom, 'PC')}</td>
                  {showCost && <td className="text-right">{Number(u.cost || 0).toFixed(2)}</td>}
                  {!stockImageReport && showCost && <td className="text-right">{Number(u.value || 0).toFixed(2)}</td>}
                  {showCost && <td className="text-right">{Number(u.rsp || 0).toFixed(2)}</td>}
                  <td className="text-right">{u.age === null || u.age === undefined ? '-' : u.age}</td>
                  {!stockImageReport && <td>{u.locationName || u.locationId || 'Unassigned'}</td>}
                  <td>{u.stockDate ? String(u.stockDate).slice(0, 10) : '-'}</td>
                </tr>
              ))}
            </tbody>
            {!stockImageReport && state.units.length > 0 && (
              <tfoot>
                <tr className="font-bold">
                  <td colSpan={3}>Total</td>
                  <td className="text-right">
                    {state.units.reduce((total, unit) => total + Number(unit.qty || 0), 0)
                      .toLocaleString('en-IN', { maximumFractionDigits: 2 })} {safeText(card.uom, 'PC')}
                  </td>
                  {showCost && <td />}
                  {showCost && (
                    <td className="text-right">
                      {state.units.reduce((total, unit) => total + Number(unit.value || 0), 0).toFixed(2)}
                    </td>
                  )}
                  <td colSpan={showCost ? 4 : 3} />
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
  const { user, business, location, finYear, isLocationLocked } = useScope();
  const isRoleAdmin = ADMIN_PRICING_ROLES.has(String(user?.role || '').trim());
  const isRoleSuperAdmin = String(user?.role || '').trim() === 'Super Admin';
  const isRoleCashier = String(user?.role || '').trim() === 'Cashier';

  const [meta, setMeta] = useState({
    loaded: false,
    businesses: [],
    locations: [],
    canViewPurchasePricing: isRoleAdmin,
    canViewSupplierDescription: isRoleSuperAdmin,
  });
  const canViewPurchasePricing = !isRoleCashier
    && (stockImageReport || (meta.loaded ? Boolean(meta.canViewPurchasePricing) : isRoleAdmin));
  const canViewSupplierDescription = !stockImageReport && !isRoleCashier
    && (meta.loaded ? Boolean(meta.canViewSupplierDescription) : isRoleSuperAdmin);

  const [draft, setDraft] = useState(stockImageReport ? IMAGE_REPORT_BLANK : BLANK);
  const [applied, setApplied] = useState(stockImageReport ? null : BLANK);
  const [sort, setSort] = useState(stockImageReport || isRoleAdmin ? 'value' : 'qoh');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(24);
  const [response, setData] = useState(null);
  const [responseQuery, setResponseQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const [preview, setPreview] = useState(null);
  const [hoverPreview, setHoverPreview] = useState(null);
  const [previewZoomed, setPreviewZoomed] = useState(false);
  const [visibleCardFields, setVisibleCardFields] = useState([]);
  const [exporting, setExporting] = useState('');

  const cardFieldOptions = useMemo(
    () => LIBRARY_CARD_FIELD_OPTIONS.filter((opt) => (
      (!opt.pricingOnly || canViewPurchasePricing)
      && (!opt.superAdminOnly || canViewSupplierDescription)
    )),
    [canViewPurchasePricing, canViewSupplierDescription],
  );
  const activeCardFields = useMemo(() => {
    const allowed = new Set(cardFieldOptions.map((o) => o.value));
    return visibleCardFields.filter((k) => allowed.has(k));
  }, [visibleCardFields, cardFieldOptions]);

  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  /* Load authorized companies & locations locally for Library (never mutates topbar scope). */
  useEffect(() => {
    if (stockImageReport) return undefined;
    let off = false;
    fetch('/api/reports/stock-gallery?meta=1', { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (off) return;
        if (!r.ok) {
          setMeta((cur) => ({
            ...cur,
            loaded: true,
            canViewPurchasePricing: isRoleAdmin,
            canViewSupplierDescription: isRoleSuperAdmin,
          }));
          return;
        }
        setMeta({
          loaded: true,
          businesses: Array.isArray(d.businesses) ? d.businesses : [],
          locations: Array.isArray(d.locations) ? d.locations : [],
          canViewPurchasePricing: Boolean(d.canViewPurchasePricing),
          canViewSupplierDescription: Boolean(d.canViewSupplierDescription),
        });
      })
      .catch(() => {
        if (!off) {
          setMeta((cur) => ({
            ...cur,
            loaded: true,
            canViewPurchasePricing: isRoleAdmin,
            canViewSupplierDescription: isRoleSuperAdmin,
          }));
        }
      });
    return () => { off = true; };
  }, [stockImageReport, isRoleAdmin, isRoleSuperAdmin, user?.role]);

  /* Clear restricted pricing filter values & sort immediately if role cannot view pricing. */
  useEffect(() => {
    if (stockImageReport || canViewPurchasePricing) return;
    setDraft((cur) => (
      cur.rateMin || cur.rateMax
        ? { ...cur, rateMin: '', rateMax: '' }
        : cur
    ));
    setApplied((cur) => (
      cur && (cur.rateMin || cur.rateMax)
        ? { ...cur, rateMin: '', rateMax: '' }
        : cur
    ));
    setSort((cur) => (['value', 'rate'].includes(cur) ? 'qoh' : cur));
  }, [stockImageReport, canViewPurchasePricing]);

  const availableLocations = useMemo(() => {
    if (stockImageReport) return [];
    const picked = Array.isArray(draft.businessIds) ? draft.businessIds : [];
    if (!picked.length) return meta.locations;
    const setIds = new Set(picked.map(String));
    return meta.locations.filter((loc) => setIds.has(String(loc.businessId)));
  }, [stockImageReport, draft.businessIds, meta.locations]);

  const locations = useOptions('companylocations', '', Boolean(stockImageReport && business));
  const groups = useOptions(
    'product/group-parent',
    '',
    Boolean(stockImageReport ? business : true),
  );
  const subgroups = useOptions(
    'product/group',
    '',
    Boolean(stockImageReport && business && draft.groupId),
    draft.groupId ? { parentId: draft.groupId } : null,
  );
  const items = useOptions(
    stockImageReport ? 'item' : 'item-code',
    '',
    Boolean(stockImageReport ? business : true),
    stockImageReport
      ? (draft.subGroupId
        ? { groupId: draft.subGroupId }
        : draft.groupId
          ? { parentGroupId: draft.groupId }
          : null)
      : (draft.groupId ? { groupId: draft.groupId } : null),
  );
  const uniqueLabelOptions = useCallback((list) => {
    const seen = new Set();
    const out = [];
    for (const opt of list || []) {
      const label = String(opt?.label || '').trim();
      if (!label) continue;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...opt, label });
    }
    return out;
  }, []);
  const libraryGroupOptions = useMemo(
    () => (stockImageReport ? groups.options : uniqueLabelOptions(groups.options)),
    [stockImageReport, groups.options, uniqueLabelOptions],
  );
  const libraryItemOptions = useMemo(
    () => (stockImageReport ? items.options : uniqueLabelOptions(items.options)),
    [stockImageReport, items.options, uniqueLabelOptions],
  );
  const supplierCodeOnly = !stockImageReport && !canViewPurchasePricing;
  const suppliersRaw = useOptions(
    'supplier',
    '',
    Boolean(stockImageReport ? business : true),
    !stockImageReport
      ? (supplierCodeOnly ? { codeOnly: '1', all: '1' } : { all: '1' })
      : null,
  );
  const supplierOptions = useMemo(() => {
    if (stockImageReport) return suppliersRaw.options;
    if (supplierCodeOnly) {
      return suppliersRaw.options.flatMap((o) => {
        const code = String(o.code || '').trim();
        return code ? [{ value: code, label: `[${code}]` }] : [];
      });
    }
    return suppliersRaw.options.map((o) => ({
      ...o,
      label: o.code ? `${o.name || o.label} [${o.code}]` : (o.name || o.label),
    }));
  }, [stockImageReport, supplierCodeOnly, suppliersRaw.options]);

  const visibleSorts = useMemo(() => (
    stockImageReport || canViewPurchasePricing
      ? SORTS
      : SORTS.filter((o) => !o.pricingOnly)
  ), [stockImageReport, canViewPurchasePricing]);

  useEffect(() => {
    if (!hoverPreview) return undefined;
    const hideHover = () => setHoverPreview(null);
    window.addEventListener('scroll', hideHover, true);
    return () => window.removeEventListener('scroll', hideHover, true);
  }, [hoverPreview]);

  useEffect(() => {
    if (!preview) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setPreview(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [preview]);

  const query = useCallback((pg) => {
    if (stockImageReport) {
      const q = new URLSearchParams({
        business: business || '',
        location: location || '',
        finYear: finYear || '',
        page: String(pg),
        perPage: String(perPage),
        sort,
        screen: 'stock-image',
      });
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
    }

    const q = new URLSearchParams({
      finYear: finYear || '',
      page: String(pg),
      perPage: String(perPage),
      sort,
    });
    const bizList = Array.isArray(applied?.businessIds) ? applied.businessIds.filter(Boolean) : [];
    if (bizList.length) q.set('businessIds', bizList.join(','));
    else q.set('allCompanies', '1');

    const locList = Array.isArray(applied?.location) ? applied.location.filter(Boolean) : [];
    if (locList.length) q.set('location', locList.join(','));
    else q.set('allLocations', '1');

    const skipKeys = new Set([
      'businessIds', 'location', 'age', 'rateMin', 'rateMax',
      'noImage', 'zeroStock', 'supplierDescription',
    ]);
    Object.entries(applied || {}).forEach(([k, v]) => {
      if (skipKeys.has(k)) return;
      if (Array.isArray(v)) { if (v.length) q.set(k, v.join(',')); }
      else {
        const trimmed = String(v || '').trim();
        if (trimmed) q.set(k, trimmed);
      }
    });
    if (canViewSupplierDescription) {
      const desc = String(applied?.supplierDescription || '').trim();
      if (desc) q.set('supplierDescription', desc);
    }
    if (applied?.noImage) q.set('noImage', '1');
    if (applied?.zeroStock) q.set('zeroStock', '1');
    if (canViewPurchasePricing) {
      for (const k of ['rateMin', 'rateMax']) {
        const trimmed = String(applied?.[k] || '').trim();
        if (trimmed) q.set(k, trimmed);
      }
    }
    if (applied?.age) q.set('ageCategory', applied.age);
    return q.toString();
  }, [business, location, finYear, perPage, sort, applied, stockImageReport, isLocationLocked, canViewPurchasePricing, canViewSupplierDescription]);

  const requestQuery = query(page);
  const data = stockImageReport || responseQuery === requestQuery ? response : null;
  const galleryScopeKey = JSON.stringify([finYear, applied?.businessIds, applied?.location]);
  useEffect(() => {
    if (!stockImageReport) {
      setOpen(null);
      setPreview(null);
    }
  }, [galleryScopeKey, stockImageReport]);

  useEffect(() => {
    if (stockImageReport && (!business || !applied)) {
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
      .catch((err) => {
        if (!off && err?.name !== 'AbortError') { setError('Could not reach the server.'); setData(null); }
      })
      .finally(() => { if (!off) setLoading(false); });
    return () => { off = true; controller.abort(); };
  }, [business, requestQuery, applied, stockImageReport]);

  const cards = data?.sections?.[0]?.rows || [];
  const total = Number(data?.total) || 0;
  const pages = Number(data?.pages) || 1;
  const shown = Math.max(0, Math.min(perPage, total - (page - 1) * perPage));

  function search() {
    const boundChecks = stockImageReport
      ? [
        ['QOH', 'qohMin', 'qohMax'],
        ['RSP', 'rspMin', 'rspMax'],
        ['Purchase Rate', 'rateMin', 'rateMax'],
      ]
      : [
        ['QOH', 'qohMin', 'qohMax'],
        ['RSP', 'rspMin', 'rspMax'],
        ...(canViewPurchasePricing ? [['Purchase Rate', 'rateMin', 'rateMax']] : []),
      ];
    for (const [label, minKey, maxKey] of boundChecks) {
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
        setError(`${label} From must be less than or equal to To.`);
        return;
      }
    }
    setError('');
    setApplied({
      ...draft,
      ...(!stockImageReport && !canViewPurchasePricing ? { rateMin: '', rateMax: '' } : {}),
      supplierDescription: canViewSupplierDescription ? String(draft.supplierDescription || '').trim() : '',
      barcodeNo: String(draft.barcodeNo || '').trim(),
      grcNo: String(draft.grcNo || '').trim(),
    });
    setPage(1);
  }
  function applyQuickFilter(patch) {
    setError('');
    setDraft((cur) => ({ ...cur, ...patch }));
    setApplied((cur) => ({ ...(cur || BLANK), ...patch }));
    setPage(1);
  }
  function reset() {
    const next = stockImageReport ? IMAGE_REPORT_BLANK : BLANK;
    setDraft(next);
    setApplied(stockImageReport ? null : BLANK);
    setSort(stockImageReport || canViewPurchasePricing ? 'value' : 'qoh');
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
        setError(d.error || `Could not export ${stockImageReport ? 'Stock Image Report' : 'Library'}.`);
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
    if (stockImageReport) {
      const headers = [
        'Item Code', 'Item Name', 'Group', 'Sub Group', 'Barcode',
        'Supplier', 'Supplier Code', 'QOH', 'UOM', 'Purchase Rate', 'RSP', 'Stock Value', 'Age',
      ];
      const rows = list.map((c) => [
        c.itemCode, c.itemName, c.groupName, c.subGroupName, c.barcodeNo,
        c.supplier, c.supplierCode,
        c.qoh, c.uom, Number(c.purchaseRate || 0).toFixed(2), Number(c.rsp || 0).toFixed(2),
        Number(c.stockValue || 0).toFixed(2), c.age === null || c.age === undefined ? '' : c.age,
      ]);
      return { headers, rows, numeric: [7, 9, 10, 11, 12] };
    }

    const cols = [
      { h: 'Item Code', get: (c) => safeText(c.itemCode, '') },
      { h: 'Item Name', get: (c) => safeText(c.itemName, '') },
      { h: 'Group', get: (c) => safeText(c.groupName, '') },
      { h: 'Sub Group', get: (c) => safeText(c.subGroupName, '') },
      { h: 'Barcode', get: (c) => safeText(c.barcodeNo, '') },
      { h: 'GRC No.', get: (c) => safeText(c.grcNo, '') },
      { h: 'Location', get: (c) => safeText(c.locationName, '') },
      ...(canViewPurchasePricing ? [
        { h: 'Supplier', get: (c) => safeText(c.supplier, '') },
        { h: 'Supplier Code', get: (c) => safeText(c.supplierCode, '') },
      ] : []),
      ...(canViewSupplierDescription ? [
        { h: 'Supplier Description', get: (c) => safeText(c.supplierDescription, '') },
      ] : []),
      { h: 'Print Description', get: (c) => safeText(c.printDescription, '') },
      { h: 'QOH', get: (c) => Number(c.qoh || 0), num: true },
      { h: 'UOM', get: (c) => safeText(c.uom, 'PC') },
      ...(canViewPurchasePricing ? [
        { h: 'Purchase Rate', get: (c) => Number(c.purchaseRate || 0).toFixed(2), num: true },
        { h: 'Cost Price Code', get: (c) => safeText(c.costPriceCode, '') },
        { h: 'RSP', get: (c) => Number(c.rsp || 0).toFixed(2), num: true },
        { h: 'Offer Price', get: (c) => (Number(c.offerPrice || 0) > 0 ? Number(c.offerPrice).toFixed(2) : ''), num: true },
        { h: 'Stock Value', get: (c) => Number(c.stockValue || 0).toFixed(2), num: true },
      ] : []),
      { h: 'Age (days)', get: (c) => (c.age === null || c.age === undefined ? '' : c.age), num: true },
      { h: 'Age Category', get: (c) => safeText(c.ageCategory || ageCategoryClient(c.age), '') },
    ];
    return {
      headers: cols.map((col) => col.h),
      rows: list.map((c) => cols.map((col) => col.get(c))),
      numeric: cols.map((col, idx) => (col.num ? idx : -1)).filter((idx) => idx >= 0),
    };
  }

  async function exportCsv() {
    setError('');
    setExporting('csv');
    try {
      const list = await fetchExportCards();
      if (!list) return;
      const { headers, rows, numeric } = formatExportRows(list);
      download(stockImageReport ? 'stock-gallery.csv' : 'library.csv', toCsv(headers, rows, numeric), 'text/csv');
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
        stockImageReport ? 'stock-gallery.xls' : 'library.xls',
        toXlsHtml(stockImageReport ? 'Stock Image Report' : 'Library', headers, rows, numeric),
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
      printTable(stockImageReport ? 'Stock Image Report' : 'Library', headers, rows, printWindow);
    } finally {
      setExporting('');
    }
  }

  const quantities = data?.tiles?.totalQtyByUom || [];
  const tiles = useMemo(() => ([
    { label: 'Total Products', value: fmt('count', data?.tiles?.totalProducts ?? 0) },
    { label: 'Total Quantity', quantities },
    ...(stockImageReport || canViewPurchasePricing
      ? [{ label: 'Total Stock Value', value: fmt('amount', data?.tiles?.totalValue ?? 0) }]
      : []),
  ]), [data, quantities, stockImageReport, canViewPurchasePricing]);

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
                  options={suppliersRaw.options}
                  loading={suppliersRaw.loading}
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
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <nav className="text-[11px] text-inkmuted" aria-label="Breadcrumb">
                <span>Reports</span> <span className="mx-1">/</span> <span className="font-semibold text-ink">Library</span>
              </nav>
              <h2 className="flex items-center gap-1.5 text-[16px] font-bold leading-tight text-ink">
                <Icon name="grid" size={16} /> Library
              </h2>
            </div>
            <p className="text-[11.5px] text-inkmuted">
              One card per barcode in stock with image, classification, pricing and age.
            </p>
          </div>
          <div className="card mb-2.5">
            <div className="card-body !p-2.5 [&_.ms-chip]:!py-0 [&_.ms-chip]:!text-[10.5px] [&_.ms-control]:!min-h-[30px] [&_.ms-control]:!py-[1px] [&_.ms-input]:!h-[24px] [&_.ms-input]:!text-[12px] [&_.ms-value]:!text-[12px]">
              {error && <div className="flash flash-err mb-2 !py-1.5 !text-[12px]">{error}</div>}
              <div className="grid grid-cols-1 gap-x-2 gap-y-1.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                <ReportField label="Business Company" compact>
                  <CheckboxDropdown
                    options={meta.businesses}
                    loading={!meta.loaded}
                    value={draft.businessIds}
                    placeholder="All Companies"
                    onChange={(nextBiz) => {
                      const bizList = Array.isArray(nextBiz) ? nextBiz : [];
                      setDraft((cur) => {
                        if (!bizList.length) return { ...cur, businessIds: [] };
                        const allowedBiz = new Set(bizList.map(String));
                        const validLocs = meta.locations
                          .filter((l) => allowedBiz.has(String(l.businessId)))
                          .map((l) => String(l.value));
                        const validLocSet = new Set(validLocs);
                        return {
                          ...cur,
                          businessIds: bizList,
                          location: (cur.location || []).filter((id) => validLocSet.has(String(id))),
                        };
                      });
                    }}
                  />
                </ReportField>
                <ReportField label="Business Location" compact>
                  <MultiSelect
                    mode="multi"
                    options={availableLocations}
                    loading={!meta.loaded}
                    value={draft.location}
                    placeholder="All Locations"
                    onChange={(v) => set('location', v)}
                  />
                </ReportField>
                <ReportField label="Group Name" compact>
                  <MultiSelect
                    mode="single"
                    options={libraryGroupOptions}
                    loading={groups.loading}
                    value={draft.groupId}
                    placeholder="All Groups"
                    maxOptions={Infinity}
                    onChange={(v) => setDraft((cur) => ({ ...cur, groupId: v, itemId: [] }))}
                  />
                </ReportField>
                <ReportField label="Item Code" compact>
                  <MultiSelect
                    mode="multi"
                    options={libraryItemOptions}
                    loading={items.loading}
                    value={draft.itemId}
                    placeholder="Search item..."
                    maxOptions={Infinity}
                    onChange={(v) => set('itemId', v)}
                  />
                </ReportField>
                <ReportField
                  label="Supplier"
                  compact
                  title={supplierCodeOnly ? 'Filter by supplier code' : undefined}
                >
                  <MultiSelect
                    mode="multi"
                    options={supplierOptions}
                    loading={suppliersRaw.loading}
                    value={draft.supplierId}
                    placeholder={canViewPurchasePricing ? 'Name [Code]' : '[Code]'}
                    maxOptions={Infinity}
                    onChange={(v) => set('supplierId', v)}
                  />
                </ReportField>
              </div>
              <div
                className={`mt-1.5 grid grid-cols-1 items-end gap-x-2 gap-y-1.5 sm:grid-cols-2 md:grid-cols-3 ${
                  isRoleCashier
                    ? 'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto]'
                    : 'lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.05fr)_minmax(0,1.05fr)_minmax(0,0.95fr)_minmax(0,1.25fr)_auto]'
                }`}
              >
                <Bound label="QOH (From - To)" minKey="qohMin" maxKey="qohMax" f={draft} set={set} compact onEnter={search} />
                <Bound label="RSP (From - To)" minKey="rspMin" maxKey="rspMax" f={draft} set={set} compact onEnter={search} />
                {!isRoleCashier && (
                  <Bound
                    label="Purchase Rate (From - To)"
                    minKey="rateMin"
                    maxKey="rateMax"
                    f={draft}
                    set={set}
                    compact
                    disabled={!canViewPurchasePricing}
                    title={!canViewPurchasePricing ? ADMIN_ONLY_TIP : undefined}
                    onEnter={search}
                  />
                )}
                <ReportField label="Age" compact>
                  <select
                    className="f-input !h-[30px] !px-2 !py-0.5 !text-[12px]"
                    value={draft.age}
                    onChange={(e) => set('age', e.target.value)}
                  >
                    <option value="">All Ages</option>
                    {LIBRARY_AGE_FILTERS.map((range) => (
                      <option key={range.value} value={range.value}>{range.label}</option>
                    ))}
                  </select>
                </ReportField>
                {!isRoleCashier && (
                  <ReportField
                    label="Supplier Description"
                    compact
                    title={!canViewSupplierDescription ? SUPER_ADMIN_ONLY_TIP : undefined}
                  >
                    <input
                      className="f-input !h-[30px] !px-2 !py-0.5 !text-[12px] disabled:bg-[#f2f4f8]"
                      placeholder={canViewSupplierDescription ? 'Search supplier description...' : 'Super Admin only'}
                      disabled={!canViewSupplierDescription}
                      title={!canViewSupplierDescription ? SUPER_ADMIN_ONLY_TIP : undefined}
                      value={canViewSupplierDescription ? draft.supplierDescription : ''}
                      onChange={(e) => set('supplierDescription', e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') search(); }}
                    />
                  </ReportField>
                )}
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <button type="button" className="btn btn-primary !h-[30px] !px-3 !text-[12px]" onClick={search} disabled={loading}>
                    {loading ? <span className="spin" /> : <Icon name="search" size={13} />} Search
                  </button>
                  <button type="button" className="btn !h-[30px] !px-2.5 !text-[12px]" onClick={reset}>
                    <Icon name="refresh" size={13} /> Reset
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {!stockImageReport && (
        <div className={`mb-2.5 grid grid-cols-1 gap-2.5 ${tiles.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          {tiles.map((t) => (
            <div key={t.label} className="rounded-lg border border-line bg-white px-3 py-2">
              <small className="block text-[10.5px] uppercase tracking-wide text-[#5d6b83]">{t.label}</small>
              {t.quantities?.length ? (
                <ul className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5">
                  {t.quantities.map(({ quantity, uom }) => (
                    <li key={uom} className="flex items-baseline gap-1.5">
                      <b className="text-[17px] tabular-nums">{Number(quantity).toLocaleString('en-IN')}</b>
                      <span className="text-[11px] font-semibold text-inkmuted">{uom}</span>
                    </li>
                  ))}
                </ul>
              ) : <b className="text-[17px]">{t.value ?? '0'}</b>}
            </div>
          ))}
        </div>
      )}

      {!stockImageReport && (
        <div
          style={{
            marginBottom: '10px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '12px',
            borderRadius: '8px',
            border: '1px solid #d9e1ec',
            backgroundColor: '#ffffff',
            padding: '8px 12px',
          }}
        >
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              fontSize: '12.5px',
              fontWeight: 500,
              color: draft.noImage ? '#0f4c81' : '#1e293b',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              checked={Boolean(draft.noImage)}
              onChange={(e) => applyQuickFilter({ noImage: e.target.checked })}
              style={{ width: '15px', height: '15px', accentColor: '#2563a9', cursor: 'pointer' }}
            />
            <span>Barcode Without Image</span>
          </label>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              fontSize: '12.5px',
              fontWeight: 500,
              color: draft.zeroStock ? '#0f4c81' : '#1e293b',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              checked={Boolean(draft.zeroStock)}
              onChange={(e) => applyQuickFilter({ zeroStock: e.target.checked })}
              style={{ width: '15px', height: '15px', accentColor: '#2563a9', cursor: 'pointer' }}
            />
            <span>Enable Zero Stock</span>
          </label>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <label
              htmlFor="library-barcode-no-filter"
              style={{
                fontSize: '12px',
                fontWeight: 500,
                color: '#475569',
                whiteSpace: 'nowrap',
              }}
            >
              Barcode
            </label>
            <input
              id="library-barcode-no-filter"
              type="text"
              placeholder="Enter Barcode (e.g. 9A1135)"
              value={draft.barcodeNo || ''}
              onChange={(e) => set('barcodeNo', e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  applyQuickFilter({
                    barcodeNo: String(draft.barcodeNo || '').trim(),
                    grcNo: String(draft.grcNo || '').trim(),
                  });
                }
              }}
              style={{
                height: '30px',
                width: '175px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                padding: '0 8px',
                fontSize: '12px',
                color: '#0f172a',
                outline: 'none',
              }}
            />
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <label
              htmlFor="library-grc-no-filter"
              style={{
                fontSize: '12px',
                fontWeight: 500,
                color: '#475569',
                whiteSpace: 'nowrap',
              }}
            >
              GRCNO
            </label>
            <input
              id="library-grc-no-filter"
              type="text"
              placeholder="Enter GRC No (e.g. 05178)"
              value={draft.grcNo || ''}
              onChange={(e) => set('grcNo', e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  applyQuickFilter({
                    barcodeNo: String(draft.barcodeNo || '').trim(),
                    grcNo: String(draft.grcNo || '').trim(),
                  });
                }
              }}
              style={{
                height: '30px',
                width: '175px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                padding: '0 8px',
                fontSize: '12px',
                color: '#0f172a',
                outline: 'none',
              }}
            />
            <button
              type="button"
              onClick={() => applyQuickFilter({
                barcodeNo: String(draft.barcodeNo || '').trim(),
                grcNo: String(draft.grcNo || '').trim(),
              })}
              disabled={loading}
              style={{
                height: '30px',
                borderRadius: '6px',
                border: '1px solid #2563a9',
                backgroundColor: '#2563a9',
                color: '#ffffff',
                padding: '0 10px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.65 : 1,
              }}
            >
              Apply
            </button>
            {(draft.barcodeNo || applied?.barcodeNo || draft.grcNo || applied?.grcNo) ? (
              <button
                type="button"
                onClick={() => applyQuickFilter({ barcodeNo: '', grcNo: '' })}
                title="Clear Barcode and GRCNO filters"
                style={{
                  height: '30px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  color: '#475569',
                  padding: '0 8px',
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>
      )}

      {(!stockImageReport || applied) && (
        <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold">Total Products {formatCount(total)}</span>
        <span className="flex-1" />
        {!stockImageReport && (
          <CheckboxDropdown
            options={cardFieldOptions}
            value={activeCardFields}
            selectAllMode
            alignRight
            buttonWidthClass="w-[190px]"
            formatSummary={(_labels, count) => `Column Visibility (${count})`}
            onChange={setVisibleCardFields}
          />
        )}
        <label className="flex items-center gap-2 text-[12px] text-inkmuted">
          Sort
          <select
            className="f-input !h-[30px] !w-[200px] !py-0.5 !text-[12px]"
            value={sort}
            onChange={(e) => { setSort(e.target.value); setPage(1); }}
          >
            {visibleSorts.map((o) => <option key={o.k} value={o.k}>{o.label}</option>)}
          </select>
        </label>
        <button type="button" className="btn !h-[30px] !text-[12px]" onClick={exportCsv} disabled={!cards.length || Boolean(exporting)}>
          {exporting === 'csv' ? <span className="spin" /> : <Icon name="file" size={13} />} Export CSV
        </button>
        <button type="button" className="btn !h-[30px] !text-[12px]" onClick={exportExcel} disabled={!cards.length || Boolean(exporting)}>
          {exporting === 'excel' ? <span className="spin" /> : <Icon name="download" size={13} />} Export Excel
        </button>
        <button type="button" className="btn !h-[30px] !text-[12px]" onClick={printReport} disabled={!cards.length || Boolean(exporting)}>
          {exporting === 'print' ? <span className="spin" /> : <Icon name="printer" size={13} />} Print
        </button>
        </div>
      )}

      {loading && (stockImageReport ? (
        <div className="card"><div className="card-body dt-empty"><span className="spin" /></div></div>
      ) : (
        <div className="grid w-full min-w-0 grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div key={idx} className="overflow-hidden rounded-xl border border-line bg-white">
              <div className="aspect-[4/5] w-full animate-pulse bg-[#eef1f5]" />
              <div className="space-y-2 p-2">
                <div className="h-3 w-2/3 animate-pulse rounded bg-[#eef1f5]" />
                <div className="h-3 w-full animate-pulse rounded bg-[#eef1f5]" />
                <div className="h-6 w-full animate-pulse rounded bg-[#f5f8fc]" />
                <div className="h-16 w-full animate-pulse rounded bg-[#f7f8fa]" />
              </div>
            </div>
          ))}
        </div>
      ))}

      {!loading && (!stockImageReport || applied) && cards.length === 0 && (
        <div className="card">
          <div className="card-body dt-empty">
            {stockImageReport ? 'No stock items match these filters.' : 'No stock items match the selected Library filters.'}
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
              canViewPurchasePricing={stockImageReport || canViewPurchasePricing}
              canViewSupplierDescription={!stockImageReport && canViewSupplierDescription}
              visibleFields={!stockImageReport ? activeCardFields : null}
              onHoverPreview={setHoverPreview}
              onZoom={(card) => {
                setHoverPreview(null);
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
          perPageOptions={[12, 24, 48, 60, 96, 120]}
          onPage={(n) => setPage(n)}
          onPerPage={(n) => { setPerPage(n); setPage(1); }}
        />
      )}

      {open && (stockImageReport || open.galleryScopeKey === galleryScopeKey) && (
        <UnitsDrawer
          card={open}
          business={stockImageReport ? business : (open.businessId || business)}
          businessIds={stockImageReport ? [] : (Array.isArray(applied?.businessIds) ? applied.businessIds : [])}
          location={stockImageReport ? (applied?.location || location) : (Array.isArray(applied?.location) ? applied.location.join(',') : '')}
          finYear={finYear}
          allLocations={stockImageReport ? (!isLocationLocked && !applied?.location) : (!applied?.location?.length)}
          zeroStock={Boolean(applied?.zeroStock)}
          grcNo={applied?.grcNo || ''}
          stockImageReport={stockImageReport}
          canViewPurchasePricing={stockImageReport || canViewPurchasePricing}
          onClose={() => setOpen(null)}
        />
      )}

      {hoverPreview && !preview && (
        <>
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9998,
              backgroundColor: 'rgba(15, 23, 42, 0.55)',
              pointerEvents: 'none',
            }}
          />
          <div
            style={{
              position: 'fixed',
              left: `${hoverPreview.left}px`,
              top: `${hoverPreview.top}px`,
              width: `${hoverPreview.width}px`,
              zIndex: 9999,
              pointerEvents: 'none',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              boxShadow: '0 22px 50px rgba(15, 23, 42, 0.45)',
              overflow: 'hidden',
            }}
          >
          <div
            style={{
              backgroundColor: '#f4f3ef',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 0,
              height: hoverPreview.imgHeight ? `${hoverPreview.imgHeight}px` : 'min(560px, calc(100vh - 104px))',
              overflow: 'hidden',
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={hoverPreview.src}
              alt={hoverPreview.label}
              style={{
                display: 'block',
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: 'center',
              }}
            />
          </div>
          <div
            style={{
              borderTop: '1px solid #e2e8f0',
              padding: '6px 10px',
              backgroundColor: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              fontSize: '12px',
            }}
          >
            <span
              style={{
                fontWeight: 600,
                color: '#0f172a',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {hoverPreview.label}
            </span>
            {hoverPreview.card?.barcodeNo ? (
              <span
                style={{
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  color: '#2563a9',
                  flexShrink: 0,
                }}
              >
                {hoverPreview.card.barcodeNo}
              </span>
            ) : null}
          </div>
          </div>
        </>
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

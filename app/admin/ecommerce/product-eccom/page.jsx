// // // 'use client';
// // // import { useEffect, useMemo, useState } from 'react';
// // // import { useRouter } from 'next/navigation';
// // // import ListView from '@/components/ListviewEccom';
// // // import Modal from '@/components/Modal';
// // // import Icon from '@/components/Icon';
// // // import { useScope } from '@/components/ScopeContext';

// // // /* E-commerce -> product-eccom (19-10-2026).

// // //    A test screen over the `ecommerceproduct` collection that the separate
// // //    e-commerce project writes (built there from barcodeLabel). Read through
// // //    /api/product-eccom, which returns the documents exactly as stored.

// // //    THE COLUMNS ARE THE COLLECTION'S OWN FIELDS. The page first asks the API
// // //    which fields the documents carry (?fields=1) and makes one column per
// // //    field, so a field added or renamed on the e-commerce side appears here
// // //    with no change to this file. The most useful ones are put first; the rest
// // //    follow in the order the collection has them. Column visibility hides any.

// // //    ADD opens ./add - a form with one input per field of the collection. The
// // //    row action opens the Item the product was made from. */

// // // /* shown first, in this order, when the collection has them */
// // // const FIRST = [
// // //   'ecommItemCode', 'productType', 'isPublished', 'isFeatured',
// // //   'ecommOffPercent', 'barcodePriceOverride', 'barcodeQtyOverride', 'salesCount', 'slug',
// // // ];

// // // /* camelCase -> "Camel Case" */
// // // const labelOf = (k) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
// // // const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
// // // const CLASSIFICATION_COLUMNS = new Set(['byFabric', 'byColour', 'byCraft', 'byOccasion', 'byWeave']);
// // // const HIDDEN_COLUMNS = new Set([
// // //   'barcodeQtyOverride', 'barcodeQualityOverride', 'barcodePriceOverride',
// // //   'colorDescription', 'colourDescription', 'craftDescription', 'fabricDescription',
// // //   'occasionDescription', 'printDescriptionOverride', 'weaveDescription',
// // //   'image', 'images', 'additionalImages', 'byColour',
// // //   /* only Is Published decides what the website shows */
// // //   'status', 'isActive',
// // // ]);

// // // function columnFor({ k, type }) {
// // //   if (k === 'barcode') return { k, t: 'Barcode', value: (r) => r.barcode || '' };
// // //   if (k === 'ecommItemCode') return { k, t: 'E-Comm Item Code' };
// // //   if (k === 'businessId') return { k, t: 'Business', value: (r) => r.businessName || r.businessId || '' };
// // //   if (k === 'itemId') return { k, t: 'Item', value: (r) => r.itemLabel || r.itemId || '' };
// // //   if (CLASSIFICATION_COLUMNS.has(k)) {
// // //     return { k, t: labelOf(k), minWidth: 170, value: (r) => r[`${k}Display`] || '' };
// // //   }
// // //   const t = labelOf(k);
// // //   if (type === 'boolean') return { k, t, f: 'yesno' };
// // //   if (type === 'date') return { k, t, f: 'datetime' };
// // //   if (type === 'array') {
// // //     return {
// // //       k, t,
// // //       value: (r) => {
// // //         const list = Array.isArray(r[k]) ? r[k] : [];
// // //         if (!list.length) return '';
// // //         if (list.every(isId)) return String(list.length);
// // //         return list.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ');
// // //       },
// // //     };
// // //   }
// // //   if (type === 'text' || type === 'number' || type === 'id') {
// // //     return { k, t, value: (r) => (r[k] && typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k]) };
// // //   }
// // //   return { k, t };
// // // }

// // // const editHref = (r) => '/admin/ecommerce/product-eccom/add' + (r.barcode ? '?barcode=' + encodeURIComponent(r.barcode) : '');

// // // /* The View popup: the row's saved fields, read-only. Rows already carry the display names
// // //    (business, item, by* classifications) and the image, so nothing more is fetched. */
// // // const VIEW_FIELDS = [
// // //   ['Barcode', (r) => r.barcode],
// // //   ['Product Name', (r) => r.displayName],
// // //   ['E-Comm Item Code', (r) => r.ecommItemCode],
// // //   ['Product Type', (r) => r.productType],
// // //   ['Item', (r) => r.itemLabel],
// // //   ['Business', (r) => r.businessName],
// // //   ['Is Published', (r) => (r.isPublished ? 'Yes' : 'No')],
// // //   ['Is Featured', (r) => (r.isFeatured ? 'Yes' : 'No')],
// // //   ['Price', (r) => r.barcodePriceOverride],
// // //   ['Quantity', (r) => r.barcodeQtyOverride],
// // //   ['E-Comm Off (%)', (r) => r.ecommOffPercent],
// // //   ['By Weave', (r) => r.byWeaveDisplay],
// // //   ['By Fabric', (r) => r.byFabricDisplay],
// // //   ['By Craft', (r) => r.byCraftDisplay],
// // //   ['By Occasion', (r) => r.byOccasionDisplay],
// // //   ['By Colour', (r) => r.byColourDisplay],
// // //   ['Print Description', (r) => r.printDescriptionOverride],
// // //   ['Slug', (r) => r.slug],
// // //   ['SEO Title', (r) => r.seoTitle],
// // //   ['SEO Description', (r) => r.seoDescription],
// // //   ['Additional Images', (r) => (Array.isArray(r.additionalImages) ? r.additionalImages.join(', ') : r.additionalImages)],
// // //   ['Created At', (r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : '')],
// // //   ['Updated At', (r) => (r.updatedAt ? new Date(r.updatedAt).toLocaleString('en-IN') : '')],
// // // ];

// // // function ProductView({ row }) {
// // //   return (
// // //     <div className="grid grid-cols-1 gap-4 md:grid-cols-[160px_1fr]">
// // //       <div>
// // //         {row.barcodeImage
// // //           ? <img src={row.barcodeImage} alt={row.displayName || row.barcode || 'Product image'} className="w-full rounded border border-line object-cover" />
// // //           : <div className="flex h-40 items-center justify-center rounded border border-line text-[12px] text-inkmuted">No image</div>}
// // //       </div>
// // //       <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
// // //         {VIEW_FIELDS.map(([label, get]) => {
// // //           const value = get(row);
// // //           return (
// // //             <div key={label} className="border-b border-line pb-1.5">
// // //               <dt className="text-[11px] uppercase text-inkmuted">{label}</dt>
// // //               <dd className="break-words text-ink">{value === undefined || value === null || value === '' ? '—' : String(value)}</dd>
// // //             </div>
// // //           );
// // //         })}
// // //       </dl>
// // //     </div>
// // //   );
// // // }

// // // export default function ProductEccomPage() {
// // //   const router = useRouter();
// // //   const { business } = useScope();
// // //   const [fields, setFields] = useState(null);
// // //   const [viewing, setViewing] = useState(null);

// // //   useEffect(() => {
// // //     /* wait for the scoped business before asking the API for field metadata -
// // //        firing with an empty business= produced an incomplete/empty field list
// // //        on first paint, which could in turn hide columns (and the data under
// // //        them) on the very first render after navigating here. */
// // //     if (!business) return undefined;
// // //     let off = false;
// // //     setFields(null);
// // //     fetch('/api/product-eccom?fields=1&business=' + business, { cache: 'no-store' })
// // //       .then((r) => r.json())
// // //       .then((d) => { if (!off) setFields(Array.isArray(d.fields) ? d.fields : []); })
// // //       .catch(() => { if (!off) setFields([]); });
// // //     return () => { off = true; };
// // //   }, [business]);

// // //   const cfg = useMemo(() => {
// // //     const list = fields || [];
// // //     /* NOTE: only displayName is excluded here. ecommItemCode must stay in
// // //        `visible` — it's also the first entry in FIRST/preferred below, and
// // //        excluding it here meant that lookup returned nothing for it, so the
// // //        column (and the data under it) silently vanished from the table via
// // //        the final .filter(Boolean), even though the field and its data exist
// // //        on every row. */
// // //     const visible = list.filter((f) => f.k !== 'displayName' && !HIDDEN_COLUMNS.has(f.k));
// // //     const preferred = ['barcode', ...FIRST, 'businessId', 'itemId'];
// // //     const ordered = [
// // //       ...preferred.map((k) => visible.find((f) => f.k === k)
// // //         || (['barcode', 'businessId', 'itemId'].includes(k) ? { k, type: 'text' }
// // //           : null)).filter(Boolean),
// // //       ...visible.filter((f) => !preferred.includes(f.k)),
// // //     ];
// // //     return {
// // //       title: 'product-eccom',
// // //       basePath: '/admin/ecommerce/',
// // //       slugPath: 'product-eccom',
// // //       endpoint: '/api/product-eccom',
// // //       scope: ['business'],
// // //       /* ADD opens a form with every field of the collection (./add) */
// // //       addHref: '/admin/ecommerce/product-eccom/add',
// // //       pager: 'numbered',
// // //       sortable: true,
// // //       actionVariant: 'dropdown',
// // //       actionMenu: [
// // //         { label: 'View', icon: 'eye', onClick: (r) => setViewing(r) },
// // //         {
// // //           /* the Add form loads the saved product by its barcode and Save updates it (one per item) */
// // //           label: 'Edit',
// // //           icon: 'pencil',
// // //           to: editHref,
// // //         },
// // //         // {
// // //         //   label: 'Edit Item',
// // //         //   icon: 'box',
// // //         //   to: (r) => '/admin/inventory/item/' + r.itemId,
// // //         // },
// // //       ],
// // //       columns: [
// // //         { k: 'barcodeImage', t: 'Images', f: 'image', value: (r) => r.barcodeImage || '' },
// // //         ...ordered.map(columnFor),
// // //       ],
// // //     };
// // //   }, [fields]);

// // //   if (!business) return <div className="card p-6 text-[13px] text-inkmuted">Select a Business in the top bar first.</div>;
// // //   if (fields === null) return <div className="card p-6 text-[13px] text-inkmuted">Loading...</div>;
// // //   return (
// // //     <>
// // //       <ListView key={cfg.columns.map((c) => c.k).join('|')} cfg={cfg} />
// // //       <Modal
// // //         open={Boolean(viewing)}
// // //         title="Product details"
// // //         size="lg"
// // //         onClose={() => setViewing(null)}
// // //         footer={viewing && (
// // //           <>
// // //             <button type="button" className="btn" onClick={() => setViewing(null)}>Close</button>
// // //             <button type="button" className="btn btn-primary" onClick={() => router.push(editHref(viewing))}>
// // //               <Icon name="pencil" size={14} /> Edit
// // //             </button>
// // //           </>
// // //         )}
// // //       >
// // //         {viewing && <ProductView row={viewing} />}
// // //       </Modal>
// // //     </>
// // //   );
// // // }













// // 'use client';
// // import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// // import { useRouter } from 'next/navigation';
// // import ListView from '@/components/ListviewEccom';
// // import Modal from '@/components/Modal';
// // import Icon from '@/components/Icon';
// // import ProductImage, { FallbackImg } from '@/components/ProductImage';
// // import { useScope } from '@/components/ScopeContext';

// // /* E-commerce -> product-eccom (19-10-2026).

// //    A test screen over the `ecommerceproduct` collection that the separate
// //    e-commerce project writes (built there from barcodeLabel). Read through
// //    /api/product-eccom, which returns the documents exactly as stored.

// //    THE COLUMNS ARE THE COLLECTION'S OWN FIELDS. The page first asks the API
// //    which fields the documents carry (?fields=1) and makes one column per
// //    field, so a field added or renamed on the e-commerce side appears here
// //    with no change to this file. The most useful ones are put first; the rest
// //    follow in the order the collection has them. Column visibility hides any.

// //    ADD opens ./add - a form with one input per field of the collection. The
// //    row action opens the Item the product was made from. */

// // /* Mandatory visible grid field keys (after Action, Select, Images).
// //    Other fields remain stored in MongoDB and visible inside the View popup. */
// // const GRID_FIELD_KEYS = [
// //   'barcode',
// //   'isPublished',
// //   'barcodeQtyOverride',
// //   'productType',
// //   'byWeave',
// //   'byCraft',
// //   'byOccasion',
// // ];
// // const CORE_FIELD_KEYS = [...GRID_FIELD_KEYS, 'businessId'];
// // const PRODUCT_LIST_FIXED_QUERY = { allErpBarcodes: '1' };

// // /* camelCase -> "Camel Case" */
// // const labelOf = (k) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
// // const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
// // const CLASSIFICATION_COLUMNS = new Set(['byColour', 'byCraft', 'byOccasion', 'byWeave']);
// // const CLASSIFICATION_FILTERS = [
// //   ['byWeave', 'By Weave'],
// //   ['byCraft', 'By Craft'],
// //   ['byOccasion', 'By Occasion'],
// //   ['byColour', 'By Colour'],
// // ];

// // const CLASSIFICATION_FILTER_LABELS = new Map(CLASSIFICATION_FILTERS);

// // /* The filter columns the table shows after the built-in five: every filter
// //    assigned to a Product Type on E-commerce -> Product Type. The ERP is the
// //    source of truth - assigning BY DESIGN to a group makes a "By Design"
// //    column available here, and removing it takes the column away again. The
// //    stored field is the filter key; its values arrive as `<key>Display`. */
// // const mergeConfiguredFilters = (types) => {
// //   const byKey = new Map();

// //   const add = (rawKey, rawLabel, rawOrder) => {
// //     const key = String(rawKey || '').trim();
// //     if (!key) return;
// //     const label = String(rawLabel || '').trim()
// //       || CLASSIFICATION_FILTER_LABELS.get(key)
// //       || labelOf(key);
// //     const order = Number.isFinite(Number(rawOrder)) ? Number(rawOrder) : 999;
// //     const current = byKey.get(key);
// //     if (!current) {
// //       byKey.set(key, { key, label, order });
// //       return;
// //     }
// //     if (!current.label) current.label = label;
// //     if (order < current.order) current.order = order;
// //   };

// //   (Array.isArray(types) ? types : []).forEach((type) => {
// //     (Array.isArray(type?.filterConfig) ? type.filterConfig : []).forEach((entry) => {
// //       if (!entry || entry.isVisible === false) return;
// //       add(entry.key || entry.field, entry.displayLabel || entry.label, entry.displayOrder);
// //     });
// //     (Array.isArray(type?.filters) ? type.filters : []).forEach((entry, index) => {
// //       if (entry && typeof entry === 'object') add(entry.key || entry.field, entry.displayLabel || entry.label, entry.displayOrder ?? index);
// //       else add(entry, '', index);
// //     });
// //   });

// //   return [...byKey.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
// // };

// // const selectedFiltersFor = (row, filters = []) => {
// //   const labels = new Map([
// //     ...CLASSIFICATION_FILTERS,
// //     ...filters.map((filter) => [filter.key, filter.label]),
// //   ]);
// //   return [...labels.entries()]
// //     .map(([key, label]) => {
// //       const value = String(row[`${key}Display`] || '').trim();
// //       return value ? `${label}: ${value}` : '';
// //     })
// //     .filter(Boolean)
// //     .join('; ');
// // };

// // function columnFor({ k, type }, productTypeLabels, filterLabels) {
// //   if (k === 'barcode') {
// //     return {
// //       k,
// //       t: 'Barcode',
// //       thClass: 'w-[1%] whitespace-nowrap !px-2',
// //       tdClass: 'w-[1%] whitespace-nowrap !px-2 !py-1',
// //       value: (r) => r.barcode || '',
// //     };
// //   }
// //   if (k === 'isPublished') {
// //     return {
// //       k,
// //       t: 'Status',
// //       sortKey: 'isPublished',
// //       thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
// //       tdClass: 'w-[1%] whitespace-nowrap text-center !px-1.5 !py-1',
// //       value: (r) => (r.isPublished ? 'Active' : 'Inactive'),
// //       render: (r) => (
// //         <span
// //           title={r.isPublished ? 'Active' : 'Inactive'}
// //           aria-label={r.isPublished ? 'Active' : 'Inactive'}
// //           className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${
// //             r.isPublished
// //               ? 'bg-emerald-100 text-emerald-700'
// //               : 'bg-rose-100 text-rose-700'
// //           }`}
// //         >
// //           <Icon name={r.isPublished ? 'check' : 'x'} size={12} stroke={2.4} />
// //         </span>
// //       ),
// //     };
// //   }
// //   if (k === 'barcodeQtyOverride') {
// //     return {
// //       k,
// //       t: 'QTY',
// //       sortKey: 'requiredQty',
// //       thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
// //       tdClass: 'w-[1%] whitespace-nowrap text-center font-medium !px-1.5 !py-1',
// //       value: (r) => {
// //         const q = r.requiredQty ?? r.barcodeQtyOverride ?? r.dbQty;
// //         return q !== undefined && q !== null ? q : '';
// //       },
// //     };
// //   }
// //   if (k === 'productType') {
// //     return {
// //       k,
// //       t: 'Product Type',
// //       thClass: 'w-auto whitespace-nowrap !px-2',
// //       tdClass: 'w-auto whitespace-nowrap !px-2 !py-1',
// //       value: (r) => {
// //         const raw = String(r.productType || '').trim();
// //         if (!raw) return '';
// //         return productTypeLabels?.get(raw.toUpperCase()) || raw;
// //       },
// //     };
// //   }
// //   if (k === 'businessId') {
// //     return {
// //       k,
// //       t: 'Business',
// //       thClass: 'w-auto whitespace-nowrap !px-2',
// //       tdClass: 'w-auto !px-2 !py-1',
// //       value: (r) => r.businessName || r.businessId || '',
// //     };
// //   }
// //   const configuredFilterLabel = filterLabels?.get(k);
// //   if (configuredFilterLabel || CLASSIFICATION_COLUMNS.has(k)) {
// //     return {
// //       k,
// //       t: configuredFilterLabel || labelOf(k),
// //       thClass: 'w-auto whitespace-nowrap !px-2',
// //       tdClass: 'w-auto !px-2 !py-1',
// //       value: (r) => r[`${k}Display`] || '',
// //     };
// //   }
// //   const t = labelOf(k);
// //   if (type === 'boolean') return { k, t, f: 'yesno' };
// //   if (type === 'date') return { k, t, f: 'datetime' };
// //   if (type === 'array') {
// //     return {
// //       k, t,
// //       value: (r) => {
// //         const list = Array.isArray(r[k]) ? r[k] : [];
// //         if (!list.length) return '';
// //         if (list.every(isId)) return String(list.length);
// //         return list.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ');
// //       },
// //     };
// //   }
// //   if (type === 'text' || type === 'number' || type === 'id') {
// //     return { k, t, value: (r) => (r[k] && typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k]) };
// //   }
// //   return { k, t };
// // }

// // const editHref = (r) => '/admin/ecommerce/product-eccom/add' + (r.barcode ? '?barcode=' + encodeURIComponent(r.barcode) : '');

// // /* The View popup: the row's saved fields, read-only. Rows already carry the display names
// //    (business, item, by* classifications) and the image, so nothing more is fetched. */
// // const VIEW_FIELDS = [
// //   ['Barcode', (r) => r.barcode],
// //   ['Product Name', (r) => r.displayName],
// //   ['Product Type', (r) => r.productType],
// //   ['Item', (r) => r.itemLabel],
// //   ['Business', (r) => r.businessName],
// //   ['Status', (r) => (r.isPublished ? 'Active' : 'Inactive')],
// //   ['Is Featured', (r) => (r.isFeatured ? 'Yes' : 'No')],
// //   ['Price', (r) => r.barcodePriceOverride],
// //   ['Required Quantity', (r) => (r.requiredQty ?? r.barcodeQtyOverride ?? r.dbQty)],
// //   ['E-Comm Off (%)', (r) => r.ecommOffPercent],
// //   /* Collection fields — only shown when the array is non-empty */
// //   ['By Weave', (r) => r.byWeaveDisplay || null],
// //   ['By Craft', (r) => r.byCraftDisplay || null],
// //   ['By Occasion', (r) => r.byOccasionDisplay || null],
// //   ['By Colour', (r) => r.byColourDisplay || null],
// //   ['Selected Filters', selectedFiltersFor],
// //   ['Print Description', (r) => r.printDescriptionOverride],
// //   ['Slug', (r) => r.slug],
// //   ['SEO Title', (r) => r.seoTitle],
// //   ['SEO Description', (r) => r.seoDescription],
// //   ['Additional Images', (r) => (Array.isArray(r.additionalImages) ? r.additionalImages.join(', ') : r.additionalImages)],
// //   ['Created At', (r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : '')],
// //   ['Updated At', (r) => (r.updatedAt ? new Date(r.updatedAt).toLocaleString('en-IN') : '')],
// // ];

// // /* The View popup's rows: the saved fields, plus one row per filter assigned
// //    to a Product Type that is not one of the built-in five. */
// // function viewFieldsFor(filters = []) {
// //   const extra = filters
// //     .filter((filter) => !CLASSIFICATION_FILTER_LABELS.has(filter.key))
// //     .map((filter) => [filter.label, (row) => row[`${filter.key}Display`] || null]);
// //   const selectedAt = VIEW_FIELDS.findIndex(([label]) => label === 'Selected Filters');
// //   const rows = [...VIEW_FIELDS];
// //   rows.splice(selectedAt >= 0 ? selectedAt : rows.length, 0, ...extra);
// //   const selectedIndex = rows.findIndex(([label]) => label === 'Selected Filters');
// //   if (selectedIndex >= 0) rows[selectedIndex] = ['Selected Filters', (row) => selectedFiltersFor(row, filters)];
// //   return rows;
// // }

// // function ProductView({ row, filters = [] }) {
// //   return (
// //     <div className="grid grid-cols-1 gap-4 md:grid-cols-[160px_1fr]">
// //       <div>
// //         {row.barcodeImage
// //           ? <FallbackImg src={row.barcodeImage} alt={row.displayName || row.barcode || 'Product image'} className="w-full rounded border border-line object-cover" />
// //           : <div className="flex h-40 items-center justify-center rounded border border-line text-[12px] text-inkmuted">No image</div>}
// //       </div>
// //       <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
// //         {viewFieldsFor(filters).map(([label, get]) => {
// //           const value = get(row);
// //           /* skip fields that explicitly returned null (e.g. empty collection arrays) */
// //           if (value === null) return null;
// //           return (
// //             <div key={label} className="border-b border-line pb-1.5">
// //               <dt className="text-[11px] uppercase text-inkmuted">{label}</dt>
// //               <dd className="break-words text-ink">{value === undefined || value === '' ? '—' : String(value)}</dd>
// //             </div>
// //           );
// //         })}
// //       </dl>
// //     </div>
// //   );
// // }

// // export default function ProductEccomPage() {
// //   const router = useRouter();
// //   const { business, location, businessReady } = useScope();
// //   const [fields, setFields] = useState(null);
// //   const [productTypeLabels, setProductTypeLabels] = useState(() => new Map());
// //   /* filters assigned to the Product Types in ERP -> extra table columns */
// //   const [configuredFilters, setConfiguredFilters] = useState(() => []);
// //   const [viewing, setViewing] = useState(null);
// //   const [previewImage, setPreviewImage] = useState(null);
// //   /* Map<_id, { barcode, itemId }>: the listing row is a barcode, not the
// //      ecommerceproduct _id, so the barcode is what the PATCH must receive. */
// //   const [selectedProducts, setSelectedProducts] = useState(() => new Map());
// //   const [listResult, setListResult] = useState(null);
// //   const [selectingAll, setSelectingAll] = useState(false);
// //   const [bulkSaving, setBulkSaving] = useState(false);
// //   const [syncingImages, setSyncingImages] = useState(false);
// //   const [failedSyncIds, setFailedSyncIds] = useState([]);
// //   const [bulkMessage, setBulkMessage] = useState(null); // { tone: 'success' | 'warning' | 'error', text: string }
// //   const [listVersion, setListVersion] = useState(0);
// //   const selectionRequestRef = useRef(0);
// //   const selectionContextRef = useRef(null);

// //   useEffect(() => {
// //     selectionRequestRef.current += 1;
// //     setSelectedProducts(new Map());
// //     setListResult(null);
// //     setSelectingAll(false);
// //     setBulkMessage(null);
// //     setFailedSyncIds([]);
// //   }, [business, location]);

// //   const handleSelectionContextChange = useCallback((contextKey) => {
// //     if (selectionContextRef.current === contextKey) return;
// //     selectionContextRef.current = contextKey;
// //     selectionRequestRef.current += 1;
// //     setSelectedProducts(new Map());
// //     setListResult(null);
// //     setSelectingAll(false);
// //     setBulkMessage(null);
// //   }, []);

// //   const handleListResult = useCallback((result) => {
// //     setListResult({
// //       query: result.query,
// //       total: Math.max(0, Number(result.total) || 0),
// //     });
// //   }, []);

// //   const selectAllFilteredProducts = useCallback(async () => {
// //     if (!listResult?.query || !listResult.total || selectingAll) return;
// //     const requestId = ++selectionRequestRef.current;
// //     const params = new URLSearchParams(listResult.query);
// //     ['page', 'perPage', 'sortBy', 'sortDir'].forEach((key) => params.delete(key));
// //     params.set('selectionOnly', '1');
// //     setSelectingAll(true);
// //     setBulkMessage(null);

// //     try {
// //       const response = await fetch('/api/product-eccom?' + params.toString(), { cache: 'no-store' });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not select filtered products.');
// //       if (requestId !== selectionRequestRef.current) return;

// //       const rows = Array.isArray(result.rows) ? result.rows : [];
// //       const next = new Map(rows.map((row) => [
// //         String(row._id || ''),
// //         {
// //           barcode: String(row.barcode || '').trim(),
// //           itemId: String(row.itemId || '').trim(),
// //         },
// //       ]).filter(([id]) => id));
// //       setSelectedProducts(next);
// //       setListResult((current) => current
// //         ? { ...current, total: Math.max(0, Number(result.total) || 0) }
// //         : current);
// //     } catch (error) {
// //       if (requestId === selectionRequestRef.current) {
// //         setBulkMessage({ tone: 'error', text: error.message || 'Could not select filtered products.' });
// //       }
// //     } finally {
// //       if (requestId === selectionRequestRef.current) setSelectingAll(false);
// //     }
// //   }, [business, listResult, selectingAll]);

// //   const clearProductSelection = useCallback(() => {
// //     selectionRequestRef.current += 1;
// //     setSelectedProducts(new Map());
// //     setSelectingAll(false);
// //     setBulkMessage(null);
// //   }, []);

// //   const enableSelectedProducts = async () => {
// //     const items = [...selectedProducts.values()]
// //       .map((entry) => ({
// //         barcode: String(entry?.barcode || '').trim(),
// //         itemId: String(entry?.itemId || '').trim(),
// //       }))
// //       .filter((entry) => entry.barcode);
// //     if (!items.length || bulkSaving) return;
// //     setBulkSaving(true);
// //     setBulkMessage(null);

// //     try {
// //       const response = await fetch('/api/product-eccom', {
// //         method: 'PATCH',
// //         headers: { 'Content-Type': 'application/json' },
// //         body: JSON.stringify({ business, items, isPublished: true }),
// //       });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not publish selected products.');
// //       const confirmedCount = (Number(result.inserted) || 0) + (Number(result.updated) || 0);
// //       const notes = [];
// //       if (result.inserted) notes.push(`${result.inserted} added & published`);
// //       if (result.updated) notes.push(`${result.updated} published`);
// //       if (result.skippedNoImageCount) {
// //         notes.push(`${result.skippedNoImageCount} skipped (missing or invalid image)`);
// //       } else if (result.skipped) {
// //         notes.push(`${result.skipped} skipped`);
// //       }
// //       if (result.failed) {
// //         notes.push(`${result.failed} failed`);
// //       }
// //       if (confirmedCount > 0) setSelectedProducts(new Map());
// //       setBulkMessage({
// //         tone: result.failed ? 'error' : (result.skipped ? 'warning' : 'success'),
// //         text: (notes.length ? notes.join(' · ') : 'No products were published') + '.',
// //       });
// //       setListVersion((version) => version + 1);
// //     } catch (error) {
// //       setBulkMessage({ tone: 'error', text: error.message || 'Could not publish selected products.' });
// //     } finally {
// //       setBulkSaving(false);
// //     }
// //   };

// //   const disableSelectedProducts = async () => {
// //     const items = [...selectedProducts.values()]
// //       .map((entry) => ({
// //         barcode: String(entry?.barcode || '').trim(),
// //         itemId: String(entry?.itemId || '').trim(),
// //       }))
// //       .filter((entry) => entry.barcode);
// //     if (!items.length || bulkSaving) return;
// //     setBulkSaving(true);
// //     setBulkMessage(null);

// //     try {
// //       const response = await fetch('/api/product-eccom', {
// //         method: 'PATCH',
// //         headers: { 'Content-Type': 'application/json' },
// //         body: JSON.stringify({ business, items, isPublished: false }),
// //       });
// //       const result = await response.json().catch(() => ({}));
// //       if (!response.ok) throw new Error(result.error || 'Could not hide selected products.');
// //       const updatedCount = Number(result.updated) || 0;
// //       const skippedCount = Number(result.skipped) || 0;
// //       const failedCount = Number(result.failed) || 0;
// //       if (updatedCount > 0 && failedCount === 0) {
// //         setSelectedProducts(new Map());
// //       }
// //       const parts = [`${updatedCount} product${updatedCount === 1 ? '' : 's'} hidden from e-commerce`];
// //       if (skippedCount) parts.push(`${skippedCount} already hidden or unlinked`);
// //       if (failedCount) parts.push(`${failedCount} failed`);
// //       setBulkMessage({
// //         tone: failedCount ? 'error' : (updatedCount > 0 ? 'success' : 'warning'),
// //         text: parts.join(' · ') + '.',
// //       });
// //       setListVersion((version) => version + 1);
// //     } catch (error) {
// //       setBulkMessage({ tone: 'error', text: error.message || 'Could not hide selected products.' });
// //     } finally {
// //       setBulkSaving(false);
// //     }
// //   };

// //   const syncProductImages = async ({ retryFailed = false, allRecords = false } = {}) => {
// //     if (syncingImages || bulkSaving) return;
// //     setSyncingImages(true);
// //     setBulkMessage(null);
// //     try {
// //       let cursorId = '';
// //       let totalProcessed = 0;
// //       let totalUpdated = 0;
// //       let totalValid = 0;
// //       let totalMissing = 0;
// //       let totalBroken = 0;
// //       const nextFailedIds = [];
// //       let keepGoing = true;
// //       let batches = 0;

// //       while (keepGoing && batches < 20) {
// //         batches += 1;
// //         const response = await fetch('/api/v1/admin/ecommerce-product/sync-images', {
// //           method: 'POST',
// //           headers: { 'Content-Type': 'application/json' },
// //           body: JSON.stringify({
// //             business,
// //             batchSize: 50,
// //             cursorId: retryFailed ? '' : cursorId,
// //             failedIds: retryFailed ? failedSyncIds : [],
// //             onlyMissingOrOutdated: !allRecords && !retryFailed,
// //           }),
// //         });
// //         const result = await response.json().catch(() => ({}));
// //         if (!response.ok) throw new Error(result.error || 'Could not synchronize product images.');
// //         totalProcessed += Number(result.processed) || 0;
// //         totalUpdated += Number(result.updated) || 0;
// //         totalValid += Number(result.valid) || 0;
// //         totalMissing += Number(result.missing) || 0;
// //         totalBroken += Number(result.broken) || 0;
// //         if (Array.isArray(result.failedItems)) {
// //           result.failedItems.forEach((item) => {
// //             if (item?.id) nextFailedIds.push(String(item.id));
// //           });
// //         }
// //         keepGoing = Boolean(!retryFailed && result.hasMore && result.nextCursor);
// //         cursorId = result.nextCursor || '';
// //       }

// //       setFailedSyncIds(nextFailedIds);
// //       const summaryParts = [
// //         `${totalProcessed} checked`,
// //         `${totalUpdated} updated`,
// //         `${totalValid} valid`,
// //       ];
// //       if (totalMissing) summaryParts.push(`${totalMissing} missing`);
// //       if (totalBroken) summaryParts.push(`${totalBroken} broken`);
// //       if (nextFailedIds.length) summaryParts.push(`${nextFailedIds.length} failed`);
// //       setBulkMessage({
// //         tone: nextFailedIds.length ? 'warning' : 'success',
// //         text: `Image sync complete: ${summaryParts.join(' · ')}.`,
// //       });
// //       setListVersion((version) => version + 1);
// //     } catch (error) {
// //       setBulkMessage({ tone: 'error', text: error.message || 'Could not synchronize product images.' });
// //     } finally {
// //       setSyncingImages(false);
// //     }
// //   };

// //   useEffect(() => {
// //     let off = false;
// //     setFields(null);
// //     const url = business
// //       ? '/api/product-eccom?fields=1&business=' + encodeURIComponent(business)
// //       : '/api/product-eccom?fields=1';
// //     fetch(url, { cache: 'no-store' })
// //       .then((r) => r.json())
// //       .then((d) => { if (!off) setFields(Array.isArray(d.fields) ? d.fields : []); })
// //       .catch(() => { if (!off) setFields([]); });
// //     return () => { off = true; };
// //   }, [business]);

// //   useEffect(() => {
// //     if (!business) {
// //       setProductTypeLabels(new Map());
// //       setConfiguredFilters([]);
// //       return undefined;
// //     }
// //     let off = false;
// //     fetch('/api/v1/admin/product-types?all=1&business=' + encodeURIComponent(business), { cache: 'no-store' })
// //       .then((r) => r.json())
// //       .then((d) => {
// //         if (off) return;
// //         const map = new Map();
// //         (Array.isArray(d.types) ? d.types : []).forEach((pt) => {
// //           const val = String(pt?.value || '').trim().toUpperCase();
// //           const lbl = String(pt?.label || pt?.displayName || pt?.value || '').trim();
// //           if (val && lbl) map.set(val, lbl);
// //         });
// //         setProductTypeLabels(map);
// //         setConfiguredFilters(mergeConfiguredFilters(d.types));
// //       })
// //       .catch(() => { if (!off) { setProductTypeLabels(new Map()); setConfiguredFilters([]); } });
// //     return () => { off = true; };
// //   }, [business]);

// //   const cfg = useMemo(() => {
// //     const list = fields || [];
// //     const filterKeys = configuredFilters.map((filter) => filter.key);
// //     const filterLabels = new Map(configuredFilters.map((filter) => [filter.key, filter.label]));
// //     const fieldOf = (k) => list.find((f) => f.k === k)
// //       || (CORE_FIELD_KEYS.includes(k) || filterKeys.includes(k)
// //         ? {
// //           k,
// //           type: filterKeys.includes(k)
// //             ? 'array'
// //             : k === 'barcodeQtyOverride'
// //               ? 'number'
// //               : k === 'isPublished'
// //                 ? 'boolean'
// //                 : 'text',
// //         }
// //         : null);
// //     const gridFields = [
// //       ...GRID_FIELD_KEYS,
// //       ...filterKeys.filter((key) => !GRID_FIELD_KEYS.includes(key) && key !== 'businessId'),
// //       'businessId',
// //     ].map(fieldOf).filter(Boolean);
// //     return {
// //       title: 'E-commerce Products',
// //       basePath: '/admin/ecommerce/',
// //       slugPath: 'product-eccom',
// //       endpoint: '/api/product-eccom',
// //       /* what the table says when a search (barcode pattern included) answers
// //          with nothing */
// //       emptyText: 'No matching products found.',
// //       /* business AND location: the top bar's Company and Location are this
// //          page's data context, so the list waits for both to resolve before it
// //          queries rather than loading the whole company first. */
// //       scope: ['business', 'location'],
// //       allowAllBusinesses: true,
// //       fixedQuery: PRODUCT_LIST_FIXED_QUERY,
// //       onListResult: handleListResult,
// //       onSelectionContextChange: handleSelectionContextChange,
// //       fullExport: {
// //         endpoint: '/api/product-eccom',
// //         title: 'Ecommerce Product Export',
// //         fileBase: 'Ecommerce_Products',
// //         fastMode: true, // Skip unnecessary data enrichment
// //       },
// //       /* The Master Stock Report's filter set, applied server-side to the same
// //          barcode / item records these products are built from. The route reads
// //          these keys by name - see resolveProductFilters in /api/product-eccom. */
// //       headerDates: ['startDate', 'endDate'],
// //       filters: [
// //         /* The Master Stock Report's Barcode Number search, reused as-is: type
// //            or scan a number, pick from the suggestions, press Enter and repeat.
// //            Several barcodes can be chosen at once and the list answers ANY of
// //            them (the route matches on barcodeNo / barcodeGenerated / oldBarcode). */
// //         {
// //           k: 'barcodeNo',
// //           label: 'Barcode Number',
// //           type: 'tags',
// //           placeholder: 'Type barcode, press Enter',
// //           suggest: '/api/reports/barcode-suggest',
// //         },
// //         { k: 'groupName', label: 'Group Name', type: 'ref', ref: 'product/group', all: 'Select Group', showAllOptions: true },
// //         { k: 'itemId', label: 'Item Code', type: 'ref', ref: 'item-code', multi: true, all: 'Type to search', showAllOptions: true },
// //         { k: 'hsn', label: 'HSN', type: 'text', placeholder: 'HSN code' },
// //         { k: 'gst', label: 'GST %', type: 'text', placeholder: 'GST %' },

// //         /* Location is drawn in the filter card's scope row, from the same
// //            useScope().locations list the top bar uses. Empty = All Locations.
// //            The scope row and the Basic Filters box are ONE control: same key,
// //            same list. `def` opens it on the location the top bar is on, so the
// //            first load is already the Company + Location context and not the
// //            whole company. */
// //         { k: 'locationFilter', label: 'Location', type: 'location', all: 'All Locations', def: '' },

// //         { k: 'city', label: 'City', type: 'city', placeholder: 'Type city', suggest: '/api/cities' },
// //         {
// //           k: 'supplierId', label: 'Supplier Name', type: 'ref', ref: 'supplier', multi: true,
// //           dependsOn: 'city', dependsParam: 'city', waitPlaceholder: 'Enter city first', all: 'Type to search',
// //         },
// //         { k: 'agentId', label: 'Agent', type: 'ref', ref: 'agent', multi: true, all: 'Type to search' },
// //         { k: 'uom', label: 'UOM', type: 'ref', ref: 'uom', all: 'All UOM' },

// //         { k: 'rspMin', label: 'RSP Min', type: 'text', placeholder: 'Min RSP' },
// //         { k: 'rspMax', label: 'RSP Max', type: 'text', placeholder: 'Max RSP' },
// //         { k: 'rspOfferPriceMin', label: 'RSP Offer Price Min', type: 'text', placeholder: 'Min offer price' },
// //         { k: 'rspOfferPriceMax', label: 'RSP Offer Price Max', type: 'text', placeholder: 'Max offer price' },
// //         { k: 'wspMin', label: 'WSP Min', type: 'text', placeholder: 'Min WSP' },
// //         { k: 'wspMax', label: 'WSP Max', type: 'text', placeholder: 'Max WSP' },
// //         { k: 'ecomMin', label: 'E COM Min', type: 'text', placeholder: 'Min E COM' },
// //         { k: 'ecomMax', label: 'E COM Max', type: 'text', placeholder: 'Max E COM' },
// //         { k: 'ageMin', label: 'Age Min (days)', type: 'text', placeholder: 'Min age' },
// //         { k: 'ageMax', label: 'Age Max (days)', type: 'text', placeholder: 'Max age' },
// //         { k: 'costPriceMin', label: 'Cost Price Min', type: 'text', placeholder: 'Min cost' },
// //         { k: 'costPriceMax', label: 'Cost Price Max', type: 'text', placeholder: 'Max cost' },
// //         { k: 'discount', label: 'Discount %', type: 'text', placeholder: 'Discount %' },

// //         { k: 'patternSupplierNo', label: 'Supplier No', type: 'text', placeholder: 'Supplier code' },
// //         { k: 'patternGrcNo', label: 'GRC No', type: 'text', placeholder: 'GRC number' },
// //         { k: 'patternSlNo', label: 'SL No', type: 'text' },
// //         { k: 'patternQty', label: 'Qty', type: 'text' },
// //         { k: 'startDate', label: 'From Date', type: 'date' },
// //         { k: 'endDate', label: 'To Date', type: 'date' },
// //       ],
// //       filterGroups: [
// //         {
// //           title: 'Basic Filters',
// //           icon: 'barcode',
// //           color: '#2563a9',
// //           cols: 5,
// //           fields: ['barcodeNo', 'groupName', 'itemId', 'hsn', 'gst'],
// //         },
// //         {
// //           title: 'Supplier & Inventory',
// //           icon: 'truck',
// //           color: '#16a34a',
// //           cols: 4,
// //           fields: ['agentId', 'city', 'supplierId', 'uom'],
// //         },
// //         {
// //           title: 'Price Filters',
// //           icon: 'calculator',
// //           color: '#f59e0b',
// //           cols: 3,
// //           fields: [
// //             { label: 'RSP', range: ['rspMin', 'rspMax'] },
// //             { label: 'RSP Offer Price', range: ['rspOfferPriceMin', 'rspOfferPriceMax'] },
// //             { label: 'WSP', range: ['wspMin', 'wspMax'] },
// //             { label: 'E Com', range: ['ecomMin', 'ecomMax'] },
// //             { label: 'Age (Days)', range: ['ageMin', 'ageMax'] },
// //             { label: 'Cost Price', range: ['costPriceMin', 'costPriceMax'] },
// //             'discount',
// //           ],
// //         },
// //         {
// //           title: 'Barcode Pattern',
// //           icon: 'barcode',
// //           color: '#7c3aed',
// //           cols: 4,
// //           fields: ['patternSupplierNo', 'patternGrcNo', 'patternSlNo', 'patternQty'],
// //         },
// //       ],
// //       /* ADD opens a form with every field of the collection (./add) */
// //       addHref: '/admin/ecommerce/product-eccom/add',
// //       beforeTable: listResult && (
// //         <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded border border-line bg-white px-2.5 py-2">
// //           <span className="mr-1.5 text-[12px] font-medium text-ink">
// //             {listResult.total} PRODUCTS FOUND
// //           </span>
// //           <span className="mr-1.5 text-[12px] font-medium text-ink">
// //             {selectedProducts.size} PRODUCTS SELECTED
// //           </span>
// //           <button
// //             type="button"
// //             className="btn !h-7 !px-2.5 !text-[12px]"
// //             disabled={selectingAll || bulkSaving || !listResult.total}
// //             onClick={selectedProducts.size === listResult.total && listResult.total > 0
// //               ? clearProductSelection
// //               : selectAllFilteredProducts}
// //           >
// //             {selectingAll
// //               ? 'Selecting...'
// //               : selectedProducts.size === listResult.total && listResult.total > 0
// //                 ? 'Unselect All'
// //                 : 'Select All'}
// //           </button>
// //           <button
// //             type="button"
// //             className="btn btn-primary !h-7 !px-2.5 !text-[12px]"
// //             disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
// //             onClick={enableSelectedProducts}
// //           >
// //             {bulkSaving ? 'Saving...' : 'Show in E-commerce'}
// //           </button>
// //           <button
// //             type="button"
// //             className="btn !h-7 !px-2.5 !text-[12px] border border-rose-300 text-rose-700 hover:bg-rose-50"
// //             disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
// //             onClick={disableSelectedProducts}
// //           >
// //             {bulkSaving ? 'Saving...' : 'Hide from E-commerce'}
// //           </button>
// //           <button
// //             type="button"
// //             className="btn btn-ghost !h-7 !px-2.5 !text-[12px]"
// //             disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
// //             onClick={clearProductSelection}
// //           >
// //             Clear selection
// //           </button>
// //           <button
// //             type="button"
// //             className="btn !h-7 !px-2.5 !text-[12px] border border-sky-300 text-sky-700 hover:bg-sky-50"
// //             disabled={syncingImages || bulkSaving}
// //             onClick={() => syncProductImages({ allRecords: true })}
// //           >
// //             {syncingImages ? 'Syncing Images...' : 'Sync Images'}
// //           </button>
// //           {failedSyncIds.length > 0 && (
// //             <button
// //               type="button"
// //               className="btn !h-7 !px-2.5 !text-[12px] border border-amber-300 text-amber-800 hover:bg-amber-50"
// //               disabled={syncingImages || bulkSaving}
// //               onClick={() => syncProductImages({ retryFailed: true })}
// //             >
// //               Retry Failed ({failedSyncIds.length})
// //             </button>
// //           )}
// //           {bulkMessage && (
// //             <span
// //               className={`w-full text-[12px] ${
// //                 bulkMessage.tone === 'error'
// //                   ? 'text-danger'
// //                   : bulkMessage.tone === 'warning'
// //                     ? 'text-amber-700'
// //                     : 'text-emerald-700'
// //               }`}
// //               role="status"
// //             >
// //               {bulkMessage.text}
// //             </span>
// //           )}
// //         </div>
// //       ),
// //       pager: 'numbered',
// //       sortable: true,
// //       actionVariant: 'buttons',
// //       /* One compact button under another, not a horizontal row: the Action
// //          column gives its width back to the product data. Each entry keeps the
// //          icon, colour and tooltip it already declares in actionMenu. */
// //       actionLayout: 'vertical',
// //       actionIconOnly: true,
// //       nowrapHead: true,
// //       compact: true,
// //       actionMenu: [
// //         { label: 'View', tooltip: 'View Product Details', icon: 'eye', tone: 'act-blue', onClick: (r) => setViewing(r) },
// //         {
// //           /* the Add form loads the saved product by its barcode and Save updates it (one per item) */
// //           label: 'Edit',
// //           tooltip: 'Edit Product',
// //           icon: 'pencil',
// //           tone: 'act-amber',
// //           to: editHref,
// //         },
// //         {
// //           label: (r) => (r.isPublished ? 'Disable' : 'Enable'),
// //           tooltip: (r) => (r.isPublished ? 'Disable (Hide from Website)' : 'Enable (Show on Website)'),
// //           icon: (r) => (r.isPublished ? 'toggleOff' : 'checkCircle'),
// //           tone: (r) => (r.isPublished ? 'act-red' : 'act-green'),
// //           onClick: async (r) => {
// //             if (!r.barcode || bulkSaving) return;
// //             const nextPublished = !r.isPublished;
// //             setBulkSaving(true);
// //             setBulkMessage(null);
// //             try {
// //               const res = await fetch('/api/product-eccom', {
// //                 method: 'PATCH',
// //                 headers: { 'Content-Type': 'application/json' },
// //                 body: JSON.stringify({
// //                   business: r.businessId || business,
// //                   items: [{ barcode: r.barcode, itemId: r.itemId }],
// //                   isPublished: nextPublished,
// //                 }),
// //               });
// //               const data = await res.json().catch(() => ({}));
// //               if (!res.ok) {
// //                 setBulkMessage({ tone: 'error', text: data.error || 'Failed to update product status.' });
// //                 return;
// //               }
// //               if (nextPublished && data.skippedNoImageCount) {
// //                 const reason = data.skippedNoImage?.[0]?.reason || 'Product has no valid accessible image.';
// //                 setBulkMessage({ tone: 'warning', text: `Cannot publish ${r.barcode}: ${reason}` });
// //                 return;
// //               }
// //               setBulkMessage({
// //                 tone: 'success',
// //                 text: `${r.barcode} ${nextPublished ? 'published to e-commerce' : 'hidden from e-commerce'}.`,
// //               });
// //               setListVersion((v) => v + 1);
// //             } catch (e) {
// //               setBulkMessage({ tone: 'error', text: e.message || 'Failed to update product status.' });
// //             } finally {
// //               setBulkSaving(false);
// //             }
// //           },
// //         },
// //       ],
// //       columns: [
// //         {
// //           k: 'barcodeImage',
// //           t: 'Image',
// //           f: 'image',
// //           thClass: 'w-[1%] whitespace-nowrap text-center !px-1',
// //           tdClass: 'w-[1%] whitespace-nowrap !p-1 align-middle',
// //           value: (r) => r.barcodeImage || '',
// //           render: (r) => (
// //             <ProductImage
// //               src={r.barcodeImage ? String(r.barcodeImage) : ''}
// //               alt={String(r.displayName || r.barcode || '')}
// //               size={44}
// //               fit="contain"
// //               onOpen={r.barcodeImage
// //                 ? () => setPreviewImage({
// //                   src: String(r.barcodeImage),
// //                   title: [r.barcode, r.displayName].filter(Boolean).join(' — ') || 'Product Image',
// //                 })
// //                 : undefined}
// //             />
// //           ),
// //         },
// //         {
// //           k: 'selectProduct',
// //           t: 'Select',
// //           thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
// //           tdClass: 'w-[1%] whitespace-nowrap text-center !px-1.5 !py-1',
// //           render: (row) => (
// //             <input
// //               type="checkbox"
// //               checked={selectedProducts.has(row._id)}
// //               disabled={selectingAll}
// //               aria-label={`Select product ${row.barcode || row.displayName || row._id}`}
// //               onChange={() => {
// //                 setSelectedProducts((current) => {
// //                   const next = new Map(current);
// //                   if (next.has(row._id)) next.delete(row._id);
// //                   else next.set(row._id, {
// //                     barcode: String(row.barcode || '').trim(),
// //                     itemId: String(row.itemId || '').trim(),
// //                   });
// //                   return next;
// //                 });
// //               }}
// //             />
// //           ),
// //         },
// //         ...gridFields.map((field) => columnFor(field, productTypeLabels, filterLabels)),
// //       ],
// //     };
// //   }, [
// //     bulkMessage,
// //     bulkSaving,
// //     business,
// //     clearProductSelection,
// //     configuredFilters,
// //     disableSelectedProducts,
// //     enableSelectedProducts,
// //     failedSyncIds,
// //     fields,
// //     handleListResult,
// //     handleSelectionContextChange,
// //     listResult,
// //     location,
// //     productTypeLabels,
// //     selectAllFilteredProducts,
// //     selectingAll,
// //     selectedProducts,
// //     syncProductImages,
// //     syncingImages,
// //   ]);

// //   if (!businessReady || fields === null) return <div className="card p-6 text-[13px] text-inkmuted">Loading...</div>;
// //   return (
// //     <>
// //       <ListView
// //         key={`${business || ''}:${location || ''}|${cfg.columns.map((c) => c.k).join('|')}`}
// //         cfg={cfg}
// //         reloadKey={listVersion}
// //       />
// //       <Modal
// //         open={Boolean(viewing)}
// //         title="Product details"
// //         size="lg"
// //         onClose={() => setViewing(null)}
// //         footer={viewing && (
// //           <>
// //             <button type="button" className="btn" onClick={() => setViewing(null)}>Close</button>
// //             <button type="button" className="btn btn-primary" onClick={() => router.push(editHref(viewing))}>
// //               <Icon name="pencil" size={14} /> Edit
// //             </button>
// //           </>
// //         )}
// //       >
// //         {viewing && <ProductView row={viewing} filters={configuredFilters} />}
// //       </Modal>
// //       <Modal
// //         open={Boolean(previewImage)}
// //         title={previewImage?.title || 'Product Image'}
// //         size="md"
// //         onClose={() => setPreviewImage(null)}
// //         footer={
// //           <button type="button" className="btn" onClick={() => setPreviewImage(null)}>
// //             Close
// //           </button>
// //         }
// //       >
// //         {previewImage && (
// //           <div className="flex items-center justify-center bg-[#f8fafc] p-2 rounded">
// //             <img
// //               src={previewImage.src}
// //               alt={previewImage.title || 'Product image preview'}
// //               className="mx-auto max-h-[75vh] w-auto max-w-full rounded object-contain"
// //             />
// //           </div>
// //         )}
// //       </Modal>
// //     </>
// //   );
// // }



// // 'use client';
// // import { useEffect, useMemo, useState } from 'react';
// // import { useRouter } from 'next/navigation';
// // import ListView from '@/components/ListviewEccom';
// // import Modal from '@/components/Modal';
// // import Icon from '@/components/Icon';
// // import { useScope } from '@/components/ScopeContext';

// // /* E-commerce -> product-eccom (19-10-2026).

// //    A test screen over the `ecommerceproduct` collection that the separate
// //    e-commerce project writes (built there from barcodeLabel). Read through
// //    /api/product-eccom, which returns the documents exactly as stored.

// //    THE COLUMNS ARE THE COLLECTION'S OWN FIELDS. The page first asks the API
// //    which fields the documents carry (?fields=1) and makes one column per
// //    field, so a field added or renamed on the e-commerce side appears here
// //    with no change to this file. The most useful ones are put first; the rest
// //    follow in the order the collection has them. Column visibility hides any.

// //    ADD opens ./add - a form with one input per field of the collection. The
// //    row action opens the Item the product was made from. */

// // /* shown first, in this order, when the collection has them */
// // const FIRST = [
// //   'ecommItemCode', 'productType', 'isPublished', 'isFeatured',
// //   'ecommOffPercent', 'barcodePriceOverride', 'barcodeQtyOverride', 'salesCount', 'slug',
// // ];

// // /* camelCase -> "Camel Case" */
// // const labelOf = (k) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
// // const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
// // const CLASSIFICATION_COLUMNS = new Set(['byFabric', 'byColour', 'byCraft', 'byOccasion', 'byWeave']);
// // const HIDDEN_COLUMNS = new Set([
// //   'barcodeQtyOverride', 'barcodeQualityOverride', 'barcodePriceOverride',
// //   'colorDescription', 'colourDescription', 'craftDescription', 'fabricDescription',
// //   'occasionDescription', 'printDescriptionOverride', 'weaveDescription',
// //   'image', 'images', 'additionalImages', 'byColour',
// //   /* only Is Published decides what the website shows */
// //   'status', 'isActive',
// // ]);

// // function columnFor({ k, type }) {
// //   if (k === 'barcode') return { k, t: 'Barcode', value: (r) => r.barcode || '' };
// //   if (k === 'ecommItemCode') return { k, t: 'E-Comm Item Code' };
// //   if (k === 'businessId') return { k, t: 'Business', value: (r) => r.businessName || r.businessId || '' };
// //   if (k === 'itemId') return { k, t: 'Item', value: (r) => r.itemLabel || r.itemId || '' };
// //   if (CLASSIFICATION_COLUMNS.has(k)) {
// //     return { k, t: labelOf(k), minWidth: 170, value: (r) => r[`${k}Display`] || '' };
// //   }
// //   const t = labelOf(k);
// //   if (type === 'boolean') return { k, t, f: 'yesno' };
// //   if (type === 'date') return { k, t, f: 'datetime' };
// //   if (type === 'array') {
// //     return {
// //       k, t,
// //       value: (r) => {
// //         const list = Array.isArray(r[k]) ? r[k] : [];
// //         if (!list.length) return '';
// //         if (list.every(isId)) return String(list.length);
// //         return list.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ');
// //       },
// //     };
// //   }
// //   if (type === 'text' || type === 'number' || type === 'id') {
// //     return { k, t, value: (r) => (r[k] && typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k]) };
// //   }
// //   return { k, t };
// // }

// // const editHref = (r) => '/admin/ecommerce/product-eccom/add' + (r.barcode ? '?barcode=' + encodeURIComponent(r.barcode) : '');

// // /* The View popup: the row's saved fields, read-only. Rows already carry the display names
// //    (business, item, by* classifications) and the image, so nothing more is fetched. */
// // const VIEW_FIELDS = [
// //   ['Barcode', (r) => r.barcode],
// //   ['Product Name', (r) => r.displayName],
// //   ['E-Comm Item Code', (r) => r.ecommItemCode],
// //   ['Product Type', (r) => r.productType],
// //   ['Item', (r) => r.itemLabel],
// //   ['Business', (r) => r.businessName],
// //   ['Is Published', (r) => (r.isPublished ? 'Yes' : 'No')],
// //   ['Is Featured', (r) => (r.isFeatured ? 'Yes' : 'No')],
// //   ['Price', (r) => r.barcodePriceOverride],
// //   ['Quantity', (r) => r.barcodeQtyOverride],
// //   ['E-Comm Off (%)', (r) => r.ecommOffPercent],
// //   ['By Weave', (r) => r.byWeaveDisplay],
// //   ['By Fabric', (r) => r.byFabricDisplay],
// //   ['By Craft', (r) => r.byCraftDisplay],
// //   ['By Occasion', (r) => r.byOccasionDisplay],
// //   ['By Colour', (r) => r.byColourDisplay],
// //   ['Print Description', (r) => r.printDescriptionOverride],
// //   ['Slug', (r) => r.slug],
// //   ['SEO Title', (r) => r.seoTitle],
// //   ['SEO Description', (r) => r.seoDescription],
// //   ['Additional Images', (r) => (Array.isArray(r.additionalImages) ? r.additionalImages.join(', ') : r.additionalImages)],
// //   ['Created At', (r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : '')],
// //   ['Updated At', (r) => (r.updatedAt ? new Date(r.updatedAt).toLocaleString('en-IN') : '')],
// // ];

// // function ProductView({ row }) {
// //   return (
// //     <div className="grid grid-cols-1 gap-4 md:grid-cols-[160px_1fr]">
// //       <div>
// //         {row.barcodeImage
// //           ? <img src={row.barcodeImage} alt={row.displayName || row.barcode || 'Product image'} className="w-full rounded border border-line object-cover" />
// //           : <div className="flex h-40 items-center justify-center rounded border border-line text-[12px] text-inkmuted">No image</div>}
// //       </div>
// //       <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
// //         {VIEW_FIELDS.map(([label, get]) => {
// //           const value = get(row);
// //           return (
// //             <div key={label} className="border-b border-line pb-1.5">
// //               <dt className="text-[11px] uppercase text-inkmuted">{label}</dt>
// //               <dd className="break-words text-ink">{value === undefined || value === null || value === '' ? '—' : String(value)}</dd>
// //             </div>
// //           );
// //         })}
// //       </dl>
// //     </div>
// //   );
// // }

// // export default function ProductEccomPage() {
// //   const router = useRouter();
// //   const { business } = useScope();
// //   const [fields, setFields] = useState(null);
// //   const [viewing, setViewing] = useState(null);

// //   useEffect(() => {
// //     /* wait for the scoped business before asking the API for field metadata -
// //        firing with an empty business= produced an incomplete/empty field list
// //        on first paint, which could in turn hide columns (and the data under
// //        them) on the very first render after navigating here. */
// //     if (!business) return undefined;
// //     let off = false;
// //     setFields(null);
// //     fetch('/api/product-eccom?fields=1&business=' + business, { cache: 'no-store' })
// //       .then((r) => r.json())
// //       .then((d) => { if (!off) setFields(Array.isArray(d.fields) ? d.fields : []); })
// //       .catch(() => { if (!off) setFields([]); });
// //     return () => { off = true; };
// //   }, [business]);

// //   const cfg = useMemo(() => {
// //     const list = fields || [];
// //     /* NOTE: only displayName is excluded here. ecommItemCode must stay in
// //        `visible` — it's also the first entry in FIRST/preferred below, and
// //        excluding it here meant that lookup returned nothing for it, so the
// //        column (and the data under it) silently vanished from the table via
// //        the final .filter(Boolean), even though the field and its data exist
// //        on every row. */
// //     const visible = list.filter((f) => f.k !== 'displayName' && !HIDDEN_COLUMNS.has(f.k));
// //     const preferred = ['barcode', ...FIRST, 'businessId', 'itemId'];
// //     const ordered = [
// //       ...preferred.map((k) => visible.find((f) => f.k === k)
// //         || (['barcode', 'businessId', 'itemId'].includes(k) ? { k, type: 'text' }
// //           : null)).filter(Boolean),
// //       ...visible.filter((f) => !preferred.includes(f.k)),
// //     ];
// //     return {
// //       title: 'product-eccom',
// //       basePath: '/admin/ecommerce/',
// //       slugPath: 'product-eccom',
// //       endpoint: '/api/product-eccom',
// //       scope: ['business'],
// //       /* ADD opens a form with every field of the collection (./add) */
// //       addHref: '/admin/ecommerce/product-eccom/add',
// //       pager: 'numbered',
// //       sortable: true,
// //       actionVariant: 'dropdown',
// //       actionMenu: [
// //         { label: 'View', icon: 'eye', onClick: (r) => setViewing(r) },
// //         {
// //           /* the Add form loads the saved product by its barcode and Save updates it (one per item) */
// //           label: 'Edit',
// //           icon: 'pencil',
// //           to: editHref,
// //         },
// //         // {
// //         //   label: 'Edit Item',
// //         //   icon: 'box',
// //         //   to: (r) => '/admin/inventory/item/' + r.itemId,
// //         // },
// //       ],
// //       columns: [
// //         { k: 'barcodeImage', t: 'Images', f: 'image', value: (r) => r.barcodeImage || '' },
// //         ...ordered.map(columnFor),
// //       ],
// //     };
// //   }, [fields]);

// //   if (!business) return <div className="card p-6 text-[13px] text-inkmuted">Select a Business in the top bar first.</div>;
// //   if (fields === null) return <div className="card p-6 text-[13px] text-inkmuted">Loading...</div>;
// //   return (
// //     <>
// //       <ListView key={cfg.columns.map((c) => c.k).join('|')} cfg={cfg} />
// //       <Modal
// //         open={Boolean(viewing)}
// //         title="Product details"
// //         size="lg"
// //         onClose={() => setViewing(null)}
// //         footer={viewing && (
// //           <>
// //             <button type="button" className="btn" onClick={() => setViewing(null)}>Close</button>
// //             <button type="button" className="btn btn-primary" onClick={() => router.push(editHref(viewing))}>
// //               <Icon name="pencil" size={14} /> Edit
// //             </button>
// //           </>
// //         )}
// //       >
// //         {viewing && <ProductView row={viewing} />}
// //       </Modal>
// //     </>
// //   );
// // }













// 'use client';
// import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// import { useRouter } from 'next/navigation';
// import ListView from '@/components/ListviewEccom';
// import Modal from '@/components/Modal';
// import Icon from '@/components/Icon';
// import ProductImage, { FallbackImg } from '@/components/ProductImage';
// import { useScope } from '@/components/ScopeContext';

// /* E-commerce -> product-eccom (19-10-2026).

//    A test screen over the `ecommerceproduct` collection that the separate
//    e-commerce project writes (built there from barcodeLabel). Read through
//    /api/product-eccom, which returns the documents exactly as stored.

//    THE COLUMNS ARE THE COLLECTION'S OWN FIELDS. The page first asks the API
//    which fields the documents carry (?fields=1) and makes one column per
//    field, so a field added or renamed on the e-commerce side appears here
//    with no change to this file. The most useful ones are put first; the rest
//    follow in the order the collection has them. Column visibility hides any.

//    ADD opens ./add - a form with one input per field of the collection. The
//    row action opens the Item the product was made from. */

// /* Mandatory visible grid field keys (after Action, Select, Images).
//    Other fields remain stored in MongoDB and visible inside the View popup. */
// const GRID_FIELD_KEYS = [
//   'barcode',
//   'isPublished',
//   'barcodeQtyOverride',
//   'productType',
//   'byWeave',
//   'byCraft',
//   'byOccasion',
// ];
// const CORE_FIELD_KEYS = [...GRID_FIELD_KEYS, 'locationName', 'businessId'];
// const PRODUCT_LIST_FIXED_QUERY = { allErpBarcodes: '1' };

// /* camelCase -> "Camel Case" */
// const labelOf = (k) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
// const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
// const CLASSIFICATION_COLUMNS = new Set(['byColour', 'byCraft', 'byOccasion', 'byWeave']);
// const CLASSIFICATION_FILTERS = [
//   ['byWeave', 'By Weave'],
//   ['byCraft', 'By Craft'],
//   ['byOccasion', 'By Occasion'],
//   ['byColour', 'By Colour'],
// ];

// const CLASSIFICATION_FILTER_LABELS = new Map(CLASSIFICATION_FILTERS);

// /* The filter columns the table shows after the built-in five: every filter
//    assigned to a Product Type on E-commerce -> Product Type. The ERP is the
//    source of truth - assigning BY DESIGN to a group makes a "By Design"
//    column available here, and removing it takes the column away again. The
//    stored field is the filter key; its values arrive as `<key>Display`. */
// const mergeConfiguredFilters = (types) => {
//   const byKey = new Map();

//   const add = (rawKey, rawLabel, rawOrder) => {
//     const key = String(rawKey || '').trim();
//     if (!key) return;
//     const label = String(rawLabel || '').trim()
//       || CLASSIFICATION_FILTER_LABELS.get(key)
//       || labelOf(key);
//     const order = Number.isFinite(Number(rawOrder)) ? Number(rawOrder) : 999;
//     const current = byKey.get(key);
//     if (!current) {
//       byKey.set(key, { key, label, order });
//       return;
//     }
//     if (!current.label) current.label = label;
//     if (order < current.order) current.order = order;
//   };

//   (Array.isArray(types) ? types : []).forEach((type) => {
//     (Array.isArray(type?.filterConfig) ? type.filterConfig : []).forEach((entry) => {
//       if (!entry || entry.isVisible === false) return;
//       add(entry.key || entry.field, entry.displayLabel || entry.label, entry.displayOrder);
//     });
//     (Array.isArray(type?.filters) ? type.filters : []).forEach((entry, index) => {
//       if (entry && typeof entry === 'object') add(entry.key || entry.field, entry.displayLabel || entry.label, entry.displayOrder ?? index);
//       else add(entry, '', index);
//     });
//   });

//   return [...byKey.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
// };

// const selectedFiltersFor = (row, filters = []) => {
//   const labels = new Map([
//     ...CLASSIFICATION_FILTERS,
//     ...filters.map((filter) => [filter.key, filter.label]),
//   ]);
//   return [...labels.entries()]
//     .map(([key, label]) => {
//       const value = String(row[`${key}Display`] || '').trim();
//       return value ? `${label}: ${value}` : '';
//     })
//     .filter(Boolean)
//     .join('; ');
// };

// function columnFor({ k, type }, productTypeLabels, filterLabels) {
//   if (k === 'barcode') {
//     return {
//       k,
//       t: 'Barcode',
//       thClass: 'w-[1%] whitespace-nowrap !px-2',
//       tdClass: 'w-[1%] whitespace-nowrap !px-2 !py-1',
//       value: (r) => r.barcode || '',
//     };
//   }
//   if (k === 'isPublished') {
//     return {
//       k,
//       t: 'Status',
//       sortKey: 'isPublished',
//       thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
//       tdClass: 'w-[1%] whitespace-nowrap text-center !px-1.5 !py-1',
//       value: (r) => (r.isPublished ? 'Active' : 'Inactive'),
//       render: (r) => (
//         <span
//           title={r.isPublished ? 'Active' : 'Inactive'}
//           aria-label={r.isPublished ? 'Active' : 'Inactive'}
//           className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${
//             r.isPublished
//               ? 'bg-emerald-100 text-emerald-700'
//               : 'bg-rose-100 text-rose-700'
//           }`}
//         >
//           <Icon name={r.isPublished ? 'check' : 'x'} size={12} stroke={2.4} />
//         </span>
//       ),
//     };
//   }
//   if (k === 'barcodeQtyOverride') {
//     return {
//       k,
//       t: 'QTY',
//       sortKey: 'requiredQty',
//       thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
//       tdClass: 'w-[1%] whitespace-nowrap text-center font-medium !px-1.5 !py-1',
//       value: (r) => {
//         const q = r.requiredQty ?? r.barcodeQtyOverride ?? r.dbQty;
//         return q !== undefined && q !== null ? q : '';
//       },
//     };
//   }
//   if (k === 'productType') {
//     return {
//       k,
//       t: 'Product Type',
//       thClass: 'w-auto whitespace-nowrap !px-2',
//       tdClass: 'w-auto whitespace-nowrap !px-2 !py-1',
//       value: (r) => {
//         const raw = String(r.productType || '').trim();
//         if (!raw) return '';
//         return productTypeLabels?.get(raw.toUpperCase()) || raw;
//       },
//     };
//   }
//   if (k === 'locationName') {
//     return {
//       k,
//       t: 'Location',
//       sortable: false,
//       thClass: 'w-auto whitespace-nowrap !px-2',
//       tdClass: 'w-auto whitespace-nowrap !px-2 !py-1',
//       value: (r) => r.locationName || '',
//     };
//   }
//   if (k === 'businessId') {
//     return {
//       k,
//       t: 'Business',
//       thClass: 'w-auto whitespace-nowrap !px-2',
//       tdClass: 'w-auto !px-2 !py-1',
//       value: (r) => r.businessName || r.businessId || '',
//     };
//   }
//   const configuredFilterLabel = filterLabels?.get(k);
//   if (configuredFilterLabel || CLASSIFICATION_COLUMNS.has(k)) {
//     return {
//       k,
//       t: configuredFilterLabel || labelOf(k),
//       thClass: 'w-auto whitespace-nowrap !px-2',
//       tdClass: 'w-auto !px-2 !py-1',
//       value: (r) => r[`${k}Display`] || '',
//     };
//   }
//   const t = labelOf(k);
//   if (type === 'boolean') return { k, t, f: 'yesno' };
//   if (type === 'date') return { k, t, f: 'datetime' };
//   if (type === 'array') {
//     return {
//       k, t,
//       value: (r) => {
//         const list = Array.isArray(r[k]) ? r[k] : [];
//         if (!list.length) return '';
//         if (list.every(isId)) return String(list.length);
//         return list.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ');
//       },
//     };
//   }
//   if (type === 'text' || type === 'number' || type === 'id') {
//     return { k, t, value: (r) => (r[k] && typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k]) };
//   }
//   return { k, t };
// }

// const editHref = (r) => '/admin/ecommerce/product-eccom/add' + (r.barcode ? '?barcode=' + encodeURIComponent(r.barcode) : '');

// /* The View popup: the row's saved fields, read-only. Rows already carry the display names
//    (business, item, by* classifications) and the image, so nothing more is fetched. */
// const VIEW_FIELDS = [
//   ['Barcode', (r) => r.barcode],
//   ['Product Name', (r) => r.displayName],
//   ['Product Type', (r) => r.productType],
//   ['Item', (r) => r.itemLabel],
//   ['P-M-F', (r) => r.p_m_f || null],
//   ['Location', (r) => r.locationName || null],
//   ['Business', (r) => r.businessName],
//   ['Status', (r) => (r.isPublished ? 'Active' : 'Inactive')],
//   ['Is Featured', (r) => (r.isFeatured ? 'Yes' : 'No')],
//   ['Price', (r) => r.barcodePriceOverride],
//   ['Required Quantity', (r) => (r.requiredQty ?? r.barcodeQtyOverride ?? r.dbQty)],
//   ['E-Comm Off (%)', (r) => r.ecommOffPercent],
//   /* Collection fields — only shown when the array is non-empty */
//   ['By Weave', (r) => r.byWeaveDisplay || null],
//   ['By Craft', (r) => r.byCraftDisplay || null],
//   ['By Occasion', (r) => r.byOccasionDisplay || null],
//   ['By Colour', (r) => r.byColourDisplay || null],
//   ['Selected Filters', selectedFiltersFor],
//   ['Print Description', (r) => r.printDescriptionOverride],
//   ['Slug', (r) => r.slug],
//   ['SEO Title', (r) => r.seoTitle],
//   ['SEO Description', (r) => r.seoDescription],
//   ['Additional Images', (r) => (Array.isArray(r.additionalImages) ? r.additionalImages.join(', ') : r.additionalImages)],
//   ['Created At', (r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : '')],
//   ['Updated At', (r) => (r.updatedAt ? new Date(r.updatedAt).toLocaleString('en-IN') : '')],
// ];

// /* The View popup's rows: the saved fields, plus one row per filter assigned
//    to a Product Type that is not one of the built-in five. */
// function viewFieldsFor(filters = []) {
//   const extra = filters
//     .filter((filter) => !CLASSIFICATION_FILTER_LABELS.has(filter.key))
//     .map((filter) => [filter.label, (row) => row[`${filter.key}Display`] || null]);
//   const selectedAt = VIEW_FIELDS.findIndex(([label]) => label === 'Selected Filters');
//   const rows = [...VIEW_FIELDS];
//   rows.splice(selectedAt >= 0 ? selectedAt : rows.length, 0, ...extra);
//   const selectedIndex = rows.findIndex(([label]) => label === 'Selected Filters');
//   if (selectedIndex >= 0) rows[selectedIndex] = ['Selected Filters', (row) => selectedFiltersFor(row, filters)];
//   return rows;
// }

// function ProductView({ row, filters = [] }) {
//   return (
//     <div className="grid grid-cols-1 gap-4 md:grid-cols-[160px_1fr]">
//       <div>
//         {row.barcodeImage
//           ? <FallbackImg src={row.barcodeImage} alt={row.displayName || row.barcode || 'Product image'} className="w-full rounded border border-line object-cover" />
//           : <div className="flex h-40 items-center justify-center rounded border border-line text-[12px] text-inkmuted">No image</div>}
//       </div>
//       <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
//         {viewFieldsFor(filters).map(([label, get]) => {
//           const value = get(row);
//           /* skip fields that explicitly returned null (e.g. empty collection arrays) */
//           if (value === null) return null;
//           return (
//             <div key={label} className="border-b border-line pb-1.5">
//               <dt className="text-[11px] uppercase text-inkmuted">{label}</dt>
//               <dd className="break-words text-ink">{value === undefined || value === '' ? '—' : String(value)}</dd>
//             </div>
//           );
//         })}
//       </dl>
//     </div>
//   );
// }

// function productSelectionQuery(query) {
//   const params = new URLSearchParams(query);
//   for (const key of ['page', 'perPage', 'sortBy', 'sortDir']) params.delete(key);
//   params.sort();
//   return params;
// }

// export default function ProductEccomPage() {
//   const router = useRouter();
//   const { business, location, businessReady } = useScope();
//   const [fields, setFields] = useState(null);
//   const [productTypeLabels, setProductTypeLabels] = useState(() => new Map());
//   /* filters assigned to the Product Types in ERP -> extra table columns */
//   const [configuredFilters, setConfiguredFilters] = useState(() => []);
//   const [viewing, setViewing] = useState(null);
//   const [previewImage, setPreviewImage] = useState(null);
//   /* Map<_id, { barcode, itemId }>: the listing row is a barcode, not the
//      ecommerceproduct _id, so the barcode is what the PATCH must receive. */
//   const [selectedProducts, setSelectedProducts] = useState(() => new Map());
//   const [listResult, setListResult] = useState(null);
//   const [selectingAll, setSelectingAll] = useState(false);
//   const [bulkSaving, setBulkSaving] = useState(false);
//   const [syncingImages, setSyncingImages] = useState(false);
//   const [failedSyncIds, setFailedSyncIds] = useState([]);
//   const [bulkMessage, setBulkMessage] = useState(null); // { tone: 'success' | 'warning' | 'error', text: string }
//   const [listVersion, setListVersion] = useState(0);
//   const selectionRequestRef = useRef(0);
//   const selectionContextRef = useRef(null);

//   useEffect(() => {
//     selectionRequestRef.current += 1;
//     setSelectedProducts(new Map());
//     setListResult(null);
//     setSelectingAll(false);
//     setBulkMessage(null);
//     setFailedSyncIds([]);
//   }, [business, location]);

//   const handleSelectionContextChange = useCallback((contextKey) => {
//     if (selectionContextRef.current === contextKey) return;
//     selectionContextRef.current = contextKey;
//     selectionRequestRef.current += 1;
//     setSelectedProducts(new Map());
//     setListResult(null);
//     setSelectingAll(false);
//     setBulkMessage(null);
//   }, []);

//   const handleListResult = useCallback((result) => {
//     setListResult((current) => ({
//       query: result.query,
//       total: Math.max(0, Number(result.total) || 0),
//       eligibleTotal: current && productSelectionQuery(current.query).toString()
//         === productSelectionQuery(result.query).toString() ? current.eligibleTotal : undefined,
//     }));
//   }, []);

//   const selectAllFilteredProducts = useCallback(async () => {
//     if (!listResult?.query || !listResult.total || selectingAll) return;
//     const requestId = ++selectionRequestRef.current;
//     const params = productSelectionQuery(listResult.query);
//     params.set('selectionOnly', '1');
//     setSelectingAll(true);
//     setBulkMessage(null);

//     try {
//       const response = await fetch('/api/product-eccom?' + params.toString(), { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not select filtered products.');
//       if (requestId !== selectionRequestRef.current) return;

//       const rows = Array.isArray(result.rows) ? result.rows : [];
//       const next = new Map(rows.map((row) => [
//         String(row._id || ''),
//         {
//           barcode: String(row.barcode || '').trim(),
//           itemId: String(row.itemId || '').trim(),
//         },
//       ]).filter(([id]) => id));
//       setSelectedProducts(next);
//       const skippedBelow = Number(result.skippedBelowMinQtyCount) || 0;
//       const skippedNoImg = Number(result.skippedNoImageCount) || 0;
//       if (skippedBelow > 0 || skippedNoImg > 0) {
//         const parts = [`${next.size} eligible product${next.size === 1 ? '' : 's'} selected`];
//         if (skippedBelow > 0) parts.push(`${skippedBelow} skipped (qty below 4.5m)`);
//         if (skippedNoImg > 0) parts.push(`${skippedNoImg} skipped (no image)`);
//         setBulkMessage({
//           tone: next.size > 0 ? 'warning' : 'error',
//           text: parts.join(' · ') + '.',
//         });
//       }
//       setListResult((current) => current
//         ? {
//           ...current,
//           total: Math.max(0, Number(result.total) || 0),
//           eligibleTotal: Math.max(0, Number(result.eligibleTotal) || next.size),
//         }
//         : current);
//     } catch (error) {
//       if (requestId === selectionRequestRef.current) {
//         setBulkMessage({ tone: 'error', text: error.message || 'Could not select filtered products.' });
//       }
//     } finally {
//       if (requestId === selectionRequestRef.current) setSelectingAll(false);
//     }
//   }, [business, listResult, selectingAll]);

//   const clearProductSelection = useCallback(() => {
//     selectionRequestRef.current += 1;
//     setSelectedProducts(new Map());
//     setSelectingAll(false);
//     setBulkMessage(null);
//   }, []);

//   const enableSelectedProducts = async () => {
//     const items = [...selectedProducts.values()]
//       .map((entry) => ({
//         barcode: String(entry?.barcode || '').trim(),
//         itemId: String(entry?.itemId || '').trim(),
//       }))
//       .filter((entry) => entry.barcode);
//     if (!items.length || bulkSaving) return;
//     setBulkSaving(true);
//     setBulkMessage(null);

//     try {
//       const response = await fetch('/api/product-eccom', {
//         method: 'PATCH',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({ business, items, isPublished: true }),
//       });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not publish selected products.');
//       const confirmedCount = (Number(result.inserted) || 0) + (Number(result.updated) || 0);
//       const notes = [];
//       if (result.inserted) notes.push(`${result.inserted} added & published`);
//       if (result.updated) notes.push(`${result.updated} published`);
//       if (result.skippedNoImageCount) {
//         notes.push(`${result.skippedNoImageCount} skipped (missing or invalid image)`);
//       } else if (result.skipped) {
//         notes.push(`${result.skipped} skipped`);
//       }
//       if (result.failed) {
//         notes.push(`${result.failed} failed`);
//       }
//       if (confirmedCount > 0) setSelectedProducts(new Map());
//       setBulkMessage({
//         tone: result.failed ? 'error' : (result.skipped ? 'warning' : 'success'),
//         text: (notes.length ? notes.join(' · ') : 'No products were published') + '.',
//       });
//       setListVersion((version) => version + 1);
//     } catch (error) {
//       setBulkMessage({ tone: 'error', text: error.message || 'Could not publish selected products.' });
//     } finally {
//       setBulkSaving(false);
//     }
//   };

//   const disableSelectedProducts = async () => {
//     const items = [...selectedProducts.values()]
//       .map((entry) => ({
//         barcode: String(entry?.barcode || '').trim(),
//         itemId: String(entry?.itemId || '').trim(),
//       }))
//       .filter((entry) => entry.barcode);
//     if (!items.length || bulkSaving) return;
//     setBulkSaving(true);
//     setBulkMessage(null);

//     try {
//       const response = await fetch('/api/product-eccom', {
//         method: 'PATCH',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({ business, items, isPublished: false }),
//       });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not hide selected products.');
//       const updatedCount = Number(result.updated) || 0;
//       const skippedCount = Number(result.skipped) || 0;
//       const failedCount = Number(result.failed) || 0;
//       if (updatedCount > 0 && failedCount === 0) {
//         setSelectedProducts(new Map());
//       }
//       const parts = [`${updatedCount} product${updatedCount === 1 ? '' : 's'} hidden from e-commerce`];
//       if (skippedCount) parts.push(`${skippedCount} already hidden or unlinked`);
//       if (failedCount) parts.push(`${failedCount} failed`);
//       setBulkMessage({
//         tone: failedCount ? 'error' : (updatedCount > 0 ? 'success' : 'warning'),
//         text: parts.join(' · ') + '.',
//       });
//       setListVersion((version) => version + 1);
//     } catch (error) {
//       setBulkMessage({ tone: 'error', text: error.message || 'Could not hide selected products.' });
//     } finally {
//       setBulkSaving(false);
//     }
//   };

//   const syncProductImages = async ({ retryFailed = false, allRecords = false } = {}) => {
//     if (syncingImages || bulkSaving) return;
//     setSyncingImages(true);
//     setBulkMessage(null);
//     try {
//       let cursorId = '';
//       let totalProcessed = 0;
//       let totalUpdated = 0;
//       let totalValid = 0;
//       let totalMissing = 0;
//       let totalBroken = 0;
//       const nextFailedIds = [];
//       let keepGoing = true;
//       let batches = 0;

//       while (keepGoing && batches < 20) {
//         batches += 1;
//         const response = await fetch('/api/v1/admin/ecommerce-product/sync-images', {
//           method: 'POST',
//           headers: { 'Content-Type': 'application/json' },
//           body: JSON.stringify({
//             business,
//             batchSize: 50,
//             cursorId: retryFailed ? '' : cursorId,
//             failedIds: retryFailed ? failedSyncIds : [],
//             onlyMissingOrOutdated: !allRecords && !retryFailed,
//           }),
//         });
//         const result = await response.json().catch(() => ({}));
//         if (!response.ok) throw new Error(result.error || 'Could not synchronize product images.');
//         totalProcessed += Number(result.processed) || 0;
//         totalUpdated += Number(result.updated) || 0;
//         totalValid += Number(result.valid) || 0;
//         totalMissing += Number(result.missing) || 0;
//         totalBroken += Number(result.broken) || 0;
//         if (Array.isArray(result.failedItems)) {
//           result.failedItems.forEach((item) => {
//             if (item?.id) nextFailedIds.push(String(item.id));
//           });
//         }
//         keepGoing = Boolean(!retryFailed && result.hasMore && result.nextCursor);
//         cursorId = result.nextCursor || '';
//       }

//       setFailedSyncIds(nextFailedIds);
//       const summaryParts = [
//         `${totalProcessed} checked`,
//         `${totalUpdated} updated`,
//         `${totalValid} valid`,
//       ];
//       if (totalMissing) summaryParts.push(`${totalMissing} missing`);
//       if (totalBroken) summaryParts.push(`${totalBroken} broken`);
//       if (nextFailedIds.length) summaryParts.push(`${nextFailedIds.length} failed`);
//       setBulkMessage({
//         tone: nextFailedIds.length ? 'warning' : 'success',
//         text: `Image sync complete: ${summaryParts.join(' · ')}.`,
//       });
//       setListVersion((version) => version + 1);
//     } catch (error) {
//       setBulkMessage({ tone: 'error', text: error.message || 'Could not synchronize product images.' });
//     } finally {
//       setSyncingImages(false);
//     }
//   };

//   useEffect(() => {
//     let off = false;
//     setFields(null);
//     const url = business
//       ? '/api/product-eccom?fields=1&business=' + encodeURIComponent(business)
//       : '/api/product-eccom?fields=1';
//     fetch(url, { cache: 'no-store' })
//       .then((r) => r.json())
//       .then((d) => { if (!off) setFields(Array.isArray(d.fields) ? d.fields : []); })
//       .catch(() => { if (!off) setFields([]); });
//     return () => { off = true; };
//   }, [business]);

//   useEffect(() => {
//     if (!business) {
//       setProductTypeLabels(new Map());
//       setConfiguredFilters([]);
//       return undefined;
//     }
//     let off = false;
//     fetch('/api/v1/admin/product-types?all=1&business=' + encodeURIComponent(business), { cache: 'no-store' })
//       .then((r) => r.json())
//       .then((d) => {
//         if (off) return;
//         const map = new Map();
//         (Array.isArray(d.types) ? d.types : []).forEach((pt) => {
//           const val = String(pt?.value || '').trim().toUpperCase();
//           const lbl = String(pt?.label || pt?.displayName || pt?.value || '').trim();
//           if (val && lbl) map.set(val, lbl);
//         });
//         setProductTypeLabels(map);
//         setConfiguredFilters(mergeConfiguredFilters(d.types));
//       })
//       .catch(() => { if (!off) { setProductTypeLabels(new Map()); setConfiguredFilters([]); } });
//     return () => { off = true; };
//   }, [business]);

//   const cfg = useMemo(() => {
//     const list = fields || [];
//     const filterKeys = configuredFilters.map((filter) => filter.key);
//     const filterLabels = new Map(configuredFilters.map((filter) => [filter.key, filter.label]));
//     const fieldOf = (k) => list.find((f) => f.k === k)
//       || (CORE_FIELD_KEYS.includes(k) || filterKeys.includes(k)
//         ? {
//           k,
//           type: filterKeys.includes(k)
//             ? 'array'
//             : k === 'barcodeQtyOverride'
//               ? 'number'
//               : k === 'isPublished'
//                 ? 'boolean'
//                 : 'text',
//         }
//         : null);
//     const gridFields = [
//       ...GRID_FIELD_KEYS,
//       ...filterKeys.filter((key) => !GRID_FIELD_KEYS.includes(key) && key !== 'businessId' && key !== 'locationName'),
//       'locationName',
//       'businessId',
//     ].map(fieldOf).filter(Boolean);
//     return {
//       title: 'E-commerce Products',
//       basePath: '/admin/ecommerce/',
//       slugPath: 'product-eccom',
//       endpoint: '/api/product-eccom',
//       /* what the table says when a search (barcode pattern included) answers
//          with nothing */
//       emptyText: 'No matching products found.',
//       /* business AND location: the top bar's Company and Location are this
//          page's data context, so the list waits for both to resolve before it
//          queries rather than loading the whole company first. */
//       scope: ['business', 'location'],
//       allowAllBusinesses: true,
//       fixedQuery: PRODUCT_LIST_FIXED_QUERY,
//       onListResult: handleListResult,
//       onSelectionContextChange: handleSelectionContextChange,
//       fullExport: {
//         endpoint: '/api/product-eccom',
//         title: 'Ecommerce Product Export',
//         fileBase: 'Ecommerce_Products',
//         fastMode: true, // Skip unnecessary data enrichment
//       },
//       /* The Master Stock Report's filter set, applied server-side to the same
//          barcode / item records these products are built from. The route reads
//          these keys by name - see resolveProductFilters in /api/product-eccom. */
//       headerDates: ['startDate', 'endDate'],
//       filters: [
//         /* The Master Stock Report's Barcode Number search, reused as-is: type
//            or scan a number, pick from the suggestions, press Enter and repeat.
//            Several barcodes can be chosen at once and the list answers ANY of
//            them (the route matches on barcodeNo / barcodeGenerated / oldBarcode). */
//         {
//           k: 'barcodeNo',
//           label: 'Barcode Number',
//           type: 'tags',
//           placeholder: 'Type barcode, press Enter',
//           suggest: '/api/reports/barcode-suggest',
//         },
//         { k: 'groupName', label: 'Group Name', type: 'ref', ref: 'product/group', all: 'Select Group', showAllOptions: true },
//         { k: 'itemId', label: 'Item Code', type: 'ref', ref: 'item-code', multi: true, optionsFrom: { groupId: 'groupName' }, all: 'Type to search', showAllOptions: true },
//         {
//           k: 'pmf',
//           label: 'P-M-F',
//           type: 'select',
//           all: 'All P-M-F',
//           opts: [
//             { v: 'PURE', l: 'PURE' },
//             { v: 'MIX', l: 'MIX' },
//             { v: 'FAUX', l: 'FAUX' },
//             { v: '(SM)', l: '(SM)' },
//           ],
//         },
//         { k: 'hsn', label: 'HSN', type: 'text', placeholder: 'HSN code' },
//         { k: 'gst', label: 'GST %', type: 'text', placeholder: 'GST %' },

//         /* Location is drawn in the filter card's scope row, from the same
//            useScope().locations list the top bar uses. Empty = All Locations.
//            The scope row and the Basic Filters box are ONE control: same key,
//            same list. `def` opens it on the location the top bar is on, so the
//            first load is already the Company + Location context and not the
//            whole company. */
//         { k: 'locationFilter', label: 'Location', type: 'location', all: 'All Locations', def: '' },

//         { k: 'city', label: 'City', type: 'city', placeholder: 'Type city', suggest: '/api/cities' },
//         {
//           k: 'supplierId', label: 'Supplier Name', type: 'ref', ref: 'supplier', multi: true,
//           dependsOn: 'city', dependsParam: 'city', waitPlaceholder: 'Enter city first', all: 'Type to search',
//         },
//         { k: 'agentId', label: 'Agent', type: 'ref', ref: 'agent', multi: true, all: 'Type to search' },
//         { k: 'uom', label: 'UOM', type: 'ref', ref: 'uom', all: 'All UOM' },

//         { k: 'rspMin', label: 'RSP Min', type: 'text', placeholder: 'Min RSP' },
//         { k: 'rspMax', label: 'RSP Max', type: 'text', placeholder: 'Max RSP' },
//         { k: 'rspOfferPriceMin', label: 'RSP Offer Price Min', type: 'text', placeholder: 'Min offer price' },
//         { k: 'rspOfferPriceMax', label: 'RSP Offer Price Max', type: 'text', placeholder: 'Max offer price' },
//         { k: 'wspMin', label: 'WSP Min', type: 'text', placeholder: 'Min WSP' },
//         { k: 'wspMax', label: 'WSP Max', type: 'text', placeholder: 'Max WSP' },
//         { k: 'ecomMin', label: 'E COM Min', type: 'text', placeholder: 'Min E COM' },
//         { k: 'ecomMax', label: 'E COM Max', type: 'text', placeholder: 'Max E COM' },
//         { k: 'ageMin', label: 'Age Min (days)', type: 'text', placeholder: 'Min age' },
//         { k: 'ageMax', label: 'Age Max (days)', type: 'text', placeholder: 'Max age' },
//         { k: 'costPriceMin', label: 'Cost Price Min', type: 'text', placeholder: 'Min cost' },
//         { k: 'costPriceMax', label: 'Cost Price Max', type: 'text', placeholder: 'Max cost' },
//         { k: 'discount', label: 'Discount %', type: 'text', placeholder: 'Discount %' },

//         { k: 'patternSupplierNo', label: 'Supplier No', type: 'text', placeholder: 'Supplier code' },
//         { k: 'patternGrcNo', label: 'GRC No', type: 'text', placeholder: 'GRC number' },
//         { k: 'patternSlNo', label: 'SL No', type: 'text' },
//         { k: 'patternQty', label: 'Qty', type: 'text' },
//         { k: 'startDate', label: 'From Date', type: 'date' },
//         { k: 'endDate', label: 'To Date', type: 'date' },
//       ],
//       filterGroups: [
//         {
//           title: 'Basic Filters',
//           icon: 'barcode',
//           color: '#2563a9',
//           cols: 6,
//           fields: ['barcodeNo', 'groupName', 'itemId', 'pmf', 'hsn', 'gst'],
//         },
//         {
//           title: 'Supplier & Inventory',
//           icon: 'truck',
//           color: '#16a34a',
//           cols: 4,
//           fields: ['agentId', 'city', 'supplierId', 'uom'],
//         },
//         {
//           title: 'Price Filters',
//           icon: 'calculator',
//           color: '#f59e0b',
//           cols: 3,
//           fields: [
//             { label: 'RSP', range: ['rspMin', 'rspMax'] },
//             { label: 'RSP Offer Price', range: ['rspOfferPriceMin', 'rspOfferPriceMax'] },
//             { label: 'WSP', range: ['wspMin', 'wspMax'] },
//             { label: 'E Com', range: ['ecomMin', 'ecomMax'] },
//             { label: 'Age (Days)', range: ['ageMin', 'ageMax'] },
//             { label: 'Cost Price', range: ['costPriceMin', 'costPriceMax'] },
//             'discount',
//           ],
//         },
//         {
//           title: 'Barcode Pattern',
//           icon: 'barcode',
//           color: '#7c3aed',
//           cols: 4,
//           fields: ['patternSupplierNo', 'patternGrcNo', 'patternSlNo', 'patternQty'],
//         },
//       ],
//       /* ADD opens a form with every field of the collection (./add) */
//       addHref: '/admin/ecommerce/product-eccom/add',
//       beforeTable: listResult && (
//         <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded border border-line bg-white px-2.5 py-2">
//           <span className="mr-1.5 text-[12px] font-medium text-ink">
//             {listResult.total} PRODUCTS FOUND
//           </span>
//           <span className="mr-1.5 text-[12px] font-medium text-ink">
//             {selectedProducts.size} PRODUCTS SELECTED
//           </span>
//           <button
//             type="button"
//             className="btn !h-7 !px-2.5 !text-[12px]"
//             disabled={selectingAll || bulkSaving || !listResult.total}
//             onClick={selectedProducts.size > 0 && selectedProducts.size === (listResult.eligibleTotal ?? listResult.total)
//               ? clearProductSelection
//               : selectAllFilteredProducts}
//           >
//             {selectingAll
//               ? 'Selecting...'
//               : selectedProducts.size > 0 && selectedProducts.size === (listResult.eligibleTotal ?? listResult.total)
//                 ? 'Unselect All'
//                 : 'Select All'}
//           </button>
//           <button
//             type="button"
//             className="btn btn-primary !h-7 !px-2.5 !text-[12px]"
//             disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
//             onClick={enableSelectedProducts}
//           >
//             {bulkSaving ? 'Saving...' : 'Show in E-commerce'}
//           </button>
//           <button
//             type="button"
//             className="btn !h-7 !px-2.5 !text-[12px] border border-rose-300 text-rose-700 hover:bg-rose-50"
//             disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
//             onClick={disableSelectedProducts}
//           >
//             {bulkSaving ? 'Saving...' : 'Hide from E-commerce'}
//           </button>
//           <button
//             type="button"
//             className="btn btn-ghost !h-7 !px-2.5 !text-[12px]"
//             disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
//             onClick={clearProductSelection}
//           >
//             Clear selection
//           </button>
//           <button
//             type="button"
//             className="btn !h-7 !px-2.5 !text-[12px] border border-sky-300 text-sky-700 hover:bg-sky-50"
//             disabled={syncingImages || bulkSaving}
//             onClick={() => syncProductImages({ allRecords: true })}
//           >
//             {syncingImages ? 'Syncing Images...' : 'Sync Images'}
//           </button>
//           {failedSyncIds.length > 0 && (
//             <button
//               type="button"
//               className="btn !h-7 !px-2.5 !text-[12px] border border-amber-300 text-amber-800 hover:bg-amber-50"
//               disabled={syncingImages || bulkSaving}
//               onClick={() => syncProductImages({ retryFailed: true })}
//             >
//               Retry Failed ({failedSyncIds.length})
//             </button>
//           )}
//           {bulkMessage && (
//             <span
//               className={`w-full text-[12px] ${
//                 bulkMessage.tone === 'error'
//                   ? 'text-danger'
//                   : bulkMessage.tone === 'warning'
//                     ? 'text-amber-700'
//                     : 'text-emerald-700'
//               }`}
//               role="status"
//             >
//               {bulkMessage.text}
//             </span>
//           )}
//         </div>
//       ),
//       pager: 'numbered',
//       sortable: true,
//       actionVariant: 'buttons',
//       /* One compact button under another, not a horizontal row: the Action
//          column gives its width back to the product data. Each entry keeps the
//          icon, colour and tooltip it already declares in actionMenu. */
//       actionLayout: 'vertical',
//       actionIconOnly: true,
//       nowrapHead: true,
//       compact: true,
//       actionMenu: [
//         { label: 'View', tooltip: 'View Product Details', icon: 'eye', tone: 'act-blue', onClick: (r) => setViewing(r) },
//         {
//           /* the Add form loads the saved product by its barcode and Save updates it (one per item) */
//           label: 'Edit',
//           tooltip: 'Edit Product',
//           icon: 'pencil',
//           tone: 'act-amber',
//           to: editHref,
//         },
//         {
//           label: (r) => (r.isPublished ? 'Disable' : 'Enable'),
//           tooltip: (r) => (r.isPublished ? 'Disable (Hide from Website)' : 'Enable (Show on Website)'),
//           icon: (r) => (r.isPublished ? 'toggleOff' : 'checkCircle'),
//           tone: (r) => (r.isPublished ? 'act-red' : 'act-green'),
//           onClick: async (r) => {
//             if (!r.barcode || bulkSaving) return;
//             const nextPublished = !r.isPublished;
//             setBulkSaving(true);
//             setBulkMessage(null);
//             try {
//               const res = await fetch('/api/product-eccom', {
//                 method: 'PATCH',
//                 headers: { 'Content-Type': 'application/json' },
//                 body: JSON.stringify({
//                   business: r.businessId || business,
//                   items: [{ barcode: r.barcode, itemId: r.itemId }],
//                   isPublished: nextPublished,
//                 }),
//               });
//               const data = await res.json().catch(() => ({}));
//               if (!res.ok) {
//                 setBulkMessage({ tone: 'error', text: data.error || 'Failed to update product status.' });
//                 return;
//               }
//               if (nextPublished && data.skippedNoImageCount) {
//                 const reason = data.skippedNoImage?.[0]?.reason || 'Product has no valid accessible image.';
//                 setBulkMessage({ tone: 'warning', text: `Cannot publish ${r.barcode}: ${reason}` });
//                 return;
//               }
//               setBulkMessage({
//                 tone: 'success',
//                 text: `${r.barcode} ${nextPublished ? 'published to e-commerce' : 'hidden from e-commerce'}.`,
//               });
//               setListVersion((v) => v + 1);
//             } catch (e) {
//               setBulkMessage({ tone: 'error', text: e.message || 'Failed to update product status.' });
//             } finally {
//               setBulkSaving(false);
//             }
//           },
//         },
//       ],
//       columns: [
//         {
//           k: 'barcodeImage',
//           t: 'Image',
//           f: 'image',
//           sortable: false,
//           thClass: 'w-[1%] whitespace-nowrap text-center !px-1',
//           tdClass: 'w-[1%] whitespace-nowrap !p-1 align-middle',
//           value: (r) => r.barcodeImage || '',
//           render: (r) => (
//             <ProductImage
//               src={r.barcodeImage ? String(r.barcodeImage) : ''}
//               alt={String(r.displayName || r.barcode || '')}
//               size={44}
//               fit="contain"
//               onOpen={r.barcodeImage
//                 ? () => setPreviewImage({
//                   src: String(r.barcodeImage),
//                   title: [r.barcode, r.displayName].filter(Boolean).join(' — ') || 'Product Image',
//                 })
//                 : undefined}
//             />
//           ),
//         },
//         {
//           k: 'selectProduct',
//           t: 'Select',
//           sortable: false,
//           thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
//           tdClass: 'w-[1%] whitespace-nowrap text-center !px-1.5 !py-1',
//           render: (row) => {
//             const disabledReason = String(row.selectionDisabledReason || '').trim();
//             if (disabledReason) {
//               return (
//                 <span
//                   title={disabledReason}
//                   onClick={() => {
//                     setBulkMessage({
//                       tone: 'warning',
//                       text: `${row.barcode || row.displayName || 'Product'}: ${disabledReason}`,
//                     });
//                   }}
//                   style={{
//                     display: 'inline-flex',
//                     alignItems: 'center',
//                     justifyContent: 'center',
//                     padding: '4px',
//                     cursor: 'not-allowed',
//                   }}
//                 >
//                   <input
//                     type="checkbox"
//                     checked={false}
//                     disabled
//                     aria-label={`${row.barcode || row.displayName || row._id} disabled: ${disabledReason}`}
//                     style={{ pointerEvents: 'none', opacity: 0.4 }}
//                   />
//                 </span>
//               );
//             }
//             return (
//               <input
//                 type="checkbox"
//                 checked={selectedProducts.has(row._id)}
//                 disabled={selectingAll}
//                 aria-label={`Select product ${row.barcode || row.displayName || row._id}`}
//                 onChange={() => {
//                   setSelectedProducts((current) => {
//                     const next = new Map(current);
//                     if (next.has(row._id)) next.delete(row._id);
//                     else next.set(row._id, {
//                       barcode: String(row.barcode || '').trim(),
//                       itemId: String(row.itemId || '').trim(),
//                     });
//                     return next;
//                   });
//                 }}
//               />
//             );
//           },
//         },
//         ...gridFields.map((field) => columnFor(field, productTypeLabels, filterLabels)),
//       ],
//     };
//   }, [
//     bulkMessage,
//     bulkSaving,
//     business,
//     clearProductSelection,
//     configuredFilters,
//     disableSelectedProducts,
//     enableSelectedProducts,
//     failedSyncIds,
//     fields,
//     handleListResult,
//     handleSelectionContextChange,
//     listResult,
//     location,
//     productTypeLabels,
//     selectAllFilteredProducts,
//     selectingAll,
//     selectedProducts,
//     syncProductImages,
//     syncingImages,
//   ]);

//   if (!businessReady || fields === null) return <div className="card p-6 text-[13px] text-inkmuted">Loading...</div>;
//   return (
//     <>
//       <ListView
//         key={`${business || ''}|${cfg.columns.map((c) => c.k).join('|')}`}
//         cfg={cfg}
//         reloadKey={listVersion}
//       />
//       <Modal
//         open={Boolean(viewing)}
//         title="Product details"
//         size="lg"
//         onClose={() => setViewing(null)}
//         footer={viewing && (
//           <>
//             <button type="button" className="btn" onClick={() => setViewing(null)}>Close</button>
//             <button type="button" className="btn btn-primary" onClick={() => router.push(editHref(viewing))}>
//               <Icon name="pencil" size={14} /> Edit
//             </button>
//           </>
//         )}
//       >
//         {viewing && <ProductView row={viewing} filters={configuredFilters} />}
//       </Modal>
//       <Modal
//         open={Boolean(previewImage)}
//         title={previewImage?.title || 'Product Image'}
//         size="md"
//         onClose={() => setPreviewImage(null)}
//         footer={
//           <button type="button" className="btn" onClick={() => setPreviewImage(null)}>
//             Close
//           </button>
//         }
//       >
//         {previewImage && (
//           <div className="flex items-center justify-center bg-[#f8fafc] p-2 rounded">
//             <img
//               src={previewImage.src}
//               alt={previewImage.title || 'Product image preview'}
//               className="mx-auto max-h-[75vh] w-auto max-w-full rounded object-contain"
//             />
//           </div>
//         )}
//       </Modal>
//     </>
//   );
// }










// // 'use client';
// // import { useEffect, useMemo, useState } from 'react';
// // import { useRouter } from 'next/navigation';
// // import ListView from '@/components/ListviewEccom';
// // import Modal from '@/components/Modal';
// // import Icon from '@/components/Icon';
// // import { useScope } from '@/components/ScopeContext';

// // /* E-commerce -> product-eccom (19-10-2026).

// //    A test screen over the `ecommerceproduct` collection that the separate
// //    e-commerce project writes (built there from barcodeLabel). Read through
// //    /api/product-eccom, which returns the documents exactly as stored.

// //    THE COLUMNS ARE THE COLLECTION'S OWN FIELDS. The page first asks the API
// //    which fields the documents carry (?fields=1) and makes one column per
// //    field, so a field added or renamed on the e-commerce side appears here
// //    with no change to this file. The most useful ones are put first; the rest
// //    follow in the order the collection has them. Column visibility hides any.

// //    ADD opens ./add - a form with one input per field of the collection. The
// //    row action opens the Item the product was made from. */

// // /* shown first, in this order, when the collection has them */
// // const FIRST = [
// //   'ecommItemCode', 'productType', 'isPublished', 'isFeatured',
// //   'ecommOffPercent', 'barcodePriceOverride', 'barcodeQtyOverride', 'salesCount', 'slug',
// // ];

// // /* camelCase -> "Camel Case" */
// // const labelOf = (k) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
// // const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
// // const CLASSIFICATION_COLUMNS = new Set(['byFabric', 'byColour', 'byCraft', 'byOccasion', 'byWeave']);
// // const HIDDEN_COLUMNS = new Set([
// //   'barcodeQtyOverride', 'barcodeQualityOverride', 'barcodePriceOverride',
// //   'colorDescription', 'colourDescription', 'craftDescription', 'fabricDescription',
// //   'occasionDescription', 'printDescriptionOverride', 'weaveDescription',
// //   'image', 'images', 'additionalImages', 'byColour',
// //   /* only Is Published decides what the website shows */
// //   'status', 'isActive',
// // ]);

// // function columnFor({ k, type }) {
// //   if (k === 'barcode') return { k, t: 'Barcode', value: (r) => r.barcode || '' };
// //   if (k === 'ecommItemCode') return { k, t: 'E-Comm Item Code' };
// //   if (k === 'businessId') return { k, t: 'Business', value: (r) => r.businessName || r.businessId || '' };
// //   if (k === 'itemId') return { k, t: 'Item', value: (r) => r.itemLabel || r.itemId || '' };
// //   if (CLASSIFICATION_COLUMNS.has(k)) {
// //     return { k, t: labelOf(k), minWidth: 170, value: (r) => r[`${k}Display`] || '' };
// //   }
// //   const t = labelOf(k);
// //   if (type === 'boolean') return { k, t, f: 'yesno' };
// //   if (type === 'date') return { k, t, f: 'datetime' };
// //   if (type === 'array') {
// //     return {
// //       k, t,
// //       value: (r) => {
// //         const list = Array.isArray(r[k]) ? r[k] : [];
// //         if (!list.length) return '';
// //         if (list.every(isId)) return String(list.length);
// //         return list.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ');
// //       },
// //     };
// //   }
// //   if (type === 'text' || type === 'number' || type === 'id') {
// //     return { k, t, value: (r) => (r[k] && typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k]) };
// //   }
// //   return { k, t };
// // }

// // const editHref = (r) => '/admin/ecommerce/product-eccom/add' + (r.barcode ? '?barcode=' + encodeURIComponent(r.barcode) : '');

// // /* The View popup: the row's saved fields, read-only. Rows already carry the display names
// //    (business, item, by* classifications) and the image, so nothing more is fetched. */
// // const VIEW_FIELDS = [
// //   ['Barcode', (r) => r.barcode],
// //   ['Product Name', (r) => r.displayName],
// //   ['E-Comm Item Code', (r) => r.ecommItemCode],
// //   ['Product Type', (r) => r.productType],
// //   ['Item', (r) => r.itemLabel],
// //   ['Business', (r) => r.businessName],
// //   ['Is Published', (r) => (r.isPublished ? 'Yes' : 'No')],
// //   ['Is Featured', (r) => (r.isFeatured ? 'Yes' : 'No')],
// //   ['Price', (r) => r.barcodePriceOverride],
// //   ['Quantity', (r) => r.barcodeQtyOverride],
// //   ['E-Comm Off (%)', (r) => r.ecommOffPercent],
// //   ['By Weave', (r) => r.byWeaveDisplay],
// //   ['By Fabric', (r) => r.byFabricDisplay],
// //   ['By Craft', (r) => r.byCraftDisplay],
// //   ['By Occasion', (r) => r.byOccasionDisplay],
// //   ['By Colour', (r) => r.byColourDisplay],
// //   ['Print Description', (r) => r.printDescriptionOverride],
// //   ['Slug', (r) => r.slug],
// //   ['SEO Title', (r) => r.seoTitle],
// //   ['SEO Description', (r) => r.seoDescription],
// //   ['Additional Images', (r) => (Array.isArray(r.additionalImages) ? r.additionalImages.join(', ') : r.additionalImages)],
// //   ['Created At', (r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : '')],
// //   ['Updated At', (r) => (r.updatedAt ? new Date(r.updatedAt).toLocaleString('en-IN') : '')],
// // ];

// // function ProductView({ row }) {
// //   return (
// //     <div className="grid grid-cols-1 gap-4 md:grid-cols-[160px_1fr]">
// //       <div>
// //         {row.barcodeImage
// //           ? <img src={row.barcodeImage} alt={row.displayName || row.barcode || 'Product image'} className="w-full rounded border border-line object-cover" />
// //           : <div className="flex h-40 items-center justify-center rounded border border-line text-[12px] text-inkmuted">No image</div>}
// //       </div>
// //       <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
// //         {VIEW_FIELDS.map(([label, get]) => {
// //           const value = get(row);
// //           return (
// //             <div key={label} className="border-b border-line pb-1.5">
// //               <dt className="text-[11px] uppercase text-inkmuted">{label}</dt>
// //               <dd className="break-words text-ink">{value === undefined || value === null || value === '' ? '—' : String(value)}</dd>
// //             </div>
// //           );
// //         })}
// //       </dl>
// //     </div>
// //   );
// // }

// // export default function ProductEccomPage() {
// //   const router = useRouter();
// //   const { business } = useScope();
// //   const [fields, setFields] = useState(null);
// //   const [viewing, setViewing] = useState(null);

// //   useEffect(() => {
// //     /* wait for the scoped business before asking the API for field metadata -
// //        firing with an empty business= produced an incomplete/empty field list
// //        on first paint, which could in turn hide columns (and the data under
// //        them) on the very first render after navigating here. */
// //     if (!business) return undefined;
// //     let off = false;
// //     setFields(null);
// //     fetch('/api/product-eccom?fields=1&business=' + business, { cache: 'no-store' })
// //       .then((r) => r.json())
// //       .then((d) => { if (!off) setFields(Array.isArray(d.fields) ? d.fields : []); })
// //       .catch(() => { if (!off) setFields([]); });
// //     return () => { off = true; };
// //   }, [business]);

// //   const cfg = useMemo(() => {
// //     const list = fields || [];
// //     /* NOTE: only displayName is excluded here. ecommItemCode must stay in
// //        `visible` — it's also the first entry in FIRST/preferred below, and
// //        excluding it here meant that lookup returned nothing for it, so the
// //        column (and the data under it) silently vanished from the table via
// //        the final .filter(Boolean), even though the field and its data exist
// //        on every row. */
// //     const visible = list.filter((f) => f.k !== 'displayName' && !HIDDEN_COLUMNS.has(f.k));
// //     const preferred = ['barcode', ...FIRST, 'businessId', 'itemId'];
// //     const ordered = [
// //       ...preferred.map((k) => visible.find((f) => f.k === k)
// //         || (['barcode', 'businessId', 'itemId'].includes(k) ? { k, type: 'text' }
// //           : null)).filter(Boolean),
// //       ...visible.filter((f) => !preferred.includes(f.k)),
// //     ];
// //     return {
// //       title: 'product-eccom',
// //       basePath: '/admin/ecommerce/',
// //       slugPath: 'product-eccom',
// //       endpoint: '/api/product-eccom',
// //       scope: ['business'],
// //       /* ADD opens a form with every field of the collection (./add) */
// //       addHref: '/admin/ecommerce/product-eccom/add',
// //       pager: 'numbered',
// //       sortable: true,
// //       actionVariant: 'dropdown',
// //       actionMenu: [
// //         { label: 'View', icon: 'eye', onClick: (r) => setViewing(r) },
// //         {
// //           /* the Add form loads the saved product by its barcode and Save updates it (one per item) */
// //           label: 'Edit',
// //           icon: 'pencil',
// //           to: editHref,
// //         },
// //         // {
// //         //   label: 'Edit Item',
// //         //   icon: 'box',
// //         //   to: (r) => '/admin/inventory/item/' + r.itemId,
// //         // },
// //       ],
// //       columns: [
// //         { k: 'barcodeImage', t: 'Images', f: 'image', value: (r) => r.barcodeImage || '' },
// //         ...ordered.map(columnFor),
// //       ],
// //     };
// //   }, [fields]);

// //   if (!business) return <div className="card p-6 text-[13px] text-inkmuted">Select a Business in the top bar first.</div>;
// //   if (fields === null) return <div className="card p-6 text-[13px] text-inkmuted">Loading...</div>;
// //   return (
// //     <>
// //       <ListView key={cfg.columns.map((c) => c.k).join('|')} cfg={cfg} />
// //       <Modal
// //         open={Boolean(viewing)}
// //         title="Product details"
// //         size="lg"
// //         onClose={() => setViewing(null)}
// //         footer={viewing && (
// //           <>
// //             <button type="button" className="btn" onClick={() => setViewing(null)}>Close</button>
// //             <button type="button" className="btn btn-primary" onClick={() => router.push(editHref(viewing))}>
// //               <Icon name="pencil" size={14} /> Edit
// //             </button>
// //           </>
// //         )}
// //       >
// //         {viewing && <ProductView row={viewing} />}
// //       </Modal>
// //     </>
// //   );
// // }













// 'use client';
// import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// import { useRouter } from 'next/navigation';
// import ListView from '@/components/ListviewEccom';
// import Modal from '@/components/Modal';
// import Icon from '@/components/Icon';
// import ProductImage, { FallbackImg } from '@/components/ProductImage';
// import { useScope } from '@/components/ScopeContext';

// /* E-commerce -> product-eccom (19-10-2026).

//    A test screen over the `ecommerceproduct` collection that the separate
//    e-commerce project writes (built there from barcodeLabel). Read through
//    /api/product-eccom, which returns the documents exactly as stored.

//    THE COLUMNS ARE THE COLLECTION'S OWN FIELDS. The page first asks the API
//    which fields the documents carry (?fields=1) and makes one column per
//    field, so a field added or renamed on the e-commerce side appears here
//    with no change to this file. The most useful ones are put first; the rest
//    follow in the order the collection has them. Column visibility hides any.

//    ADD opens ./add - a form with one input per field of the collection. The
//    row action opens the Item the product was made from. */

// /* Mandatory visible grid field keys (after Action, Select, Images).
//    Other fields remain stored in MongoDB and visible inside the View popup. */
// const GRID_FIELD_KEYS = [
//   'barcode',
//   'isPublished',
//   'barcodeQtyOverride',
//   'productType',
//   'byWeave',
//   'byCraft',
//   'byOccasion',
// ];
// const CORE_FIELD_KEYS = [...GRID_FIELD_KEYS, 'businessId'];
// const PRODUCT_LIST_FIXED_QUERY = { allErpBarcodes: '1' };

// /* camelCase -> "Camel Case" */
// const labelOf = (k) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
// const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
// const CLASSIFICATION_COLUMNS = new Set(['byColour', 'byCraft', 'byOccasion', 'byWeave']);
// const CLASSIFICATION_FILTERS = [
//   ['byWeave', 'By Weave'],
//   ['byCraft', 'By Craft'],
//   ['byOccasion', 'By Occasion'],
//   ['byColour', 'By Colour'],
// ];

// const CLASSIFICATION_FILTER_LABELS = new Map(CLASSIFICATION_FILTERS);

// /* The filter columns the table shows after the built-in five: every filter
//    assigned to a Product Type on E-commerce -> Product Type. The ERP is the
//    source of truth - assigning BY DESIGN to a group makes a "By Design"
//    column available here, and removing it takes the column away again. The
//    stored field is the filter key; its values arrive as `<key>Display`. */
// const mergeConfiguredFilters = (types) => {
//   const byKey = new Map();

//   const add = (rawKey, rawLabel, rawOrder) => {
//     const key = String(rawKey || '').trim();
//     if (!key) return;
//     const label = String(rawLabel || '').trim()
//       || CLASSIFICATION_FILTER_LABELS.get(key)
//       || labelOf(key);
//     const order = Number.isFinite(Number(rawOrder)) ? Number(rawOrder) : 999;
//     const current = byKey.get(key);
//     if (!current) {
//       byKey.set(key, { key, label, order });
//       return;
//     }
//     if (!current.label) current.label = label;
//     if (order < current.order) current.order = order;
//   };

//   (Array.isArray(types) ? types : []).forEach((type) => {
//     (Array.isArray(type?.filterConfig) ? type.filterConfig : []).forEach((entry) => {
//       if (!entry || entry.isVisible === false) return;
//       add(entry.key || entry.field, entry.displayLabel || entry.label, entry.displayOrder);
//     });
//     (Array.isArray(type?.filters) ? type.filters : []).forEach((entry, index) => {
//       if (entry && typeof entry === 'object') add(entry.key || entry.field, entry.displayLabel || entry.label, entry.displayOrder ?? index);
//       else add(entry, '', index);
//     });
//   });

//   return [...byKey.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
// };

// const selectedFiltersFor = (row, filters = []) => {
//   const labels = new Map([
//     ...CLASSIFICATION_FILTERS,
//     ...filters.map((filter) => [filter.key, filter.label]),
//   ]);
//   return [...labels.entries()]
//     .map(([key, label]) => {
//       const value = String(row[`${key}Display`] || '').trim();
//       return value ? `${label}: ${value}` : '';
//     })
//     .filter(Boolean)
//     .join('; ');
// };

// function columnFor({ k, type }, productTypeLabels, filterLabels) {
//   if (k === 'barcode') {
//     return {
//       k,
//       t: 'Barcode',
//       thClass: 'w-[1%] whitespace-nowrap !px-2',
//       tdClass: 'w-[1%] whitespace-nowrap !px-2 !py-1',
//       value: (r) => r.barcode || '',
//     };
//   }
//   if (k === 'isPublished') {
//     return {
//       k,
//       t: 'Status',
//       sortKey: 'isPublished',
//       thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
//       tdClass: 'w-[1%] whitespace-nowrap text-center !px-1.5 !py-1',
//       value: (r) => (r.isPublished ? 'Active' : 'Inactive'),
//       render: (r) => (
//         <span
//           title={r.isPublished ? 'Active' : 'Inactive'}
//           aria-label={r.isPublished ? 'Active' : 'Inactive'}
//           className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${
//             r.isPublished
//               ? 'bg-emerald-100 text-emerald-700'
//               : 'bg-rose-100 text-rose-700'
//           }`}
//         >
//           <Icon name={r.isPublished ? 'check' : 'x'} size={12} stroke={2.4} />
//         </span>
//       ),
//     };
//   }
//   if (k === 'barcodeQtyOverride') {
//     return {
//       k,
//       t: 'QTY',
//       sortKey: 'requiredQty',
//       thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
//       tdClass: 'w-[1%] whitespace-nowrap text-center font-medium !px-1.5 !py-1',
//       value: (r) => {
//         const q = r.requiredQty ?? r.barcodeQtyOverride ?? r.dbQty;
//         return q !== undefined && q !== null ? q : '';
//       },
//     };
//   }
//   if (k === 'productType') {
//     return {
//       k,
//       t: 'Product Type',
//       thClass: 'w-auto whitespace-nowrap !px-2',
//       tdClass: 'w-auto whitespace-nowrap !px-2 !py-1',
//       value: (r) => {
//         const raw = String(r.productType || '').trim();
//         if (!raw) return '';
//         return productTypeLabels?.get(raw.toUpperCase()) || raw;
//       },
//     };
//   }
//   if (k === 'businessId') {
//     return {
//       k,
//       t: 'Business',
//       thClass: 'w-auto whitespace-nowrap !px-2',
//       tdClass: 'w-auto !px-2 !py-1',
//       value: (r) => r.businessName || r.businessId || '',
//     };
//   }
//   const configuredFilterLabel = filterLabels?.get(k);
//   if (configuredFilterLabel || CLASSIFICATION_COLUMNS.has(k)) {
//     return {
//       k,
//       t: configuredFilterLabel || labelOf(k),
//       thClass: 'w-auto whitespace-nowrap !px-2',
//       tdClass: 'w-auto !px-2 !py-1',
//       value: (r) => r[`${k}Display`] || '',
//     };
//   }
//   const t = labelOf(k);
//   if (type === 'boolean') return { k, t, f: 'yesno' };
//   if (type === 'date') return { k, t, f: 'datetime' };
//   if (type === 'array') {
//     return {
//       k, t,
//       value: (r) => {
//         const list = Array.isArray(r[k]) ? r[k] : [];
//         if (!list.length) return '';
//         if (list.every(isId)) return String(list.length);
//         return list.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ');
//       },
//     };
//   }
//   if (type === 'text' || type === 'number' || type === 'id') {
//     return { k, t, value: (r) => (r[k] && typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k]) };
//   }
//   return { k, t };
// }

// const editHref = (r) => '/admin/ecommerce/product-eccom/add' + (r.barcode ? '?barcode=' + encodeURIComponent(r.barcode) : '');

// /* The View popup: the row's saved fields, read-only. Rows already carry the display names
//    (business, item, by* classifications) and the image, so nothing more is fetched. */
// const VIEW_FIELDS = [
//   ['Barcode', (r) => r.barcode],
//   ['Product Name', (r) => r.displayName],
//   ['Product Type', (r) => r.productType],
//   ['Item', (r) => r.itemLabel],
//   ['Business', (r) => r.businessName],
//   ['Status', (r) => (r.isPublished ? 'Active' : 'Inactive')],
//   ['Is Featured', (r) => (r.isFeatured ? 'Yes' : 'No')],
//   ['Price', (r) => r.barcodePriceOverride],
//   ['Required Quantity', (r) => (r.requiredQty ?? r.barcodeQtyOverride ?? r.dbQty)],
//   ['E-Comm Off (%)', (r) => r.ecommOffPercent],
//   /* Collection fields — only shown when the array is non-empty */
//   ['By Weave', (r) => r.byWeaveDisplay || null],
//   ['By Craft', (r) => r.byCraftDisplay || null],
//   ['By Occasion', (r) => r.byOccasionDisplay || null],
//   ['By Colour', (r) => r.byColourDisplay || null],
//   ['Selected Filters', selectedFiltersFor],
//   ['Print Description', (r) => r.printDescriptionOverride],
//   ['Slug', (r) => r.slug],
//   ['SEO Title', (r) => r.seoTitle],
//   ['SEO Description', (r) => r.seoDescription],
//   ['Additional Images', (r) => (Array.isArray(r.additionalImages) ? r.additionalImages.join(', ') : r.additionalImages)],
//   ['Created At', (r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : '')],
//   ['Updated At', (r) => (r.updatedAt ? new Date(r.updatedAt).toLocaleString('en-IN') : '')],
// ];

// /* The View popup's rows: the saved fields, plus one row per filter assigned
//    to a Product Type that is not one of the built-in five. */
// function viewFieldsFor(filters = []) {
//   const extra = filters
//     .filter((filter) => !CLASSIFICATION_FILTER_LABELS.has(filter.key))
//     .map((filter) => [filter.label, (row) => row[`${filter.key}Display`] || null]);
//   const selectedAt = VIEW_FIELDS.findIndex(([label]) => label === 'Selected Filters');
//   const rows = [...VIEW_FIELDS];
//   rows.splice(selectedAt >= 0 ? selectedAt : rows.length, 0, ...extra);
//   const selectedIndex = rows.findIndex(([label]) => label === 'Selected Filters');
//   if (selectedIndex >= 0) rows[selectedIndex] = ['Selected Filters', (row) => selectedFiltersFor(row, filters)];
//   return rows;
// }

// function ProductView({ row, filters = [] }) {
//   return (
//     <div className="grid grid-cols-1 gap-4 md:grid-cols-[160px_1fr]">
//       <div>
//         {row.barcodeImage
//           ? <FallbackImg src={row.barcodeImage} alt={row.displayName || row.barcode || 'Product image'} className="w-full rounded border border-line object-cover" />
//           : <div className="flex h-40 items-center justify-center rounded border border-line text-[12px] text-inkmuted">No image</div>}
//       </div>
//       <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
//         {viewFieldsFor(filters).map(([label, get]) => {
//           const value = get(row);
//           /* skip fields that explicitly returned null (e.g. empty collection arrays) */
//           if (value === null) return null;
//           return (
//             <div key={label} className="border-b border-line pb-1.5">
//               <dt className="text-[11px] uppercase text-inkmuted">{label}</dt>
//               <dd className="break-words text-ink">{value === undefined || value === '' ? '—' : String(value)}</dd>
//             </div>
//           );
//         })}
//       </dl>
//     </div>
//   );
// }

// export default function ProductEccomPage() {
//   const router = useRouter();
//   const { business, location, businessReady } = useScope();
//   const [fields, setFields] = useState(null);
//   const [productTypeLabels, setProductTypeLabels] = useState(() => new Map());
//   /* filters assigned to the Product Types in ERP -> extra table columns */
//   const [configuredFilters, setConfiguredFilters] = useState(() => []);
//   const [viewing, setViewing] = useState(null);
//   const [previewImage, setPreviewImage] = useState(null);
//   /* Map<_id, { barcode, itemId }>: the listing row is a barcode, not the
//      ecommerceproduct _id, so the barcode is what the PATCH must receive. */
//   const [selectedProducts, setSelectedProducts] = useState(() => new Map());
//   const [listResult, setListResult] = useState(null);
//   const [selectingAll, setSelectingAll] = useState(false);
//   const [bulkSaving, setBulkSaving] = useState(false);
//   const [syncingImages, setSyncingImages] = useState(false);
//   const [failedSyncIds, setFailedSyncIds] = useState([]);
//   const [bulkMessage, setBulkMessage] = useState(null); // { tone: 'success' | 'warning' | 'error', text: string }
//   const [listVersion, setListVersion] = useState(0);
//   const selectionRequestRef = useRef(0);
//   const selectionContextRef = useRef(null);

//   useEffect(() => {
//     selectionRequestRef.current += 1;
//     setSelectedProducts(new Map());
//     setListResult(null);
//     setSelectingAll(false);
//     setBulkMessage(null);
//     setFailedSyncIds([]);
//   }, [business, location]);

//   const handleSelectionContextChange = useCallback((contextKey) => {
//     if (selectionContextRef.current === contextKey) return;
//     selectionContextRef.current = contextKey;
//     selectionRequestRef.current += 1;
//     setSelectedProducts(new Map());
//     setListResult(null);
//     setSelectingAll(false);
//     setBulkMessage(null);
//   }, []);

//   const handleListResult = useCallback((result) => {
//     setListResult({
//       query: result.query,
//       total: Math.max(0, Number(result.total) || 0),
//     });
//   }, []);

//   const selectAllFilteredProducts = useCallback(async () => {
//     if (!listResult?.query || !listResult.total || selectingAll) return;
//     const requestId = ++selectionRequestRef.current;
//     const params = new URLSearchParams(listResult.query);
//     ['page', 'perPage', 'sortBy', 'sortDir'].forEach((key) => params.delete(key));
//     params.set('selectionOnly', '1');
//     setSelectingAll(true);
//     setBulkMessage(null);

//     try {
//       const response = await fetch('/api/product-eccom?' + params.toString(), { cache: 'no-store' });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not select filtered products.');
//       if (requestId !== selectionRequestRef.current) return;

//       const rows = Array.isArray(result.rows) ? result.rows : [];
//       const next = new Map(rows.map((row) => [
//         String(row._id || ''),
//         {
//           barcode: String(row.barcode || '').trim(),
//           itemId: String(row.itemId || '').trim(),
//         },
//       ]).filter(([id]) => id));
//       setSelectedProducts(next);
//       setListResult((current) => current
//         ? { ...current, total: Math.max(0, Number(result.total) || 0) }
//         : current);
//     } catch (error) {
//       if (requestId === selectionRequestRef.current) {
//         setBulkMessage({ tone: 'error', text: error.message || 'Could not select filtered products.' });
//       }
//     } finally {
//       if (requestId === selectionRequestRef.current) setSelectingAll(false);
//     }
//   }, [business, listResult, selectingAll]);

//   const clearProductSelection = useCallback(() => {
//     selectionRequestRef.current += 1;
//     setSelectedProducts(new Map());
//     setSelectingAll(false);
//     setBulkMessage(null);
//   }, []);

//   const enableSelectedProducts = async () => {
//     const items = [...selectedProducts.values()]
//       .map((entry) => ({
//         barcode: String(entry?.barcode || '').trim(),
//         itemId: String(entry?.itemId || '').trim(),
//       }))
//       .filter((entry) => entry.barcode);
//     if (!items.length || bulkSaving) return;
//     setBulkSaving(true);
//     setBulkMessage(null);

//     try {
//       const response = await fetch('/api/product-eccom', {
//         method: 'PATCH',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({ business, items, isPublished: true }),
//       });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not publish selected products.');
//       const confirmedCount = (Number(result.inserted) || 0) + (Number(result.updated) || 0);
//       const notes = [];
//       if (result.inserted) notes.push(`${result.inserted} added & published`);
//       if (result.updated) notes.push(`${result.updated} published`);
//       if (result.skippedNoImageCount) {
//         notes.push(`${result.skippedNoImageCount} skipped (missing or invalid image)`);
//       } else if (result.skipped) {
//         notes.push(`${result.skipped} skipped`);
//       }
//       if (result.failed) {
//         notes.push(`${result.failed} failed`);
//       }
//       if (confirmedCount > 0) setSelectedProducts(new Map());
//       setBulkMessage({
//         tone: result.failed ? 'error' : (result.skipped ? 'warning' : 'success'),
//         text: (notes.length ? notes.join(' · ') : 'No products were published') + '.',
//       });
//       setListVersion((version) => version + 1);
//     } catch (error) {
//       setBulkMessage({ tone: 'error', text: error.message || 'Could not publish selected products.' });
//     } finally {
//       setBulkSaving(false);
//     }
//   };

//   const disableSelectedProducts = async () => {
//     const items = [...selectedProducts.values()]
//       .map((entry) => ({
//         barcode: String(entry?.barcode || '').trim(),
//         itemId: String(entry?.itemId || '').trim(),
//       }))
//       .filter((entry) => entry.barcode);
//     if (!items.length || bulkSaving) return;
//     setBulkSaving(true);
//     setBulkMessage(null);

//     try {
//       const response = await fetch('/api/product-eccom', {
//         method: 'PATCH',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify({ business, items, isPublished: false }),
//       });
//       const result = await response.json().catch(() => ({}));
//       if (!response.ok) throw new Error(result.error || 'Could not hide selected products.');
//       const updatedCount = Number(result.updated) || 0;
//       const skippedCount = Number(result.skipped) || 0;
//       const failedCount = Number(result.failed) || 0;
//       if (updatedCount > 0 && failedCount === 0) {
//         setSelectedProducts(new Map());
//       }
//       const parts = [`${updatedCount} product${updatedCount === 1 ? '' : 's'} hidden from e-commerce`];
//       if (skippedCount) parts.push(`${skippedCount} already hidden or unlinked`);
//       if (failedCount) parts.push(`${failedCount} failed`);
//       setBulkMessage({
//         tone: failedCount ? 'error' : (updatedCount > 0 ? 'success' : 'warning'),
//         text: parts.join(' · ') + '.',
//       });
//       setListVersion((version) => version + 1);
//     } catch (error) {
//       setBulkMessage({ tone: 'error', text: error.message || 'Could not hide selected products.' });
//     } finally {
//       setBulkSaving(false);
//     }
//   };

//   const syncProductImages = async ({ retryFailed = false, allRecords = false } = {}) => {
//     if (syncingImages || bulkSaving) return;
//     setSyncingImages(true);
//     setBulkMessage(null);
//     try {
//       let cursorId = '';
//       let totalProcessed = 0;
//       let totalUpdated = 0;
//       let totalValid = 0;
//       let totalMissing = 0;
//       let totalBroken = 0;
//       const nextFailedIds = [];
//       let keepGoing = true;
//       let batches = 0;

//       while (keepGoing && batches < 20) {
//         batches += 1;
//         const response = await fetch('/api/v1/admin/ecommerce-product/sync-images', {
//           method: 'POST',
//           headers: { 'Content-Type': 'application/json' },
//           body: JSON.stringify({
//             business,
//             batchSize: 50,
//             cursorId: retryFailed ? '' : cursorId,
//             failedIds: retryFailed ? failedSyncIds : [],
//             onlyMissingOrOutdated: !allRecords && !retryFailed,
//           }),
//         });
//         const result = await response.json().catch(() => ({}));
//         if (!response.ok) throw new Error(result.error || 'Could not synchronize product images.');
//         totalProcessed += Number(result.processed) || 0;
//         totalUpdated += Number(result.updated) || 0;
//         totalValid += Number(result.valid) || 0;
//         totalMissing += Number(result.missing) || 0;
//         totalBroken += Number(result.broken) || 0;
//         if (Array.isArray(result.failedItems)) {
//           result.failedItems.forEach((item) => {
//             if (item?.id) nextFailedIds.push(String(item.id));
//           });
//         }
//         keepGoing = Boolean(!retryFailed && result.hasMore && result.nextCursor);
//         cursorId = result.nextCursor || '';
//       }

//       setFailedSyncIds(nextFailedIds);
//       const summaryParts = [
//         `${totalProcessed} checked`,
//         `${totalUpdated} updated`,
//         `${totalValid} valid`,
//       ];
//       if (totalMissing) summaryParts.push(`${totalMissing} missing`);
//       if (totalBroken) summaryParts.push(`${totalBroken} broken`);
//       if (nextFailedIds.length) summaryParts.push(`${nextFailedIds.length} failed`);
//       setBulkMessage({
//         tone: nextFailedIds.length ? 'warning' : 'success',
//         text: `Image sync complete: ${summaryParts.join(' · ')}.`,
//       });
//       setListVersion((version) => version + 1);
//     } catch (error) {
//       setBulkMessage({ tone: 'error', text: error.message || 'Could not synchronize product images.' });
//     } finally {
//       setSyncingImages(false);
//     }
//   };

//   useEffect(() => {
//     let off = false;
//     setFields(null);
//     const url = business
//       ? '/api/product-eccom?fields=1&business=' + encodeURIComponent(business)
//       : '/api/product-eccom?fields=1';
//     fetch(url, { cache: 'no-store' })
//       .then((r) => r.json())
//       .then((d) => { if (!off) setFields(Array.isArray(d.fields) ? d.fields : []); })
//       .catch(() => { if (!off) setFields([]); });
//     return () => { off = true; };
//   }, [business]);

//   useEffect(() => {
//     if (!business) {
//       setProductTypeLabels(new Map());
//       setConfiguredFilters([]);
//       return undefined;
//     }
//     let off = false;
//     fetch('/api/v1/admin/product-types?all=1&business=' + encodeURIComponent(business), { cache: 'no-store' })
//       .then((r) => r.json())
//       .then((d) => {
//         if (off) return;
//         const map = new Map();
//         (Array.isArray(d.types) ? d.types : []).forEach((pt) => {
//           const val = String(pt?.value || '').trim().toUpperCase();
//           const lbl = String(pt?.label || pt?.displayName || pt?.value || '').trim();
//           if (val && lbl) map.set(val, lbl);
//         });
//         setProductTypeLabels(map);
//         setConfiguredFilters(mergeConfiguredFilters(d.types));
//       })
//       .catch(() => { if (!off) { setProductTypeLabels(new Map()); setConfiguredFilters([]); } });
//     return () => { off = true; };
//   }, [business]);

//   const cfg = useMemo(() => {
//     const list = fields || [];
//     const filterKeys = configuredFilters.map((filter) => filter.key);
//     const filterLabels = new Map(configuredFilters.map((filter) => [filter.key, filter.label]));
//     const fieldOf = (k) => list.find((f) => f.k === k)
//       || (CORE_FIELD_KEYS.includes(k) || filterKeys.includes(k)
//         ? {
//           k,
//           type: filterKeys.includes(k)
//             ? 'array'
//             : k === 'barcodeQtyOverride'
//               ? 'number'
//               : k === 'isPublished'
//                 ? 'boolean'
//                 : 'text',
//         }
//         : null);
//     const gridFields = [
//       ...GRID_FIELD_KEYS,
//       ...filterKeys.filter((key) => !GRID_FIELD_KEYS.includes(key) && key !== 'businessId'),
//       'businessId',
//     ].map(fieldOf).filter(Boolean);
//     return {
//       title: 'E-commerce Products',
//       basePath: '/admin/ecommerce/',
//       slugPath: 'product-eccom',
//       endpoint: '/api/product-eccom',
//       /* what the table says when a search (barcode pattern included) answers
//          with nothing */
//       emptyText: 'No matching products found.',
//       /* business AND location: the top bar's Company and Location are this
//          page's data context, so the list waits for both to resolve before it
//          queries rather than loading the whole company first. */
//       scope: ['business', 'location'],
//       allowAllBusinesses: true,
//       fixedQuery: PRODUCT_LIST_FIXED_QUERY,
//       onListResult: handleListResult,
//       onSelectionContextChange: handleSelectionContextChange,
//       fullExport: {
//         endpoint: '/api/product-eccom',
//         title: 'Ecommerce Product Export',
//         fileBase: 'Ecommerce_Products',
//         fastMode: true, // Skip unnecessary data enrichment
//       },
//       /* The Master Stock Report's filter set, applied server-side to the same
//          barcode / item records these products are built from. The route reads
//          these keys by name - see resolveProductFilters in /api/product-eccom. */
//       headerDates: ['startDate', 'endDate'],
//       filters: [
//         /* The Master Stock Report's Barcode Number search, reused as-is: type
//            or scan a number, pick from the suggestions, press Enter and repeat.
//            Several barcodes can be chosen at once and the list answers ANY of
//            them (the route matches on barcodeNo / barcodeGenerated / oldBarcode). */
//         {
//           k: 'barcodeNo',
//           label: 'Barcode Number',
//           type: 'tags',
//           placeholder: 'Type barcode, press Enter',
//           suggest: '/api/reports/barcode-suggest',
//         },
//         { k: 'groupName', label: 'Group Name', type: 'ref', ref: 'product/group', all: 'Select Group', showAllOptions: true },
//         { k: 'itemId', label: 'Item Code', type: 'ref', ref: 'item-code', multi: true, all: 'Type to search', showAllOptions: true },
//         { k: 'hsn', label: 'HSN', type: 'text', placeholder: 'HSN code' },
//         { k: 'gst', label: 'GST %', type: 'text', placeholder: 'GST %' },

//         /* Location is drawn in the filter card's scope row, from the same
//            useScope().locations list the top bar uses. Empty = All Locations.
//            The scope row and the Basic Filters box are ONE control: same key,
//            same list. `def` opens it on the location the top bar is on, so the
//            first load is already the Company + Location context and not the
//            whole company. */
//         { k: 'locationFilter', label: 'Location', type: 'location', all: 'All Locations', def: '' },

//         { k: 'city', label: 'City', type: 'city', placeholder: 'Type city', suggest: '/api/cities' },
//         {
//           k: 'supplierId', label: 'Supplier Name', type: 'ref', ref: 'supplier', multi: true,
//           dependsOn: 'city', dependsParam: 'city', waitPlaceholder: 'Enter city first', all: 'Type to search',
//         },
//         { k: 'agentId', label: 'Agent', type: 'ref', ref: 'agent', multi: true, all: 'Type to search' },
//         { k: 'uom', label: 'UOM', type: 'ref', ref: 'uom', all: 'All UOM' },

//         { k: 'rspMin', label: 'RSP Min', type: 'text', placeholder: 'Min RSP' },
//         { k: 'rspMax', label: 'RSP Max', type: 'text', placeholder: 'Max RSP' },
//         { k: 'rspOfferPriceMin', label: 'RSP Offer Price Min', type: 'text', placeholder: 'Min offer price' },
//         { k: 'rspOfferPriceMax', label: 'RSP Offer Price Max', type: 'text', placeholder: 'Max offer price' },
//         { k: 'wspMin', label: 'WSP Min', type: 'text', placeholder: 'Min WSP' },
//         { k: 'wspMax', label: 'WSP Max', type: 'text', placeholder: 'Max WSP' },
//         { k: 'ecomMin', label: 'E COM Min', type: 'text', placeholder: 'Min E COM' },
//         { k: 'ecomMax', label: 'E COM Max', type: 'text', placeholder: 'Max E COM' },
//         { k: 'ageMin', label: 'Age Min (days)', type: 'text', placeholder: 'Min age' },
//         { k: 'ageMax', label: 'Age Max (days)', type: 'text', placeholder: 'Max age' },
//         { k: 'costPriceMin', label: 'Cost Price Min', type: 'text', placeholder: 'Min cost' },
//         { k: 'costPriceMax', label: 'Cost Price Max', type: 'text', placeholder: 'Max cost' },
//         { k: 'discount', label: 'Discount %', type: 'text', placeholder: 'Discount %' },

//         { k: 'patternSupplierNo', label: 'Supplier No', type: 'text', placeholder: 'Supplier code' },
//         { k: 'patternGrcNo', label: 'GRC No', type: 'text', placeholder: 'GRC number' },
//         { k: 'patternSlNo', label: 'SL No', type: 'text' },
//         { k: 'patternQty', label: 'Qty', type: 'text' },
//         { k: 'startDate', label: 'From Date', type: 'date' },
//         { k: 'endDate', label: 'To Date', type: 'date' },
//       ],
//       filterGroups: [
//         {
//           title: 'Basic Filters',
//           icon: 'barcode',
//           color: '#2563a9',
//           cols: 5,
//           fields: ['barcodeNo', 'groupName', 'itemId', 'hsn', 'gst'],
//         },
//         {
//           title: 'Supplier & Inventory',
//           icon: 'truck',
//           color: '#16a34a',
//           cols: 4,
//           fields: ['agentId', 'city', 'supplierId', 'uom'],
//         },
//         {
//           title: 'Price Filters',
//           icon: 'calculator',
//           color: '#f59e0b',
//           cols: 3,
//           fields: [
//             { label: 'RSP', range: ['rspMin', 'rspMax'] },
//             { label: 'RSP Offer Price', range: ['rspOfferPriceMin', 'rspOfferPriceMax'] },
//             { label: 'WSP', range: ['wspMin', 'wspMax'] },
//             { label: 'E Com', range: ['ecomMin', 'ecomMax'] },
//             { label: 'Age (Days)', range: ['ageMin', 'ageMax'] },
//             { label: 'Cost Price', range: ['costPriceMin', 'costPriceMax'] },
//             'discount',
//           ],
//         },
//         {
//           title: 'Barcode Pattern',
//           icon: 'barcode',
//           color: '#7c3aed',
//           cols: 4,
//           fields: ['patternSupplierNo', 'patternGrcNo', 'patternSlNo', 'patternQty'],
//         },
//       ],
//       /* ADD opens a form with every field of the collection (./add) */
//       addHref: '/admin/ecommerce/product-eccom/add',
//       beforeTable: listResult && (
//         <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded border border-line bg-white px-2.5 py-2">
//           <span className="mr-1.5 text-[12px] font-medium text-ink">
//             {listResult.total} PRODUCTS FOUND
//           </span>
//           <span className="mr-1.5 text-[12px] font-medium text-ink">
//             {selectedProducts.size} PRODUCTS SELECTED
//           </span>
//           <button
//             type="button"
//             className="btn !h-7 !px-2.5 !text-[12px]"
//             disabled={selectingAll || bulkSaving || !listResult.total}
//             onClick={selectedProducts.size === listResult.total && listResult.total > 0
//               ? clearProductSelection
//               : selectAllFilteredProducts}
//           >
//             {selectingAll
//               ? 'Selecting...'
//               : selectedProducts.size === listResult.total && listResult.total > 0
//                 ? 'Unselect All'
//                 : 'Select All'}
//           </button>
//           <button
//             type="button"
//             className="btn btn-primary !h-7 !px-2.5 !text-[12px]"
//             disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
//             onClick={enableSelectedProducts}
//           >
//             {bulkSaving ? 'Saving...' : 'Show in E-commerce'}
//           </button>
//           <button
//             type="button"
//             className="btn !h-7 !px-2.5 !text-[12px] border border-rose-300 text-rose-700 hover:bg-rose-50"
//             disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
//             onClick={disableSelectedProducts}
//           >
//             {bulkSaving ? 'Saving...' : 'Hide from E-commerce'}
//           </button>
//           <button
//             type="button"
//             className="btn btn-ghost !h-7 !px-2.5 !text-[12px]"
//             disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
//             onClick={clearProductSelection}
//           >
//             Clear selection
//           </button>
//           <button
//             type="button"
//             className="btn !h-7 !px-2.5 !text-[12px] border border-sky-300 text-sky-700 hover:bg-sky-50"
//             disabled={syncingImages || bulkSaving}
//             onClick={() => syncProductImages({ allRecords: true })}
//           >
//             {syncingImages ? 'Syncing Images...' : 'Sync Images'}
//           </button>
//           {failedSyncIds.length > 0 && (
//             <button
//               type="button"
//               className="btn !h-7 !px-2.5 !text-[12px] border border-amber-300 text-amber-800 hover:bg-amber-50"
//               disabled={syncingImages || bulkSaving}
//               onClick={() => syncProductImages({ retryFailed: true })}
//             >
//               Retry Failed ({failedSyncIds.length})
//             </button>
//           )}
//           {bulkMessage && (
//             <span
//               className={`w-full text-[12px] ${
//                 bulkMessage.tone === 'error'
//                   ? 'text-danger'
//                   : bulkMessage.tone === 'warning'
//                     ? 'text-amber-700'
//                     : 'text-emerald-700'
//               }`}
//               role="status"
//             >
//               {bulkMessage.text}
//             </span>
//           )}
//         </div>
//       ),
//       pager: 'numbered',
//       sortable: true,
//       actionVariant: 'buttons',
//       /* One compact button under another, not a horizontal row: the Action
//          column gives its width back to the product data. Each entry keeps the
//          icon, colour and tooltip it already declares in actionMenu. */
//       actionLayout: 'vertical',
//       actionIconOnly: true,
//       nowrapHead: true,
//       compact: true,
//       actionMenu: [
//         { label: 'View', tooltip: 'View Product Details', icon: 'eye', tone: 'act-blue', onClick: (r) => setViewing(r) },
//         {
//           /* the Add form loads the saved product by its barcode and Save updates it (one per item) */
//           label: 'Edit',
//           tooltip: 'Edit Product',
//           icon: 'pencil',
//           tone: 'act-amber',
//           to: editHref,
//         },
//         {
//           label: (r) => (r.isPublished ? 'Disable' : 'Enable'),
//           tooltip: (r) => (r.isPublished ? 'Disable (Hide from Website)' : 'Enable (Show on Website)'),
//           icon: (r) => (r.isPublished ? 'toggleOff' : 'checkCircle'),
//           tone: (r) => (r.isPublished ? 'act-red' : 'act-green'),
//           onClick: async (r) => {
//             if (!r.barcode || bulkSaving) return;
//             const nextPublished = !r.isPublished;
//             setBulkSaving(true);
//             setBulkMessage(null);
//             try {
//               const res = await fetch('/api/product-eccom', {
//                 method: 'PATCH',
//                 headers: { 'Content-Type': 'application/json' },
//                 body: JSON.stringify({
//                   business: r.businessId || business,
//                   items: [{ barcode: r.barcode, itemId: r.itemId }],
//                   isPublished: nextPublished,
//                 }),
//               });
//               const data = await res.json().catch(() => ({}));
//               if (!res.ok) {
//                 setBulkMessage({ tone: 'error', text: data.error || 'Failed to update product status.' });
//                 return;
//               }
//               if (nextPublished && data.skippedNoImageCount) {
//                 const reason = data.skippedNoImage?.[0]?.reason || 'Product has no valid accessible image.';
//                 setBulkMessage({ tone: 'warning', text: `Cannot publish ${r.barcode}: ${reason}` });
//                 return;
//               }
//               setBulkMessage({
//                 tone: 'success',
//                 text: `${r.barcode} ${nextPublished ? 'published to e-commerce' : 'hidden from e-commerce'}.`,
//               });
//               setListVersion((v) => v + 1);
//             } catch (e) {
//               setBulkMessage({ tone: 'error', text: e.message || 'Failed to update product status.' });
//             } finally {
//               setBulkSaving(false);
//             }
//           },
//         },
//       ],
//       columns: [
//         {
//           k: 'barcodeImage',
//           t: 'Image',
//           f: 'image',
//           thClass: 'w-[1%] whitespace-nowrap text-center !px-1',
//           tdClass: 'w-[1%] whitespace-nowrap !p-1 align-middle',
//           value: (r) => r.barcodeImage || '',
//           render: (r) => (
//             <ProductImage
//               src={r.barcodeImage ? String(r.barcodeImage) : ''}
//               alt={String(r.displayName || r.barcode || '')}
//               size={44}
//               fit="contain"
//               onOpen={r.barcodeImage
//                 ? () => setPreviewImage({
//                   src: String(r.barcodeImage),
//                   title: [r.barcode, r.displayName].filter(Boolean).join(' — ') || 'Product Image',
//                 })
//                 : undefined}
//             />
//           ),
//         },
//         {
//           k: 'selectProduct',
//           t: 'Select',
//           thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
//           tdClass: 'w-[1%] whitespace-nowrap text-center !px-1.5 !py-1',
//           render: (row) => (
//             <input
//               type="checkbox"
//               checked={selectedProducts.has(row._id)}
//               disabled={selectingAll}
//               aria-label={`Select product ${row.barcode || row.displayName || row._id}`}
//               onChange={() => {
//                 setSelectedProducts((current) => {
//                   const next = new Map(current);
//                   if (next.has(row._id)) next.delete(row._id);
//                   else next.set(row._id, {
//                     barcode: String(row.barcode || '').trim(),
//                     itemId: String(row.itemId || '').trim(),
//                   });
//                   return next;
//                 });
//               }}
//             />
//           ),
//         },
//         ...gridFields.map((field) => columnFor(field, productTypeLabels, filterLabels)),
//       ],
//     };
//   }, [
//     bulkMessage,
//     bulkSaving,
//     business,
//     clearProductSelection,
//     configuredFilters,
//     disableSelectedProducts,
//     enableSelectedProducts,
//     failedSyncIds,
//     fields,
//     handleListResult,
//     handleSelectionContextChange,
//     listResult,
//     location,
//     productTypeLabels,
//     selectAllFilteredProducts,
//     selectingAll,
//     selectedProducts,
//     syncProductImages,
//     syncingImages,
//   ]);

//   if (!businessReady || fields === null) return <div className="card p-6 text-[13px] text-inkmuted">Loading...</div>;
//   return (
//     <>
//       <ListView
//         key={`${business || ''}:${location || ''}|${cfg.columns.map((c) => c.k).join('|')}`}
//         cfg={cfg}
//         reloadKey={listVersion}
//       />
//       <Modal
//         open={Boolean(viewing)}
//         title="Product details"
//         size="lg"
//         onClose={() => setViewing(null)}
//         footer={viewing && (
//           <>
//             <button type="button" className="btn" onClick={() => setViewing(null)}>Close</button>
//             <button type="button" className="btn btn-primary" onClick={() => router.push(editHref(viewing))}>
//               <Icon name="pencil" size={14} /> Edit
//             </button>
//           </>
//         )}
//       >
//         {viewing && <ProductView row={viewing} filters={configuredFilters} />}
//       </Modal>
//       <Modal
//         open={Boolean(previewImage)}
//         title={previewImage?.title || 'Product Image'}
//         size="md"
//         onClose={() => setPreviewImage(null)}
//         footer={
//           <button type="button" className="btn" onClick={() => setPreviewImage(null)}>
//             Close
//           </button>
//         }
//       >
//         {previewImage && (
//           <div className="flex items-center justify-center bg-[#f8fafc] p-2 rounded">
//             <img
//               src={previewImage.src}
//               alt={previewImage.title || 'Product image preview'}
//               className="mx-auto max-h-[75vh] w-auto max-w-full rounded object-contain"
//             />
//           </div>
//         )}
//       </Modal>
//     </>
//   );
// }



// 'use client';
// import { useEffect, useMemo, useState } from 'react';
// import { useRouter } from 'next/navigation';
// import ListView from '@/components/ListviewEccom';
// import Modal from '@/components/Modal';
// import Icon from '@/components/Icon';
// import { useScope } from '@/components/ScopeContext';

// /* E-commerce -> product-eccom (19-10-2026).

//    A test screen over the `ecommerceproduct` collection that the separate
//    e-commerce project writes (built there from barcodeLabel). Read through
//    /api/product-eccom, which returns the documents exactly as stored.

//    THE COLUMNS ARE THE COLLECTION'S OWN FIELDS. The page first asks the API
//    which fields the documents carry (?fields=1) and makes one column per
//    field, so a field added or renamed on the e-commerce side appears here
//    with no change to this file. The most useful ones are put first; the rest
//    follow in the order the collection has them. Column visibility hides any.

//    ADD opens ./add - a form with one input per field of the collection. The
//    row action opens the Item the product was made from. */

// /* shown first, in this order, when the collection has them */
// const FIRST = [
//   'ecommItemCode', 'productType', 'isPublished', 'isFeatured',
//   'ecommOffPercent', 'barcodePriceOverride', 'barcodeQtyOverride', 'salesCount', 'slug',
// ];

// /* camelCase -> "Camel Case" */
// const labelOf = (k) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
// const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
// const CLASSIFICATION_COLUMNS = new Set(['byFabric', 'byColour', 'byCraft', 'byOccasion', 'byWeave']);
// const HIDDEN_COLUMNS = new Set([
//   'barcodeQtyOverride', 'barcodeQualityOverride', 'barcodePriceOverride',
//   'colorDescription', 'colourDescription', 'craftDescription', 'fabricDescription',
//   'occasionDescription', 'printDescriptionOverride', 'weaveDescription',
//   'image', 'images', 'additionalImages', 'byColour',
//   /* only Is Published decides what the website shows */
//   'status', 'isActive',
// ]);

// function columnFor({ k, type }) {
//   if (k === 'barcode') return { k, t: 'Barcode', value: (r) => r.barcode || '' };
//   if (k === 'ecommItemCode') return { k, t: 'E-Comm Item Code' };
//   if (k === 'businessId') return { k, t: 'Business', value: (r) => r.businessName || r.businessId || '' };
//   if (k === 'itemId') return { k, t: 'Item', value: (r) => r.itemLabel || r.itemId || '' };
//   if (CLASSIFICATION_COLUMNS.has(k)) {
//     return { k, t: labelOf(k), minWidth: 170, value: (r) => r[`${k}Display`] || '' };
//   }
//   const t = labelOf(k);
//   if (type === 'boolean') return { k, t, f: 'yesno' };
//   if (type === 'date') return { k, t, f: 'datetime' };
//   if (type === 'array') {
//     return {
//       k, t,
//       value: (r) => {
//         const list = Array.isArray(r[k]) ? r[k] : [];
//         if (!list.length) return '';
//         if (list.every(isId)) return String(list.length);
//         return list.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ');
//       },
//     };
//   }
//   if (type === 'text' || type === 'number' || type === 'id') {
//     return { k, t, value: (r) => (r[k] && typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k]) };
//   }
//   return { k, t };
// }

// const editHref = (r) => '/admin/ecommerce/product-eccom/add' + (r.barcode ? '?barcode=' + encodeURIComponent(r.barcode) : '');

// /* The View popup: the row's saved fields, read-only. Rows already carry the display names
//    (business, item, by* classifications) and the image, so nothing more is fetched. */
// const VIEW_FIELDS = [
//   ['Barcode', (r) => r.barcode],
//   ['Product Name', (r) => r.displayName],
//   ['E-Comm Item Code', (r) => r.ecommItemCode],
//   ['Product Type', (r) => r.productType],
//   ['Item', (r) => r.itemLabel],
//   ['Business', (r) => r.businessName],
//   ['Is Published', (r) => (r.isPublished ? 'Yes' : 'No')],
//   ['Is Featured', (r) => (r.isFeatured ? 'Yes' : 'No')],
//   ['Price', (r) => r.barcodePriceOverride],
//   ['Quantity', (r) => r.barcodeQtyOverride],
//   ['E-Comm Off (%)', (r) => r.ecommOffPercent],
//   ['By Weave', (r) => r.byWeaveDisplay],
//   ['By Fabric', (r) => r.byFabricDisplay],
//   ['By Craft', (r) => r.byCraftDisplay],
//   ['By Occasion', (r) => r.byOccasionDisplay],
//   ['By Colour', (r) => r.byColourDisplay],
//   ['Print Description', (r) => r.printDescriptionOverride],
//   ['Slug', (r) => r.slug],
//   ['SEO Title', (r) => r.seoTitle],
//   ['SEO Description', (r) => r.seoDescription],
//   ['Additional Images', (r) => (Array.isArray(r.additionalImages) ? r.additionalImages.join(', ') : r.additionalImages)],
//   ['Created At', (r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : '')],
//   ['Updated At', (r) => (r.updatedAt ? new Date(r.updatedAt).toLocaleString('en-IN') : '')],
// ];

// function ProductView({ row }) {
//   return (
//     <div className="grid grid-cols-1 gap-4 md:grid-cols-[160px_1fr]">
//       <div>
//         {row.barcodeImage
//           ? <img src={row.barcodeImage} alt={row.displayName || row.barcode || 'Product image'} className="w-full rounded border border-line object-cover" />
//           : <div className="flex h-40 items-center justify-center rounded border border-line text-[12px] text-inkmuted">No image</div>}
//       </div>
//       <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
//         {VIEW_FIELDS.map(([label, get]) => {
//           const value = get(row);
//           return (
//             <div key={label} className="border-b border-line pb-1.5">
//               <dt className="text-[11px] uppercase text-inkmuted">{label}</dt>
//               <dd className="break-words text-ink">{value === undefined || value === null || value === '' ? '—' : String(value)}</dd>
//             </div>
//           );
//         })}
//       </dl>
//     </div>
//   );
// }

// export default function ProductEccomPage() {
//   const router = useRouter();
//   const { business } = useScope();
//   const [fields, setFields] = useState(null);
//   const [viewing, setViewing] = useState(null);

//   useEffect(() => {
//     /* wait for the scoped business before asking the API for field metadata -
//        firing with an empty business= produced an incomplete/empty field list
//        on first paint, which could in turn hide columns (and the data under
//        them) on the very first render after navigating here. */
//     if (!business) return undefined;
//     let off = false;
//     setFields(null);
//     fetch('/api/product-eccom?fields=1&business=' + business, { cache: 'no-store' })
//       .then((r) => r.json())
//       .then((d) => { if (!off) setFields(Array.isArray(d.fields) ? d.fields : []); })
//       .catch(() => { if (!off) setFields([]); });
//     return () => { off = true; };
//   }, [business]);

//   const cfg = useMemo(() => {
//     const list = fields || [];
//     /* NOTE: only displayName is excluded here. ecommItemCode must stay in
//        `visible` — it's also the first entry in FIRST/preferred below, and
//        excluding it here meant that lookup returned nothing for it, so the
//        column (and the data under it) silently vanished from the table via
//        the final .filter(Boolean), even though the field and its data exist
//        on every row. */
//     const visible = list.filter((f) => f.k !== 'displayName' && !HIDDEN_COLUMNS.has(f.k));
//     const preferred = ['barcode', ...FIRST, 'businessId', 'itemId'];
//     const ordered = [
//       ...preferred.map((k) => visible.find((f) => f.k === k)
//         || (['barcode', 'businessId', 'itemId'].includes(k) ? { k, type: 'text' }
//           : null)).filter(Boolean),
//       ...visible.filter((f) => !preferred.includes(f.k)),
//     ];
//     return {
//       title: 'product-eccom',
//       basePath: '/admin/ecommerce/',
//       slugPath: 'product-eccom',
//       endpoint: '/api/product-eccom',
//       scope: ['business'],
//       /* ADD opens a form with every field of the collection (./add) */
//       addHref: '/admin/ecommerce/product-eccom/add',
//       pager: 'numbered',
//       sortable: true,
//       actionVariant: 'dropdown',
//       actionMenu: [
//         { label: 'View', icon: 'eye', onClick: (r) => setViewing(r) },
//         {
//           /* the Add form loads the saved product by its barcode and Save updates it (one per item) */
//           label: 'Edit',
//           icon: 'pencil',
//           to: editHref,
//         },
//         // {
//         //   label: 'Edit Item',
//         //   icon: 'box',
//         //   to: (r) => '/admin/inventory/item/' + r.itemId,
//         // },
//       ],
//       columns: [
//         { k: 'barcodeImage', t: 'Images', f: 'image', value: (r) => r.barcodeImage || '' },
//         ...ordered.map(columnFor),
//       ],
//     };
//   }, [fields]);

//   if (!business) return <div className="card p-6 text-[13px] text-inkmuted">Select a Business in the top bar first.</div>;
//   if (fields === null) return <div className="card p-6 text-[13px] text-inkmuted">Loading...</div>;
//   return (
//     <>
//       <ListView key={cfg.columns.map((c) => c.k).join('|')} cfg={cfg} />
//       <Modal
//         open={Boolean(viewing)}
//         title="Product details"
//         size="lg"
//         onClose={() => setViewing(null)}
//         footer={viewing && (
//           <>
//             <button type="button" className="btn" onClick={() => setViewing(null)}>Close</button>
//             <button type="button" className="btn btn-primary" onClick={() => router.push(editHref(viewing))}>
//               <Icon name="pencil" size={14} /> Edit
//             </button>
//           </>
//         )}
//       >
//         {viewing && <ProductView row={viewing} />}
//       </Modal>
//     </>
//   );
// }













'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import ListView from '@/components/ListviewEccom';
import Modal from '@/components/Modal';
import Icon from '@/components/Icon';
import ProductImage, { FallbackImg } from '@/components/ProductImage';
import { useScope } from '@/components/ScopeContext';

/* E-commerce -> product-eccom (19-10-2026).

   A test screen over the `ecommerceproduct` collection that the separate
   e-commerce project writes (built there from barcodeLabel). Read through
   /api/product-eccom, which returns the documents exactly as stored.

   THE COLUMNS ARE THE COLLECTION'S OWN FIELDS. The page first asks the API
   which fields the documents carry (?fields=1) and makes one column per
   field, so a field added or renamed on the e-commerce side appears here
   with no change to this file. The most useful ones are put first; the rest
   follow in the order the collection has them. Column visibility hides any.

   ADD opens ./add - a form with one input per field of the collection. The
   row action opens the Item the product was made from. */

/* Mandatory visible grid field keys (after Action, Select, Images).
   Other fields remain stored in MongoDB and visible inside the View popup. */
const GRID_FIELD_KEYS = [
  'barcode',
  'isPublished',
  'barcodeQtyOverride',
  'productType',
  'byWeave',
  'byCraft',
  'byOccasion',
];
const CORE_FIELD_KEYS = [...GRID_FIELD_KEYS, 'locationName', 'businessId'];
const PRODUCT_LIST_FIXED_QUERY = { allErpBarcodes: '1' };

/* camelCase -> "Camel Case" */
const labelOf = (k) => k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
const CLASSIFICATION_COLUMNS = new Set(['byColour', 'byCraft', 'byOccasion', 'byWeave']);
const CLASSIFICATION_FILTERS = [
  ['byWeave', 'By Weave'],
  ['byCraft', 'By Craft'],
  ['byOccasion', 'By Occasion'],
  ['byColour', 'By Colour'],
];

const CLASSIFICATION_FILTER_LABELS = new Map(CLASSIFICATION_FILTERS);

/* The filter columns the table shows after the built-in five: every filter
   assigned to a Product Type on E-commerce -> Product Type. The ERP is the
   source of truth - assigning BY DESIGN to a group makes a "By Design"
   column available here, and removing it takes the column away again. The
   stored field is the filter key; its values arrive as `<key>Display`. */
const mergeConfiguredFilters = (types) => {
  const byKey = new Map();

  const add = (rawKey, rawLabel, rawOrder) => {
    const key = String(rawKey || '').trim();
    if (!key) return;
    const label = String(rawLabel || '').trim()
      || CLASSIFICATION_FILTER_LABELS.get(key)
      || labelOf(key);
    const order = Number.isFinite(Number(rawOrder)) ? Number(rawOrder) : 999;
    const current = byKey.get(key);
    if (!current) {
      byKey.set(key, { key, label, order });
      return;
    }
    if (!current.label) current.label = label;
    if (order < current.order) current.order = order;
  };

  (Array.isArray(types) ? types : []).forEach((type) => {
    (Array.isArray(type?.filterConfig) ? type.filterConfig : []).forEach((entry) => {
      if (!entry || entry.isVisible === false) return;
      add(entry.key || entry.field, entry.displayLabel || entry.label, entry.displayOrder);
    });
    (Array.isArray(type?.filters) ? type.filters : []).forEach((entry, index) => {
      if (entry && typeof entry === 'object') add(entry.key || entry.field, entry.displayLabel || entry.label, entry.displayOrder ?? index);
      else add(entry, '', index);
    });
  });

  return [...byKey.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
};

const selectedFiltersFor = (row, filters = []) => {
  const labels = new Map([
    ...CLASSIFICATION_FILTERS,
    ...filters.map((filter) => [filter.key, filter.label]),
  ]);
  return [...labels.entries()]
    .map(([key, label]) => {
      const value = String(row[`${key}Display`] || '').trim();
      return value ? `${label}: ${value}` : '';
    })
    .filter(Boolean)
    .join('; ');
};

function columnFor({ k, type }, productTypeLabels, filterLabels) {
  if (k === 'barcode') {
    return {
      k,
      t: 'Barcode',
      thClass: 'w-[1%] whitespace-nowrap !px-2',
      tdClass: 'w-[1%] whitespace-nowrap !px-2 !py-1',
      value: (r) => r.barcode || '',
    };
  }
  if (k === 'isPublished') {
    return {
      k,
      t: 'Status',
      sortKey: 'isPublished',
      thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
      tdClass: 'w-[1%] whitespace-nowrap text-center !px-1.5 !py-1',
      value: (r) => (r.isPublished ? 'Active' : 'Inactive'),
      render: (r) => (
        <span
          title={r.isPublished ? 'Active' : 'Inactive'}
          aria-label={r.isPublished ? 'Active' : 'Inactive'}
          className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${
            r.isPublished
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-rose-100 text-rose-700'
          }`}
        >
          <Icon name={r.isPublished ? 'check' : 'x'} size={12} stroke={2.4} />
        </span>
      ),
    };
  }
  if (k === 'barcodeQtyOverride') {
    return {
      k,
      t: 'QTY',
      sortKey: 'requiredQty',
      thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
      tdClass: 'w-[1%] whitespace-nowrap text-center font-medium !px-1.5 !py-1',
      value: (r) => {
        const q = r.requiredQty ?? r.barcodeQtyOverride ?? r.dbQty;
        return q !== undefined && q !== null ? q : '';
      },
    };
  }
  if (k === 'productType') {
    return {
      k,
      t: 'Product Type',
      thClass: 'w-auto whitespace-nowrap !px-2',
      tdClass: 'w-auto whitespace-nowrap !px-2 !py-1',
      value: (r) => {
        const raw = String(r.productType || '').trim();
        if (!raw) return '';
        return productTypeLabels?.get(raw.toUpperCase()) || raw;
      },
    };
  }
  if (k === 'locationName') {
    return {
      k,
      t: 'Location',
      sortable: false,
      thClass: 'w-auto whitespace-nowrap !px-2',
      tdClass: 'w-auto whitespace-nowrap !px-2 !py-1',
      value: (r) => r.locationName || '',
    };
  }
  if (k === 'businessId') {
    return {
      k,
      t: 'Business',
      thClass: 'w-auto whitespace-nowrap !px-2',
      tdClass: 'w-auto !px-2 !py-1',
      value: (r) => r.businessName || r.businessId || '',
    };
  }
  const configuredFilterLabel = filterLabels?.get(k);
  if (configuredFilterLabel || CLASSIFICATION_COLUMNS.has(k)) {
    return {
      k,
      t: configuredFilterLabel || labelOf(k),
      thClass: 'w-auto whitespace-nowrap !px-2',
      tdClass: 'w-auto !px-2 !py-1',
      value: (r) => r[`${k}Display`] || '',
    };
  }
  const t = labelOf(k);
  if (type === 'boolean') return { k, t, f: 'yesno' };
  if (type === 'date') return { k, t, f: 'datetime' };
  if (type === 'array') {
    return {
      k, t,
      value: (r) => {
        const list = Array.isArray(r[k]) ? r[k] : [];
        if (!list.length) return '';
        if (list.every(isId)) return String(list.length);
        return list.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join(', ');
      },
    };
  }
  if (type === 'text' || type === 'number' || type === 'id') {
    return { k, t, value: (r) => (r[k] && typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k]) };
  }
  return { k, t };
}

const editHref = (r) => '/admin/ecommerce/product-eccom/add' + (r.barcode ? '?barcode=' + encodeURIComponent(r.barcode) : '');

/* The View popup: the row's saved fields, read-only. Rows already carry the display names
   (business, item, by* classifications) and the image, so nothing more is fetched. */
const VIEW_FIELDS = [
  ['Barcode', (r) => r.barcode],
  ['Product Name', (r) => r.displayName],
  ['Product Type', (r) => r.productType],
  ['Item', (r) => r.itemLabel],
  ['P-M-F', (r) => r.p_m_f || null],
  ['Location', (r) => r.locationName || null],
  ['Business', (r) => r.businessName],
  ['Status', (r) => (r.isPublished ? 'Active' : 'Inactive')],
  ['Is Featured', (r) => (r.isFeatured ? 'Yes' : 'No')],
  ['Price', (r) => r.barcodePriceOverride],
  ['Required Quantity', (r) => (r.requiredQty ?? r.barcodeQtyOverride ?? r.dbQty)],
  ['E-Comm Off (%)', (r) => r.ecommOffPercent],
  /* Collection fields — only shown when the array is non-empty */
  ['By Weave', (r) => r.byWeaveDisplay || null],
  ['By Craft', (r) => r.byCraftDisplay || null],
  ['By Occasion', (r) => r.byOccasionDisplay || null],
  ['By Colour', (r) => r.byColourDisplay || null],
  ['Selected Filters', selectedFiltersFor],
  ['Print Description', (r) => r.printDescriptionOverride],
  ['Slug', (r) => r.slug],
  ['SEO Title', (r) => r.seoTitle],
  ['SEO Description', (r) => r.seoDescription],
  ['Additional Images', (r) => (Array.isArray(r.additionalImages) ? r.additionalImages.join(', ') : r.additionalImages)],
  ['Created At', (r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : '')],
  ['Updated At', (r) => (r.updatedAt ? new Date(r.updatedAt).toLocaleString('en-IN') : '')],
];

/* The View popup's rows: the saved fields, plus one row per filter assigned
   to a Product Type that is not one of the built-in five. */
function viewFieldsFor(filters = []) {
  const extra = filters
    .filter((filter) => !CLASSIFICATION_FILTER_LABELS.has(filter.key))
    .map((filter) => [filter.label, (row) => row[`${filter.key}Display`] || null]);
  const selectedAt = VIEW_FIELDS.findIndex(([label]) => label === 'Selected Filters');
  const rows = [...VIEW_FIELDS];
  rows.splice(selectedAt >= 0 ? selectedAt : rows.length, 0, ...extra);
  const selectedIndex = rows.findIndex(([label]) => label === 'Selected Filters');
  if (selectedIndex >= 0) rows[selectedIndex] = ['Selected Filters', (row) => selectedFiltersFor(row, filters)];
  return rows;
}

function ProductView({ row, filters = [] }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[160px_1fr]">
      <div>
        {row.barcodeImage
          ? <FallbackImg src={row.barcodeImage} alt={row.displayName || row.barcode || 'Product image'} className="w-full rounded border border-line object-cover" />
          : <div className="flex h-40 items-center justify-center rounded border border-line text-[12px] text-inkmuted">No image</div>}
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
        {viewFieldsFor(filters).map(([label, get]) => {
          const value = get(row);
          /* skip fields that explicitly returned null (e.g. empty collection arrays) */
          if (value === null) return null;
          return (
            <div key={label} className="border-b border-line pb-1.5">
              <dt className="text-[11px] uppercase text-inkmuted">{label}</dt>
              <dd className="break-words text-ink">{value === undefined || value === '' ? '—' : String(value)}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

function productSelectionQuery(query) {
  const params = new URLSearchParams(query);
  for (const key of ['page', 'perPage', 'sortBy', 'sortDir']) params.delete(key);
  params.sort();
  return params;
}

export default function ProductEccomPage() {
  const router = useRouter();
  const { business, location, businessReady } = useScope();
  const [fields, setFields] = useState(null);
  const [productTypeLabels, setProductTypeLabels] = useState(() => new Map());
  /* filters assigned to the Product Types in ERP -> extra table columns */
  const [configuredFilters, setConfiguredFilters] = useState(() => []);
  const [viewing, setViewing] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  /* Map<_id, { barcode, itemId }>: the listing row is a barcode, not the
     ecommerceproduct _id, so the barcode is what the PATCH must receive. */
  const [selectedProducts, setSelectedProducts] = useState(() => new Map());
  const [listResult, setListResult] = useState(null);
  const [selectingAll, setSelectingAll] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [syncingImages, setSyncingImages] = useState(false);
  const [failedSyncIds, setFailedSyncIds] = useState([]);
  const [bulkMessage, setBulkMessage] = useState(null); // { tone: 'success' | 'warning' | 'error', text: string }
  const [listVersion, setListVersion] = useState(0);
  const selectionRequestRef = useRef(0);
  const selectionContextRef = useRef(null);

  useEffect(() => {
    selectionRequestRef.current += 1;
    setSelectedProducts(new Map());
    setListResult(null);
    setSelectingAll(false);
    setBulkMessage(null);
    setFailedSyncIds([]);
  }, [business, location]);

  const handleSelectionContextChange = useCallback((contextKey) => {
    if (selectionContextRef.current === contextKey) return;
    selectionContextRef.current = contextKey;
    selectionRequestRef.current += 1;
    setSelectedProducts(new Map());
    setListResult(null);
    setSelectingAll(false);
    setBulkMessage(null);
  }, []);

  const handleListResult = useCallback((result) => {
    setListResult((current) => ({
      query: result.query,
      total: Math.max(0, Number(result.total) || 0),
      eligibleTotal: current && productSelectionQuery(current.query).toString()
        === productSelectionQuery(result.query).toString() ? current.eligibleTotal : undefined,
    }));
  }, []);

  const selectAllFilteredProducts = useCallback(async () => {
    if (!listResult?.query || !listResult.total || selectingAll) return;
    const requestId = ++selectionRequestRef.current;
    const params = productSelectionQuery(listResult.query);
    params.set('selectionOnly', '1');
    setSelectingAll(true);
    setBulkMessage(null);

    try {
      const response = await fetch('/api/product-eccom?' + params.toString(), { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not select filtered products.');
      if (requestId !== selectionRequestRef.current) return;

      const rows = Array.isArray(result.rows) ? result.rows : [];
      const next = new Map(rows.map((row) => [
        String(row._id || ''),
        {
          barcode: String(row.barcode || '').trim(),
          itemId: String(row.itemId || '').trim(),
        },
      ]).filter(([id]) => id));
      setSelectedProducts(next);
      const skippedBelow = Number(result.skippedBelowMinQtyCount) || 0;
      const skippedNoImg = Number(result.skippedNoImageCount) || 0;
      if (skippedBelow > 0 || skippedNoImg > 0) {
        const parts = [`${next.size} eligible product${next.size === 1 ? '' : 's'} selected`];
        if (skippedBelow > 0) parts.push(`${skippedBelow} skipped (qty below 4.5m)`);
        if (skippedNoImg > 0) parts.push(`${skippedNoImg} skipped (no image)`);
        setBulkMessage({
          tone: next.size > 0 ? 'warning' : 'error',
          text: parts.join(' · ') + '.',
        });
      }
      setListResult((current) => current
        ? {
          ...current,
          total: Math.max(0, Number(result.total) || 0),
          eligibleTotal: Math.max(0, Number(result.eligibleTotal) || next.size),
        }
        : current);
    } catch (error) {
      if (requestId === selectionRequestRef.current) {
        setBulkMessage({ tone: 'error', text: error.message || 'Could not select filtered products.' });
      }
    } finally {
      if (requestId === selectionRequestRef.current) setSelectingAll(false);
    }
  }, [business, listResult, selectingAll]);

  const clearProductSelection = useCallback(() => {
    selectionRequestRef.current += 1;
    setSelectedProducts(new Map());
    setSelectingAll(false);
    setBulkMessage(null);
  }, []);

  const enableSelectedProducts = async () => {
    const items = [...selectedProducts.values()]
      .map((entry) => ({
        barcode: String(entry?.barcode || '').trim(),
        itemId: String(entry?.itemId || '').trim(),
      }))
      .filter((entry) => entry.barcode);
    if (!items.length || bulkSaving) return;
    setBulkSaving(true);
    setBulkMessage(null);

    try {
      const response = await fetch('/api/product-eccom', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business, items, isPublished: true }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not publish selected products.');
      const confirmedCount = (Number(result.inserted) || 0) + (Number(result.updated) || 0);
      const notes = [];
      if (result.inserted) notes.push(`${result.inserted} added & published`);
      if (result.updated) notes.push(`${result.updated} published`);
      if (result.skippedNoImageCount) {
        notes.push(`${result.skippedNoImageCount} skipped (missing or invalid image)`);
      } else if (result.skipped) {
        notes.push(`${result.skipped} skipped`);
      }
      if (result.failed) {
        notes.push(`${result.failed} failed`);
      }
      if (confirmedCount > 0) setSelectedProducts(new Map());
      setBulkMessage({
        tone: result.failed ? 'error' : (result.skipped ? 'warning' : 'success'),
        text: (notes.length ? notes.join(' · ') : 'No products were published') + '.',
      });
      setListVersion((version) => version + 1);
    } catch (error) {
      setBulkMessage({ tone: 'error', text: error.message || 'Could not publish selected products.' });
    } finally {
      setBulkSaving(false);
    }
  };

  const disableSelectedProducts = async () => {
    const items = [...selectedProducts.values()]
      .map((entry) => ({
        barcode: String(entry?.barcode || '').trim(),
        itemId: String(entry?.itemId || '').trim(),
      }))
      .filter((entry) => entry.barcode);
    if (!items.length || bulkSaving) return;
    setBulkSaving(true);
    setBulkMessage(null);

    try {
      const response = await fetch('/api/product-eccom', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business, items, isPublished: false }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not hide selected products.');
      const updatedCount = Number(result.updated) || 0;
      const skippedCount = Number(result.skipped) || 0;
      const failedCount = Number(result.failed) || 0;
      if (updatedCount > 0 && failedCount === 0) {
        setSelectedProducts(new Map());
      }
      const parts = [`${updatedCount} product${updatedCount === 1 ? '' : 's'} hidden from e-commerce`];
      if (skippedCount) parts.push(`${skippedCount} already hidden or unlinked`);
      if (failedCount) parts.push(`${failedCount} failed`);
      setBulkMessage({
        tone: failedCount ? 'error' : (updatedCount > 0 ? 'success' : 'warning'),
        text: parts.join(' · ') + '.',
      });
      setListVersion((version) => version + 1);
    } catch (error) {
      setBulkMessage({ tone: 'error', text: error.message || 'Could not hide selected products.' });
    } finally {
      setBulkSaving(false);
    }
  };

  const syncProductImages = async ({ retryFailed = false, allRecords = false } = {}) => {
    if (syncingImages || bulkSaving) return;
    setSyncingImages(true);
    setBulkMessage(null);
    try {
      let cursorId = '';
      let totalProcessed = 0;
      let totalUpdated = 0;
      let totalValid = 0;
      let totalMissing = 0;
      let totalBroken = 0;
      const nextFailedIds = [];
      let keepGoing = true;
      let batches = 0;

      while (keepGoing && batches < 20) {
        batches += 1;
        const response = await fetch('/api/v1/admin/ecommerce-product/sync-images', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            business,
            batchSize: 50,
            cursorId: retryFailed ? '' : cursorId,
            failedIds: retryFailed ? failedSyncIds : [],
            onlyMissingOrOutdated: !allRecords && !retryFailed,
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Could not synchronize product images.');
        totalProcessed += Number(result.processed) || 0;
        totalUpdated += Number(result.updated) || 0;
        totalValid += Number(result.valid) || 0;
        totalMissing += Number(result.missing) || 0;
        totalBroken += Number(result.broken) || 0;
        if (Array.isArray(result.failedItems)) {
          result.failedItems.forEach((item) => {
            if (item?.id) nextFailedIds.push(String(item.id));
          });
        }
        keepGoing = Boolean(!retryFailed && result.hasMore && result.nextCursor);
        cursorId = result.nextCursor || '';
      }

      setFailedSyncIds(nextFailedIds);
      const summaryParts = [
        `${totalProcessed} checked`,
        `${totalUpdated} updated`,
        `${totalValid} valid`,
      ];
      if (totalMissing) summaryParts.push(`${totalMissing} missing`);
      if (totalBroken) summaryParts.push(`${totalBroken} broken`);
      if (nextFailedIds.length) summaryParts.push(`${nextFailedIds.length} failed`);
      setBulkMessage({
        tone: nextFailedIds.length ? 'warning' : 'success',
        text: `Image sync complete: ${summaryParts.join(' · ')}.`,
      });
      setListVersion((version) => version + 1);
    } catch (error) {
      setBulkMessage({ tone: 'error', text: error.message || 'Could not synchronize product images.' });
    } finally {
      setSyncingImages(false);
    }
  };

  useEffect(() => {
    let off = false;
    setFields(null);
    const url = business
      ? '/api/product-eccom?fields=1&business=' + encodeURIComponent(business)
      : '/api/product-eccom?fields=1';
    fetch(url, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (!off) setFields(Array.isArray(d.fields) ? d.fields : []); })
      .catch(() => { if (!off) setFields([]); });
    return () => { off = true; };
  }, [business]);

  useEffect(() => {
    if (!business) {
      setProductTypeLabels(new Map());
      setConfiguredFilters([]);
      return undefined;
    }
    let off = false;
    fetch('/api/v1/admin/product-types?all=1&business=' + encodeURIComponent(business), { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (off) return;
        const map = new Map();
        (Array.isArray(d.types) ? d.types : []).forEach((pt) => {
          const val = String(pt?.value || '').trim().toUpperCase();
          const lbl = String(pt?.label || pt?.displayName || pt?.value || '').trim();
          if (val && lbl) map.set(val, lbl);
        });
        setProductTypeLabels(map);
        setConfiguredFilters(mergeConfiguredFilters(d.types));
      })
      .catch(() => { if (!off) { setProductTypeLabels(new Map()); setConfiguredFilters([]); } });
    return () => { off = true; };
  }, [business]);

  const cfg = useMemo(() => {
    const list = fields || [];
    const filterKeys = configuredFilters.map((filter) => filter.key);
    const filterLabels = new Map(configuredFilters.map((filter) => [filter.key, filter.label]));
    const fieldOf = (k) => list.find((f) => f.k === k)
      || (CORE_FIELD_KEYS.includes(k) || filterKeys.includes(k)
        ? {
          k,
          type: filterKeys.includes(k)
            ? 'array'
            : k === 'barcodeQtyOverride'
              ? 'number'
              : k === 'isPublished'
                ? 'boolean'
                : 'text',
        }
        : null);
    const gridFields = [
      ...GRID_FIELD_KEYS,
      ...filterKeys.filter((key) => !GRID_FIELD_KEYS.includes(key) && key !== 'businessId' && key !== 'locationName'),
      'locationName',
      'businessId',
    ].map(fieldOf).filter(Boolean);
    return {
      title: 'E-commerce Products',
      basePath: '/admin/ecommerce/',
      slugPath: 'product-eccom',
      endpoint: '/api/product-eccom',
      /* what the table says when a search (barcode pattern included) answers
         with nothing */
      emptyText: 'No matching products found.',
      /* business AND location: the top bar's Company and Location are this
         page's data context, so the list waits for both to resolve before it
         queries rather than loading the whole company first. */
      scope: ['business', 'location'],
      allowAllBusinesses: true,
      fixedQuery: PRODUCT_LIST_FIXED_QUERY,
      onListResult: handleListResult,
      onSelectionContextChange: handleSelectionContextChange,
      fullExport: {
        endpoint: '/api/product-eccom',
        title: 'Ecommerce Product Export',
        fileBase: 'Ecommerce_Products',
        fastMode: true, // Skip unnecessary data enrichment
      },
      /* The Master Stock Report's filter set, applied server-side to the same
         barcode / item records these products are built from. The route reads
         these keys by name - see resolveProductFilters in /api/product-eccom. */
      headerDates: ['startDate', 'endDate'],
      filters: [
        /* The Master Stock Report's Barcode Number search, reused as-is: type
           or scan a number, pick from the suggestions, press Enter and repeat.
           Several barcodes can be chosen at once and the list answers ANY of
           them (the route matches on barcodeNo / barcodeGenerated / oldBarcode). */
        {
          k: 'barcodeNo',
          label: 'Barcode Number',
          type: 'tags',
          placeholder: 'Type barcode, press Enter',
          suggest: '/api/reports/barcode-suggest',
        },
        { k: 'groupName', label: 'Group Name', type: 'ref', ref: 'product/group', all: 'Select Group', showAllOptions: true },
        { k: 'itemId', label: 'Item Code', type: 'ref', ref: 'item-code', multi: true, optionsFrom: { groupId: 'groupName' }, all: 'Type to search', showAllOptions: true },
        {
          k: 'pmf',
          label: 'P-M-F',
          type: 'select',
          all: 'All P-M-F',
          opts: [
            { v: 'PURE', l: 'PURE' },
            { v: 'MIX', l: 'MIX' },
            { v: 'FAUX', l: 'FAUX' },
            { v: '(SM)', l: '(SM)' },
          ],
        },
        { k: 'hsn', label: 'HSN', type: 'text', placeholder: 'HSN code' },
        { k: 'gst', label: 'GST %', type: 'text', placeholder: 'GST %' },

        /* Location is drawn in the filter card's scope row, from the same
           useScope().locations list the top bar uses. Empty = All Locations.
           The scope row and the Basic Filters box are ONE control: same key,
           same list. `def` opens it on the location the top bar is on, so the
           first load is already the Company + Location context and not the
           whole company. */
        { k: 'locationFilter', label: 'Location', type: 'location', all: 'All Locations', def: '' },

        { k: 'city', label: 'City', type: 'city', placeholder: 'Type city', suggest: '/api/cities' },
        {
          k: 'supplierId', label: 'Supplier Name', type: 'ref', ref: 'supplier', multi: true,
          dependsOn: 'city', dependsParam: 'city', waitPlaceholder: 'Enter city first', all: 'Type to search',
        },
        { k: 'agentId', label: 'Agent', type: 'ref', ref: 'agent', multi: true, all: 'Type to search' },
        { k: 'uom', label: 'UOM', type: 'ref', ref: 'uom', all: 'All UOM' },

        { k: 'rspMin', label: 'RSP Min', type: 'text', placeholder: 'Min RSP' },
        { k: 'rspMax', label: 'RSP Max', type: 'text', placeholder: 'Max RSP' },
        { k: 'rspOfferPriceMin', label: 'RSP Offer Price Min', type: 'text', placeholder: 'Min offer price' },
        { k: 'rspOfferPriceMax', label: 'RSP Offer Price Max', type: 'text', placeholder: 'Max offer price' },
        { k: 'wspMin', label: 'WSP Min', type: 'text', placeholder: 'Min WSP' },
        { k: 'wspMax', label: 'WSP Max', type: 'text', placeholder: 'Max WSP' },
        { k: 'ecomMin', label: 'E COM Min', type: 'text', placeholder: 'Min E COM' },
        { k: 'ecomMax', label: 'E COM Max', type: 'text', placeholder: 'Max E COM' },
        { k: 'ageMin', label: 'Age Min (days)', type: 'text', placeholder: 'Min age' },
        { k: 'ageMax', label: 'Age Max (days)', type: 'text', placeholder: 'Max age' },
        { k: 'costPriceMin', label: 'Cost Price Min', type: 'text', placeholder: 'Min cost' },
        { k: 'costPriceMax', label: 'Cost Price Max', type: 'text', placeholder: 'Max cost' },
        { k: 'discount', label: 'Discount %', type: 'text', placeholder: 'Discount %' },

        { k: 'patternSupplierNo', label: 'Supplier No', type: 'text', placeholder: 'Supplier code' },
        { k: 'patternGrcNo', label: 'GRC No', type: 'text', placeholder: 'GRC number' },
        { k: 'patternSlNo', label: 'SL No', type: 'text' },
        { k: 'patternQty', label: 'Qty', type: 'text' },
        { k: 'startDate', label: 'From Date', type: 'date' },
        { k: 'endDate', label: 'To Date', type: 'date' },
      ],
      filterGroups: [
        {
          title: 'Basic Filters',
          icon: 'barcode',
          color: '#2563a9',
          cols: 6,
          fields: ['barcodeNo', 'groupName', 'itemId', 'pmf', 'hsn', 'gst'],
        },
        {
          title: 'Supplier & Inventory',
          icon: 'truck',
          color: '#16a34a',
          cols: 4,
          fields: ['agentId', 'city', 'supplierId', 'uom'],
        },
        {
          title: 'Price Filters',
          icon: 'calculator',
          color: '#f59e0b',
          cols: 3,
          fields: [
            { label: 'RSP', range: ['rspMin', 'rspMax'] },
            { label: 'RSP Offer Price', range: ['rspOfferPriceMin', 'rspOfferPriceMax'] },
            { label: 'WSP', range: ['wspMin', 'wspMax'] },
            { label: 'E Com', range: ['ecomMin', 'ecomMax'] },
            { label: 'Age (Days)', range: ['ageMin', 'ageMax'] },
            { label: 'Cost Price', range: ['costPriceMin', 'costPriceMax'] },
            'discount',
          ],
        },
        {
          title: 'Barcode Pattern',
          icon: 'barcode',
          color: '#7c3aed',
          cols: 4,
          fields: ['patternSupplierNo', 'patternGrcNo', 'patternSlNo', 'patternQty'],
        },
      ],
      /* ADD opens a form with every field of the collection (./add) */
      addHref: '/admin/ecommerce/product-eccom/add',
      beforeTable: listResult && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded border border-line bg-white px-2.5 py-2">
          <span className="mr-1.5 text-[12px] font-medium text-ink">
            {listResult.total} PRODUCTS FOUND
          </span>
          <span className="mr-1.5 text-[12px] font-medium text-ink">
            {selectedProducts.size} PRODUCTS SELECTED
          </span>
          <button
            type="button"
            className="btn !h-7 !px-2.5 !text-[12px]"
            disabled={selectingAll || bulkSaving || !listResult.total}
            onClick={selectedProducts.size > 0 && selectedProducts.size === (listResult.eligibleTotal ?? listResult.total)
              ? clearProductSelection
              : selectAllFilteredProducts}
          >
            {selectingAll
              ? 'Selecting...'
              : selectedProducts.size > 0 && selectedProducts.size === (listResult.eligibleTotal ?? listResult.total)
                ? 'Unselect All'
                : 'Select All'}
          </button>
          <button
            type="button"
            className="btn btn-primary !h-7 !px-2.5 !text-[12px]"
            disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
            onClick={enableSelectedProducts}
          >
            {bulkSaving ? 'Saving...' : 'Show in E-commerce'}
          </button>
          <button
            type="button"
            className="btn !h-7 !px-2.5 !text-[12px] border border-rose-300 text-rose-700 hover:bg-rose-50"
            disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
            onClick={disableSelectedProducts}
          >
            {bulkSaving ? 'Saving...' : 'Hide from E-commerce'}
          </button>
          <button
            type="button"
            className="btn btn-ghost !h-7 !px-2.5 !text-[12px]"
            disabled={bulkSaving || selectingAll || selectedProducts.size === 0}
            onClick={clearProductSelection}
          >
            Clear selection
          </button>
          <button
            type="button"
            className="btn !h-7 !px-2.5 !text-[12px] border border-sky-300 text-sky-700 hover:bg-sky-50"
            disabled={syncingImages || bulkSaving}
            onClick={() => syncProductImages({ allRecords: true })}
          >
            {syncingImages ? 'Syncing Images...' : 'Sync Images'}
          </button>
          {failedSyncIds.length > 0 && (
            <button
              type="button"
              className="btn !h-7 !px-2.5 !text-[12px] border border-amber-300 text-amber-800 hover:bg-amber-50"
              disabled={syncingImages || bulkSaving}
              onClick={() => syncProductImages({ retryFailed: true })}
            >
              Retry Failed ({failedSyncIds.length})
            </button>
          )}
          {bulkMessage && (
            <span
              className={`w-full text-[12px] ${
                bulkMessage.tone === 'error'
                  ? 'text-danger'
                  : bulkMessage.tone === 'warning'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
              role="status"
            >
              {bulkMessage.text}
            </span>
          )}
        </div>
      ),
      pager: 'numbered',
      sortable: true,
      actionVariant: 'buttons',
      /* One compact button under another, not a horizontal row: the Action
         column gives its width back to the product data. Each entry keeps the
         icon, colour and tooltip it already declares in actionMenu. */
      actionLayout: 'vertical',
      actionIconOnly: true,
      nowrapHead: true,
      compact: true,
      actionMenu: [
        { label: 'View', tooltip: 'View Product Details', icon: 'eye', tone: 'act-blue', onClick: (r) => setViewing(r) },
        {
          /* the Add form loads the saved product by its barcode and Save updates it (one per item) */
          label: 'Edit',
          tooltip: 'Edit Product',
          icon: 'pencil',
          tone: 'act-amber',
          to: editHref,
        },
        {
          label: (r) => (r.isPublished ? 'Disable' : 'Enable'),
          tooltip: (r) => (r.isPublished ? 'Disable (Hide from Website)' : 'Enable (Show on Website)'),
          icon: (r) => (r.isPublished ? 'toggleOff' : 'checkCircle'),
          tone: (r) => (r.isPublished ? 'act-red' : 'act-green'),
          onClick: async (r) => {
            if (!r.barcode || bulkSaving) return;
            const nextPublished = !r.isPublished;
            setBulkSaving(true);
            setBulkMessage(null);
            try {
              const res = await fetch('/api/product-eccom', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  business: r.businessId || business,
                  items: [{ barcode: r.barcode, itemId: r.itemId }],
                  isPublished: nextPublished,
                }),
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) {
                setBulkMessage({ tone: 'error', text: data.error || 'Failed to update product status.' });
                return;
              }
              if (nextPublished && data.skippedNoImageCount) {
                const reason = data.skippedNoImage?.[0]?.reason || 'Product has no valid accessible image.';
                setBulkMessage({ tone: 'warning', text: `Cannot publish ${r.barcode}: ${reason}` });
                return;
              }
              setBulkMessage({
                tone: 'success',
                text: `${r.barcode} ${nextPublished ? 'published to e-commerce' : 'hidden from e-commerce'}.`,
              });
              setListVersion((v) => v + 1);
            } catch (e) {
              setBulkMessage({ tone: 'error', text: e.message || 'Failed to update product status.' });
            } finally {
              setBulkSaving(false);
            }
          },
        },
      ],
      columns: [
        {
          k: 'barcodeImage',
          t: 'Image',
          f: 'image',
          sortable: false,
          thClass: 'w-[1%] whitespace-nowrap text-center !px-1',
          tdClass: 'w-[1%] whitespace-nowrap !p-1 align-middle',
          value: (r) => r.barcodeImage || '',
          render: (r) => (
            <ProductImage
              src={r.barcodeImage ? String(r.barcodeImage) : ''}
              alt={String(r.displayName || r.barcode || '')}
              size={44}
              fit="contain"
              onOpen={r.barcodeImage
                ? () => setPreviewImage({
                  src: String(r.barcodeImage),
                  title: [r.barcode, r.displayName].filter(Boolean).join(' — ') || 'Product Image',
                })
                : undefined}
            />
          ),
        },
        {
          k: 'selectProduct',
          t: 'Select',
          sortable: false,
          thClass: 'w-[1%] whitespace-nowrap text-center !px-1.5',
          tdClass: 'w-[1%] whitespace-nowrap text-center !px-1.5 !py-1',
          render: (row) => {
            const disabledReason = String(row.selectionDisabledReason || '').trim();
            if (disabledReason) {
              return (
                <span
                  title={disabledReason}
                  onClick={() => {
                    setBulkMessage({
                      tone: 'warning',
                      text: `${row.barcode || row.displayName || 'Product'}: ${disabledReason}`,
                    });
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '4px',
                    cursor: 'not-allowed',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={false}
                    readOnly
                    aria-disabled="true"
                    aria-label={`${row.barcode || row.displayName || row._id} disabled: ${disabledReason}`}
                    style={{ pointerEvents: 'none', opacity: 0.4 }}
                  />
                </span>
              );
            }
            return (
              <input
                type="checkbox"
                checked={selectedProducts.has(row._id)}
                disabled={selectingAll}
                aria-label={`Select product ${row.barcode || row.displayName || row._id}`}
                onChange={() => {
                  setSelectedProducts((current) => {
                    const next = new Map(current);
                    if (next.has(row._id)) next.delete(row._id);
                    else next.set(row._id, {
                      barcode: String(row.barcode || '').trim(),
                      itemId: String(row.itemId || '').trim(),
                    });
                    return next;
                  });
                }}
              />
            );
          },
        },
        ...gridFields.map((field) => columnFor(field, productTypeLabels, filterLabels)),
      ],
    };
  }, [
    bulkMessage,
    bulkSaving,
    business,
    clearProductSelection,
    configuredFilters,
    disableSelectedProducts,
    enableSelectedProducts,
    failedSyncIds,
    fields,
    handleListResult,
    handleSelectionContextChange,
    listResult,
    location,
    productTypeLabels,
    selectAllFilteredProducts,
    selectingAll,
    selectedProducts,
    syncProductImages,
    syncingImages,
  ]);

  if (!businessReady || fields === null) return <div className="card p-6 text-[13px] text-inkmuted">Loading...</div>;
  return (
    <>
      <ListView
        key={`${business || ''}|${cfg.columns.map((c) => c.k).join('|')}`}
        cfg={cfg}
        reloadKey={listVersion}
      />
      <Modal
        open={Boolean(viewing)}
        title="Product details"
        size="lg"
        onClose={() => setViewing(null)}
        footer={viewing && (
          <>
            <button type="button" className="btn" onClick={() => setViewing(null)}>Close</button>
            <button type="button" className="btn btn-primary" onClick={() => router.push(editHref(viewing))}>
              <Icon name="pencil" size={14} /> Edit
            </button>
          </>
        )}
      >
        {viewing && <ProductView row={viewing} filters={configuredFilters} />}
      </Modal>
      <Modal
        open={Boolean(previewImage)}
        title={previewImage?.title || 'Product Image'}
        size="md"
        onClose={() => setPreviewImage(null)}
        footer={
          <button type="button" className="btn" onClick={() => setPreviewImage(null)}>
            Close
          </button>
        }
      >
        {previewImage && (
          <div className="flex items-center justify-center bg-[#f8fafc] p-2 rounded">
            <img
              src={previewImage.src}
              alt={previewImage.title || 'Product image preview'}
              className="mx-auto max-h-[75vh] w-auto max-w-full rounded object-contain"
            />
          </div>
        )}
      </Modal>
    </>
  );
}

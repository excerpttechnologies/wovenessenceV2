import mongoose from 'mongoose';
import Grc from '@/models/Grc';
import Supplier from '@/models/Supplier';
import Contact from '@/models/Contact';
import { encodedBarcodeValue, composedValueOf } from '@/lib/barcodeValue';
import { num, r2 } from './format.js';
import { UNCATEGORISED } from './calc.js';

/* ==========================================================================
   Fastest-selling products and supplier traceability.

   Two rules shape everything here:

     1. A PRODUCT IS ITS ITEM, NOT ONE PHYSICAL BARCODE. A POS line's
        barcodeNo identifies one sold piece / cut, so grouping on it would put
        every garment in a table of its own. The item id or item code is the
        product; the barcode is shown as the real unit reference beside it.

     2. PIECES AND METRES ARE NEVER ADDED TOGETHER. Every product row is
        keyed by item + recorded UOM. A saree sold as PC and a fabric sold as
        MTR are two rows even when they share a code, because "3" of them is
        not a quantity.

   Supplier attribution is deliberately conservative. A sale is attributed to
   a supplier only when:
     - the exact sold barcode row carries a supplierId (unit-level proof), or
     - every purchase of that item in the company belongs to one supplier.
   If neither is true, the value is reported as "Supplier Not Identified"
   rather than split by guesswork. Each sale line contributes to exactly one
   supplier bucket, so supplier totals never double-count each other.
   ========================================================================== */

const CANDIDATE_LIMIT = 25;
const SUPPLIER_LIMIT = 10;
const HISTORY_LIMIT = 8;
const UNKNOWN_SUPPLIER = '__unknown__';

function isOid(value) {
  return Boolean(value) && mongoose.isValidObjectId(String(value));
}

function oidOf(value) {
  return isOid(value) ? new mongoose.Types.ObjectId(String(value)) : null;
}

function istDay(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

function uomKey(uom) {
  return String(uom ?? '').trim().toUpperCase() || '__none__';
}

function uomLabel(uom) {
  return String(uom ?? '').trim() || 'Unit not recorded';
}

function addUomQty(map, uom, qty) {
  const key = uomKey(uom);
  const row = map.get(key) || { uom: uomLabel(uom), qty: 0 };
  row.qty = r2(row.qty + num(qty));
  map.set(key, row);
  return row;
}

function uomRows(map) {
  return [...(map?.values() || [])]
    .filter((row) => row.qty !== 0)
    .sort((a, b) => Math.abs(b.qty) - Math.abs(a.qty) || a.uom.localeCompare(b.uom));
}

function personName(contact) {
  return [contact?.firstName, contact?.middleName, contact?.lastName]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(' ');
}

function supplierName(contact) {
  if (!contact) return '';
  return String(contact.businessName || '').trim() || personName(contact);
}

function supplierCard(contact, supplierId) {
  const mobile = String(contact?.billingMobile || contact?.shippingMobile || contact?.billingAlternateContactNumber || '').trim();
  const email = String(contact?.billingEmail || contact?.shippingEmail || '').trim();
  return {
    supplierId: String(supplierId || ''),
    supplierName: supplierName(contact) || 'Supplier record unavailable',
    supplierCode: String(contact?.contactId || '').trim(),
    mobile,
    email,
  };
}

function addToSetMap(map, key, value) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(value);
}

/* ------------------------------------------------------------------ purchases */

async function loadPurchaseContext(ctx, events) {
  const codes = new Set();
  const itemIds = new Set();
  const loadSuppliersByKeys = async (keys) => {
    const clean = [...new Set((keys || []).map((k) => String(k || '').trim()).filter(Boolean))];
    if (!clean.length) return new Map();
    const oids = clean.filter(isOid).map(oidOf).filter(Boolean);
    const codes = clean.filter((k) => !isOid(k));
    const or = [];
    if (oids.length) or.push({ _id: { $in: oids } });
    if (codes.length) or.push({ contactId: { $in: codes } });
    if (!or.length) return new Map();
    const SELECT = 'contactId businessName firstName middleName lastName billingMobile billingEmail billingAlternateContactNumber shippingMobile shippingEmail';
    let list = await Supplier.find({ $or: or }).select(SELECT).lean();
    if (Supplier !== Contact) {
      const foundIds = new Set(list.map((s) => String(s._id)));
      const foundCodes = new Set(list.map((s) => String(s.contactId || '').trim()).filter(Boolean));
      const missingOids = oids.filter((id) => !foundIds.has(String(id)));
      const missingCodes = codes.filter((c) => !foundCodes.has(c));
      const missingOr = [];
      if (missingOids.length) missingOr.push({ _id: { $in: missingOids } });
      if (missingCodes.length) missingOr.push({ contactId: { $in: missingCodes } });
      if (missingOr.length) {
        const extra = await Contact.find({ $or: missingOr }).select(SELECT).lean();
        list = [...list, ...extra];
      }
    }
    const map = new Map();
    list.forEach((doc) => {
      map.set(String(doc._id), doc);
      const code = String(doc.contactId || '').trim();
      if (code && !map.has(code)) map.set(code, doc);
    });
    return map;
  };

  const labelSupplierKeys = new Set();

  events.forEach((event) => {
    const product = event.product;
    if (!product) return;
    const code = String(product.itemCode || '').trim();
    if (code) codes.add(code);
    if (isOid(product.itemId)) itemIds.add(String(product.itemId));
    const supKey = String(product.label?.supplierId || '').trim();
    if (supKey) labelSupplierKeys.add(supKey);
  });

  const empty = {
    itemIndex: new Map(),
    supplierById: new Map(),
    supplierPurchases: new Map(),
    lookupProduct: () => null,
    cardFor: (supplierId) => supplierCard(null, supplierId),
    supplierForGrc: () => '',
    canonicalSupId: (k) => String(k || '').trim(),
  };

  if (!codes.size && !itemIds.size) {
    if (labelSupplierKeys.size) {
      empty.supplierById = await loadSuppliersByKeys([...labelSupplierKeys]);
      empty.canonicalSupId = (k) => {
        const clean = String(k || '').trim();
        const doc = clean ? empty.supplierById.get(clean) : null;
        return doc?._id ? String(doc._id) : clean;
      };
      empty.cardFor = (supplierId) => supplierCard(empty.supplierById.get(String(supplierId || '').trim()), supplierId);
    }
    return empty;
  }

  const db = ctx.access.db;
  const businesses = (ctx.businessIds || []).map(String).filter(Boolean);
  const or = [];
  if (codes.size) or.push({ itemCode: { $in: [...codes] } });
  if (itemIds.size) {
    or.push({ itemId: { $in: [...itemIds].map(oidOf).filter(Boolean) } });
  }
  const match = {};
  if (businesses.length) match.businessId = { $in: businesses };
  if (or.length) match.$or = or;

  /* One aggregation for every product in the selection - never one query per
     product. The groups are purchase units by supplier and GRC, so the same
     barcode row can never be counted twice for one supplier. */
  const groups = await db.collection('barcodeLabel').aggregate([
    { $match: match },
    {
      $project: {
        itemCode: { $ifNull: ['$itemCode', ''] },
        itemId: { $ifNull: ['$itemId', null] },
        supplierId: { $ifNull: ['$supplierId', ''] },
        grcId: { $ifNull: ['$grcId', ''] },
        grcNo: { $ifNull: ['$grcNo', ''] },
        uom: { $ifNull: ['$uomType', ''] },
        purchasedAt: { $ifNull: ['$createdAt', null] },
        status: { $ifNull: ['$status', ''] },
        /* The quantity the row was RECEIVED with, not what is left of it.

           qty is the original received quantity and stays put when a unique
           row sells out; a part-sold BATCH row has qty reduced to what remains
           and records each take in sales[]. Adding the net of sales[] back on
           restores the received quantity for those rows. A SOLD row already
           holds its original qty (sellUnits does not rewrite it), so adding
           its sales there would double it - hence the status guard. */
        qtyValue: {
          $let: {
            vars: {
              q: {
                $convert: {
                  input: { $ifNull: ['$qty', ''] }, to: 'double', onError: 0, onNull: 0,
                },
              },
              qn: {
                $convert: {
                  input: { $ifNull: ['$qtyNum', 0] }, to: 'double', onError: 0, onNull: 0,
                },
              },
              soldNet: {
                $sum: {
                  $map: {
                    input: { $ifNull: ['$sales', []] },
                    as: 'sale',
                    in: {
                      $subtract: [
                        {
                          $convert: {
                            input: { $ifNull: ['$$sale.qty', 0] }, to: 'double', onError: 0, onNull: 0,
                          },
                        },
                        {
                          $convert: {
                            input: { $ifNull: ['$$sale.returnedQty', 0] }, to: 'double', onError: 0, onNull: 0,
                          },
                        },
                      ],
                    },
                  },
                },
              },
            },
            in: {
              $let: {
                vars: {
                  base: { $cond: [{ $gt: ['$$q', 0] }, '$$q', '$$qn'] },
                },
                in: {
                  $cond: [
                    { $eq: ['$status', 'SOLD'] },
                    '$$base',
                    { $add: ['$$base', '$$soldNet'] },
                  ],
                },
              },
            },
          },
        },
      },
    },
    {
      $group: {
        _id: {
          itemCode: '$itemCode',
          itemId: '$itemId',
          supplierId: '$supplierId',
          grcId: '$grcId',
          grcNo: '$grcNo',
          uom: '$uom',
        },
        qty: { $sum: '$qtyValue' },
        purchasedAt: { $max: '$purchasedAt' },
      },
    },
  ], { allowDiskUse: true }).toArray();

  const grcIds = [...new Set(groups.map((row) => String(row._id.grcId || '')).filter(isOid))];

  /* The GRC header is the purchase document and carries the supplier even on
     barcode rows written before supplierId existed on the row, so it is read
     before the supplier list is resolved. */
  const grcs = grcIds.length
    ? await Grc.find({ _id: { $in: grcIds.map(oidOf).filter(Boolean) } })
      .select('grcNumber grcDate vendorDocNo supplierId').lean()
    : [];
  const grcById = new Map(grcs.map((g) => [String(g._id), g]));
  /* A received barcode row names the supplier itself; older rows only name
     the GRC, whose header carries it. This map recovers that exact proof. */
  const grcSupplierById = new Map(
    grcs
      .filter((grc) => isOid(grc.supplierId))
      .map((grc) => [String(grc._id), String(grc.supplierId)])
  );
  const supplierForGrc = (grcId) => grcSupplierById.get(String(grcId || '')) || '';

  const allSupplierKeys = [...new Set([
    ...groups.map((row) => String(row._id.supplierId || '').trim()).filter(Boolean),
    ...grcs.map((grc) => String(grc.supplierId || '').trim()).filter(Boolean),
    ...labelSupplierKeys,
  ])];

  const supplierById = await loadSuppliersByKeys(allSupplierKeys);
  const canonicalSupId = (rawKey) => {
    const k = String(rawKey || '').trim();
    if (!k) return '';
    const doc = supplierById.get(k);
    if (doc?._id) return String(doc._id);
    return isOid(k) ? k : k;
  };
  const cardFor = (supplierId) => supplierCard(supplierById.get(String(supplierId || '').trim()), supplierId);

  const itemIndex = new Map();
  const supplierPurchases = new Map();
  const cache = new Map();

  const addIndex = (key, group) => addToSetMap(itemIndex, key, group);

  groups.forEach((row) => {
    const id = row._id;
    const grc = grcById.get(String(id.grcId || ''));
    const group = {
      itemCode: String(id.itemCode || '').trim(),
      itemId: String(id.itemId || ''),
      supplierId: canonicalSupId(id.supplierId) || canonicalSupId(grc?.supplierId),
      grcId: String(id.grcId || ''),
      grcNo: String(id.grcNo || grc?.grcNumber || '').trim(),
      grcDate: istDay(grc?.grcDate),
      uom: String(id.uom || '').trim(),
      qty: num(row.qty),
      purchasedAt: istDay(row.purchasedAt),
      vendorDocNo: String(grc?.vendorDocNo || '').trim(),
    };
    if (group.itemId) addIndex(`i:${group.itemId}`, group);
    if (group.itemCode) addIndex(`c:${group.itemCode.toUpperCase()}`, group);

    if (group.supplierId) {
      const purchase = supplierPurchases.get(group.supplierId) || {
        supplierId: group.supplierId,
        purchaseQtyByUom: new Map(),
        grcs: new Map(),
        lastPurchaseDate: '',
        firstPurchaseDate: '',
        itemCodes: new Set(),
      };
      addUomQty(purchase.purchaseQtyByUom, group.uom, group.qty);
      const date = group.grcDate || group.purchasedAt;
      if (date && (!purchase.lastPurchaseDate || date > purchase.lastPurchaseDate)) purchase.lastPurchaseDate = date;
      if (date && (!purchase.firstPurchaseDate || date < purchase.firstPurchaseDate)) purchase.firstPurchaseDate = date;
      if (group.itemCode) purchase.itemCodes.add(group.itemCode);
      const grcKey = group.grcId || group.grcNo || `${date}|${group.supplierId}`;
      const grcRow = purchase.grcs.get(grcKey) || {
        grcId: group.grcId, grcNo: group.grcNo, grcDate: group.grcDate,
        vendorDocNo: group.vendorDocNo, qtyByUom: new Map(),
      };
      addUomQty(grcRow.qtyByUom, group.uom, group.qty);
      purchase.grcs.set(grcKey, grcRow);
      supplierPurchases.set(group.supplierId, purchase);
    }
  });

  function buildItemSummary(groupsForItem) {
    const suppliers = new Map();
    groupsForItem.forEach((group) => {
      const identified = Boolean(group.supplierId);
      const sid = identified ? group.supplierId : UNKNOWN_SUPPLIER;
      const entry = suppliers.get(sid) || {
        ...(identified ? cardFor(group.supplierId) : {
          supplierId: '', supplierName: 'Supplier not recorded', supplierCode: '', mobile: '', email: '',
        }),
        identified,
        purchaseQtyByUom: new Map(),
        grcs: new Map(),
        lastPurchaseDate: '',
        firstPurchaseDate: '',
      };
      addUomQty(entry.purchaseQtyByUom, group.uom, group.qty);
      const date = group.grcDate || group.purchasedAt;
      if (date && (!entry.lastPurchaseDate || date > entry.lastPurchaseDate)) entry.lastPurchaseDate = date;
      if (date && (!entry.firstPurchaseDate || date < entry.firstPurchaseDate)) entry.firstPurchaseDate = date;
      const grcKey = group.grcId || group.grcNo || `${date}|${sid}`;
      const grcRow = entry.grcs.get(grcKey) || {
        grcId: group.grcId, grcNo: group.grcNo, grcDate: group.grcDate,
        vendorDocNo: group.vendorDocNo, qtyByUom: new Map(),
      };
      addUomQty(grcRow.qtyByUom, group.uom, group.qty);
      entry.grcs.set(grcKey, grcRow);
      suppliers.set(sid, entry);
    });

    const list = [...suppliers.values()].map((entry) => {
      const grcRefs = [...entry.grcs.values()]
        .map((grc) => ({
          grcId: grc.grcId,
          grcNo: grc.grcNo,
          grcDate: grc.grcDate,
          vendorDocNo: grc.vendorDocNo,
          qtyByUom: uomRows(grc.qtyByUom),
        }))
        .sort((a, b) => String(b.grcDate || '').localeCompare(String(a.grcDate || '')));
      return {
        supplierId: entry.supplierId,
        supplierName: entry.supplierName,
        supplierCode: entry.supplierCode,
        mobile: entry.mobile,
        email: entry.email,
        identified: entry.identified,
        purchaseQtyByUom: uomRows(entry.purchaseQtyByUom),
        lastPurchaseDate: entry.lastPurchaseDate,
        firstPurchaseDate: entry.firstPurchaseDate,
        grcCount: grcRefs.length,
        grcRefs: grcRefs.slice(0, HISTORY_LIMIT),
      };
    });

    list.sort((a, b) => {
      if (a.identified !== b.identified) return a.identified ? -1 : 1;
      const byDate = String(b.lastPurchaseDate || '').localeCompare(String(a.lastPurchaseDate || ''));
      if (byDate) return byDate;
      return a.supplierName.localeCompare(b.supplierName);
    });

    const latest = list.find((entry) => entry.identified && entry.lastPurchaseDate)
      || list.find((entry) => entry.identified)
      || null;
    list.forEach((entry) => { entry.isLatest = Boolean(latest && entry.supplierId === latest.supplierId); });

    return {
      suppliers: list,
      latestSupplier: latest,
      latestSupplierId: latest?.supplierId || '',
      latestPurchaseDate: latest?.lastPurchaseDate || '',
      identifiedSupplierIds: list.filter((entry) => entry.identified).map((entry) => entry.supplierId),
      /* True when at least one received row for the item names no supplier.
         The "single supplier" fallback cannot then claim the item belongs to
         the one supplier it does know. */
      unidentifiedPurchase: suppliers.has(UNKNOWN_SUPPLIER),
    };
  }

  function lookupProduct(product) {
    if (!product) return null;
    const code = String(product.itemCode || '').trim().toUpperCase();
    const itemId = String(product.itemId || '').trim();
    const cacheKey = `${product.key || ''}|${code}|${itemId}`;
    if (cache.has(cacheKey)) return cache.get(cacheKey);

    const groups = new Set();
    const byKey = itemIndex.get(String(product.key || ''));
    if (byKey) byKey.forEach((group) => groups.add(group));
    if (code) {
      const byCode = itemIndex.get(`c:${code}`);
      if (byCode) byCode.forEach((group) => groups.add(group));
    }
    if (itemId) {
      const byItemId = itemIndex.get(`i:${itemId}`);
      if (byItemId) byItemId.forEach((group) => groups.add(group));
    }
    const summary = groups.size ? buildItemSummary([...groups]) : null;
    cache.set(cacheKey, summary);
    return summary;
  }

  return { itemIndex, supplierById, supplierPurchases, lookupProduct, cardFor, supplierForGrc, canonicalSupId };
}

/* ------------------------------------------------------------------- products */

function productEventRow(event) {
  const product = event.product;
  if (!product?.key) return null;
  const uom = String(product.uom || '').trim();
  return {
    rowKey: `${product.key}|${uomKey(uom)}`,
    productKey: product.key,
    itemId: String(product.itemId || ''),
    itemCode: String(product.itemCode || '').trim(),
    name: String(product.itemName || product.name || product.itemCode || '').trim(),
    category: product.category || UNCATEGORISED,
    uom,
  };
}

function aggregateProductEvents(events) {
  const products = new Map();

  events.forEach((event) => {
    const base = productEventRow(event);
    if (!base) return;
    const units = num(event.units);
    if (!units) return;

    const row = products.get(base.rowKey) || {
      ...base,
      soldUnits: 0,
      returnedUnits: 0,
      revenue: 0,
      docIds: new Set(),
      salesHistory: new Map(),
      barcode: '',
      barcodeGenerated: '',
      barcodeAt: '',
      barcodeUnits: new Set(),
      supplierTotals: new Map(),
    };

    if (units > 0) row.soldUnits = r2(row.soldUnits + units);
    else row.returnedUnits = r2(row.returnedUnits + Math.abs(units));
    row.revenue = r2(row.revenue + num(event.revenue));

    if (!event.isReturn && units > 0) {
      if (event.docId) row.docIds.add(String(event.docId));
      const day = String(event.date || '');
      if (day && day >= row.barcodeAt) {
        const label = event.product?.label || null;
        const barcode = label ? encodedBarcodeValue(label) : String(event.product?.barcode || '').trim();
        if (barcode) {
          row.barcode = barcode;
          row.barcodeGenerated = label ? composedValueOf(label) : '';
          row.barcodeAt = day;
        }
      }
      const label = event.product?.label || null;
      const barcode = label ? encodedBarcodeValue(label) : String(event.product?.barcode || '').trim();
      if (barcode) row.barcodeUnits.add(barcode);

      const docKey = String(event.docId || event.docNo || day);
      const history = row.salesHistory.get(docKey) || {
        docNo: String(event.docNo || ''),
        date: day,
        source: String(event.source || ''),
        units: 0,
        revenue: 0,
        uom: base.uom,
      };
      history.units = r2(history.units + units);
      history.revenue = r2(history.revenue + num(event.revenue));
      if (day && day > history.date) history.date = day;
      row.salesHistory.set(docKey, history);
    }

    products.set(base.rowKey, row);
  });

  return products;
}

function resolveEventSupplier(event, context) {
  const label = event.product?.label || null;
  const labelSupplier = context.canonicalSupId
    ? context.canonicalSupId(label?.supplierId)
    : String(label?.supplierId || '').trim();
  if (labelSupplier && (isOid(labelSupplier) || context.supplierById?.has(labelSupplier))) {
    return { supplierId: labelSupplier, basis: 'sold barcode' };
  }
  /* The sold unit's purchase document is equally exact: a barcode row written
     before supplierId existed still points at its GRC, and the GRC header
     records who supplied it. */
  const rawGrcSupplier = label?.grcId ? context.supplierForGrc?.(label.grcId) : '';
  const grcSupplier = context.canonicalSupId ? context.canonicalSupId(rawGrcSupplier) : String(rawGrcSupplier || '').trim();
  if (grcSupplier && (isOid(grcSupplier) || context.supplierById?.has(grcSupplier))) {
    return { supplierId: grcSupplier, basis: 'sold barcode purchase document' };
  }
  const purchase = context.lookupProduct(event.product);
  const identified = purchase?.identifiedSupplierIds || [];
  if (identified.length === 1 && !purchase.unidentifiedPurchase) {
    return { supplierId: identified[0], basis: 'single purchase supplier' };
  }
  return { supplierId: '', basis: '' };
}

function attachSuppliers(products, events, context) {
  const supplierAgg = new Map();
  const unidentified = {
    revenue: 0,
    unitsByUom: new Map(),
    products: new Map(),
    docIds: new Set(),
    productKeys: new Set(),
  };

  /* A return line often carries only the item code, so it has no unit-level
     supplier proof. When every attributed SALE of that product in this
     selection went to exactly one supplier, the credit plainly belongs to
     that supplier; when the product's sales split across suppliers the return
     stays unidentified rather than being guessed. */
  const saleSuppliers = new Map();
  events.forEach((event) => {
    if (event.isReturn) return;
    const base = productEventRow(event);
    if (!base) return;
    const { supplierId } = resolveEventSupplier(event, context);
    if (!supplierId) return;
    const set = saleSuppliers.get(base.rowKey) || new Set();
    set.add(supplierId);
    saleSuppliers.set(base.rowKey, set);
  });

  const supplierRow = (supplierId) => {
    const card = context.cardFor(supplierId);
    return supplierAgg.get(supplierId) || {
      ...card,
      revenue: 0,
      unitsByUom: new Map(),
      products: new Map(),
      docIds: new Set(),
      productKeys: new Set(),
    };
  };

  events.forEach((event) => {
    const base = productEventRow(event);
    if (!base) return;
    const product = products.get(base.rowKey);
    if (!product) return;
    const units = num(event.units);
    const revenue = num(event.revenue);
    if (!units && !revenue) return;

    const resolved = resolveEventSupplier(event, context);
    let sid = resolved.supplierId;
    let basis = resolved.basis;
    if (!sid && event.isReturn) {
      const proof = saleSuppliers.get(base.rowKey);
      if (proof && proof.size === 1) {
        sid = [...proof][0];
        basis = 'return matched to the product\'s only supplier';
      }
    }
    const total = product.supplierTotals.get(sid) || {
      supplierId: sid,
      basis,
      revenue: 0,
      unitsByUom: new Map(),
      docIds: new Set(),
    };
    total.revenue = r2(total.revenue + revenue);
    addUomQty(total.unitsByUom, base.uom, units);
    if (!event.isReturn && units > 0 && event.docId) total.docIds.add(String(event.docId));
    product.supplierTotals.set(sid, total);

    if (sid) {
      const agg = supplierRow(sid);
      agg.revenue = r2(agg.revenue + revenue);
      addUomQty(agg.unitsByUom, base.uom, units);
      agg.productKeys.add(product.rowKey);
      if (!event.isReturn && units > 0 && event.docId) agg.docIds.add(String(event.docId));
      const p = agg.products.get(product.rowKey) || {
        key: product.rowKey,
        code: product.itemCode,
        name: product.name,
        uom: product.uom,
        revenue: 0,
        units: 0,
      };
      p.revenue = r2(p.revenue + revenue);
      p.units = r2(p.units + units);
      agg.products.set(product.rowKey, p);
      supplierAgg.set(sid, agg);
    } else {
      unidentified.revenue = r2(unidentified.revenue + revenue);
      addUomQty(unidentified.unitsByUom, base.uom, units);
      unidentified.productKeys.add(product.rowKey);
      if (!event.isReturn && units > 0 && event.docId) unidentified.docIds.add(String(event.docId));
      const p = unidentified.products.get(product.rowKey) || {
        key: product.rowKey,
        code: product.itemCode,
        name: product.name,
        uom: product.uom,
        revenue: 0,
        units: 0,
      };
      p.revenue = r2(p.revenue + revenue);
      p.units = r2(p.units + units);
      unidentified.products.set(product.rowKey, p);
    }
  });

  return { supplierAgg, unidentified };
}

function compareBy(sort, a, b) {
  const primary = (row) => (sort === 'quantity'
    ? row.units
    : sort === 'revenue'
      ? row.revenue
      : sort === 'frequency'
        ? row.transactions
        : row.velocity);
  const diff = num(primary(b)) - num(primary(a));
  if (diff) return diff;
  if (b.revenue !== a.revenue) return b.revenue - a.revenue;
  if (b.units !== a.units) return b.units - a.units;
  return String(a.name || '').localeCompare(String(b.name || ''));
}

function publicProductRow(row, context, days) {
  const units = r2(row.soldUnits - row.returnedUnits);
  const transactions = row.docIds.size;
  const purchase = context.lookupProduct({
    key: row.productKey, itemCode: row.itemCode, itemId: row.itemId,
  });
  const suppliers = [...row.supplierTotals.values()]
    .map((entry) => {
      const card = entry.supplierId ? context.cardFor(entry.supplierId) : {
        supplierId: '', supplierName: 'Supplier Not Identified', supplierCode: '', mobile: '', email: '',
      };
      return {
        ...card,
        basis: entry.basis,
        revenue: r2(entry.revenue),
        transactions: entry.docIds.size,
        unitsByUom: uomRows(entry.unitsByUom),
      };
    })
    .filter((entry) => entry.revenue !== 0 || entry.unitsByUom.length)
    .sort((a, b) => b.revenue - a.revenue);

  const latest = purchase?.latestSupplier || null;
  const latestSupplier = latest
    ? {
      supplierId: latest.supplierId,
      supplierName: latest.supplierName,
      supplierCode: latest.supplierCode,
      mobile: latest.mobile,
      email: latest.email,
      latestPurchaseDate: latest.lastPurchaseDate,
    }
    : null;
  const fallbackSupplier = suppliers.find((entry) => entry.supplierId) || null;
  const unidentifiedSale = suppliers.find((entry) => !entry.supplierId) || null;
  const supplierLabel = latestSupplier?.supplierName
    || (suppliers.length === 1 ? suppliers[0].supplierName : '')
    || (suppliers.length > 1 ? `${suppliers[0].supplierName} +${suppliers.length - 1}` : 'Supplier Not Identified');

  return {
    key: row.rowKey,
    productKey: row.productKey,
    code: row.itemCode || row.name,
    name: row.name || row.itemCode || 'Unidentified item',
    category: row.category || UNCATEGORISED,
    uom: row.uom,
    uomLabel: uomLabel(row.uom),
    units,
    soldUnits: r2(row.soldUnits),
    returnedUnits: r2(row.returnedUnits),
    revenue: r2(row.revenue),
    transactions,
    velocity: r2(units / days),
    frequency: r2(transactions / days),
    lastSoldAt: row.soldUnits > 0 ? [...row.salesHistory.values()]
      .map((entry) => entry.date)
      .sort()
      .pop() || '' : '',
    barcode: row.barcode,
    barcodeGenerated: row.barcodeGenerated,
    barcodeUnitCount: row.barcodeUnits.size,
    supplierName: supplierLabel,
    supplierNotIdentified: !latestSupplier && !fallbackSupplier,
    salesUnidentified: Boolean(unidentifiedSale),
    latestSupplier,
    suppliers,
    supplierHistory: purchase?.suppliers || [],
    purchase: purchase ? {
      latestSupplierId: purchase.latestSupplierId,
      latestPurchaseDate: purchase.latestPurchaseDate,
      suppliers: purchase.suppliers.map((entry) => ({
        supplierId: entry.supplierId,
        supplierName: entry.supplierName,
        lastPurchaseDate: entry.lastPurchaseDate,
        purchaseQtyByUom: entry.purchaseQtyByUom,
        grcCount: entry.grcCount,
        isLatest: entry.isLatest,
        identified: entry.identified,
      })),
    } : null,
    salesHistory: [...row.salesHistory.values()]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .slice(0, HISTORY_LIMIT)
      .map((entry) => ({ ...entry, units: r2(entry.units), revenue: r2(entry.revenue) })),
    days,
  };
}

function publicSupplierRow(agg, context, totalRevenue, modifier = {}) {
  const purchase = context.supplierPurchases.get(agg.supplierId) || null;
  const grcRefs = purchase
    ? [...purchase.grcs.values()]
      .map((grc) => ({
        grcId: grc.grcId,
        grcNo: grc.grcNo,
        grcDate: grc.grcDate,
        vendorDocNo: grc.vendorDocNo,
        qtyByUom: uomRows(grc.qtyByUom),
      }))
      .sort((a, b) => String(b.grcDate || '').localeCompare(String(a.grcDate || '')))
    : [];
  const products = [...agg.products.values()]
    .filter((row) => row.revenue !== 0 || row.units !== 0)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, HISTORY_LIMIT);

  return {
    supplierId: agg.supplierId || '',
    supplierName: agg.supplierName || 'Supplier record unavailable',
    supplierCode: agg.supplierCode || '',
    mobile: agg.mobile || '',
    email: agg.email || '',
    revenue: r2(agg.revenue),
    share: totalRevenue > 0 ? r2((agg.revenue / totalRevenue) * 100) : 0,
    unitsByUom: uomRows(agg.unitsByUom),
    productCount: agg.productKeys.size,
    transactions: agg.docIds.size,
    products,
    productCodes: products.map((row) => row.code).filter(Boolean),
    lastPurchaseDate: purchase?.lastPurchaseDate || '',
    purchaseQtyByUom: purchase ? uomRows(purchase.purchaseQtyByUom) : [],
    grcCount: grcRefs.length,
    grcRefs: grcRefs.slice(0, HISTORY_LIMIT),
    latestForProducts: modifier.latestForProducts || [],
    isUnidentified: Boolean(modifier.isUnidentified),
    reason: modifier.reason || '',
  };
}

export async function buildProductSalesAnalytics(ctx, period) {
  const channel = String(ctx?.filters?.channel || 'all');
  const allEvents = Array.isArray(period?.saleEvents) ? period.saleEvents : [];
  /* The channel filter narrows this panel exactly as it narrows the existing
     category and product tables; "all" is the merged ERP + storefront set. */
  const events = channel === 'all'
    ? allEvents
    : allEvents.filter((event) => event.channel === channel);
  const days = Math.max(1, num(ctx?.range?.days) || 1);
  const products = aggregateProductEvents(events);

  if (!products.size) {
    return {
      fastestSelling: {
        days,
        rows: [],
        productCount: 0,
        candidateLimit: CANDIDATE_LIMIT,
        sortOptions: [
          { key: 'velocity', label: 'Fastest Selling' },
          { key: 'quantity', label: 'Highest Quantity Sold' },
          { key: 'revenue', label: 'Highest Revenue' },
          { key: 'frequency', label: 'Most Frequently Sold' },
        ],
        basis: 'Net units sold per day after returns. Pieces and metres are separate rows and are never added together.',
      },
      topSuppliers: {
        days,
        rows: [],
        supplierCount: 0,
        totalRevenue: 0,
        attributedRevenue: 0,
        unidentifiedRevenue: 0,
        attributedShare: 0,
        basis: 'Supplier attribution needs a sold barcode or an unambiguous purchase history.',
      },
    };
  }

  const context = await loadPurchaseContext(ctx, events);
  const { supplierAgg, unidentified } = attachSuppliers(products, events, context);

  const allProducts = [...products.values()]
    .map((row) => ({
      ...row,
      units: r2(row.soldUnits - row.returnedUnits),
      transactions: row.docIds.size,
      velocity: r2((row.soldUnits - row.returnedUnits) / days),
      frequency: r2(row.docIds.size / days),
    }))
    .filter((row) => row.units > 0 && row.transactions > 0);

  const candidates = new Set();
  ['velocity', 'units', 'revenue', 'frequency'].forEach((sort) => {
    [...allProducts]
      .sort((a, b) => compareBy(sort, a, b))
      .slice(0, CANDIDATE_LIMIT)
      .forEach((row) => candidates.add(row.rowKey));
  });

  const rows = allProducts
    .filter((row) => candidates.has(row.rowKey))
    .map((row) => publicProductRow(row, context, days))
    .sort((a, b) => compareBy('velocity', a, b));

  const totalProductRevenue = r2([...products.values()].reduce((sum, row) => sum + num(row.revenue), 0));
  const latestBySupplier = new Map();
  rows.forEach((row) => {
    const sid = row.latestSupplier?.supplierId;
    if (!sid) return;
    if (!latestBySupplier.has(sid)) latestBySupplier.set(sid, []);
    latestBySupplier.get(sid).push(row.code);
  });

  const supplierRows = [...supplierAgg.values()]
    .map((agg) => publicSupplierRow(agg, context, totalProductRevenue, {
      latestForProducts: latestBySupplier.get(agg.supplierId) || [],
    }))
    .filter((row) => row.revenue !== 0 || row.unitsByUom.length)
    .sort((a, b) => b.revenue - a.revenue);

  /* Attribution totals cover EVERY identified supplier, not just the ten the
     panel prints; otherwise "attributed" would silently shrink when a business
     has more than ten. */
  const attributedRevenue = r2(supplierRows.reduce((sum, row) => sum + row.revenue, 0));
  const identifiedSupplierCount = supplierRows.length;
  const supplierOutput = supplierRows.slice(0, SUPPLIER_LIMIT);

  const unidentifiedRow = publicSupplierRow({
    supplierId: '',
    supplierName: 'Supplier Not Identified',
    supplierCode: '', mobile: '', email: '',
    revenue: unidentified.revenue,
    unitsByUom: unidentified.unitsByUom,
    products: unidentified.products,
    docIds: unidentified.docIds,
    productKeys: unidentified.productKeys,
  }, context, totalProductRevenue, {
    isUnidentified: true,
    reason: 'No sold barcode carries a supplier, and the item\'s purchase history does not identify exactly one supplier.',
  });
  const hasUnidentified = unidentifiedRow.revenue !== 0 || unidentifiedRow.unitsByUom.length > 0;
  if (hasUnidentified) supplierOutput.push(unidentifiedRow);

  return {
    fastestSelling: {
      days,
      rows,
      productCount: allProducts.length,
      candidateLimit: CANDIDATE_LIMIT,
      basis: 'Net units sold per day after returns. Pieces and metres are separate rows and are never added together.',
      sortOptions: [
        { key: 'velocity', label: 'Fastest Selling' },
        { key: 'quantity', label: 'Highest Quantity Sold' },
        { key: 'revenue', label: 'Highest Revenue' },
        { key: 'frequency', label: 'Most Frequently Sold' },
      ],
    },
    topSuppliers: {
      days,
      rows: supplierOutput,
      supplierCount: identifiedSupplierCount,
      totalRevenue: totalProductRevenue,
      attributedRevenue,
      unidentifiedRevenue: r2(unidentified.revenue),
      attributedShare: totalProductRevenue > 0 ? r2((attributedRevenue / totalProductRevenue) * 100) : 0,
      basis: 'Ranked by net product sales attributed to each supplier. A sale is attributed only through the sold barcode or a single-supplier purchase history.',
    },
  };
}

// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import CompanyLocation from '@/models/CompanyLocation';
// import Item from '@/models/Item';
// import SalesInvoice from '@/models/SalesInvoice';
// import SalesReturn from '@/models/SalesReturn';
// import PosInvoice from '@/models/PosInvoice';
// import PosReturn from '@/models/PosReturn';
// import ProductGroup from '@/models/ProductGroup';
// import {
//   json, r2, requireReportScope, scopeFilter, dateRange, docValue, docQty,
//   linesOf, lineItemCode, lineItemName, lineQty, lineNet,
// } from '@/lib/reports';

// /* /api/reports/sales-analysis - read-only.

//    Three tables on one screen: performance by location, then the top five
//    product groups and the top five items by net sales.

//    Everything is net of returns, and the basket averages are derived from bill
//    count, so a location that sold the same value across fewer bills reads as
//    the stronger one.

//    ---------------------------------------------------------------------------
//    THIS WILL RETURN NO ROWS TODAY, and that is a data-capture gap rather than a
//    fault here. The Sell screens go through TransactionFormView's `scan` card,
//    which stores only an item code and name on each line - no quantity, rate or
//    tax - and the POS till never posts at all. So there is nothing to total.

//    The aggregation below is written against the shape a line SHOULD have, and
//    reads both the proper field names and the display-label keys the generic
//    screens currently write, so it fills in the moment either is populated.
//    --------------------------------------------------------------------------- */

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const sp = new URL(req.url).searchParams;
//   await dbConnect();

//   const scope = await requireReportScope(session, sp, { allowAllLocations: true });
//   if (!scope.ok) return scope.response;

//   const denied = await screenDenial({
//     session,
//     screen: SCREENS.SALES_ANALYSIS,
//     action: PERM.READ,
//     businessId: scope.businessId,
//     label: 'sales analysis',
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   if (!sp.get('fromDate') || !sp.get('toDate')) {
//     return json({ error: 'From Date and End Date are required.' }, 422);
//   }
//   if (new Date(sp.get('fromDate')) > new Date(sp.get('toDate'))) {
//     return json({ error: 'From Date cannot be after End Date.' }, 422);
//   }

//   const base = scopeFilter(scope);
//   const customerId = String(sp.get('customerId') || '').trim();
//   const channel = String(sp.get('channel') || '').trim().toLowerCase();
//   const groupPick = String(sp.get('groupId') || '').trim();
//   const subGroupPick = String(sp.get('subGroupId') || '').trim();
//   const itemPicks = String(sp.get('itemId') || '').split(',').map((v) => v.trim()).filter(isValidObjectId);

//   if (customerId && isValidObjectId(customerId)) base.customerId = customerId;

//   let allowedItemCodes = null;
//   if (groupPick || subGroupPick || itemPicks.length) {
//     const { itemCodePatternsForFilters } = await import('@/lib/stockPosition');
//     const resolved = await itemCodePatternsForFilters({
//       businessId: scope.businessId,
//       groupIds: groupPick && isValidObjectId(groupPick) ? [groupPick] : [],
//       subGroupIds: subGroupPick && isValidObjectId(subGroupPick) ? [subGroupPick] : [],
//       itemIds: itemPicks,
//     });
//     allowedItemCodes = resolved.empty ? [] : (resolved.patterns || []);
//   }

//   const wantB2b = !channel || channel === 'b2b';
//   const wantPos = !channel || channel === 'pos';
//   const [invoices, salesReturns, pos, posReturns] = await Promise.all([
//     wantB2b ? SalesInvoice.find({ ...base, ...dateRange(sp, 'createdAt') }).lean() : Promise.resolve([]),
//     wantB2b ? SalesReturn.find({ ...base, ...dateRange(sp, 'returnDate') }).lean() : Promise.resolve([]),
//     wantPos ? PosInvoice.find({ ...base, ...dateRange(sp, 'date') }).lean() : Promise.resolve([]),
//     wantPos ? PosReturn.find({ ...base, ...dateRange(sp, 'date') }).lean() : Promise.resolve([]),
//   ]);
//   const sales = [...invoices, ...pos];
//   const returns = [...salesReturns, ...posReturns];
//   const lineAllowed = (l) => {
//     if (allowedItemCodes === null) return true;
//     if (!allowedItemCodes.length) return false;
//     const code = lineItemCode(l).trim();
//     return allowedItemCodes.some((rx) => rx.test(code));
//   };

//   /* one accumulator shape for all three tables */
//   const touch = (map, key) => {
//     if (!map.has(key)) {
//       map.set(key, {
//         key, name: '', salesValue: 0, returnValue: 0,
//         saleQty: 0, returnQty: 0, billCount: 0,
//       });
//     }
//     return map.get(key);
//   };

//   const finish = (r, label) => {
//     const netSales = r2(r.salesValue - r.returnValue);
//     const netQty = r2(r.saleQty - r.returnQty);
//     return {
//       _id: r.key || '(unassigned)',
//       label,
//       salesValue: r2(r.salesValue),
//       returnValue: r2(r.returnValue),
//       netSales,
//       saleQty: r2(r.saleQty),
//       returnQty: r2(r.returnQty),
//       netQty,
//       billCount: r.billCount,
//       /* a bill count of zero must not divide */
//       avgBasketQty: r.billCount ? r2(netQty / r.billCount) : 0,
//       avgBasketValue: r.billCount ? r2(netSales / r.billCount) : 0,
//     };
//   };

//   /* ------------------------------------------------- location wise ------ */
//   const byLocation = new Map();

//   sales.forEach((d) => {
//     const keptLines = allowedItemCodes ? linesOf(d).filter(lineAllowed) : null;
//     if (allowedItemCodes && !keptLines.length) return;
//     const row = touch(byLocation, String(d.locationId || ''));
//     row.salesValue += allowedItemCodes
//       ? keptLines.reduce((a, l) => a + lineNet(l), 0)
//       : docValue(d);
//     row.saleQty += allowedItemCodes
//       ? keptLines.reduce((a, l) => a + lineQty(l), 0)
//       : docQty(d);
//     row.billCount += 1;
//   });
//   returns.forEach((d) => {
//     const keptLines = allowedItemCodes ? linesOf(d).filter(lineAllowed) : null;
//     if (allowedItemCodes && !keptLines.length) return;
//     const row = touch(byLocation, String(d.locationId || ''));
//     row.returnValue += allowedItemCodes
//       ? keptLines.reduce((a, l) => a + lineNet(l), 0)
//       : docValue(d);
//     row.returnQty += allowedItemCodes
//       ? keptLines.reduce((a, l) => a + lineQty(l), 0)
//       : docQty(d);
//   });

//   const locIds = [...byLocation.keys()].filter((id) => id && isValidObjectId(id));
//   const locs = locIds.length
//     ? await CompanyLocation.find({ _id: { $in: locIds } }).select('name').lean()
//     : [];
//   const locName = new Map(locs.map((l) => [String(l._id), l.name || '']));

//   const locationRows = [...byLocation.values()]
//     .map((r) => finish(r, locName.get(r.key) || '(unassigned)'))
//     .sort((a, b) => b.netSales - a.netSales);

//   /* ------------------------------------- item wise, then group wise ----- */
//   const byItem = new Map();
//   const addLines = (docs, isSale) => docs.forEach((d) => {
//     linesOf(d).forEach((l) => {
//       if (!lineAllowed(l)) return;
//       const code = lineItemCode(l);
//       if (!code) return;
//       const row = touch(byItem, code);
//       if (!row.name) row.name = lineItemName(l);
//       if (isSale) {
//         row.salesValue += lineNet(l);
//         row.saleQty += lineQty(l);
//         row.billCount += 1;
//       } else {
//         row.returnValue += lineNet(l);
//         row.returnQty += lineQty(l);
//       }
//     });
//   });
//   addLines(sales, true);
//   addLines(returns, false);

//   const codes = [...byItem.keys()];
//   const items = codes.length
//     ? await Item.find({
//       itemCode: { $in: codes },
//       ...(scope.businessId ? { businessId: scope.businessId } : {}),
//     }).select('itemCode name subGroupId').lean()
//     : [];
//   const itemByCode = new Map(items.map((i) => [String(i.itemCode), i]));

//   const groupIds = [...new Set(items.map((i) => i.subGroupId).filter(Boolean).map(String))];
//   const groups = groupIds.length
//     ? await ProductGroup.find({ _id: { $in: groupIds } }).select('name').lean()
//     : [];
//   const groupName = new Map(groups.map((g) => [String(g._id), g.name || '']));

//   const itemRows = [...byItem.values()]
//     .map((r) => finish(r, r.name || itemByCode.get(r.key)?.name || r.key))
//     .sort((a, b) => b.netSales - a.netSales)
//     .slice(0, 5);

//   /* groups roll up from the item accumulator - one pass, no second query */
//   const byGroup = new Map();
//   byItem.forEach((r, code) => {
//     const item = itemByCode.get(code);
//     const label = (item && groupName.get(String(item.subGroupId))) || '(ungrouped)';
//     const row = touch(byGroup, label);
//     row.salesValue += r.salesValue;
//     row.returnValue += r.returnValue;
//     row.saleQty += r.saleQty;
//     row.returnQty += r.returnQty;
//     row.billCount += r.billCount;
//   });

//   const groupRows = [...byGroup.values()]
//     .map((r) => finish(r, r.key))
//     .sort((a, b) => b.netSales - a.netSales)
//     .slice(0, 5);

//   return json({
//     tiles: {},
//     sections: [
//       { rows: locationRows, count: locationRows.length, totals: {} },
//       { rows: groupRows, count: groupRows.length, totals: {} },
//       { rows: itemRows, count: itemRows.length, totals: {} },
//     ],
//     total: locationRows.length,
//     pages: 1,
//     page: 1,
//   });
// }


//

import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import CompanyLocation from '@/models/CompanyLocation';
import Item from '@/models/Item';
import SalesInvoice from '@/models/SalesInvoice';
import SalesReturn from '@/models/SalesReturn';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import ProductGroup from '@/models/ProductGroup';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { barcodeFilter } from '@/lib/inventory';
import { barcodeKey } from '@/lib/barcodeValue';
import {
  json, r2, requireReportScope, scopeFilter, dateRange, docValue, docQty,
  linesOf, lineItemCode, lineItemName, lineQty, lineNet,
} from '@/lib/reports';

/* /api/reports/sales-analysis - read-only.

   Three tables on one screen: performance by location, then the top five
   product groups and the top five items by net sales.

   Everything is net of returns, and the basket averages are derived from bill
   count, so a location that sold the same value across fewer bills reads as
   the stronger one.
   */

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await requireReportScope(session, sp, { allowAllLocations: true });
  if (!scope.ok) return scope.response;

  const denied = await screenDenial({
    session,
    screen: SCREENS.SALES_ANALYSIS,
    action: PERM.READ,
    businessId: scope.businessId,
    label: 'sales analysis',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (!sp.get('fromDate') || !sp.get('toDate')) {
    return json({ error: 'From Date and End Date are required.' }, 422);
  }

  const base = scopeFilter(scope);
  const [invoices, salesReturns, pos, posReturns] = await Promise.all([
    SalesInvoice.find({ ...base, ...dateRange(sp, 'createdAt') }).lean(),
    SalesReturn.find({ ...base, ...dateRange(sp, 'returnDate') }).lean(),
    PosInvoice.find({ ...base, ...dateRange(sp, 'date') }).lean(),
    PosReturn.find({ ...base, ...dateRange(sp, 'date') }).lean(),
  ]);
  const sales = [...invoices, ...pos];
  const returns = [...salesReturns, ...posReturns];

  /* one accumulator shape for all three tables */
  const touch = (map, key) => {
    if (!map.has(key)) {
      map.set(key, {
        key, name: '', salesValue: 0, returnValue: 0,
        saleQty: 0, returnQty: 0, billIds: new Set(),
      });
    }
    return map.get(key);
  };

  const billIdentity = (document) => {
    const invoiceNumber = String(document.invoiceNo || document.salesInvoiceNo || '').trim();
    return invoiceNumber
      ? `invoice:${String(document.businessId || '')}:${String(document.locationId || '')}:${String(document.finYear || '')}:${invoiceNumber}`
      : `document:${String(document._id)}`;
  };

  const finish = (r, label) => {
    const netSales = r2(r.salesValue - r.returnValue);
    const netQty = r2(r.saleQty - r.returnQty);
    const billCount = r.billIds.size;
    return {
      _id: r.key || '(unassigned)',
      label,
      salesValue: r2(r.salesValue),
      returnValue: r2(r.returnValue),
      netSales,
      saleQty: r2(r.saleQty),
      returnQty: r2(r.returnQty),
      netQty,
      billCount,
      /* a bill count of zero must not divide */
      avgBasketQty: billCount ? r2(netQty / billCount) : 0,
      avgBasketValue: billCount ? r2(netSales / billCount) : 0,
    };
  };

  /* ------------------------------------------------- location wise ------ */
  const byLocation = new Map();

  sales.forEach((d) => {
    const row = touch(byLocation, String(d.locationId || ''));
    row.salesValue += docValue(d);
    row.saleQty += docQty(d);
    row.billIds.add(billIdentity(d));
  });
  returns.forEach((d) => {
    const row = touch(byLocation, String(d.locationId || ''));
    row.returnValue += docValue(d);
    row.returnQty += docQty(d);
  });

  const locIds = [...byLocation.keys()].filter((id) => id && isValidObjectId(id));
  const locs = locIds.length
    ? await CompanyLocation.find({ _id: { $in: locIds } }).select('name').lean()
    : [];
  const locName = new Map(locs.map((l) => [String(l._id), l.name || '']));

  const locationRows = [...byLocation.values()]
    .map((r) => finish(r, locName.get(r.key) || '(unassigned)'))
    .sort((a, b) => b.netSales - a.netSales);

  /* ------------------------------------- item wise, then group wise ----- */
  const byItem = new Map();
  const lineEntries = [];
  const addLines = (docs, isSale) => docs.forEach((d) => {
    linesOf(d).forEach((l) => {
      const code = lineItemCode(l);
      if (!code) return;
      const itemIds = [l?.itemId, l?.originalItemId]
        .map((id) => String(id || '').trim())
        .filter((id) => isValidObjectId(id));
      const barcodeCodes = [
        l?.barcodeNo, l?.['Barcode No'], l?.barcode, l?.Barcode,
        l?.barcodeGenerated, l?.['Barcode Generated'], code,
      ].map((value) => String(value ?? '').trim()).filter(Boolean);
      lineEntries.push({ doc: d, line: l, isSale, code, itemIds, barcodeCodes });
    });
  });
  addLines(sales, true);
  addLines(returns, false);

  const lineItemIds = [...new Set(lineEntries.flatMap((entry) => entry.itemIds))];
  const barcodeCodes = [...new Set(lineEntries.flatMap((entry) => entry.barcodeCodes))];
  const barcodeClauses = [];
  if (lineItemIds.length) barcodeClauses.push({ _id: { $in: lineItemIds } });
  const reportLocationIds = [...new Set(
    [...sales, ...returns].map((doc) => String(doc.locationId || '')).filter(Boolean)
  )];
  const reportBusinessIds = [...new Set(
    [...sales, ...returns].map((doc) => String(doc.businessId || '')).filter(Boolean)
  )];
  const barcodeScope = [];
  if (reportLocationIds.length) {
    barcodeScope.push(
      { currentLocationId: { $in: reportLocationIds } },
      { locationId: { $in: reportLocationIds } }
    );
  }
  if (reportBusinessIds.length) {
    barcodeScope.push(
      { businessId: { $in: reportBusinessIds } },
      { companyId: { $in: reportBusinessIds } }
    );
  }
  if (barcodeCodes.length && barcodeScope.length) {
    barcodeClauses.push({
      $and: [barcodeFilter(barcodeCodes), { $or: barcodeScope }],
    });
  }
  const barcodes = barcodeClauses.length
    ? await BarcodeLabel.find({ $or: barcodeClauses })
      .select('_id itemId barcodeNo barcodeGenerated oldBarcode businessId companyId locationId currentLocationId')
      .lean()
    : [];
  const barcodeById = new Map(barcodes.map((barcode) => [String(barcode._id), barcode]));
  const barcodesByCode = new Map();
  barcodes.forEach((barcode) => {
    [barcode.barcodeNo, barcode.barcodeGenerated, barcode.oldBarcode].forEach((value) => {
      const key = barcodeKey(value);
      if (!key) return;
      if (!barcodesByCode.has(key)) barcodesByCode.set(key, []);
      barcodesByCode.get(key).push(barcode);
    });
  });

  const referencedItemIds = [...new Set([
    ...lineItemIds,
    ...barcodes.map((barcode) => String(barcode.itemId || '')).filter((id) => isValidObjectId(id)),
  ])];
  const referencedItems = referencedItemIds.length
    ? await Item.find({ _id: { $in: referencedItemIds } })
      .select('itemCode name subGroupId businessId').lean()
    : [];
  const codes = [...new Set(lineEntries.map((entry) => entry.code))];
  const codeItems = codes.length
    ? await Item.find({
      itemCode: { $in: codes },
      ...(scope.businessId ? { businessId: scope.businessId } : {}),
    }).select('itemCode name subGroupId businessId').lean()
    : [];
  const itemById = new Map(
    [...referencedItems, ...codeItems].map((item) => [String(item._id), item])
  );
  const itemsByCode = new Map();
  codeItems.forEach((item) => {
    const itemCode = String(item.itemCode);
    if (!itemsByCode.has(itemCode)) itemsByCode.set(itemCode, []);
    itemsByCode.get(itemCode).push(item);
  });

  const itemForLine = (entry) => {
    for (const id of entry.itemIds) {
      if (itemById.has(id)) return itemById.get(id);
      const barcode = barcodeById.get(id);
      const item = barcode?.itemId ? itemById.get(String(barcode.itemId)) : null;
      if (item) return item;
    }

    const matchingBarcodeIds = new Set();
    entry.barcodeCodes.forEach((code) => {
      (barcodesByCode.get(barcodeKey(code)) || [])
        .forEach((barcode) => matchingBarcodeIds.add(String(barcode._id)));
    });
    const matchingBarcodes = [...matchingBarcodeIds]
      .map((id) => barcodeById.get(id))
      .filter(Boolean);
    const locationId = String(entry.doc.locationId || '');
    const currentLocationMatches = matchingBarcodes.filter(
      (barcode) => String(barcode.currentLocationId || '') === locationId
    );
    const originLocationMatches = matchingBarcodes.filter(
      (barcode) => String(barcode.locationId || '') === locationId
    );
    const businessId = String(entry.doc.businessId || '');
    const businessMatches = matchingBarcodes.filter(
      (barcode) => [barcode.companyId, barcode.businessId]
        .some((id) => String(id || '') === businessId)
    );
    const preferredBarcodes = currentLocationMatches.length
      ? currentLocationMatches
      : originLocationMatches.length
        ? originLocationMatches
        : businessMatches;
    const barcodeItemIds = [...new Set(
      preferredBarcodes.map((barcode) => String(barcode.itemId || '')).filter(Boolean)
    )];
    if (barcodeItemIds.length === 1 && itemById.has(barcodeItemIds[0])) {
      return itemById.get(barcodeItemIds[0]);
    }

    const codeMatches = itemsByCode.get(entry.code) || [];
    const sameBusinessMatches = codeMatches.filter(
      (item) => String(item.businessId || '') === businessId
    );
    const preferredItems = sameBusinessMatches.length ? sameBusinessMatches : codeMatches;
    const uniqueItemIds = [...new Set(preferredItems.map((item) => String(item._id)))];
    return uniqueItemIds.length === 1 ? preferredItems[0] : null;
  };

  lineEntries.forEach((entry) => {
    const item = itemForLine(entry);
    const key = item ? `item:${String(item._id)}` : `code:${entry.code}`;
    const row = touch(byItem, key);
    if (!row.name) row.name = lineItemName(entry.line) || item?.name || item?.itemCode || entry.code;
    row.item = item;
    row.code = entry.code;
    if (entry.isSale) {
      row.salesValue += lineNet(entry.line);
      row.saleQty += lineQty(entry.line);
      row.billIds.add(billIdentity(entry.doc));
    } else {
      row.returnValue += lineNet(entry.line);
      row.returnQty += lineQty(entry.line);
    }
  });

  const groupIds = [...new Set(
    [...byItem.values()].map((row) => row.item?.subGroupId).filter(Boolean).map(String)
  )];
  const groups = groupIds.length
    ? await ProductGroup.find({ _id: { $in: groupIds } }).select('name').lean()
    : [];
  const groupName = new Map(groups.map((g) => [String(g._id), g.name || '']));

  const itemRows = [...byItem.values()]
    .map((r) => ({
      ...finish(r, r.name || r.item?.name || r.item?.itemCode || r.code),
      _id: r.item ? String(r.item._id) : r.code,
    }))
    .sort((a, b) => b.netSales - a.netSales)
    .slice(0, 5);

  /* groups roll up from the item accumulator - one pass, no second query */
  const byGroup = new Map();
  byItem.forEach((r) => {
    const label = (r.item && groupName.get(String(r.item.subGroupId))) || '(ungrouped)';
    const row = touch(byGroup, label);
    row.salesValue += r.salesValue;
    row.returnValue += r.returnValue;
    row.saleQty += r.saleQty;
    row.returnQty += r.returnQty;
    r.billIds.forEach((id) => row.billIds.add(id));
  });

  const groupRows = [...byGroup.values()]
    .map((r) => finish(r, r.key))
    .sort((a, b) => b.netSales - a.netSales)
    .slice(0, 5);

  return json({
    tiles: {},
    sections: [
      { rows: locationRows, count: locationRows.length, totals: {} },
      { rows: groupRows, count: groupRows.length, totals: {} },
      { rows: itemRows, count: itemRows.length, totals: {} },
    ],
    total: locationRows.length,
    pages: 1,
    page: 1,
  });
}

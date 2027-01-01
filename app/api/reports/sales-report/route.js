// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import { Supplier } from '@/lib/contacts';
// import CompanyLocation from '@/models/CompanyLocation';
// import { BarcodeLabel } from '@/lib/barcodeLabel';
// import {
//   json, r2, requireReportScope, pageOf, paged, salesDocuments, costByItemCode,
//   linesOf, lineItemCode, lineItemName, lineQty, lineNet, lineTax,
// } from '@/lib/reports';

// /* /api/reports/sales-report - read-only.

//    Sales performance with cost and profit, one row per supplier (or per item,
//    depending on Report Type).

//    WHERE COST COMES FROM: a sales line carries no cost, so it is resolved from
//    what the goods were received at - BarcodeLabel.finalNet, falling back to
//    purRate. That is the only record of a purchase rate per item in this
//    project. The same rows carry supplierId, which is also the only link from a
//    sold item back to the vendor it came from, so the supplier grouping is
//    derived the same way.

//    ---------------------------------------------------------------------------
//    THIS WILL RETURN NO ROWS TODAY. The Sell screens store only an item code and
//    name per line - no quantity, rate or tax - and the POS till never posts, so
//    there is nothing to price, cost or total. Every figure below is computed
//    properly against the shape a line should have, and reads both the proper
//    field names and the display-label keys the generic screens currently write,
//    so the report fills in the moment the capture gap is closed.
//    --------------------------------------------------------------------------- */

// const text = (value) => String(value ?? '').trim();
// const barcodeKey = (value) => text(value).toLowerCase();

// function qtyOf(line) {
//   return lineQty(line) || num(line.quantity ?? line.Quantity);
// }

// function amountOf(line, qty) {
//   const netKeys = ['netAmount', 'Net Amount', 'beforeTax', 'Before Tax'];
//   const hasNetAmount = netKeys.some((key) => (
//     line?.[key] !== undefined && line[key] !== null && line[key] !== ''
//   ));
//   if (hasNetAmount) return lineNet(line);
//   return num(line.rate ?? line.rsp ?? line.price ?? line.Rate) * qty;
// }

// function taxOf(line) {
//   return lineTax(line)
//     || num(line.taxAmount ?? line['Tax Amount'] ?? line.gstAmount ?? line['GST Amount']);
// }

// function barcodeOf(line) {
//   return text(line.barcodeNo ?? line.barcode ?? line.barcodeGenerated ?? line['Barcode No']);
// }

// function rateOf(barcode) {
//   return num(barcode?.finalNet) || num(barcode?.purRate);
// }



// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const sp = new URL(req.url).searchParams;
//   await dbConnect();

//   const scope = await requireReportScope(session, sp);
//   if (!scope.ok) return scope.response;
//   if (!scope.businessId) {
//     return json({ error: 'Select a business to run this report.' }, 422);
//   }
//   const denied = await screenDenial({
//     session,
//     screen: SCREENS.SALES_REPORT,
//     action: PERM.READ,
//     businessId: scope.businessId,
//     label: 'the sales report',
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);
//   if (!sp.get('fromDate') || !sp.get('toDate')) {
//     return json({ error: 'Date From and Date To are required.' }, 422);
//   }
//   if (new Date(sp.get('fromDate')) > new Date(sp.get('toDate'))) {
//     return json({ error: 'Date From cannot be after Date To.' }, 422);
//   }

//   const { page: requestedPage, perPage } = pageOf(sp);
//   if (sp.get('reportType') && sp.get('reportType') !== 'summary') {
//     return json({ error: 'Only Sales Summary is supported.' }, 422);
//   }
//   const supplierFilter = sp.get('supplierId') || '';
//   if (supplierFilter && !isValidObjectId(supplierFilter)) {
//     return json({ error: 'Supplier is invalid.' }, 422);
//   }
//   const customerFilter = String(sp.get('customerId') || '').trim();
//   const itemTerm = String(sp.get('itemSearch') || '').trim().toLowerCase();

//   const { sales } = await salesDocuments(sp, scope);
//   const filteredSales = customerFilter && isValidObjectId(customerFilter)
//     ? sales.filter((doc) => String(doc.customerId || '') === customerFilter)
//     : sales;
//   const entries = filteredSales.flatMap((document) =>
//     linesOf(document)
//       .filter((line) => !itemTerm || lineItemCode(line).toLowerCase().includes(itemTerm) || lineItemName(line).toLowerCase().includes(itemTerm))
//       .map((line) => ({ document, line }))
//   );
//   const codes = [...new Set(entries.map(({ line }) => lineItemCode(line)).filter(Boolean))];
//   const barcodes = [...new Set(entries.map(({ line }) => barcodeOf(line)).filter(Boolean))];
//   const barcodeOr = [];
//   if (codes.length) barcodeOr.push({ itemCode: { $in: codes } });
//   if (barcodes.length) {
//     barcodeOr.push(
//       { barcodeNo: { $in: barcodes } },
//       { barcodeGenerated: { $in: barcodes } },
//       { oldBarcode: { $in: barcodes } }
//     );
//   }

//   const barcodeFilter = {
//     ...(scope.businessId ? { businessId: String(scope.businessId) } : {}),
//     $or: barcodeOr.length ? barcodeOr : [{ _id: null }],
//   };
//   const [barcodeRows, costs] = await Promise.all([
//     BarcodeLabel.find(barcodeFilter)
//       .select('itemCode barcodeNo barcodeGenerated oldBarcode supplierId finalNet purRate')
//       .lean(),
//     costByItemCode(codes, scope.businessId),
//   ]);

//   const barcodeByNumber = new Map();
//   const barcodeByCode = new Map();
//   barcodeRows.forEach((barcode) => {
//     [barcode.barcodeNo, barcode.barcodeGenerated, barcode.oldBarcode]
//       .map(barcodeKey)
//       .filter(Boolean)
//       .forEach((key) => { if (!barcodeByNumber.has(key)) barcodeByNumber.set(key, barcode); });
//     const code = text(barcode.itemCode);
//     if (code && !barcodeByCode.has(code)) barcodeByCode.set(code, barcode);
//   });

//   const grouped = new Map();
//   entries.forEach(({ document, line }) => {
//     const code = lineItemCode(line);
//     const sourceBarcode = barcodeByNumber.get(barcodeKey(barcodeOf(line)));
//     const itemBarcode = sourceBarcode || barcodeByCode.get(code);
//     const supplierId = text(line.supplierId || line.SupplierId || itemBarcode?.supplierId);
//     if (supplierFilter && supplierId !== supplierFilter) return;

//     const locationId = text(document.locationId);
//     const key = `${locationId}|${supplierId}`;
//     if (!grouped.has(key)) {
//       grouped.set(key, {
//         key,
//         locationId,
//         supplierId,
//         saleQty: 0,
//         saleAmount: 0,
//         saleTax: 0,
//         totalCost: 0,
//       });
//     }

//     const row = grouped.get(key);
//     const qty = qtyOf(line);
//     row.saleQty += qty;
//     row.saleAmount += amountOf(line, qty);
//     row.saleTax += taxOf(line);
//     row.totalCost += (rateOf(sourceBarcode) || costs.get(code) || rateOf(itemBarcode) || 0) * qty;
//   });

//   const locationIds = [...new Set([...grouped.values()].map((row) => row.locationId))]
//     .filter(isValidObjectId);
//   const supplierIds = [...new Set([...grouped.values()].map((row) => row.supplierId))]
//     .filter(isValidObjectId);

//   const [locations, suppliers] = await Promise.all([
//     locationIds.length
//       ? CompanyLocation.find({ _id: { $in: locationIds } }).select('name businessPrintName').lean()
//       : [],
//     supplierIds.length
//       ? Supplier.find({ _id: { $in: supplierIds } })
//         .select('businessName firstName lastName gstNo billingMobile').lean()
//       : [],
//   ]);

//   const locationById = new Map(locations.map((location) => [String(location._id), location]));
//   const supplierById = new Map(suppliers.map((supplier) => [String(supplier._id), supplier]));
//   const search = (sp.get('q') || '').trim().toLowerCase();

//   const rows = [...grouped.values()].map((row) => {
//     const location = locationById.get(row.locationId);
//     const supplier = supplierById.get(row.supplierId);
//     const saleAmount = r2(row.saleAmount);
//     const totalCost = r2(row.totalCost);
//     const totalProfit = r2(saleAmount - totalCost);
//     const supplierName = supplier
//       ? supplier.businessName || [supplier.firstName, supplier.lastName].filter(Boolean).join(' ')
//       : '';

//     return {
//       _id: row.key || '(unknown)',
//       locationId: row.locationId,
//       locationName: location?.name || location?.businessPrintName || '',
//       supplierId: row.supplierId,
//       supplierName,
//       supplierGstNo: supplier?.gstNo || '',
//       supplierMobile: supplier?.billingMobile || '',
//       saleQty: r2(row.saleQty),
//       saleAmount,
//       saleTax: r2(row.saleTax),
//       totalCost,
//       totalProfit,
//       profitPct: saleAmount ? r2((totalProfit / saleAmount) * 100) : 0,
//     };
//   })
//     .filter((row) => row.saleQty || row.saleAmount || row.saleTax || row.totalCost)
//     .filter((row) => !search || [
//       row.locationName, row.supplierName, row.supplierGstNo, row.supplierMobile,
//     ].some((value) => value.toLowerCase().includes(search)))
//     .sort((a, b) => b.saleAmount - a.saleAmount
//       || a.locationName.localeCompare(b.locationName)
//       || a.supplierName.localeCompare(b.supplierName));

//   const totals = {
//     saleQty: r2(rows.reduce((sum, row) => sum + row.saleQty, 0)),
//     saleAmount: r2(rows.reduce((sum, row) => sum + row.saleAmount, 0)),
//     saleTax: r2(rows.reduce((sum, row) => sum + row.saleTax, 0)),
//     totalCost: r2(rows.reduce((sum, row) => sum + row.totalCost, 0)),
//     totalProfit: r2(rows.reduce((sum, row) => sum + row.totalProfit, 0)),
//   };

//   const exportAll = sp.get('export') === '1';
//   const pages = Math.max(1, Math.ceil(rows.length / perPage));
//   const page = exportAll ? 1 : Math.min(requestedPage, pages);
//   const pageRows = exportAll ? rows : paged(rows, page, perPage).rows;
//   const pageTotals = {
//     saleQty: r2(pageRows.reduce((sum, row) => sum + row.saleQty, 0)),
//     saleAmount: r2(pageRows.reduce((sum, row) => sum + row.saleAmount, 0)),
//     saleTax: r2(pageRows.reduce((sum, row) => sum + row.saleTax, 0)),
//     totalCost: r2(pageRows.reduce((sum, row) => sum + row.totalCost, 0)),
//     totalProfit: r2(pageRows.reduce((sum, row) => sum + row.totalProfit, 0)),
//   };

//   return json({
//     tiles: {
//       totalSaleQty: totals.saleQty,
//       totalSaleAmount: totals.saleAmount,
//       totalSaleTax: totals.saleTax,
//       totalCost: totals.totalCost,
//       totalProfit: totals.totalProfit,
//     },
//     rows: pageRows,
//     total: rows.length,
//     pages,
//     page,
//     perPage,
//     totals,
//     pageTotals,
//     sections: [{ rows: pageRows, count: rows.length, totals: pageTotals }],
//   });
// }



















import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { ROLES } from '@/models/User';
import { Supplier } from '@/lib/contacts';
import CompanyLocation from '@/models/CompanyLocation';
import Item from '@/models/Item';
import SalesInvoice from '@/models/SalesInvoice';
import SalesReturn from '@/models/SalesReturn';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import StockMovement, { MOVEMENT_TYPES } from '@/models/StockMovement';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import {
  json, num, r2, requireReportScope, pageOf, paged, scopeFilter, dateRange,
  linesOf, lineItemCode, lineItemName, lineQty, lineNet, lineTax,
} from '@/lib/reports';

const text = (value) => String(value ?? '').trim();
const barcodeKey = (value) => text(value).toLowerCase();
const isAdminRole = (role) => role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN;
const UNIT_COST_FIELDS = ['finalNet', 'purRate', 'hsrPurPrice'];

function qtyOf(line) {
  return Math.abs(lineQty(line) || num(line.quantity ?? line.Quantity));
}

function amountOf(line, qty) {
  const netKeys = ['netAmount', 'Net Amount', 'beforeTax', 'Before Tax'];
  const hasNet = netKeys.some((key) => (
    line?.[key] !== undefined && line[key] !== null && line[key] !== ''
  ));
  if (hasNet) return Math.abs(lineNet(line));
  const amount = line.amount ?? line.Amount ?? line.lineAmount ?? line.totalAmount;
  if (amount !== undefined && amount !== null && amount !== '') return Math.abs(num(amount));
  return Math.abs(num(line.rate ?? line.rsp ?? line.price ?? line.Rate) * qty);
}

function taxOf(line, qty = 0) {
  const tax = lineTax(line)
    || num(line.taxAmount ?? line['Tax Amount'] ?? line.gstAmount ?? line['GST Amount']);
  if (tax) return Math.abs(tax);
  const gstRate = num(line.gst ?? line.gstPct ?? line.gstRate ?? line.taxPct ?? line.taxRate);
  if (gstRate > 0) {
    const lineTotal = amountOf(line, qty || qtyOf(line));
    if (lineTotal > 0) return (lineTotal * gstRate) / (100 + gstRate);
  }
  return 0;
}

function barcodeOf(line) {
  return text(line.barcodeNo)
    || text(line.barcode)
    || text(line.barcodeGenerated)
    || text(line['Barcode No']);
}

function itemIdOf(line) {
  const value = [line.itemId, line.itemID, line.item?._id]
    .map(text)
    .find((candidate) => isValidObjectId(candidate));
  return value || '';
}

function costOf(barcode) {
  for (const field of UNIT_COST_FIELDS) {
    const value = barcode?.[field];
    if (value === undefined || value === null || text(value) === '') continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizedGrcNumber(value) {
  const grcNumber = text(value);
  return /^\d+$/.test(grcNumber) ? grcNumber.replace(/^0+(?=\d)/, '') : grcNumber;
}

function dateQueryWithCreatedAt(sp, field) {
  const primary = dateRange(sp, field)[field];
  const fallback = dateRange(sp, 'createdAt').createdAt;
  return {
    $or: [
      { [field]: primary },
      { [field]: null, createdAt: fallback },
    ],
  };
}

function idVariants(ids) {
  return [...new Set(ids.flatMap((id) => {
    const value = text(id);
    return value && isValidObjectId(value) ? [value, new Types.ObjectId(value)] : value ? [value] : [];
  }))];
}

function idKey(value) {
  const key = text(value);
  return isValidObjectId(key) ? key.toLowerCase() : key;
}

function addToMap(map, key, value) {
  if (!key) return;
  const rows = map.get(key) || [];
  if (rows.some((row) => text(row._id) === text(value._id))) return;
  rows.push(value);
  map.set(key, rows);
}

function documentNumber(document, isReturn) {
  return text(document.invoiceNo || document.salesInvoiceNo || document.invoiceNumber
    || document.salesReturnNo || document.returnNo || (isReturn ? 'Unnumbered return' : 'Unnumbered bill'));
}

function documentDate(document) {
  const value = document.date || document.returnDate || document.createdAt;
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

async function reportDenial(session, scope) {
  let businessIds = Array.isArray(scope.businessIds) ? scope.businessIds.filter(Boolean) : [];
  if (!businessIds.length && scope.businessId) businessIds = [scope.businessId];
  if (!businessIds.length && scope.locationId) {
    const location = await CompanyLocation.findById(scope.locationId).select('businessId').lean();
    if (location?.businessId) businessIds = [String(location.businessId)];
  }

  if (!businessIds.length) {
    return screenDenial({
      session,
      screen: SCREENS.SALES_REPORT,
      action: PERM.READ,
      label: 'the sales report',
    });
  }

  for (const businessId of [...new Set(businessIds.map(String))]) {
    const denied = await screenDenial({
      session,
      screen: SCREENS.SALES_REPORT,
      action: PERM.READ,
      businessId,
      label: 'the sales report',
    });
    if (denied) return denied;
  }
  return null;
}

async function loadSalesDocuments(sp, scope) {
  const base = scopeFilter(scope);
  const createdAtRange = dateRange(sp, 'createdAt');
  const dateFallback = (field) => dateQueryWithCreatedAt(sp, field);

  const [salesInvoices, salesReturns, posInvoices, posReturns] = await Promise.all([
    SalesInvoice.find({ ...base, ...createdAtRange }).lean(),
    SalesReturn.find({ $and: [base, dateFallback('returnDate')] }).lean(),
    PosInvoice.find({ $and: [base, dateFallback('date')] }).lean(),
    PosReturn.find({ $and: [base, dateFallback('date')] }).lean(),
  ]);

  const exchangeReturnIds = new Set(
    posInvoices.map((invoice) => text(invoice.exchangeReturnId)).filter(Boolean)
  );
  const exchangeReturnNoKey = (document, number) => [
    text(document.businessId),
    text(document.locationId),
    text(number),
  ].join('|');
  const exchangeReturnNos = new Set(posInvoices
    .map((invoice) => invoice.exchangeReturnNo
      ? exchangeReturnNoKey(invoice, invoice.exchangeReturnNo)
      : '')
    .filter(Boolean));
  const isAlreadyNetted = (posReturn) => (
    exchangeReturnIds.has(text(posReturn._id))
    || exchangeReturnNos.has(exchangeReturnNoKey(posReturn,
      posReturn.returnNo || posReturn.salesReturnNo || posReturn.invoiceNo || posReturn.invoiceNumber
    ))
  );
  const skippedPosReturns = posReturns.filter(isAlreadyNetted);
  const includedPosReturns = posReturns.filter((posReturn) => !isAlreadyNetted(posReturn));
  const skippedExchangeReturnAmount = skippedPosReturns.reduce(
    (total, posReturn) => total + linesOf(posReturn).reduce(
      (lineTotal, line) => lineTotal + amountOf(line, qtyOf(line)),
      0
    ),
    0
  );

  return {
    sales: [...salesInvoices, ...posInvoices],
    returns: [...salesReturns, ...includedPosReturns],
    skippedExchangeReturns: {
      count: skippedPosReturns.length,
      amount: r2(skippedExchangeReturnAmount),
    },
  };
}

async function loadOptions(session, sp, scope) {
  if (sp.get('options') !== 'grc') return null;
  if (isAdminRole(session.role)) {
    return json({ error: 'GRC options are not available for this role.' }, 403);
  }
  const filter = scopeFilter(scope);
  const [barcodeNumbers, salesNumbers, salesReturnNumbers, posNumbers, posReturnNumbers] = await Promise.all([
    BarcodeLabel.distinct('grcNo', filter),
    SalesInvoice.distinct('items.grcNo', filter),
    SalesReturn.distinct('items.grcNo', filter),
    PosInvoice.distinct('items.grcNo', filter),
    PosReturn.distinct('items.grcNo', filter),
  ]);
  const numbers = [
    ...barcodeNumbers,
    ...salesNumbers,
    ...salesReturnNumbers,
    ...posNumbers,
    ...posReturnNumbers,
  ];
  const options = [...new Set(numbers.map(text).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, label: value }));
  return json({ options });
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await requireReportScope(session, sp, { allowAllLocations: true });
  if (!scope.ok) return scope.response;
  const allLocations = sp.get('allLocations') === '1';
  if (allLocations && (sp.get('location') || sp.get('locationId'))) {
    return json({ error: 'Choose either a specific location or All Locations.' }, 422);
  }
  if (!scope.locationId && !scope.businessId && !allLocations) {
    return json({ error: 'Choose a location or All Locations.' }, 422);
  }

  const denied = await reportDenial(session, scope);
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const optionResponse = await loadOptions(session, sp, scope);
  if (optionResponse) return optionResponse;

  const fromDate = sp.get('fromDate');
  const toDate = sp.get('toDate');
  if (!fromDate || !toDate || Number.isNaN(Date.parse(fromDate)) || Number.isNaN(Date.parse(toDate))) {
    return json({ error: 'Valid Date From and Date To are required.' }, 422);
  }
  if (fromDate > toDate) return json({ error: 'Date From must not be after Date To.' }, 422);

  const reportType = sp.get('reportType') || 'summary';
  if (!['summary', 'details'].includes(reportType)) {
    return json({ error: 'Report Type must be Sales Summary or Sales Details.' }, 422);
  }

  const admin = isAdminRole(session.role);
  const supplierFilter = text(sp.get('supplierId'));
  const grcFilter = text(sp.get('grcNumber'));
  if (!admin && supplierFilter) {
    return json({ error: 'Supplier filtering is not available for this role.' }, 403);
  }
  if (supplierFilter && !isValidObjectId(supplierFilter)) {
    return json({ error: 'Supplier is invalid.' }, 422);
  }

  const { page: requestedPage, perPage } = pageOf(sp);
  const [{ sales, returns, skippedExchangeReturns }, locationsForLabel] = await Promise.all([
    loadSalesDocuments(sp, scope),
    scope.locationId
      ? CompanyLocation.findById(scope.locationId).select('name businessPrintName').lean()
      : Promise.resolve(null),
  ]);

  const showing = scope.locationId
    ? (locationsForLabel?.name || locationsForLabel?.businessPrintName || 'Unknown location')
    : 'All Locations';

  const entries = [
    ...sales.flatMap((document) => linesOf(document)
      .map((line) => ({ document, line, isReturn: Boolean(line.isReturn) }))),
    ...returns.flatMap((document) => linesOf(document).map((line) => ({ document, line, isReturn: true }))),
  ];
  const barcodes = [...new Set(entries.map(({ line }) => barcodeOf(line)).filter(Boolean))];
  const itemIds = new Set(
    entries.map(({ line }) => itemIdOf(line)).filter(Boolean)
  );
  const barcodeOr = [];
  if (barcodes.length) {
    barcodeOr.push(
      { barcodeNo: { $in: barcodes } },
      { oldBarcode: { $in: barcodes } }
    );
  }
  if (itemIds.size) barcodeOr.push({ itemId: { $in: idVariants([...itemIds]) } });

  const businessIds = [...new Set([
    ...entries.map(({ document }) => text(document.businessId)),
    ...(scope.businessIds || []).map(text),
    text(scope.businessId),
  ].filter(Boolean))];
  const businessValues = idVariants(businessIds);
  const barcodeFilter = {
    ...(businessValues.length ? { businessId: { $in: businessValues } } : {}),
    $or: barcodeOr,
  };
  const barcodeRows = barcodeOr.length && (businessValues.length || scope.access?.unrestricted)
    ? await BarcodeLabel.find(barcodeFilter)
      .select('businessId finYear locationId currentLocationId itemCode itemId itemName barcodeNo oldBarcode grcNo sourceBarcodeId supplierId supplierDescription finalNet purRate hsrPurPrice')
      .lean()
    : [];
  const barcodeRowsById = new Map(barcodeRows.map((row) => [idKey(row._id), row]));
  const fetchedSourceBarcodeIds = new Set();
  let sourceBarcodeIdsToFetch = [...new Set(
    barcodeRows.map((row) => text(row.sourceBarcodeId)).filter(isValidObjectId)
  )];
  while (sourceBarcodeIdsToFetch.length) {
    const pendingSourceBarcodeIds = sourceBarcodeIdsToFetch.filter((id) => (
      !fetchedSourceBarcodeIds.has(idKey(id)) && !barcodeRowsById.has(idKey(id))
    ));
    if (!pendingSourceBarcodeIds.length) break;
    pendingSourceBarcodeIds.forEach((id) => fetchedSourceBarcodeIds.add(idKey(id)));
    const sourceRows = await BarcodeLabel.find({
      _id: { $in: idVariants(pendingSourceBarcodeIds) },
    })
      .select('businessId finYear locationId currentLocationId itemCode itemId itemName barcodeNo oldBarcode grcNo sourceBarcodeId')
      .lean();
    sourceRows.forEach((row) => barcodeRowsById.set(idKey(row._id), row));
    sourceBarcodeIdsToFetch = sourceRows
      .map((row) => text(row.sourceBarcodeId))
      .filter(isValidObjectId);
  }

  const lineageBarcodeIds = [...barcodeRowsById.keys()];
  const movementFilters = [];
  if (barcodes.length && businessValues.length) {
    movementFilters.push({
      businessId: { $in: businessValues },
      barcodeNo: { $in: barcodes },
    });
  }
  if (lineageBarcodeIds.length) {
    movementFilters.push({
      type: MOVEMENT_TYPES.GRC_IN,
      barcodeId: { $in: idVariants(lineageBarcodeIds) },
    });
  }
  const queriedMovementRows = movementFilters.length
    ? await StockMovement.find({ $or: movementFilters })
      .select('businessId finYear barcodeNo barcodeId itemId itemCode itemName refModel refId refNo type at')
      .lean()
    : [];
  const businessValueKeys = new Set(businessValues.map(text));
  const requestedBarcodeKeys = new Set(barcodes.map(barcodeKey));
  const movementRows = queriedMovementRows.filter((movement) => (
    businessValueKeys.has(text(movement.businessId))
    && requestedBarcodeKeys.has(barcodeKey(movement.barcodeNo))
  ));
  const lineageBarcodeIdKeys = new Set(lineageBarcodeIds.map(idKey));
  const grcMovementRows = queriedMovementRows.filter((movement) => (
    movement.type === MOVEMENT_TYPES.GRC_IN
    && (
      lineageBarcodeIdKeys.has(idKey(movement.barcodeId))
      || requestedBarcodeKeys.has(barcodeKey(movement.barcodeNo))
    )
  ));

  const barcodeByNumber = new Map();
  const barcodeByOldNumber = new Map();
  const barcodeByItemId = new Map();
  const movementByNumber = new Map();
  const grcMovementByBarcodeId = new Map();
  barcodeRows.forEach((barcode) => {
    addToMap(barcodeByNumber, barcodeKey(barcode.barcodeNo), barcode);
    addToMap(barcodeByOldNumber, barcodeKey(barcode.oldBarcode), barcode);
    addToMap(barcodeByItemId, text(barcode.itemId), barcode);
    if (isValidObjectId(text(barcode.itemId))) itemIds.add(text(barcode.itemId));
  });
  movementRows.forEach((movement) => {
    addToMap(movementByNumber, barcodeKey(movement.barcodeNo), movement);
  });
  grcMovementRows.forEach((movement) => {
    addToMap(grcMovementByBarcodeId, idKey(movement.barcodeId), movement);
  });

  const sameBarcodeAndItem = (left, right) => {
    if (barcodeKey(left.barcodeNo) !== barcodeKey(right.barcodeNo)) return false;
    const leftItemId = text(left.itemId);
    const rightItemId = text(right.itemId);
    if (leftItemId && rightItemId && idKey(leftItemId) === idKey(rightItemId)) return true;
    const leftItemCode = text(left.itemCode).toLowerCase();
    const rightItemCode = text(right.itemCode).toLowerCase();
    return Boolean(leftItemCode && rightItemCode && leftItemCode === rightItemCode);
  };
  const grcFromStockHistory = (barcode) => {
    let current = barcode;
    const visited = new Set();
    while (current) {
      const currentId = idKey(current._id);
      if (!currentId || visited.has(currentId)) return '';
      visited.add(currentId);

      const storedGrc = text(current.grcNo);
      if (storedGrc) return storedGrc;

      const movementGrcNumbers = new Set(
        (grcMovementByBarcodeId.get(currentId) || [])
          .filter((movement) => (
            text(movement.refModel).toLowerCase() === 'grc'
            && sameBarcodeAndItem(current, movement)
          ))
          .map((movement) => text(movement.refNo))
          .filter(Boolean)
      );
      if (movementGrcNumbers.size === 1) return [...movementGrcNumbers][0];
      if (movementGrcNumbers.size > 1) return '';

      const sourceBarcodeId = text(current.sourceBarcodeId);
      const sourceBarcode = sourceBarcodeId
        ? barcodeRowsById.get(idKey(sourceBarcodeId))
        : null;
      if (!sourceBarcode || !sameBarcodeAndItem(current, sourceBarcode)) return '';
      current = sourceBarcode;
    }
    return '';
  };

  const preferredBarcode = (rows, document) => {
    if (!rows?.length) return null;
    let candidates = rows;
    const preferences = [
      (row) => text(row.businessId) === text(document.businessId),
      (row) => text(row.finYear) === text(document.finYear),
      (row) => [row.locationId, row.currentLocationId]
        .some((locationId) => text(locationId) === text(document.locationId)),
    ];
    preferences.forEach((matches) => {
      const preferred = candidates.filter(matches);
      if (preferred.length) candidates = preferred;
    });
    const completeness = (row) => (
      Number(Boolean(text(row.supplierId))) + Number(Boolean(text(row.grcNo)))
    );
    const bestCompleteness = Math.max(...candidates.map(completeness));
    if (bestCompleteness) {
      candidates = candidates.filter((row) => completeness(row) === bestCompleteness);
    }
    return candidates[0] || null;
  };
  const resolveBarcode = (document, line) => {
    const number = barcodeKey(barcodeOf(line));
    if (number) {
      const byNumber = preferredBarcode(barcodeByNumber.get(number), document);
      if (byNumber) return byNumber;
      const byOldNumber = preferredBarcode(barcodeByOldNumber.get(number), document);
      if (byOldNumber) return byOldNumber;
    }
    const itemId = itemIdOf(line);
    return itemId
      ? preferredBarcode(barcodeByItemId.get(itemId), document)
      : null;
  };
  const resolveMovement = (document, line) => {
    const number = barcodeKey(barcodeOf(line));
    const rows = number ? movementByNumber.get(number) : null;
    if (!rows?.length) return null;
    const linked = rows.filter((movement) => text(movement.refId) === text(document._id));
    const candidates = linked.length ? linked : rows;
    const sameBusiness = candidates.filter(
      (movement) => text(movement.businessId) === text(document.businessId)
    );
    const businessCandidates = sameBusiness.length ? sameBusiness : candidates;
    const sameFinYear = businessCandidates.filter(
      (movement) => text(movement.finYear) === text(document.finYear)
    );
    return (sameFinYear.length ? sameFinYear : businessCandidates)[0] || null;
  };

  /* Fallback for inter-company transferred barcodes whose destination
     barcodeLabel copy was deleted after sale (e.g. transferred from Warehouse
     via icDeliveryChallan). Follow TRANSFER_IN -> paired TRANSFER_OUT lineage
     to recover the exact origin barcodeLabel cost, supplier, and GRC. */
  const unresolvedTransferInMovements = [];
  entries.forEach(({ document, line }) => {
    if (resolveBarcode(document, line)) return;
    const number = barcodeKey(barcodeOf(line));
    if (!number) return;
    const rows = movementByNumber.get(number) || [];
    rows.forEach((movement) => {
      if (
        text(movement.businessId) === text(document.businessId)
        && movement.type === MOVEMENT_TYPES.TRANSFER_IN
        && text(movement.refNo)
      ) {
        unresolvedTransferInMovements.push(movement);
      }
    });
  });
  if (unresolvedTransferInMovements.length) {
    const refNos = [...new Set(unresolvedTransferInMovements.map((m) => text(m.refNo)).filter(Boolean))];
    const transferBarcodes = [...new Set(unresolvedTransferInMovements.map((m) => text(m.barcodeNo)).filter(Boolean))];
    const transferOutRows = await StockMovement.find({
      type: MOVEMENT_TYPES.TRANSFER_OUT,
      refNo: { $in: refNos },
      barcodeNo: { $in: transferBarcodes },
      barcodeId: { $ne: null },
    })
      .select('barcodeNo barcodeId refNo refModel')
      .lean();
    const originBarcodeIds = [...new Set(
      transferOutRows
        .map((m) => text(m.barcodeId))
        .filter((id) => isValidObjectId(id) && !barcodeRowsById.has(idKey(id)))
    )];
    if (originBarcodeIds.length) {
      const originRows = await BarcodeLabel.find({
        _id: { $in: idVariants(originBarcodeIds) },
      })
        .select('businessId finYear locationId currentLocationId itemCode itemId itemName barcodeNo oldBarcode grcNo sourceBarcodeId supplierId supplierDescription finalNet purRate hsrPurPrice')
        .lean();
      originRows.forEach((barcode) => {
        barcodeRows.push(barcode);
        barcodeRowsById.set(idKey(barcode._id), barcode);
        addToMap(barcodeByNumber, barcodeKey(barcode.barcodeNo), barcode);
        addToMap(barcodeByOldNumber, barcodeKey(barcode.oldBarcode), barcode);
        addToMap(barcodeByItemId, text(barcode.itemId), barcode);
        if (isValidObjectId(text(barcode.itemId))) itemIds.add(text(barcode.itemId));
      });
    }
  }

  const resolvedEntries = entries.map((entry) => {
    const barcode = resolveBarcode(entry.document, entry.line);
    const stockMovement = barcode ? null : resolveMovement(entry.document, entry.line);
    const grcNo = text(entry.line.grcNo)
      || text(barcode?.grcNo)
      || (barcode ? grcFromStockHistory(barcode) : '');
    return { ...entry, barcode, stockMovement, grcNo };
  });

  const itemRows = itemIds.size
    ? await Item.find({
      _id: { $in: idVariants([...itemIds]) },
      ...(businessValues.length ? { businessId: { $in: businessValues } } : {}),
    })
      .select('_id businessId itemCode name').lean()
    : [];
  const itemById = new Map(itemRows.map((item) => [text(item._id), item]));

  const supplierIds = new Set();
  barcodeRows.forEach((barcode) => {
    const id = text(barcode.supplierId);
    if (id) supplierIds.add(id);
  });
  const supplierRows = supplierIds.size
    ? await Supplier.collection.find(
      { _id: { $in: idVariants([...supplierIds]) } },
      {
        projection: admin
          ? { businessName: 1, firstName: 1, lastName: 1, contactId: 1, gstNo: 1 }
          : { _id: 1 },
      }
    ).toArray()
    : [];
  const supplierById = new Map(supplierRows.map((supplier) => [idKey(supplier._id), supplier]));

  const resolvedLines = resolvedEntries.map(({ document, line, isReturn, barcode, stockMovement, grcNo }, index) => {
    const businessId = text(document.businessId);
    const item = itemById.get(text(barcode?.itemId || itemIdOf(line))) || null;
    const supplierId = text(barcode?.supplierId);
    const supplier = supplierId ? supplierById.get(idKey(supplierId)) : null;
    const sign = isReturn ? -1 : 1;
    const qty = qtyOf(line) * sign;
    const saleAmount = amountOf(line, Math.abs(qty)) * sign;
    const saleTax = taxOf(line, Math.abs(qty)) * sign;
    const unitCost = costOf(barcode);
    const totalCost = unitCost === null ? null : r2(unitCost * qty);
    const itemCode = text(lineItemCode(line) || barcode?.itemCode || stockMovement?.itemCode || item?.itemCode);
    const itemName = text(item?.name || barcode?.itemName || stockMovement?.itemName || lineItemName(line)) || 'Unknown item';
    const resolvedGrcNumber = grcNo || 'Missing GRC';
    const supplierName = supplier
      ? text(supplier.businessName || [supplier.firstName, supplier.lastName].filter(Boolean).join(' '))
      : 'Missing Supplier';

    return {
      _id: `${text(document._id)}-${text(line._id) || index}`,
      locationId: text(document.locationId),
      businessId,
      recordType: isReturn ? 'Return' : 'Sale',
      billNo: documentNumber(document, isReturn),
      date: documentDate(document),
      itemName,
      itemCode,
      barcodeNo: barcodeOf(line) || text(barcode?.barcodeNo || stockMovement?.barcodeNo),
      missingBarcode: !barcode && !stockMovement,
      missingBarcodeLabel: !barcode,
      stockMovement,
      grcNumber: resolvedGrcNumber,
      grcNumbers: resolvedGrcNumber,
      grcMissing: !grcNo,
      supplierId,
      supplierName,
      supplierCode: text(supplier?.contactId) || (supplier ? '' : 'Missing'),
      supplierGstNo: text(supplier?.gstNo),
      saleQty: r2(qty),
      saleAmount: r2(saleAmount),
      saleTax: r2(saleTax),
      totalCost,
      totalProfit: totalCost === null ? null : r2(saleAmount - totalCost),
      costMissing: totalCost === null,
      supplierMissing: !supplier,
    };
  });

  const filteredLines = resolvedLines
    .filter((row) => (!supplierFilter || row.supplierId === supplierFilter))
    .filter((row) => (!grcFilter
      || normalizedGrcNumber(row.grcNumber) === normalizedGrcNumber(grcFilter)))
    .filter((row) => {
      const locationId = row.locationId;
      return locationId && (!scope.locationIds?.length || scope.locationIds.map(String).includes(locationId));
    });

  const locationIds = [...new Set(filteredLines.map((row) => row.locationId).filter(isValidObjectId))];
  const locations = locationIds.length
    ? await CompanyLocation.find({ _id: { $in: locationIds } }).select('name businessPrintName').lean()
    : [];
  const locationById = new Map(locations.map((location) => [text(location._id), location]));
  filteredLines.forEach((row) => {
    const location = locationById.get(row.locationId);
    row.locationName = text(location?.name || location?.businessPrintName) || 'Unknown location';
  });

  const search = text(sp.get('q')).toLowerCase();
  const searchedLines = filteredLines.filter((row) => !search || [
    row.billNo, row.date, row.locationName, row.itemName, row.itemCode, row.grcNumber,
    ...(admin ? [row.supplierName, row.supplierCode, row.supplierGstNo] : []),
  ].some((value) => text(value).toLowerCase().includes(search)));

  const missingGrcLines = searchedLines.filter((row) => row.grcMissing).length;
  const missingSupplierLines = searchedLines.filter((row) => row.supplierMissing).length;
  const missingCostLines = searchedLines.filter((row) => row.costMissing).length;
  const missingBarcodeRows = searchedLines.filter((row) => row.missingBarcode);
  const missingLineCount = searchedLines.filter(
    (row) => row.missingBarcode || row.costMissing
  ).length;
  const missingBarcodes = [...new Set(missingBarcodeRows.map((row) => (
    row.barcodeNo || (row.itemCode ? `(no barcode; item ${row.itemCode})` : '(no barcode)')
  )))].sort((a, b) => a.localeCompare(b));
  const unresolvedBarcodesByKey = new Map();
  searchedLines.forEach((row) => {
    const reasons = [];
    if (row.missingBarcode) {
      reasons.push('No barcodeLabel match by barcodeNo, oldBarcode, or itemId; no StockMovement match by barcodeNo');
    } else if (row.missingBarcodeLabel) {
      reasons.push('No barcodeLabel match; a StockMovement record was found');
    }
    if (row.costMissing) {
      reasons.push('No numeric value in barcodeLabel.finalNet, purRate, or hsrPurPrice');
    }
    if (row.grcMissing) reasons.push('No GRC value in items.grcNo or barcodeLabel.grcNo');
    if (row.supplierMissing) {
      reasons.push(row.supplierId
        ? 'No supplier record found for barcodeLabel.supplierId'
        : 'No supplierId found on barcodeLabel');
    }
    if (!reasons.length) return;
    const barcode = row.barcodeNo || (row.itemCode ? `(no barcode; item ${row.itemCode})` : '(no barcode)');
    const key = `${row.locationId}|${barcode}`;
    if (!unresolvedBarcodesByKey.has(key)) {
      unresolvedBarcodesByKey.set(key, {
        locationName: row.locationName,
        barcode,
        reasons: new Set(),
      });
    }
    reasons.forEach((reason) => unresolvedBarcodesByKey.get(key).reasons.add(reason));
  });
  const unresolvedBarcodes = [...unresolvedBarcodesByKey.values()]
    .map((row) => ({ ...row, reasons: [...row.reasons] }))
    .sort((a, b) => a.locationName.localeCompare(b.locationName)
      || a.barcode.localeCompare(b.barcode));

  let rows;
  if (reportType === 'details') {
    rows = searchedLines.map((line, index) => {
      const row = {
        _id: `detail-${index}`,
        recordType: line.recordType,
        billNo: line.billNo,
        date: line.date,
        locationName: line.locationName,
        itemName: line.itemName,
        itemCode: line.itemCode,
        grcNumber: line.grcNumber,
        saleQty: line.saleQty,
        saleAmount: line.saleAmount,
        saleTax: line.saleTax,
        totalCost: line.totalCost,
        totalProfit: line.totalProfit,
        costMissing: line.costMissing,
      };
      if (admin) {
        row.supplierName = line.supplierName;
        row.supplierCode = line.supplierCode;
        row.supplierGstNo = line.supplierGstNo;
      }
      return row;
    });
  } else {
    const grouped = new Map();
    searchedLines.forEach((line) => {
      const normalizedGrc = normalizedGrcNumber(line.grcNumber);
      const key = admin
        ? `${line.locationId}|${line.supplierId || `grc:${normalizedGrc}`}`
        : `${line.locationId}|${normalizedGrc}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          _id: key,
          locationId: line.locationId,
          locationName: line.locationName,
          supplierId: line.supplierId,
          supplierName: line.supplierName,
          supplierCode: line.supplierCode,
          supplierGstNo: line.supplierGstNo,
          grcNumber: line.grcNumber,
          grcNumbers: new Set(),
          saleQty: 0,
          saleAmount: 0,
          saleTax: 0,
          knownCost: 0,
          missingCostLines: 0,
          missingGrcLines: 0,
          missingSupplierLines: 0,
        });
      }
      const row = grouped.get(key);
      row.saleQty += line.saleQty;
      row.saleAmount += line.saleAmount;
      row.saleTax += line.saleTax;
      row.grcNumbers.add(line.grcNumber);
      if (line.totalCost === null) row.missingCostLines += 1;
      else row.knownCost += line.totalCost;
      if (line.grcMissing) row.missingGrcLines += 1;
      if (line.supplierMissing) row.missingSupplierLines += 1;
    });

    rows = [...grouped.values()].map((row, index) => {
      const saleAmount = r2(row.saleAmount);
      const totalCost = row.missingCostLines ? null : r2(row.knownCost);
      const totalProfit = totalCost === null ? null : r2(saleAmount - totalCost);
      const result = {
        _id: `summary-${index}`,
        locationName: row.locationName,
        grcNumbers: [...row.grcNumbers].sort((a, b) => a.localeCompare(b)).join(', '),
        saleQty: r2(row.saleQty),
        saleAmount,
        saleTax: r2(row.saleTax),
        totalCost,
        totalProfit,
        profitPct: totalProfit === null || !saleAmount ? (totalProfit === null ? null : 0) : r2((totalProfit / saleAmount) * 100),
        missingCostLines: row.missingCostLines,
        costMissing: row.missingCostLines > 0,
      };
      if (admin) {
        result.supplierName = row.supplierName;
        result.supplierCode = row.supplierCode;
        result.supplierGstNo = row.supplierGstNo;
      } else {
        result.grcNumber = [...row.grcNumbers].sort((a, b) => a.localeCompare(b)).join(', ');
      }
      return result;
    });
  }

  rows.sort((a, b) => b.saleAmount - a.saleAmount
    || text(a.locationName).localeCompare(text(b.locationName))
    || text(admin ? a.supplierName : a.grcNumber).localeCompare(text(admin ? b.supplierName : b.grcNumber)));

  const totals = {
    saleQty: r2(rows.reduce((sum, row) => sum + num(row.saleQty), 0)),
    saleAmount: r2(rows.reduce((sum, row) => sum + num(row.saleAmount), 0)),
    saleTax: r2(rows.reduce((sum, row) => sum + num(row.saleTax), 0)),
    totalCost: missingCostLines ? null : r2(rows.reduce((sum, row) => sum + num(row.totalCost), 0)),
    totalProfit: missingCostLines ? null : r2(rows.reduce((sum, row) => sum + num(row.totalProfit), 0)),
    missingCostLines,
  };

  const exportAll = sp.get('export') === '1';
  const pages = Math.max(1, Math.ceil(rows.length / perPage));
  const page = exportAll ? 1 : Math.min(requestedPage, pages);
  const pageRows = exportAll ? rows : paged(rows, page, perPage).rows;
  const pageMissingCostLines = pageRows.reduce((count, row) => (
    count + (row.costMissing ? (row.missingCostLines || 1) : 0)
  ), 0);
  const pageTotals = {
    saleQty: r2(pageRows.reduce((sum, row) => sum + num(row.saleQty), 0)),
    saleAmount: r2(pageRows.reduce((sum, row) => sum + num(row.saleAmount), 0)),
    saleTax: r2(pageRows.reduce((sum, row) => sum + num(row.saleTax), 0)),
    totalCost: pageMissingCostLines ? null : r2(pageRows.reduce((sum, row) => sum + num(row.totalCost), 0)),
    totalProfit: pageMissingCostLines ? null : r2(pageRows.reduce((sum, row) => sum + num(row.totalProfit), 0)),
    missingCostLines: pageMissingCostLines,
  };

  return json({
    showing,
    reportType,
    tiles: {
      totalSaleQty: totals.saleQty,
      totalSaleAmount: totals.saleAmount,
      totalSaleTax: totals.saleTax,
      totalCost: totals.totalCost,
      totalProfit: totals.totalProfit,
    },
    missingLinks: {
      grcLines: missingGrcLines,
      supplierLines: missingSupplierLines,
      costLines: missingCostLines,
      barcodeLines: missingBarcodeRows.length,
      missingLines: missingLineCount,
    },
    missingBarcodes,
    unresolvedBarcodes,
    skippedExchangeReturns,
    rows: pageRows,
    total: rows.length,
    pages,
    page,
    perPage,
    totals,
    pageTotals,
    sections: [{ rows: pageRows, count: rows.length, totals: pageTotals }],
  });
}

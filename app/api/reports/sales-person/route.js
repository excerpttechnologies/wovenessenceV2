// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import CompanyLocation from '@/models/CompanyLocation';
// import { Agent } from '@/lib/contacts';
// import DeliveryChallan from '@/models/DeliveryChallan';
// import SalesInvoice from '@/models/SalesInvoice';
// import SalesReturn from '@/models/SalesReturn';
// import PosInvoice from '@/models/PosInvoice';
// import PosReturn from '@/models/PosReturn';
// import {
//   json, num, r2, requireReportScope, scopeFilter, dateRange, docValue, docQty,
//   linesOf, lineNet,
// } from '@/lib/reports';

// /* /api/reports/sales-person - read-only.

//    Who sold what. Rows are grouped by LOCATION - one table per location, which
//    is why this route returns a named section per group rather than one table.

//    WHERE THE SALESPERSON COMES FROM: only DeliveryChallan carries
//    salesPersonId. SalesInvoice, PosInvoice and the two return models do not,
//    so anything raised through those falls into a row called ALL. The deployed
//    report has that same ALL row, for the same reason.

//    Two tabs share the filters:
//      general    one row per salesperson, per location
//      billwise   one row per document

//    ---------------------------------------------------------------------------
//    Sell Qty and Total Taxable read 0.00 until the Sell screens capture line
//    quantities and rates - see the note at the top of
//    app/api/reports/sales-report/route.js. Document-level values (Sell Value,
//    Net Value) do appear wherever a header total was stored.
//    --------------------------------------------------------------------------- */

// const taxableOf = (d) => r2(
//   num(d.taxableValue) || linesOf(d).reduce((a, l) => a + lineNet(l), 0)
// );

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const sp = new URL(req.url).searchParams;
//   await dbConnect();

//   const scope = await requireReportScope(session, sp);
//   if (!scope.ok) return scope.response;
//   const denied = await screenDenial({ session, screen: SCREENS.SALES_PERSON_REPORT, action: PERM.READ, businessId: scope.businessId, label: 'the sales person report' });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);
//   const tab = sp.get('tab') === 'billwise' ? 'billwise' : 'general';

//   if (!sp.get('fromDate') || !sp.get('toDate')) {
//     return json({ error: 'Date From and Date To are required.' }, 422);
//   }
//   if (new Date(sp.get('fromDate')) > new Date(sp.get('toDate'))) {
//     return json({ error: 'Date From cannot be after Date To.' }, 422);
//   }

//   const base = scopeFilter(scope);
//   const customerId = String(sp.get('customerId') || '').trim();
//   if (customerId && isValidObjectId(customerId)) base.customerId = customerId;
//   const billNo = String(sp.get('billNo') || '').trim().toLowerCase();
//   const docNoMatch = (d) => !billNo || String(d.deliveryChallanNo || d.salesInvoiceNo || d.invoiceNo || d.salesReturnNo || '').toLowerCase().includes(billNo);

//   const [challansRaw, invoicesRaw, posRaw, returnsRaw, posReturnsRaw] = await Promise.all([
//     DeliveryChallan.find({ ...base, ...dateRange(sp, 'dcDate') }).limit(5000).lean(),
//     SalesInvoice.find({ ...base, ...dateRange(sp, 'createdAt') }).limit(5000).lean(),
//     PosInvoice.find({ ...base, ...dateRange(sp, 'date') }).limit(5000).lean(),
//     SalesReturn.find({ ...base, ...dateRange(sp, 'returnDate') }).limit(5000).lean(),
//     PosReturn.find({ ...base, ...dateRange(sp, 'date') }).limit(5000).lean(),
//   ]);

//   const challans = challansRaw.filter(docNoMatch);
//   const invoices = invoicesRaw.filter(docNoMatch);
//   const pos = posRaw.filter(docNoMatch);
//   const returns = returnsRaw.filter(docNoMatch);
//   const posReturns = posReturnsRaw.filter(docNoMatch);

//   const sales = [...challans, ...invoices, ...pos];
//   const allReturns = [...returns, ...posReturns];

//   /* the Sales Persons filter is a multi-select, so it arrives comma-joined */
//   const wanted = String(sp.get('salesPersonId') || '')
//     .split(',').map((s) => s.trim()).filter((s) => isValidObjectId(s));

//   /* resolve the names of every salesperson that actually appears */
//   const personIds = [...new Set(
//     sales.map((d) => d.salesPersonId).filter(Boolean).map(String)
//   )];
//   const people = personIds.length
//     ? await Agent.find({ _id: { $in: personIds } })
//       .select('businessName firstName lastName').lean()
//     : [];
//   const personName = new Map(people.map((p) => [
//     String(p._id),
//     p.businessName || [p.firstName, p.lastName].filter(Boolean).join(' ') || '(unnamed)',
//   ]));

//   const locIds = [...new Set(
//     [...sales, ...allReturns].map((d) => d.locationId).filter(Boolean).map(String)
//   )];
//   const locs = locIds.length
//     ? await CompanyLocation.find({ _id: { $in: locIds } }).select('name').lean()
//     : [];
//   const locName = new Map(locs.map((l) => [String(l._id), l.name || '']));

//   /* a document with no salesperson belongs to ALL, which is how the deployed
//      report shows everything raised outside the challan flow */
//   const personOf = (d) => (d.salesPersonId ? String(d.salesPersonId) : '');
//   const keep = (d) => !wanted.length || wanted.includes(personOf(d));

//   /* ------------------------------------------------------- bill wise --- */
//   if (tab === 'billwise') {
//     const rows = [...sales.filter(keep).map((d) => ({
//       _id: String(d._id),
//       location: locName.get(String(d.locationId)) || '',
//       docNo: d.deliveryChallanNo || d.salesInvoiceNo || d.invoiceNo || '',
//       date: d.dcDate || d.date || d.createdAt || null,
//       salesPerson: personName.get(personOf(d)) || 'ALL',
//       sellQty: docQty(d),
//       taxable: taxableOf(d),
//       sellValue: docValue(d),
//       returnQty: 0,
//       returnValue: 0,
//       netValue: docValue(d),
//     })), ...allReturns.map((d) => ({
//       _id: String(d._id),
//       location: locName.get(String(d.locationId)) || '',
//       docNo: d.salesReturnNo || d.invoiceNo || '',
//       date: d.returnDate || d.date || d.createdAt || null,
//       salesPerson: 'ALL',
//       sellQty: 0,
//       taxable: 0,
//       sellValue: 0,
//       returnQty: docQty(d),
//       returnValue: docValue(d),
//       netValue: r2(-docValue(d)),
//     }))].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

//     const sum = (k) => r2(rows.reduce((a, r) => a + r[k], 0));

//     return json({
//       tiles: {},
//       sections: [{ title: '', rows, count: rows.length, totals: {} }],
//       grandTotal: {
//         taxable: sum('taxable'), sellQty: sum('sellQty'), sellValue: sum('sellValue'),
//         returnQty: sum('returnQty'), returnValue: sum('returnValue'), netValue: sum('netValue'),
//       },
//       total: rows.length,
//       pages: 1,
//       page: 1,
//     });
//   }

//   /* --------------------------------------------------------- general --- */
//   /* location -> salesperson -> figures */
//   const byLocation = new Map();
//   const touch = (locKey, personKey) => {
//     if (!byLocation.has(locKey)) byLocation.set(locKey, new Map());
//     const people2 = byLocation.get(locKey);
//     if (!people2.has(personKey)) {
//       people2.set(personKey, {
//         key: personKey, sellQty: 0, taxable: 0, sellValue: 0,
//         returnQty: 0, returnValue: 0,
//       });
//     }
//     return people2.get(personKey);
//   };

//   sales.filter(keep).forEach((d) => {
//     const row = touch(String(d.locationId || ''), personOf(d));
//     row.sellQty += docQty(d);
//     row.taxable += taxableOf(d);
//     row.sellValue += docValue(d);
//   });

//   /* returns carry no salesperson anywhere, so they land on ALL */
//   allReturns.forEach((d) => {
//     const row = touch(String(d.locationId || ''), '');
//     row.returnQty += docQty(d);
//     row.returnValue += docValue(d);
//   });

//   const sections = [...byLocation.entries()].map(([locKey, people2]) => {
//     const rows = [...people2.values()]
//       .map((r) => ({
//         _id: locKey + ':' + r.key,
//         salesPerson: personName.get(r.key) || 'ALL',
//         sellQty: r2(r.sellQty),
//         taxable: r2(r.taxable),
//         sellValue: r2(r.sellValue),
//         returnQty: r2(r.returnQty),
//         returnValue: r2(r.returnValue),
//         netValue: r2(r.sellValue - r.returnValue),
//       }))
//       /* ALL first, then by name, as the deployed report lists them */
//       .sort((a, b) => (a.salesPerson === 'ALL' ? -1 : b.salesPerson === 'ALL' ? 1
//         : a.salesPerson.localeCompare(b.salesPerson)));

//     return {
//       title: (locName.get(locKey) || '(unassigned location)').toUpperCase(),
//       rows,
//       count: rows.length,
//       totals: {},
//     };
//   }).sort((a, b) => a.title.localeCompare(b.title));

//   const every = sections.flatMap((s) => s.rows);
//   const sum = (k) => r2(every.reduce((a, r) => a + r[k], 0));

//   return json({
//     tiles: {},
//     sections,
//     grandTotal: {
//       taxable: sum('taxable'), sellQty: sum('sellQty'), sellValue: sum('sellValue'),
//       returnQty: sum('returnQty'), returnValue: sum('returnValue'), netValue: sum('netValue'),
//     },
//     total: every.length,
//     pages: 1,
//     page: 1,
//   });
// }












import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import CompanyLocation from '@/models/CompanyLocation';
import Item from '@/models/Item';
import ProductGroup from '@/models/ProductGroup';
import SalesPerson from '@/models/SalesPerson';
import { Agent } from '@/lib/contacts';
import DeliveryChallan from '@/models/DeliveryChallan';
import SalesInvoice from '@/models/SalesInvoice';
import SalesReturn from '@/models/SalesReturn';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import {
  json, r2, requireReportScope, scopeFilter, dateRange, docValue, docQty,
  linesOf, lineNet, lineQty,
} from '@/lib/reports';

const text = (value) => String(value ?? '').trim();
const numeric = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const idOf = (value) => text(value?._id ?? value);
const normalized = (value) => text(value).toLowerCase();
const lineIsReturn = (line) => (
  line?.isReturn === true
  || line?.isReturn === 1
  || String(line?.isReturn).toLowerCase() === 'true'
);
const lineAmount = (line) => Math.abs(lineNet({ ...line, isReturn: false }));
const lineQuantity = (line) => Math.abs(lineQty({ ...line, isReturn: false }));
const linePerson = (line, document) => idOf(line?.salesPerson) || idOf(document?.salesPersonId);
const lineItemId = (line) => {
  const value = idOf(line?.itemId || line?.itemID || line?.item);
  return isValidObjectId(value) ? value : '';
};
const lineBarcode = (line) => text(line?.barcodeNo || line?.barcode || line?.['Barcode No']);

function documentDate(document) {
  const value = document.dcDate || document.returnDate || document.date || document.createdAt;
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function dateQuery(sp, field) {
  const primary = dateRange(sp, field)[field];
  if (field === 'createdAt') return { createdAt: primary };
  return {
    $or: [
      { [field]: primary },
      { [field]: null, createdAt: dateRange(sp, 'createdAt').createdAt },
    ],
  };
}

function scopedDateQuery(base, sp, field) {
  return { ...base, ...dateQuery(sp, field) };
}

function idSetFromLines(documents) {
  return [...new Set(documents.flatMap((document) => linesOf(document)
    .map(lineItemId)
    .filter(Boolean)))];
}

function hasHeaderValue(document) {
  return [document?.netValue, document?.totalAmount]
    .some((value) => value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value)));
}

function headerAmount(document, allLines, saleLines) {
  if (!hasHeaderValue(document)) {
    return saleLines.reduce((sum, line) => sum + lineAmount(line), 0);
  }
  const embeddedReturnValue = allLines
    .filter(lineIsReturn)
    .reduce((sum, line) => sum + lineAmount(line), 0);
  return Math.max(0, docValue(document) + embeddedReturnValue);
}

function distributeAmount(total, lines, weightFor) {
  if (!lines.length) return [];
  const weights = lines.map((line) => Math.max(0, weightFor(line)));
  let weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
  if (!weightTotal) {
    weights.fill(1);
    weightTotal = weights.length;
  }
  let allocated = 0;
  return weights.map((weight, index) => {
    const value = index === weights.length - 1
      ? r2(total - allocated)
      : r2(total * weight / weightTotal);
    allocated = r2(allocated + value);
    return value;
  });
}

function personRecordLabel(record) {
  const name = text(record.businessName || record.name
    || [record.firstName, record.lastName].filter(Boolean).join(' ')) || 'Unknown';
  const code = text(record.spCode || record.contactId) || '-';
  return `${name} [${code}]`;
}

function hasLineAmount(line) {
  return ['netAmount', 'Net Amount', 'beforeTax', 'Before Tax', 'amount', 'Amount', 'lineAmount', 'totalAmount']
    .some((field) => line?.[field] !== undefined && line[field] !== null && line[field] !== '');
}

function returnHeaderAmount(document, lines) {
  if (hasHeaderValue(document)) return Math.abs(docValue(document));
  return lines.reduce((sum, line) => sum + lineAmount(line), 0);
}

function makeEventsForSales(document, includeSales, includeReturns, invoiceById, invoiceByNumber) {
  const lines = linesOf(document);
  if (!lines.length) {
    if (!includeSales) return [];
    return [{
      document,
      line: null,
      personKey: idOf(document.salesPersonId),
      isReturn: false,
      quantity: Math.abs(docQty(document)),
      value: Math.abs(docValue(document)),
      taxableValue: numeric(document.taxableValue),
    }];
  }

  const saleLines = includeSales ? lines.filter((line) => !lineIsReturn(line)) : [];
  const returnLines = includeReturns ? lines.filter(lineIsReturn) : [];
  const saleTotal = includeSales ? headerAmount(document, lines, saleLines) : 0;
  const saleAmounts = distributeAmount(saleTotal, saleLines, (line) => lineAmount(line) || lineQuantity(line));
  const returnTotal = returnLines.reduce((sum, line) => sum + lineAmount(line), 0);
  const returnAmounts = distributeAmount(returnTotal, returnLines, lineAmount);
  const events = [];

  saleLines.forEach((line, index) => events.push({
    document,
    line,
    personKey: linePerson(line, document),
    isReturn: false,
    quantity: lineQuantity(line),
    value: saleAmounts[index] || 0,
    taxableValue: lineAmount(line),
  }));
  returnLines.forEach((line, index) => events.push({
    document,
    line,
    personKey: returnPerson(document, line, invoiceById, invoiceByNumber),
    isReturn: true,
    quantity: lineQuantity(line),
    value: returnAmounts[index] || 0,
    taxableValue: -lineAmount(line),
  }));
  return events;
}

function invoiceForReturn(document, invoiceById, invoiceByNumber) {
  const rawId = idOf(document.parentInvoiceId || document.exchangeParentInvoiceId)
    || (isValidObjectId(text(document.parentInvoice || document.exchangeParentInvoiceNo))
      ? text(document.parentInvoice || document.exchangeParentInvoiceNo)
      : '');
  const id = rawId;
  if (id && invoiceById.has(id)) return invoiceById.get(id);
  const number = normalized(document.parentInvoice || document.exchangeParentInvoiceNo);
  return number ? invoiceByNumber.get(`${text(document.businessId)}|${text(document.locationId)}|${number}`) || null : null;
}

function originalLineForReturn(returnLine, invoice) {
  if (!invoice) return null;
  const barcode = normalized(lineBarcode(returnLine));
  const itemId = lineItemId(returnLine);
  const itemCode = normalized(returnLine?.itemCode || returnLine?.['Item Code']);
  return linesOf(invoice).find((line) => (
    (barcode && normalized(lineBarcode(line)) === barcode)
    || (itemId && lineItemId(line) === itemId)
    || (itemCode && normalized(line.itemCode || line['Item Code']) === itemCode)
  )) || null;
}

function returnPerson(document, line, invoiceById, invoiceByNumber) {
  const original = invoiceForReturn(document, invoiceById, invoiceByNumber);
  if (original) {
    const matchedLine = originalLineForReturn(line, original);
    const matchedPerson = matchedLine && linePerson(matchedLine, original);
    if (matchedPerson) return matchedPerson;
    const documentPerson = idOf(original.salesPersonId);
    if (documentPerson) return documentPerson;
    const originalPeople = [...new Set(linesOf(original).map((row) => idOf(row.salesPerson)).filter(Boolean))];
    if (originalPeople.length === 1) return originalPeople[0];
  }

  const returnLinePerson = idOf(line?.salesPerson) || idOf(document.salesPersonId);
  if (returnLinePerson) return returnLinePerson;
  const processedBy = text(document.processedBy);
  return processedBy
    ? (isValidObjectId(processedBy) ? processedBy : `user:${processedBy}`)
    : '';
}

function makeEventsForReturns(document, invoiceById, invoiceByNumber) {
  const lines = linesOf(document);
  if (!lines.length) {
    return [{
      document,
      line: null,
      personKey: returnPerson(document, null, invoiceById, invoiceByNumber),
      isReturn: true,
      quantity: Math.abs(docQty(document)),
      value: Math.abs(docValue(document)),
      taxableValue: 0,
    }];
  }

  const total = returnHeaderAmount(document, lines);
  const amounts = distributeAmount(total, lines, (line) => (
    hasLineAmount(line) ? (lineAmount(line) || lineQuantity(line)) : lineQuantity(line)
  ));
  return lines.map((line, index) => ({
    document,
    line,
    personKey: returnPerson(document, line, invoiceById, invoiceByNumber),
    isReturn: true,
    quantity: lineQuantity(line),
    value: amounts[index] || 0,
    taxableValue: 0,
  }));
}

function exchangeReturnKey(document, number) {
  return `${text(document.businessId)}|${text(document.locationId)}|${normalized(number)}`;
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();
  const scope = await requireReportScope(session, sp, { allowAllLocations: true });
  if (!scope.ok) return scope.response;

  const denials = await Promise.all(
    (scope.businessIds?.length ? scope.businessIds : [scope.businessId].filter(Boolean)).map((businessId) => (
      screenDenial({
        session,
        screen: SCREENS.SALES_PERSON_REPORT,
        action: PERM.READ,
        businessId,
        label: 'the sales person report',
      })
    ))
  );
  const denied = denials.find(Boolean);
  if (denied) return json({ error: denied.message, code: denied.code }, 403);
  if (!scope.businessIds?.length && !scope.businessId) {
    const globalDenial = await screenDenial({
      session,
      screen: SCREENS.SALES_PERSON_REPORT,
      action: PERM.READ,
      label: 'the sales person report',
    });
    if (globalDenial) return json({ error: globalDenial.message, code: globalDenial.code }, 403);
  }

  const locationId = text(sp.get('location'));
  const allLocations = sp.get('allLocations') === '1';
  if (!locationId && !allLocations) {
    return json({ error: 'Choose a Business Location or All Locations.' }, 422);
  }
  if (!sp.get('fromDate') || !sp.get('toDate')
    || Number.isNaN(Date.parse(sp.get('fromDate')))
    || Number.isNaN(Date.parse(sp.get('toDate')))) {
    return json({ error: 'Valid Date From and Date To are required.' }, 422);
  }
  if (sp.get('fromDate') > sp.get('toDate')) {
    return json({ error: 'Date From must not be after Date To.' }, 422);
  }

  const transactionType = sp.get('transactionType') || 'both';
  if (!['sales', 'returns', 'both'].includes(transactionType)) {
    return json({ error: 'Transaction Type must be Sales Only, Sales Return Only, or Both.' }, 422);
  }
  const selectedPeople = String(sp.get('salesPersonIds') || '')
    .split(',').map((value) => value.trim()).filter(Boolean);
  const invalidPeople = selectedPeople.filter((value) => value !== 'ALL' && !isValidObjectId(value));
  if (invalidPeople.length) return json({ error: 'One or more Sales Person selections are invalid.' }, 422);

  const groupId = text(sp.get('groupId'));
  const subGroupId = text(sp.get('subGroupId'));
  const itemId = text(sp.get('itemId'));
  for (const [label, value] of [['Group', groupId], ['Sub Group', subGroupId], ['Item', itemId]]) {
    if (value && !isValidObjectId(value)) return json({ error: `${label} selection is invalid.` }, 422);
  }

  const base = scopeFilter(scope);
  const includeSales = transactionType !== 'returns';
  const includeReturns = transactionType !== 'sales';
  if (locationId && allLocations) {
    return json({ error: 'Choose either one Business Location or All Locations.' }, 422);
  }

  const [challans, invoices, pos, salesReturns, posReturns] = await Promise.all([
    DeliveryChallan.find(scopedDateQuery(base, sp, 'dcDate')).lean(),
    SalesInvoice.find(scopedDateQuery(base, sp, 'createdAt')).lean(),
    PosInvoice.find(scopedDateQuery(base, sp, 'date')).lean(),
    includeReturns ? SalesReturn.find(scopedDateQuery(base, sp, 'returnDate')).lean() : [],
    includeReturns ? PosReturn.find(scopedDateQuery(base, sp, 'date')).lean() : [],
  ]);
  const salesDocuments = [...challans, ...invoices, ...pos];

  const linkedReturnIds = new Set(pos.map((document) => idOf(document.exchangeReturnId)).filter(Boolean));
  const linkedReturnNumbers = new Set(pos.map((document) => (
    document.exchangeReturnNo
      ? exchangeReturnKey(document, document.exchangeReturnNo)
      : ''
  )).filter(Boolean));
  const isNettedPosReturn = (document) => (
    linkedReturnIds.has(idOf(document._id))
    || linkedReturnNumbers.has(exchangeReturnKey(
      document,
      document.invoiceNo || document.returnNo || document.salesReturnNo
    ))
  );
  const skippedReturns = posReturns.filter(isNettedPosReturn);
  const includedPosReturns = posReturns.filter((document) => !isNettedPosReturn(document));
  const returnDocuments = [...salesReturns, ...includedPosReturns];

  const returnParentIds = [...new Set([
    ...includedPosReturns.map((document) => idOf(document.parentInvoiceId)
      || (isValidObjectId(text(document.parentInvoice)) ? text(document.parentInvoice) : '')),
    ...pos.map((document) => idOf(document.exchangeParentInvoiceId)
      || (isValidObjectId(text(document.exchangeParentInvoiceNo)) ? text(document.exchangeParentInvoiceNo) : '')),
  ]
    .filter(Boolean))];
  const returnParentNumbers = [...new Set([
    ...includedPosReturns.map((document) => text(document.parentInvoice)),
    ...pos.map((document) => text(document.exchangeParentInvoiceNo)),
  ]
    .filter((value) => value && !isValidObjectId(value)))];
  const originalInvoiceOr = [];
  if (returnParentIds.length) originalInvoiceOr.push({ _id: { $in: returnParentIds } });
  if (returnParentNumbers.length) originalInvoiceOr.push({ invoiceNo: { $in: returnParentNumbers } });
  const referenceBase = { ...base };
  delete referenceBase.finYear;
  const originalInvoices = originalInvoiceOr.length
    ? await PosInvoice.find({ ...referenceBase, $or: originalInvoiceOr }).lean()
    : [];
  const invoiceById = new Map([...pos, ...originalInvoices].map((document) => [idOf(document._id), document]));
  const invoiceByNumber = new Map([...pos, ...originalInvoices].map((document) => [
    exchangeReturnKey(document, document.invoiceNo),
    document,
  ]));

  const allDocuments = [...salesDocuments, ...returnDocuments, ...originalInvoices];
  const allItemIds = idSetFromLines(allDocuments);
  const itemRows = allItemIds.length
    ? await Item.find({ _id: { $in: allItemIds } })
      .select('_id businessId itemCode name subGroupId')
      .lean()
    : [];
  const itemById = new Map(itemRows.map((item) => [idOf(item._id), item]));
  const subGroupIds = [...new Set(itemRows.map((item) => idOf(item.subGroupId)).filter(Boolean))];
  const subGroups = subGroupIds.length
    ? await ProductGroup.find({ _id: { $in: subGroupIds } })
      .select('_id parentId name')
      .lean()
    : [];
  const groupIds = [...new Set(subGroups.map((group) => idOf(group.parentId)).filter(Boolean))];
  const parentGroups = groupIds.length
    ? await ProductGroup.find({ _id: { $in: groupIds } })
      .select('_id parentId name')
      .lean()
    : [];
  const productGroups = new Map([...subGroups, ...parentGroups].map((group) => [idOf(group._id), group]));

  const lineMatchesItemFilters = (line) => {
    if (!line) return !groupId && !subGroupId && !itemId;
    const lineId = lineItemId(line);
    const item = itemById.get(lineId);
    if (itemId && lineId !== itemId) return false;
    if (subGroupId && idOf(item?.subGroupId) !== subGroupId) return false;
    if (groupId) {
      const subgroup = productGroups.get(idOf(item?.subGroupId));
      const itemGroupId = idOf(subgroup?.parentId) || idOf(subgroup?._id);
      if (itemGroupId !== groupId) return false;
    }
    return true;
  };
  const personMatches = (personKey) => {
    if (!selectedPeople.length) return true;
    if (!personKey) return selectedPeople.includes('ALL');
    return selectedPeople.includes(personKey);
  };

  const eventRows = [];
  salesDocuments.forEach((document) => {
    makeEventsForSales(document, includeSales, includeReturns, invoiceById, invoiceByNumber).forEach((event) => {
      if (!lineMatchesItemFilters(event.line) || !personMatches(event.personKey)) return;
      eventRows.push(event);
    });
  });
  if (includeReturns) {
    returnDocuments.forEach((document) => {
      makeEventsForReturns(document, invoiceById, invoiceByNumber).forEach((event) => {
        if (!lineMatchesItemFilters(event.line) || !personMatches(event.personKey)) return;
        eventRows.push(event);
      });
    });
  }

  const personIds = [...new Set(eventRows.map((event) => event.personKey)
    .filter((value) => value && !value.startsWith('user:') && isValidObjectId(value)))];
  const [agents, salesPeople] = personIds.length
    ? await Promise.all([
      Agent.find({ _id: { $in: personIds } })
        .select('_id businessName firstName lastName contactId')
        .lean(),
      SalesPerson.find({ _id: { $in: personIds } })
        .select('_id name spCode')
        .lean(),
    ])
    : [[], []];
  const personById = new Map();
  agents.forEach((person) => personById.set(idOf(person._id), person));
  salesPeople.forEach((person) => personById.set(idOf(person._id), person));
  const personLabel = (key) => {
    if (!key) return 'ALL [ALL]';
    if (key.startsWith('user:')) {
      const name = text(key.slice(5)) || 'Unknown';
      return `${name} [-]`;
    }
    const record = personById.get(key);
    return record ? personRecordLabel(record) : 'Unknown [Unknown]';
  };

  const locationIds = [...new Set(eventRows.map((event) => idOf(event.document.locationId)).filter(Boolean))];
  const locations = locationIds.length
    ? await CompanyLocation.find({ _id: { $in: locationIds } })
      .select('_id name businessPrintName')
      .lean()
    : [];
  const locationNameById = new Map(locations.map((location) => [
    idOf(location._id),
    text(location.name || location.businessPrintName) || 'Unknown location',
  ]));

  const byPersonAndLocation = new Map();
  const byBillAndPerson = new Map();
  eventRows.forEach((event) => {
    const locationKey = idOf(event.document.locationId);
    const personKey = event.personKey || '';
    const key = `${locationKey}|${personKey || 'ALL'}`;
    if (!byPersonAndLocation.has(key)) {
      byPersonAndLocation.set(key, {
        _id: key,
        locationId: locationKey,
        locationName: locationNameById.get(locationKey) || 'Unknown location',
        salesPersonKey: personKey,
        salesPerson: personLabel(personKey),
        saleQty: 0,
        taxable: 0,
        returnQty: 0,
        saleValue: 0,
        returnValue: 0,
      });
    }
    const summary = byPersonAndLocation.get(key);
    if (event.isReturn) {
      summary.returnQty += event.quantity;
      summary.returnValue += event.value;
    } else {
      summary.saleQty += event.quantity;
      summary.saleValue += event.value;
    }
    summary.taxable += event.taxableValue;

    const billKey = `${idOf(event.document._id)}|${personKey || 'ALL'}`;
    if (!byBillAndPerson.has(billKey)) {
      byBillAndPerson.set(billKey, {
        _id: billKey,
        locationName: locationNameById.get(locationKey) || 'Unknown location',
        date: documentDate(event.document),
        recordType: event.isReturn ? 'Sales Return' : 'Sale',
        billNo: event.document.invoiceNo || event.document.salesInvoiceNo
          || event.document.deliveryChallanNo || event.document.salesReturnNo || '',
        salesPersonKey: personKey,
        salesPerson: personLabel(personKey),
        saleQty: 0,
        taxable: 0,
        returnQty: 0,
        saleValue: 0,
        returnValue: 0,
      });
    }
    const bill = byBillAndPerson.get(billKey);
    if (event.isReturn) {
      bill.returnQty += event.quantity;
      bill.returnValue += event.value;
      if (bill.recordType === 'Sale') bill.recordType = 'Sale and Return';
    } else {
      bill.saleQty += event.quantity;
      bill.saleValue += event.value;
      if (bill.recordType === 'Sales Return') bill.recordType = 'Sale and Return';
    }
    bill.taxable += event.taxableValue;
  });

  const finishRow = (row) => ({
    ...row,
    saleQty: r2(row.saleQty),
    taxable: r2(row.taxable),
    returnQty: r2(row.returnQty),
    netQty: r2(row.saleQty - row.returnQty),
    saleValue: r2(row.saleValue),
    returnValue: r2(row.returnValue),
    netValue: r2(row.saleValue - row.returnValue),
  });
  const generalRows = [...byPersonAndLocation.values()]
    .map(finishRow)
    .sort((a, b) => a.locationName.localeCompare(b.locationName)
      || a.salesPerson.localeCompare(b.salesPerson));
  const billRows = [...byBillAndPerson.values()]
    .map(finishRow)
    .sort((a, b) => b.date.localeCompare(a.date)
      || a.billNo.localeCompare(b.billNo)
      || a.salesPerson.localeCompare(b.salesPerson));
  const totals = (rows) => rows.reduce((result, row) => {
    result.saleQty += row.saleQty;
    result.taxable += row.taxable;
    result.returnQty += row.returnQty;
    result.netQty += row.netQty;
    result.saleValue += row.saleValue;
    result.returnValue += row.returnValue;
    result.netValue += row.netValue;
    return result;
  }, {
    saleQty: 0,
    taxable: 0,
    returnQty: 0,
    netQty: 0,
    saleValue: 0,
    returnValue: 0,
    netValue: 0,
  });
  const summaryTotals = totals(generalRows);

  return json({
    generalRows,
    billRows,
    totals: {
      saleQty: r2(summaryTotals.saleQty),
      taxable: r2(summaryTotals.taxable),
      returnQty: r2(summaryTotals.returnQty),
      netQty: r2(summaryTotals.netQty),
      saleValue: r2(summaryTotals.saleValue),
      returnValue: r2(summaryTotals.returnValue),
      netValue: r2(summaryTotals.netValue),
      salesPersons: new Set(generalRows.map((row) => row.salesPersonKey || 'ALL')).size,
    },
    skippedExchangeReturns: {
      count: skippedReturns.length,
      amount: r2(skippedReturns.reduce((sum, document) => sum + Math.abs(docValue(document)), 0)),
    },
    total: generalRows.length,
    transactionType,
  });
}

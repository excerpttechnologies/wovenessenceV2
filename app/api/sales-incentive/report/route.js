
// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { ACTIONS as PERM } from '@/lib/screenPermission';
// import { incentiveScope } from '@/lib/salesIncentiveScope';
// import { scopeFilter, dateRange, linesOf, lineNet, lineQty, r2 } from '@/lib/reports';
// import { barcodeKey } from '@/lib/barcodeValue';
// import Business from '@/models/Business';
// import CompanyLocation from '@/models/CompanyLocation';
// import SalesPerson from '@/models/SalesPerson';
// import SalesIncentive from '@/models/SalesIncentive';
// import PosInvoice from '@/models/PosInvoice';
// import PosReturn from '@/models/PosReturn';

// /* GET /api/sales-incentive/report - Incentive Sales Report tab (26-12-2026).
//    Which sales person sold incentive items, and the incentive they earned.
//    Read-only.

//    A POS sale line earns the incentive when its barcode has one in
//    Masters -> Sales Person Incentive AND either the till flagged it
//    (line.incentive saved on the bill) or the bill is dated on/after the day
//    the incentive was set. Amount type = Rs. x qty, percent = line net x %.
//    A POS return of such a line deducts the same incentive from the original
//    sales person. Sales person = line.salesPerson, else the bill's
//    salesPersonId. */

// export const runtime = 'nodejs';

// const json = (d, st = 200) => Response.json(d, { status: st });
// const s = (v) => String(v ?? '').trim();
// const idOf = (v) => s(v?._id ?? v);
// const isReturnLine = (line) => line?.isReturn === true || line?.isReturn === 1 || String(line?.isReturn).toLowerCase() === 'true';
// const lineBarcode = (line) => s(line?.barcodeNo || line?.barcode);
// const amountOf = (line) => Math.abs(lineNet({ ...line, isReturn: false }));
// const qtyOf = (line) => Math.abs(lineQty({ ...line, isReturn: false }));
// const dayStart = (value) => {
//   const d = new Date(value);
//   if (Number.isNaN(d.getTime())) return null;
//   d.setHours(0, 0, 0, 0);
//   return d;
// };
// const isoDay = (value) => {
//   const d = new Date(value);
//   return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
// };

// function incentiveFor(rule, line, net, qty) {
//   if (rule) {
//     return rule.type === 'percent'
//       ? { value: r2((net * rule.amount) / 100), rate: `${rule.amount}%` }
//       : { value: r2(rule.amount * qty), rate: `Rs. ${rule.amount}` };
//   }
//   /* incentive removed since the sale: use what the till saved (Rs.) */
//   const saved = Number(line?.incentive) || 0;
//   return { value: r2(saved * qty), rate: `Rs. ${saved}` };
// }

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);
//   await dbConnect();
//   const sp = new URL(req.url).searchParams;

//   const scoped = await incentiveScope(session, sp.get('business'), sp.get('location'), PERM.READ);
//   if (scoped.response) return scoped.response;
//   const { scope, isAll, bizMatch } = scoped;

//   const fromDate = s(sp.get('fromDate'));
//   const toDate = s(sp.get('toDate'));
//   if (!fromDate || !toDate || Number.isNaN(Date.parse(fromDate)) || Number.isNaN(Date.parse(toDate))) {
//     return json({ error: 'Valid Date From and Date To are required.' }, 400);
//   }
//   if (fromDate > toDate) return json({ error: 'Date From must not be after Date To.' }, 400);
//   const personFilter = s(sp.get('salesPerson'));

//   /* incentive rules by company + barcode (the same barcode number can exist
//      in two companies with different incentives) */
//   const rules = await SalesIncentive.find(bizMatch ? { businessId: bizMatch } : {})
//     .select('businessId barcodeNo amount type createdAt').lean();
//   const ruleByKey = new Map();
//   rules.forEach((rule) => {
//     const key = barcodeKey(rule.barcodeNo);
//     if (key) ruleByKey.set(`${idOf(rule.businessId)}|${key}`, { amount: Number(rule.amount) || 0, type: rule.type === 'percent' ? 'percent' : 'amount', since: dayStart(rule.createdAt) });
//   });

//   const base = scopeFilter({ ...scope, finYear: '' });
//   const range = dateRange(new URLSearchParams({ fromDate, toDate }), 'date');
//   const [bills, returns] = await Promise.all([
//     PosInvoice.find({ ...base, ...range }).select('businessId locationId date invoiceNo salesPersonId items').lean(),
//     PosReturn.find({ ...base, ...range }).select('businessId locationId date returnNo invoiceNo parentInvoiceId items').lean(),
//   ]);

//   const rows = [];
//   /* sales */
//   const qualifies = (line, bill) => {
//     const key = barcodeKey(lineBarcode(line));
//     if (!key) return null;
//     const rule = ruleByKey.get(`${idOf(bill.businessId)}|${key}`) || null;
//     if (Number(line?.incentive) > 0) return { rule };
//     if (rule && rule.since && dayStart(bill.date) >= rule.since) return { rule };
//     return null;
//   };
//   bills.forEach((bill) => {
//     linesOf(bill).forEach((line) => {
//       if (!line || isReturnLine(line)) return;
//       const hit = qualifies(line, bill);
//       if (!hit) return;
//       const net = amountOf(line);
//       const qty = qtyOf(line);
//       const { value, rate } = incentiveFor(hit.rule, line, net, qty);
//       rows.push({
//         kind: 'Sale',
//         date: isoDay(bill.date),
//         billNo: s(bill.invoiceNo),
//         businessId: idOf(bill.businessId),
//         locationId: idOf(bill.locationId),
//         personKey: idOf(line.salesPerson) || idOf(bill.salesPersonId),
//         billKey: String(bill._id),
//         barcodeNo: lineBarcode(line),
//         itemName: s(line.description || line.printDescription || line.itemName || line.name),
//         qty,
//         netAmount: r2(net),
//         rate,
//         incentive: value,
//       });
//     });
//   });

//   /* returns of incentive lines: deduct from the original sales person */
//   const parentIds = [...new Set(returns.map((ret) => idOf(ret.parentInvoiceId)).filter(isValidObjectId))];
//   const parents = parentIds.length
//     ? await PosInvoice.find({ _id: { $in: parentIds } }).select('businessId date salesPersonId items').lean()
//     : [];
//   const parentById = new Map(parents.map((bill) => [String(bill._id), bill]));
//   returns.forEach((ret) => {
//     const parent = parentById.get(idOf(ret.parentInvoiceId));
//     linesOf(ret).forEach((line) => {
//       const key = barcodeKey(lineBarcode(line));
//       if (!key) return;
//       const soldLine = parent ? linesOf(parent).find((l) => !isReturnLine(l) && barcodeKey(lineBarcode(l)) === key) : null;
//       const hit = soldLine && parent ? qualifies(soldLine, parent) : null;
//       if (!hit) return;
//       const net = amountOf(line);
//       const qty = qtyOf(line);
//       const { value, rate } = incentiveFor(hit.rule, soldLine, net, qty);
//       rows.push({
//         kind: 'Return',
//         date: isoDay(ret.date),
//         billNo: s(ret.returnNo || ret.invoiceNo),
//         businessId: idOf(ret.businessId),
//         locationId: idOf(ret.locationId),
//         personKey: idOf(line.salesPerson) || idOf(soldLine.salesPerson) || idOf(parent.salesPersonId),
//         billKey: '',
//         barcodeNo: lineBarcode(line),
//         itemName: s(line.description || line.itemName),
//         qty: -qty,
//         netAmount: -r2(net),
//         rate,
//         incentive: -value,
//       });
//     });
//   });

//   const filtered = personFilter
//     ? rows.filter((row) => (personFilter === 'none' ? !row.personKey : row.personKey === personFilter))
//     : rows;

//   /* names */
//   const personIds = [...new Set(filtered.map((r) => r.personKey).filter(isValidObjectId))];
//   const locIds = [...new Set(filtered.map((r) => r.locationId).filter(isValidObjectId))];
//   const bizIds = isAll ? [...new Set(filtered.map((r) => r.businessId).filter(isValidObjectId))] : [];
//   const [people, locations, companies] = await Promise.all([
//     personIds.length ? SalesPerson.find({ _id: { $in: personIds } }).select('_id name spCode').lean() : [],
//     locIds.length ? CompanyLocation.find({ _id: { $in: locIds } }).select('_id name').lean() : [],
//     bizIds.length ? Business.find({ _id: { $in: bizIds } }).select('_id name').lean() : [],
//   ]);
//   const personName = new Map(people.map((p) => [String(p._id), [s(p.name), s(p.spCode) ? `(${s(p.spCode)})` : ''].filter(Boolean).join(' ')]));
//   const locName = new Map(locations.map((l) => [String(l._id), s(l.name)]));
//   const bizName = new Map(companies.map((b) => [String(b._id), s(b.name)]));
//   const nameOf = (key) => (key ? personName.get(key) || 'Unknown Sales Person' : 'No Sales Person');

//   /* summary per sales person */
//   const byPerson = new Map();
//   filtered.forEach((row) => {
//     const key = row.personKey || '';
//     const entry = byPerson.get(key) || { personKey: key, salesPerson: nameOf(key), bills: new Set(), qty: 0, saleValue: 0, incentive: 0, returned: 0 };
//     if (row.kind === 'Sale') {
//       entry.bills.add(row.billKey);
//       entry.qty += row.qty;
//       entry.saleValue += row.netAmount;
//       entry.incentive += row.incentive;
//     } else {
//       entry.qty += row.qty;
//       entry.saleValue += row.netAmount;
//       entry.returned += -row.incentive;
//     }
//     byPerson.set(key, entry);
//   });
//   const summary = [...byPerson.values()].map((e) => ({
//     personKey: e.personKey,
//     salesPerson: e.salesPerson,
//     bills: e.bills.size,
//     qty: r2(e.qty),
//     saleValue: r2(e.saleValue),
//     incentive: r2(e.incentive),
//     returned: r2(e.returned),
//     netIncentive: r2(e.incentive - e.returned),
//   })).sort((a, b) => b.netIncentive - a.netIncentive || a.salesPerson.localeCompare(b.salesPerson));

//   const outRows = filtered
//     .sort((a, b) => a.date.localeCompare(b.date) || a.billNo.localeCompare(b.billNo))
//     .map((row) => ({
//       kind: row.kind,
//       date: row.date,
//       billNo: row.billNo,
//       company: isAll ? (bizName.get(row.businessId) || '') : undefined,
//       location: locName.get(row.locationId) || '',
//       salesPerson: nameOf(row.personKey),
//       barcodeNo: row.barcodeNo,
//       itemName: row.itemName,
//       qty: row.qty,
//       netAmount: row.netAmount,
//       rate: row.rate,
//       incentive: row.incentive,
//     }));

//   const totals = summary.reduce((t, e) => ({
//     bills: t.bills + e.bills,
//     qty: r2(t.qty + e.qty),
//     saleValue: r2(t.saleValue + e.saleValue),
//     incentive: r2(t.incentive + e.incentive),
//     returned: r2(t.returned + e.returned),
//     netIncentive: r2(t.netIncentive + e.netIncentive),
//   }), { bills: 0, qty: 0, saleValue: 0, incentive: 0, returned: 0, netIncentive: 0 });

//   return json({ summary, rows: outRows, totals, isAll });
// }






import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { ACTIONS as PERM } from '@/lib/screenPermission';
import { incentiveScope } from '@/lib/salesIncentiveScope';
import { scopeFilter, dateRange, linesOf, lineNet, lineQty, r2 } from '@/lib/reports';
import { barcodeKey } from '@/lib/barcodeValue';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import SalesPerson from '@/models/SalesPerson';
import SalesIncentive from '@/models/SalesIncentive';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';

/* GET /api/sales-incentive/report - Incentive Sales Report tab (26-12-2026).
   Which sales person sold incentive items, and the incentive they earned.
   Read-only.

   A POS sale line earns the incentive when its barcode has one in
   Masters -> Sales Person Incentive AND either the till flagged it
   (line.incentive saved on the bill) or the bill is dated on/after the day
   the incentive was set. Amount type = Rs. x qty, percent = line net x %.
   A POS return of such a line deducts the same incentive from the original
   sales person. Sales person = line.salesPerson, else the bill's
   salesPersonId. */

export const runtime = 'nodejs';

const json = (d, st = 200) => Response.json(d, { status: st });
const s = (v) => String(v ?? '').trim();
const idOf = (v) => s(v?._id ?? v);
const isReturnLine = (line) => line?.isReturn === true || line?.isReturn === 1 || String(line?.isReturn).toLowerCase() === 'true';
const lineBarcode = (line) => s(line?.barcodeNo || line?.barcode);
const amountOf = (line) => Math.abs(lineNet({ ...line, isReturn: false }));
const qtyOf = (line) => Math.abs(lineQty({ ...line, isReturn: false }));
const dayStart = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
};
const isoDay = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};

/* the line's taxable amount (before GST): the bill's net amount includes GST,
   so take it out the same way the invoice does (tax = net - net / (1 + gst%))
   (user, 31-12-2026) */
const taxableOf = (line, net) => {
  const gst = Number(String(line?.gst ?? '').replace('%', '').trim()) || 0;
  return gst > 0 ? net / (1 + gst / 100) : net;
};

function incentiveFor(rule, line, net, qty) {
  if (rule) {
    // return rule.type === 'percent'
    //   ? { value: r2((net * rule.amount) / 100), rate: `${rule.amount}%` }
    //   : { value: r2(rule.amount * qty), rate: `Rs. ${rule.amount}` };
    /* percent: on the taxable amount, before CGST / SGST / IGST (user, 31-12-2026);
       a fixed Rs. incentive is unchanged */
    return rule.type === 'percent'
      ? { value: r2((taxableOf(line, net) * rule.amount) / 100), rate: `${rule.amount}%` }
      : { value: r2(rule.amount * qty), rate: `Rs. ${rule.amount}` };
  }
  /* incentive removed since the sale: use what the till saved (Rs.) */
  const saved = Number(line?.incentive) || 0;
  return { value: r2(saved * qty), rate: `Rs. ${saved}` };
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  await dbConnect();
  const sp = new URL(req.url).searchParams;

  const scoped = await incentiveScope(session, sp.get('business'), sp.get('location'), PERM.READ);
  if (scoped.response) return scoped.response;
  const { scope, isAll, bizMatch } = scoped;

  const fromDate = s(sp.get('fromDate'));
  const toDate = s(sp.get('toDate'));
  if (!fromDate || !toDate || Number.isNaN(Date.parse(fromDate)) || Number.isNaN(Date.parse(toDate))) {
    return json({ error: 'Valid Date From and Date To are required.' }, 400);
  }
  if (fromDate > toDate) return json({ error: 'Date From must not be after Date To.' }, 400);
  const personFilter = s(sp.get('salesPerson'));

  /* incentive rules by company + barcode (the same barcode number can exist
     in two companies with different incentives) */
  const rules = await SalesIncentive.find(bizMatch ? { businessId: bizMatch } : {})
    .select('businessId barcodeNo amount type createdAt').lean();
  const ruleByKey = new Map();
  rules.forEach((rule) => {
    const key = barcodeKey(rule.barcodeNo);
    if (key) ruleByKey.set(`${idOf(rule.businessId)}|${key}`, { amount: Number(rule.amount) || 0, type: rule.type === 'percent' ? 'percent' : 'amount', since: dayStart(rule.createdAt) });
  });

  const base = scopeFilter({ ...scope, finYear: '' });
  const range = dateRange(new URLSearchParams({ fromDate, toDate }), 'date');
  const [bills, returns] = await Promise.all([
    PosInvoice.find({ ...base, ...range }).select('businessId locationId date invoiceNo salesPersonId items').lean(),
    PosReturn.find({ ...base, ...range }).select('businessId locationId date returnNo invoiceNo parentInvoiceId items').lean(),
  ]);

  const rows = [];
  /* sales */
  const qualifies = (line, bill) => {
    const key = barcodeKey(lineBarcode(line));
    if (!key) return null;
    const rule = ruleByKey.get(`${idOf(bill.businessId)}|${key}`) || null;
    if (Number(line?.incentive) > 0) return { rule };
    if (rule && rule.since && dayStart(bill.date) >= rule.since) return { rule };
    return null;
  };
  bills.forEach((bill) => {
    linesOf(bill).forEach((line) => {
      if (!line || isReturnLine(line)) return;
      const hit = qualifies(line, bill);
      if (!hit) return;
      const net = amountOf(line);
      const qty = qtyOf(line);
      const { value, rate } = incentiveFor(hit.rule, line, net, qty);
      rows.push({
        kind: 'Sale',
        date: isoDay(bill.date),
        billNo: s(bill.invoiceNo),
        businessId: idOf(bill.businessId),
        locationId: idOf(bill.locationId),
        personKey: idOf(line.salesPerson) || idOf(bill.salesPersonId),
        billKey: String(bill._id),
        barcodeNo: lineBarcode(line),
        itemName: s(line.description || line.printDescription || line.itemName || line.name),
        qty,
        netAmount: r2(net),
        taxableAmount: r2(taxableOf(line, net)), // before GST, shown beside Net Amount (31-12-2026)
        rate,
        incentive: value,
      });
    });
  });

  /* returns of incentive lines: deduct from the original sales person */
  const parentIds = [...new Set(returns.map((ret) => idOf(ret.parentInvoiceId)).filter(isValidObjectId))];
  const parents = parentIds.length
    ? await PosInvoice.find({ _id: { $in: parentIds } }).select('businessId date salesPersonId items').lean()
    : [];
  const parentById = new Map(parents.map((bill) => [String(bill._id), bill]));
  returns.forEach((ret) => {
    const parent = parentById.get(idOf(ret.parentInvoiceId));
    linesOf(ret).forEach((line) => {
      const key = barcodeKey(lineBarcode(line));
      if (!key) return;
      const soldLine = parent ? linesOf(parent).find((l) => !isReturnLine(l) && barcodeKey(lineBarcode(l)) === key) : null;
      const hit = soldLine && parent ? qualifies(soldLine, parent) : null;
      if (!hit) return;
      const net = amountOf(line);
      const qty = qtyOf(line);
      const { value, rate } = incentiveFor(hit.rule, soldLine, net, qty);
      rows.push({
        kind: 'Return',
        date: isoDay(ret.date),
        billNo: s(ret.returnNo || ret.invoiceNo),
        businessId: idOf(ret.businessId),
        locationId: idOf(ret.locationId),
        personKey: idOf(line.salesPerson) || idOf(soldLine.salesPerson) || idOf(parent.salesPersonId),
        billKey: '',
        barcodeNo: lineBarcode(line),
        itemName: s(line.description || line.itemName),
        qty: -qty,
        netAmount: -r2(net),
        taxableAmount: -r2(taxableOf(soldLine, net)), // before GST (31-12-2026)
        rate,
        incentive: -value,
      });
    });
  });

  const filtered = personFilter
    ? rows.filter((row) => (personFilter === 'none' ? !row.personKey : row.personKey === personFilter))
    : rows;

  /* names */
  const personIds = [...new Set(filtered.map((r) => r.personKey).filter(isValidObjectId))];
  const locIds = [...new Set(filtered.map((r) => r.locationId).filter(isValidObjectId))];
  const bizIds = isAll ? [...new Set(filtered.map((r) => r.businessId).filter(isValidObjectId))] : [];
  const [people, locations, companies] = await Promise.all([
    personIds.length ? SalesPerson.find({ _id: { $in: personIds } }).select('_id name spCode').lean() : [],
    locIds.length ? CompanyLocation.find({ _id: { $in: locIds } }).select('_id name').lean() : [],
    bizIds.length ? Business.find({ _id: { $in: bizIds } }).select('_id name').lean() : [],
  ]);
  const personName = new Map(people.map((p) => [String(p._id), [s(p.name), s(p.spCode) ? `(${s(p.spCode)})` : ''].filter(Boolean).join(' ')]));
  const locName = new Map(locations.map((l) => [String(l._id), s(l.name)]));
  const bizName = new Map(companies.map((b) => [String(b._id), s(b.name)]));
  const nameOf = (key) => (key ? personName.get(key) || 'Unknown Sales Person' : 'No Sales Person');

  /* summary per sales person */
  const byPerson = new Map();
  filtered.forEach((row) => {
    const key = row.personKey || '';
    const entry = byPerson.get(key) || { personKey: key, salesPerson: nameOf(key), bills: new Set(), qty: 0, saleValue: 0, incentive: 0, returned: 0 };
    if (row.kind === 'Sale') {
      entry.bills.add(row.billKey);
      entry.qty += row.qty;
      entry.saleValue += row.netAmount;
      entry.incentive += row.incentive;
    } else {
      entry.qty += row.qty;
      entry.saleValue += row.netAmount;
      entry.returned += -row.incentive;
    }
    byPerson.set(key, entry);
  });
  const summary = [...byPerson.values()].map((e) => ({
    personKey: e.personKey,
    salesPerson: e.salesPerson,
    bills: e.bills.size,
    qty: r2(e.qty),
    saleValue: r2(e.saleValue),
    incentive: r2(e.incentive),
    returned: r2(e.returned),
    netIncentive: r2(e.incentive - e.returned),
  })).sort((a, b) => b.netIncentive - a.netIncentive || a.salesPerson.localeCompare(b.salesPerson));

  const outRows = filtered
    .sort((a, b) => a.date.localeCompare(b.date) || a.billNo.localeCompare(b.billNo))
    .map((row) => ({
      kind: row.kind,
      date: row.date,
      billNo: row.billNo,
      company: isAll ? (bizName.get(row.businessId) || '') : undefined,
      location: locName.get(row.locationId) || '',
      salesPerson: nameOf(row.personKey),
      barcodeNo: row.barcodeNo,
      itemName: row.itemName,
      qty: row.qty,
      netAmount: row.netAmount,
      taxableAmount: row.taxableAmount,
      rate: row.rate,
      incentive: row.incentive,
    }));

  const totals = summary.reduce((t, e) => ({
    bills: t.bills + e.bills,
    qty: r2(t.qty + e.qty),
    saleValue: r2(t.saleValue + e.saleValue),
    incentive: r2(t.incentive + e.incentive),
    returned: r2(t.returned + e.returned),
    netIncentive: r2(t.netIncentive + e.netIncentive),
  }), { bills: 0, qty: 0, saleValue: 0, incentive: 0, returned: 0, netIncentive: 0 });

  return json({ summary, rows: outRows, totals, isAll });
}

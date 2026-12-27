import { isCashierRole } from '@/lib/roles';
// // import { isValidObjectId } from 'mongoose';
// // import dbConnect from '@/lib/db';
// // import { requireSession } from '@/lib/session';
// // import PosInvoice from '@/models/PosInvoice';
// // import PosCounter from '@/models/PosCounter';
// // import {
// //   json, num, r2, scopeOf, scopeFilter, dateRange, linesOf, lineNet,
// // } from '@/lib/reports';

// // /* /api/reports/pos-summary - read-only.

// //    Takings per cashier for a window.

// //    ---------------------------------------------------------------------------
// //    WHAT "CASHIER" MEANS HERE. PosInvoice carries no cashier or user field - it
// //    has counterId and nothing else identifying who rang the sale. The only
// //    record of a person on a till in this project is CashRegister.openedBy, and
// //    that belongs to the register session rather than to the bill.

// //    So this groups by POS COUNTER and labels the column Cashier Name, which is
// //    the closest honest reading of the data. If a cashier field is added to
// //    PosInvoice later, change the two `counterId` references below and nothing
// //    else moves.

// //    It will also report nothing at all until the POS till starts posting -
// //    PosTill issues only GET requests today, so no PosInvoice is ever written.
// //    That is why the deployed screen shows "Total Cashiers: 0" too.
// //    --------------------------------------------------------------------------- */

// // const taxableOf = (d) => r2(
// //   num(d.taxableValue) || linesOf(d).reduce((a, l) => a + lineNet(l), 0)
// // );

// // export async function GET(req) {
// //   const session = await requireSession();
// //   if (!session) return json({ error: 'Unauthorized' }, 401);

// //   const sp = new URL(req.url).searchParams;
// //   await dbConnect();

// //   const scope = scopeOf(sp);

// //   if (!sp.get('fromDate') || !sp.get('toDate')) {
// //     return json({ error: 'Date From and Date To are required.' }, 422);
// //   }

// //   const bills = await PosInvoice.find({
// //     ...scopeFilter(scope),
// //     ...dateRange(sp, 'date'),
// //   }).limit(5000).lean();

// //   /* the Casher filter is a multi-select of counters, comma-joined */
// //   const wanted = String(sp.get('counterId') || '')
// //     .split(',').map((s) => s.trim()).filter((s) => isValidObjectId(s));

// //   const counterIds = [...new Set(bills.map((b) => b.counterId).filter(Boolean).map(String))];
// //   const counters = counterIds.length
// //     ? await PosCounter.find({ _id: { $in: counterIds } }).select('counterName').lean()
// //     : [];
// //   const counterName = new Map(counters.map((c) => [String(c._id), c.counterName || '']));

// //   const acc = new Map();

// //   bills.forEach((b) => {
// //     const key = String(b.counterId || '');
// //     if (wanted.length && !wanted.includes(key)) return;

// //     if (!acc.has(key)) acc.set(key, { key, subTotal: 0, taxable: 0, net: 0 });
// //     const row = acc.get(key);

// //     const net = r2(b.totalAmount);
// //     const taxable = taxableOf(b);
// //     row.net += net;
// //     row.taxable += taxable;
// //     /* Sub Total is the net of tax figure the deployed screen prints under
// //        "Sub Total (Net Sales)" - the bill before its tax component */
// //     row.subTotal += taxable || net;
// //   });

// //   const rows = [...acc.values()].map((r) => ({
// //     _id: r.key || '(no counter)',
// //     cashierName: counterName.get(r.key) || '(unassigned)',
// //     subTotal: r2(r.subTotal),
// //     taxable: r2(r.taxable),
// //     net: r2(r.net),
// //   })).sort((a, b) => b.net - a.net);

// //   const sum = (k) => r2(rows.reduce((a, r) => a + r[k], 0));

// //   return json({
// //     tiles: {},
// //     sections: [{
// //       rows,
// //       count: rows.length,
// //       totals: { subTotal: sum('subTotal'), taxable: sum('taxable'), net: sum('net') },
// //     }],
// //     total: rows.length,
// //     pages: 1,
// //     page: 1,
// //   });
// // }



// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import PosInvoice from '@/models/PosInvoice';
// import PosCounter from '@/models/PosCounter';
// import {
//   json, num, r2, requireReportScope, scopeFilter, dateRange, linesOf, lineNet,
// } from '@/lib/reports';

// /* /api/reports/pos-summary - read-only.

//    Takings per cashier for a window.

//    ---------------------------------------------------------------------------
//    WHAT "CASHIER" MEANS HERE. PosInvoice carries no cashier or user field - it
//    has counterId and nothing else identifying who rang the sale. The only
//    record of a person on a till in this project is CashRegister.openedBy, and
//    that belongs to the register session rather than to the bill.

//    So this groups by POS COUNTER and labels the column Cashier Name, which is
//    the closest honest reading of the data. If a cashier field is added to
//    PosInvoice later, change the two `counterId` references below and nothing
//    else moves.

//    POS invoices are written by the POS till and grouped by their counter.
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
//   const denied = await screenDenial({ session, screen: SCREENS.POS_SUMMARY, action: PERM.READ, businessId: scope.businessId, label: 'the POS summary' });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   if (!sp.get('fromDate') || !sp.get('toDate')) {
//     return json({ error: 'Date From and Date To are required.' }, 422);
//   }

//   const invoiceScope = scopeFilter(scope);
//   if (scope.access?.unrestricted && !sp.get('locationId')) {
//     delete invoiceScope.locationId;
//   }
//   const filter = {
//     ...invoiceScope,
//     ...dateRange(sp, 'date'),
//   };
//   const locationId = sp.get('locationId');
//   if (locationId && isValidObjectId(locationId)) filter.locationId = locationId;

//   const bills = await PosInvoice.find(filter).limit(5000).lean();
//   /* the Cashier filter - single counter selection */
//   const counterId = sp.get('counterId');
//   const wanted = counterId && isValidObjectId(counterId) ? counterId : null;

//   const counterIds = [...new Set(bills.map((b) => b.counterId).filter(Boolean).map(String))];
//   const counters = counterIds.length
//     ? await PosCounter.find({ _id: { $in: counterIds } }).select('counterName').lean()
//     : [];
//   const counterName = new Map(counters.map((c) => [String(c._id), c.counterName || '']));

//   /* Collect all unique payment modes from all bills */
//   const paymentModesSet = new Set();
//   bills.forEach((b) => {
//     const payments = b.payments || [];
//     payments.forEach((p) => {
//       const method = String(p.method || '').trim();
//       if (method) paymentModesSet.add(method);
//     });
//     /* Handle legacy bills with billingType but no payments array */
//     if (payments.length === 0 && b.paid > 0 && b.billingType) {
//       paymentModesSet.add(String(b.billingType).trim());
//     }
//   });
//   const paymentModes = [...paymentModesSet].sort();

//   const acc = new Map();

//   bills.forEach((b) => {
//     const key = String(b.counterId || '');
//     if (wanted && key !== wanted) return;

//     if (!acc.has(key)) {
//       const paymentTotals = {};
//       paymentModes.forEach((mode) => { paymentTotals[mode] = 0; });
//       acc.set(key, { key, subTotal: 0, taxable: 0, net: 0, payments: paymentTotals });
//     }
//     const row = acc.get(key);

//     const net = r2(b.totalAmount);
//     const taxable = taxableOf(b);
//     row.net += net;
//     row.taxable += taxable;
//     /* Sub Total is the net of tax figure the deployed screen prints under
//        "Sub Total (Net Sales)" - the bill before its tax component */
//     row.subTotal += taxable || net;

//     /* Accumulate payment mode amounts */
//     const payments = b.payments || [];
//     if (payments.length > 0) {
//       payments.forEach((p) => {
//         const method = String(p.method || '').trim();
//         const amount = r2(Number(p.amount || 0));
//         if (method && row.payments[method] !== undefined) {
//           row.payments[method] += amount;
//         }
//       });
//     } else if (b.paid > 0 && b.billingType) {
//       /* Legacy bills */
//       const method = String(b.billingType).trim();
//       const amount = r2(b.paid);
//       if (method && row.payments[method] !== undefined) {
//         row.payments[method] += amount;
//       }
//     }
//   });

//   const rows = [...acc.values()].map((r) => {
//     const baseRow = {
//       _id: r.key || '(no counter)',
//       cashierName: counterName.get(r.key) || '(unassigned)',
//       subTotal: r2(r.subTotal),
//       taxable: r2(r.taxable),
//       net: r2(r.net),
//     };
//     /* Add payment mode columns */
//     paymentModes.forEach((mode) => {
//       baseRow[`payment_${mode}`] = r2(r.payments[mode] || 0);
//     });
//     return baseRow;
//   }).sort((a, b) => b.net - a.net);

//   const sum = (k) => r2(rows.reduce((a, r) => a + (r[k] || 0), 0));

//   const totals = { 
//     subTotal: sum('subTotal'), 
//     taxable: sum('taxable'), 
//     net: sum('net') 
//   };
//   /* Add payment mode totals */
//   paymentModes.forEach((mode) => {
//     totals[`payment_${mode}`] = sum(`payment_${mode}`);
//   });

//   /* Build dynamic columns including payment modes */
//   const columns = [
//     { k: 'cashierName', t: 'Cashier Name' },
//     { k: 'subTotal', t: 'Sub Total (Net Sales)', f: 'amount', total: true },
//     { k: 'taxable', t: 'Taxable Amount', f: 'amount', total: true },
//     { k: 'net', t: 'Net Amount (Grand Total)', f: 'amount', total: true },
//   ];
//   /* Add payment mode columns dynamically */
//   paymentModes.forEach((mode) => {
//     columns.push({
//       k: `payment_${mode}`,
//       t: mode,
//       f: 'amount',
//       total: true,
//     });
//   });

//   return json({
//     tiles: {},
//     sections: [{
//       rows,
//       count: rows.length,
//       totals,
//       columns, // Include dynamic columns in response
//     }],
//     total: rows.length,
//     pages: 1,
//     page: 1,
//   });
// }














// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import PosInvoice from '@/models/PosInvoice';
// import PosCounter from '@/models/PosCounter';
// import {
//   json, num, r2, scopeOf, scopeFilter, dateRange, linesOf, lineNet,
// } from '@/lib/reports';

// /* /api/reports/pos-summary - read-only.

//    Takings per cashier for a window.

//    ---------------------------------------------------------------------------
//    WHAT "CASHIER" MEANS HERE. PosInvoice carries no cashier or user field - it
//    has counterId and nothing else identifying who rang the sale. The only
//    record of a person on a till in this project is CashRegister.openedBy, and
//    that belongs to the register session rather than to the bill.

//    So this groups by POS COUNTER and labels the column Cashier Name, which is
//    the closest honest reading of the data. If a cashier field is added to
//    PosInvoice later, change the two `counterId` references below and nothing
//    else moves.

//    It will also report nothing at all until the POS till starts posting -
//    PosTill issues only GET requests today, so no PosInvoice is ever written.
//    That is why the deployed screen shows "Total Cashiers: 0" too.
//    --------------------------------------------------------------------------- */

// const taxableOf = (d) => r2(
//   num(d.taxableValue) || linesOf(d).reduce((a, l) => a + lineNet(l), 0)
// );

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const sp = new URL(req.url).searchParams;
//   await dbConnect();

//   const scope = scopeOf(sp);

//   if (!sp.get('fromDate') || !sp.get('toDate')) {
//     return json({ error: 'Date From and Date To are required.' }, 422);
//   }

//   const bills = await PosInvoice.find({
//     ...scopeFilter(scope),
//     ...dateRange(sp, 'date'),
//   }).limit(5000).lean();

//   /* the Casher filter is a multi-select of counters, comma-joined */
//   const wanted = String(sp.get('counterId') || '')
//     .split(',').map((s) => s.trim()).filter((s) => isValidObjectId(s));

//   const counterIds = [...new Set(bills.map((b) => b.counterId).filter(Boolean).map(String))];
//   const counters = counterIds.length
//     ? await PosCounter.find({ _id: { $in: counterIds } }).select('counterName').lean()
//     : [];
//   const counterName = new Map(counters.map((c) => [String(c._id), c.counterName || '']));

//   const acc = new Map();

//   bills.forEach((b) => {
//     const key = String(b.counterId || '');
//     if (wanted.length && !wanted.includes(key)) return;

//     if (!acc.has(key)) acc.set(key, { key, subTotal: 0, taxable: 0, net: 0 });
//     const row = acc.get(key);

//     const net = r2(b.totalAmount);
//     const taxable = taxableOf(b);
//     row.net += net;
//     row.taxable += taxable;
//     /* Sub Total is the net of tax figure the deployed screen prints under
//        "Sub Total (Net Sales)" - the bill before its tax component */
//     row.subTotal += taxable || net;
//   });

//   const rows = [...acc.values()].map((r) => ({
//     _id: r.key || '(no counter)',
//     cashierName: counterName.get(r.key) || '(unassigned)',
//     subTotal: r2(r.subTotal),
//     taxable: r2(r.taxable),
//     net: r2(r.net),
//   })).sort((a, b) => b.net - a.net);

//   const sum = (k) => r2(rows.reduce((a, r) => a + r[k], 0));

//   return json({
//     tiles: {},
//     sections: [{
//       rows,
//       count: rows.length,
//       totals: { subTotal: sum('subTotal'), taxable: sum('taxable'), net: sum('net') },
//     }],
//     total: rows.length,
//     pages: 1,
//     page: 1,
//   });
// }



import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { cashierHistoryOwnershipFilter, cashierHistoryReturnOwnershipFilter, posHistoryDateBounds } from '@/lib/posHistory';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import { istDateString } from '@/lib/stockAge';
import { activePosTransaction, isPosCreditMode } from '@/lib/posFinancials';
import { returnDateFilter } from '@/lib/posCombinedListing';
import PosCounter from '@/models/PosCounter';
import {
  json, num, r2, requireReportScope, scopeFilter, linesOf, lineNet,
} from '@/lib/reports';

/* POS sales and payment totals by billing counter. Refunds follow the
   processing counter recorded on the credit note or exchange invoice. */
/* Sub Total (Net Sales) - unchanged: the bill's line amounts as billed. */
const taxableOf = (d) => r2(
  num(d.taxableValue) || linesOf(d).reduce((a, l) => a + lineNet(l), 0)
);

/* TAXABLE AMOUNT (user, 08-12-2026) - the same figure the POS till shows as
   "Taxable Amt". RSP is GST-inclusive, so each line's GST is backed OUT at
   that line's own rate: tax = line - line / (1 + gst/100), taxable = lines
   - tax. Return lines count negative (lineNet signs them). Shipping and
   loyalty are not in the lines, exactly as on the till. */
const tillTaxableOf = (d) => {
  const lines = linesOf(d);
  if (!lines.length) return taxableOf(d);
  let value = 0;
  let tax = 0;
  lines.forEach((l) => {
    const amt = lineNet(l);
    const rate = num(l.gst);
    value += amt;
    tax += amt - amt / (1 + rate / 100);
  });
  return r2(r2(value) - r2(tax));
};

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await requireReportScope(session, sp);
  if (!scope.ok) return scope.response;
  const denied = await screenDenial({ session, screen: SCREENS.POS_SUMMARY, action: PERM.READ, businessId: scope.businessId, label: 'the POS summary' });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);
  if (sp.get('export') === '1' && isCashierRole(session.role)
    && await screenDenial({ session, screen: SCREENS.POS_SUMMARY, action: PERM.DOWNLOAD, businessId: scope.businessId })) {
    return json({ error: 'Export is outside Cashier permissions.' }, 403);
  }

  if (!sp.get('fromDate') || !sp.get('toDate')) {
    return json({ error: 'Date From and Date To are required.' }, 422);
  }

  const invoiceScope = scopeFilter(scope);
  if (scope.access?.unrestricted && !sp.get('locationId')) {
    delete invoiceScope.locationId;
  }
  const date = posHistoryDateBounds(session, sp.get('fromDate'), sp.get('toDate'), '23:59:59.999');
  const filter = {
    ...activePosTransaction,
    ...invoiceScope,
    date,
    ...cashierHistoryOwnershipFilter(session),
  };
  const locationId = sp.get('locationId');
  if (locationId && isValidObjectId(locationId)) filter.locationId = locationId;

  const counterId = sp.get('counterId');
  const wanted = counterId && isValidObjectId(counterId) ? counterId : null;
  const returnOwner = await cashierHistoryReturnOwnershipFilter(session);
  const [bills, returns] = await Promise.all([
    PosInvoice.find({ ...filter, ...(wanted ? { counterId: wanted } : {}) }).limit(5000).lean(),
    PosReturn.find({
      ...activePosTransaction, ...invoiceScope, ...returnDateFilter(date),
      ...(wanted ? { processedCounterId: wanted } : {}),
      $and: [returnOwner],
    }).select('processedCounterId exchangeInvoiceId date createdAt refundMode refundAmount refundPayments').lean(),
  ]);

  const linkedRefunds = new Map(returns.filter(note => note.exchangeInvoiceId
    && Number(note.refundAmount) > 0 && !isPosCreditMode(note.refundMode))
    .map(note => [String(note.exchangeInvoiceId), istDateString(note.date || note.createdAt)]));
  const refunds = [
    ...returns.map(note => ({
      counterId: note.processedCounterId,
      payments: note.refundPayments ?? [{ method: note.refundMode, amount: note.refundAmount }],
    })),
    ...bills.filter(bill => bill.exchangeRefundPayments?.length)
      .map(bill => ({ counterId: bill.counterId, payments: bill.exchangeRefundPayments })),
  ];
  const counterIds = [...new Set([...bills, ...refunds].map(b => b.counterId).filter(Boolean).map(String))];
  const counters = counterIds.length
    ? await PosCounter.find({ _id: { $in: counterIds } }).select('counterName').lean()
    : [];
  const counterName = new Map(counters.map((c) => [String(c._id), c.counterName || '']));

  /* Collect all unique payment modes from all bills */
  const paymentModesSet = new Set();
  bills.forEach((b) => {
    const payments = b.payments || [];
    payments.forEach((p) => {
      const method = String(p.method || '').trim();
      if (method) paymentModesSet.add(method);
    });
    /* Handle legacy bills with billingType but no payments array */
    if (payments.length === 0 && b.paid > 0 && b.billingType) {
      paymentModesSet.add(String(b.billingType).trim());
    }
  });
  for (const { payments } of refunds) {
    for (const payment of payments) {
      const mode = String(payment?.method || '').trim();
      if (mode && Number(payment.amount) > 0 && !isPosCreditMode(mode)) paymentModesSet.add(mode);
    }
  }
  const paymentModes = [...paymentModesSet].sort();

  const acc = new Map();

  const counterRow = (id) => {
    const key = String(id || '');
    if (!acc.has(key)) {
      const paymentTotals = {};
      paymentModes.forEach((mode) => { paymentTotals[mode] = 0; });
      acc.set(key, { key, subTotal: 0, taxable: 0, shipping: 0, net: 0, payments: paymentTotals });
    }
    return acc.get(key);
  };
  bills.forEach((b) => {
    const row = counterRow(b.counterId);
    const net = r2(b.totalAmount);
    const taxable = taxableOf(b);
    row.net += net;
    row.taxable += tillTaxableOf(b);
    row.shipping += r2(b.shipping);
    /* Sub Total is the net of tax figure the deployed screen prints under
       "Sub Total (Net Sales)" - product lines only (shipping reported separately) */
    row.subTotal += taxable || net;

    /* Accumulate payment mode amounts */
    const payments = b.payments || [];
    if (payments.length > 0) {
      payments.forEach((p) => {
        const method = String(p.method || '').trim();
        const amount = r2(Number(p.amount || 0));
        const alreadyCounted = amount < 0 && linkedRefunds.get(String(b._id)) === istDateString(b.date || b.createdAt);
        if (method && !alreadyCounted && row.payments[method] !== undefined) {
          row.payments[method] += amount;
        }
      });
    } else if (b.paid > 0 && b.billingType) {
      /* Legacy bills */
      const method = String(b.billingType).trim();
      const amount = r2(b.paid);
      if (method && row.payments[method] !== undefined) {
        row.payments[method] += amount;
      }
    }
  });

  for (const { counterId, payments } of refunds) {
    for (const payment of payments) {
      const method = String(payment?.method || '').trim();
      const amount = r2(payment?.amount);
      if (!method || amount <= 0 || isPosCreditMode(method)) continue;
      counterRow(counterId).payments[method] -= amount;
    }
  }

  const rows = [...acc.values()].map((r) => {
    const baseRow = {
      _id: r.key || '(no counter)',
      cashierName: counterName.get(r.key) || '(unassigned)',
      subTotal: r2(r.subTotal),
      taxable: r2(r.taxable),
      shipping: r2(r.shipping),
      net: r2(r.net),
    };
    /* Add payment mode columns */
    paymentModes.forEach((mode) => {
      baseRow[`payment_${mode}`] = r2(r.payments[mode] || 0);
    });
    return baseRow;
  }).sort((a, b) => b.net - a.net);

  const sum = (k) => r2(rows.reduce((a, r) => a + (r[k] || 0), 0));

  const totals = { 
    subTotal: sum('subTotal'), 
    taxable: sum('taxable'), 
    shipping: sum('shipping'),
    net: sum('net') 
  };
  /* Add payment mode totals */
  paymentModes.forEach((mode) => {
    totals[`payment_${mode}`] = sum(`payment_${mode}`);
  });

  /* Build dynamic columns including payment modes */
  const columns = [
    { k: 'cashierName', t: 'Cashier Name' },
    { k: 'subTotal', t: 'Sub Total (Net Sales)', f: 'amount', total: true },
    { k: 'taxable', t: 'Taxable Amount', f: 'amount', total: true },
    { k: 'shipping', t: 'Shipping Charges', f: 'amount', total: true },
    { k: 'net', t: 'Net Amount (Grand Total)', f: 'amount', total: true },
  ];
  /* Add payment mode columns dynamically */
  paymentModes.forEach((mode) => {
    columns.push({
      k: `payment_${mode}`,
      t: mode,
      f: 'amount',
      total: true,
    });
  });

  return json({
    tiles: {},
    sections: [{
      rows,
      count: rows.length,
      totals,
      columns, // Include dynamic columns in response
    }],
    total: rows.length,
    pages: 1,
    page: 1,
  });
}

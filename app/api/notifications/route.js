// // import { isValidObjectId } from 'mongoose';
// // import dbConnect from '@/lib/db';
// // import { requireSession } from '@/lib/session';
// // import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';

// // import Grc from '@/models/Grc';
// // import Grt from '@/models/Grt';
// // import DeliveryChallan from '@/models/DeliveryChallan';
// // import SalesReturn from '@/models/SalesReturn';
// // import IcSalesInvoice from '@/models/IcSalesInvoice';
// // import IcDeliveryChallan from '@/models/IcDeliveryChallan';
// // import IcAutoPurchaseReturn from '@/models/IcAutoPurchaseReturn';
// // import StockTransferLocation from '@/models/StockTransferLocation';
// // import StockTransferPacket from '@/models/StockTransferPacket';
// // import BarcodeSetting from '@/models/BarcodeSetting';

// // /* ==========================================================================
// //    /api/notifications - what needs attention in the current scope.

// //    DERIVED, NOT STORED. There is no notification collection and nothing
// //    writes events; each item is a live count of documents sitting in a state
// //    that needs someone to act. Same approach as /api/ledger-transaction, and
// //    for the same reason - the state already exists, it just has never been
// //    surfaced anywhere but the individual screens.

// //    The consequence worth knowing: these are OUTSTANDING WORK counters, not
// //    messages. There is nothing to mark as read - a count drops when the work
// //    behind it is done. That is deliberate. A dismissable badge would go quiet
// //    while the GRCs stayed uninvoiced.

// //    Adding a source is one entry in SOURCES.

// //    `null` on a claim field matches missing AND null in MongoDB, which is what
// //    the rest of the app relies on for its "unconverted" filters.
// //    ========================================================================== */

// // const json = (d, s = 200) => Response.json(d, { status: s });

// // /* kind: 'inbox'   someone else acted and it is now your move
// //          'pending' your own document waiting on its next step
// //          'warning' a setup gap that blocks work                          */
// // const SOURCES = [
// //   /* ------------------------------------------------------------- inbox -- */
// //   {
// //     id: 'ic-to-receive',
// //     kind: 'inbox',
// //     label: 'Inter company invoices to receive',
// //     href: '/admin/transaction/intercompanysell/auto-purchases-received',
// //     /* addressed to my business, not accepted yet. Scoped by destination
// //        rather than by owner - that is the whole point of an inbox. */
// //     where: ({ business }) => (business
// //       ? { toBusinessId: business, receivedId: null }
// //       : null),
// //     Model: IcSalesInvoice,
// //   },
// //   {
// //     id: 'ic-returns-to-accept',
// //     kind: 'inbox',
// //     label: 'Inter company returns to accept',
// //     href: '/admin/transaction/intercompanysell/salereturn',
// //     where: ({ business }) => (business
// //       ? { toBusinessId: business, icSalesReturnId: null }
// //       : null),
// //     Model: IcAutoPurchaseReturn,
// //   },
// //   {
// //     id: 'transfers-to-receive',
// //     kind: 'inbox',
// //     label: 'Stock transfers to receive',
// //     href: '/admin/transaction/stocktransfers/transferstockreceiveds',
// //     /* addressed to my LOCATION - stock transfers move between locations of
// //        one business, so the business and year still apply */
// //     where: ({ business, location, finYear }) => (location
// //       ? {
// //         toLocationId: location,
// //         receivedId: null,
// //         ...(business ? { businessId: business } : {}),
// //         ...(finYear ? { finYear } : {}),
// //       }
// //       : null),
// //     Model: StockTransferLocation,
// //   },

// //   /* ----------------------------------------------------------- pending -- */
// //   {
// //     id: 'grc-uninvoiced',
// //     kind: 'pending',
// //     label: 'Goods receipts not yet invoiced',
// //     href: '/admin/transaction/purchase/grc',
// //     where: (s) => ({ ...scope(s), purchaseInvoiceId: null }),
// //     Model: Grc,
// //   },
// //   {
// //     id: 'grt-no-debit-note',
// //     kind: 'pending',
// //     label: 'Goods returns without a debit note',
// //     href: '/admin/transaction/purchase/grt',
// //     where: (s) => ({ ...scope(s), debitNoteId: null }),
// //     Model: Grt,
// //   },
// //   {
// //     id: 'dc-uninvoiced',
// //     kind: 'pending',
// //     label: 'Delivery challans not yet invoiced',
// //     href: '/admin/transaction/sell/deliverychallan',
// //     where: (s) => ({ ...scope(s), salesInvoiceId: null }),
// //     Model: DeliveryChallan,
// //   },
// //   {
// //     id: 'sales-return-no-credit-note',
// //     kind: 'pending',
// //     label: 'Sales returns without a credit note',
// //     href: '/admin/transaction/sell/salereturn',
// //     where: (s) => ({ ...scope(s), creditNoteId: null }),
// //     Model: SalesReturn,
// //   },
// //   {
// //     id: 'ic-dc-uninvoiced',
// //     kind: 'pending',
// //     label: 'Inter company challans not yet invoiced',
// //     href: '/admin/transaction/intercompanysell/deliverychallan',
// //     where: (s) => ({ ...scope(s), icSalesInvoiceId: null }),
// //     Model: IcDeliveryChallan,
// //   },
// //   {
// //     id: 'packets-unconsolidated',
// //     kind: 'pending',
// //     label: 'Stock packets not despatched',
// //     href: '/admin/transaction/stocktransfers/transferstockpacket',
// //     /* packets are scoped by business + year only, matching their own route */
// //     where: ({ business, finYear }) => ({
// //       ...(business ? { businessId: business } : {}),
// //       ...(finYear ? { finYear } : {}),
// //       stockTransferLocationId: null,
// //     }),
// //     Model: StockTransferPacket,
// //   },
// // ];

// // function scope({ business, location, businessFilter, locationFilter, finYear }) {
// //   return {
// //     ...(businessFilter ? { businessId: businessFilter } : business ? { businessId: business } : {}),
// //     ...(locationFilter ? { locationId: locationFilter } : location ? { locationId: location } : {}),
// //     ...(finYear ? { finYear } : {}),
// //   };
// // }

// // export async function GET(req) {
// //   const session = await requireSession();
// //   if (!session) return json({ error: 'Unauthorized' }, 401);

// //   const sp = new URL(req.url).searchParams;
// //   const b = sp.get('business');
// //   const l = sp.get('location');

// //   await dbConnect();

// //   const authScope = await resolveAuthorizedScope(session, { businessId: b, locationId: l });
// //   if (!authScope.ok) return scopeErrorResponse(authScope);

// //   const ctx = {
// //     business: authScope.businessId || null,
// //     location: authScope.locationId || null,
// //     businessFilter: authScope.businessFilter,
// //     locationFilter: authScope.locationFilter,
// //     finYear: sp.get('finYear') || '',
// //   };

// //   const counted = await Promise.all(SOURCES.map(async (s) => {
// //     const filter = s.where(ctx);
// //     /* a source with nothing to scope against is skipped rather than counted
// //        across every tenant - an inbox with no location is not "everyone's" */
// //     if (!filter) return null;
// //     try {
// //       const count = await s.Model.countDocuments(filter);
// //       return count > 0
// //         ? { id: s.id, kind: s.kind, label: s.label, href: s.href, count }
// //         : null;
// //     } catch {
// //       /* one broken source must not take the whole bell down */
// //       return null;
// //     }
// //   }));

// //   const items = counted.filter(Boolean);

// //   /* Setup warning: barcode generation refuses to run without a Barcode
// //      Setting whose effective/expiry window covers today, and the failure is
// //      only visible once you are already on that screen. */
// //   if (ctx.business) {
// //     try {
// //       const today = new Date();
// //       const active = await BarcodeSetting.countDocuments({
// //         businessId: ctx.business,
// //         ...(ctx.finYear ? { finYear: ctx.finYear } : {}),
// //         effectiveDate: { $lte: today },
// //         expiryDate: { $gte: today },
// //       });
// //       if (!active) {
// //         items.push({
// //           id: 'no-active-barcode-setting',
// //           kind: 'warning',
// //           label: 'No barcode setting covers today - generation is blocked',
// //           href: '/admin/setting/barcodesetting',
// //           count: 1,
// //         });
// //       }
// //     } catch { /* leave the warning off rather than fail the request */ }
// //   }

// //   const order = { inbox: 0, warning: 1, pending: 2 };
// //   items.sort((x, y) => order[x.kind] - order[y.kind] || y.count - x.count);

// //   return json({
// //     total: items.reduce((a, i) => a + i.count, 0),
// //     /* What the badge shows: how many documents are actually waiting on you,
// //        plus any setup warning. Deliberately excludes 'pending' - uninvoiced
// //        GRCs are normal business, and counting them would leave the badge red
// //        permanently, which is the same as it meaning nothing. */
// //     actionable: items
// //       .filter((i) => i.kind !== 'pending')
// //       .reduce((a, i) => a + i.count, 0),
// //     items,
// //   });
// // }



// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';

// import Grc from '@/models/Grc';
// import Grt from '@/models/Grt';
// import DeliveryChallan from '@/models/DeliveryChallan';
// import SalesReturn from '@/models/SalesReturn';
// import IcSalesInvoice from '@/models/IcSalesInvoice';
// import IcDeliveryChallan from '@/models/IcDeliveryChallan';
// import IcAutoPurchaseReturn from '@/models/IcAutoPurchaseReturn';
// import StockTransferLocation from '@/models/StockTransferLocation';
// import StockTransferPacket from '@/models/StockTransferPacket';
// import BarcodeSetting from '@/models/BarcodeSetting';
// import PosStockAlert from '@/models/PosStockAlert';
// import { unreadPosAlertFilter } from '@/lib/posStockAlerts';

// /* ==========================================================================
//    /api/notifications - what needs attention in the current scope.

//    DERIVED, NOT STORED. There is no notification collection and nothing
//    writes events; each item is a live count of documents sitting in a state
//    that needs someone to act. Same approach as /api/ledger-transaction, and
//    for the same reason - the state already exists, it just has never been
//    surfaced anywhere but the individual screens.

//    The consequence worth knowing: these are OUTSTANDING WORK counters, not
//    messages. There is nothing to mark as read - a count drops when the work
//    behind it is done. That is deliberate. A dismissable badge would go quiet
//    while the GRCs stayed uninvoiced.

//    Adding a source is one entry in SOURCES.

//    `null` on a claim field matches missing AND null in MongoDB, which is what
//    the rest of the app relies on for its "unconverted" filters.
//    ========================================================================== */

// const json = (d, s = 200) => Response.json(d, { status: s });

// /* kind: 'inbox'   someone else acted and it is now your move
//          'pending' your own document waiting on its next step
//          'warning' a setup gap that blocks work                          */
// const SOURCES = [
//   /* ------------------------------------------------------------- inbox -- */
//   {
//     id: 'ic-to-receive',
//     kind: 'inbox',
//     label: 'Inter company invoices to receive',
//     href: '/admin/transaction/intercompanysell/auto-purchases-received',
//     /* addressed to my business, not accepted yet. Scoped by destination
//        rather than by owner - that is the whole point of an inbox. */
//     where: ({ business }) => (business
//       ? { toBusinessId: business, receivedId: null }
//       : null),
//     Model: IcSalesInvoice,
//   },
//   {
//     id: 'ic-returns-to-accept',
//     kind: 'inbox',
//     label: 'Inter company returns to accept',
//     href: '/admin/transaction/intercompanysell/salereturn',
//     where: ({ business }) => (business
//       ? { toBusinessId: business, icSalesReturnId: null }
//       : null),
//     Model: IcAutoPurchaseReturn,
//   },
//   {
//     id: 'transfers-to-receive',
//     kind: 'inbox',
//     label: 'Stock transfers to receive',
//     href: '/admin/transaction/stocktransfers/transferstockreceiveds',
//     /* addressed to my LOCATION - stock transfers move between locations of
//        one business, so the business and year still apply */
//     where: ({ business, location, finYear }) => (location
//       ? {
//         toLocationId: location,
//         receivedId: null,
//         ...(business ? { businessId: business } : {}),
//         ...(finYear ? { finYear } : {}),
//       }
//       : null),
//     Model: StockTransferLocation,
//   },

//   /* ----------------------------------------------------------- pending -- */
//   {
//     id: 'grc-uninvoiced',
//     kind: 'pending',
//     label: 'Goods receipts not yet invoiced',
//     href: '/admin/transaction/purchase/grc',
//     where: (s) => ({ ...scope(s), purchaseInvoiceId: null }),
//     Model: Grc,
//   },
//   {
//     id: 'grt-no-debit-note',
//     kind: 'pending',
//     label: 'Goods returns without a debit note',
//     href: '/admin/transaction/purchase/grt',
//     where: (s) => ({ ...scope(s), debitNoteId: null }),
//     Model: Grt,
//   },
//   {
//     id: 'dc-uninvoiced',
//     kind: 'pending',
//     label: 'Delivery challans not yet invoiced',
//     href: '/admin/transaction/sell/deliverychallan',
//     where: (s) => ({ ...scope(s), salesInvoiceId: null }),
//     Model: DeliveryChallan,
//   },
//   {
//     id: 'sales-return-no-credit-note',
//     kind: 'pending',
//     label: 'Sales returns without a credit note',
//     href: '/admin/transaction/sell/salereturn',
//     where: (s) => ({ ...scope(s), creditNoteId: null }),
//     Model: SalesReturn,
//   },
//   {
//     id: 'ic-dc-uninvoiced',
//     kind: 'pending',
//     label: 'Inter company challans not yet invoiced',
//     href: '/admin/transaction/intercompanysell/deliverychallan',
//     where: (s) => ({ ...scope(s), icSalesInvoiceId: null }),
//     Model: IcDeliveryChallan,
//   },
//   {
//     id: 'packets-unconsolidated',
//     kind: 'pending',
//     label: 'Stock packets not despatched',
//     href: '/admin/transaction/stocktransfers/transferstockpacket',
//     /* packets are scoped by business + year only, matching their own route */
//     where: ({ business, finYear }) => ({
//       ...(business ? { businessId: business } : {}),
//       ...(finYear ? { finYear } : {}),
//       stockTransferLocationId: null,
//     }),
//     Model: StockTransferPacket,
//   },
// ];

// function scope({ business, location, businessFilter, locationFilter, finYear }) {
//   return {
//     ...(businessFilter ? { businessId: businessFilter } : business ? { businessId: business } : {}),
//     ...(locationFilter ? { locationId: locationFilter } : location ? { locationId: location } : {}),
//     ...(finYear ? { finYear } : {}),
//   };
// }

// export async function GET(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const sp = new URL(req.url).searchParams;
//   const b = sp.get('business');
//   const l = sp.get('location');

//   await dbConnect();

//   const authScope = await resolveAuthorizedScope(session, { businessId: b, locationId: l });
//   if (!authScope.ok) return scopeErrorResponse(authScope);

//   const ctx = {
//     business: authScope.businessId || null,
//     location: authScope.locationId || null,
//     businessFilter: authScope.businessFilter,
//     locationFilter: authScope.locationFilter,
//     finYear: sp.get('finYear') || '',
//   };

//   const counted = await Promise.all(SOURCES.map(async (s) => {
//     const filter = s.where(ctx);
//     /* a source with nothing to scope against is skipped rather than counted
//        across every tenant - an inbox with no location is not "everyone's" */
//     if (!filter) return null;
//     try {
//       const count = await s.Model.countDocuments(filter);
//       return count > 0
//         ? { id: s.id, kind: s.kind, label: s.label, href: s.href, count }
//         : null;
//     } catch {
//       /* one broken source must not take the whole bell down */
//       return null;
//     }
//   }));

//   const items = counted.filter(Boolean);

//   /* Setup warning: barcode generation refuses to run without a Barcode
//      Setting whose effective/expiry window covers today, and the failure is
//      only visible once you are already on that screen. */
//   if (ctx.business) {
//     try {
//       const today = new Date();
//       const active = await BarcodeSetting.countDocuments({
//         businessId: ctx.business,
//         ...(ctx.finYear ? { finYear: ctx.finYear } : {}),
//         effectiveDate: { $lte: today },
//         expiryDate: { $gte: today },
//       });
//       if (!active) {
//         items.push({
//           id: 'no-active-barcode-setting',
//           kind: 'warning',
//           label: 'No barcode setting covers today - generation is blocked',
//           href: '/admin/setting/barcodesetting',
//           count: 1,
//         });
//       }
//     } catch { /* leave the warning off rather than fail the request */ }
//   }

//   /* Cashier Stock − / + presses on the POS till (Admin / Super Admin only).
//      Unlike everything above these are stored messages with a per-admin read
//      list - see models/PosStockAlert.js. Returned separately as `alerts` so
//      the bell can list each one and offer "mark read". */
//   let alerts = [];
//   let alertsUnread = 0;
//   try {
//     const alertFilter = await unreadPosAlertFilter(session);
//     if (alertFilter) {
//       const [rows, n] = await Promise.all([
//         PosStockAlert.find(alertFilter).sort({ createdAt: -1 }).limit(30)
//           .select('userName barcode itemCode description unit qtyBefore qtyAfter change presses createdAt')
//           .lean(),
//         PosStockAlert.countDocuments(alertFilter),
//       ]);
//       alerts = rows.map((a) => ({ ...a, _id: String(a._id) }));
//       alertsUnread = n;
//     }
//   } catch { /* the bell still works without the alert list */ }

//   const order = { inbox: 0, warning: 1, pending: 2 };
//   items.sort((x, y) => order[x.kind] - order[y.kind] || y.count - x.count);

//   return json({
//     total: items.reduce((a, i) => a + i.count, 0) + alertsUnread,
//     /* What the badge shows: how many documents are actually waiting on you,
//        plus any setup warning. Deliberately excludes 'pending' - uninvoiced
//        GRCs are normal business, and counting them would leave the badge red
//        permanently, which is the same as it meaning nothing. */
//     actionable: items
//       .filter((i) => i.kind !== 'pending')
//       .reduce((a, i) => a + i.count, 0) + alertsUnread,
//     items,
//     alerts,
//     alertsUnread,
//   });
// }




import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';

import Grc from '@/models/Grc';
import Grt from '@/models/Grt';
import DeliveryChallan from '@/models/DeliveryChallan';
import SalesReturn from '@/models/SalesReturn';
import IcSalesInvoice from '@/models/IcSalesInvoice';
import IcDeliveryChallan from '@/models/IcDeliveryChallan';
import IcAutoPurchaseReturn from '@/models/IcAutoPurchaseReturn';
import StockTransferLocation from '@/models/StockTransferLocation';
import StockTransferPacket from '@/models/StockTransferPacket';
import BarcodeSetting from '@/models/BarcodeSetting';
import PosStockAlert from '@/models/PosStockAlert';
import StockAdjustment from '@/models/StockAdjustment';
import { unreadPosAlertFilter } from '@/lib/posStockAlerts';
import { CORRECTION_STATUS, isApproverRole } from '@/lib/stockCorrection';

/* ==========================================================================
   /api/notifications - what needs attention in the current scope.

   DERIVED, NOT STORED. There is no notification collection and nothing
   writes events; each item is a live count of documents sitting in a state
   that needs someone to act. Same approach as /api/ledger-transaction, and
   for the same reason - the state already exists, it just has never been
   surfaced anywhere but the individual screens.

   The consequence worth knowing: these are OUTSTANDING WORK counters, not
   messages. There is nothing to mark as read - a count drops when the work
   behind it is done. That is deliberate. A dismissable badge would go quiet
   while the GRCs stayed uninvoiced.

   Adding a source is one entry in SOURCES.

   `null` on a claim field matches missing AND null in MongoDB, which is what
   the rest of the app relies on for its "unconverted" filters.
   ========================================================================== */

const json = (d, s = 200) => Response.json(d, { status: s });

/* kind: 'inbox'   someone else acted and it is now your move
         'pending' your own document waiting on its next step
         'warning' a setup gap that blocks work                          */
const SOURCES = [
  /* ------------------------------------------------------------- inbox -- */
  {
    id: 'ic-to-receive',
    kind: 'inbox',
    label: 'Inter company invoices to receive',
    href: '/admin/transaction/intercompanysell/auto-purchases-received',
    /* addressed to my business, not accepted yet. Scoped by destination
       rather than by owner - that is the whole point of an inbox. */
    where: ({ business }) => (business
      ? { toBusinessId: business, receivedId: null }
      : null),
    Model: IcSalesInvoice,
  },
  {
    id: 'ic-returns-to-accept',
    kind: 'inbox',
    label: 'Inter company returns to accept',
    href: '/admin/transaction/intercompanysell/salereturn',
    where: ({ business }) => (business
      ? { toBusinessId: business, icSalesReturnId: null }
      : null),
    Model: IcAutoPurchaseReturn,
  },
  {
    id: 'transfers-to-receive',
    kind: 'inbox',
    label: 'Stock transfers to receive',
    href: '/admin/transaction/stocktransfers/transferstockreceiveds',
    /* addressed to my LOCATION - stock transfers move between locations of
       one business, so the business and year still apply */
    where: ({ business, location, finYear }) => (location
      ? {
        toLocationId: location,
        receivedId: null,
        ...(business ? { businessId: business } : {}),
        ...(finYear ? { finYear } : {}),
      }
      : null),
    Model: StockTransferLocation,
  },

  /* ----------------------------------------------------------- pending -- */
  {
    id: 'grc-uninvoiced',
    kind: 'pending',
    label: 'Goods receipts not yet invoiced',
    href: '/admin/transaction/purchase/grc',
    where: (s) => ({ ...scope(s), purchaseInvoiceId: null }),
    Model: Grc,
  },
  {
    id: 'grt-no-debit-note',
    kind: 'pending',
    label: 'Goods returns without a debit note',
    href: '/admin/transaction/purchase/grt',
    where: (s) => ({ ...scope(s), debitNoteId: null }),
    Model: Grt,
  },
  {
    id: 'dc-uninvoiced',
    kind: 'pending',
    label: 'Delivery challans not yet invoiced',
    href: '/admin/transaction/sell/deliverychallan',
    where: (s) => ({ ...scope(s), salesInvoiceId: null }),
    Model: DeliveryChallan,
  },
  {
    id: 'sales-return-no-credit-note',
    kind: 'pending',
    label: 'Sales returns without a credit note',
    href: '/admin/transaction/sell/salereturn',
    where: (s) => ({ ...scope(s), creditNoteId: null }),
    Model: SalesReturn,
  },
  {
    id: 'ic-dc-uninvoiced',
    kind: 'pending',
    label: 'Inter company challans not yet invoiced',
    href: '/admin/transaction/intercompanysell/deliverychallan',
    where: (s) => ({ ...scope(s), icSalesInvoiceId: null }),
    Model: IcDeliveryChallan,
  },
  {
    id: 'packets-unconsolidated',
    kind: 'pending',
    label: 'Stock packets not despatched',
    href: '/admin/transaction/stocktransfers/transferstockpacket',
    /* packets are scoped by business + year only, matching their own route */
    where: ({ business, finYear }) => ({
      ...(business ? { businessId: business } : {}),
      ...(finYear ? { finYear } : {}),
      stockTransferLocationId: null,
    }),
    Model: StockTransferPacket,
  },
];

function scope({ business, location, businessFilter, locationFilter, finYear }) {
  return {
    ...(businessFilter ? { businessId: businessFilter } : business ? { businessId: business } : {}),
    ...(locationFilter ? { locationId: locationFilter } : location ? { locationId: location } : {}),
    ...(finYear ? { finYear } : {}),
  };
}

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  const b = sp.get('business');
  const l = sp.get('location');

  await dbConnect();

  const authScope = await resolveAuthorizedScope(session, { businessId: b, locationId: l });
  if (!authScope.ok) return scopeErrorResponse(authScope);

  const ctx = {
    business: authScope.businessId || null,
    location: authScope.locationId || null,
    businessFilter: authScope.businessFilter,
    locationFilter: authScope.locationFilter,
    finYear: sp.get('finYear') || '',
  };

  const counted = await Promise.all(SOURCES.map(async (s) => {
    const filter = s.where(ctx);
    /* a source with nothing to scope against is skipped rather than counted
       across every tenant - an inbox with no location is not "everyone's" */
    if (!filter) return null;
    try {
      const count = await s.Model.countDocuments(filter);
      return count > 0
        ? { id: s.id, kind: s.kind, label: s.label, href: s.href, count }
        : null;
    } catch {
      /* one broken source must not take the whole bell down */
      return null;
    }
  }));

  const items = counted.filter(Boolean);

  /* Setup warning: barcode generation refuses to run without a Barcode
     Setting whose effective/expiry window covers today, and the failure is
     only visible once you are already on that screen. */
  if (ctx.business) {
    try {
      const today = new Date();
      const active = await BarcodeSetting.countDocuments({
        businessId: ctx.business,
        ...(ctx.finYear ? { finYear: ctx.finYear } : {}),
        effectiveDate: { $lte: today },
        expiryDate: { $gte: today },
      });
      if (!active) {
        items.push({
          id: 'no-active-barcode-setting',
          kind: 'warning',
          label: 'No barcode setting covers today - generation is blocked',
          href: '/admin/setting/barcodesetting',
          count: 1,
        });
      }
    } catch { /* leave the warning off rather than fail the request */ }
  }

  /* Cashier Stock − / + presses on the POS till (Admin / Super Admin only).
     Unlike everything above these are stored messages with a per-admin read
     list - see models/PosStockAlert.js. Returned separately as `alerts` so
     the bell can list each one and offer "mark read". */
  let alerts = [];
  let alertsUnread = 0;
  try {
    const alertFilter = await unreadPosAlertFilter(session);
    if (alertFilter) {
      const [rows, n] = await Promise.all([
        PosStockAlert.find(alertFilter).sort({ updatedAt: -1 }).limit(30)
          .select('userName barcode itemCode description unit qtyBefore qtyAfter change presses plusQty minusQty createdAt updatedAt')
          .lean(),
        PosStockAlert.countDocuments(alertFilter),
      ]);
      alerts = rows.map((a) => ({ ...a, _id: String(a._id) }));
      alertsUnread = n;
    }
  } catch { /* the bell still works without the alert list */ }

  /* Pending Stock Correction approvals (> 0.24 MTR addition or reduction).
     Visible to authorized Admin / Super Admin users within the active scope. */
  let stockCorrections = [];
  let stockCorrectionsCount = 0;
  if (isApproverRole(session.role)) {
    try {
      const scFilter = {
        status: CORRECTION_STATUS.PENDING_APPROVAL,
        ...(ctx.businessFilter ? { businessId: ctx.businessFilter } : ctx.business ? { businessId: ctx.business } : {}),
        ...(ctx.locationFilter ? { locationId: ctx.locationFilter } : ctx.location ? { locationId: ctx.location } : {}),
      };
      const [scRows, scCount] = await Promise.all([
        StockAdjustment.find(scFilter)
          .sort({ createdAt: -1 })
          .limit(20)
          .select('adjustmentNo type adjustmentReason salesPersonName createdBy createdByUserId createdAt totalAddedMtr totalReducedMtr items businessId locationId status')
          .lean(),
        StockAdjustment.countDocuments(scFilter),
      ]);
      stockCorrections = scRows.map((c) => {
        const first = Array.isArray(c.items) && c.items[0] ? c.items[0] : {};
        return {
          _id: String(c._id),
          adjustmentNo: c.adjustmentNo || '',
          type: c.type || '',
          adjustmentReason: c.adjustmentReason || '',
          salesPersonName: c.salesPersonName || '',
          createdBy: c.createdBy || '',
          createdByUserId: c.createdByUserId || '',
          createdAt: c.createdAt,
          totalAddedMtr: Number(c.totalAddedMtr || 0),
          totalReducedMtr: Number(c.totalReducedMtr || 0),
          barcodeNo: first.barcodeNo || '',
          itemCode: first.itemCode || '',
          printDescription: first.printDescription || first.itemName || '',
          imageUrl: first.imageUrl || '',
          uom: first.uom || '',
          originalStock: first.originalStock ?? null,
          physicalStock: first.physicalStock ?? first.correctedStock ?? null,
          correctionDifference: first.correctionDifference ?? 0,
          itemCount: Array.isArray(c.items) ? c.items.length : 0,
          status: c.status,
          href: '/admin/inventory/stock-adjustment?status=Pending+Approval',
        };
      });
      stockCorrectionsCount = scCount;
    } catch { /* leave empty rather than failing the bell */ }
  }

  const order = { inbox: 0, warning: 1, pending: 2 };
  items.sort((x, y) => order[x.kind] - order[y.kind] || y.count - x.count);

  return json({
    total: items.reduce((a, i) => a + i.count, 0) + alertsUnread + stockCorrectionsCount,
    /* What the badge shows: how many documents are actually waiting on you,
       plus any setup warning. Deliberately excludes 'pending' - uninvoiced
       GRCs are normal business, and counting them would leave the badge red
       permanently, which is the same as it meaning nothing. */
    actionable: items
      .filter((i) => i.kind !== 'pending')
      .reduce((a, i) => a + i.count, 0) + alertsUnread + stockCorrectionsCount,
    items,
    alerts,
    alertsUnread,
    stockCorrections,
    stockCorrectionsCount,
  });
}

// import { cashierScanUnit, cashierBarcode } from '@/lib/cashierData';
// import { isCashierRole } from '@/lib/roles';
// import { cashierHistoryOwnershipFilter } from '@/lib/posHistory';
// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import PosInvoice from '@/models/PosInvoice';
// import PosReturn from '@/models/PosReturn';
// import { returnedQtyByBarcode } from '@/lib/posReturn';
// import { barcodeKey } from '@/lib/barcodeValue';
// import { can, PERMISSIONS, requireUser } from '@/lib/rbac';
// import { handler, json } from '@/lib/apiError';
// import { scanBarcode, shape, barcodeCandidates, linesAnswering, InventoryError, SCAN_ERRORS } from '@/lib/inventory';
// import { screenDenial, screenDenialAny, screenDenialAnyAction, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
// import { PENDING_DC_STOCK } from '@/lib/interStoreStockAvailability';

// const NON_POS_SCAN_SCREENS = [
//   SCREENS.GRC,
//   SCREENS.GRT,
//   SCREENS.BARCODE_ITEM,
//   SCREENS.PRINT_LABEL,
//   SCREENS.MASTER_STOCK_REPORT,
//   SCREENS.ITEM,
//   SCREENS.STOCK_ADJUSTMENT,
//   SCREENS.BARCODE_SPLIT,
//   SCREENS.BARCODE_MERGE,
//   SCREENS.TRANSFER_PACKET,
//   SCREENS.TRANSFER_LOCATION,
//   SCREENS.TRANSFER_RECEIVED,
//   SCREENS.IC_DELIVERY_CHALLAN,
//   SCREENS.IC_RECEIVE_DELIVERY_CHALLAN,
//   SCREENS.SELL_DELIVERY_CHALLAN,
//   SCREENS.DELIVERY,
//   SCREENS.DISPATCH,
// ];

// /* POST /api/barcode/scan
//    { code, business, location, intent, invoiceId, transferId, scanned: [] }

//    The one endpoint every scanner in the app talks to - the till, the stock
//    transfer screen, receiving and returns. Keeping it single means the rules
//    about what a barcode may be used for cannot drift between screens, and a
//    new screen gets all of them for free.

//    Answers 200 with the resolved unit, or a 4xx carrying a `code` from
//    SCAN_ERRORS and a message written for the person holding the scanner. The
//    screen shows the message and, for a hard failure, beeps - it never has to
//    interpret the reason itself.

//    GET is deliberately not offered: a scan is a lookup with an intent and a
//    list of what is already on the document, which does not belong in a URL. */

// export const POST = handler(async (req) => {
//   const session = await requireUser();
//   const cashier = isCashierRole(session.role);
//   const body = await req.json().catch(() => ({}));
//   await dbConnect();

//   const {
//     code, business, location, intent = 'LOOKUP',
//     invoiceId = null, transferId = null, scanned = [],
//   } = body || {};

//   const scope = await resolveAuthorizedScope(session, {
//     businessId: business,
//     locationId: location,
//     requireLocation: cashier,
//   });
//   if (!scope.ok) return scopeErrorResponse(scope);

//   /* Roles & Permissions (17-10-2026): ONLY the POS till's scans - a sale
//      (SELL) or an exchange (POS_RETURN) - answer to the POS screen: Read,
//      Create OR Update lets them through. Every other intent (LOOKUP, TRANSFER,
//      ...) is used by other screens and is not checked here, exactly as before. */
//   if (intent === 'SELL' || intent === 'POS_RETURN') {
//     const allowedScreens = intent === 'POS_RETURN'
//       ? [SCREENS.POS_RETURN, SCREENS.POS]
//       : [SCREENS.POS];
//     const denied = await screenDenialAnyAction({
//       session,
//       screens: allowedScreens,
//       actions: cashier && intent === 'SELL' ? [PERM.READ, PERM.CREATE] : [PERM.READ, PERM.CREATE, PERM.UPDATE],
//       businessId: scope.businessId || business,
//       label: intent === 'POS_RETURN' ? 'POS Return' : 'POS',
//     });
//     if (denied) return json({ error: denied.message, code: denied.code }, 403);
//   } else if (cashier) {
//     const denied = intent !== 'LOOKUP' || await screenDenialAnyAction({
//       session, screens: [SCREENS.POS_RETURN], actions: [PERM.READ, PERM.CREATE],
//       businessId: scope.businessId, label: 'POS Return',
//     });
//     if (denied) return json({ error: 'This scan is outside Cashier permissions.' }, 403);
//   } else {
//     const denied = await screenDenialAnyAction({
//       session,
//       screens: NON_POS_SCAN_SCREENS,
//       actions: [PERM.READ, PERM.CREATE, PERM.UPDATE],
//       businessId: scope.businessId || business,
//       label: 'barcode scan',
//     });
//     if (denied) return json({ error: denied.message, code: denied.code }, 403);
//   }

//   let allowInvoiceReturn = false;
//   let verifiedReturnableQty = null;
//   let returnInvoice = null;
//   if (intent === 'POS_RETURN' && cashier) {
//     const denied = await screenDenial({
//       session, screen: SCREENS.POS_RETURN, action: PERM.CREATE,
//       businessId: scope.businessId, label: 'POS returns',
//     });
//     if (denied || !can(session, PERMISSIONS.POS_RETURN)) {
//       return json({ error: denied?.message || 'You do not have permission to process POS exchanges.', code: denied?.code || 'FORBIDDEN' }, 403);
//     }
//   }
//   if (intent === 'POS_RETURN' && cashier && !isValidObjectId(invoiceId)) {
//     return json({ error: 'Select a POS invoice before scanning the return.' }, 422);
//   }
//   if (intent === 'POS_RETURN' && invoiceId && isValidObjectId(invoiceId)) {
//     returnInvoice = await PosInvoice.findOne({
//       _id: invoiceId,
//       ...cashierHistoryOwnershipFilter(session),
//       ...(cashier ? { businessId: scope.businessId, locationId: scope.locationId } : {}),
//     }).select('businessId items').lean();
//     const inv = returnInvoice;
//     if (cashier && !inv) return json({ error: 'The POS invoice is unavailable at this location.' }, 404);
//     if (inv) {
//       const soldLinesList = (inv.items || []).filter((l) => l && !l.isReturn && l.barcodeNo);
//       const candidates = await barcodeCandidates([code], {
//         businessId: scope.businessId || business || inv.businessId,
//         lines: soldLinesList,
//       });
//       const matchedLines = linesAnswering(soldLinesList, code, candidates);
//       if (matchedLines.length > 0) {
//         const canonicalKey = barcodeKey(matchedLines[0].barcodeNo);
//         const soldQty = soldLinesList.reduce((sum, l) => (
//           barcodeKey(l.barcodeNo) === canonicalKey ? sum + (Number(l.qty) || 0) : sum
//         ), 0);
//         const prior = await PosReturn.find({ parentInvoiceId: inv._id }).select('items invoiceNo').lean();
//         const { qtyByKey, docsByKey } = returnedQtyByBarcode(prior);
//         const returned = canonicalKey ? (qtyByKey.get(canonicalKey) || 0) : 0;
//         const avail = Math.max(0, Math.round((soldQty - returned) * 1000) / 1000);
//         if (avail <= 0.0005) {
//           const priorNos = (docsByKey.get(canonicalKey) || []).join(', ');
//           throw new InventoryError(
//             SCAN_ERRORS.ALREADY_RETURNED,
//             cashier ? 'This barcode was already returned in full.' : `Already returned in full: ${code}${priorNos ? ` (on ${priorNos})` : ''}.`,
//             { status: 409, barcodeNo: cashier ? cashierBarcode(matchedLines[0].barcodeNo) : code }
//           );
//         }
//         allowInvoiceReturn = true;
//         verifiedReturnableQty = avail;
//       }
//     }
//   }

//   const unit = await scanBarcode({
//     code,
//     businessId: scope.businessId || business,
//     locationId: scope.locationId || location,
//     intent,
//     invoiceId,
//     transferId,
//     alreadyScanned: Array.isArray(scanned) ? scanned : [],
//     allowInvoiceReturn,
//   }).catch(error => {
//     if (!cashier || !(error instanceof InventoryError) || error.code === PENDING_DC_STOCK) throw error;
//     throw new InventoryError(error.code, 'This barcode is unavailable for this operation at the selected location.', {
//       status: error.status,
//     });
//   });

//   /* POS_RETURN scans resolve the unit's STOCK quantity - but what caps a
//      return is the INVOICE's remaining returnable qty (sold on this bill
//      minus already returned), which can be larger or smaller than what the
//      stock row still holds. Attach it so the till's qty cap is correct. */
//   if (intent === 'POS_RETURN' && invoiceId && isValidObjectId(invoiceId) && unit) {
//     if (verifiedReturnableQty !== null) {
//       unit.returnableQty = verifiedReturnableQty;
//     } else {
//       const inv = returnInvoice;
//       if (inv) {
//         const unitCode = String(unit.barcodeNo || unit.barcodeGenerated || '').trim();
//         const key = unitCode ? barcodeKey(unitCode) : '';
//         let soldQty = 0;
//         (inv.items || []).forEach((l) => {
//           if (l && !l.isReturn && l.barcodeNo && barcodeKey(l.barcodeNo) === key) {
//             soldQty += Number(l.qty) || 0;
//           }
//         });
//         const prior = await PosReturn.find({ parentInvoiceId: inv._id }).select('items').lean();
//         const { qtyByKey } = returnedQtyByBarcode(prior);
//         const returned = key ? (qtyByKey.get(key) || 0) : 0;
//         unit.returnableQty = Math.max(0, Math.round((soldQty - returned) * 1000) / 1000);
//       }
//     }
//   }

//   void session;
//   const fullUnit = shape(unit);
//   if (cashier) {
//     const safe = cashierScanUnit({ ...fullUnit, barcodeNo: unit.barcodeNo, returnableQty: unit.returnableQty });
//     if (!safe.barcodeNo) return json({ error: 'No POS barcode number is assigned to this item.' }, 422);
//     return json({ ok: true, unit: safe });
//   }
//   if (intent === 'SELL' || intent === 'POS_RETURN') {
//     const invDenied = await screenDenialAny({
//       session,
//       screens: [
//         SCREENS.GRC,
//         SCREENS.GRT,
//         SCREENS.BARCODE_ITEM,
//         SCREENS.PRINT_LABEL,
//         SCREENS.MASTER_STOCK_REPORT,
//         SCREENS.ITEM,
//       ],
//       action: PERM.READ,
//       businessId: scope.businessId || business,
//       label: 'inventory cost details',
//     });
//     if (invDenied) {
//       const { rate, wsp, supplierId, grcId, grcNo, serialNo, batchNo, transferNo, ...posSafeUnit } = fullUnit;
//       return json({ ok: true, unit: posSafeUnit });
//     }
//   }
//   return json({ ok: true, unit: fullUnit });
// });





import { cashierScanUnit, cashierBarcode } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { cashierHistoryOwnershipFilter } from '@/lib/posHistory';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';
import { returnedQtyByBarcode } from '@/lib/posReturn';
import { barcodeKey } from '@/lib/barcodeValue';
import { can, PERMISSIONS, requireUser } from '@/lib/rbac';
import { handler, json } from '@/lib/apiError';
import { scanBarcode, shape, barcodeCandidates, linesAnswering, InventoryError, SCAN_ERRORS } from '@/lib/inventory';
import { screenDenial, screenDenialAny, screenDenialAnyAction, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { PENDING_DC_STOCK } from '@/lib/interStoreStockAvailability';
import SalesIncentive from '@/models/SalesIncentive';

const NON_POS_SCAN_SCREENS = [
  SCREENS.GRC,
  SCREENS.GRT,
  SCREENS.BARCODE_ITEM,
  SCREENS.PRINT_LABEL,
  SCREENS.MASTER_STOCK_REPORT,
  SCREENS.ITEM,
  SCREENS.STOCK_ADJUSTMENT,
  SCREENS.BARCODE_SPLIT,
  SCREENS.BARCODE_MERGE,
  SCREENS.TRANSFER_PACKET,
  SCREENS.TRANSFER_LOCATION,
  SCREENS.TRANSFER_RECEIVED,
  SCREENS.IC_DELIVERY_CHALLAN,
  SCREENS.IC_RECEIVE_DELIVERY_CHALLAN,
  SCREENS.SELL_DELIVERY_CHALLAN,
  SCREENS.DELIVERY,
  SCREENS.DISPATCH,
];

/* POST /api/barcode/scan
   { code, business, location, intent, invoiceId, transferId, scanned: [] }

   The one endpoint every scanner in the app talks to - the till, the stock
   transfer screen, receiving and returns. Keeping it single means the rules
   about what a barcode may be used for cannot drift between screens, and a
   new screen gets all of them for free.

   Answers 200 with the resolved unit, or a 4xx carrying a `code` from
   SCAN_ERRORS and a message written for the person holding the scanner. The
   screen shows the message and, for a hard failure, beeps - it never has to
   interpret the reason itself.

   GET is deliberately not offered: a scan is a lookup with an intent and a
   list of what is already on the document, which does not belong in a URL. */

export const POST = handler(async (req) => {
  const session = await requireUser();
  const cashier = isCashierRole(session.role);
  const body = await req.json().catch(() => ({}));
  await dbConnect();

  const {
    code, business, location, intent = 'LOOKUP',
    invoiceId = null, transferId = null, scanned = [],
  } = body || {};

  const scope = await resolveAuthorizedScope(session, {
    businessId: business,
    locationId: location,
    requireLocation: cashier,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  /* Roles & Permissions (17-10-2026): ONLY the POS till's scans - a sale
     (SELL) or an exchange (POS_RETURN) - answer to the POS screen: Read,
     Create OR Update lets them through. Every other intent (LOOKUP, TRANSFER,
     ...) is used by other screens and is not checked here, exactly as before. */
  if (intent === 'SELL' || intent === 'POS_RETURN') {
    const allowedScreens = intent === 'POS_RETURN'
      ? [SCREENS.POS_RETURN, SCREENS.POS]
      : [SCREENS.POS];
    const denied = await screenDenialAnyAction({
      session,
      screens: allowedScreens,
      actions: cashier && intent === 'SELL' ? [PERM.READ, PERM.CREATE] : [PERM.READ, PERM.CREATE, PERM.UPDATE],
      businessId: scope.businessId || business,
      label: intent === 'POS_RETURN' ? 'POS Return' : 'POS',
    });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);
  } else if (cashier) {
    const denied = intent !== 'LOOKUP' || await screenDenialAnyAction({
      session, screens: [SCREENS.POS_RETURN], actions: [PERM.READ, PERM.CREATE],
      businessId: scope.businessId, label: 'POS Return',
    });
    if (denied) return json({ error: 'This scan is outside Cashier permissions.' }, 403);
  } else {
    const denied = await screenDenialAnyAction({
      session,
      screens: NON_POS_SCAN_SCREENS,
      actions: [PERM.READ, PERM.CREATE, PERM.UPDATE],
      businessId: scope.businessId || business,
      label: 'barcode scan',
    });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);
  }

  let allowInvoiceReturn = false;
  let verifiedReturnableQty = null;
  let returnInvoice = null;
  if (intent === 'POS_RETURN' && cashier) {
    const denied = await screenDenial({
      session, screen: SCREENS.POS_RETURN, action: PERM.CREATE,
      businessId: scope.businessId, label: 'POS returns',
    });
    if (denied || !can(session, PERMISSIONS.POS_RETURN)) {
      return json({ error: denied?.message || 'You do not have permission to process POS exchanges.', code: denied?.code || 'FORBIDDEN' }, 403);
    }
  }
  if (intent === 'POS_RETURN' && cashier && !isValidObjectId(invoiceId)) {
    return json({ error: 'Select a POS invoice before scanning the return.' }, 422);
  }
  if (intent === 'POS_RETURN' && invoiceId && isValidObjectId(invoiceId)) {
    returnInvoice = await PosInvoice.findOne({
      _id: invoiceId,
      ...cashierHistoryOwnershipFilter(session),
      ...(cashier ? { businessId: scope.businessId, locationId: scope.locationId } : {}),
    }).select('businessId items').lean();
    const inv = returnInvoice;
    if (cashier && !inv) return json({ error: 'The POS invoice is unavailable at this location.' }, 404);
    if (inv) {
      const soldLinesList = (inv.items || []).filter((l) => l && !l.isReturn && l.barcodeNo);
      const candidates = await barcodeCandidates([code], {
        businessId: scope.businessId || business || inv.businessId,
        lines: soldLinesList,
      });
      const matchedLines = linesAnswering(soldLinesList, code, candidates);
      if (matchedLines.length > 0) {
        const canonicalKey = barcodeKey(matchedLines[0].barcodeNo);
        const soldQty = soldLinesList.reduce((sum, l) => (
          barcodeKey(l.barcodeNo) === canonicalKey ? sum + (Number(l.qty) || 0) : sum
        ), 0);
        const prior = await PosReturn.find({ parentInvoiceId: inv._id }).select('items invoiceNo').lean();
        const { qtyByKey, docsByKey } = returnedQtyByBarcode(prior);
        const returned = canonicalKey ? (qtyByKey.get(canonicalKey) || 0) : 0;
        const avail = Math.max(0, Math.round((soldQty - returned) * 1000) / 1000);
        if (avail <= 0.0005) {
          const priorNos = (docsByKey.get(canonicalKey) || []).join(', ');
          throw new InventoryError(
            SCAN_ERRORS.ALREADY_RETURNED,
            cashier ? 'This barcode was already returned in full.' : `Already returned in full: ${code}${priorNos ? ` (on ${priorNos})` : ''}.`,
            { status: 409, barcodeNo: cashier ? cashierBarcode(matchedLines[0].barcodeNo) : code }
          );
        }
        allowInvoiceReturn = true;
        verifiedReturnableQty = avail;
      }
    }
  }

  const unit = await scanBarcode({
    code,
    businessId: scope.businessId || business,
    locationId: scope.locationId || location,
    intent,
    invoiceId,
    transferId,
    alreadyScanned: Array.isArray(scanned) ? scanned : [],
    allowInvoiceReturn,
  }).catch(error => {
    if (!cashier || !(error instanceof InventoryError) || error.code === PENDING_DC_STOCK) throw error;
    throw new InventoryError(error.code, 'This barcode is unavailable for this operation at the selected location.', {
      status: error.status,
    });
  });

  /* POS_RETURN scans resolve the unit's STOCK quantity - but what caps a
     return is the INVOICE's remaining returnable qty (sold on this bill
     minus already returned), which can be larger or smaller than what the
     stock row still holds. Attach it so the till's qty cap is correct. */
  if (intent === 'POS_RETURN' && invoiceId && isValidObjectId(invoiceId) && unit) {
    if (verifiedReturnableQty !== null) {
      unit.returnableQty = verifiedReturnableQty;
    } else {
      const inv = returnInvoice;
      if (inv) {
        const unitCode = String(unit.barcodeNo || unit.barcodeGenerated || '').trim();
        const key = unitCode ? barcodeKey(unitCode) : '';
        let soldQty = 0;
        (inv.items || []).forEach((l) => {
          if (l && !l.isReturn && l.barcodeNo && barcodeKey(l.barcodeNo) === key) {
            soldQty += Number(l.qty) || 0;
          }
        });
        const prior = await PosReturn.find({ parentInvoiceId: inv._id }).select('items').lean();
        const { qtyByKey } = returnedQtyByBarcode(prior);
        const returned = key ? (qtyByKey.get(key) || 0) : 0;
        unit.returnableQty = Math.max(0, Math.round((soldQty - returned) * 1000) / 1000);
      }
    }
  }

  void session;
  const fullUnit = shape(unit);
  /* Sales Person Incentive (26-12-2026): only for a SELL scan, add the
     incentive set on this barcode in Masters, so the till can flag it.
     Add-only - if the lookup fails the scan answers exactly as before. */
  let incentive = 0;
  if (intent === 'SELL' && unit?._id && isValidObjectId(String(unit._id))) {
    const row = await SalesIncentive.findOne({ barcodeLabelId: unit._id }).select('amount').lean().catch(() => null);
    incentive = Number(row?.amount) > 0 ? Number(row.amount) : 0;
  }
  const withIncentive = (value) => (incentive > 0 ? { ...value, incentive } : value);
  if (cashier) {
    const safe = cashierScanUnit({ ...fullUnit, barcodeNo: unit.barcodeNo, returnableQty: unit.returnableQty });
    if (!safe.barcodeNo) return json({ error: 'No POS barcode number is assigned to this item.' }, 422);
    return json({ ok: true, unit: withIncentive(safe) });
  }
  if (intent === 'SELL' || intent === 'POS_RETURN') {
    const invDenied = await screenDenialAny({
      session,
      screens: [
        SCREENS.GRC,
        SCREENS.GRT,
        SCREENS.BARCODE_ITEM,
        SCREENS.PRINT_LABEL,
        SCREENS.MASTER_STOCK_REPORT,
        SCREENS.ITEM,
      ],
      action: PERM.READ,
      businessId: scope.businessId || business,
      label: 'inventory cost details',
    });
    if (invDenied) {
      const { rate, wsp, supplierId, grcId, grcNo, serialNo, batchNo, transferNo, ...posSafeUnit } = fullUnit;
      return json({ ok: true, unit: withIncentive(posSafeUnit) });
    }
  }
  return json({ ok: true, unit: withIncentive(fullUnit) });
});

// import { cashierPosDocument } from '@/lib/cashierData';
// import { isCashierRole } from '@/lib/roles';
// import dbConnect from '@/lib/db';
// import PosInvoice from '@/models/PosInvoice';
// import Business from '@/models/Business';
// import CompanyLocation from '@/models/CompanyLocation';
// import { Customer } from '@/lib/contacts';
// import PosCounter from '@/models/PosCounter';
// import SalesPerson from '@/models/SalesPerson';
// import { isValidObjectId } from 'mongoose';
// import { requireSession } from '@/lib/session';
// import { validate } from '@/lib/validate';
// import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import { normaliseSalesChannel } from '@/lib/salesChannel';
// import { assertDocumentLocationAccess } from '@/lib/locationAccess';
// import { assertCashierDocumentAccess, cashierOwnerId } from '@/lib/posOwnership';
// import PosReturn from '@/models/PosReturn';
// import StockMovement from '@/models/StockMovement';
// import { withTransaction, returnSoldUnits, loadUnits, sellUnits, BARCODE_STATUS, InventoryError } from '@/lib/inventory';
// import { roleScreenDenial } from '@/lib/roles';
// import { roundRupee } from '@/lib/posRounding';
// import { resolveServerPosShipment } from '@/lib/posShippingServer';

// const POS = { screen: SCREENS.POS, label: 'POS bills' };
// const FIELDS = [];

// /* /api/sell-pos/<id> - read one, update, delete. */

// const json = (d, s = 200) => Response.json(d, { status: s });
// const round2 = (v) => {
//   const n = Math.round(((Number(v) || 0) + Number.EPSILON) * 100) / 100;
//   return Object.is(n, -0) ? 0 : n;
// };

// export async function GET(req, { params }) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const { id } = await params;
//   if (!isValidObjectId(id)) return json({ error: 'Invalid POS invoice ID.', doc: null }, 400);
//   await dbConnect();

//   const doc = await PosInvoice.findById(id).lean();
//   if (!doc) return json({ doc: null }, 404);

//   const locDenied = await assertDocumentLocationAccess(session, doc);
//   if (locDenied) return locDenied;

//   /* Scoped to the bill's own business, not to whichever business the screen
//      happens to be switched to - otherwise a restricted role could read a
//      neighbouring branch's sale by switching the company selector. This one
//      route serves View, View Payments and Print Invoice. */
//   const denied = await screenDenial({
//     session, ...POS, action: PERM.READ, businessId: doc.businessId,
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   const [business, location, customer, counter, linkedReturns] = await Promise.all([
//     doc.businessId ? Business.findById(doc.businessId).lean() : null,
//     doc.locationId ? CompanyLocation.findById(doc.locationId).lean() : null,
//     doc.customerId ? Customer.findById(doc.customerId).lean() : null,
//     doc.counterId ? PosCounter.findById(doc.counterId).lean() : null,
//     PosReturn.find({ parentInvoiceId: doc._id }).sort({ date: -1, createdAt: -1 }).lean(),
//   ]);
//   /* The sales person is recorded per LINE (the till's Sales Person column),
//      as a Staff Management -> Sales Persons id. Resolved to names here so the
//      View screen can show who sold each piece, and the distinct names for the
//      bill as a whole. */
//   const spIds = [...new Set((doc.items || []).map((l) => String(l.salesPerson || '')).filter(isValidObjectId))];
//   const salesPeople = spIds.length
//     ? await SalesPerson.find({ _id: { $in: spIds } }).select('_id name').lean()
//     : [];
//   const spName = new Map(salesPeople.map((p) => [String(p._id), p.name || '']));
//   const items = (doc.items || []).map((l) => ({
//     ...l,
//     salesPersonName: spName.get(String(l.salesPerson || '')) || '',
//   }));
//   const salesPersonNames = [...new Set(items.map((l) => l.salesPersonName).filter(Boolean))];

//   const customerData = customer || doc.customerSnapshot || null;
//   const customerName = customerData
//     ? customerData.businessName || [customerData.firstName, customerData.middleName, customerData.lastName].filter(Boolean).join(' ')
//     : 'Walk-in Customer';
//   return json({ doc: {
//     ...(isCashierRole(session.role) ? cashierPosDocument(doc) : doc),
//     _id: String(doc._id),
//     businessName: business?.name || business?.businessPrintName || '',
//     locationName: location?.name || location?.businessPrintName || '',
//     customerName,
//     customerEmail: customerData?.billingEmail || '',
//     customerContact: doc.customerContact || customerData?.billingMobile || '',
//     customerAddress: customerData ? [customerData.billingAddressLine1, customerData.billingCity, customerData.billingDistrict, customerData.billingTaluk, customerData.billingState, customerData.billingCountry, customerData.billingZipCode].filter(Boolean).join(', ') : '',
//     counterName: counter?.counterName || '',
//     /* THE LETTERHEAD for the printed invoice - the selling location's own
//        address, phones, GSTIN and terms, falling back to the business for
//        whatever the location leaves blank. */
//     seller: {
//       name: location?.businessPrintName || location?.name || business?.businessPrintName || business?.name || '',
//       addressLine1: location?.addressLine1 || business?.addressLine1 || '',
//       addressLine2: location?.addressLine2 || business?.addressLine2 || '',
//       landmark: location?.landmark || '',
//       city: location?.city || business?.city || '',
//       state: location?.state || business?.state || '',
//       zipCode: location?.zipCode || business?.zipCode || '',
//       mobile: location?.mobile || business?.mobile || '',
//       alternate: location?.alternateContactNumber || '',
//       email: location?.email || business?.email || '',
//       gstin: location?.gstin || business?.gstin || '',
//       terms: location?.termsAndConditions || '',
//     },
//     customerGstn: customerData?.gstNo || '',
//     items: isCashierRole(session.role) ? cashierPosDocument({ items }).items : items,
//     salesPersonName: salesPersonNames.join(', '),
//     returns: (linkedReturns || []).map((r) => ({
//       ...(isCashierRole(session.role) ? cashierPosDocument(r) : r),
//       _id: String(r._id),
//       parentInvoiceId: r.parentInvoiceId ? String(r.parentInvoiceId) : '',
//       exchangeInvoiceId: r.exchangeInvoiceId ? String(r.exchangeInvoiceId) : '',
//     })),
//     exchangeParentInvoiceId: doc.exchangeParentInvoiceId ? String(doc.exchangeParentInvoiceId) : '',
//     exchangeParentInvoiceNo: doc.exchangeParentInvoiceNo || '',
//     exchangeReturnId: doc.exchangeReturnId ? String(doc.exchangeReturnId) : '',
//     exchangeReturnNo: doc.exchangeReturnNo || '',
//     exchangeCreditAmount: Number(doc.exchangeCreditAmount || 0),
//     status: doc.paymentStatus === 'Paid' ? 'FINALIZED' : doc.paymentStatus || 'DRAFT',
//   } });
// }

// export async function PUT(req, { params }) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);
//   const restriction = roleScreenDenial(session.role, POS.screen, PERM.UPDATE);
//   if (restriction) return json({ error: restriction.message, code: restriction.code }, 403);

//   const { id } = await params;
//   if (!isValidObjectId(id)) return json({ error: 'Invalid POS invoice ID.' }, 400);
//   const body = await req.json();
//   await dbConnect();

//   /* Before validate(), and scoped on the stored bill rather than on the body,
//      so the caller cannot name a business it is allowed to edit and then save
//      over one it is not. */
//   const target = await PosInvoice.findById(id).lean();
//   if (!target) return json({ error: 'Not found' }, 404);

//   const locDenied = await assertDocumentLocationAccess(session, target);
//   if (locDenied) return locDenied;
//   const ownerDenied = assertCashierDocumentAccess(session, target);
//   if (ownerDenied) return ownerDenied;

//   const denied = await screenDenial({
//     session, ...POS, action: PERM.UPDATE, businessId: target.businessId,
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   /* EDIT GUARD 1 - a bill with POS returns is finalized history: returned
//      units must stay returned and the return ledger must not be rewritten.
//      Those bills are corrected through the return/exchange flow instead. */
//   const returnCount = await PosReturn.countDocuments({ parentInvoiceId: id });
//   if (returnCount > 0) {
//     return json({
//       error: 'This invoice has return records and cannot be edited. Use the return/exchange flow instead.',
//       code: 'INVOICE_HAS_RETURNS',
//     }, 409);
//   }

//   /* EDIT GUARD 2 - same financial year only. An edit must never reach back
//      into a closed period's stock and tax figures. */
//   const editFinYear = String(body.data?.finYear || body.finYear || '');
//   if (editFinYear && target.finYear && editFinYear !== String(target.finYear)) {
//     return json({ error: 'This invoice belongs to a different financial year and cannot be edited.', code: 'FIN_YEAR_MISMATCH' }, 422);
//   }

//   const { errors, doc, ok } = validate(FIELDS, body.data || {});
//   if (!ok) return json({ errors }, 422);

//   if (Array.isArray(body.data?.items)) {
//     /* EDIT GUARD 3 - stock reconciliation. Items can now be added, removed, or
//        have quantities changed. We compute the DELTA per barcode and apply:
//        - Reductions/removals: returnSoldUnits (credit back to stock)
//        - Increases/additions: sellUnits (deduct from stock)
//        All inside a transaction to keep stock ledger and invoice consistent. */

//     /* Re-derive each line's netAmount from the edited qty/rate/discount -
//        the stored value is from the ORIGINAL sale, so a price or discount
//        edit would otherwise leave stale line totals and a wrong bill total.
//        Same formula normaliseLines() applies on create. */
//     doc.items = body.data.items.map((l) => {
//       const rate = Number(l.rsp ?? l.rate ?? l.price ?? 0) || 0;
//       const qty = Number(l.qty) || 0;
//       const gross = rate * qty;
//       /* same discount rules as normaliseLines on create: Disc Amt is the
//          typed figure when present, Disc % the fallback; both clamped. */
//       const discountPct = Math.min(100, Math.max(0, Number(l.discountPct ?? 0) || 0));
//       const amtNum = l.discountAmt === '' || l.discountAmt == null ? NaN : Number(l.discountAmt);
//       const hasAmt = Number.isFinite(amtNum);
//       const amt = hasAmt ? round2(Math.min(Math.max(amtNum, 0), gross)) : 0;
//       /* net = gross - discount (the discount rounded first) - same arithmetic
//          as normaliseLines on create and the till's rows map. */
//       const discountLine = hasAmt ? amt : round2((gross * discountPct) / 100);
//       const netAmount = Math.round((gross - discountLine) * 100) / 100;
//       return {
//         ...l,
//         rate: rate || l.rate,
//         discountPct: hasAmt && gross > 0 ? (amt / gross) * 100 : discountPct,
//         discountAmt: hasAmt ? amt : '',
//         netAmount,
//       };
//     });
//     /* Recompute the money figures exactly as POST does - a price or discount
//        edit that left totalAmount/roundOff/sellDue stale would corrupt the
//        day's takings and every report reading them. */
//     const itemsSubTotal = round2((doc.items || []).reduce(
//       (sum, l) => sum + (l.isReturn ? -1 : 1) * Number(l.netAmount || 0), 0,
//     ));
//     const hasShippingPayload = body.data?.shipping !== undefined || body.data?.shippingDetails !== undefined;
//     if (hasShippingPayload) {
//       const shipResolved = await resolveServerPosShipment({
//         shipping: body.data?.shipping,
//         shippingDetails: body.data?.shippingDetails,
//         businessId: target.businessId,
//         locationId: target.locationId,
//         customerId: body.data?.customerId !== undefined ? body.data.customerId : target.customerId,
//         customerSnapshot: body.data?.customerSnapshot !== undefined ? body.data.customerSnapshot : target.customerSnapshot,
//         allowLegacyFallback: body.data?.shippingDetails === undefined && !target.shippingDetails?.enabled,
//       });
//       if (!shipResolved.ok) {
//         return json({ error: shipResolved.error, code: shipResolved.code }, 422);
//       }
//       doc.shipping = shipResolved.shipping;
//       doc.shippingDetails = shipResolved.shippingDetails;
//     } else {
//       doc.shipping = round2(target.shipping ?? 0);
//     }
//     const rawNetTotal = doc.items?.length
//       ? round2(itemsSubTotal + doc.shipping)
//       : round2(body.data?.totalAmount ?? target.totalAmount ?? 0);
//     doc.totalAmount = roundRupee(rawNetTotal);
//     doc.roundOff = round2(doc.totalAmount - rawNetTotal);

//     /* Stock reconciliation: compute deltas and apply inside transaction.
//        This runs BEFORE the invoice update so we can roll back on failure. */
//     try {
//       await withTransaction(async (dbSession) => {
//         const oldItems = (target.items || []).filter((l) => l && !l.isReturn && l.barcodeNo);
//         const newItems = (doc.items || []).filter((l) => l && !l.isReturn && l.barcodeNo);

//         /* Aggregate quantities by barcode for old and new */
//         const oldByBarcode = new Map();
//         oldItems.forEach((l) => {
//           const code = String(l.barcodeNo || l.barcode || '').trim();
//           if (!code) return;
//           const qty = Number(l.qty) || 0;
//           oldByBarcode.set(code, (oldByBarcode.get(code) || 0) + qty);
//         });

//         const newByBarcode = new Map();
//         newItems.forEach((l) => {
//           const code = String(l.barcodeNo || l.barcode || '').trim();
//           if (!code) return;
//           const qty = Number(l.qty) || 0;
//           newByBarcode.set(code, (newByBarcode.get(code) || 0) + qty);
//         });

//         /* Compute deltas: positive = need to sell more, negative = need to return */
//         const deltas = new Map();
//         const allBarcodes = new Set([...oldByBarcode.keys(), ...newByBarcode.keys()]);
//         allBarcodes.forEach((code) => {
//           const oldQty = oldByBarcode.get(code) || 0;
//           const newQty = newByBarcode.get(code) || 0;
//           const delta = newQty - oldQty;
//           if (Math.abs(delta) > 0.0005) {
//             deltas.set(code, delta);
//           }
//         });

//         if (deltas.size === 0) {
//           /* No stock changes - skip reconciliation */
//           return;
//         }

//         /* Load all units for affected barcodes */
//         const codes = [...deltas.keys()];
//         const allUnits = await loadUnits(codes, {
//           businessId: target.businessId,
//           session: dbSession,
//           prefer: BARCODE_STATUS.SOLD,
//         });

//         /* Separate units by whether they need to be sold or returned */
//         const unitsToSell = [];
//         const unitsToReturn = [];
//         const sellQtyByUnit = new Map();
//         const returnQtyByUnit = new Map();

//         /* For each barcode with a delta, find the appropriate unit(s) */
//         for (const [code, delta] of deltas) {
//           /* Find units matching this barcode that were sold on this invoice */
//           const matchingUnits = allUnits.filter((u) => {
//             const unitCode = String(u.barcodeNo || u.barcodeGenerated || '').trim();
//             return unitCode === code;
//           });

//           if (delta > 0) {
//             /* Need to sell MORE - find IN_STOCK units to deduct from */
//             const stockUnits = await loadUnits([code], {
//               businessId: target.businessId,
//               session: dbSession,
//               prefer: BARCODE_STATUS.IN_STOCK,
//             });
//             if (stockUnits.length > 0) {
//               unitsToSell.push(stockUnits[0]);
//               sellQtyByUnit.set(String(stockUnits[0]._id), delta);
//             } else {
//               throw new InventoryError('INSUFFICIENT_STOCK',
//                 `Cannot add ${delta} of ${code}: no stock available.`,
//                 { status: 409 });
//             }
//           } else {
//             /* Need to return - find units sold on this invoice (either sales[]
//                part-sale entry or legacy billingId / SOLD row) */
//             const soldUnits = matchingUnits.filter((u) => {
//               const hasSale = Array.isArray(u.sales) && u.sales.some((s) => (
//                 String(s.invoiceId) === String(id)
//                 && (Number(s.qty) - (Number(s.returnedQty) || 0)) > 0.0005
//               ));
//               if (hasSale) return true;
//               const bid = u.billingId;
//               return bid && (String(bid) === String(id) || String(bid._id) === String(id));
//             });
//             if (soldUnits.length > 0) {
//               unitsToReturn.push(soldUnits[0]);
//               returnQtyByUnit.set(String(soldUnits[0]._id), Math.abs(delta));
//             } else {
//               /* Fallback: use any SOLD row or IN_STOCK row for this barcode */
//               const anySold = matchingUnits.find((u) => u.status === BARCODE_STATUS.SOLD)
//                 || matchingUnits[0];
//               if (anySold) {
//                 unitsToReturn.push(anySold);
//                 returnQtyByUnit.set(String(anySold._id), Math.abs(delta));
//               } else {
//                 throw new InventoryError('UNIT_NOT_FOUND',
//                   `Cannot return ${Math.abs(delta)} of ${code}: sold unit not found.`,
//                   { status: 404 });
//               }
//             }
//           }
//         }

//         /* Apply returns first (credit back to stock) */
//         if (unitsToReturn.length > 0) {
//           await returnSoldUnits({
//             units: unitsToReturn,
//             credit: { _id: id, invoiceNo: target.invoiceNo, date: target.date },
//             locationId: target.locationId,
//             businessId: target.businessId,
//             stockPointId: target.stockPointId,
//             reason: 'POS Invoice Edit - Quantity Reduced',
//             user: session.user,
//             session: dbSession,
//             invoiceId: id,
//             qtyByUnit: returnQtyByUnit,
//             allowVerifiedInvoiceReturn: true,
//           });
//         }

//         /* Apply sales second (deduct from stock) */
//         if (unitsToSell.length > 0) {
//           await sellUnits({
//             units: unitsToSell,
//             invoice: { _id: id, invoiceNo: target.invoiceNo, date: target.date },
//             locationId: target.locationId,
//             user: session.user,
//             session: dbSession,
//             qtyByUnit: sellQtyByUnit,
//           });
//         }
//       });
//     } catch (err) {
//       console.error('POS invoice edit stock reconciliation failed:', err);
//       return json({
//         error: err.message || 'Stock reconciliation failed. Invoice was not updated.',
//         code: err.code || 'STOCK_RECONCILIATION_FAILED',
//       }, 500);
//     }
//   }
//   if (Array.isArray(body.data?.payments)) {
//     doc.payments = body.data.payments;
//     /* Everything derived from the split has to move with it. Without this an
//        edited payment updated the rows on screen while PAID, DUE and STATUS
//        kept the figures from the original sale. */
//     const existing = await PosInvoice.findById(id).select('totalAmount').lean();
//     const total = round2(doc.totalAmount ?? existing?.totalAmount ?? 0);
//     doc.paid = round2(doc.payments.reduce((sum, p) => sum + Number(p.amount || 0), 0));
//     doc.sellDue = Math.max(0, round2(total - doc.paid));
//     doc.paymentStatus = doc.sellDue === 0 ? 'Paid' : doc.paid > 0 ? 'Part Paid' : 'Unpaid';
//   }
//   if (Array.isArray(body.data?.items) && !Array.isArray(body.data?.payments)) {
//     /* items changed but payments were not resent: re-derive paid/due against
//        the NEW total so an edited bill cannot silently become under/over paid */
//     const paySum = round2((target.payments || []).reduce((sum, p) => sum + Number(p.amount || 0), 0));
//     doc.paid = paySum;
//     doc.sellDue = Math.max(0, round2((doc.totalAmount ?? target.totalAmount ?? 0) - paySum));
//     doc.paymentStatus = doc.sellDue === 0 ? 'Paid' : paySum > 0 ? 'Part Paid' : 'Unpaid';
//   }
//   if (body.data?.sellNote !== undefined) doc.sellNote = body.data.sellNote;
//   if (body.data?.staffNote !== undefined) doc.staffNote = body.data.staffNote;
//   /* Header corrections - customer, bill date, counter and payment mode are
//      bill details, not stock: safe to update in place. customerId is checked
//      against the shared contact master exactly like POST does. */
//   if (body.data?.customerId !== undefined) {
//     doc.customerId = body.data.customerId && isValidObjectId(body.data.customerId) ? body.data.customerId : null;
//     if (doc.customerId) {
//       const { Customer } = await import('@/lib/contacts');
//       const validCustomer = await Customer.findOne({
//         _id: doc.customerId,
//         contactKind: 'Customer',
//       }).select('_id status').lean();
//       if (!validCustomer) return json({ error: 'Selected customer does not exist.', code: 'INVALID_CUSTOMER' }, 422);
//       if (String(validCustomer.status || '').toLowerCase() === 'inactive') {
//         return json({ error: 'Selected customer is inactive.', code: 'CUSTOMER_INACTIVE' }, 422);
//       }
//     }
//   }
//   if (body.data?.customerContact !== undefined) doc.customerContact = String(body.data.customerContact || '');
//   if (body.data?.customerSnapshot !== undefined) doc.customerSnapshot = body.data.customerSnapshot || null;
//   if (body.data?.counterId !== undefined) {
//     doc.counterId = body.data.counterId && isValidObjectId(body.data.counterId) ? body.data.counterId : null;
//   }
//   if (body.data?.billingType !== undefined) doc.billingType = String(body.data.billingType || '');
//   if (body.data?.exempted !== undefined) doc.exempted = String(body.data.exempted || 'NO');
//   if (body.data?.date) {
//     const d = new Date(body.data.date);
//     if (!Number.isNaN(d.getTime())) doc.date = d;
//   }
//   /* Attribution can be corrected after the sale - a bill rung up as a store
//      sale and later confirmed as an Instagram order, or the reverse. */
//   if (body.data?.salesChannel !== undefined) {
//     doc.salesChannel = normaliseSalesChannel(body.data.salesChannel);
//   }

//   /* never overwrite the document number or original creator on edit */
//   delete doc.invoiceNo;
//   delete doc.createdByUserId;
//   delete doc.createdByName;
//   doc.updatedByUserId = cashierOwnerId(session);
//   doc.updatedByName = String(session.name || session.email || '').trim();

//   const updated = await PosInvoice.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
//   if (!updated) return json({ error: 'Not found' }, 404);

//   return json({ ok: true, id });
// }

// export async function DELETE(req, { params }) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);
//   const restriction = roleScreenDenial(session.role, POS.screen, PERM.DELETE);
//   if (restriction) return json({ error: restriction.message, code: restriction.code }, 403);

//   const { id } = await params;
//   if (!isValidObjectId(id)) return json({ error: 'Invalid POS invoice ID.' }, 400);
//   await dbConnect();

//   const target = await PosInvoice.findById(id).lean();
//   if (!target) return json({ ok: true });

//   const locDenied = await assertDocumentLocationAccess(session, target);
//   if (locDenied) return locDenied;
//   const ownerDenied = assertCashierDocumentAccess(session, target);
//   if (ownerDenied) return ownerDenied;

//   const denied = await screenDenial({
//     session, ...POS, action: PERM.DELETE, businessId: target.businessId,
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   /* DELETE GUARD 1 - invoices with returns are finalized history. Returned
//      units must stay returned and the return ledger must not be rewritten.
//      Those bills are corrected through the return/exchange flow instead. */
//   const returnCount = await PosReturn.countDocuments({ parentInvoiceId: id });
//   if (returnCount > 0) {
//     return json({
//       error: 'This invoice has return records and cannot be deleted. Use the return/exchange flow instead.',
//       code: 'INVOICE_HAS_RETURNS',
//     }, 409);
//   }

//   /* DELETE GUARD 2 - check for stock movements referencing this invoice.
//      If none exist, the invoice was never actually billed (draft/cancelled),
//      so we can safely delete without stock reversal. */
//   const movements = await StockMovement.find({
//     refModel: 'posInvoice',
//     refId: id,
//   }).select('_id').lean();

//   if (movements.length === 0) {
//     /* No stock was moved - safe to delete directly */
//     await PosInvoice.findByIdAndDelete(id);
//     return json({ ok: true });
//   }

//   /* DELETE GUARD 3 - reverse stock for all items using returnSoldUnits.
//      This puts the sold units back into stock and logs POS_RETURN_IN movements.
//      Wrapped in a transaction so stock reversal and invoice deletion are atomic. */
//   try {
//     await withTransaction(async (dbSession) => {
//       const items = (target.items || []).filter((l) => l && !l.isReturn && l.barcodeNo);
//       if (items.length > 0) {
//         const codes = items.map((l) => l.barcodeNo);
//         /* Load units that were actually sold on THIS invoice (billingId matches)
//            to ensure we reverse the exact stock that was deducted, not just any
//            sold unit with the same barcode. */
//         const allUnits = await loadUnits(codes, {
//           businessId: target.businessId,
//           session: dbSession,
//           prefer: BARCODE_STATUS.SOLD,
//         });
//         /* Filter to units actually sold on THIS invoice. Some legacy rows may
//            have billingId as ObjectId, others as string - compare both ways. */
//         const units = allUnits.filter((u) => {
//           const bid = u.billingId;
//           return bid && (String(bid) === String(id) || String(bid._id) === String(id));
//         });
//         /* If no units matched by billingId (legacy data), fall back to all sold units
//            with matching barcodes - this preserves backward compatibility. */
//         const unitsToUse = units.length > 0 ? units : allUnits;

//         const unitMap = new Map(unitsToUse.map((u) => [String(u.barcodeNo || u.barcodeGenerated), u]));
//         const unitsToReturn = [];
//         const qtyByUnit = new Map();

//         for (const item of items) {
//           const unit = unitMap.get(String(item.barcodeNo));
//           if (unit) {
//             unitsToReturn.push(unit);
//             qtyByUnit.set(String(unit._id), Number(item.qty) || 0);
//           }
//         }

//         if (unitsToReturn.length > 0) {
//           await returnSoldUnits({
//             units: unitsToReturn,
//             credit: { _id: id, invoiceNo: target.invoiceNo, date: target.date },
//             locationId: target.locationId,
//             businessId: target.businessId,
//             stockPointId: target.stockPointId,
//             reason: 'POS Invoice Deleted',
//             user: session.user,
//             session: dbSession,
//             invoiceId: id,
//             qtyByUnit,
//           });
//         }
//       }

//       await PosInvoice.findByIdAndDelete(id).session(dbSession);
//     });

//     return json({ ok: true });
//   } catch (err) {
//     console.error('POS invoice delete failed:', err);
//     return json({
//       error: err.message || 'Failed to delete invoice. Stock reversal may have failed.',
//       code: err.code || 'DELETE_FAILED',
//     }, 500);
//   }
// }
import { cashierPosDocument } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import dbConnect from '@/lib/db';
import PosInvoice from '@/models/PosInvoice';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { Customer } from '@/lib/contacts';
import PosCounter from '@/models/PosCounter';
import SalesPerson from '@/models/SalesPerson';
import { isValidObjectId } from 'mongoose';
import { requireSession } from '@/lib/session';
import { validate } from '@/lib/validate';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { normaliseSalesChannel } from '@/lib/salesChannel';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { assertCashierDocumentAccess, cashierOwnerId } from '@/lib/posOwnership';
import { assertCashierHistoryAccess, cashierHasBranchHistory, cashierHistoryOwnershipFilter, cashierHistoryReturnOwnershipFilter } from '@/lib/posHistory';
import PosReturn from '@/models/PosReturn';
import StockMovement from '@/models/StockMovement';
import { withTransaction, returnSoldUnits, loadUnits, sellUnits, BARCODE_STATUS, InventoryError } from '@/lib/inventory';
import { roleScreenDenial } from '@/lib/roles';
import { roundRupee } from '@/lib/posRounding';
import { resolveServerPosShipment } from '@/lib/posShippingServer';
import { posPayableWithShipment } from '@/lib/posShipping';
import { CASHIER_PRICE_EDIT_ERROR, matchCashierInvoiceLines, restoreSavedPriceFields } from '@/lib/posInvoiceEdit';
import { posLinePricing, posOfferPrice } from '@/lib/posPricing';
import { approvalRequired, authorizeCashierEdit, cashierEditApproval, cashierEditDenial, recordCashierEdit } from '@/lib/posEditAuthorization';

const POS = { screen: SCREENS.POS, label: 'POS bills' };
const FIELDS = [];

/* /api/sell-pos/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });
const round2 = (v) => {
  const n = Math.round(((Number(v) || 0) + Number.EPSILON) * 100) / 100;
  return Object.is(n, -0) ? 0 : n;
};

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Invalid POS invoice ID.', doc: null }, 400);
  await dbConnect();

  const doc = await PosInvoice.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  const locDenied = await assertDocumentLocationAccess(session, doc);
  if (locDenied) return locDenied;
  const ownerDenied = await assertCashierHistoryAccess(session, doc);
  if (ownerDenied) return ownerDenied;

  /* Scoped to the bill's own business, not to whichever business the screen
     happens to be switched to - otherwise a restricted role could read a
     neighbouring branch's sale by switching the company selector. This one
     route serves View, View Payments and Print Invoice. */
  const denied = await screenDenial({
    session, ...POS, action: PERM.READ, businessId: doc.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const [business, location, customer, counter, linkedReturns] = await Promise.all([
    doc.businessId ? Business.findById(doc.businessId).lean() : null,
    doc.locationId ? CompanyLocation.findById(doc.locationId).lean() : null,
    doc.customerId ? Customer.findById(doc.customerId).lean() : null,
    doc.counterId ? PosCounter.findById(doc.counterId).lean() : null,
    PosReturn.find({
      parentInvoiceId: doc._id,
      ...(await cashierHistoryReturnOwnershipFilter(session, cashierHistoryOwnershipFilter(session, 'processedByUserId'))),
      ...(cashierHasBranchHistory(session) ? { businessId: doc.businessId, locationId: doc.locationId } : {}),
    }).sort({ date: -1, createdAt: -1 }).lean(),
  ]);
  /* The sales person is recorded per LINE (the till's Sales Person column),
     as a Staff Management -> Sales Persons id. Resolved to names here so the
     View screen can show who sold each piece, and the distinct names for the
     bill as a whole. */
  const spIds = [...new Set((doc.items || []).map((l) => String(l.salesPerson || '')).filter(isValidObjectId))];
  const salesPeople = spIds.length
    ? await SalesPerson.find({ _id: { $in: spIds } }).select('_id name').lean()
    : [];
  const spName = new Map(salesPeople.map((p) => [String(p._id), p.name || '']));
  const items = (doc.items || []).map((l) => ({
    ...l,
    salesPersonName: spName.get(String(l.salesPerson || '')) || '',
  }));
  const salesPersonNames = [...new Set(items.map((l) => l.salesPersonName).filter(Boolean))];

  const customerData = customer || doc.customerSnapshot || null;
  const customerName = customerData
    ? customerData.businessName || [customerData.firstName, customerData.middleName, customerData.lastName].filter(Boolean).join(' ')
    : 'Walk-in Customer';
  return json({ doc: {
    ...(isCashierRole(session.role) ? cashierPosDocument(doc) : doc),
    _id: String(doc._id),
    businessName: business?.name || business?.businessPrintName || '',
    locationName: location?.name || location?.businessPrintName || '',
    customerName,
    customerEmail: customerData?.billingEmail || '',
    customerContact: doc.customerContact || customerData?.billingMobile || '',
    customerAddress: customerData ? [customerData.billingAddressLine1, customerData.billingCity, customerData.billingDistrict, customerData.billingTaluk, customerData.billingState, customerData.billingCountry, customerData.billingZipCode].filter(Boolean).join(', ') : '',
    counterName: counter?.counterName || '',
    /* THE LETTERHEAD for the printed invoice - the selling location's own
       address, phones, GSTIN and terms, falling back to the business for
       whatever the location leaves blank. */
    seller: {
      name: location?.businessPrintName || location?.name || business?.businessPrintName || business?.name || '',
      addressLine1: location?.addressLine1 || business?.addressLine1 || '',
      addressLine2: location?.addressLine2 || business?.addressLine2 || '',
      landmark: location?.landmark || '',
      city: location?.city || business?.city || '',
      state: location?.state || business?.state || '',
      zipCode: location?.zipCode || business?.zipCode || '',
      mobile: location?.mobile || business?.mobile || '',
      alternate: location?.alternateContactNumber || '',
      email: location?.email || business?.email || '',
      gstin: location?.gstin || business?.gstin || '',
      terms: location?.termsAndConditions || '',
    },
    customerGstn: customerData?.gstNo || '',
    items: isCashierRole(session.role) ? cashierPosDocument({ items }).items : items,
    salesPersonName: salesPersonNames.join(', '),
    returns: (linkedReturns || []).map((r) => ({
      ...(isCashierRole(session.role) ? cashierPosDocument(r) : r),
      _id: String(r._id),
      parentInvoiceId: r.parentInvoiceId ? String(r.parentInvoiceId) : '',
      exchangeInvoiceId: r.exchangeInvoiceId ? String(r.exchangeInvoiceId) : '',
    })),
    exchangeParentInvoiceId: doc.exchangeParentInvoiceId ? String(doc.exchangeParentInvoiceId) : '',
    exchangeParentInvoiceNo: doc.exchangeParentInvoiceNo || '',
    exchangeReturnId: doc.exchangeReturnId ? String(doc.exchangeReturnId) : '',
    exchangeReturnNo: doc.exchangeReturnNo || '',
    exchangeCreditAmount: Number(doc.exchangeCreditAmount || 0),
    status: doc.paymentStatus === 'Paid' ? 'FINALIZED' : doc.paymentStatus || 'DRAFT',
  } });
}

export async function POST(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  if (!isCashierRole(session.role)) return json({ error: 'This authorization is for cashier invoice edits.' }, 403);
  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Invalid POS invoice ID.' }, 400);
  await dbConnect();
  const invoice = await PosInvoice.findById(id).lean();
  if (!invoice) return json({ error: 'Invoice not found.' }, 404);
  const denied = await cashierEditDenial(session, invoice);
  if (denied instanceof Response) return denied;
  if (denied) return json({ error: denied.message, code: denied.code }, 403);
  const { email, password } = await req.json().catch(() => ({})) || {};
  const decision = await authorizeCashierEdit({ session, invoice, email, password });
  return json(decision.error ? { error: decision.error } : { ok: true }, decision.status);
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  const cashier = isCashierRole(session.role);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Invalid POS invoice ID.' }, 400);
  await dbConnect();

  /* Before validate(), and scoped on the stored bill rather than on the body,
     so the caller cannot name a business it is allowed to edit and then save
     over one it is not. */
  const target = await PosInvoice.findById(id).lean();
  if (!target) return json({ error: 'Not found' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, target);
  if (locDenied) return locDenied;
  const ownerDenied = assertCashierDocumentAccess(session, target);
  if (ownerDenied) return ownerDenied;

  const denied = await screenDenial({
    session, ...POS, action: PERM.UPDATE, businessId: target.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const approval = cashier ? await cashierEditApproval(session, target) : null;
  if (cashier && !approval) return json(approvalRequired, 403);

  const body = await req.json();
  const submittedItems = body.data?.items;
  const cashierLines = cashier && submittedItems !== undefined
    ? matchCashierInvoiceLines(submittedItems, target.items || [])
    : null;
  if (cashier && submittedItems !== undefined && !cashierLines) {
    return json({ error: CASHIER_PRICE_EDIT_ERROR, code: 'CASHIER_PRICE_EDIT_FORBIDDEN' }, 403);
  }
  if (cashierLines && !cashierLines.length) {
    return json({ error: 'Keep at least one item on the invoice.', code: 'ITEMS_REQUIRED' }, 422);
  }

  /* EDIT GUARD 1 - a bill with POS returns is finalized history: returned
     units must stay returned and the return ledger must not be rewritten.
     Those bills are corrected through the return/exchange flow instead. */
  const returnCount = await PosReturn.countDocuments({ parentInvoiceId: id });
  if (returnCount > 0) {
    return json({
      error: 'This invoice has return records and cannot be edited. Use the return/exchange flow instead.',
      code: 'INVOICE_HAS_RETURNS',
    }, 409);
  }

  /* EDIT GUARD 2 - same financial year only. An edit must never reach back
     into a closed period's stock and tax figures. */
  const editFinYear = String(body.data?.finYear || body.finYear || '');
  if (editFinYear && target.finYear && editFinYear !== String(target.finYear)) {
    return json({ error: 'This invoice belongs to a different financial year and cannot be edited.', code: 'FIN_YEAR_MISMATCH' }, 422);
  }

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);

  let reconcileStock;
  if (Array.isArray(submittedItems)) {
    /* EDIT GUARD 3 - stock reconciliation. Items can now be added, removed, or
       have quantities changed. We compute the DELTA per barcode and apply:
       - Reductions/removals: returnSoldUnits (credit back to stock)
       - Increases/additions: sellUnits (deduct from stock)
       All inside a transaction to keep stock ledger and invoice consistent. */

    /* Re-derive each line's netAmount from the edited qty/rate/discount -
       the stored value is from the ORIGINAL sale, so a price or discount
       edit would otherwise leave stale line totals and a wrong bill total.
       Same formula normaliseLines() applies on create. */
    const lines = cashierLines || submittedItems.map(input => ({ input }));
    doc.items = lines.map(({ input: l, original }) => {
      const qty = Number(l.qty) || 0;
      const { rate, discountPct, discountAmt, netAmount } = posLinePricing({ ...l, qty });
      const edited = {
        ...l,
        rate: rate || l.rate,
        discountPct,
        discountAmt,
        netAmount,
      };
      if (!original) return edited;
      restoreSavedPriceFields(edited, original);
      if (posOfferPrice(rate, original.offerPrice) !== undefined) {
        edited.discountPct = discountPct;
        edited.discountAmt = discountAmt;
      }
      return edited;
    });
    if (target.exchangeReplacementAmount != null) {
      doc.items = [
        ...doc.items.filter(line => !line.isReturn),
        ...(target.items || []).filter(line => line.isReturn),
      ];
    }
    /* Recompute the money figures exactly as POST does - a price or discount
       edit that left totalAmount/roundOff/sellDue stale would corrupt the
       day's takings and every report reading them. */
    const itemsSubTotal = round2((doc.items || []).reduce(
      (sum, l) => sum + (l.isReturn ? -1 : 1) * Number(l.netAmount || 0), 0,
    ));
    const hasShippingPayload = body.data?.shipping !== undefined || body.data?.shippingDetails !== undefined;
    if (hasShippingPayload) {
      const shipResolved = await resolveServerPosShipment({
        shipping: body.data?.shipping,
        shippingDetails: body.data?.shippingDetails,
        businessId: target.businessId,
        locationId: target.locationId,
        customerId: body.data?.customerId !== undefined ? body.data.customerId : target.customerId,
        customerSnapshot: body.data?.customerSnapshot !== undefined ? body.data.customerSnapshot : target.customerSnapshot,
        savedDetails: target.shippingDetails,
        allowLegacyFallback: body.data?.shippingDetails === undefined && !target.shippingDetails?.enabled,
      });
      if (!shipResolved.ok) {
        return json({ error: shipResolved.error, code: shipResolved.code }, 422);
      }
      doc.shipping = shipResolved.shipping;
      doc.shippingDetails = shipResolved.shippingDetails;
    } else {
      doc.shipping = round2(target.shipping ?? 0);
    }
    const shipment = hasShippingPayload ? doc.shippingDetails : target.shippingDetails;
    const useItemTotals = doc.items?.length || shipment?.enabled;
    const rawNetTotal = useItemTotals
      ? round2(itemsSubTotal + doc.shipping)
      : round2(body.data?.totalAmount ?? target.totalAmount ?? 0);
    doc.totalAmount = useItemTotals ? posPayableWithShipment(itemsSubTotal, doc.shipping, shipment, target)
      : roundRupee(rawNetTotal);
    doc.roundOff = round2(doc.totalAmount - rawNetTotal);
    if (target.exchangeReplacementAmount != null) {
      const products = doc.items.filter(line => !line.isReturn)
        .reduce((sum, line) => sum + Number(line.netAmount || 0), 0);
      const originalProducts = (target.items || []).filter(line => !line.isReturn)
        .reduce((sum, line) => sum + Number(line.netAmount || 0), 0);
      const gross = round2(doc.shipping) === round2(target.shipping) && round2(products) === round2(originalProducts)
        ? target.exchangeReplacementAmount : posPayableWithShipment(products, doc.shipping, shipment);
      if (gross !== target.exchangeReplacementAmount || !doc.items.some(line => !line.isReturn)) {
        return json({ error: 'Use the return or exchange workflow to change a settled replacement amount.', code: 'EXCHANGE_TOTAL_LOCKED' }, 409);
      }
      doc.totalAmount = target.totalAmount;
      doc.roundOff = target.roundOff;
    }

    /* Compute and apply the existing stock deltas inside a transaction. */
    reconcileStock = async (dbSession) => {
        const oldItems = (target.items || []).filter((l) => l && !l.isReturn && l.barcodeNo);
        const newItems = (doc.items || []).filter((l) => l && !l.isReturn && l.barcodeNo);

        /* Aggregate quantities by barcode for old and new */
        const oldByBarcode = new Map();
        oldItems.forEach((l) => {
          const code = String(l.barcodeNo || l.barcode || '').trim();
          if (!code) return;
          const qty = Number(l.qty) || 0;
          oldByBarcode.set(code, (oldByBarcode.get(code) || 0) + qty);
        });

        const newByBarcode = new Map();
        newItems.forEach((l) => {
          const code = String(l.barcodeNo || l.barcode || '').trim();
          if (!code) return;
          const qty = Number(l.qty) || 0;
          newByBarcode.set(code, (newByBarcode.get(code) || 0) + qty);
        });

        /* Compute deltas: positive = need to sell more, negative = need to return */
        const deltas = new Map();
        const allBarcodes = new Set([...oldByBarcode.keys(), ...newByBarcode.keys()]);
        allBarcodes.forEach((code) => {
          const oldQty = oldByBarcode.get(code) || 0;
          const newQty = newByBarcode.get(code) || 0;
          const delta = newQty - oldQty;
          if (Math.abs(delta) > 0.0005) {
            deltas.set(code, delta);
          }
        });

        if (deltas.size === 0) {
          /* No stock changes - skip reconciliation */
          return;
        }
        if (cashier && !dbSession) {
          throw new InventoryError('INVOICE_UPDATE_REQUIRES_TRANSACTION',
            'Stock changes are temporarily unavailable. Invoice was not updated.', { status: 503 });
        }

        /* Load all units for affected barcodes */
        const codes = [...deltas.keys()];
        const allUnits = await loadUnits(codes, {
          businessId: target.businessId,
          session: dbSession,
          prefer: BARCODE_STATUS.SOLD,
        });

        /* Separate units by whether they need to be sold or returned */
        const unitsToSell = [];
        const unitsToReturn = [];
        const sellQtyByUnit = new Map();
        const returnQtyByUnit = new Map();

        /* For each barcode with a delta, find the appropriate unit(s) */
        for (const [code, delta] of deltas) {
          /* Find units matching this barcode that were sold on this invoice */
          const matchingUnits = allUnits.filter((u) => {
            const unitCode = String(u.barcodeNo || u.barcodeGenerated || '').trim();
            return unitCode === code;
          });

          if (delta > 0) {
            /* Need to sell MORE - find IN_STOCK units to deduct from */
            const stockUnits = await loadUnits([code], {
              businessId: target.businessId,
              session: dbSession,
              prefer: BARCODE_STATUS.IN_STOCK,
            });
            if (stockUnits.length > 0) {
              unitsToSell.push(stockUnits[0]);
              sellQtyByUnit.set(String(stockUnits[0]._id), delta);
            } else {
              throw new InventoryError('INSUFFICIENT_STOCK',
                `Cannot add ${delta} of ${code}: no stock available.`,
                { status: 409 });
            }
          } else {
            /* Need to return - find units sold on this invoice (either sales[]
               part-sale entry or legacy billingId / SOLD row) */
            const soldUnits = matchingUnits.filter((u) => {
              const hasSale = Array.isArray(u.sales) && u.sales.some((s) => (
                String(s.invoiceId) === String(id)
                && (Number(s.qty) - (Number(s.returnedQty) || 0)) > 0.0005
              ));
              if (hasSale) return true;
              const bid = u.billingId;
              return bid && (String(bid) === String(id) || String(bid._id) === String(id));
            });
            if (soldUnits.length > 0) {
              unitsToReturn.push(soldUnits[0]);
              returnQtyByUnit.set(String(soldUnits[0]._id), Math.abs(delta));
            } else {
              /* Fallback: use any SOLD row or IN_STOCK row for this barcode */
              const anySold = matchingUnits.find((u) => u.status === BARCODE_STATUS.SOLD)
                || matchingUnits[0];
              if (anySold) {
                unitsToReturn.push(anySold);
                returnQtyByUnit.set(String(anySold._id), Math.abs(delta));
              } else {
                throw new InventoryError('UNIT_NOT_FOUND',
                  `Cannot return ${Math.abs(delta)} of ${code}: sold unit not found.`,
                  { status: 404 });
              }
            }
          }
        }

        /* Apply returns first (credit back to stock) */
        if (unitsToReturn.length > 0) {
          await returnSoldUnits({
            units: unitsToReturn,
            credit: { _id: id, invoiceNo: target.invoiceNo, date: target.date },
            locationId: target.locationId,
            businessId: target.businessId,
            stockPointId: target.stockPointId,
            reason: 'POS Invoice Edit - Quantity Reduced',
            user: session.user,
            session: dbSession,
            invoiceId: id,
            qtyByUnit: returnQtyByUnit,
            allowVerifiedInvoiceReturn: true,
          });
        }

        /* Apply sales second (deduct from stock) */
        if (unitsToSell.length > 0) {
          await sellUnits({
            units: unitsToSell,
            invoice: { _id: id, invoiceNo: target.invoiceNo, date: target.date },
            locationId: target.locationId,
            user: session.user,
            session: dbSession,
            qtyByUnit: sellQtyByUnit,
          });
        }
    };
    if (!cashier) {
      try {
        await withTransaction(reconcileStock);
      } catch (err) {
        console.error('POS invoice edit stock reconciliation failed:', err);
        return json({
          error: err.message || 'Stock reconciliation failed. Invoice was not updated.',
          code: err.code || 'STOCK_RECONCILIATION_FAILED',
        }, 500);
      }
    }
  }
  if (Array.isArray(body.data?.payments)) {
    doc.payments = body.data.payments;
    /* Everything derived from the split has to move with it. Without this an
       edited payment updated the rows on screen while PAID, DUE and STATUS
       kept the figures from the original sale. */
    const total = round2(target.exchangeSettlementAmount ?? doc.totalAmount ?? target.totalAmount ?? 0);
    doc.paid = round2(doc.payments.reduce((sum, p) => sum + Number(p.amount || 0), 0));
    doc.sellDue = Math.max(0, round2(total - doc.paid));
    doc.paymentStatus = doc.sellDue === 0 ? 'Paid' : doc.paid > 0 ? 'Part Paid' : 'Unpaid';
  }
  if (Array.isArray(body.data?.items) && !Array.isArray(body.data?.payments)) {
    /* items changed but payments were not resent: re-derive paid/due against
       the NEW total so an edited bill cannot silently become under/over paid */
    const paySum = round2((target.payments || []).reduce((sum, p) => sum + Number(p.amount || 0), 0));
    doc.paid = paySum;
    doc.sellDue = Math.max(0, round2((target.exchangeSettlementAmount ?? doc.totalAmount ?? target.totalAmount ?? 0) - paySum));
    doc.paymentStatus = doc.sellDue === 0 ? 'Paid' : paySum > 0 ? 'Part Paid' : 'Unpaid';
  }
  if (body.data?.sellNote !== undefined) doc.sellNote = body.data.sellNote;
  if (body.data?.staffNote !== undefined) doc.staffNote = body.data.staffNote;
  /* Header corrections - customer, bill date, counter and payment mode are
     bill details, not stock: safe to update in place. customerId is checked
     against the shared contact master exactly like POST does. */
  if (body.data?.customerId !== undefined) {
    doc.customerId = body.data.customerId && isValidObjectId(body.data.customerId) ? body.data.customerId : null;
    if (doc.customerId) {
      const { Customer } = await import('@/lib/contacts');
      const validCustomer = await Customer.findOne({
        _id: doc.customerId,
        contactKind: 'Customer',
      }).select('_id status').lean();
      if (!validCustomer) return json({ error: 'Selected customer does not exist.', code: 'INVALID_CUSTOMER' }, 422);
      if (String(validCustomer.status || '').toLowerCase() === 'inactive') {
        return json({ error: 'Selected customer is inactive.', code: 'CUSTOMER_INACTIVE' }, 422);
      }
    }
  }
  if (body.data?.customerContact !== undefined) doc.customerContact = String(body.data.customerContact || '');
  if (body.data?.customerSnapshot !== undefined) doc.customerSnapshot = body.data.customerSnapshot || null;
  if (body.data?.counterId !== undefined) {
    doc.counterId = body.data.counterId && isValidObjectId(body.data.counterId) ? body.data.counterId : null;
  }
  if (body.data?.billingType !== undefined) doc.billingType = String(body.data.billingType || '');
  if (body.data?.exempted !== undefined) doc.exempted = String(body.data.exempted || 'NO');
  if (body.data?.date) {
    const d = new Date(body.data.date);
    if (!Number.isNaN(d.getTime())) doc.date = d;
  }
  /* Attribution can be corrected after the sale - a bill rung up as a store
     sale and later confirmed as an Instagram order, or the reverse. */
  if (body.data?.salesChannel !== undefined) {
    doc.salesChannel = normaliseSalesChannel(body.data.salesChannel);
  }

  /* never overwrite the document number or original creator on edit */
  delete doc.invoiceNo;
  delete doc.createdByUserId;
  delete doc.createdByName;
  doc.updatedByUserId = cashierOwnerId(session);
  doc.updatedByName = String(session.name || session.email || '').trim();

  /* GSTR-1 B2BA - remember the bill as first issued, and when it was edited.
     Only the first edit records the original. (user, 11-12-2026) */
  doc.amendedAt = new Date();
  if (!target.amendedAt) {
    doc.originalDate = target.date || null;
    doc.originalTotalAmount = Number(target.totalAmount || 0);
  }

  if (cashier) {
    // Match the version validated above, so an overlapping edit cannot be
    // overwritten with stale prices. Stock and the invoice save commit together.
    const version = { _id: id, updatedAt: Object.hasOwn(target, 'updatedAt') ? target.updatedAt : { $exists: false } };
    try {
      const updated = await withTransaction(async (dbSession) => {
        if (!dbSession) throw Object.assign(new Error('Authorized invoice editing is temporarily unavailable.'), { status: 503, code: 'TRANSACTION_REQUIRED' });
        const result = await PosInvoice.findOneAndUpdate(version, doc, { new: true, runValidators: true, session: dbSession }).lean();
        if (result && reconcileStock) await reconcileStock(dbSession);
        if (result) await recordCashierEdit(approval, result, dbSession);
        return result;
      });
      if (!updated) return json({ error: 'This invoice was updated. Reload it before saving.', code: 'INVOICE_CHANGED' }, 409);
    } catch (err) {
      console.error('POS cashier invoice edit failed:', err);
      return json({ error: err.message || 'Invoice was not updated.', code: err.code || 'INVOICE_UPDATE_FAILED' }, err.status || 500);
    }
    return json({ ok: true, id });
  }

  const updated = await PosInvoice.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
  if (!updated) return json({ error: 'Not found' }, 404);

  return json({ ok: true, id });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  const restriction = roleScreenDenial(session.role, POS.screen, PERM.DELETE);
  if (restriction) return json({ error: restriction.message, code: restriction.code }, 403);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Invalid POS invoice ID.' }, 400);
  await dbConnect();

  const target = await PosInvoice.findById(id).lean();
  if (!target) return json({ ok: true });

  const locDenied = await assertDocumentLocationAccess(session, target);
  if (locDenied) return locDenied;
  const ownerDenied = assertCashierDocumentAccess(session, target);
  if (ownerDenied) return ownerDenied;

  const denied = await screenDenial({
    session, ...POS, action: PERM.DELETE, businessId: target.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  /* DELETE GUARD 1 - invoices with returns are finalized history. Returned
     units must stay returned and the return ledger must not be rewritten.
     Those bills are corrected through the return/exchange flow instead. */
  const returnCount = await PosReturn.countDocuments({ parentInvoiceId: id });
  if (returnCount > 0) {
    return json({
      error: 'This invoice has return records and cannot be deleted. Use the return/exchange flow instead.',
      code: 'INVOICE_HAS_RETURNS',
    }, 409);
  }

  /* DELETE GUARD 2 - check for stock movements referencing this invoice.
     If none exist, the invoice was never actually billed (draft/cancelled),
     so we can safely delete without stock reversal. */
  const movements = await StockMovement.find({
    refModel: 'posInvoice',
    refId: id,
  }).select('_id').lean();

  if (movements.length === 0) {
    /* No stock was moved - safe to delete directly */
    await PosInvoice.findByIdAndDelete(id);
    return json({ ok: true });
  }

  /* DELETE GUARD 3 - reverse stock for all items using returnSoldUnits.
     This puts the sold units back into stock and logs POS_RETURN_IN movements.
     Wrapped in a transaction so stock reversal and invoice deletion are atomic. */
  try {
    await withTransaction(async (dbSession) => {
      const items = (target.items || []).filter((l) => l && !l.isReturn && l.barcodeNo);
      if (items.length > 0) {
        const codes = items.map((l) => l.barcodeNo);
        /* Load units that were actually sold on THIS invoice (billingId matches)
           to ensure we reverse the exact stock that was deducted, not just any
           sold unit with the same barcode. */
        const allUnits = await loadUnits(codes, {
          businessId: target.businessId,
          session: dbSession,
          prefer: BARCODE_STATUS.SOLD,
        });
        /* Filter to units actually sold on THIS invoice. Some legacy rows may
           have billingId as ObjectId, others as string - compare both ways. */
        const units = allUnits.filter((u) => {
          const bid = u.billingId;
          return bid && (String(bid) === String(id) || String(bid._id) === String(id));
        });
        /* If no units matched by billingId (legacy data), fall back to all sold units
           with matching barcodes - this preserves backward compatibility. */
        const unitsToUse = units.length > 0 ? units : allUnits;

        const unitMap = new Map(unitsToUse.map((u) => [String(u.barcodeNo || u.barcodeGenerated), u]));
        const unitsToReturn = [];
        const qtyByUnit = new Map();

        for (const item of items) {
          const unit = unitMap.get(String(item.barcodeNo));
          if (unit) {
            unitsToReturn.push(unit);
            qtyByUnit.set(String(unit._id), Number(item.qty) || 0);
          }
        }

        if (unitsToReturn.length > 0) {
          await returnSoldUnits({
            units: unitsToReturn,
            credit: { _id: id, invoiceNo: target.invoiceNo, date: target.date },
            locationId: target.locationId,
            businessId: target.businessId,
            stockPointId: target.stockPointId,
            reason: 'POS Invoice Deleted',
            user: session.user,
            session: dbSession,
            invoiceId: id,
            qtyByUnit,
          });
        }
      }

      await PosInvoice.findByIdAndDelete(id).session(dbSession);
    });

    return json({ ok: true });
  } catch (err) {
    console.error('POS invoice delete failed:', err);
    return json({
      error: err.message || 'Failed to delete invoice. Stock reversal may have failed.',
      code: err.code || 'DELETE_FAILED',
    }, 500);
  }
}

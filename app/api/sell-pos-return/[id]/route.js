// import { cashierPosDocument } from '@/lib/cashierData';
// import { isCashierRole } from '@/lib/roles';
// import dbConnect from '@/lib/db';
// import PosReturn from '@/models/PosReturn';
// import { requireSession } from '@/lib/session';
// import { validate } from '@/lib/validate';
// import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
// import { assertDocumentLocationAccess } from '@/lib/locationAccess';
// import { assertCashierDocumentAccess } from '@/lib/posOwnership';

// const POS_RETURN = { screen: SCREENS.POS_RETURN, label: 'POS returns' };
// const FIELDS = [];

// /* /api/sell-pos-return/<id> - read one, update, delete. */

// const json = (d, s = 200) => Response.json(d, { status: s });

// export async function GET(req, { params }) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const { id } = await params;
//   await dbConnect();

//   const doc = await PosReturn.findById(id).lean();
//   if (!doc) return json({ doc: null }, 404);

//   const locDenied = await assertDocumentLocationAccess(session, doc);
//   if (locDenied) return locDenied;
//   const ownerDenied = assertCashierDocumentAccess(session, doc, 'processedByUserId');
//   if (ownerDenied) return ownerDenied;

//   /* Scoped to the credit note's own business, not to whichever business the
//      screen happens to be switched to - otherwise a restricted role could read
//      a neighbouring branch's refund through the company selector. */
//   const denied = await screenDenial({
//     session, ...POS_RETURN, action: PERM.READ, businessId: doc.businessId,
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   return json({ doc: { ...(isCashierRole(session.role) ? cashierPosDocument(doc) : doc), _id: String(doc._id) } });
// }

// export async function PUT(req, { params }) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const { id } = await params;
//   const body = await req.json();
//   await dbConnect();

//   /* Before validate(), and scoped on the stored record rather than on the
//      body, so the caller cannot name a business it may edit and then save over
//      one it may not. */
//   const target = await PosReturn.findById(id).select('businessId locationId').lean();
//   if (!target) return json({ error: 'Not found' }, 404);

//   const locDenied = await assertDocumentLocationAccess(session, target);
//   if (locDenied) return locDenied;

//   const denied = await screenDenial({
//     session, ...POS_RETURN, action: PERM.UPDATE, businessId: target.businessId,
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   const { errors, doc, ok } = validate(FIELDS, body.data || {});
//   if (!ok) return json({ errors }, 422);

//   if (Array.isArray(body.data?.items)) doc.items = body.data.items;

//   /* never overwrite the document number on edit */
//   delete doc.invoiceNo;

//   const updated = await PosReturn.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
//   if (!updated) return json({ error: 'Not found' }, 404);

//   return json({ ok: true, id });
// }

// export async function DELETE(req, { params }) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);

//   const { id } = await params;
//   await dbConnect();

//   const target = await PosReturn.findById(id).select('businessId locationId').lean();
//   if (!target) return json({ ok: true });

//   const locDenied = await assertDocumentLocationAccess(session, target);
//   if (locDenied) return locDenied;

//   const denied = await screenDenial({
//     session, ...POS_RETURN, action: PERM.DELETE, businessId: target.businessId,
//   });
//   if (denied) return json({ error: denied.message, code: denied.code }, 403);

//   await PosReturn.findByIdAndDelete(id);
//   return json({ ok: true });
// }
import { cashierPosDocument } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import PosReturn from '@/models/PosReturn';
import PosInvoice from '@/models/PosInvoice';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import PosCounter from '@/models/PosCounter';
import SalesPerson from '@/models/SalesPerson';
import User from '@/models/User';
import { Customer } from '@/lib/contacts';
import { requireSession } from '@/lib/session';
import { validate } from '@/lib/validate';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { assertCashierDocumentAccess } from '@/lib/posOwnership';
import { assertCashierHistoryAccess } from '@/lib/posHistory';
import { isPosCreditMode } from '@/lib/posFinancials';
import { round2 } from '@/lib/posRounding';

const POS_RETURN = { screen: SCREENS.POS_RETURN, label: 'POS returns' };
const FIELDS = [];

/* /api/sell-pos-return/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });

// Only rows that actually carry money describe a refund or payment. The same
// rule is used by the POS sale Payments view and the period summary.
const positivePaymentRows = (rows) => (Array.isArray(rows) ? rows : [])
  .filter((row) => row && typeof row === 'object' && Number(row.amount || 0) > 0)
  .map((row) => ({
    method: String(row.method || row.mode || '').trim() || 'Other',
    amount: round2(row.amount),
    reference: String(row.reference || row.ref || row.transactionId || '').trim(),
    note: String(row.note || '').trim(),
    date: row.date || null,
  }));

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Invalid POS return ID.' }, 400);
  await dbConnect();

  const doc = await PosReturn.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  const locDenied = await assertDocumentLocationAccess(session, doc);
  if (locDenied) return locDenied;
  const ownerDenied = await assertCashierHistoryAccess(session, doc, 'processedByUserId');
  if (ownerDenied) return ownerDenied;

  /* Scoped to the credit note's own business, not to whichever business the
     screen happens to be switched to - otherwise a restricted role could read
     a neighbouring branch's refund through the company selector. */
  const denied = await screenDenial({
    session, ...POS_RETURN, action: PERM.READ, businessId: doc.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const cashier = isCashierRole(session.role);
  const result = { ...(cashier ? cashierPosDocument(doc) : doc), _id: String(doc._id) };
  if (cashier && Array.isArray(result.items)) {
    // These legacy tax aliases and modes are invoice display data only.
    result.items = result.items.map((line, index) => {
      const saved = doc.items[index] || {};
      for (const key of ['cgstAmount', 'sgstAmount', 'igstAmount', 'gstMode']) {
        if (typeof saved[key] === 'number' || typeof saved[key] === 'string') line[key] = saved[key];
      }
      return line;
    });
    if (typeof doc.gstMode === 'string') result.gstMode = doc.gstMode;
  }

  // The return's own branch supplies the letterhead, including for returns
  // without a parent invoice or when the cashier cannot read the parent sale.
  const letterhead = 'name businessPrintName addressLine1 addressLine2 city state zipCode gstin mobile';
  const exchangeFields = 'invoiceNo businessId locationId counterId createdByUserId date createdAt totalAmount paid sellDue billingType paymentStatus payments exchangeReturnId exchangeReturnNo exchangeParentInvoiceNo exchangeCreditAmount exchangeReplacementAmount exchangeSettlementAmount exchangeRefundAmount exchangeRefundPayments loyaltyPointsEarned loyaltySchemeName loyaltyPointsRedeemed loyaltyAmount';
  const [business, location, customer, cashierUser, parent, exchange] = await Promise.all([
    doc.businessId ? Business.findById(doc.businessId).select(letterhead).lean() : null,
    doc.locationId ? CompanyLocation.findById(doc.locationId).select(`${letterhead} landmark`).lean() : null,
    doc.customerId ? Customer.findOne({ _id: doc.customerId, contactKind: 'Customer' })
      .select('contactId businessName firstName middleName lastName billingMobile billingEmail billingAddressLine1 billingAddressLine2 billingCity billingDistrict billingTaluk billingState billingCountry billingZipCode').lean() : null,
    !doc.processedBy && doc.processedByUserId ? User.findById(doc.processedByUserId).select('name').lean() : null,
    doc.parentInvoiceId && doc.businessId && doc.locationId
      ? PosInvoice.findOne({ _id: doc.parentInvoiceId, businessId: doc.businessId, locationId: doc.locationId })
        .select('invoiceNo businessId locationId counterId createdByUserId loyaltySchemeId loyaltySchemeName loyaltyPointsEarned loyaltyPointsRedeemed loyaltyAmount').lean() : null,
    doc.exchangeInvoiceId && doc.businessId && doc.locationId
      ? PosInvoice.findOne({ _id: doc.exchangeInvoiceId, businessId: doc.businessId, locationId: doc.locationId })
        .select(exchangeFields).lean() : null,
  ]);
  const parentVisible = parent && !(await assertCashierHistoryAccess(session, parent))
    && !(await screenDenial({ session, screen: SCREENS.POS, action: PERM.READ, businessId: parent.businessId }));
  const exchangeVisible = exchange && !(await assertCashierHistoryAccess(session, exchange))
    && !(await screenDenial({ session, screen: SCREENS.POS, action: PERM.READ, businessId: exchange.businessId }));

  /* Display-only lookups: the till counter and the salesperson(s) recorded on
     the returned lines. Neither is stored on the return itself. */
  const counterId = (parentVisible && parent?.counterId)
    || (exchangeVisible && exchange?.counterId)
    || doc.counterId
    || null;
  const counter = counterId && isValidObjectId(counterId)
    ? await PosCounter.findById(counterId).select('counterName').lean()
    : null;
  const counterName = counter?.counterName || '';

  const salesPersonIds = [...new Set((doc.items || [])
    .map((item) => String(item?.salesPerson || '').trim())
    .filter((value) => value && isValidObjectId(value)))];
  const salesPersons = salesPersonIds.length
    ? await SalesPerson.find({ _id: { $in: salesPersonIds } }).select('_id name').lean()
    : [];
  const salesPersonNameById = new Map(salesPersons.map((person) => [String(person._id), String(person.name || '').trim()]));
  const salesPerson = [...new Set((doc.items || []).map((item) => {
    const raw = String(item?.salesPerson || '').trim();
    if (raw) {
      const found = salesPersonNameById.get(raw);
      if (found) return found;
      if (!isValidObjectId(raw)) return raw;
    }
    return String(item?.salesPersonName || '').trim();
  }).filter(Boolean))].join(', ');

  const returnWhenRaw = doc.date || doc.createdAt || null;
  const returnWhen = returnWhenRaw ? new Date(returnWhenRaw) : null;
  const validReturnWhen = returnWhen && !Number.isNaN(returnWhen.getTime()) ? returnWhen : null;
  const returnDate = validReturnWhen
    ? validReturnWhen.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }) : '';
  const returnTime = validReturnWhen
    ? validReturnWhen.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase()
    : '';
  const returnStatus = String(doc.status || 'Completed');

  const businessName = business?.businessPrintName || business?.name || location?.businessPrintName || '';
  const locationName = location?.name || location?.businessPrintName || '';
  const address = [
    location?.addressLine1 || business?.addressLine1,
    location?.addressLine2 || business?.addressLine2,
    location?.landmark,
    location?.city || business?.city,
    location?.state || business?.state,
    location?.zipCode || business?.zipCode,
  ].filter(Boolean).join(', ');
  const customerName = doc.customerName || customer?.businessName
    || [customer?.firstName, customer?.middleName, customer?.lastName].filter(Boolean).join(' ');

  /* Refund / exchange settlement display. Only stored values are shown: the
     return's own refund rows (or its saved refund mode + amount for legacy
     returns that predate split refunds), and the linked exchange invoice's
     own settlement fields. Nothing is calculated into the database. */
  const creditMode = isPosCreditMode(doc.refundMode);
  const totalAmount = round2(doc.totalAmount);
  const storedRefundRows = positivePaymentRows(doc.refundPayments);
  const refundRows = storedRefundRows.length
    ? storedRefundRows
    : (!creditMode && Number(doc.refundAmount || 0) > 0
      ? [{ method: String(doc.refundMode || 'Cash').trim() || 'Cash', amount: round2(doc.refundAmount), reference: '', note: '', date: doc.date || null }]
      : []);
  const refundedFromReturn = refundRows.length
    ? round2(refundRows.reduce((total, row) => total + row.amount, 0))
    : (creditMode ? 0 : round2(doc.refundAmount));
  const customerCreditAmount = round2(doc.customerCreditAmount ?? (creditMode ? Math.max(0, totalAmount - refundedFromReturn) : 0));
  const exchangeRefundAmount = exchangeVisible ? round2(exchange.exchangeRefundAmount || 0) : 0;
  const exchangeRefundRows = exchangeVisible ? positivePaymentRows(exchange.exchangeRefundPayments) : [];
  const exchangeReturnId = exchangeVisible && exchange.exchangeReturnId ? String(exchange.exchangeReturnId) : '';
  // A barcode exchange refund is recorded on both the return and the exchange
  // invoice; an older credit note settled later only carries it on the exchange.
  const sameRefund = exchangeRefundAmount > 0 && exchangeRefundAmount === refundedFromReturn
    && exchangeReturnId && exchangeReturnId === String(doc._id);
  const refundedAmount = round2(refundedFromReturn + (sameRefund ? 0 : exchangeRefundAmount));
  const exchangeCreditAmount = exchangeVisible ? round2(exchange.exchangeCreditAmount || 0) : 0;
  const exchangeSettlementAmount = exchangeVisible ? round2(exchange.exchangeSettlementAmount ?? exchange.totalAmount ?? 0) : 0;
  const exchangePayments = exchangeVisible ? positivePaymentRows(exchange.payments) : [];
  // What the customer actually paid on the exchange, not what was billed on it.
  const exchangeCollected = exchangeVisible
    ? round2(exchangePayments.length
      ? exchangePayments.reduce((total, row) => total + row.amount, 0)
      : Math.max(0, Number(exchange.paid ?? 0) || 0))
    : 0;
  const exchangeApplied = exchangeVisible ? Math.min(totalAmount, Math.max(0, exchangeCreditAmount)) : 0;
  const remainingRefund = creditMode ? 0 : round2(Math.max(0, totalAmount - refundedAmount - customerCreditAmount - exchangeApplied));
  const refundStatus = doc.paymentStatus || (remainingRefund > 0 ? 'Part Refunded' : creditMode ? 'Credit' : 'Refunded');
  const displayRefundRows = sameRefund ? refundRows : [...refundRows, ...exchangeRefundRows];

  const details = {
    businessName,
    locationName,
    address,
    gstin: location?.gstin || business?.gstin || '',
    phone: location?.mobile || business?.mobile || '',
    customerName,
    customerContact: doc.customerContact || customer?.billingMobile || '',
    customerEmail: customer?.billingEmail || '',
    customerCode: doc.customerCode || customer?.contactId || '',
    customerAddress: customer ? [
      customer.billingAddressLine1, customer.billingAddressLine2, customer.billingCity,
      customer.billingDistrict, customer.billingTaluk, customer.billingState,
      customer.billingCountry, customer.billingZipCode,
    ].filter(Boolean).join(', ') : '',
    processedBy: doc.processedBy || cashierUser?.name || '',
    counterName,
    salesPerson,
    returnStatus,
    returnDate,
    returnTime,
    reason: String(doc.reason || ''),
    parentInvoice: doc.parentInvoice || (parentVisible ? parent.invoiceNo : ''),
    parentInvoiceId: doc.parentInvoiceId ? String(doc.parentInvoiceId) : '',
    exchangeInvoiceNo: exchangeVisible ? exchange.invoiceNo || doc.exchangeInvoiceNo || '' : (doc.exchangeInvoiceId ? '' : doc.exchangeInvoiceNo || ''),
    exchangeInvoiceId: doc.exchangeInvoiceId ? String(doc.exchangeInvoiceId) : '',
  };
  if (!result.parentInvoice && details.parentInvoice) result.parentInvoice = details.parentInvoice;
  result.details = details;
  result.refundPayments = displayRefundRows;
  result.exchangeRefundPayments = sameRefund ? [] : exchangeRefundRows;
  result.refundSummary = {
    creditMode,
    totalReturnAmount: totalAmount,
    refundedAmount,
    remainingRefund,
    customerCreditAmount,
    refundStatus,
    refundMode: doc.refundMode || '',
    exchangeAdjustmentAmount: exchangeCreditAmount,
    exchangeAdditionalCollected: exchangeCollected,
    exchangeSettlementAmount,
    exchangeRefundAmount,
    exchangeRefunded: exchangeRefundAmount > 0 && !sameRefund,
  };
  result.exchangeInvoice = exchangeVisible ? {
    ...(cashier ? cashierPosDocument(exchange) : exchange),
    _id: String(exchange._id),
    invoiceNo: exchange.invoiceNo || '',
    businessName,
    locationName,
    customerName,
    customerContact: doc.customerContact || customer?.billingMobile || '',
    payments: exchangePayments,
    exchangeRefundPayments: exchangeRefundRows,
    exchangeCreditAmount,
    exchangeReplacementAmount: round2(exchange.exchangeReplacementAmount || 0),
    exchangeSettlementAmount: round2(exchange.exchangeSettlementAmount || 0),
    exchangeRefundAmount,
  } : null;

  /* Loyalty snapshot stored on the return when it was processed. Receipts
     and views read these stored figures only - nothing is recalculated and
     no customer balance is touched by viewing. */
  const loyalty = {
    pointsReturned: Math.max(0, Math.floor(Number(doc.loyaltyPointsReturned) || 0)),
    pointsRestored: Math.max(0, Math.floor(Number(doc.loyaltyPointsRestored) || 0)),
    schemeId: doc.loyaltySchemeId ? String(doc.loyaltySchemeId) : '',
    schemeName: String(doc.loyaltySchemeName || (parentVisible ? parent?.loyaltySchemeName || '' : '') || ''),
    originalPointsEarned: parentVisible ? Math.max(0, Math.floor(Number(parent?.loyaltyPointsEarned) || 0)) : 0,
    originalPointsRedeemed: parentVisible ? Math.max(0, Math.floor(Number(parent?.loyaltyPointsRedeemed) || 0)) : 0,
    exchangePointsEarned: exchangeVisible ? Math.max(0, Math.floor(Number(exchange?.loyaltyPointsEarned) || 0)) : 0,
    exchangeSchemeName: exchangeVisible ? String(exchange?.loyaltySchemeName || '') : '',
  };
  result.loyalty = loyalty;

  return Response.json({
    doc: result,
    print: {
      businessName,
      locationName,
      address,
      gstin: location?.gstin || business?.gstin || '',
      phone: location?.mobile || business?.mobile || '',
      customerCode: doc.customerCode || customer?.contactId || '',
      customerContact: doc.customerContact || customer?.billingMobile || '',
      customerEmail: customer?.billingEmail || '',
      customerAddress: details.customerAddress,
      processedBy: doc.processedBy || cashierUser?.name || '',
      parentInvoice: doc.parentInvoice || (parentVisible ? parent.invoiceNo : ''),
      customerName,
      counterName,
      salesPerson,
      returnStatus,
      returnDate,
      returnTime,
      reason: String(doc.reason || ''),
      loyalty,
    },
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  /* Before validate(), and scoped on the stored record rather than on the
     body, so the caller cannot name a business it may edit and then save over
     one it may not. */
  const target = await PosReturn.findById(id).select('businessId locationId date totalAmount amendedAt processedByUserId').lean();
  if (!target) return json({ error: 'Not found' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, target);
  if (locDenied) return locDenied;
  const ownerDenied = assertCashierDocumentAccess(session, target, 'processedByUserId');
  if (ownerDenied) return ownerDenied;

  const denied = await screenDenial({
    session, ...POS_RETURN, action: PERM.UPDATE, businessId: target.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);

  if (Array.isArray(body.data?.items)) doc.items = body.data.items;

  /* never overwrite the document number on edit */
  delete doc.invoiceNo;

  /* GSTR-1 CDNRA - remember the note as first issued, and when it was
     edited. Only the first edit records the original. (user, 11-12-2026) */
  doc.amendedAt = new Date();
  if (!target.amendedAt) {
    doc.originalDate = target.date || null;
    doc.originalTotalAmount = Number(target.totalAmount || 0);
  }

  const updated = await PosReturn.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
  if (!updated) return json({ error: 'Not found' }, 404);

  return json({ ok: true, id });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const target = await PosReturn.findById(id).select('businessId locationId processedByUserId').lean();
  if (!target) return json({ ok: true });

  const locDenied = await assertDocumentLocationAccess(session, target);
  if (locDenied) return locDenied;
  const ownerDenied = assertCashierDocumentAccess(session, target, 'processedByUserId');
  if (ownerDenied) return ownerDenied;

  const denied = await screenDenial({
    session, ...POS_RETURN, action: PERM.DELETE, businessId: target.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  await PosReturn.findByIdAndDelete(id);
  return json({ ok: true });
}

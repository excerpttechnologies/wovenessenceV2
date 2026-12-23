import mongoose from 'mongoose';
import LoyaltyPoint from '@/models/LoyaltyPoint';
import LoyaltyLedger, { LOYALTY_KIND } from '@/models/LoyaltyLedger';
import PosReturn from '@/models/PosReturn';
import {
  schemeToRules, pointsEarnedFor, redemptionValue, loyaltyTaxableBase,
} from '@/lib/loyalty';
import { posLinePricing } from '@/lib/posPricing';
import { round2 } from '@/lib/posRounding';
import { barcodeKey } from '@/lib/barcodeValue';

/* LOYALTY ON POS RETURNS.

   A return has to give the customer back the points that the returned goods
   actually paid for - never a copy of whatever the original bill earned:

     - points EARNED on the original sale are reversed (a negative REVERSAL
       ledger row) in proportion to the value returned; a full return
       reverses them in full;
     - points REDEEMED on the original sale are restored (a positive RESTORE
       ledger row) in the same proportion, as a fresh non-expiring lot so the
       points the customer spent come back to them.

   Attribution is cumulative: each return looks at what earlier active
   returns already returned and already reversed/restored, so two partial
   returns together reverse exactly the earned points and never more.

   The reversal is written once, inside the return's transaction, and the
   resulting figures are stamped on the PosReturn. Printing, viewing or
   refreshing a return only reads those stored figures. */

const EPSILON = Number.EPSILON;
const validId = (value) => {
  const text = value == null ? '' : String(value);
  return mongoose.isValidObjectId(text) ? new mongoose.Types.ObjectId(text) : null;
};
const idString = (value) => {
  const text = value == null ? '' : String(value);
  return mongoose.isValidObjectId(text) ? text : '';
};
const wholePoints = (value) => Math.max(0, Math.floor(Number(value) || 0));
const hasValue = (value) => value != null && value !== '';
const savedNumber = (value) => (hasValue(value) && Number.isFinite(Number(value)) ? Number(value) : null);

const round3 = (value) => {
  const n = Math.round(((Number(value) || 0) + EPSILON) * 1000) / 1000;
  return Object.is(n, -0) ? 0 : n;
};

const lineNetSigned = (item) => {
  const stored = savedNumber(item?.netAmount ?? item?.lineTotal);
  const base = stored !== null ? Math.abs(stored) : posLinePricing(item).netAmount;
  return item?.isReturn ? -base : base;
};

const lineTaxSigned = (item) => {
  const signedLine = lineNetSigned(item);
  const rate = Number(item?.gst || 0);
  return signedLine - signedLine / (1 + rate / 100);
};

/**
 * What the original sale actually granted: its earned and redeemed points,
 * the scheme it used and the taxable base the earning was worked out on.
 * Mirrors the sale route's itemsTax / finalItemsNet arithmetic exactly.
 */
export function originalSaleLoyalty(invoice) {
  const inv = invoice || {};
  const items = Array.isArray(inv.items) ? inv.items : [];
  const itemsTax = round2(items.reduce((sum, item) => sum + lineTaxSigned(item), 0));
  const finalItemsNet = round2(items.reduce((sum, item) => sum + lineNetSigned(item), 0));
  const rawNetTotal = round2(Math.max(0, Number(inv.totalAmount) || 0));
  const taxableBase = round2(Math.max(0, items.length ? finalItemsNet - itemsTax : rawNetTotal));
  const loyaltyAmount = round2(Math.max(0, Number(inv.loyaltyAmount) || 0));
  const schemeId = idString(inv.loyaltySchemeId);
  return {
    earned: wholePoints(inv.loyaltyPointsEarned),
    redeemed: wholePoints(inv.loyaltyPointsRedeemed),
    loyaltyAmount,
    taxableBase,
    payableBase: round2(loyaltyTaxableBase(taxableBase, loyaltyAmount)),
    schemeId,
    schemeName: String(inv.loyaltySchemeName || ''),
  };
}

/**
 * How far the returns against one invoice have got: whether every sold
 * quantity has now been returned, and the cumulative taxable value returned
 * across earlier active returns plus the one being created.
 */
export function returnProgress({ invoice, priorReturns = [], currentReturn = null } = {}) {
  const soldByKey = new Map();
  for (const item of (Array.isArray(invoice?.items) ? invoice.items : [])) {
    if (!item || item.isReturn) continue;
    const code = String(item.barcodeNo || item.barcode || '').trim();
    if (!code) continue;
    /* upper-cased like sameBarcode() - "9a1135" and "9A1135" are one unit */
    const key = barcodeKey(code).toUpperCase();
    const qty = Math.abs(Number(item.qty) || 0);
    if (qty > 0) soldByKey.set(key, round3((soldByKey.get(key) || 0) + qty));
  }

  const returnedByKey = new Map();
  const addReturned = (doc) => {
    for (const item of (Array.isArray(doc?.items) ? doc.items : [])) {
      const code = String(item?.barcodeNo || item?.barcode || '').trim();
      if (!code) continue;
      const key = barcodeKey(code).toUpperCase();
      const qty = Math.abs(Number(item?.qty) || 0);
      if (qty > 0) returnedByKey.set(key, round3((returnedByKey.get(key) || 0) + qty));
    }
  };
  for (const ret of priorReturns) addReturned(ret);
  if (currentReturn) addReturned(currentReturn);

  const soldKeys = [...soldByKey.entries()].filter(([, qty]) => qty > 0.0005);
  const fullReturn = soldKeys.length > 0
    && soldKeys.every(([key, qty]) => (returnedByKey.get(key) || 0) + 0.0005 >= qty);

  const priorTaxable = priorReturns.reduce((sum, ret) => sum + (Number(ret?.taxableAmount) || 0), 0);
  const currentTaxable = Number(currentReturn?.taxableAmount) || 0;
  const priorReturnedPoints = priorReturns.reduce((sum, ret) => sum + wholePoints(ret?.loyaltyPointsReturned), 0);
  const priorRestoredPoints = priorReturns.reduce((sum, ret) => sum + wholePoints(ret?.loyaltyPointsRestored), 0);

  return {
    soldByKey,
    returnedByKey,
    fullReturn,
    cumReturnTaxable: round2(priorTaxable + currentTaxable),
    priorReturnedPoints,
    priorRestoredPoints,
  };
}

/**
 * The points this return should reverse/restore now, given what earlier
 * returns on the same bill already took care of. Cumulative targets minus
 * the prior figures keep partial returns from ever exceeding the original
 * earned/redeemed points, and the last (full) return closes the gap exactly.
 */
export function returnLoyaltyFor({
  original, rules = null, cumReturnTaxable = 0, fullReturn = false,
  priorReversed = 0, priorRestored = 0,
} = {}) {
  const earned = wholePoints(original?.earned);
  const redeemed = wholePoints(original?.redeemed);
  const base = Math.max(0, Number(original?.taxableBase) || 0);
  const payableBase = Math.max(0, Number(original?.payableBase) || 0);
  const ratio = fullReturn
    ? 1
    : (base > 0 ? Math.min(1, Math.max(0, (Number(cumReturnTaxable) || 0) / base)) : 0);

  const targetReturned = fullReturn
    ? earned
    : (earned > 0
      ? Math.min(earned, rules
        ? pointsEarnedFor(rules, round2(payableBase * ratio))
        : Math.round(earned * ratio + EPSILON))
      : 0);
  const targetRestored = fullReturn
    ? redeemed
    : Math.min(redeemed, Math.round(redeemed * ratio + EPSILON));

  const alreadyReversed = wholePoints(priorReversed);
  const alreadyRestored = wholePoints(priorRestored);
  const pointsReturned = Math.max(0, Math.min(earned - alreadyReversed, targetReturned - alreadyReversed));
  const pointsRestored = Math.max(0, Math.min(redeemed - alreadyRestored, targetRestored - alreadyRestored));

  const reversedAmount = round2(payableBase * ratio);
  const restoredAmount = rules
    ? redemptionValue(rules, pointsRestored)
    : (redeemed > 0 && Number(original?.loyaltyAmount) > 0
      ? round2(Number(original.loyaltyAmount) * (pointsRestored / redeemed))
      : 0);

  return {
    ratio,
    targetReturned,
    targetRestored,
    pointsReturned,
    pointsRestored,
    reversedAmount,
    restoredAmount,
  };
}

/**
 * Ledger rows for this return: a negative REVERSAL when earned points are
 * taken back, a positive RESTORE when redeemed points are handed back.
 * `returnId` ties both rows to the credit note so it can never be applied twice.
 */
export function buildReturnLoyaltyRows({
  invoice, credit, pointsReturned = 0, pointsRestored = 0,
  reversedAmount = 0, restoredAmount = 0,
  schemeId = '', schemeName = '', createdBy = '',
  businessId = null, locationId = null, customerId = null, returnId = null,
} = {}) {
  const rows = [];
  const returned = wholePoints(pointsReturned);
  const restored = wholePoints(pointsRestored);
  const business = validId(businessId) || validId(invoice?.businessId);
  const customer = validId(customerId) || validId(invoice?.customerId);
  const returnDocId = validId(returnId) || validId(credit?._id);
  if (!business || !customer || (!returned && !restored)) return rows;

  const returnNo = String(credit?.invoiceNo || '');
  const base = {
    businessId: business,
    locationId: validId(locationId) || validId(credit?.locationId) || validId(invoice?.locationId),
    customerId: customer,
    invoiceId: validId(invoice?._id),
    invoiceNo: String(invoice?.invoiceNo || ''),
    returnId: returnDocId,
    returnNo,
    parentInvoiceId: validId(invoice?._id),
    parentInvoiceNo: String(invoice?.invoiceNo || ''),
    schemeId: validId(schemeId),
    schemeName: String(schemeName || ''),
    createdBy: String(createdBy || ''),
  };

  if (returned > 0) {
    rows.push({
      ...base,
      kind: LOYALTY_KIND.REVERSAL,
      points: -returned,
      amount: round2(reversedAmount),
      expiresAt: null,
      note: `${returned} points reversed on return ${returnNo || 'this return'}`,
    });
  }
  if (restored > 0) {
    rows.push({
      ...base,
      kind: LOYALTY_KIND.RESTORE,
      points: restored,
      amount: round2(restoredAmount),
      expiresAt: null,
      note: `${restored} redeemed points restored on return ${returnNo || 'this return'}`,
    });
  }
  return rows;
}

/**
 * Apply the loyalty reversal for a freshly created POS return, inside the
 * same transaction. Idempotent on the return's own id: a repeat call only
 * re-syncs the stored snapshot and never writes the ledger twice.
 */
export async function applyReturnLoyaltyReversal({
  dbSession = null, invoice, credit, priorReturns = [], createdBy = '',
} = {}) {
  if (!invoice || !credit) return { pointsReturned: 0, pointsRestored: 0, rowsCreated: 0 };

  const sessionOpt = dbSession ? { session: dbSession } : {};
  const businessId = validId(credit.businessId) || validId(invoice.businessId);
  const locationId = validId(credit.locationId) || validId(invoice.locationId);
  const customerId = validId(invoice.customerId) || validId(credit.customerId);
  const creditId = validId(credit._id);
  const original = originalSaleLoyalty(invoice);

  if (!businessId || !customerId) {
    const fields = {
      loyaltyPointsReturned: 0,
      loyaltyPointsRestored: 0,
      loyaltySchemeId: validId(original.schemeId),
      loyaltySchemeName: original.schemeName || '',
    };
    if (creditId) await PosReturn.updateOne({ _id: creditId }, { $set: fields }, sessionOpt);
    Object.assign(credit, fields);
    return { pointsReturned: 0, pointsRestored: 0, rowsCreated: 0 };
  }

  /* Already reversed/restored for this credit note? Never write again. */
  if (creditId) {
    let existingQ = LoyaltyLedger.find({
      returnId: creditId,
      kind: { $in: [LOYALTY_KIND.REVERSAL, LOYALTY_KIND.RESTORE] },
    });
    if (dbSession) existingQ = existingQ.session(dbSession);
    const existingRows = await existingQ.lean();
    if (existingRows.length) {
      let pointsReturned = 0;
      let pointsRestored = 0;
      for (const row of existingRows) {
        if (row.kind === LOYALTY_KIND.REVERSAL) pointsReturned += wholePoints(Math.abs(Number(row.points) || 0));
        else if (row.kind === LOYALTY_KIND.RESTORE) pointsRestored += wholePoints(row.points);
      }
      const schemeRow = existingRows.find((row) => row.schemeId) || existingRows[0] || {};
      const fields = {
        loyaltyPointsReturned: pointsReturned,
        loyaltyPointsRestored: pointsRestored,
        loyaltySchemeId: validId(schemeRow.schemeId) || validId(original.schemeId),
        loyaltySchemeName: String(schemeRow.schemeName || original.schemeName || ''),
      };
      if (Number(credit.loyaltyPointsReturned || 0) !== fields.loyaltyPointsReturned
        || Number(credit.loyaltyPointsRestored || 0) !== fields.loyaltyPointsRestored
        || String(credit.loyaltySchemeName || '') !== fields.loyaltySchemeName) {
        await PosReturn.updateOne({ _id: creditId }, { $set: fields }, sessionOpt);
        Object.assign(credit, fields);
      }
      return {
        pointsReturned, pointsRestored,
        schemeId: fields.loyaltySchemeId ? String(fields.loyaltySchemeId) : '',
        schemeName: fields.loyaltySchemeName,
        alreadyApplied: true,
        rowsCreated: 0,
      };
    }
  }

  /* The movement the original sale recorded - the truth about what was
     actually earned, redeemed and on what amount it was earned. */
  const invoiceId = validId(invoice._id);
  let saleRowsQ = LoyaltyLedger.find({
    businessId,
    customerId,
    invoiceId,
    kind: { $in: [LOYALTY_KIND.EARN, LOYALTY_KIND.REDEEM] },
  });
  if (dbSession) saleRowsQ = saleRowsQ.session(dbSession);
  const saleRows = await saleRowsQ.lean();
  const earnRow = saleRows.find((row) => row.kind === LOYALTY_KIND.EARN && Number(row.points) > 0)
    || saleRows.find((row) => Number(row.points) > 0);
  const redeemRow = saleRows.find((row) => row.kind === LOYALTY_KIND.REDEEM && Number(row.points) < 0)
    || saleRows.find((row) => Number(row.points) < 0);

  const earned = Math.max(original.earned, earnRow ? wholePoints(earnRow.points) : 0);
  const redeemed = Math.max(original.redeemed, redeemRow ? wholePoints(Math.abs(Number(redeemRow.points) || 0)) : 0);
  const loyaltyAmount = redeemRow && Number(redeemRow.amount) > 0
    ? round2(redeemRow.amount)
    : original.loyaltyAmount;
  const schemeKey = [
    original.schemeId,
    idString(invoice.loyaltySchemeId),
    idString(earnRow?.schemeId),
    idString(redeemRow?.schemeId),
  ].find(Boolean) || '';
  let schemeName = original.schemeName
    || String(earnRow?.schemeName || '')
    || String(redeemRow?.schemeName || '')
    || String(invoice.loyaltySchemeName || '');

  /* The scheme the original sale used - read by its stored id, not by
     today's eligibility, so an expired or edited master still attributes
     the return the way the sale earned it. */
  let rules = null;
  if (schemeKey) {
    let schemeQ = LoyaltyPoint.findById(schemeKey);
    if (dbSession) schemeQ = schemeQ.session(dbSession);
    const schemeDoc = await schemeQ.lean();
    rules = schemeToRules(schemeDoc);
    if (!schemeName && rules?.name) schemeName = rules.name;
  }

  const earnBase = earnRow && Number.isFinite(Number(earnRow.amount)) && Number(earnRow.amount) > 0
    ? round2(Number(earnRow.amount))
    : round2(loyaltyTaxableBase(original.taxableBase, rules ? redemptionValue(rules, redeemed) : loyaltyAmount));
  const plan = {
    ...original,
    earned,
    redeemed,
    loyaltyAmount,
    payableBase: Math.max(0, earnBase),
    schemeId: schemeKey,
    schemeName,
  };

  /* Prior reversal/restore rows already in the ledger for this invoice -
     authoritative even if an earlier return document was edited later. */
  let priorRowsQ = LoyaltyLedger.find({
    businessId,
    customerId,
    parentInvoiceId: invoiceId,
    kind: { $in: [LOYALTY_KIND.REVERSAL, LOYALTY_KIND.RESTORE] },
    ...(creditId ? { returnId: { $ne: creditId } } : {}),
  });
  if (dbSession) priorRowsQ = priorRowsQ.session(dbSession);
  const priorLedgerRows = await priorRowsQ.lean();

  const progress = returnProgress({ invoice, priorReturns, currentReturn: credit });
  let priorReversed = 0;
  let priorRestored = 0;
  if (priorLedgerRows.length) {
    for (const row of priorLedgerRows) {
      if (row.kind === LOYALTY_KIND.REVERSAL) priorReversed += wholePoints(Math.abs(Number(row.points) || 0));
      else if (row.kind === LOYALTY_KIND.RESTORE) priorRestored += wholePoints(row.points);
    }
  } else {
    priorReversed = progress.priorReturnedPoints;
    priorRestored = progress.priorRestoredPoints;
  }

  const target = returnLoyaltyFor({
    original: plan,
    rules,
    cumReturnTaxable: progress.cumReturnTaxable,
    fullReturn: progress.fullReturn,
    priorReversed,
    priorRestored,
  });

  const rows = buildReturnLoyaltyRows({
    invoice,
    credit,
    pointsReturned: target.pointsReturned,
    pointsRestored: target.pointsRestored,
    reversedAmount: target.reversedAmount,
    restoredAmount: target.restoredAmount,
    schemeId: schemeKey,
    schemeName,
    createdBy,
    businessId,
    locationId,
    customerId,
    returnId: creditId,
  });
  if (rows.length) {
    await LoyaltyLedger.insertMany(rows, sessionOpt);
  }

  const fields = {
    loyaltyPointsReturned: target.pointsReturned,
    loyaltyPointsRestored: target.pointsRestored,
    loyaltySchemeId: validId(schemeKey),
    loyaltySchemeName: schemeName,
  };
  if (creditId) await PosReturn.updateOne({ _id: creditId }, { $set: fields }, sessionOpt);
  Object.assign(credit, fields);

  return {
    pointsReturned: target.pointsReturned,
    pointsRestored: target.pointsRestored,
    reversedAmount: target.reversedAmount,
    restoredAmount: target.restoredAmount,
    rowsCreated: rows.length,
  };
}

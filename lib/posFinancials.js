import { roundRupee } from '@/lib/posRounding';
import { uomTypeOf } from '@/lib/barcodeUnits';
import { istDateString } from '@/lib/stockAge';

const units = (value, scale) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.sign(amount) * Math.round((Math.abs(amount) + Number.EPSILON) * scale) : 0;
};
export const paise = value => units(value, 100);
const rupees = value => value / 100;
export function proratedReturnValue(amount, soldQty, qty, previousQty = 0) {
  const before = Number(previousQty) || 0;
  return rupees(paise(amount * (before + Number(qty)) / soldQty) - paise(amount * before / soldQty));
}
const words = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
const excludedStatuses = /^\s*(cancelled|canceled|void|voided|draft|deleted|failed|pending|incomplete)\s*$/i;
export const activePosTransaction = {
  status: { $not: excludedStatuses },
  paymentStatus: { $not: excludedStatuses },
  cancelledAt: null, voidedAt: null, deletedAt: null,
};
export const isPosCreditMode = mode => ['exchange credit', 'customer credit', 'store credit', 'credit note', 'credit']
  .includes(words(mode).replace(/[_-]+/g, ' '));
export const validPosRequestId = value => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
const isLoyalty = row => row.loyalty === true || /^loyalty/.test(words(row.method));

function bucket(method) {
  const name = words(method);
  if (['upi/card', 'upi', 'paytm', 'phonepe', 'gpay', 'google pay'].includes(name)) return 'UPI';
  if (name === 'cash') return 'Cash';
  if (/bank|deposit|neft|imps|rtgs/.test(name)) return 'Bank';
  return name ? name.replace(/\b\w/g, char => char.toUpperCase()) : 'Other';
}

export function exchangeAmounts(replacementSubtotal, returnValue, appliedCredit = returnValue, { roundReplacement = true } = {}) {
  const replacement = paise(roundReplacement ? roundRupee(replacementSubtotal) : replacementSubtotal);
  const returned = Math.max(0, paise(returnValue));
  const applied = Math.max(0, Math.min(returned, paise(appliedCredit)));
  return {
    replacementAmount: rupees(replacement),
    difference: rupees(replacement - returned),
    settlementDue: rupees(replacement - applied),
    refundDue: rupees(Math.max(0, applied - replacement)),
  };
}

export function refundableCredit(note) {
  const amount = note.customerCreditAmount ?? (
    isPosCreditMode(note.refundMode) ? note.totalAmount : rupees(paise(note.totalAmount) - paise(note.refundAmount))
  );
  return rupees(Math.max(0, paise(amount)));
}

export function settlePosRefund(limit, { mode, amount, payments } = {}) {
  const maximum = Math.max(0, paise(limit));
  const credit = isPosCreditMode(mode);
  if (payments !== undefined && (!Array.isArray(payments) || payments.length > 20)) {
    throw new TypeError('Enter valid refund payments.');
  }
  const split = payments?.length > 0;
  if (words(mode) === 'split' && !split) throw new TypeError('Enter the amount paid by each refund method.');
  const rows = split ? payments : credit ? [] : [{ method: mode || 'Cash', amount: amount === '' ? limit : amount ?? limit }];
  let paid = 0;
  const refundPayments = rows.map(row => {
    const method = String(row?.method || '').trim();
    const value = Number(row?.amount);
    if (!method || method.length > 60 || isPosCreditMode(method) || isLoyalty(row)
      || !Number.isFinite(value) || value < 0 || (split && paise(value) === 0)) {
      throw new TypeError('Enter a valid refund amount and payment method.');
    }
    const cents = paise(value);
    paid += cents;
    return { method, amount: rupees(cents) };
  }).filter(row => row.amount > 0);
  if (paid > maximum) throw new RangeError('The refund cannot exceed ' + rupees(maximum).toFixed(2) + '.');
  return {
    refundAmount: rupees(paid),
    refundMode: refundPayments.length > 1 ? 'Split' : refundPayments[0]?.method || mode || 'Cash',
    refundPayments,
    customerCreditAmount: credit ? rupees(maximum - paid) : 0,
  };
}

export function createPosFinancialSummary() {
  const received = new Map([['Cash', 0], ['UPI', 0], ['Bank', 0]]);
  const refunded = new Map();
  const sold = { PC: 0, MTR: 0 };
  const returned = { PC: 0, MTR: 0 };
  let totalSalesInvoices = 0;
  let totalReturnTransactions = 0;
  let totalExchangeTransactions = 0;
  let gross = 0;
  let credits = 0;
  const add = (map, label, amount) => map.set(label, (map.get(label) || 0) + amount);
  function addQuantity(quantity, line) {
    const uom = words(line.uomType);
    const kind = uom === 'mtr' ? 'MTR' : ['pc', 'pcs', 'piece', 'pieces'].includes(uom) ? 'PC' : uomTypeOf(line.uom);
    quantity[kind] += Math.abs(units(line.qty, 1000));
  }
  return {
    sale(doc) {
      totalSalesInvoices++;
      if (doc.transactionType === 'EXCHANGE') totalExchangeTransactions++;
      gross += paise(doc.grossAmount ?? doc.totalAmount);
      for (const line of doc.items || []) if (!line.isReturn) addQuantity(sold, line);
      const rows = doc.payments?.some(row => paise(row?.amount) !== 0)
        ? doc.payments : [{ method: doc.billingType, amount: doc.paid }];
      const bill = new Map();
      let tender = 0;
      for (const row of rows) {
        if (!row || isPosCreditMode(row.method)) continue;
        const amount = paise(row.amount);
        if (amount > 0) {
          tender += amount;
          if (!isLoyalty(row)) add(bill, bucket(row.method), amount);
        } else if (amount < 0 && doc.transactionType === 'EXCHANGE' && !isLoyalty(row)
          && !((doc.linkedReturn?.refundAmount > 0) && !isPosCreditMode(doc.linkedReturn.refundMode)
            && istDateString(doc.linkedReturn.date) === istDateString(doc.date))) {
          add(refunded, bucket(row.method), -amount);
        }
      }
      for (const row of doc.exchangeRefundPayments || []) add(refunded, bucket(row.method), paise(row.amount));
      let change = Math.max(0, tender - Math.max(0, paise(doc.settlementAmount ?? doc.totalAmount)));
      for (const label of new Set(['Cash', 'Bank', 'UPI', ...bill.keys()])) {
        const paid = bill.get(label) || 0;
        const deduction = Math.min(paid, change);
        change -= deduction;
        add(received, label, paid - deduction);
      }
    },
    returnNote(doc) {
      totalReturnTransactions++;
      credits += Math.abs(paise(doc.totalAmount));
      for (const line of doc.items || []) addQuantity(returned, line);
      const rows = Array.isArray(doc.refundPayments) ? doc.refundPayments : [{ method: doc.refundMode, amount: doc.refundAmount }];
      for (const row of rows) {
        const amount = paise(row?.amount);
        if (amount > 0 && !isPosCreditMode(row.method) && !isLoyalty(row)) add(refunded, bucket(row.method), amount);
      }
    },
    result() {
      const sum = map => [...map.values()].reduce((total, amount) => total + amount, 0);
      const labels = new Set([...received.keys(), ...refunded.keys()]);
      const netBy = new Map([...labels].map(label => [label, (received.get(label) || 0) - (refunded.get(label) || 0)]));
      const net = sum(netBy);
      const quantity = (kind) => ({
        sold: sold[kind] / 1000, returned: returned[kind] / 1000, net: (sold[kind] - returned[kind]) / 1000,
      });
      const pcs = quantity('PC');
      const mtr = quantity('MTR');
      const qtyText = value => value.toLocaleString('en-IN', { maximumFractionDigits: 3 });
      return {
        count: totalSalesInvoices, totalSalesInvoices, totalReturnTransactions, totalExchangeTransactions,
        grossSales: rupees(gross), totalReturns: rupees(credits), netSales: rupees(gross - credits),
        totalAmount: rupees(gross - credits),
        grossCollected: rupees(sum(received)), actualRefundedAmount: rupees(sum(refunded)), netCollected: rupees(net),
        paid: rupees(net), cashCollection: rupees(netBy.get('Cash')), upiCollection: rupees(netBy.get('UPI')),
        bankCollection: rupees(netBy.get('Bank')),
        otherCollections: [...netBy].filter(([label]) => !['Cash', 'UPI', 'Bank'].includes(label)).map(([label, amount]) => ({ label, amount: rupees(amount) })),
        paidBy: [...netBy].map(([label, amount]) => ({ label, amount: rupees(amount) })),
        refundedBy: [...refunded].map(([label, amount]) => ({ label, amount: rupees(amount) })),
        pcsSold: pcs.sold, pcsReturned: pcs.returned, netPcsSold: pcs.net,
        mtrSold: mtr.sold, mtrReturned: mtr.returned, netMtrSold: mtr.net,
        qtyHeadline: qtyText(pcs.net) + ' PCS · ' + qtyText(mtr.net) + ' MTR',
        countBy: [{ label: 'Returns', amount: totalReturnTransactions }, { label: 'Exchanges', amount: totalExchangeTransactions }],
        salesBy: [{ label: 'Gross sales', amount: rupees(gross) }, { label: 'Returns', amount: -rupees(credits) }],
        qtyBy: [{ label: 'Net PCS', amount: pcs.net }, { label: 'Net MTR', amount: mtr.net }],
      };
    },
  };
}

import { round2 } from './posRounding.js';

const hasValue = (value) => value != null && value !== '';
const savedAmount = (value) => hasValue(value) && Number.isFinite(Number(value)) ? Number(value) : null;
const sum = (a, b) => a == null && b == null ? null : round2((a ?? 0) + (b ?? 0));

// Display the saved GST components when present. Older POS receipts store a
// combined tax amount. Follow the POS intrastate split for those receipts,
// or show the full saved amount as IGST when their saved tax mode says so.
export function returnInvoiceTax(doc) {
  const groups = new Map();
  for (const item of Array.isArray(doc.items) ? doc.items : []) {
    const hsn = item.hsn || '—';
    const rate = savedAmount(item.gst);
    const cgst = savedAmount(item.cgst ?? item.cgstAmount);
    const sgst = savedAmount(item.sgst ?? item.sgstAmount);
    const igst = savedAmount(item.igst ?? item.igstAmount);
    const tax = savedAmount(item.taxAmount) ?? sum(sum(cgst, sgst), igst);
    const explicit = Boolean(cgst || sgst || igst);
    const interstate = explicit ? Boolean(igst) : /^(igst|inter[\s_-]?state)$/i.test(item.gstMode || doc.gstMode || '');
    const key = JSON.stringify([hsn, rate, interstate, explicit]);
    const group = groups.get(key) || { key, hsn, rate, interstate, explicit, taxable: null, tax: null, cgst: null, sgst: null, igst: null };
    group.taxable = sum(group.taxable, savedAmount(item.taxableAmount));
    group.tax = sum(group.tax, tax);
    group.cgst = sum(group.cgst, cgst);
    group.sgst = sum(group.sgst, sgst);
    group.igst = sum(group.igst, igst);
    groups.set(key, group);
  }

  let splitTax = 0;
  const rows = Array.from(groups.values(), row => {
    if (row.explicit || row.tax == null) return row;
    if (row.interstate) return { ...row, igst: row.tax };
    // Carry the rounding across HSN groups so odd paise do not all go to CGST.
    const previousShare = round2(splitTax / 2);
    splitTax = round2(splitTax + row.tax);
    const cgst = round2(round2(splitTax / 2) - previousShare);
    return { ...row, cgst, sgst: round2(row.tax - cgst) };
  });
  const totals = {};
  for (const key of ['taxable', 'cgst', 'sgst', 'igst', 'tax']) {
    totals[key] = rows.reduce((total, row) => sum(total, row[key]), null);
  }
  totals.taxable = savedAmount(doc.taxableAmount) ?? totals.taxable;
  totals.tax = savedAmount(doc.taxAmount) ?? totals.tax;
  return { rows, totals, hasIgst: rows.some(row => row.interstate) };
}

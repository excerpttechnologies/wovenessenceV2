import { splitGst } from '../storeSell.js';
import { invoiceGst, savedInvoiceLines } from './buildINV01.js';

const paise = value => value == null || value === '' ? NaN : Math.round(Number(value) * 100);

function setAmount(row, keys, displayKey, value) {
  const savedKeys = keys.filter(key => Object.hasOwn(row, key));
  const fields = savedKeys.length ? savedKeys : [Object.hasOwn(row, 'Before Tax') ? displayKey : keys[0]];
  for (const key of fields) row[key] = value / 100;
}

// Correct minor intra-state rounding using the saved line amounts as the tax base.
// Keep the rounding difference in the invoice's Round Off field.
export function salesInvoiceRounding(invoice, { allocateLineRoundOff = false } = {}) {
  const lines = savedInvoiceLines(invoice.items);
  if (!lines.length) return null;
  const before = { cgst: 0, sgst: 0, taxable: 0, net: 0 };
  let correctedTax = 0;
  let correctedNet = 0;
  let lineCount = 0;
  const items = [...invoice.items];
  for (const [index, line] of lines.entries()) {
    const base = paise(line.beforeTax ?? line.taxableAmount ?? line.taxableValue);
    const rate = Number(line.gstPct);
    const cgst = paise(line.cgst ?? line.cgstAmount ?? 0);
    const sgst = paise(line.sgst ?? line.sgstAmount ?? 0);
    const igst = paise(line.igst ?? line.igstAmount ?? 0);
    const net = paise(line.netAmount ?? line.totalAmount ?? line.netValue);
    if (![base, cgst, sgst, igst, net].every(Number.isSafeInteger) || !Number.isFinite(rate)
      || line.gstPct == null || rate < 0 || igst !== 0 || base < 0 || cgst < 0 || sgst < 0
      || net !== base + cgst + sgst) return null;

    const each = paise(invoiceGst(base / 100, rate, 'cgst_sgst').cgst);
    if (cgst !== each || sgst !== each) {
      const legacy = splitGst(base / 100, rate);
      if (Math.abs(cgst - sgst) !== 1 || Math.abs(cgst - each) > 1 || Math.abs(sgst - each) > 1
        || cgst + sgst !== paise(legacy.cgst) + paise(legacy.sgst)) return null;
      const original = { ...items[index] };
      setAmount(original, ['cgst', 'cgstAmount', 'CGST Amount'], 'CGST Amount', each);
      setAmount(original, ['sgst', 'sgstAmount', 'SGST Amount'], 'SGST Amount', each);
      setAmount(original, ['netAmount', 'totalAmount', 'netValue', 'Net Amount'], 'Net Amount', base + each * 2);
      if (allocateLineRoundOff) original.invoiceRoundOff = (paise(original.invoiceRoundOff ?? 0) + net - base - each * 2) / 100;
      items[index] = original;
      lineCount++;
    }

    before.cgst += cgst;
    before.sgst += sgst;
    before.taxable += base;
    before.net += net;
    correctedTax += each;
    correctedNet += base + each * 2;
  }

  const savedTaxable = paise(invoice.taxableValue);
  const roundOff = paise(invoice.roundOff ?? 0);
  const payableRounding = paise(invoice.payableRounding ?? 0);
  const netValue = paise(invoice.netValue);
  if (![savedTaxable, roundOff, payableRounding, netValue].every(Number.isSafeInteger)) return null;

  const headerDifference = savedTaxable - before.taxable;
  const savedPayableDifference = netValue - before.net;
  // The payable total also carries the separate whole-rupee payable rounding.
  const effectiveRoundOff = roundOff + payableRounding;
  // Without an explicit round-off, the payable amount must confirm the same small adjustment.
  const roundingInTaxable = headerDifference !== 0 && headerDifference === savedPayableDifference
    && (effectiveRoundOff === headerDifference || (effectiveRoundOff === 0 && Math.abs(headerDifference) <= 50));
  const totalsAgree = headerDifference === 0 && effectiveRoundOff === savedPayableDifference;
  if ((!lineCount && !roundingInTaxable) || (!totalsAgree && !roundingInTaxable)
    || (invoice.cgstTotal != null && before.cgst !== paise(invoice.cgstTotal))
    || (invoice.sgstTotal != null && before.sgst !== paise(invoice.sgstTotal))) return null;
  const correctedRoundOff = netValue - payableRounding - correctedNet;
  if (Math.abs(correctedRoundOff) > 9999) return null;

  return {
    fields: {
      items, taxableValue: before.taxable / 100, cgstTotal: correctedTax / 100, sgstTotal: correctedTax / 100,
      roundOff: correctedRoundOff / 100,
    },
    preview: {
      lineCount, netValue: netValue / 100,
      before: { taxableValue: savedTaxable / 100, cgst: before.cgst / 100, sgst: before.sgst / 100, roundOff: roundOff / 100 },
      after: { taxableValue: before.taxable / 100, cgst: correctedTax / 100, sgst: correctedTax / 100, roundOff: correctedRoundOff / 100 },
    },
  };
}

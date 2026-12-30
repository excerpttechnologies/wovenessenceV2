import { GST_MODE, num, r2 } from './storeSell.js';

const normal = (value) => String(value || '').trim().toUpperCase();
const codeOf = (line) => String(line.itemCode || '').trim();
const itemIdOf = (line) => String(line.itemId || '').trim();
const quantityScale = 1000;
const moneyKeys = ['beforeTax', 'igst', 'cgst', 'sgst', 'netAmount'];
const invoiceModes = (line, doc) => line.gstMode || doc.gstMode || GST_MODE.CGST_SGST;

export function invoiceTaxKey(line, doc) {
  return [normal(line.hsn || line.hsnCode), normal(line.uom), num(line.gstPct), invoiceModes(line, doc),
    normal(line.gstTreatment), num(line.cessPct ?? line.cessRate)];
}

export function invoiceItemIdentities(lines) {
  const idsByCode = new Map();
  for (const line of lines) {
    const id = itemIdOf(line);
    const code = normal(codeOf(line));
    if (!id || !code) continue;
    if (!idsByCode.has(code)) idsByCode.set(code, new Set());
    idsByCode.get(code).add(id);
  }
  return lines.map((line, index) => {
    const id = itemIdOf(line);
    const code = normal(codeOf(line));
    if (id) return ['id', id];
    const matchingIds = idsByCode.get(code);
    if (matchingIds?.size === 1) return ['id', matchingIds.values().next().value];
    if (code && !matchingIds) return ['code', code];
    return ['row', index];
  });
}

function collect(groups, keyParts, line, extra) {
  const key = JSON.stringify(keyParts);
  if (!groups.has(key)) {
    groups.set(key, {
      key,
      hsn: line.hsn || line.hsnCode || '',
      uom: normal(line.uom),
      gstPct: num(line.gstPct),
      qty: 0,
      ...extra,
    });
  }
  const group = groups.get(key);
  group.qty += Math.round(num(line.qty) * quantityScale);
  for (const field of moneyKeys) {
    group[field] = (group[field] || 0) + Math.round(num(line[field]) * 100);
  }
  return group;
}

function toDisplay(groups) {
  return [...groups.values()].map(group => ({
    ...group,
    qty: group.qty / quantityScale,
    ...Object.fromEntries(moneyKeys.map(field => [field, group[field] / 100])),
  }));
}

export function quantityByUom(lines) {
  const totals = new Map();
  for (const line of lines) {
    const uom = normal(line.uom);
    totals.set(uom, (totals.get(uom) || 0) + Math.round(num(line.qty) * quantityScale));
  }
  return [...totals].map(([uom, quantity]) => ({ uom, qty: quantity / quantityScale }));
}

export function storeInvoicePresentation(doc, { consolidate = true, preserveRows = false, barcodeWise = false } = {}) {
  const lines = doc.items || [];
  const identities = consolidate && !barcodeWise ? invoiceItemIdentities(lines) : null;
  const items = new Map();
  const taxes = new Map();
  let grossPaise = 0;
  for (const [index, line] of lines.entries()) {
    const code = codeOf(line);
    const tax = invoiceTaxKey(line, doc);
    const mode = tax[3];
    const oldIdentity = code ? ['code', normal(code)] : line.itemId ? ['id', String(line.itemId)] : ['row', index];
    const key = barcodeWise ? ['barcode-row', index]
      : preserveRows ? ['row', index]
        : consolidate ? [identities[index], ...tax]
          : [oldIdentity, ...tax.slice(0, 5), num(line.unitRate), num(line.discountPct), num(line.roffDiscount)];
    const group = collect(items, key, line, {
      itemName: code || (normal(line.itemName) !== normal(line.barcodeNo) ? line.itemName : ''),
      ...(barcodeWise ? { barcodeNo: String(line.barcodeNo || '').trim(), serialNumber: index + 1 } : {}),
      ...(preserveRows && line.serialNumber != null ? { serialNumber: line.serialNumber } : {}),
      unitRate: num(line.unitRate),
      mode,
      barcodes: [],
      grossPaise: 0,
    });
    group.barcodes.push(line);
    collect(taxes, consolidate || barcodeWise ? tax : tax.slice(0, 5), line, { mode });
    const lineGross = Math.round((line.grossAmount ?? num(line.unitRate) * num(line.qty)) * 100);
    group.grossPaise += lineGross;
    grossPaise += lineGross;
  }

  const rows = toDisplay(items).map(({ grossPaise: groupGross, ...row }) => ({
    ...row,
    averageRate: row.qty ? row.beforeTax / row.qty : null,
    discount: (groupGross - Math.round(row.beforeTax * 100)) / 100,
  }));
  const taxRows = toDisplay(taxes);
  const sum = (field) => r2(taxRows.reduce((total, row) => total + row[field], 0));
  const discrepancies = [
    ['Taxable value', doc.taxableValue, sum('beforeTax')],
    ['CGST', doc.cgstTotal, sum('cgst')],
    ['SGST', doc.sgstTotal, sum('sgst')],
    ['IGST', doc.igstTotal, sum('igst')],
    ['Net amount', doc.netValue, r2(sum('netAmount') + num(doc.roundOff) + num(doc.payableRounding))],
  ].filter(([, saved, subtotal]) => saved != null && r2(saved) !== subtotal)
    .map(([label, saved, subtotal]) => ({ label, saved, subtotal }));
  return {
    rows,
    taxRows,
    quantities: quantityByUom(lines),
    gross: grossPaise / 100,
    discount: r2(grossPaise / 100 - num(doc.taxableValue)),
    discrepancies,
    showIgst: doc.gstMode === GST_MODE.IGST || [...items.values()].some(row => row.mode === GST_MODE.IGST),
    showLocal: doc.gstMode !== GST_MODE.IGST || [...items.values()].some(row => row.mode !== GST_MODE.IGST),
  };
}

export function isConsolidatedCompatibleWithSigned(doc, consolidatedModel, signedInvoice) {
  if (!doc || !consolidatedModel || consolidatedModel.discrepancies?.length > 0) return false;
  if (!signedInvoice) return true;
  const approxEq = (a, b) => Math.abs(r2(num(a)) - r2(num(b))) <= 0.01;
  return approxEq(signedInvoice.taxableValue, doc.taxableValue)
    && approxEq(signedInvoice.cgstTotal, doc.cgstTotal)
    && approxEq(signedInvoice.sgstTotal, doc.sgstTotal)
    && approxEq(signedInvoice.igstTotal, doc.igstTotal)
    && approxEq(signedInvoice.netValue, doc.netValue);
}

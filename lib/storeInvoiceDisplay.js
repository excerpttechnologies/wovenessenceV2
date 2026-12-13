import { GST_MODE, num, r2 } from './storeSell.js';

const normal = (value) => String(value || '').trim().toUpperCase();
const codeOf = (line) => String(line.itemCode || '').trim();
const moneyKeys = ['beforeTax', 'igst', 'cgst', 'sgst', 'netAmount'];
const invoiceModes = (line, doc) => line.gstMode || doc.gstMode || GST_MODE.CGST_SGST;

function taxKey(line, doc) {
  return [normal(line.hsn || line.hsnCode), normal(line.uom), num(line.gstPct), invoiceModes(line, doc), normal(line.gstTreatment)];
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
  group.qty += Math.round(num(line.qty) * 100);
  for (const field of moneyKeys) {
    group[field] = (group[field] || 0) + Math.round(num(line[field]) * 100);
  }
  return group;
}

function toDisplay(groups) {
  return [...groups.values()].map(group => ({
    ...group,
    qty: group.qty / 100,
    ...Object.fromEntries(moneyKeys.map(field => [field, group[field] / 100])),
  }));
}

export function quantityByUom(lines) {
  const totals = new Map();
  for (const line of lines) {
    const uom = normal(line.uom);
    totals.set(uom, (totals.get(uom) || 0) + Math.round(num(line.qty) * 100));
  }
  return [...totals].map(([uom, quantity]) => ({ uom, qty: quantity / 100 }));
}

export function storeInvoicePresentation(doc) {
  const lines = doc.items || [];
  const items = new Map();
  const taxes = new Map();
  let grossPaise = 0;
  for (const [index, line] of lines.entries()) {
    const code = codeOf(line);
    const tax = taxKey(line, doc);
    const mode = tax[3];
    // Keep separate rates and discounts. The existing tariff has no weighted rate.
    const identity = code ? ['code', normal(code)] : line.itemId ? ['id', String(line.itemId)] : ['row', index];
    const group = collect(items, [identity, ...tax, num(line.unitRate), num(line.discountPct), num(line.roffDiscount)], line, {
      itemName: code || (normal(line.itemName) !== normal(line.barcodeNo) ? line.itemName : ''),
      unitRate: num(line.unitRate),
      mode,
      barcodes: [],
    });
    group.barcodes.push(line);
    collect(taxes, tax, line, { mode });
    grossPaise += Math.round(num(line.unitRate) * num(line.qty) * 100);
  }

  return {
    rows: toDisplay(items),
    taxRows: toDisplay(taxes),
    quantities: quantityByUom(lines),
    gross: grossPaise / 100,
    discount: r2(grossPaise / 100 - num(doc.taxableValue)),
    showIgst: doc.gstMode === GST_MODE.IGST || [...items.values()].some(row => row.mode === GST_MODE.IGST),
    showLocal: doc.gstMode !== GST_MODE.IGST || [...items.values()].some(row => row.mode !== GST_MODE.IGST),
  };
}

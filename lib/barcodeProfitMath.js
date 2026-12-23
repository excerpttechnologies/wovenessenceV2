/* Barcode Report - realized gross profit per stock movement.

   Pure maths only (no mongoose / next imports) so the route's batch loader and
   any test can share one implementation.

   Profit = Net Sales Amount excluding GST - Cost of Goods Sold excluding GST

   - Selling side: the actual POS / Sales Invoice line for this barcode, using
     the stored netAmount and backing GST out exactly the way lib/posReturn.js
     (computeReturnLineAmounts) does (RSP / rate is GST-inclusive at the till).
   - Cost side: the barcode row's net purchase cost before GST, extracted with
     the same rule as lib/icProfitSharing.js (finalNet -> purRate less discount
     -> hsrPurPrice). The cost passed in is the row that was actually sold, so
     an inter-company / inter-store receipt uses the receiving entity's own
     landed cost and a partial MTR sale pays only the sold quantity's share.
   - Returns reverse the per-unit profit of the ORIGINAL invoice line - never a
     freshly re-priced value.
   - POS sales (POS_OUT) and their returns (POS_RETURN_IN) carry profit.
   - Inter-store billing (storeSalesInvoice with profit sharing) recognizes the
     selling store's share per line (`lineProfitShare`, posted as "Customer
     Profit Sharing"). TRANSFER_OUT shows that share; the selling store's
     TRANSFER_RETURN_IN reverses it proportionally.
   - Every other movement (GRC, plain transfer, DC, adjustment, correction)
     is "-". */

import { posLinePricing } from './posPricing.js';
import { barcodeKey } from './barcodeValue.js';
import { round2 } from './posRounding.js';

const str = (v) => String(v ?? '').trim();
const upperKey = (v) => (barcodeKey(v) || '').toUpperCase();

export const profitRound3 = (v) => {
  const n = Math.round(((Number(v) || 0) + Number.EPSILON) * 1000) / 1000;
  return Object.is(n, -0) ? 0 : n;
};

/* GST split of one invoice line. Stored netAmount / taxAmount are honoured
   first (the till writes GST-inclusive netAmount); otherwise the tax is backed
   out of net at the line's GST rate, mirroring computeReturnLineAmounts. */
export function lineTaxSplit(line) {
  if (!line) return null;
  const qty = profitRound3(Number(line.qty) || 0);
  if (qty <= 0) return null;

  const storedNet = Number(line.netAmount ?? NaN);
  const storedTax = Number(line.taxAmount ?? NaN);
  const storedTaxable = Number(line.taxableAmount ?? line.taxableValue ?? NaN);
  const gst = Number(line.gst ?? line.gstRate ?? 0) || 0;

  let net;
  if (Number.isFinite(storedNet) && storedNet >= 0) {
    net = storedNet;
  } else if (Number.isFinite(storedTaxable) && storedTaxable >= 0) {
    net = storedTaxable + (Number.isFinite(storedTax) ? storedTax : 0);
  } else {
    net = posLinePricing({ ...line, qty }).netAmount;
  }
  net = round2(net);

  const tax = Number.isFinite(storedTax) && storedTax >= 0
    ? round2(storedTax)
    : round2(net - net / (1 + gst / 100));
  const taxable = Number.isFinite(storedTaxable) && storedTaxable >= 0
    ? round2(storedTaxable)
    : round2(net - tax);

  return { qty, net, tax, taxable };
}

/* Aggregate the non-return sale lines of one barcode on a document. */
export function invoiceBarcodeStats(items, code) {
  const key = upperKey(code);
  if (!key) return null;
  let qty = 0;
  let net = 0;
  let tax = 0;
  let taxable = 0;
  let lines = 0;
  for (const line of Array.isArray(items) ? items : []) {
    if (!line || line.isReturn) continue;
    const lineCode = str(line.barcodeNo || line.barcode || '');
    if (!lineCode || upperKey(lineCode) !== key) continue;
    const split = lineTaxSplit(line);
    if (!split) continue;
    qty += split.qty;
    net += split.net;
    tax += split.tax;
    taxable += split.taxable;
    lines += 1;
  }
  if (!lines) return null;
  return {
    qty: profitRound3(qty),
    net: round2(net),
    tax: round2(tax),
    taxable: round2(taxable),
  };
}

/* Quantity returned for this barcode on a POS return document. */
export function returnedQtyForBarcode(items, code) {
  const key = upperKey(code);
  if (!key) return 0;
  let qty = 0;
  for (const line of Array.isArray(items) ? items : []) {
    if (!line) continue;
    const lineCode = str(line.barcodeNo || line.barcode || '');
    if (!lineCode || upperKey(lineCode) !== key) continue;
    const q = Math.abs(Number(line.qty) || 0);
    if (q > 0) qty += q;
  }
  return profitRound3(qty);
}

/* Profit share billed for this barcode on an inter-store invoice. When the
   movement names the exact source barcode row, only lines billed from that
   row are used. `lineProfitShare` is the amount posted to Customer Profit
   Sharing by lib/storeProfitSharing.js. */
function transferBarcodeShare(items, code, barcodeId) {
  const key = upperKey(code);
  if (!key) return null;
  const all = [];
  for (const line of Array.isArray(items) ? items : []) {
    if (!line) continue;
    const lineCode = str(line.barcodeNo || line.barcode || '');
    if (!lineCode || upperKey(lineCode) !== key) continue;
    all.push(line);
  }
  if (!all.length) return null;
  const rowId = str(barcodeId);
  const exact = rowId ? all.filter((line) => str(line.barcodeId) === rowId) : [];
  const lines = exact.length ? exact : all;
  let qty = 0;
  let share = 0;
  let hasShare = false;
  for (const line of lines) {
    const q = Math.abs(Number(line.qty) || 0);
    if (!(q > 0)) continue;
    const ls = Number(line.lineProfitShare);
    if (Number.isFinite(ls)) {
      share += ls;
      hasShare = true;
    }
    qty += q;
  }
  if (!(qty > 0) || !hasShare) return null;
  return { qty: profitRound3(qty), share: round2(share) };
}

function transferHasShare(doc, code, barcodeId) {
  if (Number(doc?.profitSharingPercent) > 0) return true;
  const key = upperKey(code);
  if (!key) return false;
  for (const line of Array.isArray(doc?.items) ? doc.items : []) {
    if (!line) continue;
    const lineCode = str(line.barcodeNo || line.barcode || '');
    if (!lineCode || upperKey(lineCode) !== key) continue;
    const rowId = str(barcodeId);
    if (rowId && str(line.barcodeId) && str(line.barcodeId) !== rowId) continue;
    if (Number(line.lineProfitShare) > 0 || Number(line.profitSharing?.profitShare) > 0) return true;
  }
  return false;
}

/* Adjusted profit share persisted on a return / debit note line. */
function returnLineShare(items, code) {
  const key = upperKey(code);
  if (!key) return null;
  let qty = 0;
  let share = 0;
  let hasShare = false;
  for (const line of Array.isArray(items) ? items : []) {
    if (!line) continue;
    const lineCode = str(line.barcodeNo || line.barcode || '');
    if (!lineCode || upperKey(lineCode) !== key) continue;
    const q = Math.abs(Number(line.qty) || 0);
    if (!(q > 0)) continue;
    const ls = Number(line.lineProfitShare);
    if (Number.isFinite(ls)) {
      share += ls;
      hasShare = true;
    }
    qty += q;
  }
  if (!hasShare || !(qty > 0)) return null;
  return { qty: profitRound3(qty), share: round2(share) };
}

function findParentInvoice(ret, invoicesById, invoicesByNo) {
  const pid = str(ret?.parentInvoiceId);
  if (pid && invoicesById.has(pid)) return invoicesById.get(pid);
  const no = upperKey(ret?.parentInvoice);
  if (!no || !invoicesByNo.has(no)) return null;
  const list = invoicesByNo.get(no);
  const matched = Array.isArray(list) ? list : [list];
  const biz = str(ret?.businessId);
  return (biz && matched.find((inv) => str(inv.businessId) === biz)) || matched[0] || null;
}

const SALE_TYPES = new Set(['POS_OUT']);
const RETURN_TYPES = new Set(['POS_RETURN_IN']);

/* Per-movement profit for the barcode's ledger rows (same order as
   `movements`). Every entry is { profit, status, kind? }:
     ok            -> realized profit (number, may be 0 or negative)
     not_sale      -> internal / non-sales movement, shown "-"
     excluded      -> cancelled / deleted / missing document, shown "-"
     missing_cost  -> sale or return has no purchase cost, shown "N/A"
     missing_data  -> sale or return line could not be valued, shown "N/A"
     duplicate     -> same transaction already counted, shown "-"
   `summary.totalProfit` sums only the unique `ok` entries. */
export function computeMovementProfits({
  movements = [],
  code = '',
  costByBarcodeId = new Map(),
  fallbackCost = null,
  invoicesById = new Map(),
  invoicesByNo = new Map(),
  returnsById = new Map(),
  salesInvoicesById = new Map(),
  salesReturnsById = new Map(),
  storeInvoicesById = new Map(),
  storeReturnsById = new Map(),
  returnDcsById = new Map(),
} = {}) {
  const seen = new Set();
  const rows = [];
  let totalProfit = 0;
  let salesProfit = 0;
  let returnProfit = 0;
  let missingCostCount = 0;
  let missingPriceCount = 0;
  let includedCount = 0;

  const push = (entry) => {
    rows.push(entry);
    if (entry.status === 'ok') {
      totalProfit += entry.profit;
      includedCount += 1;
      if (entry.kind === 'return') returnProfit += entry.profit;
      else salesProfit += entry.profit;
    } else if (entry.status === 'missing_cost') {
      missingCostCount += 1;
    } else if (entry.status === 'missing_data') {
      missingPriceCount += 1;
    }
  };

  const costFor = (m) => {
    const id = str(m?.barcodeId);
    if (id && costByBarcodeId.has(id)) {
      const c = costByBarcodeId.get(id);
      return Number.isFinite(c) && c > 0 ? Number(c) : null;
    }
    const fb = Number(fallbackCost);
    return Number.isFinite(fb) && fb > 0 ? fb : null;
  };

  for (const m of movements) {
    const type = str(m?.type);
    const isPosSale = SALE_TYPES.has(type);
    const isPosReturn = RETURN_TYPES.has(type);
    const isTransferSale = type === 'TRANSFER_OUT';
    const isTransferReturn = type === 'TRANSFER_RETURN_IN';
    if (!isPosSale && !isPosReturn && !isTransferSale && !isTransferReturn) {
      push({ profit: null, status: 'not_sale' });
      continue;
    }

    const codeKey = upperKey(m?.barcodeNo || code);
    /* The same transaction recorded more than once must never be counted more
       than once. Keyed on document + row + signed qty so an edited invoice's
       separate add-on tranche (different qty) still counts on its own. */
    const dedupeKey = [
      type,
      str(m?.refModel).toLowerCase(),
      str(m?.refId),
      str(m?.barcodeId),
      profitRound3(Number(m?.qty) || 0),
    ].join('|');
    if (seen.has(dedupeKey)) {
      push({ profit: null, status: 'duplicate' });
      continue;
    }
    seen.add(dedupeKey);

    const refId = str(m?.refId);
    const refModel = str(m?.refModel).toLowerCase();

    if (isTransferSale) {
      if (refModel !== 'storesalesinvoice') { push({ profit: null, status: 'not_sale' }); continue; }
      const doc = storeInvoicesById.get(refId);
      if (!doc) { push({ profit: null, status: 'excluded' }); continue; }
      const tKey = upperKey(m?.barcodeNo || code);
      if (!transferHasShare(doc, tKey, m?.barcodeId)) { push({ profit: null, status: 'not_sale' }); continue; }
      const stats = transferBarcodeShare(doc.items, tKey, m?.barcodeId);
      if (!stats) { push({ profit: null, status: 'missing_data' }); continue; }
      const qty = Math.abs(Number(m?.qty) || 0);
      if (qty <= 0) { push({ profit: null, status: 'excluded' }); continue; }
      push({ profit: round2(stats.share * (qty / stats.qty)), status: 'ok', kind: 'sale' });
      continue;
    }

    if (isTransferReturn) {
      const tKey = upperKey(m?.barcodeNo || code);
      let retDoc = null;
      let invoice = null;
      let perAllocation = false;
      if (refModel === 'storesalesreturn') {
        retDoc = storeReturnsById.get(refId) || null;
        if (!retDoc) { push({ profit: null, status: 'excluded' }); continue; }
        invoice = storeInvoicesById.get(str(retDoc.salesInvoiceId)) || null;
        if (!invoice) { push({ profit: null, status: 'excluded' }); continue; }
      } else if (refModel === 'storedeliverychallan') {
        const dc = returnDcsById.get(refId) || null;
        if (!dc) { push({ profit: null, status: 'excluded' }); continue; }
        perAllocation = dc.returnDispatchMode === 'purchaseReturn';
        retDoc = (str(dc.purchaseReturnId) && storeReturnsById.get(str(dc.purchaseReturnId))) || dc;
        const invoiceIds = [
          str(retDoc.salesInvoiceId),
          str(dc.sourceSalesInvoiceId),
          ...(Array.isArray(dc.unacceptedReturnInvoiceIds) ? dc.unacceptedReturnInvoiceIds.map(str) : []),
        ].filter(Boolean);
        for (const id of invoiceIds) {
          if (storeInvoicesById.has(id)) { invoice = storeInvoicesById.get(id); break; }
        }
        if (!invoice) { push({ profit: null, status: 'excluded' }); continue; }
      } else if (refModel === 'storesalesinvoice') {
        /* invoice cancellation posts the reversal against the invoice itself */
        invoice = storeInvoicesById.get(refId) || null;
        if (!invoice) { push({ profit: null, status: 'excluded' }); continue; }
      } else {
        push({ profit: null, status: 'not_sale' });
        continue;
      }
      if (!transferHasShare(invoice, tKey, m?.barcodeId)) { push({ profit: null, status: 'not_sale' }); continue; }
      const invStats = transferBarcodeShare(invoice.items, tKey, m?.barcodeId);
      if (!invStats) { push({ profit: null, status: 'missing_data' }); continue; }
      let qty = Math.abs(Number(m?.qty) || 0);
      let share = null;
      if (retDoc) {
        const retQty = returnedQtyForBarcode(retDoc.items, tKey);
        if (retQty > 0 && !perAllocation) qty = retQty;
        const persisted = returnLineShare(retDoc.items, tKey);
        if (persisted) share = round2(persisted.share * (qty / persisted.qty));
      }
      if (qty <= 0) { push({ profit: null, status: 'excluded' }); continue; }
      if (share === null) share = round2(invStats.share * (qty / invStats.qty));
      push({ profit: round2(-share), status: 'ok', kind: 'return' });
      continue;
    }

    if (SALE_TYPES.has(type)) {
      const doc = refModel === 'salesinvoice'
        ? salesInvoicesById.get(refId)
        : invoicesById.get(refId);
      if (!doc) { push({ profit: null, status: 'excluded' }); continue; }
      const stats = invoiceBarcodeStats(doc.items, codeKey);
      if (!stats) { push({ profit: null, status: 'missing_data' }); continue; }
      const cost = costFor(m);
      if (cost === null) { push({ profit: null, status: 'missing_cost' }); continue; }
      const qty = Math.abs(Number(m?.qty) || 0);
      if (qty <= 0) { push({ profit: null, status: 'excluded' }); continue; }
      const share = qty / stats.qty;
      const taxable = round2(stats.taxable * share);
      const cogs = round2(cost * qty);
      push({ profit: round2(taxable - cogs), status: 'ok', kind: 'sale' });
      continue;
    }

    /* POS_RETURN_IN - reverse the applicable original sale's profit. */
    const posRet = returnsById.get(refId) || null;
    const salesRet = posRet ? null : (salesReturnsById.get(refId) || null);
    let stats = null;
    let qty = Math.abs(Number(m?.qty) || 0);

    if (posRet) {
      const parent = findParentInvoice(posRet, invoicesById, invoicesByNo);
      if (!parent) { push({ profit: null, status: 'excluded' }); continue; }
      const fromItems = returnedQtyForBarcode(posRet.items, codeKey);
      if (fromItems > 0) qty = fromItems;
      stats = invoiceBarcodeStats(parent.items, codeKey);
      if (!stats) { push({ profit: null, status: 'missing_data' }); continue; }
    } else if (salesRet) {
      const fromItems = returnedQtyForBarcode(salesRet.items, codeKey);
      if (fromItems > 0) qty = fromItems;
      stats = invoiceBarcodeStats(salesRet.items, codeKey);
      if (!stats) { push({ profit: null, status: 'missing_data' }); continue; }
    } else {
      /* Edit / delete reversal posts POS_RETURN_IN against the invoice id
         itself. If that invoice no longer exists (deleted) the original sale
         is excluded as well. */
      const inv = invoicesById.get(refId);
      if (!inv) { push({ profit: null, status: 'excluded' }); continue; }
      stats = invoiceBarcodeStats(inv.items, codeKey);
      if (!stats) { push({ profit: null, status: 'missing_data' }); continue; }
    }

    if (qty <= 0) { push({ profit: null, status: 'excluded' }); continue; }
    const cost = costFor(m);
    if (cost === null) { push({ profit: null, status: 'missing_cost' }); continue; }
    const share = qty / stats.qty;
    const taxable = round2(stats.taxable * share);
    const cogs = round2(cost * qty);
    push({ profit: round2(-(taxable - cogs)), status: 'ok', kind: 'return' });
  }

  return {
    rows,
    summary: {
      totalProfit: round2(totalProfit),
      salesProfit: round2(salesProfit),
      returnProfit: round2(returnProfit),
      incomplete: missingCostCount + missingPriceCount > 0,
      missingCostCount,
      missingPriceCount,
      includedCount,
    },
  };
}

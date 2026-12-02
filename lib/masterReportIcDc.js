/**
 * Inter-Company Delivery Challan (Profit Sharing) helpers for the Master Report.
 *
 * Pure mapping, filtering, sorting, and totals aggregation over saved
 * IcDeliveryChallan documents. Never recalculates Profit Sharing from live
 * customer settings — always reads the saved snapshot on each DC / line.
 */

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const optNum = (v) => {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const r2 = (v) => Math.round((num(v) + Number.EPSILON) * 100) / 100;
const clean = (v) => String(v ?? '').trim();

export function mapIcDcDocumentsToReportRows(challans, { businessNameById = new Map(), customerById = new Map(), contactTypeById = new Map() } = {}) {
  const rows = [];

  for (const dc of Array.isArray(challans) ? challans : []) {
    const dcId = String(dc._id || '');
    const fromBusinessId = dc.businessId ? String(dc.businessId) : '';
    const toBusinessId = dc.toBusinessId ? String(dc.toBusinessId) : '';
    const customerId = dc.customerId ? String(dc.customerId) : '';
    const customer = customerId ? customerById.get(customerId) : null;

    const fromBusinessName = businessNameById.get(fromBusinessId) || '';
    const toBusinessName = businessNameById.get(toBusinessId) || '';
    const customerName = clean(dc.customerName)
      || clean(customer?.businessName)
      || [customer?.firstName, customer?.middleName, customer?.lastName].map(clean).filter(Boolean).join(' ')
      || toBusinessName;

    const contactTypeName = clean(dc.contactTypeName)
      || (customer?.typeId ? clean(contactTypeById.get(String(customer.typeId))) : '');

    const docIsPs = dc.priceMode === 'PROFIT_SHARING';
    const priceList = clean(dc.priceList) || (docIsPs ? 'ON Profit Sharing' : '');
    const items = Array.isArray(dc.items) ? dc.items : [];

    items.forEach((line, index) => {
      if (!line || typeof line !== 'object') return;
      const isPs = line.priceMode === 'PROFIT_SHARING' || docIsPs;
      const qty = r2(num(line.qty));
      const transferRate = isPs
        ? r2(optNum(line.transferRate) ?? optNum(line.unitRate) ?? 0)
        : r2(optNum(line.finalRate) ?? optNum(line.unitRate) ?? 0);

      const taxableAmount = optNum(line.beforeTax) !== null
        ? r2(line.beforeTax)
        : r2(transferRate * qty);

      const igstAmt = num(line.igstAmount);
      const cgstAmt = num(line.cgstAmount);
      const sgstAmt = num(line.sgstAmount);
      const explicitGst = igstAmt + cgstAmt + sgstAmt;
      const dcGstAmount = explicitGst > 0 || optNum(line.igstAmount) !== null || optNum(line.cgstAmount) !== null
        ? r2(explicitGst)
        : r2(optNum(line.challanGst) ?? 0);

      const gstRate = optNum(line.challanGstRate)
        ?? optNum(line.gstRate)
        ?? r2(num(line.igstPct) + num(line.cgstPct) + num(line.sgstPct));

      const finalTotal = optNum(line.netAmount) !== null
        ? r2(line.netAmount)
        : r2(taxableAmount + dcGstAmount);

      const sharePct = isPs ? (optNum(line.sharePct) ?? optNum(dc.profitSharingPercent)) : null;
      const profitShare = isPs ? optNum(line.profitShare) : null;
      const lineProfitShare = isPs && profitShare !== null
        ? (optNum(line.lineProfitShare) ?? r2(profitShare * qty))
        : null;

      rows.push({
        key: `${dcId}:${index}`,
        dcId,
        dcNo: clean(dc.dcNo),
        dcDate: dc.dcDate || dc.createdAt || null,
        fromBusinessId,
        fromBusinessName,
        toBusinessId,
        toBusinessName,
        customerId,
        customerName,
        contactTypeName,
        priceList: priceList || '-',
        priceMode: isPs ? 'PROFIT_SHARING' : 'STANDARD',
        sharePct,
        itemName: clean(line.itemName),
        itemCode: clean(line.itemCode),
        barcodeNo: clean(line.barcodeNo),
        hsn: clean(line.hsn),
        qty,
        uom: clean(line.uom),
        netCost: isPs ? optNum(line.netCost) : null,
        offerPrice: isPs ? optNum(line.offerPrice) : null,
        outputGst: isPs ? optNum(line.outputGst) : null,
        assessableValue: isPs ? optNum(line.assessableValue) : null,
        margin: isPs ? optNum(line.margin) : null,
        profitShare,
        lineProfitShare,
        transferRate,
        gstRate: r2(gstRate),
        dcGstAmount,
        taxableAmount,
        finalTotal,
        warning: isPs ? clean(line.warning) : '',
      });
    });
  }

  return rows;
}

export function filterAndSortIcDcReportRows(rows, {
  fromDate = null,
  toDate = null,
  dcNo = '',
  fromBusinessId = '',
  toBusinessId = '',
  customerId = '',
  customer = '',
  priceList = '',
  priceMode = '',
  search = '',
  sortBy = 'dcDate',
  sortDir = 'desc',
} = {}) {
  const dcNoTerm = clean(dcNo).toLowerCase();
  const customerTerm = clean(customer).toLowerCase();
  const priceListTerm = clean(priceList).toLowerCase();
  const modeTerm = clean(priceMode).toUpperCase();
  const searchTerm = clean(search).toLowerCase();

  const filtered = (Array.isArray(rows) ? rows : []).filter((row) => {
    if (fromDate || toDate) {
      const d = row.dcDate ? new Date(row.dcDate) : null;
      if (!d || Number.isNaN(d.getTime())) return false;
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
    }
    if (dcNoTerm && !row.dcNo.toLowerCase().includes(dcNoTerm)) return false;
    if (fromBusinessId && row.fromBusinessId !== String(fromBusinessId)) return false;
    if (toBusinessId && row.toBusinessId !== String(toBusinessId)) return false;
    if (customerId && row.customerId !== String(customerId)) return false;
    if (customerTerm && !row.customerName.toLowerCase().includes(customerTerm)) return false;
    if (priceListTerm && row.priceList.toLowerCase() !== priceListTerm) return false;
    if (modeTerm === 'PROFIT_SHARING' && row.priceMode !== 'PROFIT_SHARING') return false;
    if (modeTerm === 'STANDARD' && row.priceMode === 'PROFIT_SHARING') return false;
    if (searchTerm) {
      const hay = [
        row.dcNo,
        row.fromBusinessName,
        row.toBusinessName,
        row.customerName,
        row.priceList,
        row.itemName,
        row.itemCode,
        row.barcodeNo,
        row.hsn,
      ].join(' ').toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    return true;
  });

  const dir = sortDir === 'asc' ? 1 : -1;
  const valOf = (row) => {
    if (sortBy === 'dcDate') return row.dcDate ? new Date(row.dcDate).getTime() : 0;
    if (['qty', 'transferRate', 'taxableAmount', 'dcGstAmount', 'finalTotal', 'profitShare', 'lineProfitShare', 'sharePct'].includes(sortBy)) {
      return Number(row[sortBy]) || 0;
    }
    return String(row[sortBy] || '').toLowerCase();
  };

  filtered.sort((a, b) => {
    const va = valOf(a);
    const vb = valOf(b);
    if (va < vb) return -1 * dir;
    if (va > vb) return 1 * dir;
    return String(a.key).localeCompare(String(b.key));
  });

  return filtered;
}

export function computeIcDcReportTotals(rows) {
  const dcIds = new Set();
  let totalQty = 0;
  let totalTaxableValue = 0;
  let totalGst = 0;
  let totalTransactionValue = 0;
  let totalProfitShare = 0;

  for (const row of Array.isArray(rows) ? rows : []) {
    if (row.dcId) dcIds.add(row.dcId);
    totalQty += num(row.qty);
    totalTaxableValue += num(row.taxableAmount);
    totalGst += num(row.dcGstAmount);
    totalTransactionValue += num(row.finalTotal);
    if (row.priceMode === 'PROFIT_SHARING') {
      totalProfitShare += num(row.lineProfitShare ?? (num(row.profitShare) * num(row.qty)));
    }
  }

  return {
    totalDocuments: dcIds.size,
    totalLines: (rows || []).length,
    totalQty: r2(totalQty),
    totalTaxableValue: r2(totalTaxableValue),
    totalGst: r2(totalGst),
    totalTransactionValue: r2(totalTransactionValue),
    totalProfitShare: r2(totalProfitShare),
  };
}

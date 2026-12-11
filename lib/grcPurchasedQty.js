/* Pure helpers separating immutable GRC purchased/received quantities
   from live BarcodeLabel inventory quantities (which decrease on POS partial
   sales, partial transfers, splits, etc.).

   Safe for both client components and server API routes (no database imports). */

export const round3 = (v) => Math.round((Number(v) || 0) * 1000) / 1000;

export function soldQtyOfUnit(unit) {
  if (!Array.isArray(unit?.sales) || unit.sales.length === 0) return 0;
  return round3(
    unit.sales.reduce((sum, entry) => {
      const sold = Number(entry?.qty) || 0;
      const returned = Number(entry?.returnedQty) || 0;
      return sum + Math.max(0, sold - returned);
    }, 0)
  );
}

export function isGrcOriginUnit(unit) {
  return !unit?.parentBarcodeId && !unit?.splitId;
}

function transferChildrenQtyOf(parentId, allRows, visited = new Set()) {
  if (!parentId || !Array.isArray(allRows) || !allRows.length) return 0;
  const pid = String(parentId);
  if (visited.has(pid)) return 0;
  visited.add(pid);

  let sum = 0;
  for (const child of allRows) {
    if (!child || child.splitId) continue;
    if (String(child.parentBarcodeId || '') !== pid) continue;
    const childInHand = child.status === 'SOLD' ? 0 : (Number(child.qtyNum ?? child.qty) || 0);
    sum += childInHand + soldQtyOfUnit(child) + (Number(child.totalSplitQty) || 0);
    sum += transferChildrenQtyOf(child._id, allRows, visited);
  }
  return round3(sum);
}

export function currentStockQtyOfUnit(unit) {
  if (!unit) return 0;
  if (unit.status === 'SOLD' || unit.status === 'VOID' || unit.status === 'MERGED') return 0;
  return round3(Number(unit.qtyNum ?? unit.qty ?? 0));
}

export function purchasedQtyOfUnit(unit, allGrcRows = []) {
  if (!unit) return 0;
  if (unit.receivedQtyNum != null && Number.isFinite(Number(unit.receivedQtyNum)) && Number(unit.receivedQtyNum) > 0) {
    return round3(Number(unit.receivedQtyNum));
  }
  if (unit.receivedQty != null && String(unit.receivedQty).trim() !== '' && Number(unit.receivedQty) > 0) {
    return round3(Number(unit.receivedQty));
  }

  const hasSalesArr = Array.isArray(unit.sales) && unit.sales.length > 0;
  const soldNet = soldQtyOfUnit(unit);
  const splitOut = Number(unit.totalSplitQty) || 0;
  const transferChildOut = transferChildrenQtyOf(unit._id, allGrcRows);

  if (hasSalesArr || splitOut > 0 || transferChildOut > 0) {
    const inHand = unit.status === 'SOLD' ? 0 : (Number(unit.qtyNum ?? unit.qty) || 0);
    return round3(inHand + soldNet + splitOut + transferChildOut);
  }

  return round3(Number(unit.qtyNum ?? unit.qty ?? 0));
}

export function hasUnitDownstreamActivity(unit, allGrcRows = []) {
  if (!unit) return false;
  if (unit.status && unit.status !== 'IN_STOCK') return true;
  const at = String(unit.currentLocationId || '');
  const from = String(unit.locationId || '');
  if (at && from && at !== from) return true;
  if (Array.isArray(unit.sales) && unit.sales.some((s) => (Number(s?.qty) || 0) > 0)) return true;
  if (unit.billingId || unit.billingNo) return true;
  if ((Number(unit.splitChildCount) || 0) > 0 || unit.splitId || unit.mergeId || unit.returnId) return true;
  if (unit._id && Array.isArray(allGrcRows) && allGrcRows.some((c) => c?.parentBarcodeId && String(c.parentBarcodeId) === String(unit._id))) {
    return true;
  }
  return false;
}

export function buildGrcItemSnapshot(unit, allGrcRows = []) {
  const purchasedQty = purchasedQtyOfUnit(unit, allGrcRows);
  const qtyStr = String(purchasedQty);
  return {
    barcodeLabelId: unit?._id ? String(unit._id) : '',
    barcodeNo: String(unit?.barcodeNo || '').trim(),
    barcodeGenerated: String(unit?.barcodeGenerated || '').trim(),
    itemId: unit?.itemId ? String(unit.itemId) : '',
    itemCode: String(unit?.itemCode || ''),
    itemName: String(unit?.itemName || ''),
    supplierDescription: String(unit?.supplierDescription || ''),
    printDescription: String(unit?.printDescription || ''),
    batchUnique: String(unit?.batchUnique || unit?.batchType || ''),
    batchType: String(unit?.batchType || unit?.batchUnique || ''),
    billSlNo: String(unit?.billSlNo || ''),
    seq: String(unit?.seq || ''),
    serialNo: String(unit?.serialNo || ''),
    uom: String(unit?.uom || ''),
    uomType: String(unit?.uomType || ''),
    hsn: String(unit?.hsn || ''),
    purRate: String(unit?.purRate ?? ''),
    encodedPurRate: String(unit?.encodedPurRate ?? ''),
    disc: String(unit?.disc ?? ''),
    finalNet: String(unit?.finalNet ?? ''),
    gst: String(unit?.gst ?? ''),
    retailPrice: String(unit?.retailPrice ?? ''),
    offerPrice: String(unit?.offerPrice ?? ''),
    wsp: String(unit?.wsp ?? ''),
    wspPrice: String(unit?.wspPrice ?? ''),
    dp: String(unit?.dp ?? ''),
    dpPrice: String(unit?.dpPrice ?? ''),
    wspOfferPct: String(unit?.wspOfferPct ?? ''),
    dpOfferPct: String(unit?.dpOfferPct ?? ''),
    rspOfferPct: String(unit?.rspOfferPct ?? ''),
    markupRSP: String(unit?.markupRSP ?? ''),
    markupWSP: String(unit?.markupWSP ?? ''),
    markupDP: String(unit?.markupDP ?? ''),
    discount: String(unit?.discount ?? ''),
    discountType: String(unit?.discountType ?? ''),
    disc1: String(unit?.disc1 ?? ''),
    totalMtr: String(unit?.totalMtr ?? ''),
    noOfCuts: String(unit?.noOfCuts ?? ''),
    p_m_f: String(unit?.p_m_f ?? ''),
    sm: String(unit?.sm ?? ''),
    goodsType: String(unit?.goodsType ?? ''),
    fma: String(unit?.fma ?? ''),
    silkMark: String(unit?.silkMark ?? ''),
    customFields: unit?.customFields && typeof unit.customFields === 'object' ? unit.customFields : {},
    qty: qtyStr,
    qtyNum: purchasedQty,
    receivedQty: qtyStr,
    receivedQtyNum: purchasedQty,
  };
}

export function resolveGrcDisplayRows(grc, barcodeRows = []) {
  const allRows = Array.isArray(barcodeRows) ? barcodeRows : [];
  const originRows = allRows.filter(isGrcOriginUnit);
  const liveOriginRows = originRows.length ? originRows : allRows;

  const liveById = new Map(allRows.map((r) => [String(r._id), r]));
  const liveByBarcode = new Map();
  for (const r of liveOriginRows) {
    const code = String(r.barcodeNo || '').trim();
    if (code && !liveByBarcode.has(code)) liveByBarcode.set(code, r);
  }

  const storedItems = Array.isArray(grc?.grcItems) && grc.grcItems.length > 0 ? grc.grcItems : null;

  if (storedItems) {
    const matchedLiveIds = new Set();
    const mapped = storedItems.map((item) => {
      const live = (item.barcodeLabelId && liveById.get(String(item.barcodeLabelId)))
        || (item.barcodeNo && liveByBarcode.get(String(item.barcodeNo).trim()))
        || null;
      if (live?._id) matchedLiveIds.add(String(live._id));
      const purchased = round3(Number(item.receivedQtyNum ?? item.qtyNum ?? item.qty ?? 0));
      const qtyStr = String(item.receivedQty ?? item.qty ?? purchased);
      return {
        ...(live || {}),
        ...item,
        _id: live?._id ? String(live._id) : String(item.barcodeLabelId || item._id || ''),
        qty: qtyStr,
        qtyNum: purchased,
        receivedQty: qtyStr,
        receivedQtyNum: purchased,
        currentStockQty: live ? currentStockQtyOfUnit(live) : purchased,
        soldQty: live ? soldQtyOfUnit(live) : 0,
        hasDownstreamActivity: live ? hasUnitDownstreamActivity(live, allRows) : false,
      };
    });

    // Include any origin BarcodeLabel rows not yet captured in grcItems (defensive fallback)
    for (const unit of liveOriginRows) {
      if (matchedLiveIds.has(String(unit._id))) continue;
      const purchased = purchasedQtyOfUnit(unit, allRows);
      mapped.push({
        ...unit,
        _id: String(unit._id),
        qty: String(purchased),
        qtyNum: purchased,
        receivedQty: String(purchased),
        receivedQtyNum: purchased,
        currentStockQty: currentStockQtyOfUnit(unit),
        soldQty: soldQtyOfUnit(unit),
        hasDownstreamActivity: hasUnitDownstreamActivity(unit, allRows),
      });
    }
    return mapped;
  }

  return liveOriginRows.map((unit) => {
    const purchased = purchasedQtyOfUnit(unit, allRows);
    const qtyStr = String(purchased);
    return {
      ...unit,
      _id: String(unit._id),
      qty: qtyStr,
      qtyNum: purchased,
      receivedQty: qtyStr,
      receivedQtyNum: purchased,
      currentStockQty: currentStockQtyOfUnit(unit),
      soldQty: soldQtyOfUnit(unit),
      hasDownstreamActivity: hasUnitDownstreamActivity(unit, allRows),
    };
  });
}

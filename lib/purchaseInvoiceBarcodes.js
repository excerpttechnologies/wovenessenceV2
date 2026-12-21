import Grc from '@/models/Grc';
import { BarcodeLabel } from '@/lib/barcodeLabel';

const norm = (v) => String(v ?? '').trim().toUpperCase();
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const qtyOf = (label) => {
  const rq = num(label.receivedQtyNum ?? label.receivedQty);
  return rq > 0 ? rq : num(label.qtyNum ?? label.qty);
};
const sameQty = (a, b) => Math.abs(num(a) - num(b)) < 0.001;

const isOriginLabel = (label) => !label.parentBarcodeId && !label.splitId;

/**
 * Resolve the actual `barcodeNo` from `barcodeLabel` for each Purchase Invoice
 * line item without modifying the database or inventing barcodes.
 *
 * Consumes each `BarcodeLabel` row at most once so duplicate rows sharing the
 * same Item Code and Bill Sl No. receive their own distinct barcode numbers.
 */
export async function attachInvoiceBarcodes(inv, items = []) {
  if (!Array.isArray(items) || !items.length) return items || [];

  const needsLookup = items.some((it) => !String(it?.barcodeNo || '').trim());
  if (!needsLookup) {
    return items.map((it) => ({ ...it, barcodeNo: String(it.barcodeNo || '').trim() }));
  }

  const grcNoList = String(inv?.grcNumber || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const grcIds = [];
  if (inv?.grcId) grcIds.push(inv.grcId);

  if (grcNoList.length) {
    const grcFilter = {
      grcNumber: { $in: grcNoList },
      ...(inv?.businessId ? { businessId: inv.businessId } : {}),
      ...(inv?.locationId ? { locationId: inv.locationId } : {}),
    };
    let grcs = await Grc.find(grcFilter).select('_id').lean();
    if (!grcs.length && inv?.businessId) {
      grcs = await Grc.find({ grcNumber: { $in: grcNoList }, businessId: inv.businessId }).select('_id').lean();
    }
    for (const g of grcs) grcIds.push(g._id);
  }

  const labelOr = [];
  if (grcIds.length) {
    const uniqueGrcIds = [...new Set(grcIds.map(String))];
    labelOr.push({ grcId: { $in: uniqueGrcIds } });
  }
  if (grcNoList.length) {
    const scope = {
      grcNo: { $in: grcNoList },
      ...(inv?.businessId ? { businessId: String(inv.businessId) } : {}),
    };
    labelOr.push(scope);
  }
  const directBarcodeIds = items.map((it) => it?.barcodeId).filter(Boolean).map(String);
  if (directBarcodeIds.length) {
    labelOr.push({ _id: { $in: directBarcodeIds } });
  }

  if (!labelOr.length) {
    return items.map((it) => ({ ...it, barcodeNo: String(it?.barcodeNo || '').trim() }));
  }

  const rawLabels = await BarcodeLabel.find({ $or: labelOr })
    .select('_id barcodeNo itemCode billSlNo serialNo qty qtyNum receivedQty receivedQtyNum parentBarcodeId splitId createdAt')
    .sort({ createdAt: 1, _id: 1 })
    .lean();

  const originLabels = rawLabels.filter((l) => isOriginLabel(l) && String(l.barcodeNo || '').trim());
  const pool = originLabels.length ? originLabels : rawLabels.filter((l) => String(l.barcodeNo || '').trim());
  const byId = new Map(rawLabels.map((l) => [String(l._id), l]));

  const used = new Set();
  const take = (predicate) => {
    const match = pool.find((l) => !used.has(String(l._id)) && predicate(l));
    if (match) used.add(String(match._id));
    return match || null;
  };

  return items.map((it) => {
    const existing = String(it?.barcodeNo || '').trim();
    if (existing) return { ...it, barcodeNo: existing };

    if (it?.barcodeId) {
      const direct = byId.get(String(it.barcodeId));
      const directNo = String(direct?.barcodeNo || '').trim();
      if (directNo) {
        used.add(String(direct._id));
        return { ...it, barcodeNo: directNo };
      }
    }

    const code = norm(it?.itemCode);
    const sl = norm(it?.billSlNo);
    const qty = num(it?.qty);

    const matched = (code && sl && qty > 0 && take((l) => norm(l.itemCode) === code && norm(l.billSlNo) === sl && sameQty(qtyOf(l), qty)))
      || (code && sl && take((l) => norm(l.itemCode) === code && norm(l.billSlNo) === sl))
      || (code && qty > 0 && take((l) => norm(l.itemCode) === code && sameQty(qtyOf(l), qty)))
      || (code && take((l) => norm(l.itemCode) === code))
      || (sl && take((l) => norm(l.billSlNo) === sl))
      || null;

    return {
      ...it,
      barcodeNo: matched ? String(matched.barcodeNo || '').trim() : '',
    };
  });
}

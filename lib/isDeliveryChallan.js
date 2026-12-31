import { randomUUID } from 'crypto';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { barcodeRate, gstSlabLabel, storeLineMetadata } from '@/lib/storeDocumentView';
import { r2 } from '@/lib/storeSell';
import { barcodeLocked, otherReservation } from '@/lib/deliveryChallanReservations';
import { blockedInterStoreStock } from '@/lib/interStoreStockAvailability';

/* Builds validated Delivery Challan lines - the ONE code path both the
   create route (POST /api/is-delivery-challan) and the edit route
   (PUT /api/is-delivery-challan/<id>) run, so a barcode added on either
   screen is checked and priced identically.

   `keepById` (optional) maps lineId -> the line already stored on the
   document. A submitted row carrying a known lineId updates that line's
   qty/remarks in place - its barcode, rate, stock moves and billing
   counters are preserved untouched. Anything else is treated as a NEW
   barcode and goes through the full source-stock lookup.

   Returns { built, errors } where errors is keyed 'items.<index>' exactly
   like the create route always has. */
export async function buildChallanLines({ items, sourceFilter, businessId, keepById, dcId, session = null }) {
  const errors = {};
  const built = [];
  const seen = new Set();

  for (const [i, raw] of (Array.isArray(items) ? items : []).entries()) {
    const qty = r2(Number(raw?.qty) || 0);
    const keepId = String(raw?.lineId || '');
    const prev = keepById?.get(keepId) || null;

    /* ---- existing line: quantity and narration only ------------------ */
    if (prev) {
      const barcodeNo = prev.barcodeNo || '';
      if (!(qty > 0) || qty !== r2(qty)) {
        errors['items.' + i] = 'Quantity must be greater than zero';
        continue;
      }
      if (seen.has(barcodeNo)) {
        errors['items.' + i] = 'Duplicate barcode or insufficient source stock: ' + barcodeNo;
        continue;
      }
      const rows = await BarcodeLabel.find({
        ...sourceFilter, $or: [{ barcodeNo }, { barcodeGenerated: barcodeNo }],
        status: BARCODE_STATUS.IN_STOCK, qtyNum: { $gt: 0 },
      }).session(session).lean();
      const locked = otherReservation(rows, dcId);
      if (locked) throw barcodeLocked(locked);
      const blocked = await blockedInterStoreStock(rows, session);
      const available = r2(rows.reduce((sum, row) => sum + (blocked.has(String(row._id)) ? 0 : row.qtyNum), 0));
      if (qty > available) {
        errors['items.' + i] = 'Duplicate barcode or insufficient source stock: ' + barcodeNo;
        continue;
      }
      seen.add(barcodeNo);
      built.push({
        ...prev,
        qty,
        remarks: raw?.remarks !== undefined ? String(raw.remarks || '').trim() : (prev.remarks || ''),
      });
      continue;
    }

    /* ---- new line: full barcode validation, same as create ------------ */
    const barcodeNo = String(raw?.barcodeNo || '').trim();

    if (!barcodeNo) { errors['items.' + i] = 'Barcode is required on every line'; continue; }
    if (!(qty > 0)) { errors['items.' + i] = 'Quantity must be greater than zero'; continue; }

    const candidates = await BarcodeLabel.find({
      ...sourceFilter, $or: [{ barcodeNo }, { barcodeGenerated: barcodeNo }], status: BARCODE_STATUS.IN_STOCK, qtyNum: { $gt: 0 },
    }).sort({ createdAt: 1, _id: 1 }).session(session).lean();
    const locked = otherReservation(candidates, dcId);
    if (locked) throw barcodeLocked(locked);
    const blocked = await blockedInterStoreStock(candidates, session);
    const rows = candidates.filter(row => !blocked.has(String(row._id)));
    const row = rows[0];
    const available = rows.reduce((sum, r) => sum + r.qtyNum, 0);
    if (!Number.isFinite(qty) || !row || qty > Math.round(available * 100) / 100 || seen.has(row.barcodeNo || barcodeNo)) {
      errors['items.' + i] = 'Duplicate barcode or insufficient source stock: ' + barcodeNo;
      continue;
    }
    seen.add(row.barcodeNo || barcodeNo);
    const hsn = String(row.hsn || row.hsnCode || raw?.hsn || '').trim();
    /* RSP is locked on the form, so the rate is recomputed from the barcode
       here - a tampered unitRate in the request is ignored, not trusted. */
    const unitRate = barcodeRate(row);

    /* A despatch at zero value produces a document - and an invoice - worth
       nothing, which is what the Inter Store challans raised before the
       barcode lookup read the right price field were. */
    if (!Number.isFinite(unitRate) || unitRate <= 0) {
      errors['items.' + i] = 'Barcode ' + barcodeNo
        + ' needs an Inter Store billing rate.';
      continue;
    }
    const line = {
      ...await storeLineMetadata(row),
      lineId: randomUUID(),
      barcodeNo: row.barcodeNo || barcodeNo,
      barcodeId: String(row._id),
      hsn,
      uom: row.uom || row.uomType || raw?.uom || '',
      qty,
      unitRate,
      discountPct: Number(raw?.discountPct) || 0,
      roffDiscount: Number(raw?.roffDiscount) || 0,
      gstPct: 0,
      remarks: String(raw?.remarks || '').trim(),
      /* running adjustments, read by the invoice, debit note and return */
      billedQty: 0,
      returnedQty: 0,
      debitedQty: 0,
      stockMoves: [],
    };
    built.push({ ...line, gstSlab: await gstSlabLabel(businessId, line) });
  }

  return { built, errors };
}

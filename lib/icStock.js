import { Types } from 'mongoose';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { batchFindInStockBarcodes } from '@/lib/icBarcodeLookup';
import StockMovement, { MOVEMENT_TYPES } from '@/models/StockMovement';
import { barcodeLocked, otherReservation, requireReservationTransaction, unreservedStock } from '@/lib/deliveryChallanReservations';
import { withTransaction } from '@/lib/inventory';

/* ==========================================================================
   STOCK for Inter Company Delivery Challans.

   Raising a challan takes the goods OUT of the sending branch; a return puts
   the returned quantity BACK. Until now the challan was paperwork only and
   stock never moved, so a branch could ship the same 33 metres every day.

   WHY NOT lib/inventory.js applyMovement(). That moves a whole unit by
   flipping its status - right for a sale or a transfer of complete pieces,
   wrong here, where a batch barcode holding 33 can ship 5 and keep 28. This
   works in QUANTITY on the same barcodeLabel rows and writes the same
   StockMovement ledger, so both mechanisms stay readable side by side.

   HOW A LINE IS ALLOCATED. One printed barcode is spread over many rows, one
   per unit received, so 5 may come off several rows. The rows it actually
   came off are recorded on the line as `stockMoves`, and a return puts the
   quantity back on exactly those rows rather than guessing.

   A row emptied to 0 becomes IN_TRANSIT: it has left the branch but has not
   been taken in anywhere, which is what that status means. Coming back it
   returns to IN_STOCK.
   ========================================================================== */

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const r2 = (v) => Math.round(num(v) * 100) / 100;

const codeMatch = (code) => ({
  $regex: '^\\s*' + String(code).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$',
  $options: 'i',
});

/**
 * Prioritize IN_STOCK rows sitting at the challan's source location first
 * (preserving FIFO order within each bucket) so dispatching from Warehouse
 * does not drain another store location such as JNR when Warehouse holds stock.
 */
export function sortRowsForChallanLocation(rows, sourceLocationId) {
  if (!Array.isArray(rows) || rows.length <= 1 || !sourceLocationId) return rows || [];
  const target = String(sourceLocationId);
  const atSource = [];
  const other = [];
  for (const row of rows) {
    const loc = String(row?.currentLocationId || row?.locationId || '');
    if (loc === target) atSource.push(row);
    else other.push(row);
  }
  return atSource.length ? [...atSource, ...other] : rows;
}

/* Same business scoping the item lookup uses: rows carrying a blank business
   belong to whoever is asking, because the barcode screen saves '' when the
   top bar has not resolved yet. */
const scopeOf = (businessId) => (businessId
  ? {
    $or: [
      { businessId: String(businessId) },
      { businessId: '' },
      { businessId: { $exists: false } },
    ],
  }
  : {});

export class IcStockError extends Error {
  constructor(message) {
    super(message);
    this.name = 'IcStockError';
    this.status = 422;
  }
}

/* Take the challan's quantities out of the sending branch.

   Throws IcStockError before writing ANYTHING when a line asks for more than
   the branch holds - a partly-shipped challan would be worse than a refused
   one. Returns the lines with `stockMoves` filled in, for the caller to save. */
export async function shipChallanStock({ challan, lines, user = null, strictSource = false, dbSession = null }) {
  const businessId = challan.businessId;
  const lineList = Array.isArray(lines) ? lines : [];

  const codes = [];
  for (const line of lineList) {
    const barcode = String(line?.barcodeNo || '').trim();
    if (barcode && r2(line?.qty) > 0) codes.push(barcode);
  }

  const barcodeMap = await batchFindInStockBarcodes({
    codes,
    businessId: strictSource ? null : businessId,
    fields: ['barcodeNo', 'barcodeGenerated', 'oldBarcode'],
    projection: {
      _id: 1,
      barcodeNo: 1,
      barcodeGenerated: 1,
      oldBarcode: 1,
      qtyNum: 1,
      qty: 1,
      itemCode: 1,
      printDescription: 1,
      supplierDescription: 1,
      uom: 1,
      uomType: 1,
      batchType: 1,
      locationId: 1,
      currentLocationId: 1,
      businessId: 1,
      currentBusinessId: 1,
      currentStockPointId: 1,
      dcReservation: 1,
      finYear: 1,
      createdAt: 1,
    },
  });

  const remainingByRowId = new Map();
  const out = [];

  /* pass 1 - plan every line in memory and prove the whole document is affordable */
  for (const line of lineList) {
    const barcode = String(line.barcodeNo || '').trim();
    const want = r2(line.qty);
    if (!barcode || want <= 0) { out.push({ line, plan: [] }); continue; }

    const candidates = sortRowsForChallanLocation(
      barcodeMap.get(barcode.toLowerCase()) || [],
      challan.locationId
    );
    const scoped = strictSource ? candidates.filter((row) =>
      String(row.currentBusinessId || row.businessId || '') === String(businessId)
      && String(row.currentLocationId || row.locationId || '') === String(challan.locationId)
      && (!row.currentStockPointId || String(row.currentStockPointId) === String(challan.stockPointId))
    ) : candidates;
    const locked = otherReservation(scoped.filter(row =>
      String(row.currentLocationId || row.locationId || '') === String(challan.locationId)
      && String(row.currentBusinessId || row.businessId || '') === String(businessId)));
    if (locked) throw new IcStockError(barcodeLocked(locked).message);
    const rows = scoped.filter(row => !row.dcReservation?.dcId);
    const initialHeld = r2(rows.reduce((a, r) => a + num(r.qtyNum ?? r.qty), 0));
    const held = r2(
      rows.reduce((a, r) => {
        const id = String(r._id);
        const rem = remainingByRowId.has(id) ? remainingByRowId.get(id) : num(r.qtyNum ?? r.qty);
        return a + rem;
      }, 0)
    );

    if (held < want) {
      if (initialHeld > held) {
        throw new IcStockError(
          `Only ${held} remaining of barcode ${barcode} in stock (${initialHeld} held at this branch; earlier lines in this challan already used ${r2(initialHeld - held)}, and this line asks for ${want}).`
        );
      }
      throw new IcStockError(
        'Only ' + held + ' of barcode ' + barcode + ' in stock at this branch - the challan asks for ' + want + '.'
      );
    }

    let left = want;
    const plan = [];
    for (const row of rows) {
      if (left <= 0) break;
      const id = String(row._id);
      const currentRem = remainingByRowId.has(id) ? remainingByRowId.get(id) : num(row.qtyNum ?? row.qty);
      const take = r2(Math.min(left, currentRem));
      if (take <= 0) continue;
      const nextRem = r2(currentRem - take);
      remainingByRowId.set(id, nextRem);
      plan.push({ row, take, emptied: nextRem <= 0 });
      left = r2(left - take);
    }
    out.push({ line, plan });
  }

  /* pass 2 - bulk write stock deductions (one atomic op per distinct barcode row) + chunked ledger insert */
  const now = new Date();
  const rowTotals = new Map();
  const ledger = [];
  const saved = [];

  for (const { line, plan } of out) {
    const moves = [];
    for (const { row, take, emptied } of plan) {
      const idStr = String(row._id);
      const prev = rowTotals.get(idStr);
      if (prev) {
        prev.totalTake = r2(prev.totalTake + take);
        if (emptied) prev.emptied = true;
      } else {
        rowTotals.set(idStr, {
          _id: new Types.ObjectId(idStr),
          rowBarcode: row.barcodeNo || row.barcodeGenerated || '',
          source: strictSource ? {
            businessId: row.businessId ?? null,
            currentBusinessId: row.currentBusinessId ?? null,
            locationId: row.locationId ?? null,
            currentLocationId: row.currentLocationId ?? null,
            currentStockPointId: row.currentStockPointId ?? null,
          } : {},
          totalTake: take,
          emptied,
        });
      }

      moves.push({ barcodeId: idStr, qty: take });
      ledger.push({
        businessId: challan.businessId || null,
        finYear: challan.finYear || row.finYear || '',
        type: MOVEMENT_TYPES.TRANSFER_OUT,
        barcodeId: row._id,
        barcodeNo: row.barcodeNo || row.barcodeGenerated || '',
        itemCode: row.itemCode || '',
        itemName: row.printDescription || row.supplierDescription || '',
        uom: row.uom || row.uomType || '',
        batchType: row.batchType || '',
        qty: -take,
        fromLocationId: challan.locationId || null,
        toLocationId: challan.toLocationId || null,
        statusBefore: BARCODE_STATUS.IN_STOCK,
        statusAfter: emptied ? BARCODE_STATUS.IN_TRANSIT : BARCODE_STATUS.IN_STOCK,
        refModel: 'icDeliveryChallan',
        refId: challan._id || null,
        refNo: challan.dcNo || '',
        reason: 'Inter company delivery challan',
        userName: user?.name || '',
        userEmail: user?.email || '',
        at: now,
      });
    }
    saved.push({ ...line, stockMoves: moves });
  }

  const bulkEntries = [...rowTotals.values()].map((entry) => ({
    rowBarcode: entry.rowBarcode,
    op: {
      updateOne: {
        filter: { _id: entry._id, ...unreservedStock, ...entry.source, qtyNum: { $gte: entry.totalTake }, status: BARCODE_STATUS.IN_STOCK },
        update: {
          $inc: { qtyNum: -entry.totalTake },
          $set: entry.emptied
            ? { status: BARCODE_STATUS.IN_TRANSIT, updatedAt: now }
            : { updatedAt: now },
        },
      },
    },
  }));

  const BULK_CHUNK = 2500;
  for (let i = 0; i < bulkEntries.length; i += BULK_CHUNK) {
    const slice = bulkEntries.slice(i, i + BULK_CHUNK);
    const res = await BarcodeLabel.collection.bulkWrite(
      slice.map((entry) => entry.op),
      { ordered: false, ...(dbSession ? { session: dbSession } : {}) }
    );
    if (res.modifiedCount !== slice.length) {
      throw new IcStockError(
        'Barcode ' + (slice[0]?.rowBarcode || '') + ' was changed by someone else. Reload and try again.'
      );
    }
  }

  const LEDGER_CHUNK = 5000;
  for (let i = 0; i < ledger.length; i += LEDGER_CHUNK) {
    await StockMovement.insertMany(ledger.slice(i, i + LEDGER_CHUNK), { ordered: false, ...(dbSession ? { session: dbSession } : {}) });
  }
  return saved;
}

/* Restore the quantity actually shipped by a challan line to its original
   source rows. Returns the remaining stockMoves for the updated challan line.
   It is also used for partial quantity edits, not only whole-document delete. */
export async function restoreChallanLineMoves({ challan, line, qty, user = null }) {
  let left = r2(qty);
  const remaining = [];
  const ledger = [];
  const now = new Date();

  for (const move of (Array.isArray(line?.stockMoves) ? line.stockMoves : [])) {
    const moveQty = r2(move?.qty);
    if (moveQty <= 0) continue;

    let give = 0;
    if (left > 0) {
      give = r2(Math.min(left, moveQty));
    }

    if (give > 0) {
      const id = new Types.ObjectId(String(move.barcodeId));
      const res = await BarcodeLabel.collection.updateOne(
        { _id: id },
        {
          $inc: { qtyNum: give },
          $set: { status: BARCODE_STATUS.IN_STOCK, updatedAt: now },
        }
      );
      if (!res.modifiedCount) {
        throw new IcStockError('The original barcode allocation could not be restored.');
      }

      const row = await BarcodeLabel.findById(id).lean();
      ledger.push({
        businessId: challan.businessId || null,
        finYear: challan.finYear || row?.finYear || '',
        type: MOVEMENT_TYPES.TRANSFER_RETURN_IN,
        barcodeId: id,
        barcodeNo: row?.barcodeNo || row?.barcodeGenerated || line?.barcodeNo || '',
        itemCode: row?.itemCode || line?.itemCode || '',
        itemName: row?.printDescription || row?.supplierDescription || line?.itemName || '',
        uom: row?.uom || row?.uomType || line?.uom || '',
        batchType: row?.batchType || '',
        qty: give,
        fromLocationId: challan.toLocationId || null,
        toLocationId: challan.locationId || null,
        statusBefore: BARCODE_STATUS.IN_TRANSIT,
        statusAfter: BARCODE_STATUS.IN_STOCK,
        refModel: 'icDeliveryChallan',
        refId: challan._id || null,
        refNo: challan.dcNo || '',
        reason: 'Inter company delivery challan edit/delete reversal',
        userName: user?.name || '',
        userEmail: user?.email || '',
        at: now,
      });
      left = r2(left - give);
    }

    const remainingQty = r2(moveQty - give);
    if (remainingQty > 0) remaining.push({ ...move, qty: remainingQty });
  }

  if (left > 0) {
    throw new IcStockError(`Could not restore ${left} of barcode ${line?.barcodeNo || ''}.`);
  }
  if (ledger.length) await StockMovement.insertMany(ledger, { ordered: true });
  return remaining;
}

/* Compare the original and updated DC quantities and move only the difference.
   Removed/reduced barcodes restore their source allocation; added/increased
   barcodes go through the normal shipChallanStock availability and ledger logic. */
export async function adjustChallanStock({ challan, updatedItems, user = null }) {
  const oldItems = Array.isArray(challan.items) ? challan.items : [];
  const newItems = Array.isArray(updatedItems) ? updatedItems : [];
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const oldMap = new Map();
  const newMap = new Map();
  const key = (v) => String(v || '').trim().toLowerCase();

  for (const line of oldItems) {
    const k = key(line?.barcodeNo);
    if (!k) continue;
    oldMap.set(k, {
      line,
      qty: r2((oldMap.get(k)?.qty || 0) + num(line?.qty)),
    });
  }
  for (const line of newItems) {
    const k = key(line?.barcodeNo);
    if (!k) continue;
    newMap.set(k, {
      line,
      qty: r2((newMap.get(k)?.qty || 0) + num(line?.qty)),
    });
  }

  const remainingByKey = new Map();

  for (const [k, oldEntry] of oldMap) {
    const newEntry = newMap.get(k);
    const newQty = newEntry?.qty || 0;
    const restoreQty = r2(oldEntry.qty - newQty);
    if (restoreQty > 0) {
      remainingByKey.set(
        k,
        await restoreChallanLineMoves({
          challan,
          line: oldEntry.line,
          qty: restoreQty,
          user,
        })
      );
    } else if (newQty > 0) {
      remainingByKey.set(k, Array.isArray(oldEntry.line?.stockMoves) ? oldEntry.line.stockMoves : []);
    }
  }

  const increases = [];
  for (const [k, newEntry] of newMap) {
    const oldQty = oldMap.get(k)?.qty || 0;
    const increase = r2(newEntry.qty - oldQty);
    if (increase > 0) {
      increases.push({ ...newEntry.line, qty: increase });
    }
  }

  let shipped = [];
  if (increases.length) {
    shipped = await shipChallanStock({ challan, lines: increases, user });
  }
  const shippedByKey = new Map(
    (shipped || []).map((line) => [key(line.barcodeNo), line])
  );

  const out = newItems.map((line) => {
    const k = key(line?.barcodeNo);
    if (!k) return line;
    const remaining = remainingByKey.get(k);
    const shippedLine = shippedByKey.get(k);
    if (remaining !== undefined && shippedLine) {
      return {
        ...line,
        stockMoves: [
          ...(Array.from(remaining || [])),
          ...(shippedLine.stockMoves || []),
        ],
      };
    }
    if (remaining !== undefined) {
      return { ...line, stockMoves: remaining };
    }
    return shippedLine
      ? { ...line, stockMoves: shippedLine.stockMoves || [] }
      : line;
  });
  return out;
}

/* Restore every allocation when an unreceived DC is deleted. This is written
   as a separate, append-only ledger adjustment; the DC itself is soft-cancelled
   rather than blindly deleting historical stock movements. */
export async function restoreChallanStock({ challan, user = null }) {
  const ledger = [];
  const now = new Date();
  for (const line of (Array.isArray(challan.items) ? challan.items : [])) {
    for (const move of (Array.isArray(line?.stockMoves) ? line.stockMoves : [])) {
      const qty = r2(move?.qty);
      if (qty <= 0 || !move?.barcodeId) continue;
      const id = new Types.ObjectId(String(move.barcodeId));
      const res = await BarcodeLabel.collection.updateOne(
        { _id: id },
        { $inc: { qtyNum: qty }, $set: { status: BARCODE_STATUS.IN_STOCK, updatedAt: now } }
      );
      if (!res.modifiedCount) {
        throw new IcStockError(`Could not restore barcode ${line?.barcodeNo || ''}.`);
      }
      const row = await BarcodeLabel.findById(id).lean();
      ledger.push({
        businessId: challan.businessId || null,
        finYear: challan.finYear || row?.finYear || '',
        type: MOVEMENT_TYPES.TRANSFER_RETURN_IN,
        barcodeId: id,
        barcodeNo: row?.barcodeNo || row?.barcodeGenerated || line?.barcodeNo || '',
        itemCode: row?.itemCode || line?.itemCode || '',
        itemName: row?.printDescription || row?.supplierDescription || line?.itemName || '',
        uom: row?.uom || row?.uomType || line?.uom || '',
        batchType: row?.batchType || '',
        qty,
        fromLocationId: challan.toLocationId || null,
        toLocationId: challan.locationId || null,
        statusBefore: BARCODE_STATUS.IN_TRANSIT,
        statusAfter: BARCODE_STATUS.IN_STOCK,
        refModel: 'icDeliveryChallan',
        refId: challan._id || null,
        refNo: challan.dcNo || '',
        reason: 'Inter company delivery challan deletion reversal',
        userName: user?.name || '',
        userEmail: user?.email || '',
        at: now,
      });
    }
  }
  if (ledger.length) await StockMovement.insertMany(ledger, { ordered: true });
}

/* Put a returned quantity back into the SENDING branch.

   `asked` is [{ barcodeNo, qty }] - what the receiver sent back. The quantity
   goes onto the very rows it came off, newest allocation first, so a row
   cannot end up holding more than it started with. */
export async function restoreReturnedStock({ challan, asked, user = null }) {
  const wanted = new Map();
  asked.forEach((a) => {
    const key = String(a.barcodeNo || '').trim().toLowerCase();
    const qty = r2(a.qty);
    if (key && qty > 0) wanted.set(key, r2((wanted.get(key) || 0) + qty));
  });
  if (!wanted.size) return;

  const ledger = [];

  for (const line of (challan.items || [])) {
    const key = String(line.barcodeNo || '').trim().toLowerCase();
    let left = wanted.get(key);
    if (!left) continue;

    for (const move of (line.stockMoves || [])) {
      if (left <= 0) break;
      const give = r2(Math.min(left, num(move.qty)));
      if (give <= 0) continue;

      const _id = new Types.ObjectId(String(move.barcodeId));
      await BarcodeLabel.collection.updateOne(
        { _id },
        {
          $inc: { qtyNum: give },
          /* a row emptied on despatch went IN_TRANSIT - anything coming back
             is on hand again */
          $set: { status: BARCODE_STATUS.IN_STOCK, updatedAt: new Date() },
        }
      );

      const row = await BarcodeLabel.findById(_id).lean();
      ledger.push({
        businessId: challan.businessId || null,
        finYear: challan.finYear || '',
        type: MOVEMENT_TYPES.TRANSFER_RETURN_IN,
        barcodeId: _id,
        barcodeNo: (row && (row.barcodeNo || row.barcodeGenerated)) || line.barcodeNo || '',
        itemCode: (row && row.itemCode) || line.itemCode || '',
        itemName: line.itemName || '',
        uom: line.uom || '',
        qty: give,
        fromLocationId: challan.toLocationId || null,
        toLocationId: challan.locationId || null,
        statusAfter: BARCODE_STATUS.IN_STOCK,
        refModel: 'icDeliveryChallan',
        refId: challan._id || null,
        refNo: challan.dcNo || '',
        reason: 'Inter company return - damaged',
        userName: user?.name || '',
        userEmail: user?.email || '',
        at: new Date(),
      });

      left = r2(left - give);
    }

    wanted.set(key, left);
  }

  if (ledger.length) await StockMovement.insertMany(ledger, { ordered: true });
}

/* Land the challan's goods in the RECEIVING branch.

   POS finds sellable stock with { barcodeLabel.businessId, status IN_STOCK }
   (see loadUnits in lib/inventory.js), so the receiver can only sell what has
   a row under THEIR business. This creates those rows - rows in the existing
   barcodeLabel collection, not a new collection.

   Why new rows rather than relocating the sender's, which is what a Stock
   Transfer does: a transfer moves whole units, so flipping currentLocationId
   is enough. Here a batch row holding 33 can send 5 and keep 28, so the one
   row has to become two - 28 at the sender, 5 at the receiver.

   `sourceBarcodeId` ties each new row back to the row it came from, so a
   return can find it again. */
export function buildReceiverBarcodeDoc({ src, challan, line, qty, now = new Date() }) {
  const { _id, createdAt, updatedAt, __v, ...rest } = src;
  const isProfitSharingLine = line?.priceMode === 'PROFIT_SHARING'
    && Number.isFinite(Number(line?.transferRate))
    && Number(line?.transferRate) > 0;
  const transferRateVal = isProfitSharingLine ? r2(line.transferRate) : null;
  const receiverCostStr = isProfitSharingLine ? transferRateVal.toFixed(2) : null;

  return {
    ...rest,
    ...(isProfitSharingLine ? {
      purRate: receiverCostStr,
      finalNet: receiverCostStr,
      disc: '',
      discount: '',
      discountType: '',
      hsrPurPrice: transferRateVal,
      encodedPurRate: '',
    } : {}),
    businessId: String(challan.toBusinessId || ''),
    locationId: String(challan.toLocationId || ''),
    currentBusinessId: challan.toBusinessId || null,
    currentLocationId: challan.toLocationId || null,
    ...(challan.toStockPointId ? { currentStockPointId: challan.toStockPointId } : {}),
    finYear: challan.finYear || src.finYear || '',
    qtyNum: qty,
    qty: String(qty),
    status: BARCODE_STATUS.IN_STOCK,
    /* provenance, so the unit can be traced and returned */
    sourceBarcodeId: String(src._id),
    icChallanId: String(challan._id),
    icChallanNo: challan.dcNo || '',
    createdAt: now,
    updatedAt: now,
  };
}

export async function receiveChallanStock({ challan, user = null, dbSession = null }) {
  const created = [];
  const ledger = [];

  for (const line of (challan.items || [])) {
    for (const move of (line.stockMoves || [])) {
      const qty = r2(move.qty);
      if (qty <= 0) continue;

      const src = await BarcodeLabel.findById(new Types.ObjectId(String(move.barcodeId))).session(dbSession).lean();
      if (!src) {
        if (dbSession) throw new IcStockError('The dispatched barcode row is missing.', 409);
        continue;
      }

      /* already landed - receiving twice must not double the stock */
      const existing = await BarcodeLabel.findOne({
        sourceBarcodeId: String(src._id),
        icChallanId: String(challan._id),
      }).session(dbSession).lean();
      if (existing) continue;

      const doc = buildReceiverBarcodeDoc({ src, challan, line, qty });

      const res = await BarcodeLabel.collection.insertOne(doc, { session: dbSession });
      created.push({ _id: res.insertedId, barcodeNo: doc.barcodeNo, qty });

      ledger.push({
        businessId: challan.toBusinessId || null,
        finYear: doc.finYear,
        type: MOVEMENT_TYPES.TRANSFER_IN,
        barcodeId: res.insertedId,
        barcodeNo: doc.barcodeNo || doc.barcodeGenerated || '',
        itemCode: doc.itemCode || '',
        itemName: doc.printDescription || doc.supplierDescription || '',
        uom: doc.uom || doc.uomType || '',
        batchType: doc.batchType || '',
        qty,
        fromLocationId: challan.locationId || null,
        toLocationId: challan.toLocationId || null,
        statusAfter: BARCODE_STATUS.IN_STOCK,
        refModel: 'icDeliveryChallan',
        refId: challan._id || null,
        refNo: challan.dcNo || '',
        reason: 'Inter company challan received',
        userName: user?.name || '',
        userEmail: user?.email || '',
        at: new Date(),
      });
    }
  }

  if (ledger.length) await StockMovement.insertMany(ledger, { ordered: true, session: dbSession });
  return created;
}

/* Take a returned quantity back OUT of the receiving branch.

   Called alongside restoreReturnedStock: the damaged goods leave the receiver
   and rejoin the sender, so both ends have to move. Only rows this challan
   created are touched - never the receiver's own stock. */
/* What the RECEIVER still holds from each challan, per barcode: the
   quantity on its IN_STOCK rows that this challan created. A piece the
   store has SOLD (or that was already returned) is not on an IN_STOCK row
   any more, so it is not counted - which is what caps a return at what is
   physically still there. Received 2, sold 1 -> 1 can go back, not 2.

   -> Map<challanId, Map<lowercased barcodeNo, qty>> */
export async function receivedInStock(challanIds) {
  const ids = [...new Set((challanIds || []).map(String).filter(Boolean))];
  const out = new Map(ids.map((id) => [id, new Map()]));
  if (!ids.length) return out;
  const rows = await BarcodeLabel.find({
    icChallanId: { $in: ids },
    status: BARCODE_STATUS.IN_STOCK,
  }).select('icChallanId barcodeNo qtyNum qty').lean();
  rows.forEach((row) => {
    const key = String(row.barcodeNo || '').trim().toLowerCase();
    if (!key) return;
    const per = out.get(String(row.icChallanId));
    if (!per) return;
    per.set(key, r2((per.get(key) || 0) + num(row.qtyNum ?? row.qty)));
  });
  return out;
}

export async function withdrawReceivedStock({ challan, asked }) {
  const wanted = new Map();
  asked.forEach((a) => {
    const key = String(a.barcodeNo || '').trim().toLowerCase();
    const qty = r2(a.qty);
    if (key && qty > 0) wanted.set(key, r2((wanted.get(key) || 0) + qty));
  });
  if (!wanted.size) return;

  await withTransaction(async session => {
    requireReservationTransaction(session);
    const remaining = new Map(wanted);
    const rows = await BarcodeLabel.find({
      icChallanId: String(challan._id),
      status: BARCODE_STATUS.IN_STOCK,
    }).session(session).lean();
    for (const row of rows) {
      const key = String(row.barcodeNo || '').trim().toLowerCase();
      const left = remaining.get(key) || 0;
      const take = r2(Math.min(left, num(row.qtyNum)));
      if (take <= 0) continue;
      if (row.dcReservation?.dcId) throw new IcStockError(barcodeLocked(row).message);
      const emptied = r2(num(row.qtyNum) - take) <= 0;
      const changed = await BarcodeLabel.collection.updateOne(
        { _id: row._id, ...unreservedStock, status: BARCODE_STATUS.IN_STOCK, qtyNum: row.qtyNum },
        { $inc: { qtyNum: -take }, $set: { updatedAt: new Date(), ...(emptied ? { status: BARCODE_STATUS.VOID } : {}) } },
        { session },
      );
      if (!changed.modifiedCount) throw new IcStockError('Stock changed for barcode ' + row.barcodeNo + '.');
      remaining.set(key, r2(left - take));
    }
  });
}

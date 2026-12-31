import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import { challanSourceFilter } from '@/lib/icBarcodeLookup';
import { businessOfLocation } from '@/lib/storeLocations';
import StockMovement, { MOVEMENT_TYPES } from '@/models/StockMovement';
import { blockedInterStoreStock } from '@/lib/interStoreStockAvailability';
import { barcodeKey } from '@/lib/barcodeValue';
import { barcodeLocked, consumeChallanReservation, otherReservation, requireReservationTransaction, unreservedStock } from '@/lib/deliveryChallanReservations';

/* ==========================================================================
   STOCK for Inter Store Sell.

   INTER COMPANY vs INTER STORE. lib/icStock.js moves goods between two
   BUSINESSES and scopes the source rows by businessId only. Here both ends
   are locations of the SAME business, so the scope that matters is the
   LOCATION - otherwise the source store could despatch another store's stock.

   Quantities, not whole units. One printed barcode is spread over many
   barcodeLabel rows (one per unit received), and a row holding 33 can send 5
   and keep 28. Each line therefore records the rows its quantity came off
   (`stockMoves`), so receiving and returning put the quantity back on exactly
   those rows instead of guessing.

   IDEMPOTENCY. Receiving twice must not double the destination stock, so each
   created row carries `storeChallanId` + `sourceBarcodeId` and the receive
   checks for an existing pair first. A return is capped by the invoice line's
   `returnQty`, so a retried request cannot credit the same unit twice.
   ========================================================================== */

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const r2 = (v) => Math.round(num(v) * 100) / 100;

const codeMatch = (code) => ({
  $regex: '^\\s*' + String(code).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$',
  $options: 'i',
});

/* A row is "at" a place when it names it, or when it names nothing. Rows
   imported before locations were recorded carry '' ; refusing them would make
   a store unable to ship stock it can plainly see on the barcode screen. */
const at = (field, value) => ({
  $or: [
    { [field]: String(value) },
    { [field]: '' },
    { [field]: { $exists: false } },
  ],
});

/* A stock row copied into a DIFFERENT store. The commercial fields travel -
   item, barcode, quantity, UOM, prices - but the lifecycle and the document
   history must not: a receiving store's row that inherited `sales` or
   `billingId` would report goods it never sold, and would still name the other
   branch's invoice. Everything store-specific is set by the caller. */
const NOT_CARRIED = [
  '_id', 'createdAt', 'updatedAt', '__v', 'status',
  'sales', 'billingId', 'billingNo', 'soldAt',
  'icBilledId', 'icBilledNo', 'icChallanId', 'icChallanNo',
  'returnId', 'returnReason', 'transferId', 'transferNo', 'receivedId',
  'sourceBarcodeId', 'storeChallanId', 'storeChallanNo',
  'storeInvoiceId', 'storeReceiptState', 'storeDestinationLocationId',
  'storeReturnRestoredFromId',
  'currentBusinessId', 'currentLocationId', 'dcReservation',
];

function rowForStore(src) {
  const out = { ...src };
  NOT_CARRIED.forEach((k) => { delete out[k]; });
  return out;
}

export class StoreStockError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StoreStockError';
    this.status = 422;
  }
}

/* Undo a despatch that never completed on the other side - used when a
   challan is deleted before it was received. Puts each quantity back on the
   very rows it came off and marks them on hand again, so deleting a document
   cannot quietly lose stock. */
export async function restoreDespatchedStock({ challan, user = null }) {
  const ledger = [];

  for (const line of (challan.items || [])) {
    for (const move of (line.stockMoves || [])) {
      const qty = r2(move.qty);
      if (qty <= 0) continue;
      const _id = new Types.ObjectId(String(move.barcodeId));

      await BarcodeLabel.collection.updateOne(
        { _id },
        { $inc: { qtyNum: qty }, $set: { status: BARCODE_STATUS.IN_STOCK, updatedAt: new Date() } }
      );

      const row = await BarcodeLabel.findById(_id).lean();
      ledger.push({
        ...movementBase({
          businessId: challan.businessId,
          finYear: challan.finYear,
          user,
          refModel: 'storeDeliveryChallan',
          refId: challan._id,
          refNo: challan.dcNo,
          reason: 'Inter store delivery challan cancelled - stock restored',
        }),
        type: MOVEMENT_TYPES.TRANSFER_RETURN_IN,
        barcodeId: _id,
        barcodeNo: (row && (row.barcodeNo || row.barcodeGenerated)) || line.barcodeNo || '',
        itemCode: (row && row.itemCode) || line.itemCode || '',
        itemName: line.itemName || '',
        uom: line.uom || '',
        qty,
        fromLocationId: challan.toLocationId || null,
        toLocationId: challan.locationId || null,
        statusAfter: BARCODE_STATUS.IN_STOCK,
      });
    }
  }

  if (ledger.length) await StockMovement.insertMany(ledger, { ordered: true });
  return ledger;
}

const movementBase = ({ businessId, finYear, user, refModel, refId, refNo, reason }) => ({
  businessId: businessId || null,
  finYear: finYear || '',
  refModel,
  refId: refId || null,
  refNo: refNo || '',
  reason,
  userName: user?.name || '',
  userEmail: user?.email || '',
  at: new Date(),
});

/* ------------------------------------------------------------- despatch -- */

/* Take the challan's quantities out of the SOURCE store. Plans every line
   first and refuses the whole document if any line asks for more than the
   store holds - a partly-shipped challan would be worse than a refused one. */
async function planShip({ businessId, locationId, lines }) {
  const planned = [];

  for (const line of lines) {
    const barcode = String(line.barcodeNo || '').trim();
    const want = r2(line.qty);
    if (!barcode || want <= 0) {
      planned.push({ line, plan: [] });
      continue;
    }

    const candidates = await BarcodeLabel.find({
      $and: [
        { $or: [{ barcodeNo: codeMatch(barcode) }, { barcodeGenerated: codeMatch(barcode) }] },
        { status: BARCODE_STATUS.IN_STOCK },
        at('businessId', businessId),
        at('locationId', locationId),
      ],
    }).sort({ createdAt: 1 }).lean();
    const locked = otherReservation(candidates);
    if (locked) throw barcodeLocked(locked);
    const blocked = await blockedInterStoreStock(candidates);
    const rows = candidates.filter(row => !blocked.has(String(row._id)));

    const held = r2(rows.reduce((a, r) => a + num(r.qtyNum), 0));
    if (held < want) {
      throw new StoreStockError(
        'Only ' + held + ' of barcode ' + barcode + ' in stock at the source store - '
        + 'the challan asks for ' + want + '.'
      );
    }

    let left = want;
    const plan = [];
    for (const row of rows) {
      if (left <= 0) break;
      const take = r2(Math.min(left, num(row.qtyNum)));
      if (take <= 0) continue;
      plan.push({ row, take });
      left = r2(left - take);
    }
    planned.push({ line, plan });
  }

  return planned;
}

/* Pre-flight for a save: refuse a document the source store cannot ship BEFORE
   the document exists. Its number is reserved atomically at save time, so a
   challan that ships nothing used to consume one and leave a gap in the store's
   series. Read-only on purpose - the write below re-checks every row as it
   takes the quantity, so a race between the two is still caught there. */
export async function assertStoreStockAvailable({ businessId, locationId, lines }) {
  await planShip({ businessId, locationId, lines });
}

/* Take the challan's quantities out of the SOURCE store. */
export async function shipStoreStock({ challan, lines, user = null }) {
  const planned = await planShip({
    businessId: challan.businessId,
    locationId: challan.locationId,
    lines,
  });

  const ledger = [];
  const saved = [];
  /* every quantity this call has taken, so a failure part-way can put all of
     it back instead of leaving the store short of goods nothing recorded */
  const taken = [];

  const putBack = async () => {
    for (const undo of taken) {
      await BarcodeLabel.collection.updateOne(
        { _id: new Types.ObjectId(String(undo.id)) },
        {
          $inc: { qtyNum: undo.qty },
          $set: { status: undo.status || BARCODE_STATUS.IN_STOCK, updatedAt: new Date() },
        }
      );
    }
    taken.length = 0;
  };

  for (const { line, plan } of planned) {
    const moves = [];
    for (const { row, take } of plan) {
      /* the guard is part of the write: another request may have taken this
         row's quantity between the read above and here */
      const res = await BarcodeLabel.collection.updateOne(
        { _id: new Types.ObjectId(String(row._id)), ...unreservedStock, status: BARCODE_STATUS.IN_STOCK, qtyNum: { $gte: take } },
        { $inc: { qtyNum: -take }, $set: { updatedAt: new Date() } }
      );
      if (!res.modifiedCount) {
        /* the plan was made from a read; if another request took this row's
           quantity in between, everything this call already took goes back */
        await putBack();
        throw new StoreStockError(
          'Barcode ' + (row.barcodeNo || '') + ' was changed by someone else. Reload and try again.'
        );
      }
      taken.push({ id: row._id, qty: take, status: row.status });

      const emptied = r2(num(row.qtyNum) - take) <= 0;
      if (emptied) {
        await BarcodeLabel.collection.updateOne(
          { _id: new Types.ObjectId(String(row._id)) },
          { $set: { status: BARCODE_STATUS.IN_TRANSIT } }
        );
      }

      moves.push({ barcodeId: String(row._id), qty: take });
      ledger.push({
        ...movementBase({
          businessId: challan.businessId,
          finYear: challan.finYear,
          user,
          refModel: 'storeDeliveryChallan',
          refId: challan._id,
          refNo: challan.dcNo,
          reason: 'Inter store delivery challan',
        }),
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
      });
    }
    saved.push({ ...line, stockMoves: moves });
  }

  if (ledger.length) {
    try {
      await StockMovement.insertMany(ledger, { ordered: true });
    } catch (err) {
      /* the stock left but the ledger did not - restore it rather than leave
         an issue no movement explains */
      await putBack();
      throw err;
    }
  }
  return saved;
}

/* -------------------------------------------------------------- receive -- */

/* Land the despatched goods in the DESTINATION store. Creates rows in the
   existing barcodeLabel collection under the receiving location - the source
   store's rows were decremented, not moved, because part of a batch row can
   ship. `sourceBarcodeId` ties each new row back to the row it came from so a
   later return can find it again. */
export async function receiveStoreStock({ challan, user = null }) {
  const created = [];
  const ledger = [];

  /* The rows land in the DESTINATION store, so they belong to that store's
     branch - not to the branch that raised the challan. Those differ as soon
     as a transfer crosses branches of the company, and filing the stock under
     the sender's branch would leave it invisible to the store holding it. */
  const destBusinessId = (await businessOfLocation(challan.toLocationId))
    || String(challan.businessId || '');

  for (const line of (challan.items || [])) {
    for (const move of (line.stockMoves || [])) {
      const qty = r2(move.qty);
      if (qty <= 0) continue;

      const src = await BarcodeLabel.findById(new Types.ObjectId(String(move.barcodeId))).lean();
      if (!src) continue;

      /* Already landed - receiving twice must not double the stock. This read
         is the fast path only: the write below is an upsert on the same pair,
         because two operators (or a double click) can arrive together and both
         pass a read. */
      const existing = await BarcodeLabel.findOne({
        sourceBarcodeId: String(src._id),
        storeChallanId: String(challan._id),
      }).lean();
      if (existing) continue;

      const doc = {
        ...rowForStore(src),
        businessId: destBusinessId,
        locationId: String(challan.toLocationId || ''),
        currentBusinessId: destBusinessId || null,
        currentLocationId: challan.toLocationId || null,
        finYear: challan.finYear || src.finYear || '',
        qtyNum: qty,
        qty: String(qty),
        status: BARCODE_STATUS.IN_STOCK,
        sourceBarcodeId: String(src._id),
        storeChallanId: String(challan._id),
        storeChallanNo: challan.dcNo || '',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      /* A DETERMINISTIC _id, not an upsert. An upsert without a unique index is
         still two inserts when two requests race - neither sees the other's
         document. Deriving the id from (challan, source row) makes the pair
         the primary key: the second insert is a duplicate-key error, which is
         exactly the "already landed" answer we need, atomically. */
      const rowId = new Types.ObjectId(
        createHash('md5').update(String(challan._id) + '|' + String(src._id)).digest('hex').slice(0, 24)
      );

      try {
        await BarcodeLabel.collection.insertOne({ _id: rowId, ...doc });
      } catch (err) {
        if (err && err.code === 11000) continue; /* the other request landed it */
        throw err;
      }

      const newId = rowId;
      created.push({ _id: newId, barcodeNo: doc.barcodeNo, qty });

      ledger.push({
        ...movementBase({
          businessId: destBusinessId,
          finYear: doc.finYear,
          user,
          refModel: 'storeDeliveryChallan',
          refId: challan._id,
          refNo: challan.dcNo,
          reason: 'Inter store challan received',
        }),
        type: MOVEMENT_TYPES.TRANSFER_IN,
        barcodeId: newId,
        barcodeNo: doc.barcodeNo || doc.barcodeGenerated || '',
        itemCode: doc.itemCode || '',
        itemName: doc.printDescription || doc.supplierDescription || '',
        uom: doc.uom || doc.uomType || '',
        batchType: doc.batchType || '',
        qty,
        fromLocationId: challan.locationId || null,
        toLocationId: challan.toLocationId || null,
        statusAfter: BARCODE_STATUS.IN_STOCK,
      });
    }
  }

  if (ledger.length) await StockMovement.insertMany(ledger, { ordered: true });
  return created;
}

/* --------------------------------------------------------------- return -- */
/* Goods going BACK from the buying store to the store that invoiced them.

   Two ends have to move, both by quantity:
     out of the buyer's rows this module created for the challan
     back into the seller's stock, on a matching barcode row

   The buyer's rows are deducted first. If the seller's stock cannot be
   credited (no matching row and the clone fails), everything deducted in this
   call is added straight back, so a failed return never silently destroys
   stock. */
export async function returnStoreStock({ invoice, lines, user = null, returnDoc = null }) {
  const wanted = [];
  for (const line of (lines || [])) {
    const barcode = String(line.barcodeNo || '').trim();
    const qty = r2(line.qty);
    if (barcode && qty > 0) wanted.push({ line, barcode, qty });
  }
  if (!wanted.length) return [];

  /* A movement belongs to the document that caused it - the Sales Return. The
     invoice id used to be stamped on `storeSalesReturn` rows, so the ledger
     showed returns filed against the invoice and the return document itself
     had no movements at all. */
  const refId = (returnDoc && returnDoc._id) || invoice._id;
  const refNo = (returnDoc && returnDoc.returnNo) || invoice.invoiceNo || '';

  const challanIds = ((returnDoc?.deliveryChallanIds?.length ? returnDoc.deliveryChallanIds : invoice.deliveryChallanIds) || []).map(String).filter(Boolean);
  const deducted = [];
  const ledger = [];

  /* the goods being returned sit in the BUYING STORE's branch, which is not
     necessarily the branch that raised the invoice */
  const buyerBusinessId = (await businessOfLocation(invoice.toLocationId))
    || String(invoice.businessId || '');

  const compensate = async () => {
    for (const undo of deducted) {
      await BarcodeLabel.collection.updateOne(
        { _id: undo._id },
        { $inc: { qtyNum: undo.qty }, $set: { status: BARCODE_STATUS.IN_STOCK, updatedAt: new Date() } }
      );
    }
  };

  try {
    for (const { line, barcode, qty } of wanted) {
      let left = qty;

      const buyerRows = await BarcodeLabel.find({
        $and: [
          { $or: [{ barcodeNo: codeMatch(barcode) }, { barcodeGenerated: codeMatch(barcode) }] },
          { status: BARCODE_STATUS.IN_STOCK },
          { storeChallanId: { $in: challanIds } },
          at('businessId', buyerBusinessId),
          at('locationId', invoice.toLocationId),
        ],
      }).sort({ createdAt: 1 }).lean();
      const locked = otherReservation(buyerRows);
      if (locked) throw barcodeLocked(locked);

      const held = r2(buyerRows.reduce((a, r) => a + num(r.qtyNum), 0));
      if (held < qty) {
        throw new StoreStockError(
          'Only ' + held + ' of barcode ' + barcode + ' is still in stock at the buying store - '
          + 'the return asks for ' + qty + '.'
        );
      }

      let sourceRow = null;

      for (const row of buyerRows) {
        if (left <= 0) break;
        const take = r2(Math.min(left, num(row.qtyNum)));
        if (take <= 0) continue;

        const res = await BarcodeLabel.collection.updateOne(
          { _id: new Types.ObjectId(String(row._id)), ...unreservedStock, status: BARCODE_STATUS.IN_STOCK, qtyNum: { $gte: take } },
          { $inc: { qtyNum: -take }, $set: { updatedAt: new Date() } }
        );
        if (!res.modifiedCount) {
          throw new StoreStockError(
            'Barcode ' + barcode + ' was changed by someone else. Reload and try again.'
          );
        }
        deducted.push({ _id: new Types.ObjectId(String(row._id)), qty: take });
        if (r2(num(row.qtyNum) - take) <= 0) {
          await BarcodeLabel.collection.updateOne(
            { _id: new Types.ObjectId(String(row._id)) },
            { $set: { status: BARCODE_STATUS.VOID } }
          );
        }

        sourceRow = sourceRow || row;

        ledger.push({
          ...movementBase({
            businessId: buyerBusinessId,
            finYear: invoice.finYear,
            user,
            refModel: 'storeSalesReturn',
            refId,
            refNo,
            reason: 'Inter store sales return - returned by the buying store',
          }),
          type: MOVEMENT_TYPES.TRANSFER_RETURN_OUT,
          barcodeId: row._id,
          barcodeNo: row.barcodeNo || row.barcodeGenerated || '',
          itemCode: row.itemCode || '',
          itemName: row.printDescription || row.supplierDescription || '',
          uom: row.uom || row.uomType || '',
          qty: -take,
          fromLocationId: invoice.toLocationId || null,
          toLocationId: invoice.locationId || null,
          statusAfter: BARCODE_STATUS.IN_STOCK,
        });

        left = r2(left - take);
      }

      /* ---- back into the selling store ---- */
      const sellerRow = await BarcodeLabel.findOne({
        $and: [
          { $or: [{ barcodeNo: codeMatch(barcode) }, { barcodeGenerated: codeMatch(barcode) }] },
          { status: { $in: [BARCODE_STATUS.IN_STOCK, BARCODE_STATUS.IN_TRANSIT, BARCODE_STATUS.HISTORY] } },
          at('businessId', invoice.businessId),
          at('locationId', invoice.locationId),
        ],
      }).sort({ createdAt: 1 }).lean();

      if (sellerRow) {
        await BarcodeLabel.collection.updateOne(
          { _id: new Types.ObjectId(String(sellerRow._id)) },
          {
            $inc: { qtyNum: r2(qty) },
            $set: { status: BARCODE_STATUS.IN_STOCK, updatedAt: new Date() },
          }
        );
        ledger.push({
          ...movementBase({
            businessId: invoice.businessId,
            finYear: invoice.finYear,
            user,
            refModel: 'storeSalesReturn',
            refId,
            refNo,
            reason: 'Inter store sales return - back into the selling store',
          }),
          type: MOVEMENT_TYPES.TRANSFER_RETURN_IN,
          barcodeId: sellerRow._id,
          barcodeNo: sellerRow.barcodeNo || sellerRow.barcodeGenerated || '',
          itemCode: sellerRow.itemCode || '',
          itemName: sellerRow.printDescription || sellerRow.supplierDescription || '',
          uom: sellerRow.uom || sellerRow.uomType || '',
          qty: r2(qty),
          fromLocationId: invoice.toLocationId || null,
          toLocationId: invoice.locationId || null,
          statusAfter: BARCODE_STATUS.IN_STOCK,
        });
      } else if (sourceRow) {
        /* the selling store no longer holds a row for this barcode at all -
           recreate one from the row that came back */
        const doc = {
          ...rowForStore(sourceRow),
          businessId: String(invoice.businessId || ''),
          locationId: String(invoice.locationId || ''),
          currentBusinessId: invoice.businessId || null,
          currentLocationId: invoice.locationId || null,
          finYear: invoice.finYear || '',
          qtyNum: r2(qty),
          qty: String(r2(qty)),
          status: BARCODE_STATUS.IN_STOCK,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        const res = await BarcodeLabel.collection.insertOne(doc);
        ledger.push({
          ...movementBase({
            businessId: invoice.businessId,
            finYear: invoice.finYear,
            user,
            refModel: 'storeSalesReturn',
            refId,
            refNo,
            reason: 'Inter store sales return - recreated at the selling store',
          }),
          type: MOVEMENT_TYPES.TRANSFER_RETURN_IN,
          barcodeId: res.insertedId,
          barcodeNo: doc.barcodeNo || doc.barcodeGenerated || '',
          itemCode: doc.itemCode || '',
          itemName: doc.printDescription || doc.supplierDescription || '',
          uom: doc.uom || doc.uomType || '',
          qty: r2(qty),
          fromLocationId: invoice.toLocationId || null,
          toLocationId: invoice.locationId || null,
          statusAfter: BARCODE_STATUS.IN_STOCK,
        });
      }
    }
  } catch (err) {
    await compensate();
    throw err;
  }

  if (ledger.length) await StockMovement.insertMany(ledger, { ordered: true });
  return ledger;
}

/* An invoice transfer records the exact two stock rows so reversal cannot
   consume another receipt of the same printed barcode. */
export async function availableStoreInvoiceStock(challan, line, session = null, requireReserved = false) {
  const filter = challanSourceFilter({ businessId: challan.businessId, locationId: challan.locationId, stockPoint: String(challan.stockPointId || '') });
  const key = barcodeKey(line.barcodeNo).toUpperCase();
  const identity = requireReserved ? { 'dcReservation.dcId': challan._id, 'dcReservation.barcodeKey': key }
    : { $or: [{ barcodeNo: line.barcodeNo }, { barcodeGenerated: line.barcodeNo }, { 'dcReservation.dcId': challan._id, 'dcReservation.barcodeKey': key }] };
  const rows = await BarcodeLabel.find({ ...filter, ...identity, status: BARCODE_STATUS.IN_STOCK, qtyNum: { $gt: 0 } })
    .sort({ createdAt: 1, _id: 1 }).session(session).lean();
  const blocked = await blockedInterStoreStock(rows, session);
  const owned = rows.filter(row => String(row.dcReservation?.dcId || '') === String(challan._id)
    && row.dcReservation.barcodeKey === key
    && row.dcReservation.qty > 0 && !blocked.has(String(row._id)));
  if (requireReserved || owned.length) return owned;
  return rows.filter(row => !row.dcReservation?.dcId && !blocked.has(String(row._id)));
}

export async function postStoreInvoiceLine({ invoice, challan, line, session, user, priceStock }) {
  requireReservationTransaction(session);
  const rows = await availableStoreInvoiceStock(challan, line, session, true);
  let pending = r2(line.qty);
  const moves = [];
  for (const row of rows) {
    const qty = Math.min(pending, row.qtyNum, row.dcReservation.qty);
    const price = priceStock ? await priceStock(row) : null;
    const balance = Number((row.qtyNum - qty).toFixed(6));
    const status = balance ? BARCODE_STATUS.IN_STOCK : BARCODE_STATUS.HISTORY;
    const result = await BarcodeLabel.collection.updateOne(
      { _id: row._id, qtyNum: row.qtyNum, status: BARCODE_STATUS.IN_STOCK,
        'dcReservation.dcId': challan._id, 'dcReservation.qty': row.dcReservation.qty },
      { $set: { qtyNum: balance, qty: String(balance), status, updatedAt: new Date(),
        'dcReservation.qty': r2(row.dcReservation.qty - qty) } }, { session }
    );
    if (!result.modifiedCount) throw new StoreStockError('Source stock changed. Reload the invoice.');
    const destinationId = new Types.ObjectId();
    const destBusiness = invoice.toBusinessId;
    const receivedRate = price?.transferRate ?? null;
    await BarcodeLabel.collection.insertOne({
      ...rowForStore(row), _id: destinationId, businessId: String(destBusiness), locationId: String(challan.toLocationId),
      ...(receivedRate === null ? {} : { finalNet: receivedRate, purRate: receivedRate, hsrPurPrice: receivedRate, disc: 0 }),
      currentBusinessId: null, currentLocationId: null, currentStockPointId: null,
      qtyNum: qty, qty: String(qty), status: BARCODE_STATUS.IN_TRANSIT,
      storeReceiptState: 'pending', storeDestinationLocationId: String(challan.toLocationId),
      sourceBarcodeId: String(row._id), storeChallanId: String(challan._id), storeInvoiceId: String(invoice._id),
      createdAt: new Date(), updatedAt: new Date(),
    }, { session });
    const move = { barcodeId: row._id, destinationId, qty, sourcePoint: challan.stockPointId, destinationPoint: challan.toStockPointId };
    await recordInvoiceMove(invoice, line, { ...move, sourceStatus: status }, user, session, false, null, 'dispatch');
    moves.push(price ? { ...move, price } : move);
    pending = r2(pending - qty);
    if (!pending) break;
  }
  if (pending) throw new StoreStockError('Insufficient reserved stock for ' + line.barcodeNo + ' on ' + challan.dcNo + '.');
  await consumeChallanReservation({ challan, line, moves, invoice, user, session });
  return moves;
}

async function recordInvoiceMove(invoice, line, move, user, session, reverse, returnDoc = null, stage = 'both') {
  const base = {
    ...movementBase({ finYear: returnDoc?.finYear || invoice.finYear, user,
      refModel: returnDoc?.dcNo ? 'storeDeliveryChallan' : returnDoc ? 'storeSalesReturn' : 'storeSalesInvoice',
      refId: returnDoc?._id || invoice._id, refNo: returnDoc?.dcNo || returnDoc?.returnNo || invoice.invoiceNo,
      reason: (returnDoc ? 'Return for ' : reverse ? 'Reversal of ' : 'Transfer for ') + line.dcNo }),
    barcodeNo: line.barcodeNo, itemCode: line.itemCode, itemName: line.itemName, uom: line.uom,
    fromLocationId: reverse ? invoice.toLocationId : invoice.locationId,
    toLocationId: reverse ? invoice.locationId : invoice.toLocationId,
  };
  const entries = [
    { ...base, type: returnDoc ? MOVEMENT_TYPES.TRANSFER_RETURN_OUT : MOVEMENT_TYPES.TRANSFER_OUT, qty: -move.qty,
      businessId: reverse ? invoice.toBusinessId : invoice.businessId, barcodeId: reverse ? move.destinationId : move.barcodeId },
    { ...base, type: returnDoc ? MOVEMENT_TYPES.TRANSFER_RETURN_IN : MOVEMENT_TYPES.TRANSFER_IN, qty: move.qty,
      businessId: reverse ? invoice.businessId : invoice.toBusinessId, barcodeId: reverse ? move.barcodeId : move.destinationId },
  ];
  const movements = stage === 'dispatch' ? [{ ...entries[0], statusBefore: BARCODE_STATUS.IN_STOCK, statusAfter: move.sourceStatus }]
    : stage === 'receive' ? [{ ...entries[1], statusBefore: BARCODE_STATUS.IN_TRANSIT, statusAfter: BARCODE_STATUS.IN_STOCK }]
      : stage === 'restore' ? [{ ...entries[1], type: MOVEMENT_TYPES.TRANSFER_RETURN_IN, statusAfter: BARCODE_STATUS.IN_STOCK }]
        : entries;
  await StockMovement.insertMany(movements, { session, ordered: true });
}

// Use the allocation IDs captured at dispatch. Older invoice-stage rows were
// already credited and remain for dry-run reconciliation.
export async function settleStoreReceipt({ invoice, challan, session, user, returning = false }) {
  if (!invoice.stockReceiptDeferred) return;
  if (!session) throw new StoreStockError('Interstore receiving requires a database transaction.');
  for (const line of invoice.items || []) {
    if (String(line.challanId) !== String(challan._id)) continue;
    for (const move of line.stockMoves || []) {
      const key = {
        _id: new Types.ObjectId(String(move.destinationId)), storeInvoiceId: String(invoice._id),
        storeChallanId: String(challan._id),
      };
      const next = returning ? 'returning' : 'accepted';
      const change = await BarcodeLabel.collection.updateOne({
        ...key, storeReceiptState: 'pending', status: BARCODE_STATUS.IN_TRANSIT, qtyNum: move.qty,
      }, { $set: returning ? {
        storeReceiptState: next, status: BARCODE_STATUS.RETURN_IN_TRANSIT, updatedAt: new Date(),
      } : {
        storeReceiptState: next, status: BARCODE_STATUS.IN_STOCK, updatedAt: new Date(),
        businessId: String(invoice.toBusinessId), locationId: String(challan.toLocationId),
        currentBusinessId: new Types.ObjectId(String(invoice.toBusinessId)), currentLocationId: challan.toLocationId,
        currentStockPointId: move.destinationPoint || challan.toStockPointId || null,
      } }, { session });
      if (!change.modifiedCount) {
        const already = await BarcodeLabel.collection.findOne({ ...key, storeReceiptState: next }, { session, projection: { _id: 1 } });
        if (already) continue;
        throw new StoreStockError('The pending barcode allocation changed: ' + line.barcodeNo);
      }
      if (!returning) await recordInvoiceMove(invoice, line, move, user, session, false, null, 'receive');
      else await StockMovement.create([{
        ...movementBase({ businessId: invoice.toBusinessId, finYear: invoice.finYear, user, refModel: 'storeDeliveryChallan',
          refId: challan._id, refNo: challan.dcNo, reason: 'Pending interstore stock returned to sender' }),
        barcodeId: key._id, barcodeNo: line.barcodeNo, type: 'INTERSTORE_RETURN_IN_TRANSIT', qty: 0,
        fromLocationId: challan.toLocationId, toLocationId: challan.locationId,
        statusBefore: BARCODE_STATUS.IN_TRANSIT, statusAfter: BARCODE_STATUS.RETURN_IN_TRANSIT,
      }], { session });
    }
  }
}

export async function reverseStoreInvoiceLine(invoice, line, session, user, returnDoc = null, confirmation = null) {
  const moves = line.stockMoves || [];
  if (!moves.length) throw new StoreStockError('The return line has no invoice stock allocation.');
  let remaining = returnDoc ? r2(line.qty) : 0;
  for (const allocation of moves) {
    const qty = returnDoc ? Math.min(remaining, r2(allocation.qty)) : allocation.qty;
    if (returnDoc && qty <= 0) break;
    const move = returnDoc ? { ...allocation, qty } : allocation;
    const remainingQty = { $round: [{ $subtract: ['$qtyNum', move.qty] }, 2] };
    const waiting = invoice.stockReceiptDeferred && !returnDoc;
    const destFilter = {
      _id: new Types.ObjectId(String(move.destinationId)),
      ...unreservedStock,
      storeInvoiceId: String(invoice._id),
      ...(waiting ? { storeReceiptState: confirmation ? 'returning' : 'pending' } : { currentLocationId: invoice.toLocationId }),
      qtyNum: returnDoc ? { $gte: move.qty } : move.qty,
      status: waiting
        ? confirmation ? BARCODE_STATUS.RETURN_IN_TRANSIT : BARCODE_STATUS.IN_TRANSIT
        : BARCODE_STATUS.IN_STOCK,
    };
    if (!waiting && move.destinationPoint) destFilter.currentStockPointId = move.destinationPoint;
    const dest = await BarcodeLabel.collection.updateOne(
      destFilter,
      [{ $set: {
        qtyNum: remainingQty, qty: { $toString: remainingQty }, updatedAt: '$$NOW',
        status: { $cond: [{ $gt: [remainingQty, 0] }, BARCODE_STATUS.IN_STOCK, BARCODE_STATUS.HISTORY] },
        ...(waiting ? { storeReceiptState: confirmation ? 'returned' : 'cancelled' } : {}),
      } }],
      { session },
    );
    if (!dest.modifiedCount) {
      if (waiting && !confirmation && await BarcodeLabel.collection.findOne({
        _id: destFilter._id, storeInvoiceId: destFilter.storeInvoiceId, storeReceiptState: 'returned',
      }, { session, projection: { _id: 1 } })) continue;
      throw new StoreStockError('Destination stock is unavailable for reversal: ' + line.barcodeNo);
    }
    const restoredQty = { $round: [{ $add: ['$qtyNum', move.qty] }, 2] };
    const src = await BarcodeLabel.collection.updateOne({
      _id: new Types.ObjectId(String(move.barcodeId)), status: { $in: [BARCODE_STATUS.IN_STOCK, BARCODE_STATUS.HISTORY] },
      ...challanSourceFilter({ businessId: invoice.businessId, locationId: invoice.locationId, stockPoint: String(move.sourcePoint || '') }),
    }, [{ $set: { qtyNum: restoredQty, qty: { $toString: restoredQty }, status: BARCODE_STATUS.IN_STOCK, updatedAt: '$$NOW' } }], { session });
    if (!src.modifiedCount) throw new StoreStockError('Original source row is unavailable for reversal.');
    await recordInvoiceMove(invoice, line, move, user, session, true, confirmation || returnDoc, waiting ? 'restore' : 'both');
    if (returnDoc) {
      remaining = r2(remaining - qty);
      if (remaining <= 0) break;
    }
  }
  if (returnDoc && remaining > 0) {
    throw new StoreStockError('Insufficient allocated stock on invoice line for ' + line.barcodeNo);
  }
}

// A Purchase Return DC carries the reserved stock in transit. The branch's
// stock is reduced at dispatch and only acceptance credits the destination.
export async function dispatchBarcodePurchaseReturn(dc, session, user) {
  if (!session) throw new StoreStockError('Return dispatch requires a database transaction.');
  for (const line of dc.items) {
    for (const move of line.returnStockMoves) {
      const after = { $round: [{ $subtract: ['$qtyNum', move.qty] }, 2] };
      const changed = await BarcodeLabel.collection.updateOne({
        _id: new Types.ObjectId(move.stockId), ...unreservedStock, status: BARCODE_STATUS.IN_STOCK, qtyNum: { $gte: move.qty },
        storeChallanId: String(line.originalDcId || dc.sourceDeliveryChallanId),
        ...challanSourceFilter({ businessId: dc.businessId, locationId: dc.locationId, stockPoint: String(dc.stockPointId) }),
      }, [{ $set: {
        qtyNum: after, qty: { $toString: after }, updatedAt: '$$NOW',
        status: { $cond: [{ $gt: [after, 0] }, BARCODE_STATUS.IN_STOCK, BARCODE_STATUS.HISTORY] },
      } }], { session });
      if (!changed.modifiedCount) throw new StoreStockError('Returnable stock changed for ' + line.barcodeNo + '. Reload and try again.');
      await writeBarcodeReturnMovement(dc, line, {
        user, session, businessId: dc.businessId, barcodeId: move.stockId, qty: -move.qty,
        from: dc.locationId, to: dc.toLocationId, type: MOVEMENT_TYPES.TRANSFER_RETURN_OUT,
        before: BARCODE_STATUS.IN_STOCK, after: BARCODE_STATUS.RETURN_IN_TRANSIT,
      });
    }
  }
}

export async function settleBarcodePurchaseReturn(dc, session, user, rejected = false) {
  if (!session) throw new StoreStockError('Return receipt requires a database transaction.');
  const businessId = rejected ? dc.businessId : dc.toBusinessId;
  const locationId = rejected ? dc.locationId : dc.toLocationId;
  const point = rejected ? dc.stockPointId : dc.toStockPointId;
  const items = [];
  for (const line of dc.items) {
    const moves = [];
    for (const move of line.returnStockMoves) {
      const stockId = new Types.ObjectId(rejected ? move.stockId : move.originStockId);
      const original = await BarcodeLabel.findById(stockId).session(session).lean();
      if (!original) throw new StoreStockError('Original stock for ' + line.barcodeNo + ' was not found.');
      const newQty = { $round: [{ $add: [{ $ifNull: ['$qtyNum', 0] }, move.qty] }, 2] };
      const changed = await BarcodeLabel.collection.updateOne({
        _id: stockId, status: { $in: [BARCODE_STATUS.IN_STOCK, BARCODE_STATUS.HISTORY] },
        ...challanSourceFilter({ businessId, locationId, stockPoint: String(point) }),
        ...(!rejected ? { $or: [{ currentStockPointId: point }, { currentStockPointId: null, qtyNum: { $lte: 0 } }] } : {}),
      }, [{ $set: {
        qtyNum: newQty, qty: { $toString: newQty }, updatedAt: '$$NOW',
        status: BARCODE_STATUS.IN_STOCK, currentStockPointId: point,
      } }], { session });
      const barcodeId = changed.modifiedCount ? stockId : new Types.ObjectId();
      if (!changed.modifiedCount) {
        await BarcodeLabel.collection.insertOne({
          ...rowForStore(original), _id: barcodeId,
          businessId: String(businessId), locationId: String(locationId),
          currentBusinessId: new Types.ObjectId(String(businessId)), currentLocationId: locationId, currentStockPointId: point,
          sourceBarcodeId: rejected ? original.sourceBarcodeId : String(stockId),
          ...(rejected ? {
            storeChallanId: original.storeChallanId, storeChallanNo: original.storeChallanNo,
            storeInvoiceId: original.storeInvoiceId, storeReceiptState: original.storeReceiptState,
            storeReturnRestoredFromId: original.storeReturnRestoredFromId || String(stockId),
          } : {}),
          qtyNum: move.qty, qty: String(move.qty), status: BARCODE_STATUS.IN_STOCK,
          createdAt: new Date(), updatedAt: new Date(),
        }, { session });
      }
      await writeBarcodeReturnMovement(dc, line, {
        user, session, businessId, barcodeId, qty: move.qty,
        from: rejected ? dc.toLocationId : dc.locationId, to: locationId,
        type: rejected ? MOVEMENT_TYPES.TRANSFER_IN : MOVEMENT_TYPES.TRANSFER_RETURN_IN,
        reason: rejected ? dc.rejectionReason : line.returnReason,
        before: BARCODE_STATUS.RETURN_IN_TRANSIT, after: BARCODE_STATUS.IN_STOCK,
      });
      moves.push({ ...move, ...(!rejected ? { receivedBarcodeId: String(barcodeId) } : {}) });
    }
    items.push({ ...line, returnStockMoves: moves });
  }
  return items;
}

async function writeBarcodeReturnMovement(dc, line, { user, session, businessId, barcodeId, qty, from, to, type, before, after, reason }) {
  await StockMovement.create([{
    ...movementBase({
      businessId, user, finYear: dc.finYear, refModel: 'storeDeliveryChallan',
      refId: dc._id, refNo: dc.dcNo, reason: reason || line.returnReason,
    }),
    barcodeId, barcodeNo: line.barcodeNo, itemCode: line.itemCode, itemName: line.itemName, uom: line.uom,
    qty, type, fromLocationId: from, toLocationId: to, statusBefore: before, statusAfter: after,
    notes: line.remarks,
  }], { session });
}

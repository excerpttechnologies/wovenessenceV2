import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import StockMovement, { MOVEMENT_TYPES } from '@/models/StockMovement';
import {
  barcodeSpellings, barcodeKey, sameBarcode, unitAnswersTo, serialNoOfUnit,
} from '@/lib/barcodeValue';
import { getImageConfig, getImageUrl } from '@/lib/imageUrl';
import { blockedInterStoreStock, stockLocation, PENDING_DC_MESSAGE, PENDING_DC_STOCK } from '@/lib/interStoreStockAvailability';
import { barcodeLocked, otherReservation, unreservedStock } from '@/lib/deliveryChallanReservations';

/* ==========================================================================
   THE INVENTORY ENGINE.

   Every change to where stock is, or whose it is, goes through this module.
   GRC, POS, stock transfer, receiving, returns, e-commerce and adjustments
   all call the same functions, so there is ONE definition of what each event
   does to a unit - which is the whole point of the exercise. A module that
   updates barcodeLabel.status directly is a bug.

   Two invariants hold every transition together:

   1. EVERY state change is guarded.
      A unit is moved with updateOne({ _id, status: <the status we read> }),
      never with a bare save. If another request changed it in between, the
      update matches nothing and the caller is told - so a barcode cannot be
      sold twice, despatched twice, or received twice, no matter how the two
      requests interleave. This is the protection that actually matters; the
      pair lock in lib/locks.js only turns a lost race into a clearer message.

   2. EVERY state change writes its history.
      The barcode row carries current state; models/StockMovement.js carries
      how it got there. They are written in one transaction, so the ledger can
      never disagree with the stock.

   Errors are typed (InventoryError.code) so the API layer can map them to a
   status code and the screens can show the operator something specific -
   "already sold at INV/26/0142" rather than "save failed".
   ========================================================================== */

export { BARCODE_STATUS, MOVEMENT_TYPES };

export class InventoryError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'InventoryError';
    this.code = code;
    this.status = extra.status || 409;
    Object.assign(this, extra);
  }
}

/* The scan failures an operator can actually hit, each with the message they
   should see. Kept in one table so POS and Stock Transfer word them the same. */
export const SCAN_ERRORS = {
  NOT_FOUND: 'BARCODE_NOT_FOUND',
  WRONG_BUSINESS: 'BARCODE_WRONG_BUSINESS',
  WRONG_LOCATION: 'BARCODE_WRONG_LOCATION',
  ALREADY_SOLD: 'BARCODE_ALREADY_SOLD',
  IN_TRANSIT: 'BARCODE_IN_TRANSIT',
  RETURN_IN_TRANSIT: 'BARCODE_RETURN_IN_TRANSIT',
  VOID: 'BARCODE_VOID',
  DUPLICATE: 'BARCODE_DUPLICATE_SCAN',
  NOT_ON_INVOICE: 'BARCODE_NOT_ON_INVOICE',
  ALREADY_RETURNED: 'BARCODE_ALREADY_RETURNED',
  NOT_FOR_THIS_LOCATION: 'BARCODE_NOT_FOR_THIS_LOCATION',
};

/* ======================================================== transactions ==== */

/* Runs fn inside a MongoDB transaction.

   The database is a replica set (Atlas), so multi-document transactions are
   available and every movement uses one: a transfer that updates 40 barcode
   rows and writes 40 ledger rows either lands completely or not at all.

   A single-node mongod cannot do this and reports IllegalOperation /
   "Transaction numbers are only allowed on a replica set". Rather than fail
   the write, fall back to running without a session - the guarded updates
   still prevent double-commits, only the all-or-nothing guarantee is lost.
   That keeps a developer on a local standalone able to work. */
export async function withTransaction(fn) {
  let session;
  try {
    session = await mongoose.startSession();
  } catch {
    return fn(null);
  }

  try {
    let out;
    await session.withTransaction(async () => { out = await fn(session); });
    return out;
  } catch (err) {
    if (isNoTransactionSupport(err)) return fn(null);
    throw err;
  } finally {
    session.endSession().catch(() => {});
  }
}

function isNoTransactionSupport(err) {
  const text = String(err?.message || '');
  return err?.code === 20 ||
    /Transaction numbers are only allowed/i.test(text) ||
    /replica set|mongos/i.test(text) && /transaction/i.test(text);
}

/* ============================================================= scanning === */

/* The one filter a scanned or typed code is looked up by.

   A unit answers to its own number ("9A1135"), its composed value - which a
   label printed today encodes compactly ("G1318*05178*1*1") while the row
   stores it spaced ("G1318 * 05178 * 1 * 1") - and its old vendor number.
   Every spelling is listed for an exact, indexed $in; never a regex. */
export function barcodeFilter(codes) {
  const spellings = (Array.isArray(codes) ? codes : [codes]).flatMap((c) => barcodeSpellings(c));
  const list = [...new Set(spellings.flatMap((s) => [s, s.toUpperCase(), s.toLowerCase()]))];
  return {
    $or: [
      { barcodeNo: { $in: list } },
      { barcodeGenerated: { $in: list } },
      { oldBarcode: { $in: list } },
    ],
  };
}

/* How closely a unit answers to a code: 0 its own number, 1 its composed
   value, 2 its old barcode, 3 not at all. */
function matchRank(unit, code) {
  const rank = [unit?.barcodeNo, unit?.barcodeGenerated, unit?.oldBarcode].findIndex((v) => sameBarcode(v, code));
  return rank === -1 ? 3 : rank;
}

/* Of some units, the one a code means (the closest match - see matchRank),
   or null. For mapping a document's typed text back to the unit loaded for it. */
export function unitFor(units, code) {
  let best = null;
  (units || []).forEach((u) => {
    const rank = matchRank(u, code);
    if (rank < 3 && (!best || rank < matchRank(best, code))) best = u;
  });
  return best;
}

/* Resolves a scanned code to a unit and checks it may be used for `intent`.

   Returns the barcode row. Throws InventoryError with a specific code and a
   message written for the person holding the scanner.

   `intent` is one of:
     SELL            - billing at the till
     TRANSFER        - adding to an outbound stock transfer
     RECEIVE         - accepting an inbound transfer at the destination
     RETURN_TO_SOURCE- destination sending stock back
     RECEIVE_RETURN  - source taking a return back into stock
     POS_RETURN      - customer returning a sold unit
     LOOKUP          - read-only, no state requirement                     */
export async function scanBarcode({
  code, businessId, locationId, intent = 'LOOKUP',
  invoiceId = null, transferId = null, alreadyScanned = [], session = null,
  allowInvoiceReturn = false,
} = {}) {
  const text = String(code || '').trim();
  if (!text) throw new InventoryError(SCAN_ERRORS.NOT_FOUND, 'Scan or enter a barcode.', { status: 400 });

  /* The scan must not be slowed by a regex - every field here is indexed and
     matched exactly, which is what makes the till feel instant.

     oldBarcode is included because most of the stock in this database came in
     from a supplier dump carrying the vendor's own printed number and no
     generated one. That number is what is physically on the goods, so it is
     what the scanner will read.

     Any spelling of the code is accepted - see barcodeFilter. When several
     rows answer, the one whose own number it is comes first, then the one
     whose composed value it is, then the one whose old barcode it is; the
     usable-pick below still decides among them. */
  const q = BarcodeLabel.find({
    ...barcodeFilter([text]),
    ...(businessId ? { businessId: String(businessId) } : {}),
  }).limit(50);
  if (session) q.session(session);
  let matches = (await q.lean()).sort((a, b) => matchRank(a, text) - matchRank(b, text));
  if (['SELL', 'TRANSFER', 'LOOKUP', 'RETURN_TO_SOURCE'].includes(intent)) {
    const locked = otherReservation(matches.filter(row => !locationId || stockLocation(row) === String(locationId)));
    if (locked) throw barcodeLocked(locked);
  }
  if (['SELL', 'TRANSFER', 'LOOKUP', 'RECEIVE', 'RECEIVE_RETURN'].includes(intent)) {
    const blocked = await blockedInterStoreStock(matches, session);
    const atLocation = (row) => !locationId || stockLocation(row) === String(locationId);
    if (matches.some(row => blocked.has(String(row._id)) && atLocation(row))
      && !matches.some(row => !blocked.has(String(row._id)) && row.status === BARCODE_STATUS.IN_STOCK && atLocation(row) && inHandQty(row) > 0)) {
      throw new InventoryError(PENDING_DC_STOCK, PENDING_DC_MESSAGE, { status: 409 });
    }
    matches = matches.filter(row => !blocked.has(String(row._id)));
  }

  /* ONE NUMBER, SEVERAL ROWS.

     Barcode numbers issued before the atomic counter existed are not all
     unique - the browser held its own running number, so two operators
     generating at once produced overlapping labels. Those duplicates are on
     physical goods and cannot be recalled.

     Taking the first match would mean only ONE of, say, ten pieces sharing a
     number could ever be sold, and the other nine would be stuck in stock
     forever. So when a number is ambiguous, the unit that can actually be
     used for this intent is chosen: each scan consumes the next available
     one. Piece-level traceability is degraded for those labels - that is
     inherent to a duplicated label, not something this code can recover -
     but the stock figures stay correct. */
  const unit = matches.length > 1
    ? pickUsable(matches, { intent, locationId, invoiceId, transferId, allowInvoiceReturn })
    : matches[0];

  if (!unit) {
    /* Distinguish "no such barcode" from "that barcode belongs to another
       business" - the second is a real situation when one operator has the
       wrong branch selected, and the generic message sends them hunting. */
    const elsewhere = businessId
      ? await BarcodeLabel.find(barcodeFilter([text]))
        .select('businessId status qtyNum qty currentLocationId locationId').limit(20).lean()
      : [];
    if (elsewhere.length) {
      /* NAME THE BUSINESS. "A different business" leaves the operator to guess
         which of several branches to switch to; naming it turns the refusal
         into an instruction.

         Several rows can answer one number - legacy labels are not unique, see
         the note above - so every distinct owner is listed rather than
         whichever row happened to come back first.

         The lookup is only ever reached on this failure, never on a good scan,
         so it costs the till nothing. If it fails the refusal still stands
         with the old wording: knowing the name is a help, not a condition. */
      let owners = '';
      try {
        const { default: Business } = await import('@/models/Business');
        const ids = [...new Set(elsewhere.map((row) => String(row.businessId)).filter(Boolean))];
        const rows = await Business.find({ _id: { $in: ids } })
          .select('name businessPrintName').lean();
        owners = rows
          .map((b) => b.name || b.businessPrintName)
          .filter(Boolean)
          .join(', ');
      } catch {
        owners = '';
      }

      /* HOW MUCH OF IT THE OTHER STORE HOLDS - in-stock quantity per
         business and location, so the counter can tell the customer where
         the piece actually is, not just that it is somewhere else. Only
         in-stock rows count: a sold or in-transit unit is not available
         anywhere. Best effort, like the name - a failure here drops the
         line, never the refusal. */
      let available = '';
      try {
        const { default: Business } = await import('@/models/Business');
        const { default: CompanyLocation } = await import('@/models/CompanyLocation');
        const held = new Map();
        elsewhere
          .filter((row) => row.status === BARCODE_STATUS.IN_STOCK)
          .forEach((row) => {
            const loc = String(row.currentLocationId || row.locationId || '');
            const key = String(row.businessId || '') + '|' + loc;
            held.set(key, (held.get(key) || 0) + (Number(row.qtyNum ?? row.qty) || 0));
          });
        if (held.size) {
          const keys = [...held.keys()].map((k) => k.split('|'));
          const valid = (ids) => [...new Set(ids.filter((id) => mongoose.isValidObjectId(id)))];
          const [bizRows, locRows] = await Promise.all([
            Business.find({ _id: { $in: valid(keys.map(([b]) => b)) } }).select('name businessPrintName').lean(),
            CompanyLocation.find({ _id: { $in: valid(keys.map(([, l]) => l)) } }).select('name').lean(),
          ]);
          const bizName = new Map(bizRows.map((b) => [String(b._id), b.name || b.businessPrintName || '']));
          const locName = new Map(locRows.map((l) => [String(l._id), l.name || '']));
          available = [...held.entries()]
            .map(([key, qty]) => {
              const [b, l] = key.split('|');
              const where = [bizName.get(b), locName.get(l)].filter(Boolean).join(' - ') || 'another store';
              return where + ': ' + (Math.round(qty * 100) / 100) + ' qty';
            })
            .join(', ');
        }
      } catch {
        available = '';
      }

      throw new InventoryError(SCAN_ERRORS.WRONG_BUSINESS,
        'Barcode ' + text + ' belongs to '
          + (owners || 'a different business')
          + '. Check the business selected at the top.'
          /* on its own line - the till shows the message with line breaks kept */
          + (available ? '\nAvailable at ' + available + '.' : '\nNot in stock at any store.'),
        { status: 404, barcodeNo: text, businessName: owners });
    }
    throw new InventoryError(SCAN_ERRORS.NOT_FOUND,
      'Barcode ' + text + ' is not in the system.', { status: 404, barcodeNo: text });
  }

  /* a repeat scan of a unique barcode within the same document is the single
     most common scanner mishap - a double trigger - and must never add twice */
  if (alreadyScanned.some((b) => sameBarcode(b, unit.barcodeNo || unit.barcodeGenerated))) {
    throw new InventoryError(SCAN_ERRORS.DUPLICATE,
      'Barcode ' + text + ' is already on this document.',
      { status: 409, barcodeNo: text, unit: shape(unit) });
  }

  if (intent !== 'LOOKUP') assertUsable(unit, { intent, locationId, invoiceId, transferId, allowInvoiceReturn });

  /* COMBINED STOCK FOR ONE BARCODE NUMBER.

     Splits and partial transfers leave several barcodeLabel rows answering
     to the same number (5.5 + 1.0 = 6.5 in stock). pickUsable chose ONE row
     for the sale itself - which is correct, sellUnits draws row by row -
     but the till must see the WHOLE of it, not just that row's share.
     `availableQty` is the sum of every usable sibling at this location;
     shape() carries it to the screen. Nothing here moves stock. */
  if (intent === 'SELL' || intent === 'LOOKUP') {
    const want = String(locationId || '');
    let avail = 0;
    for (const m of matches) {
      if (m.status !== BARCODE_STATUS.IN_STOCK) continue;
      if (businessId && String(m.businessId || '') !== String(businessId)) continue;
      const at = String(m.currentLocationId || m.locationId || '');
      if (want && at && at !== want) continue;
      avail += inHandQty(m);
    }
    if (avail > 0) unit.availableQty = r2q(avail);
  }

  return unit;
}

/* Of several rows sharing one barcode number, the one this scan can use.

   Falls back to the first row when none is usable, so the caller still gets a
   specific unit to report on - "already sold on INV/26/0142" is a better
   answer than "not found", and assertUsable will produce it. */
function posReturnScore(unit, invoiceId) {
  if (invoiceId && Array.isArray(unit?.sales) && unit.sales.some((e) => (
    String(e.invoiceId) === String(invoiceId)
    && (Number(e.qty) - (Number(e.returnedQty) || 0)) > 0.0005
  ))) return 4;
  if (unit?.status === BARCODE_STATUS.SOLD && invoiceId && String(unit.billingId || '') === String(invoiceId)) return 3;
  if (unit?.status === BARCODE_STATUS.SOLD) return 2;
  return unit?.status === BARCODE_STATUS.IN_STOCK ? 1 : 0;
}

function pickUsable(matches, ctx) {
  const ordered = ctx?.intent === 'POS_RETURN'
    ? [...matches].sort((a, b) => posReturnScore(b, ctx.invoiceId) - posReturnScore(a, ctx.invoiceId))
    : matches;
  for (const candidate of ordered) {
    try {
      assertUsable(candidate, ctx);
      return candidate;
    } catch {
      /* not this one - try the next row sharing the number */
    }
  }
  return ordered[0];
}

/* The state rules, one place, so POS and Stock Transfer cannot drift. */
function assertUsable(unit, { intent, locationId, invoiceId, transferId, allowInvoiceReturn = false }) {
  const no = unit.barcodeNo || unit.barcodeGenerated || '';
  const at = String(unit.currentLocationId || unit.locationId || '');
  const want = String(locationId || '');

  const sold = () => new InventoryError(SCAN_ERRORS.ALREADY_SOLD,
    'Barcode ' + no + ' was already sold' + (unit.billingNo ? ' on ' + unit.billingNo : '') + '.',
    { barcodeNo: no, unit: shape(unit) });
  const transit = () => new InventoryError(SCAN_ERRORS.IN_TRANSIT,
    'Barcode ' + no + ' is in transit' + (unit.transferNo ? ' on transfer ' + unit.transferNo : '') +
    ' and has not been received yet.', { barcodeNo: no, unit: shape(unit) });
  const returning = () => new InventoryError(SCAN_ERRORS.RETURN_IN_TRANSIT,
    'Barcode ' + no + ' is on its way back to the source location and cannot be used here.',
    { barcodeNo: no, unit: shape(unit) });
  const voided = () => new InventoryError(SCAN_ERRORS.VOID,
    'Barcode ' + no + ' has been written off or returned to the vendor.',
    { barcodeNo: no, unit: shape(unit) });
  const elsewhere = () => new InventoryError(SCAN_ERRORS.WRONG_LOCATION,
    'Barcode ' + no + ' is held at another location, not the one selected.',
    { barcodeNo: no, unit: shape(unit) });

  const mustBeInStockHere = () => {
    if (unit.status === BARCODE_STATUS.SOLD) throw sold();
    if (unit.status === BARCODE_STATUS.IN_TRANSIT) throw transit();
    if (unit.status === BARCODE_STATUS.RETURN_IN_TRANSIT) throw returning();
    if (unit.status === BARCODE_STATUS.VOID) throw voided();
    if (unit.status !== BARCODE_STATUS.IN_STOCK) {
      throw new InventoryError(SCAN_ERRORS.NOT_FOUND,
        'Barcode ' + no + ' is not available (' + unit.status + ').', { barcodeNo: no, unit: shape(unit) });
    }
    /* Only enforced when the caller names a location. Rows generated before
       this module existed have no currentLocationId; treating those as
       "wrong location" would make every pre-existing barcode unscannable, so
       an unplaced unit is accepted where it is scanned and placed by the
       movement that follows. */
    if (want && at && at !== want) throw elsewhere();
  };

  switch (intent) {
    case 'SELL':
    case 'TRANSFER':
      mustBeInStockHere();
      return;

    case 'RECEIVE': {
      if (unit.status === BARCODE_STATUS.IN_STOCK && String(unit.currentLocationId || '') === want) {
        throw new InventoryError(SCAN_ERRORS.DUPLICATE,
          'Barcode ' + no + ' has already been received at this location.',
          { barcodeNo: no, unit: shape(unit) });
      }
      if (unit.status !== BARCODE_STATUS.IN_TRANSIT) {
        throw new InventoryError(SCAN_ERRORS.NOT_FOR_THIS_LOCATION,
          'Barcode ' + no + ' is not on an inbound transfer (' + unit.status + ').',
          { barcodeNo: no, unit: shape(unit) });
      }
      if (transferId && String(unit.transferId || '') !== String(transferId)) {
        throw new InventoryError(SCAN_ERRORS.NOT_FOR_THIS_LOCATION,
          'Barcode ' + no + ' belongs to transfer ' + (unit.transferNo || 'another document') + ', not this one.',
          { barcodeNo: no, unit: shape(unit) });
      }
      return;
    }

    case 'RETURN_TO_SOURCE':
      mustBeInStockHere();
      return;

    case 'RECEIVE_RETURN': {
      if (unit.status !== BARCODE_STATUS.RETURN_IN_TRANSIT) {
        throw new InventoryError(SCAN_ERRORS.NOT_FOR_THIS_LOCATION,
          'Barcode ' + no + ' is not on an inbound return (' + unit.status + ').',
          { barcodeNo: no, unit: shape(unit) });
      }
      return;
    }

    case 'POS_RETURN': {
      const hasOpenSale = invoiceId && Array.isArray(unit.sales)
        ? unit.sales.some((e) => (
          String(e.invoiceId) === String(invoiceId)
          && (Number(e.qty) - (Number(e.returnedQty) || 0)) > 0.0005
        ))
        : false;
      const canReturnFromInvoice = Boolean(
        allowInvoiceReturn
        && (unit.status === BARCODE_STATUS.IN_STOCK || unit.status === BARCODE_STATUS.SOLD)
      );
      if (unit.status !== BARCODE_STATUS.SOLD && !hasOpenSale && !canReturnFromInvoice) {
        throw new InventoryError(SCAN_ERRORS.ALREADY_RETURNED,
          unit.status === BARCODE_STATUS.IN_STOCK
            ? 'Barcode ' + no + ' is in stock - it has not been sold, or it has already been returned.'
            : 'Barcode ' + no + ' cannot be returned (' + unit.status + ').',
          { barcodeNo: no, unit: shape(unit) });
      }
      if (!hasOpenSale && !canReturnFromInvoice && invoiceId && unit.billingId && String(unit.billingId) !== String(invoiceId)) {
        throw new InventoryError(SCAN_ERRORS.NOT_ON_INVOICE,
          'Barcode ' + no + ' was sold on ' + (unit.billingNo || 'a different invoice') + ', not this one.',
          { barcodeNo: no, unit: shape(unit) });
      }
      return;
    }

    default:
  }
}

/* The shape every screen receives for a scanned unit. Flattened so the till
   and the transfer table read the same fields. */
export function shape(u) {
  if (!u) return null;
  return {
    _id: String(u._id),
    barcodeNo: u.barcodeNo || u.barcodeGenerated || '',
    itemId: u.itemId ? String(u.itemId) : '',
    itemCode: u.itemCode || '',
    itemName: u.itemName || u.printDescription || u.supplierDescription || u.itemCode || '',
    description: u.printDescription || u.supplierDescription || '',
    /* the two descriptions kept SEPARATE as well as merged into `description`
       above: the GRC barcode screen edits them as distinct fields, and the
       merged form cannot say which of the two it came from. Additive - every
       existing caller still reads `description`. */
    printDescription: u.printDescription || '',
    supplierDescription: u.supplierDescription || '',
    /* the label's own group (SAREES, FABRICS, PLAIN FABRICS...) - the POS till
       offers the Stock - / + boxes for fabrics only (30-10-2026). Additive. */
    groupName: (u.customFields && u.customFields.groupName) || '',
    uom: u.uom || '',
    uomType: u.uomType || '',
    batchType: u.batchType || u.batchUnique || '',
    qty: Number(u.qtyNum ?? u.qty ?? 1) || 1,
    /* every in-stock sibling row answering to this barcode number, summed -
       set by scanBarcode for SELL/LOOKUP; 0 elsewhere so callers fall back
       to `qty` (the single row's own quantity) */
    availableQty: Number(u.availableQty) || 0,
    hsn: u.hsn || '',
    gst: Number(String(u.gst || '').match(/[\d.]+/)?.[0] || 0),
    rate: Number(u.finalNet || u.purRate) || 0,
    rsp: Number(u.retailPrice) || 0,
    offerPrice: Number(u.offerPrice) || 0,
    wsp: Number(u.wspPrice) || 0,
    status: u.status || '',
    currentLocationId: u.currentLocationId ? String(u.currentLocationId) : '',
    grcId: u.grcId || '',
    grcNo: u.grcNo || '',
    supplierId: u.supplierId || '',
    /* the Serial No. the unit's value carries - never its Bill Sl No. */
    serialNo: serialNoOfUnit(u) || u.serialNo || '',
    batchNo: u.batchNo || '',
    transferNo: u.transferNo || '',
    billingNo: u.billingNo || '',
    /* Both barcodes are offered as a fallback: the August photo set is filed
       under the code the unit was originally labelled with, which for a
       relabelled unit is oldBarcode rather than the current one. */
    image: imageUrl(u.imageUrl || u.filePath || '', u.barcodeNo || u.barcodeGenerated, u.oldBarcode),
  };
}

/* ------------------------------------------------------------ images ---- */

/* Photos that ship with the repo under public/, filed by barcode -
   public/august_8A_images/8A1002.jpg is served at /august_8A_images/8A1002.jpg.

   These units carry no imageUrl of their own: the mobile app writes a photo
   onto the barcode row when staff upload one, and for this batch nobody did -
   the pictures came over as a folder instead. Rather than backfill 98 rows
   and have the next drop need the same treatment, the folder IS the lookup.

   The listing is read once per process and only for barcodes we are actually
   asked about, so a screen full of units costs one readdir, not one stat per
   row. A missing folder is not an error - it just means nothing to serve. */
const LOCAL_IMAGE_DIR = 'august_8A_images';
const LOCAL_IMAGE_PREFIX = `/${LOCAL_IMAGE_DIR.toLowerCase()}/`;
let localImages = null;

export const ERP_MEDIA_ORIGIN = getImageConfig().imageBaseUrl || '';

function localImagePathExists(value) {
  if (!value.toLowerCase().startsWith(LOCAL_IMAGE_PREFIX)) return true;
  const filename = value.slice(LOCAL_IMAGE_PREFIX.length).split(/[?#]/, 1)[0];
  let decoded;
  try {
    decoded = decodeURIComponent(filename);
  } catch {
    return false;
  }
  if (!decoded || decoded.includes('/') || decoded.includes('\\')) return false;
  const filePath = path.join(process.cwd(), 'public', LOCAL_IMAGE_DIR, decoded);
  return fs.existsSync(filePath);
}

function localImageFor(barcode) {
  const code = String(barcode || '').trim();
  if (!code) return '';
  if (!localImages) {
    localImages = new Map();
    try {
      const dir = path.join(process.cwd(), 'public', LOCAL_IMAGE_DIR);
      for (const file of fs.readdirSync(dir)) {
        localImages.set(file.replace(/\.[^.]+$/, '').toUpperCase(), file);
      }
    } catch { /* folder absent - leaves the map empty, every lookup misses */ }
  }
  const file = localImages.get(code.toUpperCase());
  return file ? getImageUrl(`${LOCAL_IMAGE_DIR}/${file}`) : '';
}

export function erpImageForBarcode(barcode) {
  const code = String(barcode || '').trim();
  const prefix = /^(\d+[A-Za-z]+)/.exec(code);
  return prefix ? getImageUrl(`images/${prefix[1].toUpperCase()}/${code}.jpg`) : '';
}

/* `value` is whatever the row stored; the barcodes are only consulted when it
   stored nothing, so an uploaded photo always wins over the shipped one. */
export function imageUrl(value, ...barcodes) {
  const stored = String(value || '').trim();
  if (stored) {
    const cfg = getImageConfig();
    if (!cfg.useLocalImages || localImagePathExists(stored)) {
      const resolved = getImageUrl(stored);
      if (resolved) return resolved;
    }
  }
  for (const barcode of barcodes) {
    const local = localImageFor(barcode);
    if (local) return local;
  }
  return '';
}

/* ============================================================ movements === */

/* The one function that changes a unit's state.

   `units`       rows already read (must carry _id and the status we expect)
   `expect`      the status each unit must still be in, or null to skip
   `set`         fields to write on the barcode row
   `movement`    the ledger row template; per-unit fields are filled in here

   Returns { moved, skipped } - skipped carries the units another request got
   to first, so the caller can report exactly which barcodes did not commit
   rather than failing the whole document. */
export async function applyMovement({
  units, expect, set = {}, movement, user = null, session = null, strict = true,
}) {
  const locked = otherReservation(units);
  if (locked) throw barcodeLocked(locked);
  const moved = [];
  const skipped = [];
  const ledger = [];

  for (const unit of units) {
    const filter = { _id: unit._id, ...unreservedStock, ...(expect ? { status: expect } : {}) };

    const res = await BarcodeLabel.updateOne(
      filter,
      { $set: { ...set, updatedAt: new Date() } },
      session ? { session } : {}
    );

    /* matchedCount 0 means the guard failed: between the read and here, some
       other request moved this unit. That is exactly the double-scan /
       double-submit case, and it is why the check is part of the write. */
    if (!res.matchedCount) { skipped.push(unit); continue; }

    moved.push(unit);
    ledger.push(ledgerRow(unit, { set, movement, user, expect }));
  }

  if (strict && skipped.length) {
    throw new InventoryError('MOVEMENT_CONFLICT',
      skipped.length === units.length
        ? 'None of these barcodes could be moved - another user changed them first. Reload and try again.'
        : skipped.length + ' of ' + units.length + ' barcodes were changed by someone else and were not included: ' +
          skipped.map((u) => u.barcodeNo || u.barcodeGenerated).slice(0, 8).join(', ') +
          (skipped.length > 8 ? '...' : ''),
      { skipped: skipped.map((u) => u.barcodeNo || u.barcodeGenerated) });
  }

  if (ledger.length) {
    await StockMovement.insertMany(ledger, session ? { session, ordered: true } : { ordered: true });
  }

  return { moved, skipped };
}

function ledgerRow(unit, { set, movement, user, expect, qty: moved = null }) {
  /* `qty` - the quantity that actually moved, when it is less than the
     whole row (a part-sale of a batch row, a part-return) */
  const qty = Number(moved ?? unit.qtyNum ?? unit.qty ?? 1) || 1;
  return {
    businessId: toId(unit.businessId),
    finYear: unit.finYear || movement.finYear || '',
    type: movement.type,
    barcodeId: unit._id,
    barcodeNo: unit.barcodeNo || unit.barcodeGenerated || '',
    itemId: toId(unit.itemId),
    itemCode: unit.itemCode || '',
    itemName: unit.itemName || unit.printDescription || unit.supplierDescription || '',
    uom: unit.uom || '',
    batchType: unit.batchType || unit.batchUnique || '',
    /* signed: an outward event carries the quantity away from fromLocationId */
    qty: movement.direction === 'out' ? -qty : qty,
    fromLocationId: toId(movement.fromLocationId),
    toLocationId: toId(movement.toLocationId),
    statusBefore: expect || unit.status || '',
    statusAfter: set.status || unit.status || '',
    refModel: movement.refModel || '',
    refId: toId(movement.refId),
    refNo: movement.refNo || '',
    reason: movement.reason || '',
    notes: movement.notes || '',
    userId: toId(user?.id),
    userName: user?.name || '',
    userEmail: user?.email || '',
    at: movement.at ? new Date(movement.at) : new Date(),
  };
}

/* ====================================================== the operations ==== */

/* GRC -> stock. Called after barcode rows are inserted; stamps them into
   stock at the receiving location and opens their history. */
export async function receiveIntoStock({ units, businessId, locationId, stockPointId, grc, user, session }) {
  return applyMovement({
    units,
    expect: null,                       // freshly created, nothing to guard against
    set: {
      status: BARCODE_STATUS.IN_STOCK,
      currentLocationId: toId(locationId),
      currentBusinessId: toId(businessId),
      currentStockPointId: toId(stockPointId),
    },
    movement: {
      type: MOVEMENT_TYPES.GRC_IN,
      direction: 'in',
      toLocationId: locationId,
      refModel: 'grc',
      refId: grc?._id,
      refNo: grc?.grcNumber || '',
      at: grc?.grcDate || new Date(),
    },
    user, session, strict: false,
  });
}

/* A received unit whose quantity or item was CORRECTED on its GRC.

   The unit keeps its row, its barcode and its _id - it is corrected, not
   received again - but the ledger has to follow: the stock reports add
   movement quantities up by item code, and the unit's GRC_IN still says what
   was first received. So the receipt is reversed as first recorded and
   recorded again as corrected, against the same barcode. The unit's state
   does not change, so nothing here touches the barcode row.

   `corrections` is [{ before: <unit as read>, after: <the fields changed> }]. */
export async function restateReceipt({ corrections, grc, user, session }) {
  const at = new Date();
  const reason = 'Received quantity/item corrected on the GRC';
  const ledger = (corrections || []).flatMap(({ before, after }) => {
    const where = before.currentLocationId || before.locationId || null;
    const movement = { refModel: 'grc', refId: grc?._id, refNo: grc?.grcNumber || '', reason, at };
    return [
      ledgerRow(before, {
        set: {}, user, expect: null,
        movement: { ...movement, type: MOVEMENT_TYPES.GRC_VOID, direction: 'out', fromLocationId: where },
      }),
      ledgerRow({ ...before, ...after }, {
        set: {}, user, expect: null,
        movement: { ...movement, type: MOVEMENT_TYPES.GRC_IN, direction: 'in', toLocationId: where },
      }),
    ];
  });

  if (ledger.length) {
    await StockMovement.insertMany(ledger, session ? { session, ordered: true } : { ordered: true });
  }
  return { recorded: ledger.length };
}

/* Stock leaves the source on a transfer. Units become IN_TRANSIT: they are no
   longer sellable at the source and not yet countable at the destination,
   which is what stops them being billed twice during the journey.

   `qtyByUnit` - optional Map<unitId, qty> for lines that move only PART of a
   batch/MTR row (a 25-metre roll sending 5). A partial line cannot flip the
   whole row to IN_TRANSIT - the remainder has to stay sellable at the
   source - so the transferred quantity is carried by a child row with the
   same barcode number, and the parent keeps the rest IN_STOCK. Receiving,
   returning and billing then work per barcode exactly as they do for a
   whole-unit transfer, and both ends move the same quantity. Callers that
   pass no quantities get the old whole-unit behaviour. */
export async function despatchTransfer({ units, transfer, fromLocationId, toLocationId, user, session, qtyByUnit = null }) {
  if ((await blockedInterStoreStock(units, session)).size) throw new InventoryError(PENDING_DC_STOCK, PENDING_DC_MESSAGE);
  const askedOf = (unit) => {
    const v = Number(qtyByUnit?.get(String(unit._id)));
    return Number.isFinite(v) && v > 0 ? r2q(v) : null;
  };

  const wantLoc = fromLocationId ? String(fromLocationId) : '';
  const whole = [];
  const parts = [];
  for (const unit of units) {
    const at = String(unit.currentLocationId || unit.locationId || '');
    if (wantLoc && at && at !== wantLoc) {
      const code = unit.barcodeNo || unit.barcodeGenerated || '';
      throw new InventoryError(SCAN_ERRORS.WRONG_LOCATION,
        'Barcode ' + code + ' is held at another location, not the one selected.',
        { status: 409, barcodeNo: code, unit: shape(unit) });
    }
    const asked = askedOf(unit);
    const have = inHandQty(unit);
    if (asked === null || asked >= have - 0.0005) { whole.push(unit); continue; }
    if (asked > have + 0.0005) {
      const code = unit.barcodeNo || unit.barcodeGenerated || '';
      throw new InventoryError('INSUFFICIENT_QTY',
        code + ': only ' + have + ' in stock, ' + asked + ' requested.',
        { status: 409, skipped: [code] });
    }
    parts.push({ unit, qty: asked });
  }

  const res = await applyMovement({
    units: whole,
    expect: BARCODE_STATUS.IN_STOCK,
    set: {
      status: BARCODE_STATUS.IN_TRANSIT,
      transferId: toId(transfer._id),
      transferNo: transfer.transferNo || '',
      receivedId: null,
      returnId: null,
      returnReason: '',
    },
    movement: {
      type: MOVEMENT_TYPES.TRANSFER_OUT,
      direction: 'out',
      fromLocationId, toLocationId,
      refModel: 'stockTransfer',
      refId: transfer._id,
      refNo: transfer.transferNo || '',
      at: transfer.transferDate || new Date(),
    },
    user, session,
  });

  /* partial lines, in the same order the document carries them */
  const partByUnit = new Map(parts.map((p) => [String(p.unit._id), p.qty]));
  const wholeById = new Map(res.moved.map((u) => [String(u._id), u]));
  const moved = [];
  for (const unit of units) {
    const qty = partByUnit.get(String(unit._id));
    if (qty === undefined) {
      const w = wholeById.get(String(unit._id));
      if (w) moved.push(w);
      continue;
    }
    moved.push(await transferPartUnit({
      unit, qty, transfer, fromLocationId, toLocationId, user, session,
    }));
  }

  return { moved, skipped: res.skipped };
}

/* One partial transfer: the source row gives up `qty` (guarded on the
   quantity that was read, so two transfers cannot spend the same metres)
   and a child row carrying exactly that quantity goes IN_TRANSIT. The
   child shares the parent's barcode number - duplicate numbers are already
   a fact of this stock, and every lookup resolves a scan to the unit whose
   state answers the intent, so the in-transit half is the one receiving
   picks up. Genealogy fields are stamped for traceability; no BarcodeSplit
   document is involved. */
async function transferPartUnit({ unit, qty, transfer, fromLocationId, toLocationId, user, session }) {
  const code = unit.barcodeNo || unit.barcodeGenerated || '';
  const have = inHandQty(unit);
  const left = r2q(have - qty);
  const opts = session ? { session } : {};

  const filter = { _id: unit._id, ...unreservedStock, status: BARCODE_STATUS.IN_STOCK };
  if (typeof unit.qtyNum === 'number') filter.qtyNum = unit.qtyNum;
  const dec = await BarcodeLabel.collection.updateOne(filter, {
    $set: { qtyNum: left, qty: String(left), updatedAt: new Date() },
  }, opts);
  if (!dec.matchedCount) {
    throw new InventoryError('MOVEMENT_CONFLICT',
      code + ' was changed by another request a moment ago. Reload and try again.',
      { status: 409, skipped: [code] });
  }

  const child = { ...unit };
  delete child._id;
  delete child.createdAt;
  delete child.updatedAt;
  child.qtyNum = qty;
  child.qty = String(qty);
  child.status = BARCODE_STATUS.IN_TRANSIT;
  child.transferId = toId(transfer._id);
  child.transferNo = transfer.transferNo || '';
  child.receivedId = null;
  child.returnId = null;
  child.returnReason = '';
  child.billingId = null;
  child.billingNo = '';
  child.soldAt = null;
  child.sales = [];
  child.parentBarcodeId = unit._id;
  child.rootBarcodeId = unit.rootBarcodeId || unit._id;
  child.splitFromBarcodeNo = code;
  child.splitDepth = (Number(unit.splitDepth) || 0) + 1;

  const [created] = await BarcodeLabel.create([child], opts);

  const set = { status: BARCODE_STATUS.IN_TRANSIT };
  const movement = {
    type: MOVEMENT_TYPES.TRANSFER_OUT,
    direction: 'out',
    fromLocationId, toLocationId,
    refModel: 'stockTransfer',
    refId: transfer._id,
    refNo: transfer.transferNo || '',
    at: transfer.transferDate || new Date(),
  };
  const plain = typeof created.toObject === 'function' ? created.toObject() : created;
  await StockMovement.insertMany(
    [ledgerRow(plain, { set, movement, user, expect: BARCODE_STATUS.IN_STOCK, qty })],
    session ? { session, ordered: true } : { ordered: true }
  );

  return created;
}

/* Destination accepts. The unit lands in the destination's stock. */
export async function receiveTransfer({ units, transfer, toLocationId, toBusinessId, toStockPointId, user, session }) {
  if ((await blockedInterStoreStock(units, session)).size) throw new InventoryError(PENDING_DC_STOCK, PENDING_DC_MESSAGE);
  return applyMovement({
    units,
    expect: BARCODE_STATUS.IN_TRANSIT,
    set: {
      status: BARCODE_STATUS.IN_STOCK,
      currentLocationId: toId(toLocationId),
      currentBusinessId: toId(toBusinessId),
      currentStockPointId: toId(toStockPointId),
      receivedId: toId(transfer._id),
    },
    movement: {
      type: MOVEMENT_TYPES.TRANSFER_IN,
      direction: 'in',
      fromLocationId: transfer.fromLocationId,
      toLocationId,
      refModel: 'stockTransfer',
      refId: transfer._id,
      refNo: transfer.transferNo || '',
      at: new Date(),
    },
    user, session,
  });
}

/* Destination sends stock back - damaged, wrong item, excess.

   Accepts units that are still IN_TRANSIT (rejected on arrival, never taken
   into stock) as well as units already received, because both are real: a
   damaged carton is refused at the door, a wrong item is found the next day. */
export async function returnToSource({ units, transfer, fromLocationId, toLocationId, reason, notes, user, session }) {
  if ((await blockedInterStoreStock(units, session)).size) throw new InventoryError(PENDING_DC_STOCK, PENDING_DC_MESSAGE);
  const out = { moved: [], skipped: [] };

  for (const expect of [BARCODE_STATUS.IN_STOCK, BARCODE_STATUS.IN_TRANSIT]) {
    const batch = units.filter(
      (u) => u.status === expect && !out.moved.some((m) => String(m._id) === String(u._id))
    );
    if (!batch.length) continue;

    const res = await applyMovement({
      units: batch,
      expect,
      set: {
        status: BARCODE_STATUS.RETURN_IN_TRANSIT,
        returnId: toId(transfer.returnId || transfer._id),
        returnReason: reason || '',
      },
      movement: {
        type: MOVEMENT_TYPES.TRANSFER_RETURN_OUT,
        direction: 'out',
        fromLocationId, toLocationId,
        refModel: 'stockTransferReturn',
        refId: transfer.returnId || transfer._id,
        refNo: transfer.returnNo || transfer.transferNo || '',
        reason: reason || '', notes: notes || '',
        at: new Date(),
      },
      user, session, strict: false,
    });
    out.moved.push(...res.moved);
    out.skipped.push(...res.skipped);
  }

  const unmoved = units.filter((u) => !out.moved.some((m) => String(m._id) === String(u._id)));
  if (unmoved.length) {
    throw new InventoryError('MOVEMENT_CONFLICT',
      unmoved.length + ' barcode(s) could not be returned - they are no longer in a returnable state: ' +
      unmoved.map((u) => u.barcodeNo || u.barcodeGenerated).slice(0, 8).join(', '),
      { skipped: unmoved.map((u) => u.barcodeNo || u.barcodeGenerated) });
  }
  return out;
}

/* Source takes the returned stock back in. */
export async function receiveReturnAtSource({ units, ref, locationId, businessId, stockPointId, user, session }) {
  if ((await blockedInterStoreStock(units, session)).size) throw new InventoryError(PENDING_DC_STOCK, PENDING_DC_MESSAGE);
  return applyMovement({
    units,
    expect: BARCODE_STATUS.RETURN_IN_TRANSIT,
    set: {
      status: BARCODE_STATUS.IN_STOCK,
      currentLocationId: toId(locationId),
      currentBusinessId: toId(businessId),
      currentStockPointId: toId(stockPointId),
    },
    movement: {
      type: MOVEMENT_TYPES.TRANSFER_RETURN_IN,
      direction: 'in',
      toLocationId: locationId,
      refModel: 'stockTransferReturn',
      refId: ref?._id,
      refNo: ref?.returnNo || ref?.transferNo || '',
      at: new Date(),
    },
    user, session,
  });
}

/* how much a row holds in hand - a SOLD row holds nothing, whatever its
   qtyNum still says (rows sold before part-sales existed kept theirs) */
const r2q = (v) => Math.round((Number(v) || 0) * 1000) / 1000;
export function inHandQty(unit) {
  if (!unit || unit.status === BARCODE_STATUS.SOLD) return 0;
  const raw = unit.qtyNum ?? unit.qty;
  if (raw === undefined || raw === null || raw === '') return 1;
  const n = Number(raw);
  return Number.isFinite(n) ? r2q(n) : 1;
}

/* Sold at the till.

   PART-SALES (05-10-2026). A row is one unit only for a unique barcode; a
   BATCH row holds several pieces or metres (an IC challan lands 3 pieces of
   one barcode as one row). This used to flip the WHOLE row to SOLD whatever
   the bill took - sell 1 of 3 and the other 2 vanished from stock. Now the
   bill's quantity comes off qtyNum and the row goes SOLD only when it
   reaches 0; every sale is logged on the row's sales[] so a return and the
   consignment invoice can find exactly what this bill took.

   `qtyByUnit` - Map<rowId, qty billed>. A row missing from it is sold
   whole, the old behaviour. */
export async function sellUnits({
  units, invoice, locationId, user, session, qtyByUnit = null, allowNegativeStock = false,
}) {
  const locked = otherReservation(units);
  if (locked) throw barcodeLocked(locked);
  const blocked = await blockedInterStoreStock(units, session);
  if (blocked.size) throw new InventoryError(PENDING_DC_STOCK, PENDING_DC_MESSAGE, { status: 409 });
  const at = invoice.date ? new Date(invoice.date) : new Date();
  const movement = {
    type: MOVEMENT_TYPES.POS_OUT,
    direction: 'out',
    fromLocationId: locationId,
    refModel: 'posInvoice',
    refId: invoice._id,
    refNo: invoice.invoiceNo || '',
    at: invoice.date || new Date(),
  };
  const opts = session ? { session } : {};
  const moved = [];
  const ledger = [];

  for (const unit of units) {
    const code = unit.barcodeNo || unit.barcodeGenerated || '';
    const have = inHandQty({ ...unit, status: BARCODE_STATUS.IN_STOCK });
    const hasExplicitQty = Boolean(qtyByUnit?.has(String(unit._id)));
    const asked = Number(qtyByUnit?.get(String(unit._id)));
    if (hasExplicitQty && (!Number.isFinite(asked) || asked <= 0)) continue;
    const sold = asked > 0 ? r2q(asked) : have;
    if (allowNegativeStock && sold > have + 0.0005 && invoice.businessId && code) {
      const q = BarcodeLabel.find({ ...barcodeFilter([code]), businessId: String(invoice.businessId),
        $and: [{ $or: [{ storeReceiptState: { $in: ['pending', 'returning'] } }, { storeInvoiceId: { $type: 'string' } }] }],
      });
      if (session) q.session(session);
      const held = (await q.lean()).filter(row => !locationId || stockLocation(row) === String(locationId));
      if ((await blockedInterStoreStock(held, session)).size) {
        throw new InventoryError(PENDING_DC_STOCK, PENDING_DC_MESSAGE, { status: 409 });
      }
    }
    if (!allowNegativeStock && sold > have + 0.0005) {
      throw new InventoryError('INSUFFICIENT_QTY',
        code + ': only ' + have + ' in stock, ' + sold + ' on the bill.',
        { status: 409, skipped: [code] });
    }
    const left = r2q(have - sold);
    const full = left <= 0.0005;

    /* guarded on the status AND the quantity read, so two tills selling
       from the same batch row cannot both take the same pieces */
    const filter = { _id: unit._id, ...unreservedStock, status: BARCODE_STATUS.IN_STOCK };
    if (typeof unit.qtyNum === 'number') filter.qtyNum = unit.qtyNum;

    const set = full
      ? {
        status: BARCODE_STATUS.SOLD,
        billingId: toId(invoice._id),
        billingNo: invoice.invoiceNo || '',
        soldAt: at,
        updatedAt: new Date(),
      }
      : { qtyNum: left, qty: String(left), updatedAt: new Date() };

    const res = await BarcodeLabel.collection.updateOne(filter, {
      $set: set,
      $push: {
        sales: {
          invoiceId: toId(invoice._id),
          invoiceNo: invoice.invoiceNo || '',
          qty: sold,
          at,
          returnedQty: 0,
          icBilledId: null,
          icBilledNo: '',
        },
      },
    }, opts);

    if (!res.matchedCount) {
      throw new InventoryError('MOVEMENT_CONFLICT',
        code + ' was changed by another till a moment ago. Reload and try again.',
        { skipped: [code] });
    }
    moved.push(unit);
    ledger.push(ledgerRow(unit, { set, movement, user, expect: BARCODE_STATUS.IN_STOCK, qty: sold }));
  }

  if (ledger.length) {
    await StockMovement.insertMany(ledger, session ? { session, ordered: true } : { ordered: true });
  }
  return { moved, skipped: [] };
}

/* Customer return at the till - the quantity goes back into sellable stock.

   `invoiceId` - the bill being returned against; `qtyByUnit` -
   Map<rowId, qty returned>. With them the returned quantity is ADDED to
   what the row still holds (a part-sold batch row is still IN_STOCK) and
   the matching sales[] entry records it. A row without them is returned
   whole, the old behaviour - and only from SOLD, so nothing that was not
   sold can be "returned" into existence. */
export async function returnSoldUnits({
  units, credit, locationId, businessId, stockPointId = null, reason, user, session,
  invoiceId = null, qtyByUnit = null, allowVerifiedInvoiceReturn = false,
}) {
  const movement = {
    type: MOVEMENT_TYPES.POS_RETURN_IN,
    direction: 'in',
    toLocationId: locationId,
    refModel: 'posReturn',
    refId: credit?._id,
    refNo: credit?.invoiceNo || '',
    reason: reason || '',
    at: credit?.date ? new Date(credit.date) : new Date(),
  };
  const opts = session ? { session } : {};
  const inv = invoiceId ? String(invoiceId) : '';
  const moved = [];
  const ledger = [];

  for (const unit of units) {
    const code = unit.barcodeNo || unit.barcodeGenerated || '';
    const sale = inv && Array.isArray(unit.sales)
      ? unit.sales.find((e) => String(e.invoiceId) === inv)
      : null;
    if (unit.status !== BARCODE_STATUS.SOLD && !sale && !(allowVerifiedInvoiceReturn && unit.status === BARCODE_STATUS.IN_STOCK)) {
      throw new InventoryError('MOVEMENT_CONFLICT',
        code + ' is not sold on this bill, so it cannot be returned.', { skipped: [code] });
    }

    const asked = Number(qtyByUnit?.get(String(unit._id)));
    const open = sale ? r2q(Number(sale.qty) - (Number(sale.returnedQty) || 0)) : null;
    if (sale && asked > 0 && asked > open + 0.0005) {
      throw new InventoryError('EXCEEDS_SOLD_QTY',
        `${code}: cannot return ${asked}, only ${open} left unreturned on this invoice.`,
        { status: 422, skipped: [code] });
    }
    const back = asked > 0 ? r2q(asked) : open;
    const filter = { _id: unit._id, status: unit.status };
    if (typeof unit.qtyNum === 'number') filter.qtyNum = unit.qtyNum;

    const restoredStockPoint = stockPointId || unit.currentStockPointId || unit.stockPointId || null;
    const set = {
      status: BARCODE_STATUS.IN_STOCK,
      currentLocationId: toId(locationId),
      currentBusinessId: toId(businessId),
      ...(restoredStockPoint ? { currentStockPointId: toId(restoredStockPoint) } : {}),
      returnReason: reason || '',
      updatedAt: new Date(),
    };
    if (back !== null) {
      const now = r2q(inHandQty(unit) + back);
      set.qtyNum = now;
      set.qty = String(now);
    }
    if (unit.status === BARCODE_STATUS.SOLD) {
      set.billingId = null;
      set.billingNo = '';
      set.soldAt = null;
    }

    const update = { $set: set };
    const options = { ...opts };
    if (sale) {
      update.$inc = { 'sales.$[s].returnedQty': back ?? Number(sale.qty) };
      const invIds = [toId(inv), inv].filter((v) => v !== null && v !== undefined);
      options.arrayFilters = [{ 's.invoiceId': { $in: invIds } }];
    }
    const res = await BarcodeLabel.collection.updateOne(filter, update, options);
    if (!res.matchedCount) {
      throw new InventoryError('MOVEMENT_CONFLICT',
        code + ' was changed by someone else a moment ago. Reload and try again.', { skipped: [code] });
    }
    moved.push(unit);
    ledger.push(ledgerRow(unit, { set, movement, user, expect: unit.status, qty: back }));
  }

  if (ledger.length) {
    await StockMovement.insertMany(ledger, session ? { session, ordered: true } : { ordered: true });
  }
  return { moved, skipped: [] };
}

/* Written off, or returned to the vendor on a GRT. */
export async function voidUnits({ units, ref, reason, user, session }) {
  return applyMovement({
    units,
    expect: null,
    set: { status: BARCODE_STATUS.VOID, returnReason: reason || '' },
    movement: {
      type: MOVEMENT_TYPES.GRC_VOID,
      direction: 'out',
      fromLocationId: units[0]?.currentLocationId || null,
      refModel: ref?.model || '',
      refId: ref?._id,
      refNo: ref?.no || '',
      reason: reason || '',
      at: new Date(),
    },
    user, session, strict: false,
  });
}

/* Stock adjustment.

   Adjustments are the one movement that is NOT barcode-driven: the screen
   records "we are 3 short of item X", not which three pieces. So this writes
   quantity-level ledger rows, with barcodeNo left blank, and moves an actual
   unit only for the lines that do name one.

   That is why it lives here rather than in the route: the adjustment still
   has to reach the same ledger every other movement uses, or the stock
   reports would silently disagree with the adjustment register. A line with
   no barcode is still a real change to the quantity on hand, and the report
   must see it.

   `direction` is 'in' for a stock addition and 'out' for a subtraction. */
export async function adjustStock({
  lines, direction, businessId, locationId, finYear, ref, reason, user, session,
}) {
  const out = direction === 'out';
  const rows = (lines || []).map((l) => {
    const qty = Math.abs(Number(pickLine(l, 'qty', 'QTY', 'Qty')) || 0);
    return {
      businessId: toId(businessId),
      finYear: finYear || '',
      type: out ? MOVEMENT_TYPES.ADJUST_OUT : MOVEMENT_TYPES.ADJUST_IN,
      barcodeNo: String(pickLine(l, 'barcodeNo', 'Barcode No', 'barcode') || ''),
      itemCode: String(pickLine(l, 'itemCode', 'Item Code') || ''),
      itemName: String(pickLine(l, 'itemName', 'Item Name') || ''),
      uom: String(pickLine(l, 'uom', 'UOM') || ''),
      qty: out ? -qty : qty,
      fromLocationId: out ? toId(locationId) : null,
      toLocationId: out ? null : toId(locationId),
      statusBefore: '', statusAfter: '',
      refModel: 'stockAdjustment',
      refId: toId(ref?._id),
      refNo: ref?.adjustmentNo || '',
      reason: reason || '',
      userId: toId(user?.id),
      userName: user?.name || '',
      userEmail: user?.email || '',
      at: ref?.adjustmentDate ? new Date(ref.adjustmentDate) : new Date(),
    };
  }).filter((r) => r.qty !== 0 && (r.itemCode || r.barcodeNo));

  if (!rows.length) return { recorded: 0, unitsMoved: 0 };

  /* Lines that DO name a barcode move that unit as well - a subtraction
     writes it off, an addition puts it back - so the barcode's own status
     never contradicts the ledger entry just written for it.

     Resolved before the ledger is written: the line holds whatever was typed
     or scanned (a composed value, an old vendor number), and the ledger row
     records the unit's own number and id, which is what its history is
     looked up by. */
  const codes = rows.map((r) => r.barcodeNo).filter(Boolean);
  const units = codes.length
    ? await loadUnits(codes, {
      businessId,
      locationId,
      session,
      prefer: out ? BARCODE_STATUS.IN_STOCK : BARCODE_STATUS.VOID,
    })
    : [];
  const unitOf = unitsByCode(codes, units);
  const locked = otherReservation(units);
  if (locked) throw barcodeLocked(locked);
  rows.forEach((r) => {
    const unit = r.barcodeNo ? unitOf.get(barcodeKey(r.barcodeNo)) : null;
    if (!unit) return;
    r.barcodeNo = unit.barcodeNo || unit.barcodeGenerated || r.barcodeNo;
    r.barcodeId = unit._id;
  });

  let unitsMoved = 0;
  if (units.length) {
    const res = await BarcodeLabel.updateMany(
      { _id: { $in: units.map((u) => u._id) }, ...unreservedStock },
      {
        $set: out
          ? { status: BARCODE_STATUS.VOID, returnReason: reason || 'Stock adjustment' }
          : { status: BARCODE_STATUS.IN_STOCK, currentLocationId: toId(locationId) },
      },
      session ? { session } : {}
    );
    if (res.matchedCount !== units.length) throw new InventoryError('MOVEMENT_CONFLICT', 'Stock changed during the adjustment. Reload and retry.');
    unitsMoved = res.modifiedCount || 0;
  }
  await StockMovement.insertMany(rows, session ? { session, ordered: true } : { ordered: true });

  return { recorded: rows.length, unitsMoved };
}

/* The adjustment screen keys its lines by column heading, the same way the
   generic Sell screens do - see lib/reports.js, which reads both spellings
   for exactly this reason. */
function pickLine(line, ...keys) {
  for (const k of keys) {
    if (line?.[k] !== undefined && line[k] !== null && line[k] !== '') return line[k];
  }
  return undefined;
}

/* ============================================================== queries === */

/* Loads the rows for a set of scanned barcodes, in one query.

   Returns them in the order the codes were given, which is the order the
   operator scanned - so the document reads the way the shelf was worked.

   `prefer` is the status a caller expects its units to be in. It matters
   because of the duplicated barcode numbers described in scanBarcode: when
   several rows share a number, the one in the expected state is the one this
   document means. Without it, a transfer could pick a sold row and commit
   nothing while the shelf unit stayed available.

   A row is never returned twice, so a document cannot accidentally move the
   same physical unit for two different scans.

   A code may be given in any spelling (see barcodeFilter); two spellings of
   one value are one code. */
export async function loadUnits(codes, { businessId, locationId = null, session = null, prefer = BARCODE_STATUS.IN_STOCK, posSale = false } = {}) {
  const list = uniqueCodes(codes);
  if (!list.length) return [];

  const q = BarcodeLabel.find({
    ...barcodeFilter(list),
    ...(businessId ? { businessId: String(businessId) } : {}),
  });
  if (session) q.session(session);
  let rows = await q.lean();
  if (prefer === BARCODE_STATUS.IN_STOCK && (locationId || posSale)) {
    const locked = otherReservation(rows.filter(row => !locationId || stockLocation(row) === String(locationId)));
    if (locked) throw barcodeLocked(locked);
  }
  if (posSale) {
    const blocked = await blockedInterStoreStock(rows, session);
    if (blocked.size) {
      const atLocation = (row) => !locationId || stockLocation(row) === String(locationId);
      for (const code of list) {
        const matches = rows.filter(row => atLocation(row) && unitAnswersTo(row, code));
        if (matches.some(row => blocked.has(String(row._id)))
          && !matches.some(row => !blocked.has(String(row._id)) && row.status === BARCODE_STATUS.IN_STOCK && inHandQty(row) > 0)) {
          throw new InventoryError(PENDING_DC_STOCK, PENDING_DC_MESSAGE, { status: 409 });
        }
      }
      rows = rows.filter(row => !blocked.has(String(row._id)));
    }
  }

  /* every row that answers to a given number, keyed case-insensitively by
     barcodeKey so lowercase typing matches uppercase stored barcodes too -
     rows answering by their own number first, then by composed value, then old */
  const byNo = new Map();
  const add = (value, row) => {
    const key = barcodeKey(value).toUpperCase();
    if (!key) return;
    if (!byNo.has(key)) byNo.set(key, []);
    if (!byNo.get(key).includes(row)) byNo.get(key).push(row);
  };
  ['barcodeNo', 'barcodeGenerated', 'oldBarcode'].forEach((field) => rows.forEach((r) => add(r[field], r)));

  const wantLoc = locationId ? String(locationId) : '';
  const atOf = (r) => String(r?.currentLocationId || r?.locationId || '');
  const used = new Set();
  const out = [];
  list.forEach((code) => {
    const candidates = byNo.get(barcodeKey(code).toUpperCase()) || [];
    const free = candidates.filter((r) => !used.has(String(r._id)));
    /* When duplicate barcode rows exist across branches, prefer the row in the
       expected state at the requested location before falling back to an
       unplaced row or reporting a mismatch on another copy. */
    const pick = (wantLoc
      ? free.find((r) => r.status === prefer && atOf(r) === wantLoc && Number(r.qtyNum) > 0)
        || free.find((r) => r.status === prefer && atOf(r) === wantLoc)
        || free.find((r) => r.status === prefer && !atOf(r) && Number(r.qtyNum) > 0)
        || free.find((r) => r.status === prefer && !atOf(r))
      : null)
      || free.find((r) => r.status === prefer && Number(r.qtyNum) > 0)
      || free.find((r) => r.status === prefer)
      || (wantLoc ? free.find((r) => !atOf(r) || atOf(r) === wantLoc) : null)
      || free[0];
    if (!pick) return;
    used.add(String(pick._id));
    out.push(pick);
  });
  return out;
}

/* The codes as loadUnits reads them: trimmed, blanks dropped, and two
   spellings of one value kept once - the first. */
function uniqueCodes(codes) {
  const byKey = new Map();
  (codes || []).forEach((c) => {
    const key = barcodeKey(c);
    if (key && !byKey.has(key)) byKey.set(key, String(c).trim());
  });
  return [...byKey.values()];
}

/* The unit loadUnits gave each code, as a Map keyed by barcodeKey(code).
   `codes` must be the list loadUnits was given.

   loadUnits returns its units in the codes' order and gives a unit to one
   code only, so the two lists are walked together. Matching by value alone
   would hand one unit to two codes that both answer to it - its own number
   and its old barcode, say - and a document would carry two lines for one
   piece. */
export function unitsByCode(codes, units) {
  const byKey = new Map();
  let next = 0;
  uniqueCodes(codes).forEach((code) => {
    const unit = (units || [])[next];
    if (!unit || !unitAnswersTo(unit, code)) return;
    byKey.set(barcodeKey(code), unit);
    next += 1;
  });
  return byKey;
}

/* ------------------------------------------- codes against documents ---- */

/* A POS invoice, a POS return and a stock transfer store, per line, only the
   unit's own number (and a transfer line its barcodeId). A scanned label may
   carry the unit's composed value or its old vendor number instead, so the
   code is first resolved to the units it may mean - and only then matched
   against the lines.

   The units some codes may mean, identity fields only. With `lines`, a code
   some line already carries (in either spelling) is not looked up at all: it
   means that line, and a screen that sends back its own lines' numbers costs
   no query. */
export async function barcodeCandidates(codes, { businessId = null, session = null, lines = null } = {}) {
  const list = (codes || []).filter((c) =>
    barcodeKey(c) && !(lines || []).some((l) => sameBarcode(l?.barcodeNo, c)));
  if (!list.length) return [];

  const q = BarcodeLabel.find({
    ...barcodeFilter(list),
    ...(businessId ? { businessId: String(businessId) } : {}),
  }).select('_id barcodeNo barcodeGenerated oldBarcode');
  if (session) q.session(session);
  return q.lean();
}

/* The lines of a document a code means. A code that is a line's own number,
   in either spelling, means that line and nothing else; any other code means
   the lines of the units it resolved to (`candidates`, from
   barcodeCandidates). Lines without a barcode never match. */
export function linesAnswering(lines, code, candidates = []) {
  const list = (lines || []).filter((l) => l && l.barcodeNo);
  const direct = list.filter((l) => sameBarcode(l.barcodeNo, code));
  if (direct.length) return direct;

  const units = (candidates || []).filter((u) => unitAnswersTo(u, code));
  if (!units.length) return [];
  return list.filter((l) => units.some((u) =>
    (l.barcodeId && String(l.barcodeId) === String(u._id))
    || sameBarcode(l.barcodeNo, u.barcodeNo)
    || sameBarcode(l.barcodeNo, u.barcodeGenerated)));
}

/* Every exact string a document line may store for these codes - the codes
   and the candidates' own values, in each spelling - for an $in on
   items.barcodeNo / lines.barcodeNo. */
export function lineBarcodeSpellings(codes, candidates = []) {
  const values = [...(codes || []), ...(candidates || []).flatMap((u) => [u.barcodeNo, u.barcodeGenerated])];
  return [...new Set(values.flatMap((v) => barcodeSpellings(v)))];
}

/* Full history of one barcode, oldest first - the audit trail screen.
   Matched on the number in either spelling, and on the unit's id when the
   caller has it, so a ledger row written under another spelling still shows. */
export async function barcodeHistory(barcodeNo, { barcodeId = null } = {}) {
  const or = [{ barcodeNo: { $in: barcodeSpellings(barcodeNo) } }];
  const id = toId(barcodeId);
  if (id) or.push({ barcodeId: id });
  return StockMovement.find({ $or: or })
    .sort({ at: 1, createdAt: 1 })
    .lean();
}

/* ------------------------------------------------------------- internals -- */

function toId(v) {
  if (!v) return null;
  const s = String(v);
  return mongoose.isValidObjectId(s) ? new mongoose.Types.ObjectId(s) : null;
}

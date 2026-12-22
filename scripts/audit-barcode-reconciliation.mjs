#!/usr/bin/env node
/**
 * READ-ONLY barcode reconciliation trace.
 *
 *   node --env-file=.env scripts/audit-barcode-reconciliation.mjs 11A3164
 *
 * Prints the complete lifecycle of one barcode - BarcodeLabel row, GRC,
 * StockMovement ledger (with running balance), related transfer / delivery
 * challan / POS sale / POS return documents, and audit history - then
 * reconciles the stored status & quantity against the ledger.
 *
 * This script only runs `find` / `findOne` / `countDocuments`. It NEVER
 * writes to the database.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: resolve(__dirname, '../.env') });

const code = String(process.argv[2] || '11A3164').trim();
const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  console.error('MONGODB_URI not found in .env');
  process.exit(1);
}
if (!code) {
  console.error('Usage: node --env-file=.env scripts/audit-barcode-reconciliation.mjs <barcodeNo>');
  process.exit(1);
}

const objId = (v) => (mongoose.Types.ObjectId.isValid(String(v || '')) ? new mongoose.Types.ObjectId(String(v)) : null);
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const at = (v) => (v ? new Date(v).toISOString() : '-');
const n = (v) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

async function main() {
  await mongoose.connect(MONGODB_URI);
  const db = mongoose.connection.db;

  console.log(`\n=== READ-ONLY reconciliation trace for barcode ${code} ===\n`);

  /* ------------------------------------------------------ barcode rows -- */
  const exact = new RegExp('^' + esc(code) + '$', 'i');
  const units = await db.collection('barcodeLabel').find({
    $or: [
      { barcodeNo: exact },
      { barcodeGenerated: exact },
      { oldBarcode: exact },
    ],
  }).toArray();

  if (!units.length) {
    console.log(`No BarcodeLabel row found for ${code}.`);
    await mongoose.disconnect();
    return;
  }

  console.log(`Found ${units.length} BarcodeLabel row(s):`);
  for (const u of units) {
    console.log(JSON.stringify({
      _id: String(u._id),
      barcodeNo: u.barcodeNo || '',
      barcodeGenerated: u.barcodeGenerated || '',
      oldBarcode: u.oldBarcode || '',
      status: u.status || '',
      itemId: u.itemId ? String(u.itemId) : '',
      itemCode: u.itemCode || '',
      itemName: u.itemName || '',
      businessId: u.businessId ? String(u.businessId) : '',
      companyId: u.companyId ? String(u.companyId) : '',
      currentBusinessId: u.currentBusinessId ? String(u.currentBusinessId) : '',
      originLocationId: u.locationId || '',          // generation location (immutable)
      currentLocationId: u.currentLocationId ? String(u.currentLocationId) : '',
      grcId: u.grcId ? String(u.grcId) : '',
      grcNo: u.grcNo || '',
      grcDate: at(u.stockDate || u.grcDate),
      qty: u.qty ?? '',
      qtyNum: u.qtyNum ?? null,
      receivedQty: u.receivedQty ?? '',
      receivedQtyNum: u.receivedQtyNum ?? null,
      stockAge: u.stockAge ?? null,
      source: u.source || '',
      createdAt: at(u.createdAt),
      updatedAt: at(u.updatedAt),
    }, null, 2));
  }

  const unit = units.find((u) => String(u.status) === 'IN_STOCK') || units[0];
  const unitId = unit._id;
  const barcodeNo = String(unit.barcodeNo || unit.barcodeGenerated || code);
  console.log(`\nTracing primary row ${String(unitId)} (barcodeNo=${barcodeNo}, status=${unit.status || ''}).\n`);

  /* ------------------------------------------------------------ names -- */
  const ids = [...new Set([
    unit.businessId, unit.companyId, unit.currentBusinessId,
    unit.locationId, unit.currentLocationId,
  ].filter(Boolean).map(String))];

  const businesses = await db.collection('business').find({
    _id: { $in: ids.map(objId).filter(Boolean) },
  }).project({ name: 1, businessPrintName: 1 }).toArray();
  const bizName = new Map(businesses.map((b) => [String(b._id), b.name || b.businessPrintName || String(b._id)]));

  const locations = await db.collection('companylocation').find({
    _id: { $in: ids.map(objId).filter(Boolean) },
  }).project({ name: 1, businessId: 1 }).toArray();
  const locById = new Map(locations.map((l) => [String(l._id), l]));
  const locName = (id) => {
    if (!id) return '-';
    const l = locById.get(String(id));
    return l ? (l.name || String(id)) : String(id);
  };

  /* -------------------------------------------------------------- GRC -- */
  let grc = null;
  if (unit.grcId && objId(unit.grcId)) {
    grc = await db.collection('grc').findOne({ _id: objId(unit.grcId) });
  }
  if (!grc && unit.grcNo) {
    const q = { grcNumber: String(unit.grcNo) };
    if (unit.businessId && objId(unit.businessId)) q.businessId = objId(unit.businessId);
    grc = await db.collection('grc').findOne(q);
  }
  console.log('--- GRC -------------------------------------------------------------');
  if (!grc) {
    console.log('No GRC document resolved for this barcode.');
  } else {
    console.log(JSON.stringify({
      _id: String(grc._id),
      grcNumber: grc.grcNumber || '',
      grcDate: at(grc.grcDate),
      businessId: grc.businessId ? String(grc.businessId) : '',
      businessName: bizName.get(String(grc.businessId)) || '',
      locationId: grc.locationId ? String(grc.locationId) : '',
      locationName: locName(grc.locationId),
      supplierId: grc.supplierId ? String(grc.supplierId) : '',
      createdAt: at(grc.createdAt),
    }, null, 2));
  }

  /* -------------------------------------------------------- movements -- */
  const mvOr = [{ barcodeId: unitId }, { barcodeNo: exact }];
  const movements = await db.collection('stockmovement').find({ $or: mvOr })
    .sort({ at: 1, createdAt: 1, _id: 1 }).toArray();

  const movLocIds = [...new Set(movements.flatMap((m) => [m.fromLocationId, m.toLocationId]).filter(Boolean).map(String))];
  const extraLocs = await db.collection('companylocation').find({
    _id: { $in: movLocIds.map(objId).filter(Boolean) },
  }).project({ name: 1 }).toArray();
  extraLocs.forEach((l) => locById.set(String(l._id), l));

  console.log('\n--- StockMovement ledger -------------------------------------------');
  let balance = 0;
  let receipts = 0;
  let issues = 0;
  movements.forEach((m, i) => {
    const qty = n(m.qty);
    const inward = qty > 0 ? qty : 0;
    const outward = qty < 0 ? Math.abs(qty) : 0;
    receipts += inward;
    issues += outward;
    balance = Math.round((balance + qty) * 100) / 100;
    console.log([
      `${String(i + 1).padStart(2, '0')}.`,
      at(m.at || m.createdAt),
      String(m.type || '').padEnd(20),
      `qty=${String(qty).padStart(4)}`,
      `in=${String(inward).padStart(3)}`,
      `out=${String(outward).padStart(3)}`,
      `bal=${String(balance).padStart(4)}`,
      `ref=${m.refModel || ''}:${m.refNo || ''}`,
      `${locName(m.fromLocationId)} -> ${locName(m.toLocationId)}`,
      m.reason ? `reason="${m.reason}"` : '',
      m.userName ? `by=${m.userName}` : '',
    ].filter(Boolean).join(' '));
  });
  if (!movements.length) console.log('(no stock movements found)');

  const ledgerBalance = Math.round(balance * 100) / 100;
  console.log(`\nLedger totals: receipts=${receipts}, issues=${issues}, closing balance=${ledgerBalance}`);

  /* ------------------------------------------- duplicate detection ----- */
  const seen = new Map();
  const dupes = [];
  for (const m of movements) {
    const key = [m.type, m.refNo || '', m.refId ? String(m.refId) : '', n(m.qty), at(m.at).slice(0, 10)].join('|');
    if (seen.has(key)) dupes.push({ key, firstId: String(seen.get(key)), secondId: String(m._id) });
    else seen.set(key, m._id);
  }
  console.log(dupes.length ? `Possible duplicate movement rows: ${JSON.stringify(dupes)}` : 'No duplicate movement rows detected.');

  /* ------------------------------------------------- related documents -- */
  console.log('\n--- Related documents (via movement refs) ------------------------');
  const refs = new Map();
  for (const m of movements) {
    if (m.refModel && m.refId && objId(m.refId)) refs.set(`${m.refModel}:${String(m.refId)}`, m);
  }
  if (!refs.size) console.log('(movements carry no refModel/refId)');
  for (const [key, m] of refs) {
    const coll = String(m.refModel);
    let doc = null;
    try {
      doc = await db.collection(coll).findOne({ _id: objId(m.refId) });
    } catch { /* unknown collection */ }
    if (!doc) { console.log(`${key} -> referenced document not found in collection "${coll}"`); continue; }
    const brief = {
      ref: key,
      movementTypes: [...new Set(movements.filter((x) => String(x.refId) === String(m.refId)).map((x) => x.type))],
      docNo: doc.invoiceNo || doc.billNo || doc.returnNo || doc.grcNumber || doc.challanNo
        || doc.transferNo || doc.packetNo || doc.docNo || doc.voucherNo || '',
      date: at(doc.date || doc.invoiceDate || doc.grcDate || doc.createdAt),
      status: doc.status || '',
      locationId: doc.locationId ? String(doc.locationId) : '',
      locationName: locName(doc.locationId),
      fromLocationId: doc.fromLocationId ? String(doc.fromLocationId) : '',
      toLocationId: doc.toLocationId ? String(doc.toLocationId) : '',
      total: doc.total ?? doc.grandTotal ?? doc.netAmount ?? doc.totalAmount ?? '',
    };
    console.log(JSON.stringify(brief));
  }

  /* ----------------------------------------------- direct doc lookups -- */
  console.log('\n--- Documents mentioning this barcode ----------------------------');
  const like = { $regex: exact };
  const directQueries = [
    ['stocktransfer', { $or: [{ 'lines.barcodeNo': like }, { 'lines.barcodeId': unitId }] }],
    ['deliverychallan', { $or: [{ 'items.barcodeNo': like }, { 'items.barcodeId': unitId }] }],
    ['posinvoice', { 'items.barcodeNo': like }],
    ['posreturn', { 'items.barcodeNo': like }],
    ['salesinvoice', { 'items.barcodeNo': like }],
    ['salesreturn', { 'items.barcodeNo': like }],
  ];
  for (const [coll, query] of directQueries) {
    let rows = [];
    try {
      rows = await db.collection(coll).find(query).limit(20).toArray();
    } catch { /* collection may not exist */ }
    if (!rows.length) continue;
    console.log(`\n[${coll}] ${rows.length} row(s):`);
    for (const row of rows) {
      console.log(JSON.stringify({
        _id: String(row._id),
        docNo: row.invoiceNo || row.billNo || row.returnNo || row.challanNo || row.transferNo
          || row.packetNo || row.docNo || '',
        date: at(row.date || row.invoiceDate || row.createdAt),
        status: row.status || '',
        locationId: row.locationId ? String(row.locationId) : '',
        locationName: locName(row.locationId),
        fromLocationId: row.fromLocationId ? String(row.fromLocationId) : '',
        toLocationId: row.toLocationId ? String(row.toLocationId) : '',
        total: row.total ?? row.grandTotal ?? row.netAmount ?? row.totalAmount ?? '',
      }));
    }
  }

  /* -------------------------------------------------------- audit log -- */
  const audit = await db.collection('barcodeauditlog').find({
    $or: [{ unitId }, { barcodeNo: exact }],
  }).sort({ changedAt: -1 }).limit(100).toArray();
  console.log('\n--- Barcode audit log --------------------------------------------');
  if (!audit.length) console.log('(no audit rows)');
  for (const a of audit) {
    console.log(`${at(a.changedAt)} ${a.fieldLabel || a.field}: "${a.oldValue ?? ''}" -> "${a.newValue ?? ''}" by ${a.changedByName || a.changedByEmail || ''}${a.reason ? ` (${a.reason})` : ''}`);
  }

  /* ---------------------------------------------------- reconciliation -- */
  const storedStatus = String(unit.status || '');
  const storedQty = unit.qtyNum !== undefined && unit.qtyNum !== null ? n(unit.qtyNum) : n(unit.qty);
  const availableQty = storedStatus === 'SOLD' ? 0 : storedQty;
  const originalQty = unit.receivedQtyNum !== undefined && unit.receivedQtyNum !== null
    ? n(unit.receivedQtyNum)
    : (unit.receivedQty !== undefined && String(unit.receivedQty).trim() !== '' ? n(unit.receivedQty) : storedQty);

  const originLocationId = String(unit.locationId || grc?.locationId || '');
  const originCompanyId = String(grc?.businessId || unit.companyId || unit.currentBusinessId || unit.businessId || '');
  const currentLocationId = String(unit.currentLocationId || unit.locationId || '');
  const currentCompanyId = String(unit.companyId || unit.currentBusinessId || unit.businessId || '');

  const balanceMismatch = movements.length > 0 && Math.abs(ledgerBalance - availableQty) > 1e-6;
  const statusMismatch = storedStatus === 'IN_STOCK' && availableQty <= 0;
  const hasPosSale = movements.some((m) => m.type === 'POS_OUT');
  const hasPosReturn = movements.some((m) => m.type === 'POS_RETURN_IN');

  console.log('\n=== RECONCILIATION ===');
  console.log(JSON.stringify({
    barcode: barcodeNo,
    storedStatus,
    storedQty,
    availableQty,
    originalQty,
    ledger: { rows: movements.length, receipts, issues, closingBalance: ledgerBalance },
    balanceMismatch,
    statusMismatch,
    posSaleRows: movements.filter((m) => m.type === 'POS_OUT').length,
    posReturnRows: movements.filter((m) => m.type === 'POS_RETURN_IN').length,
    hasPosSale,
    hasPosReturn,
    origin: {
      companyId: originCompanyId,
      companyName: bizName.get(originCompanyId) || '',
      locationId: originLocationId,
      locationName: locName(originLocationId),
      unitLocationId: String(unit.locationId || ''),
      grcLocationId: grc?.locationId ? String(grc.locationId) : '',
    },
    current: {
      companyId: currentCompanyId,
      companyName: bizName.get(currentCompanyId) || '',
      locationId: currentLocationId,
      locationName: locName(currentLocationId),
    },
    originDiffersFromCurrent: originLocationId !== currentLocationId || originCompanyId !== currentCompanyId,
  }, null, 2));

  console.log('\n=== VERDICT ===');
  if (!movements.length) {
    console.log('No ledger rows exist for this barcode - the stored status/qty cannot be verified from movements.');
  } else if (!balanceMismatch && !statusMismatch) {
    console.log('Consistent: the stored quantity matches the ledger closing balance.');
  } else {
    if (balanceMismatch) {
      console.log(`MISMATCH: stored available quantity is ${availableQty} but the ledger closes at ${ledgerBalance} (receipts ${receipts}, issues ${issues}).`);
    }
    if (statusMismatch) {
      console.log('STATUS MISMATCH: barcode is marked IN_STOCK while its available quantity is 0.');
    }
    if (hasPosSale && hasPosReturn) {
      console.log('A POS sale and a POS return both exist for this barcode - check whether the return was received back into stock or whether the barcode should remain SOLD/returned.');
    }
    if (dupes.length) {
      console.log('Duplicate-looking movement rows exist (see above) - a repeated movement could explain the ledger difference.');
    }
    console.log('No database correction was performed by this script.');
  }

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  try { await mongoose.disconnect(); } catch { /* ignore */ }
  process.exit(1);
});

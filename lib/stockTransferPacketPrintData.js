/* Data for the Stock Transfer Packet print document.

   Everything comes from the StockTransfer id passed by the listing action.
   No current business/location selection and no "latest transaction" query is
   involved, so an old transfer always prints its own saved details. */

import mongoose from 'mongoose';
import dbConnect from '@/lib/db';
import StockTransfer from '@/models/StockTransfer';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { AuthzError, canUseLocation } from '@/lib/rbac';
import { getSessionLocationAccess } from '@/lib/locationAccess';
import { screenDenial } from '@/lib/screenPermission';
import { STOCK_TRANSFER_SCREEN } from '@/lib/roles';

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const objectId = (value) => (
  value && mongoose.Types.ObjectId.isValid(String(value)) ? new mongoose.Types.ObjectId(String(value)) : null
);

const barcodeKey = (value) => clean(value).toUpperCase();

function priceOrNull(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function barcodeIdentityMatch(value) {
  return new RegExp(`^\\s*${clean(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
}

export function buildPrintableStockTransferLines(sourceLines, barcodeRows = []) {
  const rowsById = new Map(barcodeRows.map((row) => [String(row._id), row]));
  const rowsByCode = new Map();
  for (const row of barcodeRows) {
    for (const code of [row.barcodeNo, row.barcodeGenerated, row.oldBarcode]) {
      const key = barcodeKey(code);
      if (key && !rowsByCode.has(key)) rowsByCode.set(key, row);
    }
  }

  return (Array.isArray(sourceLines) ? sourceLines : []).map((line, index) => {
    const savedRsp = priceOrNull(line.rsp);
    const barcodeRow = rowsById.get(String(line.barcodeId || ''))
      || rowsByCode.get(barcodeKey(line.barcodeNo));
    return {
      sn: index + 1,
      barcodeNo: clean(line.barcodeNo) || clean(barcodeRow?.barcodeNo) || '-',
      itemCode: clean(line.itemCode) || clean(line.barcodeNo) || '-',
      itemName: clean(line.itemName) || clean(line.description) || '-',
      /* Saved line description first; older transfers rely on the barcode row. */
      description: clean(line.description)
        || clean(barcodeRow?.printDescription)
        || clean(barcodeRow?.supplierDescription)
        || clean(line.itemName) || '-',
      hsn: clean(line.hsn) || clean(barcodeRow?.hsn) || '-',
      gst: num(line.gst) ? num(line.gst) : '',
      uom: printableUom(line),
      qty: num(line.qty),
      /* `rate` is the transfer cost snapshot; it must never be used for RSP.
         BarcodeLabel.retailPrice is the ERP's authoritative RSP field. */
      rsp: savedRsp ?? priceOrNull(barcodeRow?.retailPrice),
    };
  });
}

async function lookupSide(db, { locationId, locationName, address, gstn, savedFirst }) {
  const id = objectId(locationId);
  const location = id ? await db.collection('companylocation').findOne({ _id: id }) : null;
  const businessId = objectId(location?.businessId);

  /* The business name belongs to the business, not to the location. Older
     printers stored the branch name on the location as businessPrintName. */
  let business = null;
  if (businessId) business = await db.collection('business').findOne({ _id: businessId });

  const lines = [clean(location?.addressLine1), clean(location?.addressLine2)].filter(Boolean);
  const saved = clean(address);
  /* If the master has line-level address fields, don't print the city twice
     inside Address; older documents only have the single copied address. */
  const addressLine = (savedFirst && saved) || (lines.length ? lines.join(', ') : saved);

  return {
    businessName: (savedFirst && clean(business?.businessPrintName)) || clean(business?.name) || clean(location?.businessPrintName) || clean(locationName) || '-',
    locationName: (savedFirst && clean(locationName)) || clean(location?.name) || clean(locationName) || '-',
    address: addressLine || '-',
    addressLine1: clean(location?.addressLine1),
    addressLine2: clean(location?.addressLine2),
    city: clean(location?.city) || '-',
    state: clean(location?.state) || '-',
    pinCode: clean(location?.zipCode) || '-',
    phone: clean(location?.mobile) || clean(location?.alternateContactNumber)
      || clean(business?.mobile) || clean(business?.alternateContactNumber) || '',
    gstin: clean(gstn) || clean(location?.gstin) || '-',
  };
}

const printableUom = (line) => {
  const raw = clean(line?.uom);
  const type = clean(line?.uomType).toUpperCase();
  if (raw && !/^\d+$/.test(raw)) return raw;
  if (type === 'MTR') return 'Mtr';
  if (type === 'PC') return 'Pc(s)';
  return type || raw || '-';
};

export async function loadStockTransferPacketPrintData(id, { preparedBy = '', transfer = null, challan = false } = {}) {
  if (!objectId(id)) return null;
  await dbConnect();
  const doc = transfer || await StockTransfer.findById(id).lean();
  if (!doc) return null;

  const db = mongoose.connection.db;
  const [from, to] = await Promise.all([
    lookupSide(db, {
      locationId: doc.fromLocationId,
      locationName: doc.fromLocationName,
      address: doc.fromAddress,
      gstn: doc.fromGstn,
      savedFirst: challan,
    }),
    lookupSide(db, {
      locationId: doc.toLocationId,
      locationName: doc.toLocationName,
      address: doc.toAddress,
      gstn: doc.toGstn,
      savedFirst: challan,
    }),
  ]);

  const sourceLines = Array.isArray(doc.lines) ? doc.lines : [];
  const barcodeIds = sourceLines.map((line) => objectId(line.barcodeId)).filter(Boolean);
  const barcodeCodes = [...new Set(sourceLines.map((line) => clean(line.barcodeNo)).filter(Boolean))];
  const barcodeConditions = [];
  if (barcodeIds.length) barcodeConditions.push({ _id: { $in: barcodeIds } });
  if (barcodeCodes.length) {
    const patterns = barcodeCodes.map(barcodeIdentityMatch);
    barcodeConditions.push(
      { barcodeNo: { $in: patterns } },
      { barcodeGenerated: { $in: patterns } },
      { oldBarcode: { $in: patterns } },
    );
  }
  const barcodeRows = barcodeConditions.length
    ? await BarcodeLabel.find({
      $and: [
        { $or: barcodeConditions },
        {
          $or: [
            { businessId: String(doc.businessId || '') },
            { businessId: '' },
            { businessId: { $exists: false } },
          ],
        },
      ],
    })
      .select('_id barcodeNo barcodeGenerated oldBarcode retailPrice currentLocationId hsn printDescription supplierDescription')
      .lean()
    : [];
  const orderedBarcodeRows = barcodeRows.sort((a, b) => {
    const aAtSource = String(a.currentLocationId || '') === String(doc.fromLocationId || '');
    const bAtSource = String(b.currentLocationId || '') === String(doc.fromLocationId || '');
    return Number(bAtSource) - Number(aAtSource);
  });
  const lines = buildPrintableStockTransferLines(sourceLines, orderedBarcodeRows);
  if (challan) return {
    from, to, transferNo: clean(doc.transferNo) || String(doc._id),
    transferDate: doc.transferDate || doc.submittedAt || doc.createdAt,
    status: doc.status, submittedBy: doc.submittedBy, submittedAt: doc.submittedAt,
    receivedBy: doc.receivedBy, receivedAt: doc.receivedAt,
    waybill: doc.waybill, remarks: doc.remarks,
    referenceNo: clean(doc.waybill) || clean(doc.ecomReference) || '',
    lines: lines.map((line, index) => {
      const saved = sourceLines[index];
      const fallbackDescription = line.description && line.description !== '-' ? line.description : line.itemName;
      return {
        ...line,
        description: clean(saved.description) || fallbackDescription,
        remarks: clean(saved.remarks),
        uomType: clean(saved.uomType).toUpperCase(), batchType: saved.batchType,
        received: saved.received ?? (['RECEIVED', 'COMPLETED'].includes(doc.status) && !saved.returned),
        receivedBy: saved.receivedBy, receivedAt: saved.receivedAt,
        returned: Boolean(saved.returned), returnAccepted: Boolean(saved.returnAccepted),
      };
    }),
  };

  return {
    transferId: String(doc._id),
    fromLocationId: doc.fromLocationId ? String(doc.fromLocationId) : null,
    toLocationId: doc.toLocationId ? String(doc.toLocationId) : null,
    packetNo: clean(doc.transferNo) || String(doc._id),
    packetDate: doc.transferDate || doc.createdAt || null,
    /* Packet Note is the saved transfer remark/waybill note, not generated
       text: historical documents must print what was actually recorded. */
    packetNote: clean(doc.remarks) || clean(doc.waybill) || '-',
    from,
    to,
    lines,
    totalQty: lines.reduce((sum, line) => sum + line.qty, 0),
    preparedBy: clean(preparedBy) || clean(doc.submittedBy) || '-',
    sourceLocationName: from.locationName,
  };
}

export async function assertStockTransferChallanAccess(session, doc) {
  const access = await getSessionLocationAccess(session);
  if (access.unrestricted) return;
  const ends = [doc.fromLocationId, doc.toLocationId].filter(Boolean).map(String);
  const assignments = access.allowedLocations.filter(location => ends.includes(location.locationId));
  if (!assignments.length) throw new AuthzError(403, 'This transfer does not involve your assigned location.', 'WRONG_LOCATION');
  for (const { businessId } of assignments) {
    if (!businessId) continue;
    if (!(await screenDenial({ session, screen: STOCK_TRANSFER_SCREEN, action: 'read', businessId }))) return;
  }
  throw new AuthzError(403, 'You do not have permission to read stock transfers at this location.', 'SCREEN_FORBIDDEN');
}

export async function loadStockTransferChallan(id, session) {
  if (!objectId(id)) return null;
  await dbConnect();
  const transfer = await StockTransfer.findById(id).lean();
  if (!transfer) return null;
  await assertStockTransferChallanAccess(session, transfer);
  return loadStockTransferPacketPrintData(id, { transfer, challan: true });
}

/* The id is guessable, so printing checks the same two-ended location rule
   the transfer detail API uses: a user may print if either end is theirs. */
export async function loadPrintableStockTransfer(id, session) {
  const payload = await loadStockTransferPacketPrintData(id, {
    preparedBy: session?.name || session?.email || '',
  });
  if (!payload) return null;
  const mine = canUseLocation(session, payload.fromLocationId) || canUseLocation(session, payload.toLocationId);
  if (!mine) throw new AuthzError(403, 'This transfer does not involve your location.', 'WRONG_LOCATION');
  return payload;
}

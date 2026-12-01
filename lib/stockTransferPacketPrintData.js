/* Data for the Stock Transfer Packet print document.

   Everything comes from the StockTransfer id passed by the listing action.
   No current business/location selection and no "latest transaction" query is
   involved, so an old transfer always prints its own saved details. */

import mongoose from 'mongoose';
import dbConnect from '@/lib/db';
import StockTransfer from '@/models/StockTransfer';
import { AuthzError, canUseLocation } from '@/lib/rbac';

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const objectId = (value) => (
  value && mongoose.Types.ObjectId.isValid(String(value)) ? new mongoose.Types.ObjectId(String(value)) : null
);

async function lookupSide(db, { locationId, locationName, address, gstn }) {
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
  const addressLine = lines.length ? lines.join(', ') : saved;

  return {
    businessName: clean(business?.name) || clean(location?.businessPrintName) || clean(locationName) || '-',
    locationName: clean(location?.name) || clean(locationName) || '-',
    address: addressLine || '-',
    city: clean(location?.city) || '-',
    state: clean(location?.state) || '-',
    pinCode: clean(location?.zipCode) || '-',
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

export async function loadStockTransferPacketPrintData(id, { preparedBy = '' } = {}) {
  if (!objectId(id)) return null;
  await dbConnect();
  const doc = await StockTransfer.findById(id).lean();
  if (!doc) return null;

  const db = mongoose.connection.db;
  const [from, to] = await Promise.all([
    lookupSide(db, {
      locationId: doc.fromLocationId,
      locationName: doc.fromLocationName,
      address: doc.fromAddress,
      gstn: doc.fromGstn,
    }),
    lookupSide(db, {
      locationId: doc.toLocationId,
      locationName: doc.toLocationName,
      address: doc.toAddress,
      gstn: doc.toGstn,
    }),
  ]);

  const lines = (Array.isArray(doc.lines) ? doc.lines : []).map((line, index) => ({
    sn: index + 1,
    itemCode: clean(line.itemCode) || clean(line.barcodeNo) || '-',
    itemName: clean(line.itemName) || clean(line.description) || '-',
    hsn: clean(line.hsn) || '-',
    gst: num(line.gst) ? num(line.gst) : '',
    uom: printableUom(line),
    qty: num(line.qty),
    rate: num(line.rate),
  }));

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

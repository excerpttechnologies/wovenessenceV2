import { isValidObjectId } from 'mongoose';
import StoreDeliveryChallan, { DC_STATUS, RECEIVING_STATUS } from '@/models/StoreDeliveryChallan';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';

export const PENDING_DC_STOCK = 'PENDING_DC_STOCK';
export const PENDING_DC_MESSAGE = 'Stock is pending purchase acceptance. Please accept the Delivery Challan before billing this item.';

export function stockLocation(row) {
  return String(row.currentLocationId || row.storeDestinationLocationId || row.locationId || '');
}

export async function blockedInterStoreStock(rows, session = null) {
  const legacy = rows.filter(row => !row.storeReceiptState && row.storeInvoiceId);
  const ids = [...new Set(legacy.map(row => String(row.storeChallanId || '')).filter(isValidObjectId))];
  const challans = ids.length ? await StoreDeliveryChallan.find({ _id: { $in: ids } })
    .select('receivingStatus status postingStage').session(session).lean() : [];
  const acceptedChallans = new Set(challans.filter(dc => dc.receivingStatus === RECEIVING_STATUS.ACCEPTED
    || (dc.status === DC_STATUS.RECEIVED && dc.postingStage !== 'invoice' && dc.receivingStatus !== RECEIVING_STATUS.REJECTED))
    .map(dc => String(dc._id)));
  // A subsequent invoice can put a previously accepted challan back into pending.
  const priorIds = [...new Set(legacy.filter(row => !acceptedChallans.has(String(row.storeChallanId)))
    .map(row => String(row.storeInvoiceId)).filter(isValidObjectId))];
  const priorInvoices = priorIds.length ? await StoreSalesInvoice.find({
    _id: { $in: priorIds }, receivingStatus: RECEIVING_STATUS.ACCEPTED, status: { $ne: 'cancelled' },
  }).select('_id').session(session).lean() : [];
  const acceptedInvoices = new Set(priorInvoices.map(invoice => String(invoice._id)));
  return new Set(rows.filter(row => {
    if (row.storeReceiptState) return row.storeReceiptState !== 'accepted';
    if (!row.storeInvoiceId) return false;
    return !acceptedChallans.has(String(row.storeChallanId)) && !acceptedInvoices.has(String(row.storeInvoiceId));
  }).map(row => String(row._id)));
}

import { Types } from 'mongoose';
import dbConnect from '@/lib/db';
import IcDeliveryChallan from '@/models/IcDeliveryChallan';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { withdrawReceivedStock, IcStockError } from '@/lib/icStock';
import StockMovement, { MOVEMENT_TYPES } from '@/models/StockMovement';

/* /api/ic-receive-delivery-challan/<id> - update and delete received delivery challans.

   This handles editing and deletion of RECEIVED delivery challans. These are
   more sensitive than outgoing challans because receiving moves stock into the
   destination location, and that stock may have already been sold or
   transferred downstream.

   PUT  - Edit safe fields only (transport, remarks, etc). Items/quantities
          cannot be edited if stock has been consumed.
   DELETE - Soft delete with stock withdrawal. Only permitted if received
            stock has not been consumed downstream. */

const IC_RDC = {
  screen: SCREENS.IC_RECEIVE_DELIVERY_CHALLAN,
  label: 'incoming inter company challans',
};

const json = (d, s = 200) => Response.json(d, { status: s });

/* Check if received stock has been consumed downstream.
   
   This queries StockMovement to see if any of the received stock has been
   sold, transferred, or otherwise consumed after receiving. If so, the
   received DC cannot be safely deleted without creating stock inconsistencies. */
async function hasDownstreamConsumption(challanId) {
  const count = await StockMovement.countDocuments({
    refModel: 'icDeliveryChallan',
    refId: challanId,
    type: { $nin: [MOVEMENT_TYPES.TRANSFER_IN, MOVEMENT_TYPES.TRANSFER_RETURN_OUT] },
    at: { $exists: true },
  });
  return count > 0;
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  const existing = await IcDeliveryChallan.findById(id)
    .select('dcNo dcDate businessId locationId toBusinessId toLocationId receivedAt deletedAt returns returnRequests icSalesInvoiceId items remarks transportDetails vehicleNo driverName driverContact')
    .lean();
  
  if (!existing) return json({ error: 'Not found' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, existing, {
    locationKeys: ['locationId', 'toLocationId'],
  });
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...IC_RDC, action: PERM.UPDATE, businessId: body.business || existing.toBusinessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (existing.deletedAt) {
    return json({ error: 'This Receive Delivery Challan is already deleted or cancelled.' }, 409);
  }

  if (!existing.receivedAt) {
    return json({ error: 'This Delivery Challan has not been received yet. Use the Approve button to receive it first.' }, 409);
  }

  if (existing.icSalesInvoiceId) {
    return json(
      { error: 'This Receive Delivery Challan cannot be edited because it is linked to a Sales Invoice.' },
      409
    );
  }

  if ((Array.isArray(existing.returns) && existing.returns.length)
    || (Array.isArray(existing.returnRequests) && existing.returnRequests.some((r) => r?.status === 'approved' || r?.status === 'pending'))) {
    return json(
      { error: 'This Receive Delivery Challan cannot be edited because it has associated returns or return requests.' },
      409
    );
  }

  /* Only safe fields can be edited - fields that don't affect stock or
     accounting. Items, quantities, businesses, and locations are locked. */
  const updateDoc = {
    remarks: String(body.data?.remarks || '').trim(),
    transportDetails: String(body.data?.transportDetails || '').trim(),
    vehicleNo: String(body.data?.vehicleNo || '').trim(),
    driverName: String(body.data?.driverName || '').trim(),
    driverContact: String(body.data?.driverContact || '').trim(),
    editHistory: [
      ...(Array.isArray(existing.editHistory) ? existing.editHistory : []),
      {
        editedAt: new Date(),
        editedBy: session?.name || session?.email || '',
        changes: {
          remarks: { from: existing.remarks, to: body.data?.remarks },
          transportDetails: { from: existing.transportDetails, to: body.data?.transportDetails },
          vehicleNo: { from: existing.vehicleNo, to: body.data?.vehicleNo },
          driverName: { from: existing.driverName, to: body.data?.driverName },
          driverContact: { from: existing.driverContact, to: body.data?.driverContact },
        },
      },
    ],
  };

  const updated = await IcDeliveryChallan.findByIdAndUpdate(id, updateDoc, { new: true, runValidators: true });
  if (!updated) return json({ error: 'Not found' }, 404);

  return json({ ok: true, id, message: 'Receive Delivery Challan updated successfully.' });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  const existing = await IcDeliveryChallan.findById(id)
    .select('dcNo dcDate businessId locationId toBusinessId toLocationId finYear receivedAt deletedAt returns returnRequests icSalesInvoiceId items totalQty')
    .lean();
  
  if (!existing) return json({ ok: true });

  const locDenied = await assertDocumentLocationAccess(session, existing, {
    locationKeys: ['locationId', 'toLocationId'],
  });
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...IC_RDC, action: PERM.DELETE, businessId: body.business || existing.toBusinessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (!existing.receivedAt) {
    return json({ error: 'This Delivery Challan has not been received yet. Only received challans can be deleted from this screen.' }, 409);
  }

  if (existing.icSalesInvoiceId) {
    return json(
      { error: 'This Receive Delivery Challan cannot be deleted because it is linked to a Sales Invoice. Delete the invoice first.' },
      409
    );
  }

  if ((Array.isArray(existing.returns) && existing.returns.length)
    || (Array.isArray(existing.returnRequests) && existing.returnRequests.some((r) => r?.status === 'approved' || r?.status === 'pending'))) {
    return json(
      { error: 'This Receive Delivery Challan cannot be deleted because it has associated returns or return requests. Complete or cancel those first.' },
      409
    );
  }

  /* Check if the received stock has been consumed downstream (sold,
     transferred, etc). If so, deletion would create negative stock or
     orphaned transactions. */
  const hasDownstream = await hasDownstreamConsumption(existing._id);
  if (hasDownstream) {
    return json(
      { error: 'Cannot delete this Receive Delivery Challan because part of its received stock has already been used in downstream transactions (sales, transfers, etc). Stock reversal is not safe.' },
      409
    );
  }

  if (existing.deletedAt) {
    return json({ ok: true, message: 'Receive Delivery Challan deleted successfully' });
  }

  /* Soft delete the challan */
  let reason = '';
  try {
    const bodyData = await req.json();
    reason = String(bodyData?.reason || '').trim();
  } catch {
    reason = '';
  }

  const cancelled = await IcDeliveryChallan.findOneAndUpdate(
    {
      _id: id,
      deletedAt: null,
      receivedAt: { $ne: null },
      icSalesInvoiceId: null,
    },
    {
      $set: {
        deletedAt: new Date(),
        deletedBy: session?.name || session?.email || '',
        deleteReason: reason,
      },
    },
    { new: true }
  ).lean();

  if (!cancelled) {
    return json({ ok: true, message: 'Receive Delivery Challan deleted successfully' });
  }

  /* Withdraw the received stock from the destination location.
     
     This reverses the stock movement that was created when the challan was
     received. The items are withdrawn from the destination (toBusinessId,
     toLocationId) and the ledger is updated accordingly.
     
     If stock withdrawal fails (e.g., not enough stock remaining), the
     deletion is rolled back. */
  try {
    const lines = (Array.isArray(cancelled.items) ? cancelled.items : []).map(line => ({
      barcodeNo: line.barcodeNo || '',
      itemName: line.itemName || '',
      qty: Number(line.qty) || 0,
      unitRate: Number(line.transferRate ?? line.unitRate) || 0,
      returnAmount: Math.round((Number(line.transferRate ?? line.unitRate) || 0) * (Number(line.qty) || 0) * 100) / 100,
    }));

    await withdrawReceivedStock({ 
      challan: cancelled, 
      asked: lines,
    });

    /* Write ledger entries for the stock withdrawal */
    const now = new Date();
    const ledgerEntries = lines.map(line => ({
      businessId: cancelled.toBusinessId || null,
      finYear: cancelled.finYear || '',
      type: MOVEMENT_TYPES.TRANSFER_RETURN_OUT,
      barcodeNo: line.barcodeNo,
      itemName: line.itemName,
      qty: -line.qty,
      fromLocationId: cancelled.toLocationId || null,
      toLocationId: cancelled.locationId || null,
      refModel: 'icDeliveryChallan',
      refId: cancelled._id || null,
      refNo: cancelled.dcNo || '',
      reason: 'Inter company receive delivery challan deletion reversal',
      userName: session?.name || '',
      userEmail: session?.email || '',
      at: now,
    }));

    if (ledgerEntries.length) {
      await StockMovement.insertMany(ledgerEntries, { ordered: false });
    }
  } catch (err) {
    /* Stock withdrawal failed - roll back the deletion */
    await IcDeliveryChallan.findByIdAndUpdate(id, {
      $set: { deletedAt: null, deletedBy: '', deleteReason: '' },
    });
    
    if (err instanceof IcStockError) {
      return json({ error: err.message }, err.status);
    }
    return json({ 
      error: 'Could not withdraw the received stock. The deletion has been rolled back. Please check if the stock is still available at the destination location.' 
    }, 500);
  }

  return json({ ok: true, message: 'Receive Delivery Challan deleted successfully. Received stock has been withdrawn from the destination location.' });
}

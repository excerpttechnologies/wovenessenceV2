import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import StoreDeliveryChallan from '@/models/StoreDeliveryChallan';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { effectiveGstinOf } from '@/lib/storeLocations';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { storeInvoiceAcknowledgement } from '@/lib/storeDocumentView';
import { enrichSalesReturnItemsWithInvoices } from '@/lib/salesReturnInvoiceLookup';
import { withTransaction } from '@/lib/inventory';
import { cancelSalesReturnById } from '@/lib/interStoreRdc';
import { InterStoreWorkflowError } from '@/lib/interStoreWorkflow';

/* /api/is-sales-return/<id> - read one, cancel/delete one (RDC-backed non-IRN).

   Cancelling an eligible RDC-backed Warehouse Sales Return releases all linked
   RDC allocations back to `sales_return_pending`, cancels the auto-generated
   branch Purchase Return, reverses `returnedQty` on referenced original
   Sales/Purchase Invoice lines, and reverses any profit-sharing journals.
   Physical barcode stock is NOT moved (stock moved on RDC Accept). Document
   numbers are never reused, and IRN-issued returns cannot be deleted directly. */

const SCREEN = { screen: SCREENS.IS_SALES_RETURN, label: 'inter store sales returns' };
const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ doc: null }, 404);

  await dbConnect();
  const doc = await StoreSalesReturn.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  const locDenied = await assertDocumentLocationAccess(session, doc, {
    locationKeys: ['locationId', 'toLocationId', 'fromLocationId'],
  });
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...SCREEN, action: PERM.READ, businessId: doc.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const [whBiz, whLoc, retLoc] = await Promise.all([
    doc.businessId ? Business.findById(doc.businessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile alternateContactNumber').lean() : null,
    doc.locationId ? CompanyLocation.findById(doc.locationId).select('name gstin addressLine1 addressLine2 city state zipCode mobile alternateContactNumber').lean() : null,
    (doc.returningLocationId || doc.fromLocationId)
      ? CompanyLocation.findById(doc.returningLocationId || doc.fromLocationId).select('name businessId gstin addressLine1 addressLine2 city state zipCode mobile alternateContactNumber').lean()
      : null,
  ]);
  const retBizId = doc.returningBusinessId || retLoc?.businessId;
  const retBiz = retBizId
    ? await Business.findById(retBizId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile alternateContactNumber').lean()
    : null;

  const [acknowledgement, enrichedItems] = await Promise.all([
    storeInvoiceAcknowledgement(doc.einvoice, doc.gstzen?.environment),
    enrichSalesReturnItemsWithInvoices({
      doc,
      StoreDeliveryChallan,
      StoreSalesInvoice,
    }),
  ]);

  const ewb = doc.ewayBill || null;
  const savedTransport = doc.gstzen?.transport || null;

  return json({
    doc: {
      ...doc,
      items: enrichedItems,
      _id: String(doc._id),
      gstAmount: Number(((doc.igstTotal || 0) + (doc.cgstTotal || 0) + (doc.sgstTotal || 0)).toFixed(2)),
    },
    parties: {
      warehouseBusiness: whBiz,
      warehouseLocation: whLoc,
      warehouseGstin: effectiveGstinOf(whLoc, whBiz),
      returningBusiness: retBiz,
      returningLocation: retLoc,
      returningGstin: effectiveGstinOf(retLoc, retBiz),
    },
    acknowledgement,
    einvoiceStatus: doc.einvoice?.status || '',
    einvoiceEnvironment: doc.gstzen?.environment || '',
    ewayBill: ewb ? {
      status: ewb.status || '',
      required: Boolean(ewb.required),
      ewbNo: ewb.ewbNo || '',
      generatedAt: ewb.generatedAt || null,
      validTill: ewb.validTill || null,
      distance: ewb.distance ?? null,
      generatedBy: ewb.generatedBy || '',
      hasQr: Boolean(ewb.qrCodeUrl),
      hasPdf: Boolean(ewb.pdfUrl),
      reusedFromRdcNo: ewb.reusedFromRdcNo || '',
      cancelledAt: ewb.cancelledAt || null,
      cancelReason: ewb.cancelReason || '',
      errorMessage: ewb.errorMessage || '',
    } : null,
    transport: savedTransport ? {
      mode: savedTransport.mode || '',
      distance: savedTransport.distance || '',
      transporterId: savedTransport.transporterId || '',
      transporterName: savedTransport.transporterName || '',
      vehicleNo: savedTransport.vehicleNo || '',
      vehicleType: savedTransport.vehicleType || '',
      documentNo: savedTransport.documentNo || '',
      documentDate: savedTransport.documentDate || '',
    } : null,
  });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Invalid Sales Return ID.' }, 400);
  await dbConnect();

  const doc = await StoreSalesReturn.findById(id)
    .select('businessId locationId fromLocationId toLocationId returningLocationId sourceType')
    .lean();
  if (!doc) return json({ error: 'Sales Return not found.' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, doc, {
    locationKeys: doc.sourceType === 'warehouseSalesReturn'
      ? ['locationId']
      : ['locationId', 'toLocationId', 'fromLocationId'],
  });
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...SCREEN, action: PERM.DELETE, businessId: doc.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  let reason = '';
  try {
    const body = await req.json().catch(() => ({}));
    reason = String(body?.reason || '');
  } catch {
    reason = '';
  }

  try {
    const result = await withTransaction((dbSession) => cancelSalesReturnById({
      id,
      user: session,
      reason,
      session: dbSession,
    }));
    return json(result);
  } catch (err) {
    if (err instanceof InterStoreWorkflowError || err.status) {
      return json({ error: err.message, code: err.code }, err.status || 409);
    }
    throw err;
  }
}

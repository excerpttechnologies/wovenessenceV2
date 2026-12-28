import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { roleScreenDenial } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { effectiveGstinOf } from '@/lib/storeLocations';

const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(_req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Purchase Return not found.' }, 404);

  await dbConnect();
  const doc = await StoreSalesReturn.findById(id).lean();
  if (!doc) return json({ error: 'Purchase Return not found.' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, doc, { locationKeys: ['locationId', 'fromLocationId'] });
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session,
    screen: SCREENS.IS_PURCHASE_RETURN,
    action: PERM.READ,
    businessId: doc.businessId,
    label: 'inter store purchase returns',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const [pi, buyerBiz, buyerLoc, sellerLoc] = await Promise.all([
    doc.purchaseInvoiceId ? PurchaseInvoice.findById(doc.purchaseInvoiceId).select('purchaseInvoiceNo vendorDocNo fromBusinessId fromBusinessName fromLocationName').lean() : null,
    doc.businessId ? Business.findById(doc.businessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean() : null,
    doc.locationId ? CompanyLocation.findById(doc.locationId).select('name gstin addressLine1 addressLine2 city state zipCode mobile').lean() : null,
    doc.fromLocationId ? CompanyLocation.findById(doc.fromLocationId).select('name businessId gstin addressLine1 addressLine2 city state zipCode mobile').lean() : null,
  ]);

  const sellerBiz = (pi?.fromBusinessId || sellerLoc?.businessId)
    ? await Business.findById(pi?.fromBusinessId || sellerLoc.businessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean()
    : null;

  return json({
    doc: {
      ...doc,
      _id: String(doc._id),
      purchaseInvoiceNo: doc.purchaseInvoiceNo || pi?.purchaseInvoiceNo || '',
      supplierInvoiceNo: pi?.vendorDocNo || doc.salesInvoiceNo || '',
      gstAmount: Number(((doc.igstTotal || 0) + (doc.cgstTotal || 0) + (doc.sgstTotal || 0)).toFixed(2)),
    },
    parties: {
      returningBusiness: buyerBiz,
      returningLocation: buyerLoc,
      returningGstin: effectiveGstinOf(buyerLoc, buyerBiz),
      warehouseBusiness: sellerBiz,
      warehouseLocation: sellerLoc,
      warehouseGstin: effectiveGstinOf(sellerLoc, sellerBiz),
    },
  });
}

export async function DELETE() {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  const denied = roleScreenDenial(session.role, SCREENS.IS_PURCHASE_RETURN, PERM.DELETE);
  if (denied) return json({ error: denied.message, code: denied.code }, 403);
  return json({ error: 'Posted Purchase Returns cannot be deleted directly.' }, 409);
}

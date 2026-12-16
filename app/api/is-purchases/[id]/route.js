import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { effectiveGstinOf } from '@/lib/storeLocations';

const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(_req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Purchase Invoice not found.' }, 404);

  await dbConnect();
  const doc = await PurchaseInvoice.findOne({ _id: id, sourceType: 'interStoreSell' }).lean();
  if (!doc) return json({ error: 'Purchase Invoice not found.' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, doc, { locationKeys: ['locationId'] });
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session,
    screen: SCREENS.IS_PURCHASES,
    action: PERM.READ,
    businessId: doc.businessId,
    label: 'inter store purchases',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const [fromBiz, fromLoc, toBiz, toLoc] = await Promise.all([
    doc.fromBusinessId ? Business.findById(doc.fromBusinessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean() : null,
    doc.fromLocationId ? CompanyLocation.findById(doc.fromLocationId).select('name gstin addressLine1 addressLine2 city state zipCode mobile').lean() : null,
    doc.businessId ? Business.findById(doc.businessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean() : null,
    doc.locationId ? CompanyLocation.findById(doc.locationId).select('name gstin addressLine1 addressLine2 city state zipCode mobile').lean() : null,
  ]);

  return json({
    doc: {
      ...doc,
      _id: String(doc._id),
      gstAmount: Number(((doc.igstTotal || 0) + (doc.cgstTotal || 0) + (doc.sgstTotal || 0)).toFixed(2)),
    },
    parties: {
      supplierBusiness: fromBiz,
      supplierLocation: fromLoc,
      supplierGstin: doc.vendorGstNo || effectiveGstinOf(fromLoc, fromBiz),
      buyerBusiness: toBiz,
      buyerLocation: toLoc,
      buyerGstin: effectiveGstinOf(toLoc, toBiz),
    },
  });
}

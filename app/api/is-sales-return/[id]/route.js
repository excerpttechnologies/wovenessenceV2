import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { effectiveGstinOf } from '@/lib/storeLocations';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { storeInvoiceAcknowledgement } from '@/lib/storeDocumentView';

/* /api/is-sales-return/<id> - read one.

   NO DELETE. A confirmed return has already moved stock at both stores and
   written two movement rows; removing the document would leave the inventory
   ledger describing goods with no paper behind them. To undo one, raise the
   opposite transaction. */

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
    doc.businessId ? Business.findById(doc.businessId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean() : null,
    doc.locationId ? CompanyLocation.findById(doc.locationId).select('name gstin addressLine1 addressLine2 city state zipCode mobile').lean() : null,
    (doc.returningLocationId || doc.fromLocationId)
      ? CompanyLocation.findById(doc.returningLocationId || doc.fromLocationId).select('name businessId gstin addressLine1 addressLine2 city state zipCode mobile').lean()
      : null,
  ]);
  const retBizId = doc.returningBusinessId || retLoc?.businessId;
  const retBiz = retBizId
    ? await Business.findById(retBizId).select('name businessPrintName gstin addressLine1 addressLine2 city state zipCode mobile').lean()
    : null;

  const acknowledgement = await storeInvoiceAcknowledgement(doc.einvoice, doc.gstzen?.environment);

  return json({
    doc: {
      ...doc,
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
  });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const doc = await StoreSalesReturn.findById(id).select('businessId locationId fromLocationId toLocationId').lean();
  if (!doc) return json({ ok: true });

  const locDenied = await assertDocumentLocationAccess(session, doc, {
    locationKeys: ['locationId', 'toLocationId', 'fromLocationId'],
  });
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...SCREEN, action: PERM.DELETE, businessId: doc.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  return json(
    { error: 'A confirmed Sales Return has already moved stock and cannot be deleted. Raise the opposite transaction instead.' },
    409
  );
}

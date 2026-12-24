import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import Delivery from '@/models/Delivery';
import { requireSession } from '@/lib/session';
import { validate } from '@/lib/validate';
import { FIELDS, DERIVED_FIELDS, freightBreakdown } from '@/app/admin/transport/delivery/fields';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';

/* /api/delivery/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });
const GR = { screen: SCREENS.DELIVERY, label: 'goods received' };

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const doc = await Delivery.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);
  const locDenied = await assertDocumentLocationAccess(session, doc);
  if (locDenied) return locDenied;
  /* Roles & Permissions (17-10-2026): Goods Received -> Read */
  const denied = await screenDenial({ session, ...GR, action: PERM.READ, businessId: doc.businessId, locationId: doc.locationId });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);
  return json({ doc: { ...doc, _id: String(doc._id) } });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  /* Roles & Permissions (17-10-2026): Goods Received -> Update, against
     the record's own business (a missing record still answers 404 below) */
  const existing = isValidObjectId(id) ? await Delivery.findById(id).select('businessId locationId').lean() : null;
  if (existing) {
    const locDenied = await assertDocumentLocationAccess(session, existing);
    if (locDenied) return locDenied;
    const denied = await screenDenial({ session, ...GR, action: PERM.UPDATE, businessId: existing.businessId, locationId: existing.locationId });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);
  }

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);

  /* Handle PERSONAL DELIVERY-PAID: auto-set LR Number to N/A and skip validation */
  if (doc.transporterId && isValidObjectId(doc.transporterId)) {
    const Transporter = (await import('@/models/Transporter')).default;
    const transporter = await Transporter.findById(doc.transporterId).select('transporterName').lean();
    const transporterName = transporter?.transporterName || '';
    const isPersonalDelivery = transporterName.toUpperCase().includes('PERSONAL DELIVERY') && 
                               transporterName.toUpperCase().includes('PAID');
    
    if (isPersonalDelivery) {
      // Auto-populate LR Number with "N/A" and remove any validation error
      doc.lrNumber = 'N/A';
      delete errors.lrNumber;
    }
  }

  /* Re-check if validation passed after PERSONAL DELIVERY-PAID handling */
  if (Object.keys(errors).length > 0) return json({ errors }, 422);

  const totals = freightBreakdown(doc);
  DERIVED_FIELDS.forEach((f) => { doc[f.k] = totals[f.k]; });

  /* Resolve supplier contactId from supplier master - this is the source of truth */
  if (doc.supplierId && isValidObjectId(doc.supplierId)) {
    const { Supplier } = await import('@/lib/contacts');
    const supplier = await Supplier.findById(doc.supplierId).select('contactId').lean();
    doc.supplierContactId = supplier?.contactId || '';
  }

  /* transactionNo is issued once on create and never reissued on edit */
  const updated = await Delivery.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
  if (!updated) return json({ error: 'Not found' }, 404);

  return json({ ok: true, id });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  /* Roles & Permissions (17-10-2026): Goods Received -> Delete */
  const existing = isValidObjectId(id) ? await Delivery.findById(id).select('businessId locationId').lean() : null;
  if (existing) {
    const locDenied = await assertDocumentLocationAccess(session, existing);
    if (locDenied) return locDenied;
    const denied = await screenDenial({ session, ...GR, action: PERM.DELETE, businessId: existing.businessId, locationId: existing.locationId });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);
  }

  await Delivery.findByIdAndDelete(id);
  return json({ ok: true });
}

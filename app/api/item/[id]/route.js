import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import Item from '@/models/Item';
import { requireSession } from '@/lib/session';
import { validate } from '@/lib/validate';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import {
  assertDocumentLocationAccess, resolveAuthorizedScope, scopeErrorResponse,
} from '@/lib/locationAccess';
import { availabilityDenial, resolveRecordScope } from '@/lib/masterDataScope';

/* Permission gate for this screen.

   THE PLAIN BY-ID ROUTE IS THE EDIT FORM, so it answers to Item read alone.
   The lookups other screens make go to ./detail, which accepts any screen
   that resolves item codes - see ITEM_LOOKUP_SCREENS. */
const ITEM = { screen: SCREENS.ITEM, label: 'items' };

import { FIELDS } from '@/app/admin/inventory/item/fields';

const LEGACY_ECOMMERCE_FIELDS = new Set([
  'ecommItemCode', 'productType', 'byWeave', 'byFabric', 'byCraft', 'byOccasion', 'byColour',
  'weaveDescription', 'fabricDescription', 'craftDescription', 'occasionDescription', 'colourDescription',
  'printDescriptionOverride', 'slug', 'seoTitle', 'seoDescription', 'ecommOffPercent',
  'barcodePriceOverride', 'barcodeQtyOverride', 'barcodeStatusOverride', 'isFeatured',
  'salesCount', 'displayName', 'additionalImages', 'isPublished', 'status',
]);
const itemFieldsOnly = (item) => Object.fromEntries(
  Object.entries(item).filter(([field]) => !LEGACY_ECOMMERCE_FIELDS.has(field))
);

/* /api/item/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const doc = await Item.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  /* Scoped to the item's own business, not to whichever business the screen
     happens to be switched to. */
  const docDenied = await assertDocumentLocationAccess(session, doc);
  if (docDenied) return docDenied;

  /* A location based item that was not assigned to one of this account's
     locations is not reachable by typing its URL either. */
  const availability = await availabilityDenial(session, doc);
  if (availability) return availability;

  const denied = await screenDenial({
    session, ...ITEM, action: PERM.READ, businessId: doc.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  return json({ doc: { ...itemFieldsOnly(doc), _id: String(doc._id) } });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  /* Read first only to learn which business owns it, then decide
     permission BEFORE validating. */
  const current = isValidObjectId(id)
    ? await Item.findById(id, { businessId: 1, scope: 1, locationIds: 1 }).lean()
    : null;
  if (!current) return json({ error: 'Not found' }, 404);

  const docDenied = await assertDocumentLocationAccess(session, current);
  if (docDenied) return docDenied;

  if (body.business) {
    const scope = await resolveAuthorizedScope(session, { businessId: body.business });
    if (!scope.ok) return scopeErrorResponse(scope);
  }

  const denied = await screenDenial({
    session, ...ITEM, action: PERM.UPDATE, businessId: current.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);

  /* The record's availability, when the form offered it. An edit that does
     not mention scope leaves the stored assignment untouched. */
  if (Object.prototype.hasOwnProperty.call(body.data || {}, 'scope')) {
    const scopeInfo = await resolveAuthorizedScope(session, { businessId: current.businessId || body.business });
    const recordScope = await resolveRecordScope({
      businessId: current.businessId || body.business,
      moduleKey: 'item',
      /* An untouched "Use master default" box must not reassign an item
         that already has an assignment - the stored value wins. */
      requestedScope: doc.scope || current.scope || '',
      requestedLocationIds: (doc.locationIds || []).length ? doc.locationIds : current.locationIds,
      allowedLocationIds: scopeInfo.ok && !scopeInfo.access.unrestricted ? scopeInfo.locationIds : null,
      defaultLocationId: body.location || '',
      role: session.role,
    });
    if (recordScope.error) return json({ errors: { scope: recordScope.error } }, 422);
    doc.scope = recordScope.scope;
    doc.locationIds = recordScope.locationIds;
  } else {
    delete doc.scope;
    delete doc.locationIds;
  }

  const updated = await Item.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
  if (!updated) return json({ error: 'Not found' }, 404);

  return json({ ok: true, id });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  /* Already gone is still a success, exactly as before - the guard only
     has something to say when there is a record to protect. */
  const existing = isValidObjectId(id)
    ? await Item.findById(id, { businessId: 1 }).lean()
    : null;
  if (!existing) return json({ ok: true });

  const docDenied = await assertDocumentLocationAccess(session, existing);
  if (docDenied) return docDenied;

  const denied = await screenDenial({
    session, ...ITEM, action: PERM.DELETE, businessId: existing.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  await Item.findByIdAndDelete(id);
  return json({ ok: true });
}

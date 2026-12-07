import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { Supplier } from '@/lib/contacts';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { availabilityDenial, resolveRecordScope } from '@/lib/masterDataScope';
import {
  assertDocumentLocationAccess, resolveAuthorizedScope, scopeErrorResponse,
} from '@/lib/locationAccess';

const SUPPLIER = { screen: SCREENS.SUPPLIER, label: 'suppliers' };

import { validate } from '@/lib/validate';
import { TABS } from '@/app/admin/contact/supplier/tabs';
import { normalizeGstin, isValidGstin, GSTIN_FORMAT_MESSAGE } from '@/lib/gstin';
import { findSupplierGstConflict, gstConflictResponse, isSupplierGstKeyError } from '@/lib/supplierGst';

const FIELDS = TABS.flatMap((t) => (t.sections || []).flatMap((s) => [
  ...(s.fields || []),
  ...(s.toggle ? [{ k: s.toggle.k, label: s.toggle.label, type: 'checkbox' }] : []),
]));

/* /api/supplier/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const doc = await Supplier.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  /* Scoped to the supplier's own business, not to whichever business the
     screen happens to be switched to - the same rule the PUT below uses. */
  const docDenied = await assertDocumentLocationAccess(session, doc);
  if (docDenied) return docDenied;

  const availability = await availabilityDenial(session, doc);
  if (availability) return availability;

  const denied = await screenDenial({
    session, ...SUPPLIER, action: PERM.READ, businessId: doc.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  return json({ doc: { ...doc, _id: String(doc._id) } });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  /* Scoped to the business this supplier belongs to, not to whichever
     business the screen happens to be switched to. */
  const current = isValidObjectId(id)
    ? await Supplier.findById(id, { businessId: 1, scope: 1, locationIds: 1 }).lean()
    : null;
  if (!current) return json({ error: 'Not found' }, 404);

  const docDenied = await assertDocumentLocationAccess(session, current);
  if (docDenied) return docDenied;

  /* A location based supplier assigned elsewhere is not reachable by URL. */
  const availability = await availabilityDenial(session, current);
  if (availability) return availability;

  if (body.business) {
    const scope = await resolveAuthorizedScope(session, { businessId: body.business });
    if (!scope.ok) return scopeErrorResponse(scope);
  }
  const businessId = current.businessId ? String(current.businessId) : body.business;

  /* Asked BEFORE the fields are validated. A request that is not allowed to
     happen should be refused as not allowed - answering 422 first would both
     do work for a refused caller and tell them which fields the form wants. */
  const denied = await screenDenial({
    session, ...SUPPLIER, action: PERM.UPDATE, businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc } = validate(FIELDS, body.data || {});
  /* GST NO: normalised before anything compares it, and format-checked before
     the database is asked about it */
  doc.gstNo = normalizeGstin(doc.gstNo);
  if (doc.gstNo && !isValidGstin(doc.gstNo)) errors.gstNo = GSTIN_FORMAT_MESSAGE;
  if (Object.keys(errors).length) return json({ errors }, 422);
  /* Supplier No left blank keeps the number it already has */
  if (!doc.contactId) delete doc.contactId;

  /* Availability scope, when the form offered it. The module's setting
     decides the default and the server decides what is allowed. */
  if (Object.prototype.hasOwnProperty.call(body.data || {}, 'scope')) {
    const scopeInfo = await resolveAuthorizedScope(session, { businessId });
    const recordScope = await resolveRecordScope({
      businessId,
      moduleKey: 'supplier',
      /* An untouched "Use master default" box must not reassign a record
         that already has an assignment - the stored value wins. */
      requestedScope: doc.scope || current.scope || '',
      /* Same reasoning for the locations: a picker that came back empty must
         not blank an existing assignment. */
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

  /* _id excluded: a supplier's own GST number is never its own duplicate */
  const conflict = await findSupplierGstConflict({ gstNo: doc.gstNo, excludeId: id });
  if (conflict) return gstConflictResponse(conflict);

  let updated;
  try {
    updated = await Supplier.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
  } catch (err) {
    /* another save claimed the number between the check and this write */
    if (isSupplierGstKeyError(err)) {
      return gstConflictResponse(await findSupplierGstConflict({ gstNo: doc.gstNo, excludeId: id }));
    }
    throw err;
  }
  if (!updated) return json({ error: 'Not found' }, 404);

  return json({ ok: true, id });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  /* Already gone is still a success, exactly as before - the guard only has
     something to say when there is a record to protect. */
  const existing = isValidObjectId(id)
    ? await Supplier.findById(id, { businessId: 1 }).lean()
    : null;
  if (!existing) return json({ ok: true });

  const docDenied = await assertDocumentLocationAccess(session, existing);
  if (docDenied) return docDenied;

  const denied = await screenDenial({
    session, ...SUPPLIER, action: PERM.DELETE, businessId: existing.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  await Supplier.findByIdAndDelete(id);
  return json({ ok: true });
}

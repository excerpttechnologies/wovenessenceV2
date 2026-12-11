import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { Supplier, globalContactBusinessFilter } from '@/lib/contacts';
import { requireSession } from '@/lib/session';
import { resolveRefLabels } from '@/lib/refLabels';
import { validate, escapeRegex } from '@/lib/validate';
import { TABS } from '@/app/admin/contact/supplier/tabs';
import { normalizeGstin, isValidGstin, GSTIN_FORMAT_MESSAGE } from '@/lib/gstin';
import {
  findSupplierGstConflict, gstConflictResponse, isSupplierGstKeyError, supplierSummary,
} from '@/lib/supplierGst';

import ContactType from '@/models/ContactType';
import { nextContactId } from '@/lib/contactId';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { sortedPage } from '@/lib/listSort';
import { applyMasterScope, resolveRecordScope } from '@/lib/masterDataScope';

const SUPPLIER = { screen: SCREENS.SUPPLIER, label: 'suppliers' };


const FIELDS = TABS.flatMap((t) => (t.sections || []).flatMap((s) => [
  ...(s.fields || []),
  ...(s.toggle ? [{ k: s.toggle.k, label: s.toggle.label, type: 'checkbox' }] : []),
]));

/* /api/supplier - list + create. */

const json = (d, s = 200) => Response.json(d, { status: s });
const PER_PAGE = 10;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(500, Number(sp.get('perPage') || PER_PAGE));
  const search = (sp.get('search') || '').trim();
  const gstNo = normalizeGstin(sp.get('gstNo'));

  /* GST NO duplicate check - the supplier form asks this when the GST field
     loses focus. It answers only whether ANOTHER supplier holds the number,
     and names that supplier the way the list already does.
       excludeId  the supplier being edited; its own number is not a duplicate
       business   the scope on the add form */
  if (gstNo) {
    if (!isValidGstin(gstNo)) {
      return json({ errors: { gstNo: GSTIN_FORMAT_MESSAGE }, valid: false, exists: false }, 422);
    }
    const excludeId = sp.get('excludeId');
    let businessId = sp.get('business');
    /* editing: the supplier's own business decides the scope, exactly as the
       PUT that follows will */
    if (excludeId && isValidObjectId(excludeId)) {
      const self = await Supplier.findById(excludeId, { businessId: 1 }).lean();
      if (self?.businessId) businessId = String(self.businessId);
    }
    const scope = await resolveAuthorizedScope(session, { businessId });
    if (!scope.ok) return scopeErrorResponse(scope);
    businessId = scope.businessId || businessId;

    /* Read OR create, not read alone: this probe serves the ADD form as well
       as the edit one, so a role allowed to create a supplier but not to
       browse the list would otherwise be unable to fill the form it is
       allowed to submit. */
    let gate = await screenDenial({
      session, ...SUPPLIER, action: PERM.READ, businessId,
    });
    if (gate) {
      gate = await screenDenial({
        session, ...SUPPLIER, action: PERM.CREATE, businessId,
      });
    }
    if (gate) return json({ error: gate.message, code: gate.code }, 403);

    const conflict = await findSupplierGstConflict({ gstNo, excludeId });
    return json({ valid: true, gstNo, exists: Boolean(conflict), supplier: supplierSummary(conflict) });
  }

  const scope = await resolveAuthorizedScope(session, { businessId: sp.get('business') });
  if (!scope.ok) return scopeErrorResponse(scope);

  /* Only refuses when this role has a saved permission matrix that withholds
     it - see lib/screenPermission.js. */
  const denied = await screenDenial({
    session, ...SUPPLIER, action: PERM.READ, businessId: scope.businessId || sp.get('business'),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const filter = {};
  /* contacts are shared across branches - list every business the account
     may access, not just the one selected in the top bar */
  const contactBiz = globalContactBusinessFilter(scope.access);
  if (contactBiz) filter.businessId = contactBiz;
  /* pinned server-side so the discriminator can't be spoofed */
  filter.contactKind = 'Supplier';

  /* Master data scope: when Suppliers is configured Location Based, only the
     suppliers assigned to this account's locations are listed. Universal
     (the default) leaves the list exactly as it was. */
  await applyMasterScope(filter, {
    businessId: scope.businessId || sp.get('business'),
    moduleKey: 'supplier',
    locationIds: scope.access?.unrestricted ? null : scope.locationIds,
  });

  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [
      { contactId: rx },
      { gstNo: rx },
      { businessName: rx },
      { shortName: rx },
      { firstName: rx },
      { middleName: rx },
      { lastName: rx },
      { userName: rx },
      { billingAddressLine1: rx },
    ];
  }

  const total = await Supplier.countDocuments(filter);
  /* column-header sort (lib/listSort.js); without ?sortBy= the query
     below runs exactly as before */
  const rows = (await sortedPage(Supplier, filter, sp, {
    page,
    perPage,
    keys: ['businessName', 'contactId', 'firstName', 'billingMobile', 'billingEmail', 'billingAddressLine1'],
  })) ?? await Supplier.find(filter)
    .sort({ _id: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)
    .lean();

  return json({
    rows: rows.map((r) => ({ ...r, _id: String(r._id) })),
    labels: await resolveRefLabels(rows),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    perPage,
  });
}

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json();
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, { businessId: body.business });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session, ...SUPPLIER, action: PERM.CREATE, businessId: scope.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const validationFields = body.allowBlankFirstName === true
    ? FIELDS.map((f) => (f.k === 'firstName' ? { ...f, req: false } : f))
    : FIELDS;
  const { errors, doc } = validate(validationFields, body.data || {});
  /* GST NO: normalised before anything compares it, and format-checked before
     the database is asked about it */
  doc.gstNo = normalizeGstin(doc.gstNo);
  if (doc.gstNo && !isValidGstin(doc.gstNo)) errors.gstNo = GSTIN_FORMAT_MESSAGE;
  if (Object.keys(errors).length) return json({ errors }, 422);
  if (scope.businessId) doc.businessId = scope.businessId;
  else if (body.business && isValidObjectId(body.business)) doc.businessId = body.business;

  /* stamped here, never taken from the client */
  doc.contactKind = 'Supplier';

  /* Availability scope. The Suppliers module's setting decides the default;
     a record-level choice is honoured only when it is safe (see
     lib/masterDataScope.js). Nothing is written when the module cannot store
     an assignment. */
  const recordScope = await resolveRecordScope({
    businessId: scope.businessId || body.business,
    moduleKey: 'supplier',
    requestedScope: doc.scope,
    requestedLocationIds: doc.locationIds,
    allowedLocationIds: scope.access?.unrestricted ? null : scope.locationIds,
    defaultLocationId: body.location || scope.locationId || '',
    role: session.role,
  });
  if (recordScope.error) return json({ errors: { scope: recordScope.error } }, 422);
  doc.scope = recordScope.scope;
  doc.locationIds = recordScope.locationIds;
  /* Checked here even though the form checked on blur: the form's answer can
     be seconds old, and a request need not come from the form at all. */
  const conflict = await findSupplierGstConflict({ gstNo: doc.gstNo });
  if (conflict) return gstConflictResponse(conflict);
  doc.contactId = await nextContactId(ContactType, doc.typeId);

  try {
    const created = await Supplier.create(doc);
    return json({ ok: true, id: String(created._id) });
  } catch (err) {
    /* two saves of the same new GSTIN at the same instant both pass the check
       above; the unique index lets one through and refuses the other */
    if (isSupplierGstKeyError(err)) {
      return gstConflictResponse(await findSupplierGstConflict({ gstNo: doc.gstNo }));
    }
    throw err;
  }
}

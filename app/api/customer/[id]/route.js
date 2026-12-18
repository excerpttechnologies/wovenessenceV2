import { cashierCustomerDocument } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { Customer } from '@/lib/contacts';
import ContactType from '@/models/ContactType';
import LoyaltyPoint from '@/models/LoyaltyPoint';
import { requireSession } from '@/lib/session';
import { validate } from '@/lib/validate';
import { TABS } from '@/app/admin/contact/customer/tabs';
import { screenDenial, screenDenialAnyAction, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { availabilityDenial, resolveRecordScope } from '@/lib/masterDataScope';
import {
  assertDocumentLocationAccess, resolveAuthorizedScope, scopeErrorResponse,
} from '@/lib/locationAccess';
import {
  normalizeCustomerLoyaltyApplicable,
  normalizeSchemeRow,
  validateCustomerLoyaltySettings,
} from '@/lib/loyalty';

const CUSTOMER = { screen: SCREENS.CUSTOMER, label: 'customers' };


const FIELDS = TABS.flatMap((t) => (t.sections || []).flatMap((s) => [
  ...(s.fields || []),
  ...(s.toggle ? [{ k: s.toggle.k, label: s.toggle.label, type: 'checkbox' }] : []),
]));

/* /api/customer/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const doc = await Customer.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  const sp = new URL(req.url).searchParams;
  const authScope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!authScope.ok) return scopeErrorResponse(authScope);

  /* Customers are globally readable across all companies & 4 branches in the
     centralized directory, while PUT/DELETE stay strictly gated on Customer
     Master write permissions. */
  const denied = await screenDenialAnyAction({
    session,
    screens: [CUSTOMER.screen, SCREENS.POS],
    actions: [PERM.READ, PERM.CREATE],
    businessId: authScope.businessId || sp.get('business') || doc.businessId,
    label: 'customers',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const savedSchemeId = doc.loyaltyPointSchemeId && isValidObjectId(String(doc.loyaltyPointSchemeId))
    ? String(doc.loyaltyPointSchemeId)
    : '';
  const rawScheme = savedSchemeId ? await LoyaltyPoint.findById(savedSchemeId).lean() : null;
  const scheme = rawScheme && (!doc.businessId || !rawScheme.businessId || String(rawScheme.businessId) === String(doc.businessId))
    ? normalizeSchemeRow(rawScheme)
    : null;

  const ct = doc.typeId && isValidObjectId(String(doc.typeId))
    ? await ContactType.findById(doc.typeId).select('loyaltySchemeId').lean()
    : null;
  const contactTypeLoyaltyApplicable = ct && ct.loyaltySchemeId ? 'YES' : 'NO';

  return json({
    doc: {
      ...(isCashierRole(session.role) ? cashierCustomerDocument(doc) : doc),
      _id: String(doc._id),
      locationIds: (Array.isArray(doc.locationIds) ? doc.locationIds : []).map(String),
      loyaltyPointsApplicable: normalizeCustomerLoyaltyApplicable(doc.loyaltyPointsApplicable),
      loyaltyPointSchemeId: scheme ? String(scheme._id) : '',
      loyaltyPointSchemeSummary: scheme,
      contactTypeLoyaltyApplicable,
    },
  });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  /* Read first only to learn which business owns it, then decide permission
     BEFORE validating. */
  const current = isValidObjectId(id)
    ? await Customer.findById(id, {
      businessId: 1, loyaltyPointSchemeId: 1, loyaltyPointsApplicable: 1, scope: 1, locationIds: 1,
    }).lean()
    : null;
  if (!current) return json({ error: 'Not found' }, 404);

  const docDenied = await assertDocumentLocationAccess(session, current);
  if (docDenied) return docDenied;

  /* A location based customer assigned elsewhere is not reachable by URL. */
  const availability = await availabilityDenial(session, current);
  if (availability) return availability;

  if (body.business) {
    const scope = await resolveAuthorizedScope(session, { businessId: body.business });
    if (!scope.ok) return scopeErrorResponse(scope);
  }

  const denied = await screenDenial({
    session, ...CUSTOMER, action: PERM.UPDATE,
    businessId: current.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);

  const loyaltyCheck = await validateCustomerLoyaltySettings({
    businessId: current.businessId || body.business,
    loyaltyPointsApplicable: doc.loyaltyPointsApplicable,
    loyaltyPointSchemeId: doc.loyaltyPointSchemeId,
    previousSchemeId: current.loyaltyPointSchemeId,
  });
  if (!loyaltyCheck.ok) {
    return json({ errors: { loyaltyPointSchemeId: loyaltyCheck.error } }, 422);
  }
  doc.loyaltyPointsApplicable = loyaltyCheck.loyaltyPointsApplicable;
  doc.loyaltyPointSchemeId = loyaltyCheck.loyaltyPointSchemeId;

  /* Availability scope, when the form offered it. */
  if (Object.prototype.hasOwnProperty.call(body.data || {}, 'scope')) {
    const businessId = current.businessId || body.business;
    const scopeInfo = await resolveAuthorizedScope(session, { businessId, locationId: body.location });
    const hasLocIdsField = Object.prototype.hasOwnProperty.call(body.data || {}, 'locationIds');
    const recordScope = await resolveRecordScope({
      businessId,
      moduleKey: 'customer',
      /* An untouched "Use master default" box preserves an existing legacy null
         record, while explicit edits to scope / locationIds take effect. */
      requestedScope: doc.scope !== '' ? doc.scope : (current.scope === null ? '' : ''),
      requestedLocationIds: hasLocIdsField ? (doc.locationIds || []) : current.locationIds,
      allowedLocationIds: scopeInfo.ok && !scopeInfo.access.unrestricted ? scopeInfo.locationIds : null,
      defaultLocationId: body.location || scopeInfo.locationId || '',
      role: session.role,
    });
    if (recordScope.error) return json({ errors: { scope: recordScope.error } }, 422);
    doc.scope = recordScope.scope;
    doc.locationIds = recordScope.locationIds;
  } else {
    delete doc.scope;
    delete doc.locationIds;
  }

  const updated = await Customer.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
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
    ? await Customer.findById(id, { businessId: 1 }).lean()
    : null;
  if (!existing) return json({ ok: true });

  const docDenied = await assertDocumentLocationAccess(session, existing);
  if (docDenied) return docDenied;

  const denied = await screenDenial({
    session, ...CUSTOMER, action: PERM.DELETE, businessId: existing.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  await Customer.findByIdAndDelete(id);
  return json({ ok: true });
}

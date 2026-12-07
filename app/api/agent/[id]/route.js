import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { Agent } from '@/lib/contacts';
import { requireSession } from '@/lib/session';
import { validate } from '@/lib/validate';
import { TABS } from '@/app/admin/contact/agent/tabs';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { availabilityDenial, resolveRecordScope } from '@/lib/masterDataScope';
import {
  assertDocumentLocationAccess, resolveAuthorizedScope, scopeErrorResponse,
} from '@/lib/locationAccess';

const AGENT = { screen: SCREENS.AGENT, label: 'agents' };


const FIELDS = TABS.flatMap((t) => (t.sections || []).flatMap((s) => [
  ...(s.fields || []),
  ...(s.toggle ? [{ k: s.toggle.k, label: s.toggle.label, type: 'checkbox' }] : []),
]));

/* /api/agent/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const doc = await Agent.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  /* Scoped to the agent's own business, not to whichever business the screen
     happens to be switched to. */
  const docDenied = await assertDocumentLocationAccess(session, doc);
  if (docDenied) return docDenied;

  const availability = await availabilityDenial(session, doc);
  if (availability) return availability;

  const denied = await screenDenial({
    session, ...AGENT, action: PERM.READ, businessId: doc.businessId,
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

  /* Read first only to learn which business owns it, then decide permission
     BEFORE validating - see the note on the POST above. */
    const current = isValidObjectId(id)
    ? await Agent.findById(id, { businessId: 1, scope: 1, locationIds: 1 }).lean()
    : null;
  if (!current) return json({ error: 'Not found' }, 404);

  const docDenied = await assertDocumentLocationAccess(session, current);
  if (docDenied) return docDenied;

  /* A location based agent assigned elsewhere is not reachable by URL. */
  const availability = await availabilityDenial(session, current);
  if (availability) return availability;

  if (body.business) {
    const scope = await resolveAuthorizedScope(session, { businessId: body.business });
    if (!scope.ok) return scopeErrorResponse(scope);
  }

  const denied = await screenDenial({
    session, ...AGENT, action: PERM.UPDATE,
    businessId: current.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);

  /* Availability scope, when the form offered it. */
  if (Object.prototype.hasOwnProperty.call(body.data || {}, 'scope')) {
    const businessId = current.businessId || body.business;
    const scopeInfo = await resolveAuthorizedScope(session, { businessId });
    const recordScope = await resolveRecordScope({
      businessId,
      moduleKey: 'agent',
      /* An untouched "Use master default" box must not reassign a record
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

  const updated = await Agent.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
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
    ? await Agent.findById(id, { businessId: 1 }).lean()
    : null;
  if (!existing) return json({ ok: true });

  const docDenied = await assertDocumentLocationAccess(session, existing);
  if (docDenied) return docDenied;

  const denied = await screenDenial({
    session, ...AGENT, action: PERM.DELETE, businessId: existing.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  await Agent.findByIdAndDelete(id);
  return json({ ok: true });
}

import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { Agent, globalContactBusinessFilter } from '@/lib/contacts';
import { requireSession } from '@/lib/session';
import { resolveRefLabels } from '@/lib/refLabels';
import { validate, escapeRegex } from '@/lib/validate';
import { TABS } from '@/app/admin/contact/agent/tabs';

import ContactType from '@/models/ContactType';
import { nextContactId } from '@/lib/contactId';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { sortedPage } from '@/lib/listSort';
import { applyMasterScope, resolveRecordScope } from '@/lib/masterDataScope';

const AGENT = { screen: SCREENS.AGENT, label: 'agents' };


const FIELDS = TABS.flatMap((t) => (t.sections || []).flatMap((s) => [
  ...(s.fields || []),
  ...(s.toggle ? [{ k: s.toggle.k, label: s.toggle.label, type: 'checkbox' }] : []),
]));

/* /api/agent - list + create. */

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

  const scope = await resolveAuthorizedScope(session, { businessId: sp.get('business') });
  if (!scope.ok) return scopeErrorResponse(scope);

  /* Only refuses when this role has a saved permission matrix that withholds
     it - see lib/screenPermission.js. */
  const denied = await screenDenial({
    session, ...AGENT, action: PERM.READ, businessId: scope.businessId || sp.get('business'),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const filter = {};
  /* contacts are shared across branches - list every business the account
     may access, not just the one selected in the top bar */
  const contactBiz = globalContactBusinessFilter(scope.access);
  if (contactBiz) filter.businessId = contactBiz;
  /* pinned server-side so the discriminator can't be spoofed */
  filter.contactKind = 'Agent';

  /* Master data scope: a Location Based Agents module lists only the records
     assigned to this account's locations. */
  await applyMasterScope(filter, {
    businessId: scope.businessId || sp.get('business'),
    moduleKey: 'agent',
    locationIds: scope.access?.unrestricted ? null : scope.locationIds,
  });

  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [{ gstNo: rx }, { businessName: rx }, { shortName: rx }, { firstName: rx }, { middleName: rx }, { lastName: rx }, { userName: rx }, { billingAddressLine1: rx }];
  }

  const total = await Agent.countDocuments(filter);
  /* column-header sort (lib/listSort.js); without ?sortBy= the query
     below runs exactly as before */
  const rows = (await sortedPage(Agent, filter, sp, {
    page,
    perPage,
    keys: ['contactId', 'billingMobile', 'billingEmail', 'billingAddressLine1'],
    computed: {
      /* the Name cell: business name, else the person's name - as the list shows it */
      businessName: {
        select: 'businessName firstName lastName',
        value: (d) => String(d.businessName || '').trim()
          || [d.firstName, d.lastName].map((x) => String(x || '').trim()).filter(Boolean).join(' '),
      },
    },
  })) ?? await Agent.find(filter)
    .sort({ createdAt: -1 })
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

  /* Asked before the fields are validated: a request that is not allowed to
     happen should be refused as not allowed, rather than doing the work and
     reporting which fields the form wants. */
  const denied = await screenDenial({
    session, ...AGENT, action: PERM.CREATE, businessId: scope.businessId || body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);
  if (scope.businessId) doc.businessId = scope.businessId;
  else if (body.business && isValidObjectId(body.business)) doc.businessId = body.business;

  /* stamped here, never taken from the client */
  doc.contactKind = 'Agent';

  /* Availability scope, defaulted from the Agents module's setting. */
  const recordScope = await resolveRecordScope({
    businessId: scope.businessId || body.business,
    moduleKey: 'agent',
    requestedScope: doc.scope,
    requestedLocationIds: doc.locationIds,
    allowedLocationIds: scope.access?.unrestricted ? null : scope.locationIds,
    defaultLocationId: body.location || scope.locationId || '',
    role: session.role,
  });
  if (recordScope.error) return json({ errors: { scope: recordScope.error } }, 422);
  doc.scope = recordScope.scope;
  doc.locationIds = recordScope.locationIds;
  doc.contactId = await nextContactId(ContactType, doc.typeId);

  const created = await Agent.create(doc);
  return json({ ok: true, id: String(created._id) });
}

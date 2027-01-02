import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import ContactType from '@/models/ContactType';
import LoyaltyPoint from '@/models/LoyaltyPoint';
import { requireSession } from '@/lib/session';
import { validate, escapeRegex } from '@/lib/validate';
import { FIELDS } from '@/app/admin/contact/contact-type/fields';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { validateContactTypeLoyaltyScheme } from '@/lib/loyalty';
import { validateContactTypeApplicability } from '@/lib/contactTypeApplicability';

const CONTACT_TYPE = { screen: SCREENS.CONTACT_TYPE, label: 'contact types' };


/* /api/contact-type/<id> - read one, update, delete. */

const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const doc = await ContactType.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  /* Scoped to the requesting business (if provided) or the record's own business
     for screen permission checks. Global records (businessId: null) remain
     readable across all authorized branches. */
  const sp = new URL(req.url).searchParams;
  const denied = await screenDenial({
    session, ...CONTACT_TYPE, action: PERM.READ, businessId: sp.get('business') || doc.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const rawScheme = doc.loyaltySchemeId && isValidObjectId(String(doc.loyaltySchemeId))
    ? await LoyaltyPoint.findById(doc.loyaltySchemeId)
        .select('_id businessId loyaltyPointName active')
        .lean()
    : null;
  const scheme = rawScheme && (!doc.businessId || !rawScheme.businessId || String(rawScheme.businessId) === String(doc.businessId))
    ? rawScheme
    : null;

  return json({
    doc: {
      ...doc,
      applicableBusinessIds: Array.isArray(doc.applicableBusinessIds) ? doc.applicableBusinessIds.map(String).filter(Boolean) : [],
      applicableLocationIds: Array.isArray(doc.applicableLocationIds) ? doc.applicableLocationIds.map(String).filter(Boolean) : [],
      applicabilityConfigured: doc.applicabilityConfigured === true,
      locationPrefixes: doc.locationPrefixes && typeof doc.locationPrefixes === 'object' ? doc.locationPrefixes : {},
      loyaltySchemeId: scheme ? String(scheme._id) : '',
      loyaltySchemeName: scheme ? String(scheme.loyaltyPointName || 'Loyalty Points') : '',
      loyaltySchemeActive: scheme ? String(scheme.active || '').trim().toLowerCase() === 'yes' : false,
      loyaltyPointsApplicable: Boolean(scheme),
      _id: String(doc._id),
    },
  });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  /* Read first only to learn which business owns it; the update itself is
     unchanged. A missing record still answers 404, as it did before. */
  const existing = await ContactType.findById(id).select('businessId applicableBusinessIds applicableLocationIds applicabilityConfigured locationPrefixes').lean();
  if (!existing) return json({ error: 'Not found' }, 404);

  const denied = await screenDenial({
    session, ...CONTACT_TYPE, action: PERM.UPDATE,
    businessId: body.business || existing.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);
  doc.name = String(doc.name || '').trim().replace(/\s+/g, ' ').toUpperCase();

  const dupRx = new RegExp('^\\s*' + escapeRegex(doc.name).replace(/\\ /g, '\\s+') + '\\s*$', 'i');
  const existingDup = await ContactType.findOne({
    _id: { $ne: id },
    contactType: doc.contactType,
    name: dupRx,
  }).select('_id name contactType').lean();
  if (existingDup) {
    return json({
      error: `Contact type "${doc.name}" (${doc.contactType}) already exists and is shared across all branches.`,
      existingId: String(existingDup._id),
      errors: { name: `Contact type "${doc.name}" (${doc.contactType}) already exists.` },
    }, 409);
  }

  const schemeCheck = await validateContactTypeLoyaltyScheme({
    businessId: body.business || existing.businessId,
    loyaltySchemeId: doc.loyaltySchemeId,
  });
  if (!schemeCheck.ok) {
    return json({ errors: { loyaltySchemeId: schemeCheck.error } }, 422);
  }
  doc.loyaltySchemeId = schemeCheck.loyaltySchemeId;
  doc.loyaltyPointsApplicable = schemeCheck.loyaltyPointsApplicable;

  const rawApp = body.data?.applicability && typeof body.data.applicability === 'object'
    ? body.data.applicability
    : body.data;
  const appCheck = await validateContactTypeApplicability({
    businessIds: rawApp?.applicableBusinessIds ?? (existing.applicabilityConfigured ? existing.applicableBusinessIds : []),
    locationIds: rawApp?.applicableLocationIds ?? (existing.applicabilityConfigured ? existing.applicableLocationIds : []),
    locationPrefixes: rawApp?.locationPrefixes ?? body.data?.locationPrefixes ?? existing.locationPrefixes ?? {},
  });
  if (!appCheck.ok) {
    return json({ errors: { applicability: appCheck.error } }, 422);
  }
  doc.applicableBusinessIds = appCheck.applicableBusinessIds;
  doc.applicableLocationIds = appCheck.applicableLocationIds;
  doc.applicabilityConfigured = true;
  doc.locationPrefixes = appCheck.locationPrefixes;

  const updated = await ContactType.findByIdAndUpdate(id, { $set: doc }, { new: true, runValidators: true });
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
  const existing = await ContactType.findById(id).select('businessId applicableBusinessIds applicableLocationIds applicabilityConfigured locationPrefixes').lean();
  if (!existing) return json({ ok: true });

  const denied = await screenDenial({
    session, ...CONTACT_TYPE, action: PERM.DELETE, businessId: existing.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  await ContactType.findByIdAndDelete(id);
  return json({ ok: true });
}

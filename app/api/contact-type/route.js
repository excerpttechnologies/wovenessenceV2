import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import ContactType from '@/models/ContactType';
import LoyaltyPoint from '@/models/LoyaltyPoint';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { requireSession } from '@/lib/session';
import { resolveRefLabels } from '@/lib/refLabels';
import { validate, escapeRegex } from '@/lib/validate';
import { FIELDS } from '@/app/admin/contact/contact-type/fields';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { sortedPage } from '@/lib/listSort';
import { validateContactTypeLoyaltyScheme } from '@/lib/loyalty';
import { validateContactTypeApplicability } from '@/lib/contactTypeApplicability';
import { getSessionLocationAccess } from '@/lib/locationAccess';

const CONTACT_TYPE = { screen: SCREENS.CONTACT_TYPE, label: 'contact types' };


/* /api/contact-type - list + create. */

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

  /* Only refuses when this role has a saved permission matrix that withholds
     it - see lib/screenPermission.js. */
  const denied = await screenDenial({
    session, ...CONTACT_TYPE, action: PERM.READ, businessId: sp.get('business'),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const filter = {};
  /* Contact types are global shared master records across all branches.
     No businessId filter is applied here so a single POS CUSTOMER (or any
     other contact type) created once is visible across all four branches.
     Screen permissions and branch-scoped transactional data remain unchanged. */
  void getSessionLocationAccess;

  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [{ name: rx }, { prefix: rx }, { colorLebel: rx }, { description: rx }];
  }

  const total = await ContactType.countDocuments(filter);
  /* column-header sort (lib/listSort.js); without ?sortBy= the query
     below runs exactly as before */
  const rows = (await sortedPage(ContactType, filter, sp, {
    page,
    perPage,
    keys: ['name', 'contactType', 'prefix', 'status'],
    computed: {
      loyaltyPointsApplicable: (d) => (d.loyaltyPointsApplicable === true ? 1 : 0),
    },
    refs: ['businessId'],
  })) ?? await ContactType.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)
    .lean();

  const schemeIds = [...new Set(
    rows
      .map((r) => (r.loyaltySchemeId && isValidObjectId(String(r.loyaltySchemeId)) ? String(r.loyaltySchemeId) : null))
      .filter(Boolean)
  )];
  const schemes = schemeIds.length
    ? await LoyaltyPoint.find({ _id: { $in: schemeIds } })
        .select('_id businessId loyaltyPointName active')
        .lean()
    : [];
  const schemeMap = new Map(schemes.map((s) => [String(s._id), s]));

  const [labels, allBusinesses, allLocations] = await Promise.all([
    resolveRefLabels(rows),
    Business.find({}).select('_id name businessPrintName').lean(),
    CompanyLocation.find({}).select('_id businessId name businessPrintName').lean(),
  ]);
  const bizNameById = new Map(allBusinesses.map((x) => [String(x._id), String(x.name || x.businessPrintName || '').trim()]));
  const locById = new Map(allLocations.map((x) => [
    String(x._id),
    {
      id: String(x._id),
      businessId: String(x.businessId || ''),
      name: String(x.name || x.businessPrintName || '').trim(),
      businessName: bizNameById.get(String(x.businessId || '')) || '',
    },
  ]));
  const totalConfiguredLocations = allLocations.filter((l) => l.businessId).length;

  return json({
    rows: rows.map((r) => {
      const sid = r.loyaltySchemeId ? String(r.loyaltySchemeId) : '';
      const rawScheme = sid ? schemeMap.get(sid) : null;
      const scheme = rawScheme && (!r.businessId || !rawScheme.businessId || String(rawScheme.businessId) === String(r.businessId))
        ? rawScheme
        : null;
      const configured = r.applicabilityConfigured === true;
      const appBizIds = Array.isArray(r.applicableBusinessIds) ? r.applicableBusinessIds.map(String).filter(Boolean) : [];
      const appLocIds = Array.isArray(r.applicableLocationIds) ? r.applicableLocationIds.map(String).filter(Boolean) : [];
      const appBizLabels = configured
        ? appBizIds.map((id) => bizNameById.get(id)).filter(Boolean)
        : (r.businessId ? [labels?.businessId?.[String(r.businessId)] || bizNameById.get(String(r.businessId)) || ''] : ['All Branches']).filter(Boolean);
      const appLocLabels = configured
        ? appLocIds.map((id) => locById.get(id)?.name).filter(Boolean)
        : [];
      const isAllConfigured = configured && totalConfiguredLocations > 0 && appLocIds.length >= totalConfiguredLocations;
      return {
        ...r,
        name: String(r.name || '').toUpperCase(),
        businessName: appBizLabels.length ? appBizLabels.join(', ') : (r.businessId ? (labels?.businessId?.[String(r.businessId)] || '') : 'All Branches'),
        applicableBusinessIds: appBizIds,
        applicableLocationIds: appLocIds,
        applicabilityConfigured: configured,
        locationPrefixes: r.locationPrefixes && typeof r.locationPrefixes === 'object' ? r.locationPrefixes : {},
        applicabilityBusinessLabels: appBizLabels,
        applicabilityLocationLabels: appLocLabels,
        applicabilityAllConfigured: isAllConfigured,
        loyaltySchemeId: scheme ? String(scheme._id) : '',
        loyaltySchemeName: scheme ? String(scheme.loyaltyPointName || 'Loyalty Points') : '',
        loyaltySchemeActive: scheme ? String(scheme.active || '').trim().toLowerCase() === 'yes' : false,
        loyaltyPointsApplicable: Boolean(scheme),
        _id: String(r._id),
      };
    }),
    labels,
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

  const denied = await screenDenial({
    session, ...CONTACT_TYPE, action: PERM.CREATE, businessId: body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);
  doc.name = String(doc.name || '').trim().replace(/\s+/g, ' ').toUpperCase();
  /* Single source of truth across all branches: prevent duplicate Contact Types
     for the same normalized name and kind (Customer / Supplier / Agent). */
  const dupRx = new RegExp('^\\s*' + escapeRegex(doc.name).replace(/\\ /g, '\\s+') + '\\s*$', 'i');
  const existingDup = await ContactType.findOne({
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
  /* Store globally (businessId: null) so all current and future branches share
     the exact same record ID without creating per-branch duplicates. */
  doc.businessId = null;

  const schemeCheck = await validateContactTypeLoyaltyScheme({
    businessId: body.business || null,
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
    businessIds: rawApp?.applicableBusinessIds || [],
    locationIds: rawApp?.applicableLocationIds || [],
    locationPrefixes: rawApp?.locationPrefixes || body.data?.locationPrefixes || {},
  });
  if (!appCheck.ok) {
    return json({ errors: { applicability: appCheck.error } }, 422);
  }
  doc.applicableBusinessIds = appCheck.applicableBusinessIds;
  doc.applicableLocationIds = appCheck.applicableLocationIds;
  doc.applicabilityConfigured = true;
  doc.locationPrefixes = appCheck.locationPrefixes;

  const created = await ContactType.create(doc);
  return json({ ok: true, id: String(created._id) });
}

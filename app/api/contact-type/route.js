import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import ContactType from '@/models/ContactType';
import LoyaltyPoint from '@/models/LoyaltyPoint';
import { requireSession } from '@/lib/session';
import { resolveRefLabels } from '@/lib/refLabels';
import { validate, escapeRegex } from '@/lib/validate';
import { FIELDS } from '@/app/admin/contact/contact-type/fields';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { sortedPage } from '@/lib/listSort';
import { validateContactTypeLoyaltyScheme } from '@/lib/loyalty';
import { getSessionLocationAccess } from '@/lib/locationAccess';
import { globalContactBusinessFilter } from '@/lib/contacts';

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
  /* contact types are shared across branches like the contacts they type -
     every business the account may access, not only the selected one */
  const access = await getSessionLocationAccess(session);
  const contactBiz = globalContactBusinessFilter(access);
  if (contactBiz) filter.businessId = contactBiz;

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

  return json({
    rows: rows.map((r) => {
      const sid = r.loyaltySchemeId ? String(r.loyaltySchemeId) : '';
      const rawScheme = sid ? schemeMap.get(sid) : null;
      const scheme = rawScheme && (!r.businessId || !rawScheme.businessId || String(rawScheme.businessId) === String(r.businessId))
        ? rawScheme
        : null;
      return {
        ...r,
        name: String(r.name || '').toUpperCase(),
        loyaltySchemeId: scheme ? String(scheme._id) : '',
        loyaltySchemeName: scheme ? String(scheme.loyaltyPointName || 'Loyalty Points') : '',
        loyaltySchemeActive: scheme ? String(scheme.active || '').trim().toLowerCase() === 'yes' : false,
        loyaltyPointsApplicable: Boolean(scheme),
        _id: String(r._id),
      };
    }),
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

  const denied = await screenDenial({
    session, ...CONTACT_TYPE, action: PERM.CREATE, businessId: body.business,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  if (!ok) return json({ errors }, 422);
  doc.name = String(doc.name || '').trim().toUpperCase();
  if (body.business && isValidObjectId(body.business)) doc.businessId = body.business;

  const schemeCheck = await validateContactTypeLoyaltyScheme({
    businessId: doc.businessId || body.business,
    loyaltySchemeId: doc.loyaltySchemeId,
  });
  if (!schemeCheck.ok) {
    return json({ errors: { loyaltySchemeId: schemeCheck.error } }, 422);
  }
  doc.loyaltySchemeId = schemeCheck.loyaltySchemeId;
  doc.loyaltyPointsApplicable = schemeCheck.loyaltyPointsApplicable;

  const created = await ContactType.create(doc);
  return json({ ok: true, id: String(created._id) });
}

import dbConnect from '@/lib/db';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';

/* GET /api/loyalty-point/applicability-options
   Dynamically loads all Businesses and their Company Locations from MongoDB for
   the "APPLICABLE BUSINESS / LOCATIONS" checkbox tree on /admin/setting/loyaltypoint.
   Zero hardcoded names or IDs. */

const json = (d, s = 200) => Response.json(d, {
  status: s,
  headers: { 'Cache-Control': 'no-store' },
});

export async function GET() {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  await dbConnect();

  let denied = null;
  for (const screen of [SCREENS.LOYALTY_POINT, SCREENS.CONTACT_TYPE]) {
    for (const action of [PERM.READ, PERM.CREATE, PERM.UPDATE]) {
      denied = await screenDenial({
        session,
        screen,
        label: screen === SCREENS.CONTACT_TYPE ? 'contact types' : 'loyalty point settings',
        action,
      });
      if (!denied) break;
    }
    if (!denied) break;
  }
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const [businesses, locations] = await Promise.all([
    Business.find({})
      .select('_id name businessPrintName isActive')
      .sort({ name: 1 })
      .lean(),
    CompanyLocation.find({})
      .select('_id businessId name businessPrintName')
      .sort({ name: 1 })
      .lean(),
  ]);

  const locsByBiz = new Map();
  for (const loc of locations) {
    const bizId = loc.businessId ? String(loc.businessId) : '';
    if (!bizId) continue;
    if (!locsByBiz.has(bizId)) locsByBiz.set(bizId, []);
    locsByBiz.get(bizId).push({
      id: String(loc._id),
      businessId: bizId,
      name: String(loc.name || loc.businessPrintName || 'Unnamed Location').trim(),
    });
  }

  const tree = businesses.map((biz) => {
    const id = String(biz._id);
    return {
      id,
      name: String(biz.name || biz.businessPrintName || 'Unnamed Business').trim(),
      isActive: biz.isActive !== 'Inactive',
      locations: locsByBiz.get(id) || [],
    };
  });

  return json({
    businesses: tree,
    totalLocations: locations.filter((l) => l.businessId).length,
  });
}

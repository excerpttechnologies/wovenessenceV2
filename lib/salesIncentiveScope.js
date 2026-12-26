
import { requireReportScope } from '@/lib/reports';
import { screenDenial, SCREENS } from '@/lib/screenPermission';

/* Company / location scope + permission for the Sales Person Incentive
   APIs (26-12-2026). `business` is one company id or 'all' (All Companies =
   every company this user may see). Returns
   { scope, isAll, bizMatch, bizIds } or { response } on refusal, where
   bizMatch is the value for a `businessId` filter (null = no company filter,
   only for an unrestricted user with All Companies). */
export async function incentiveScope(session, business, location = '', action) {
  const raw = String(business ?? '').trim();
  if (!raw) return { response: Response.json({ error: 'Select a company.' }, { status: 400 }) };
  const isAll = raw === 'all';
  const loc = isAll ? '' : String(location ?? '').trim();

  const sp = new URLSearchParams({ business: raw, location: loc });
  if (!loc) sp.set('allLocations', '1');
  const scope = await requireReportScope(session, sp, { allowAllLocations: true });
  if (!scope.ok) return { response: scope.response };

  let bizIds;
  if (!isAll) bizIds = [String(scope.businessId || raw)];
  else bizIds = Array.isArray(scope.businessIds) ? scope.businessIds.map(String) : null;

  const checks = bizIds ? bizIds : [''];
  const denials = await Promise.all(checks.map((businessId) => screenDenial({
    session,
    screen: SCREENS.SALES_PERSON_INCENTIVE,
    label: 'sales person incentive',
    action,
    ...(businessId ? { businessId } : {}),
  })));
  const denied = denials.find(Boolean);
  if (denied) return { response: Response.json({ error: denied.message, code: denied.code }, { status: 403 }) };

  let bizMatch = null;
  if (bizIds && bizIds.length === 1) bizMatch = bizIds[0];
  else if (bizIds) bizMatch = { $in: bizIds };
  return { scope, isAll, bizMatch, bizIds };
}

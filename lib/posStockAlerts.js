import { isValidObjectId } from 'mongoose';
import { resolveAuthorizedScope } from '@/lib/locationAccess';

/* Who sees the cashier Stock − / + alerts (models/PosStockAlert.js) in the bell,
   and which ones. Admin / Super Admin only. Not limited to the business picked
   in the top bar - a cashier bills at their own branch while the admin may be
   looking at another - but never wider than the businesses the admin is
   authorised for (a Super Admin is unrestricted). */

export const POS_ALERT_ADMIN_ROLES = ['Admin', 'Super Admin'];

export function isPosAlertAdmin(session) {
  return POS_ALERT_ADMIN_ROLES.includes(session?.role);
}

/* Mongo filter for alerts this admin has NOT read yet, or null when none apply. */
export async function unreadPosAlertFilter(session) {
  if (!isPosAlertAdmin(session)) return null;
  if (!session.id || !isValidObjectId(String(session.id))) return null;
  const scope = await resolveAuthorizedScope(session, {});
  if (!scope.ok) return null;
  const filter = { readBy: { $ne: session.id } };
  if (scope.businessFilter) filter.businessId = scope.businessFilter;
  return filter;
}

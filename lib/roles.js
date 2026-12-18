/* Roles, most privileged first. A role that is not in this list is treated as
   the least privileged - unknown never means unrestricted. Kept in its own
   dependency-free module so client components can import ROLES without bundling
   Mongoose or models/User.js. */
export const ROLES = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  LOCATION_MANAGER: 'Location Manager',
  LOCATION_USER: 'Location User',
  CASHIER: 'Cashier',
};

export const POS_BILLS_SCREEN = '/admin/transaction/sell/pos';

export const isCashierRole = (role) => String(role || '').trim() === ROLES.CASHIER;

export function isPosBillMutation(screen, action) {
  return screen === POS_BILLS_SCREEN && (action === 'update' || action === 'delete');
}

// This restriction applies before any business-specific permissions.
export function roleScreenDenial(role, screen, action) {
  if (String(role || '').trim() !== ROLES.CASHIER || !isPosBillMutation(screen, action)) return null;
  return {
    message: 'You do not have permission to edit or delete POS bills.',
    code: 'CASHIER_POS_READ_ONLY',
  };
}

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

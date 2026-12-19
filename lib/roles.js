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
export const RECEIVED_DC_SCREEN = '/admin/transaction/interstoresell/receivedeliverychallan';

export const isCashierRole = (role) => String(role || '').trim() === ROLES.CASHIER;

const cashierScreens = new Set([
  POS_BILLS_SCREEN, RECEIVED_DC_SCREEN, '/admin/transaction/sell/pos-return',
  '/admin/cashregister', '/admin/cashregister/open',
  '/admin/contact/customer', '/admin/staff-management/staff/salesperson',
  '/admin/reports/pos-summary', '/admin/reports/pos-report', '/admin/reports/pos-credit-note',
  '/admin/reports/day-end-report', '/admin/reports/stock-summary', '/admin/reports/item-stock',
  '/admin/report/master-stock-report',
]);

export const CASHIER_MASTER_STOCK_FIELDS = new Set([
  ...['locationFilter', 'barcodeNumber', 'groupName', 'itemCode', 'hsn', 'gst', 'uom', 'qtyStart',
    'qtyEnd', 'rspStart', 'rspEnd', 'rspOfferPriceStart', 'rspOfferPriceEnd', 'dateFrom', 'dateTo']
    .map(key => 'masterStock.filters.' + key),
  ...['groupName', 'itemName', 'barcodeNumber', 'closeQty', 'hsn', 'gst', 'rsp', 'rspOfferPrice', 'uom', 'image']
    .map(key => 'masterStock.columns.' + key),
  ...['totalBarcodeCount', 'totalRecords', 'stockQuantity'].map(key => 'masterStock.summary.' + key),
]);

export const cashierScreenAllowed = (screen) => cashierScreens.has(screen);

const inwardLocations = new Set([
  'hsr', 'hsrlayout', 'templefabricshsrlayout', 'templefabricshsr',
  'rrnagar', 'rajarajeshwarinagar', 'omshreefabsrrnagar', 'suvarnafabrics',
]);
export const CASHIER_INWARD_ACTIONS = ['read', 'accept', 'reject', 'download'];

export function cashierInwardActions(permissions) {
  const saved = permissions?.[RECEIVED_DC_SCREEN];
  if (!Array.isArray(saved)) return [...CASHIER_INWARD_ACTIONS];
  return saved.includes('read') ? CASHIER_INWARD_ACTIONS.filter(action => saved.includes(action)) : [];
}

export function cashierInwardLocations(access, { businessId, locationId } = {}) {
  return (access.allowedLocations || []).filter((location) => (
    location.businessId && (!businessId || location.businessId === String(businessId))
    && (!locationId || location.locationId === String(locationId))
    && inwardLocations.has(location.name.toLowerCase().replace(/[^a-z0-9]/g, ''))
  ));
}

export function isPosBillMutation(screen, action) {
  return screen === POS_BILLS_SCREEN && (action === 'update' || action === 'delete');
}

// This restriction applies before any business-specific permissions.
export function roleScreenDenial(role, screen, action) {
  if (!isCashierRole(role)) return null;
  if (isPosBillMutation(screen, action) && action === 'delete') return {
    message: 'You do not have permission to delete POS bills.', code: 'CASHIER_POS_READ_ONLY',
  };
  if (!cashierScreenAllowed(screen) || (screen === RECEIVED_DC_SCREEN && !CASHIER_INWARD_ACTIONS.includes(action))) {
    return { message: 'This operation is outside Cashier permissions.', code: 'SCREEN_FORBIDDEN' };
  }
  return null;
}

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
export const POS_RETURN_SCREEN = '/admin/transaction/sell/pos-return';
export const IS_DELIVERY_CHALLAN_SCREEN = '/admin/transaction/interstoresell/deliverychallan';
export const IS_DC_RETURN_SCREEN = '/admin/transaction/interstoresell/dcreturn';
export const IS_PURCHASE_RETURN_SCREEN = '/admin/transaction/interstoresell/purchasereturn';
export const IS_PURCHASES_SCREEN = '/admin/transaction/interstoresell/purchases';
export const IS_SALES_INVOICE_SCREEN = '/admin/transaction/interstoresell/salesinvoice';
export const IS_SALES_RETURN_SCREEN = '/admin/transaction/interstoresell/salesreturn';
export const RECEIVED_DC_SCREEN = '/admin/transaction/interstoresell/receivedeliverychallan';
export const STOCK_TRANSFER_SCREEN = '/admin/transaction/stocktransfers/transfer';
export const BARCODE_REPORT_SCREEN = '/admin/reports/barcode-report';
export const LIBRARY_SCREEN = '/admin/reports/stock-gallery-view';

export const INTER_STORE_SCREENS = [
  IS_DELIVERY_CHALLAN_SCREEN,
  IS_DC_RETURN_SCREEN,
  IS_PURCHASE_RETURN_SCREEN,
  IS_PURCHASES_SCREEN,
  RECEIVED_DC_SCREEN,
  IS_SALES_INVOICE_SCREEN,
  IS_SALES_RETURN_SCREEN,
];

export const isCashierRole = (role) => String(role || '').trim() === ROLES.CASHIER;

const interStoreFinancialDocuments = {
  [IS_PURCHASE_RETURN_SCREEN]: 'Purchase Return',
  [IS_SALES_RETURN_SCREEN]: 'Sales Return',
  [IS_PURCHASES_SCREEN]: 'Purchase Invoice',
  [IS_SALES_INVOICE_SCREEN]: 'Sales Invoice',
};

export function interStoreFinancialScreen(pathname) {
  return Object.keys(interStoreFinancialDocuments).find(screen =>
    pathname === screen || pathname?.startsWith(screen + '/')
  );
}

/* Eligible screens for Cashiers when explicitly granted by Admin in Roles &
   Permissions. Listing a screen here does NOT grant access by itself — the
   saved RolePermission matrix, View in Sidebar flag, interStoreModes location
   eligibility, and business/location scope checks still govern everything. */
const cashierScreens = new Set([
  POS_BILLS_SCREEN,
  ...INTER_STORE_SCREENS.filter(screen => !Object.hasOwn(interStoreFinancialDocuments, screen)),
  STOCK_TRANSFER_SCREEN, POS_RETURN_SCREEN,
  '/admin/cashregister', '/admin/cashregister/open',
  '/admin/contact/customer', '/admin/staff-management/staff/salesperson',
  '/admin/reports/pos-summary', '/admin/reports/pos-report', '/admin/reports/pos-credit-note',
  '/admin/reports/day-end-report', '/admin/reports/stock-summary', '/admin/reports/item-stock',
  '/admin/report/master-stock-report',
  BARCODE_REPORT_SCREEN,
  LIBRARY_SCREEN,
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

export const CASHIER_INWARD_ACTIONS = ['read', 'accept', 'reject', 'download'];

export function cashierInwardActions(permissions) {
  const saved = permissions?.[RECEIVED_DC_SCREEN];
  if (!Array.isArray(saved)) return [];
  return saved.includes('read') ? CASHIER_INWARD_ACTIONS.filter(action => saved.includes(action)) : [];
}

export function cashierInwardLocations(access, { businessId, locationId } = {}) {
  return (access.allowedLocations || []).filter((location) => (
    location.businessId && (!businessId || location.businessId === String(businessId))
    && (!locationId || location.locationId === String(locationId))
  ));
}

export function isPosBillMutation(screen, action) {
  return screen === POS_BILLS_SCREEN && (action === 'update' || action === 'delete');
}

// POS returns are read/print only for Cashiers: refunds and exchange settlements
// are immutable once raised, so the saved matrix can never widen these actions.
export function isPosReturnMutation(screen, action) {
  return screen === POS_RETURN_SCREEN && (action === 'update' || action === 'delete');
}

// This restriction applies before any business-specific permissions.
export function roleScreenDenial(role, screen, action) {
  if (!isCashierRole(role)) return null;
  if (Object.hasOwn(interStoreFinancialDocuments, screen)) return {
    message: 'You do not have permission to view ' + interStoreFinancialDocuments[screen] + ' financial documents.',
    code: 'CASHIER_INTERSTORE_FINANCIAL',
  };
  if (isPosBillMutation(screen, action) && action === 'delete') return {
    message: 'You do not have permission to delete POS bills.', code: 'CASHIER_POS_READ_ONLY',
  };
  if (isPosReturnMutation(screen, action)) return {
    message: 'You do not have permission to modify POS returns.', code: 'CASHIER_POS_RETURN_READ_ONLY',
  };
  if (!cashierScreenAllowed(screen) || (screen === RECEIVED_DC_SCREEN && !CASHIER_INWARD_ACTIONS.includes(action))
    || (screen === STOCK_TRANSFER_SCREEN && action !== 'read')
    || (screen === BARCODE_REPORT_SCREEN && !['read', 'download'].includes(action))
    || (screen === LIBRARY_SCREEN && !['read', 'download'].includes(action))) {
    return { message: 'This operation is outside Cashier permissions.', code: 'SCREEN_FORBIDDEN' };
  }
  return null;
}

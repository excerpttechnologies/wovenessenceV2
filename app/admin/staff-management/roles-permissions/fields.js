import { CASHIER_INWARD_ACTIONS, RECEIVED_DC_SCREEN } from '@/lib/roles';
import { NAV } from '@/config/nav';
import {
  MASTER_STOCK_PERMISSION_GROUPS,
  MASTER_STOCK_ALL_KEYS,
  defaultMasterStockFieldsForRole,
} from '@/lib/masterStockPermissions';

export { MASTER_STOCK_PERMISSION_GROUPS, MASTER_STOCK_ALL_KEYS };

/* Roles & Permissions - the data behind the screen.

   THE RESOURCE LIST IS THE SIDEBAR. It is derived from config/nav.js at
   module load rather than typed out here, because a permission list that is
   maintained by hand goes stale the first time somebody adds a screen and
   forgets: the new page would then be invisible to the permission editor
   while being perfectly reachable in the app. Deriving it means adding an
   entry to NAV adds its permissions, and removing one removes them.

   One resource per sidebar leaf, keyed by href - the href is already unique
   and already stable, so it needs no second identifier invented for it.

   FRONTEND ONLY FOR NOW. Nothing here is fetched and nothing is saved. The
   matrix below is the seed the screen opens with, and edits live in React
   state until the API is built. When it is, ROLES / ACTIONS / RESOURCES stay
   as the description of the shape; only the default grants and SAMPLE_USERS
   get replaced by real reads.

   Role names are spelled exactly as lib/rbac.js already enforces them, so the
   screen and the server cannot disagree about what a role is called. */

/* ---------------------------------------------------------------- roles -- */

export const ROLES = [
  {
    k: 'Super Admin',
    label: 'Super Admin',
    tone: 'pill-red',
    locked: true,
    /* THE OWNER OF THE INSTALLATION, not a role a customer administers.

       `owner` keeps it out of this screen entirely - off the Roles tab and
       out of both role pickers - so nobody can mint a second owner account
       from here. It is still a real role that lib/rbac.js enforces, and the
       accounts that hold it keep holding it; it simply is not on offer.
       Granting or removing it is done on Masters > Users & Permissions, or
       in the database. */
    owner: true,
    defaultsAll: true,
    description: 'Unrestricted. Works across every business and location.',
  },
  {
    k: 'Admin',
    label: 'Admin',
    tone: 'pill-red',
    /* Editable, unlike the owner role above.

       Admin is the top role a CUSTOMER administers, so it has to be
       narrowable - otherwise the only roles anybody can shape are the ones
       below it. It still STARTS holding everything (defaultsAll), so nothing
       changes until somebody deliberately takes a permission away.

       It cannot lock itself out of this screen: /api/role-permission is gated
       on ADMIN_ALL from lib/rbac.js, where Admin holds '*', and that is not
       read from the saved matrix. The way back is always open. */
    defaultsAll: true,
    description: 'Everything by default, within the businesses the account is assigned to.',
  },
  {
    k: 'Location Manager',
    label: 'Location Manager',
    tone: 'pill-blue',
    description: 'Runs a branch end to end - receives, sells, transfers and bills.',
  },
  {
    k: 'Location User',
    label: 'Location User',
    tone: 'pill-blue',
    description: 'A destination branch: receives what is sent to it and sells. Cannot despatch.',
  },
  {
    k: 'Cashier',
    label: 'Cashier',
    tone: 'pill-grey',
    description: 'Bills sales, processes POS returns, and receives Delivery Challans at assigned inward locations.',
  },
];

/* Only the owner role is uneditable. Being unrestricted BY DEFAULT and being
   unchangeable are two different things, and Admin is the first: it opens
   holding everything and can be narrowed from there. */
export const isLockedRole = (role) => Boolean(ROLES.find((r) => r.k === role)?.locked);

/* Roles whose default matrix is every box - see grantsFor below. */
const startsWithEverything = (role) => Boolean(ROLES.find((r) => r.k === role)?.defaultsAll);

/* The owner role, hidden from this screen - see the note on it above. */
export const isOwnerRole = (role) => Boolean(ROLES.find((r) => r.k === role)?.owner);

/* -------------------------------------------------------------- actions -- */

export const ACTIONS = [
  { k: 'create', label: 'Create' },
  { k: 'read', label: 'Read' },
  { k: 'update', label: 'Update' },
  { k: 'download', label: 'Download' },
  { k: 'delete', label: 'Delete' },
  { k: 'adjustStock', label: 'Adjust Stock' },
  { k: 'accept', label: 'Accept' },
  { k: 'reject', label: 'Reject' },
  { k: 'generateEinvoice', label: 'Generate E-Invoice' },
  { k: 'generateEwayBill', label: 'Generate E-Way Bill' },
  { k: 'modifyWspRate', label: 'Modify WSP Rate' },
  { k: 'applyDiscount', label: 'Apply Discount' },
];

const STANDARD_ACTIONS = ACTIONS.filter((a) => !['accept', 'reject', 'generateEinvoice', 'generateEwayBill', 'modifyWspRate', 'applyDiscount'].includes(a.k));
const INTERSTORE_ACTION_KEYS = {
  '/admin/transaction/interstoresell/deliverychallan': ['create', 'read', 'update', 'download', 'delete'],
  '/admin/transaction/interstoresell/dcreturn': ['create', 'read', 'download', 'delete'],
  '/admin/transaction/interstoresell/purchasereturn': ['create', 'read', 'download'],
  '/admin/transaction/interstoresell/purchases': ['read', 'download'],
  '/admin/transaction/interstoresell/receivedeliverychallan': ['read', 'accept', 'reject', 'download'],
  '/admin/transaction/interstoresell/salesinvoice': ['create', 'read', 'download', 'delete'],
  '/admin/transaction/interstoresell/wsp-billing': ['create', 'read', 'update', 'download', 'delete', 'modifyWspRate', 'applyDiscount', 'generateEinvoice', 'generateEwayBill'],
  '/admin/transaction/interstoresell/salesreturn': ['create', 'read', 'download', 'delete', 'generateEinvoice', 'generateEwayBill'],
};

/* Barcode Report granular grants (lib/barcodePermissions.js). Offered only on
   that resource; legacy matrices that hold just `read`/`update` keep working
   through the base-action fallback described there. */
export const BARCODE_REPORT_ACTIONS = [
  { k: 'editProduct', label: 'Edit Product Details' },
  { k: 'editPricing', label: 'Edit Pricing' },
  { k: 'editSupplier', label: 'Edit Supplier Association' },
  { k: 'editImage', label: 'Edit Images' },
  { k: 'viewCost', label: 'View Purchase / Cost' },
  { k: 'viewDetailedMovements', label: 'View Detailed Stock Movements' },
  { k: 'viewSupplierDetails', label: 'View Supplier Details' },
  { k: 'correctOrigin', label: 'Correct Origin / Barcode' },
  { k: 'stockCorrection', label: 'Perform Stock Corrections' },
  { k: 'viewAudit', label: 'View Audit History' },
  { k: 'editBarcodeStatus', label: 'Edit Barcode Status' },
];

export function actionsForResource(resourceOrHref) {
  const href = typeof resourceOrHref === 'string' ? resourceOrHref : (resourceOrHref?.k || resourceOrHref?.href || '');
  if (Object.hasOwn(INTERSTORE_ACTION_KEYS, href)) {
    const allowed = INTERSTORE_ACTION_KEYS[href];
    return ACTIONS.filter((a) => allowed.includes(a.k));
  }
  if (href === '/admin/reports/barcode-report') {
    return [...STANDARD_ACTIONS, ...BARCODE_REPORT_ACTIONS];
  }
  return STANDARD_ACTIONS;
}

/* ------------------------------------------------------------ resources --

   Built from NAV. Top-level entries that are a link rather than a group
   (Dashboard, Logistic, Ledger Transaction) are collected under "General".

   Logout is not a resource - it is not a screen anybody is granted or denied,
   and offering "Logout Delete" would be nonsense. */

const SKIP_HREFS = new Set(['/logout']);

function buildGroups() {
  const groups = [];
  const general = { group: 'General', resources: [] };

  const collectResources = (items, group) => (items || []).flatMap((child) => {
    if (child.adminOnly) return [];
    if (child.href) {
      return SKIP_HREFS.has(child.href)
        ? []
        : [{ k: child.href, label: child.label, href: child.href, group }];
    }
    return collectResources(child.children, group + ' / ' + child.label);
  });

  NAV.forEach((item) => {
    /* Administrator-only screens are not part of the customer's permission
       matrix: the server gates them on ADMIN_ALL, not on a box somebody can
       untick. Leaving them out also stops the matrix offering a grant that
       would do nothing. */
    if (item.adminOnly) return;

    if (item.href && !item.children) {
      if (SKIP_HREFS.has(item.href)) return;
      general.resources.push({ k: item.href, label: item.label, href: item.href, group: 'General' });
      return;
    }
    const resources = collectResources(item.children, item.label);

    if (resources.length) groups.push({ group: item.label, resources });
  });

  /* General first - Dashboard is the screen everybody lands on. */
  return general.resources.length ? [general, ...groups] : groups;
}

export const RESOURCE_GROUPS = buildGroups();

export const RESOURCES = RESOURCE_GROUPS.flatMap((g) => g.resources);

/* Two sidebar groups use the same child label (Inter Company Sell and Sell
   both have a "Delivery Challan"), so a resource is shown with its group when
   the label alone would be ambiguous. */
const LABEL_COUNTS = RESOURCES.reduce((acc, r) => {
  acc[r.label] = (acc[r.label] || 0) + 1;
  return acc;
}, {});

export function resourceTitle(resource) {
  return LABEL_COUNTS[resource.label] > 1
    ? resource.group + ' ' + resource.label
    : resource.label;
}

export const TOTAL_GRANTS = RESOURCES.reduce((n, r) => n + actionsForResource(r).length, 0);

/* --------------------------------------------------------------- matrix --

   Seeded from what lib/rbac.js ROLE_PERMISSIONS actually allows today, so the
   screen opens on the system's real posture rather than a blank grid somebody
   has to fill in from memory.

   Expressed per sidebar GROUP rather than per screen, because that is the
   granularity the roles are actually described at - "a cashier runs the till"
   - with a short list of per-screen exceptions after it for the cases a group
   rule gets wrong. A resource the rules do not mention is granted nothing. */

const ALL = ACTIONS.map((a) => a.k);
const READ = ['read'];
const READ_DL = ['read', 'download'];
const WRITE = ['create', 'read', 'update', 'download'];
const FULL = ['create', 'read', 'update', 'download', 'delete'];

const RULES = {
  'Location Manager': {
    groups: {
      General: READ_DL,
      Masters: READ_DL,
      Inventory: WRITE,
      Contacts: WRITE,
      Transportation: WRITE,
      Purchase: FULL,
      Sell: FULL,
      'Stock Transfers': FULL,
      'Inter Company Sell': WRITE,
      'INTER STORE SELL': FULL,
      'Main Reports': READ_DL,
      Reports: READ_DL,
      'Staff Management': READ,
      'Cash Register': WRITE,
      Voucher: WRITE,
      'E-commerce': READ_DL,
    },
    resources: {
      /* administering the system is not a branch manager's job */
      '/admin/setting/users': READ,
      '/admin/staff-management/roles-permissions': READ,
      '/admin/transaction/interstoresell/receivedeliverychallan': ['read', 'accept', 'reject'],
      '/admin/transaction/interstoresell/purchases': READ_DL,
    },
  },

  /* GRC_VIEW, POS_SELL, POS_RETURN, TRANSFER_RECEIVE, TRANSFER_RETURN,
     REPORTS_VIEW. Receiving and returning a transfer are updates to a
     document somebody else raised, which is why Stock Transfers carries
     Update but not Create - this branch cannot despatch of its own accord. */
  'Location User': {
    groups: {
      General: READ,
      Masters: READ,
      Inventory: READ,
      Contacts: READ,
      Transportation: READ,
      Purchase: READ,
      Sell: READ,
      'Stock Transfers': ['read', 'update'],
      'Inter Company Sell': ['read', 'update'],
      'INTER STORE SELL': READ,
      'Main Reports': READ,
      Reports: READ,
      'Cash Register': READ,
      Voucher: READ,
      'E-commerce': READ,
    },
    resources: {
      '/admin/transaction/sell/pos': WRITE,
      '/admin/transaction/sell/pos-return': WRITE,
      '/admin/transaction/sell/deliverychallan': WRITE,
      '/admin/transaction/interstoresell/deliverychallan': WRITE,
      '/admin/transaction/interstoresell/purchasereturn': WRITE,
      '/admin/transaction/interstoresell/purchases': READ_DL,
      '/admin/transaction/interstoresell/receivedeliverychallan': ['read', 'accept'],
      '/admin/setting/users': [],
      '/admin/staff-management/roles-permissions': [],
    },
  },

  /* POS_SELL, POS_RETURN, REPORTS_VIEW and nothing else. Expressed per
     screen, because "the till" is three screens and not a sidebar group. */
  Cashier: {
    groups: {
      General: READ,
      Reports: READ,
    },
    resources: {
      [RECEIVED_DC_SCREEN]: CASHIER_INWARD_ACTIONS,
      '/admin/transaction/sell/pos': [...WRITE, 'adjustStock'],
      '/admin/transaction/sell/pos-return': ['create', 'read', 'download'],
      '/admin/cashregister': READ,
      '/admin/cashregister/open': ['create', 'read', 'update'],
    },
  },
};

function grantsFor(role, resource) {
  if (startsWithEverything(role)) return actionsForResource(resource).map((a) => a.k);
  const rule = RULES[role];
  if (!rule) return [];
  const list = Object.prototype.hasOwnProperty.call(rule.resources || {}, resource.k)
    ? rule.resources[resource.k]
    : ((rule.groups || {})[resource.group] || []);
  const allowedKeys = new Set(actionsForResource(resource).map((a) => a.k));
  return list.filter((a) => allowedKeys.has(a));
}

function buildMatrix() {
  const out = {};
  ROLES.forEach((r) => {
    out[r.k] = {};
    RESOURCES.forEach((res) => {
      out[r.k][res.k] = {};
      grantsFor(r.k, res).forEach((a) => { out[r.k][res.k][a] = true; });
    });
  });
  return out;
}

export const DEFAULT_MATRIX = buildMatrix();

/* Default navbar visibility mirrors READ permission from DEFAULT_MATRIX:
   every screen with default READ starts visible in the sidebar, and screens
   without READ stay hidden. */
export function buildDefaultNavbar(matrix = DEFAULT_MATRIX) {
  const out = {};
  ROLES.forEach((r) => {
    out[r.k] = {};
    RESOURCES.forEach((res) => {
      if (matrix[r.k]?.[res.k]?.read) {
        out[r.k][res.k] = true;
      }
    });
  });
  return out;
}

export const DEFAULT_NAVBAR = buildDefaultNavbar();

export const DEFAULT_MASTER_STOCK_FIELDS = ROLES.reduce(
  (acc, r) => ({ ...acc, [r.k]: defaultMasterStockFieldsForRole(r.k) }),
  {},
);

/* How many boxes a role holds - the "reach" figure on the Roles tab. */
export function grantedCount(matrix, role) {
  const held = (matrix && matrix[role]) || {};
  return RESOURCES.reduce(
    (n, r) => n + actionsForResource(r).filter((a) => held[r.k] && held[r.k][a.k]).length,
    0
  );
}

/* Navbar visibility summary for one sidebar group among READ-eligible screens. */
export function navbarGroupTally(matrix, navbarMatrix, role, group) {
  const held = (matrix && matrix[role]) || {};
  const navHeld = (navbarMatrix && navbarMatrix[role]) || {};
  const resources = RESOURCE_GROUPS.find((g) => g.group === group)?.resources || [];
  let eligible = 0;
  let visible = 0;
  resources.forEach((r) => {
    if (held[r.k]?.read) {
      eligible += 1;
      if (navHeld[r.k]) visible += 1;
    }
  });
  return { visible, eligible };
}

/* Granted / total within one sidebar group, for the group header.
   When `navbarMatrix` is passed, includes VIEW IN NAVBAR alongside the 5 action
   permissions (only counted when READ is enabled for that screen). */
export function groupTally(matrix, role, group, navbarMatrix = null) {
  const held = (matrix && matrix[role]) || {};
  const navHeld = (navbarMatrix && navbarMatrix[role]) || {};
  const resources = RESOURCE_GROUPS.find((g) => g.group === group)?.resources || [];
  const actionsOn = resources.reduce(
    (n, r) => n + actionsForResource(r).filter((a) => held[r.k] && held[r.k][a.k]).length,
    0
  );
  const actionsTotal = resources.reduce((n, r) => n + actionsForResource(r).length, 0);
  if (!navbarMatrix) {
    return { on: actionsOn, total: actionsTotal };
  }
  const navOn = resources.reduce(
    (n, r) => n + (held[r.k]?.read && navHeld[r.k] ? 1 : 0),
    0
  );
  return { on: actionsOn + navOn, total: actionsTotal + resources.length };
}

/* ---------------------------------------------------------------- users --

   Placeholder rows, so the table has shape to review. Replaced by a read of
   the user collection when the API lands - models/User.js already carries
   name, email, role, businessId, locationIds, isActive, allow and deny. */

export const SAMPLE_USERS = [
  { _id: 'u1', name: 'Sagar', email: 'sagar@excerpttech.example', role: 'Super Admin', scope: 'All businesses', status: 'Active', lastActive: '12 min ago' },
  { _id: 'u2', name: 'Priya Menon', email: 'priya@templefabrics.example', role: 'Location Manager', scope: 'Temple Fabrics - Warehouse', status: 'Active', lastActive: '48 min ago' },
  { _id: 'u3', name: 'Rahul Shetty', email: 'rahul@templefabrics.example', role: 'Location User', scope: 'Temple Fabrics - Jayanagar', status: 'Active', lastActive: '3 hr ago' },
  { _id: 'u4', name: 'Neha Rao', email: 'neha@omshreefabs.example', role: 'Cashier', scope: 'OMSHREE FABS - Counter 1', status: 'Active', lastActive: '26 min ago' },
  { _id: 'u5', name: 'Farah Khan', email: 'farah@omshreefabs.example', role: 'Location Manager', scope: 'OMSHREE FABS', status: 'Invited', lastActive: 'Never' },
];

export const STATUSES = ['Active', 'Invited', 'Disabled'];

export const STATUS_TONE = {
  Active: 'pill-green',
  Invited: 'pill-grey',
  Disabled: 'pill-red',
};

/* Initials for the avatar chip - first letter of up to two words, the same
   rule components/ProductImage.jsx uses for its fallback. */
export function initialsOf(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase() || '?';
}

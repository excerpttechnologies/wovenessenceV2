/* Pure client + server helper for the branch-level Purchase module restriction.

   JNR and C2 branches may see the Purchase menu and its submenu items (so the
   menu layout never shifts), but MUST NOT access Goods Received, GRC, GRT,
   Create GRC, or any associated add/edit/view/print/download route — EVEN for
   Admin and Super Admin accounts.

   Interstore Purchases (/admin/transaction/interstoresell/*) and every other
   module are explicitly NOT covered by these prefixes. */

export const PURCHASE_BRANCH_DENIED_MESSAGE =
  'Access Denied: Purchase module is not available for this branch.';
export const PURCHASE_BRANCH_DENIED_CODE = 'PURCHASE_BRANCH_RESTRICTED';

export const RESTRICTED_PURCHASE_PREFIXES = [
  '/admin/transport/delivery',
  '/admin/transaction/purchase/grc',
  '/admin/transaction/purchase/grt',
];

export const RESTRICTED_PURCHASE_SCREENS = new Set(RESTRICTED_PURCHASE_PREFIXES);

const RESTRICTED_BRANCH_PATTERN = /\b(JNR|JAYANAGAR)\b|\bC2\b/i;

/**
 * True if pathname is one of the main Purchase screens or any nested
 * add / edit / view / print / download route beneath them.
 */
export function isPurchaseModulePath(pathname) {
  const path = String(pathname || '').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  return RESTRICTED_PURCHASE_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(prefix + '/')
  );
}

/**
 * True if a screen permission key belongs to the main Purchase module.
 */
export function isRestrictedPurchaseScreen(screen) {
  return RESTRICTED_PURCHASE_SCREENS.has(String(screen || '').trim());
}

/**
 * True if a location name or shortCode represents the JNR or C2 branch.
 * Resolved dynamically from CompanyLocation master data — no hardcoded IDs.
 */
export function isRestrictedPurchaseLocationName(name) {
  const text = String(name || '').trim();
  if (!text) return false;
  return RESTRICTED_BRANCH_PATTERN.test(text);
}

export function isRestrictedPurchaseLocationDoc(loc) {
  if (!loc) return false;
  return isRestrictedPurchaseLocationName(loc.shortCode)
    || isRestrictedPurchaseLocationName(loc.name);
}

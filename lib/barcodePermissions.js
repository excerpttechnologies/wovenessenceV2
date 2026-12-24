/* Barcode Report capabilities - the single place both the detail API and its
   UI ask "may this account do X to a barcode?".

   The screen is governed by the same Roles & Permissions matrix as every
   other screen (lib/screenPermission.js, keyed by SCREENS.BARCODE_REPORT).
   On top of the base actions (read/update/...) the Barcode Report exposes
   finer-grained grants so an administrator can, say, let a role fix product
   details without letting it change prices:

     editProduct, editPricing, editSupplier, editImage,
     viewCost, viewDetailedMovements, viewSupplierDetails,
     correctOrigin, stockCorrection, viewAudit, editBarcodeStatus

   LEGACY FALLBACK: matrices saved before these actions existed only hold
   `read`/`update`. When a role's saved list for the screen does not mention
   a granular action at all, the base action stands in for it:
     edit* / correctOrigin / stockCorrection  <- `update`
     viewCost / viewDetailedMovements / viewSupplierDetails / viewAudit <- `read`
   Once an administrator ticks granular boxes on the matrix those stored
   keys are present and are honoured exactly (presence of any granular key
   disables the fallback for that screen).

   CASHIER: the role restriction in lib/roles.js already limits a Cashier to
   read/download on this screen, and this module additionally masks cost,
   supplier and detailed-movement data for that role regardless of what the
   matrix says. */

import { effectivePermissions, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { isCashierRole } from '@/lib/roles';

export const BARCODE_CAPABILITIES = {
  EDIT_PRODUCT: 'editProduct',
  EDIT_PRICING: 'editPricing',
  EDIT_SUPPLIER: 'editSupplier',
  EDIT_IMAGE: 'editImage',
  VIEW_COST: 'viewCost',
  VIEW_DETAILED_MOVEMENTS: 'viewDetailedMovements',
  VIEW_SUPPLIER_DETAILS: 'viewSupplierDetails',
  CORRECT_ORIGIN: 'correctOrigin',
  STOCK_CORRECTION: 'stockCorrection',
  VIEW_AUDIT: 'viewAudit',
  EDIT_BARCODE_STATUS: 'editBarcodeStatus',
};

export const BARCODE_GRANULAR_ACTIONS = Object.values(BARCODE_CAPABILITIES);

const ALL_ON = {
  canEditProduct: true,
  canEditPricing: true,
  canEditSupplier: true,
  canEditImage: true,
  canViewCost: true,
  canViewDetailedMovements: true,
  canViewSupplierDetails: true,
  canCorrectOrigin: true,
  canPerformStockCorrection: true,
  canViewAuditHistory: true,
  canEditBarcodeStatus: true,
};

const ALL_OFF = {
  canEditProduct: false,
  canEditPricing: false,
  canEditSupplier: false,
  canEditImage: false,
  canViewCost: false,
  canViewDetailedMovements: false,
  canViewSupplierDetails: false,
  canCorrectOrigin: false,
  canPerformStockCorrection: false,
  canViewAuditHistory: false,
  canEditBarcodeStatus: false,
};

const EDIT_KEYS = ['editProduct', 'editPricing', 'editSupplier', 'editImage', 'correctOrigin', 'stockCorrection', 'editBarcodeStatus'];
const VIEW_KEYS = ['viewCost', 'viewDetailedMovements', 'viewSupplierDetails', 'viewAudit'];

export async function computeBarcodeCapabilities({ session, businessId, locationId } = {}) {
  const role = String(session?.role || '').trim();
  if (isCashierRole(role)) {
    /* A cashier may view the report where granted, but never costs, supplier
       identification, detailed financial movements, edits or corrections. */
    return {
      ...ALL_OFF,
      canViewCost: false,
      canViewDetailedMovements: false,
      canViewSupplierDetails: false,
    };
  }
  if (!role || role === 'Super Admin') return { ...ALL_ON };

  const eff = await effectivePermissions({ session, businessId, locationId });
  if (!eff.governed) return { ...ALL_ON };

  const held = eff.screens?.[SCREENS.BARCODE_REPORT];
  const list = Array.isArray(held) ? held : [];
  const hasBase = list.includes(PERM.UPDATE);
  const hasRead = list.includes(PERM.READ);
  const hasGranular = [...EDIT_KEYS, ...VIEW_KEYS].some((k) => list.includes(k));

  const edit = (key) => (hasGranular ? list.includes(key) : hasBase);
  const view = (key) => (hasGranular ? list.includes(key) : hasRead);

  return {
    canEditProduct: edit('editProduct'),
    canEditPricing: edit('editPricing'),
    canEditSupplier: edit('editSupplier'),
    canEditImage: edit('editImage'),
    canViewCost: view('viewCost') || edit('editPricing'),
    canViewDetailedMovements: view('viewDetailedMovements'),
    canViewSupplierDetails: view('viewSupplierDetails') || edit('editSupplier'),
    canCorrectOrigin: edit('correctOrigin'),
    canPerformStockCorrection: edit('stockCorrection'),
    canViewAuditHistory: view('viewAudit'),
    canEditBarcodeStatus: edit('editBarcodeStatus'),
  };
}

/* null when the account holds `capabilityKey` (a BARCODE_CAPABILITIES value),
   otherwise a { message, code } denial for the route to answer with 403. */
export async function barcodeCapabilityDenial({ session, businessId, locationId, capability, label } = {}) {
  const caps = await computeBarcodeCapabilities({ session, businessId, locationId });
  const map = {
    editProduct: caps.canEditProduct,
    editPricing: caps.canEditPricing,
    editSupplier: caps.canEditSupplier,
    editImage: caps.canEditImage,
    viewCost: caps.canViewCost,
    viewDetailedMovements: caps.canViewDetailedMovements,
    viewSupplierDetails: caps.canViewSupplierDetails,
    correctOrigin: caps.canCorrectOrigin,
    stockCorrection: caps.canPerformStockCorrection,
    viewAudit: caps.canViewAuditHistory,
    editBarcodeStatus: caps.canEditBarcodeStatus,
  };
  if (map[capability]) return null;
  return {
    message: 'Your role is not allowed to ' + (label || 'perform this action') + ' on the barcode report. '
      + 'Ask an administrator to grant it on Staff Management > Roles & Permissions.',
    code: 'CAPABILITY_FORBIDDEN',
  };
}

/* Capability required for an edit category, or null for a read-only edit
   (nothing to enforce). Used by the PATCH route to check each section. */
export const CATEGORY_CAPABILITY = {
  product: BARCODE_CAPABILITIES.EDIT_PRODUCT,
  pricing: BARCODE_CAPABILITIES.EDIT_PRICING,
  supplier: BARCODE_CAPABILITIES.EDIT_SUPPLIER,
  image: BARCODE_CAPABILITIES.EDIT_IMAGE,
  origin: BARCODE_CAPABILITIES.CORRECT_ORIGIN,
  barcode: BARCODE_CAPABILITIES.CORRECT_ORIGIN,
  stock: BARCODE_CAPABILITIES.STOCK_CORRECTION,
  additional: BARCODE_CAPABILITIES.EDIT_PRODUCT,
  status: BARCODE_CAPABILITIES.EDIT_BARCODE_STATUS,
};

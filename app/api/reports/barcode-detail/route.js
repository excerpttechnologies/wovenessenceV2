import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import { BarcodeLabel, BARCODE_STATUS } from '@/lib/barcodeLabel';
import StockMovement, { MOVEMENT_TYPES } from '@/models/StockMovement';
import BarcodeAuditLog from '@/models/BarcodeAuditLog';
import Item from '@/models/Item';
import ProductGroup from '@/models/ProductGroup';
import Hsn from '@/models/Hsn';
import Uom from '@/models/Uom';
import Tax from '@/models/Tax';
import CompanyLocation from '@/models/CompanyLocation';
import Business from '@/models/Business';
import Grc from '@/models/Grc';
import StockPoint from '@/models/StockPoint';
import Contact from '@/models/Contact';
import { Supplier } from '@/lib/contacts';
import { resolveAgeDays } from '@/lib/stockAge';
import { requireSession } from '@/lib/session';
import { barcodeFilter, unitFor, imageUrl, withTransaction, inHandQty } from '@/lib/inventory';
import { handler } from '@/lib/apiError';
import { requirePermission, PERMISSIONS } from '@/lib/rbac';
import { screenDenial, screenDenialAny, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, assertDocumentLocationAccess } from '@/lib/locationAccess';
import { computeBarcodeCapabilities, barcodeCapabilityDenial, BARCODE_CAPABILITIES } from '@/lib/barcodePermissions';
import { derivePricing, computeFinalRate, normalizeDiscountType, round2, num } from '@/lib/barcodePricing';
import { computeBarcodeMovementProfits } from '@/lib/barcodeProfit';
import { blockedInterStoreStock } from '@/lib/interStoreStockAvailability';
import {
  VALID_BARCODE_STATUSES, statusMeta, statusLabelFor, evaluateStatusTransition, buildStatusControls,
} from '@/lib/barcodeStatus';
import { resolveBarcodePma } from '@/lib/barcodePma';

/* /api/reports/barcode-detail?barcodeNo=<no>&business=<id>[&include=movements,audit]

   ONE BARCODE, IN FULL: the row itself, the names behind its ids, where it
   came from and where it is now, its business-friendly Stock Journey, its
   location-wise stock, and reconciliation evidence against the movement
   ledger. Detailed movements and the modification history are returned only
   when asked for (include=movements / include=audit) so the first paint of
   the screen stays small; omitting `include` keeps the old behaviour of
   including `movements` for existing callers.

   PATCH saves every editable section through the same controlled workflow:
   per-section capability checks (lib/barcodePermissions.js), audit rows in
   barcodeauditlog for each changed field, a reason for pricing / stock /
   origin corrections, and the existing append-only StockMovement rows for
   anything that touches stock or origin. */

/* Per-unit ledger selection: when a batch/transferred barcode number has
   multiple barcodeLabel rows (e.g. PA11766 across WH/JNR/RRN/HSR/Suvarna),
   summing movements by barcodeNo mixes ALL rows together and triggers false
   RECONCILIATION REQUIRED warnings. Always prefer movements tied to this exact
   unit's barcodeId; fall back to barcodeNo-only rows ONLY when no barcodeId
   movement exists AND no sibling barcodeLabel shares that barcodeNo. */
function selectUnitLedgerMovements(movements, unitId, siblingCount = 1) {
  if (!Array.isArray(movements) || !movements.length) return [];
  const key = String(unitId || '');
  const own = key ? movements.filter((m) => String(m?.barcodeId || '') === key) : [];
  if (own.length > 0) return own;
  if (siblingCount <= 1) return movements;
  return [];
}

const json = (d, s = 200) => Response.json(d, { status: s });
const str = (v) => String(v ?? '').trim();
const sameText = (a, b) => String(a ?? '') === String(b ?? '');
const sameNum = (a, b) => round2(num(a)) === round2(num(b));
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const userIdOf = (session) => (isValidObjectId(String(session?.id || '')) ? new Types.ObjectId(String(session.id)) : null);

const FIELD_LABELS = {
  barcodeNo: 'Barcode Number', itemName: 'Product Name', itemCode: 'Item Code',
  description: 'Description', printDescription: 'Print Description', pma: 'PM / PMA',
  designNo: 'Design Number', hsn: 'HSN', hsnId: 'HSN', groupId: 'Group', subGroupId: 'Sub Group',
  gst: 'GST %', gstSlabId: 'GST Slab', uom: 'UOM', uomId: 'UOM',
  purchaseRate: 'Purchase Rate', discount: 'Purchase Discount', discountType: 'Discount Type',
  finalRate: 'Final Purchase Rate', rsp: 'RSP', offerPrice: 'Offer Price',
  offerDiscountPct: 'Offer Discount %', wsp: 'WSP', dp: 'DP',
  supplierId: 'Supplier', taxRegion: 'Tax Region',
  companyId: 'Company', currentLocationId: 'Current Location', quantity: 'Quantity',
  originLocationId: 'Original Location',
  grcNo: 'GRC Number', grcDate: 'GRC Date', age: 'Product Age',
  serialNumber: 'Serial Number', batchNo: 'Batch Number',
  status: 'Status', currentBusinessId: 'Current Company',
};

const PRICING_KEYS = ['purchaseRate', 'purchaseDiscount', 'discount', 'discountType', 'finalRate',
  'rsp', 'offerPrice', 'offerDiscountPct', 'rspOfferPct', 'wsp', 'dp', 'markupRSP', 'markupWSP', 'markupDP'];
const PRODUCT_KEYS = ['itemName', 'itemCode', 'description', 'printDescription', 'pma', 'designNo',
  'hsn', 'hsnId', 'gst', 'gstSlabId', 'subGroupId', 'groupId', 'uom', 'uomId'];
const SUPPLIER_KEYS = ['supplierId', 'taxRegion'];
const ORIGIN_KEYS = ['barcodeNo', 'originLocationId', 'grcNo', 'grcId', 'grcDate'];
const ADDITIONAL_KEYS = ['age', 'serialNumber', 'batchNo'];
const STOCK_KEYS = ['quantity', 'currentLocationId', 'companyId'];
const ALL_EDIT_KEYS = [...PRICING_KEYS, ...PRODUCT_KEYS, ...SUPPLIER_KEYS, ...ORIGIN_KEYS, ...ADDITIONAL_KEYS, ...STOCK_KEYS];

function valueText(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') {
    if (typeof v.toHexString === 'function') return v.toHexString();
    return JSON.stringify(v);
  }
  return String(v);
}

function taxRateOf(tax) {
  if (!tax) return null;
  const igst = Number(tax.igst);
  if (Number.isFinite(igst) && igst > 0) return igst;
  const cgst = Number(tax.cgst) || 0;
  const sgst = Number(tax.sgst) || 0;
  if (cgst + sgst > 0) return round2(cgst + sgst);
  const cess = Number(tax.cess) || 0;
  if (cess > 0) return cess;
  const m = String(tax.taxName || '').match(/[\d.]+/);
  return m ? Number(m[0]) : null;
}

function movementLabel(type) {
  switch (String(type || '')) {
    case MOVEMENT_TYPES.GRC_IN: return 'Purchase Inward';
    case MOVEMENT_TYPES.GRC_VOID: return 'Purchase Return';
    case MOVEMENT_TYPES.TRANSFER_OUT: return 'Stock Sent';
    case MOVEMENT_TYPES.TRANSFER_IN: return 'Stock Received';
    case MOVEMENT_TYPES.TRANSFER_RETURN_OUT: return 'Stock Return Sent';
    case MOVEMENT_TYPES.TRANSFER_RETURN_IN: return 'Stock Return Received';
    case MOVEMENT_TYPES.POS_OUT: return 'POS Sale';
    case MOVEMENT_TYPES.POS_RETURN_IN: return 'POS Return';
    case MOVEMENT_TYPES.ADJUST_IN:
    case MOVEMENT_TYPES.ADJUST_OUT: return 'Stock Adjustment';
    case MOVEMENT_TYPES.ORIGIN_CORRECTION: return 'Origin Correction';
    case MOVEMENT_TYPES.ECOM_OUT: return 'E-commerce Sale / Transfer';
    case MOVEMENT_TYPES.SPLIT_OUT:
    case MOVEMENT_TYPES.SPLIT_IN:
    case MOVEMENT_TYPES.SPLIT_REVERSE: return 'Barcode Split';
    case MOVEMENT_TYPES.MERGE_OUT:
    case MOVEMENT_TYPES.MERGE_IN:
    case MOVEMENT_TYPES.MERGE_REVERSE: return 'Barcode Merge';
    default: return String(type || 'Movement').replace(/_/g, ' ');
  }
}

export const PATCH = handler(async (req) => {
  const body = await req.json();
  const unitId = str(body.unitId);
  if (!isValidObjectId(unitId)) return json({ error: 'A valid barcode is required.' }, 422);

  await dbConnect();
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const initial = await BarcodeLabel.findById(unitId).lean();
  if (!initial) return json({ error: 'That barcode no longer exists.' }, 404);
  if (body.business && String(initial.businessId || '') !== String(body.business)) {
    return json({ error: 'That barcode belongs to another business.' }, 403);
  }
  const initialLocId = String(initial.currentLocationId || initial.locationId || '');
  await requirePermission(PERMISSIONS.BARCODE_GENERATE, { locationId: initialLocId || undefined });

  const locDeny = await assertDocumentLocationAccess(session, initial, {
    locationKeys: ['currentLocationId', 'locationId'],
  });
  if (locDeny) return locDeny;

  /* Roles & Permissions: editing a barcode on its Details view needs Barcode
     Report -> Update (base) and the granular capability for each section. */
  const deniedEdit = await screenDenial({ session, screen: SCREENS.BARCODE_REPORT, label: 'the barcode report', action: PERM.UPDATE, businessId: initial.businessId });
  if (deniedEdit) return json({ error: deniedEdit.message, code: deniedEdit.code }, 403);

  const caps = await computeBarcodeCapabilities({
    session, businessId: String(initial.businessId || ''), locationId: initialLocId,
  });

  /* optimistic concurrency - the caller sends the updatedAt it loaded */
  if (body.expectedUpdatedAt && initial.updatedAt) {
    if (new Date(body.expectedUpdatedAt).getTime() !== new Date(initial.updatedAt).getTime()) {
      return json({ error: 'This barcode changed while you were editing. Reload it and try again.', code: 'STALE_RECORD' }, 409);
    }
  }

  /* ------------------------------------------- status-only update -------
     The Status dropdown on the Barcode Report Details view sends ONLY
     { unitId, business?, expectedUpdatedAt?, status, reason }. It updates
     barcodeLabel.status + updatedBy and writes one BarcodeAuditLog row; it
     never changes quantity, location, pricing or the StockMovement ledger.
     Kept apart from the detail-edit flow so a status change can never be
     combined with stock/product corrections in one request. */
  if (has(body, 'status')) {
    const mixedWithEdits = ALL_EDIT_KEYS.some((k) => has(body, k))
      || ['itemId', 'pricingReason', 'stockReason', 'originReason'].some((k) => has(body, k));
    if (mixedWithEdits) {
      return json({
        error: 'Barcode status must be updated on its own. Save the other barcode changes first.',
        code: 'STATUS_MIXED_EDIT',
      }, 422);
    }
    const statusRole = String(session.role || '').trim();
    if (statusRole !== 'Super Admin' && statusRole !== 'Admin') {
      return json({
        error: 'Only a Super Admin or Admin user can change a barcode status.',
        code: 'STATUS_ROLE_FORBIDDEN',
      }, 403);
    }
    const statusDeny = await barcodeCapabilityDenial({
      session,
      businessId: String(initial.businessId || ''),
      locationId: initialLocId,
      capability: BARCODE_CAPABILITIES.EDIT_BARCODE_STATUS,
      label: 'change the barcode status',
    });
    if (statusDeny) return json({ error: statusDeny.message, code: statusDeny.code }, 403);

    const statusReason = str(body.reason);
    if (!statusReason) {
      return json({ error: 'Enter a reason for changing the barcode status.', code: 'REASON_REQUIRED' }, 422);
    }
    const targetStatus = str(body.status);
    if (!VALID_BARCODE_STATUSES.includes(targetStatus)) {
      return json({ error: 'Select a valid barcode status.', code: 'STATUS_INVALID' }, 422);
    }

    const statusLocationKey = String(initial.currentLocationId || initial.locationId || '');
    const statusMvOr = [];
    if (initial._id) statusMvOr.push({ barcodeId: initial._id });
    const initialBarcodeNo = str(initial.barcodeNo) || str(initial.barcodeGenerated);
    if (initialBarcodeNo) statusMvOr.push({ barcodeNo: initialBarcodeNo });
    const statusMovements = statusMvOr.length
      ? await StockMovement.find({ $or: statusMvOr }).select('qty barcodeId').lean()
      : [];
    const statusOwnMovs = selectUnitLedgerMovements(statusMovements, initial._id, 2);
    const statusSiblingCount = statusOwnMovs.length === 0 && statusMovements.length > 0 && initialBarcodeNo
      ? await BarcodeLabel.countDocuments({ barcodeNo: initialBarcodeNo })
      : 1;
    const statusLedgerMovs = selectUnitLedgerMovements(statusMovements, initial._id, statusSiblingCount);
    const statusLedgerBalance = round2(statusLedgerMovs.reduce((s, m) => s + (Number(m.qty) || 0), 0));
    const statusAvailableQty = inHandQty(initial);
    const statusHasLedgerRows = statusLedgerMovs.length > 0;
    const statusBalanceMismatch = initial.status === BARCODE_STATUS.IN_STOCK && statusAvailableQty > 0
      && statusHasLedgerRows && Math.abs(statusLedgerBalance - statusAvailableQty) > 1e-6;
    const statusQtyMismatch = initial.status === BARCODE_STATUS.IN_STOCK && statusAvailableQty <= 0;
    const statusDiscrepancy = statusBalanceMismatch || statusQtyMismatch;
    const statusCurrentLabel = statusLabelFor(
      initial, statusAvailableQty, statusLedgerBalance, statusHasLedgerRows, statusDiscrepancy,
    );
    const statusPendingDc = (await blockedInterStoreStock([initial], null)).size > 0;
    const statusLocDoc = statusLocationKey && isValidObjectId(statusLocationKey)
      ? await CompanyLocation.findById(statusLocationKey).select('_id businessId').lean()
      : null;
    const statusBizKeys = [initial.businessId, initial.companyId, initial.currentBusinessId]
      .map((v) => String(v || '')).filter(Boolean);
    const statusHasValidLocation = Boolean(statusLocDoc)
      && (!statusLocDoc.businessId || statusBizKeys.length === 0
        || statusBizKeys.includes(String(statusLocDoc.businessId)));
    const statusSalesHistory = (Array.isArray(initial.sales) && initial.sales.length > 0)
      || Boolean(initial.soldAt) || Boolean(initial.billingId || initial.billingNo);
    const hasNumericQty = (v) => v !== null && v !== undefined
      && String(v).trim() !== '' && Number.isFinite(Number(v));
    const statusOriginalQty = hasNumericQty(initial.receivedQtyNum)
      ? Number(initial.receivedQtyNum)
      : (hasNumericQty(initial.receivedQty)
        ? Number(initial.receivedQty)
        : Number(initial.qtyNum ?? initial.qty ?? 1));
    const statusFacts = {
      availableQty: statusAvailableQty,
      originalQty: statusOriginalQty,
      ledgerBalance: statusLedgerBalance,
      hasLedgerRows: statusHasLedgerRows,
      reconciliationBroken: statusDiscrepancy,
      pendingDc: statusPendingDc,
      hasValidLocation: statusHasValidLocation,
      hasSalesHistory: statusSalesHistory,
    };
    const evaluation = evaluateStatusTransition({
      from: str(initial.status),
      to: targetStatus,
      facts: statusFacts,
    });
    if (!evaluation.ok) {
      return json({ error: evaluation.reason, code: 'STATUS_TRANSITION_BLOCKED' }, 409);
    }

    const changedAt = new Date();
    const targetDef = statusMeta(targetStatus);
    const updatedBy = {
      userId: String(session.id || session._id || ''),
      name: String(session.name || ''),
      email: String(session.email || ''),
      at: changedAt,
    };
    const statusResult = await withTransaction(async (dbSession) => {
      const options = dbSession ? { session: dbSession } : {};
      const updateResult = await BarcodeLabel.updateOne(
        {
          _id: initial._id,
          status: initial.status,
          ...(initial.updatedAt ? { updatedAt: initial.updatedAt } : {}),
        },
        { $set: { status: targetStatus, updatedBy } },
        options,
      );
      if (!updateResult.matchedCount) {
        return { error: json({ error: 'This barcode changed while you were updating it. Reload it and try again.', code: 'STALE_RECORD' }, 409) };
      }
      const businessIdForAudit = String(initial.businessId || body.business || '');
      await BarcodeAuditLog.insertMany([{
        unitId: initial._id,
        barcodeNo: initialBarcodeNo,
        businessId: businessIdForAudit,
        companyId: isValidObjectId(businessIdForAudit) ? new Types.ObjectId(businessIdForAudit) : null,
        locationId: statusLocationKey,
        category: 'status',
        field: 'status',
        fieldLabel: 'Status',
        oldValue: statusCurrentLabel,
        newValue: targetDef?.label || targetStatus,
        reason: statusReason,
        changedBy: userIdOf(session),
        changedByName: session.name || '',
        changedByEmail: session.email || '',
        changedAt,
      }], options);
      const fresh = dbSession
        ? await BarcodeLabel.findById(initial._id).select('updatedAt status').session(dbSession).lean()
        : await BarcodeLabel.findById(initial._id).select('updatedAt status').lean();
      return {
        ok: true,
        message: 'Barcode status updated successfully.',
        status: targetStatus,
        statusLabel: targetDef?.label || targetStatus,
        updatedAt: fresh?.updatedAt || changedAt,
        updatedBy,
        changed: [{
          field: 'status',
          fieldLabel: 'Status',
          oldValue: statusCurrentLabel,
          newValue: targetDef?.label || targetStatus,
          category: 'status',
        }],
      };
    });
    if (statusResult.error) return statusResult.error;
    return json(statusResult);
  }

  const currentCompanyId = String(initial.companyId || initial.currentBusinessId || initial.businessId || '');
  const oldCurrentLocationId = String(initial.currentLocationId || initial.locationId || '');
  const oldOriginLocationId = String(initial.locationId || '');

  /* ---------------------------------------------------- what is changing -- */
  const bodyKeys = ALL_EDIT_KEYS.filter((k) => has(body, k));
  const pricingProvided = PRICING_KEYS.some((k) => has(body, k));
  const supplierProvided = SUPPLIER_KEYS.some((k) => has(body, k));
  const originProvided = ORIGIN_KEYS.some((k) => has(body, k));
  const additionalProvided = ADDITIONAL_KEYS.some((k) => has(body, k));
  const productProvided = PRODUCT_KEYS.some((k) => has(body, k));
  const companyChanged = has(body, 'companyId') && str(body.companyId) && str(body.companyId) !== currentCompanyId;
  const requestedLocationId = has(body, 'currentLocationId') ? str(body.currentLocationId) : oldCurrentLocationId;
  const locationChanged = requestedLocationId !== oldCurrentLocationId;
  const quantityProvided = has(body, 'quantity') && body.quantity !== null && String(body.quantity).trim() !== '';
  const oldQty = Number(initial.qtyNum ?? initial.qty ?? 0);
  const requestedQty = quantityProvided ? Number(body.quantity) : oldQty;
  const quantityChanged = quantityProvided && Number.isFinite(requestedQty) && requestedQty !== oldQty;
  const stockChangeRequested = companyChanged || locationChanged || quantityChanged;
  const barcodeNoChanged = has(body, 'barcodeNo') && str(body.barcodeNo) !== str(initial.barcodeNo);
  const originLocationChanged = has(body, 'originLocationId') && str(body.originLocationId) !== oldOriginLocationId;
  const grcChanged = (has(body, 'grcNo') && str(body.grcNo) !== str(initial.grcNo))
    || (has(body, 'grcId') && str(body.grcId) !== str(initial.grcId));
  const grcDateChanged = has(body, 'grcDate') && (() => {
    const n = new Date(str(body.grcDate)).getTime();
    const o = initial.stockDate ? new Date(initial.stockDate).getTime() : null;
    return !(Number.isFinite(n) && o !== null && Math.abs(n - o) < 1000);
  })();
  const originChanged = originLocationChanged || grcChanged || grcDateChanged;

  /* a sale/purchase price differs from what is stored */
  const pricingChanged = pricingProvided && (
    (has(body, 'purchaseRate') && !sameNum(body.purchaseRate, initial.purRate))
    || (has(body, 'rsp') && !sameNum(body.rsp, initial.retailPrice))
    || (has(body, 'offerPrice') && !sameNum(body.offerPrice, initial.offerPrice))
    || (has(body, 'wsp') && !sameNum(body.wsp, initial.wspPrice ?? initial.wsp))
    || (has(body, 'dp') && !sameNum(body.dp, initial.dpPrice ?? initial.dp))
    || (has(body, 'finalRate') && !sameNum(body.finalRate, initial.finalNet))
    || ((has(body, 'discount') || has(body, 'purchaseDiscount')) && !sameNum(body.discount ?? body.purchaseDiscount, initial.discount ?? initial.disc))
    || (has(body, 'discountType') && !sameText(body.discountType, initial.discountType))
    || (has(body, 'offerDiscountPct') && !sameNum(body.offerDiscountPct, initial.rspOfferPct))
    || (has(body, 'rspOfferPct') && !sameNum(body.rspOfferPct, initial.rspOfferPct))
    || (has(body, 'markupRSP') && !sameNum(body.markupRSP, initial.markupRSP))
    || (has(body, 'markupWSP') && !sameNum(body.markupWSP, initial.markupWSP))
    || (has(body, 'markupDP') && !sameNum(body.markupDP, initial.markupDP))
  );

  /* capability checks for each section that actually changes something */
  const needsCap = async (capability, label) => {
    const d = await barcodeCapabilityDenial({
      session, businessId: String(initial.businessId || ''), locationId: initialLocId, capability, label,
    });
    return d;
  };
  if (pricingChanged) {
    const d = await needsCap(BARCODE_CAPABILITIES.EDIT_PRICING, 'edit pricing');
    if (d) return json({ error: d.message, code: d.code }, 403);
  }
  if (stockChangeRequested) {
    const d = await needsCap(BARCODE_CAPABILITIES.STOCK_CORRECTION, 'perform stock corrections');
    if (d) return json({ error: d.message, code: d.code }, 403);
  }
  if (originChanged || barcodeNoChanged) {
    const d = await needsCap(BARCODE_CAPABILITIES.CORRECT_ORIGIN, 'correct the barcode origin');
    if (d) return json({ error: d.message, code: d.code }, 403);
  }
  if (supplierProvided) {
    const d = await needsCap(BARCODE_CAPABILITIES.EDIT_SUPPLIER, 'edit supplier association');
    if (d) return json({ error: d.message, code: d.code }, 403);
  }
  if (productProvided || additionalProvided || bodyKeys.length === 0) {
    const d = await needsCap(BARCODE_CAPABILITIES.EDIT_PRODUCT, 'edit product details');
    if (d) return json({ error: d.message, code: d.code }, 403);
  }

  /* reasons are mandatory for the critical corrections */
  const reasonInput = str(body.reason);
  const pricingReason = str(body.pricingReason) || reasonInput;
  const stockReason = str(body.stockReason) || reasonInput;
  const originReason = str(body.originReason) || reasonInput;
  if ((pricingChanged || stockChangeRequested || originChanged || barcodeNoChanged) && !reasonInput
    && !pricingReason && !stockReason && !originReason) {
    return json({ error: 'Enter a reason for this correction.', code: 'REASON_REQUIRED' }, 422);
  }
  if (stockChangeRequested && initial.status !== BARCODE_STATUS.IN_STOCK) {
    return json({ error: 'Stock quantity, company or location can only be corrected while the barcode is in stock.' }, 409);
  }

  if (requestedLocationId) {
    const dstCheck = await resolveAuthorizedScope(session, {
      businessId: String(body.companyId || initial.businessId || ''),
      locationId: String(requestedLocationId),
    });
    if (!dstCheck.ok) return json({ error: dstCheck.error, code: dstCheck.code }, dstCheck.status || 403);
  }

  let companyId = currentCompanyId;
  if (companyChanged) {
    const askedCompanyId = str(body.companyId);
    if (!isValidObjectId(askedCompanyId)) return json({ error: 'Select a valid Company.' }, 422);
    const company = await Business.findById(askedCompanyId).select('_id name').lean();
    if (!company) return json({ error: 'The selected company does not exist.' }, 422);
    const deniedCompany = await screenDenial({
      session, screen: SCREENS.BARCODE_REPORT, label: 'the barcode report', action: PERM.UPDATE, businessId: askedCompanyId,
    });
    if (deniedCompany) return json({ error: deniedCompany.message, code: deniedCompany.code }, 403);
    companyId = askedCompanyId;
  }

  const linkedItem = initial.itemId && isValidObjectId(String(initial.itemId))
    ? await Item.findById(initial.itemId).select('businessId name itemCode description subGroupId hsnId uomId').lean()
    : null;
  if (has(body, 'itemId') && String(body.itemId || '') !== String(initial.itemId || '')) {
    return json({ error: 'The item reference cannot be changed from the barcode detail page.' }, 422);
  }
  const itemMasterChanged = Boolean(linkedItem && (
    (has(body, 'itemName') && str(body.itemName) !== str(linkedItem.name))
    || (has(body, 'itemCode') && str(body.itemCode) !== str(linkedItem.itemCode))
    || (has(body, 'subGroupId') && str(body.subGroupId) !== String(linkedItem.subGroupId || ''))
    || (has(body, 'hsnId') && str(body.hsnId) !== String(linkedItem.hsnId || ''))
    || (has(body, 'uomId') && str(body.uomId) !== String(linkedItem.uomId || ''))
  ));
  if (itemMasterChanged) {
    const deniedItemEdit = await screenDenial({
      session, screen: SCREENS.ITEM, label: 'items', action: PERM.UPDATE,
      businessId: linkedItem.businessId || initial.businessId,
    });
    if (deniedItemEdit) return json({ error: deniedItemEdit.message, code: deniedItemEdit.code }, 403);
  }

  const currentLocationId = requestedLocationId;
  const originLocationId = has(body, 'originLocationId') ? str(body.originLocationId) : oldOriginLocationId;
  const locationIdsToValidate = [...new Set([
    currentLocationId,
    ...(companyChanged && !has(body, 'originLocationId') ? [] : [originLocationId]),
  ].filter(Boolean))];
  if (locationIdsToValidate.some((id) => !isValidObjectId(id))) {
    return json({ error: 'Select a valid Company and Location.' }, 422);
  }
  if (!currentLocationId && (stockChangeRequested || initial.status === BARCODE_STATUS.IN_STOCK)) {
    return json({ error: 'Select a Location for the selected Company.' }, 422);
  }
  if (currentLocationId) await requirePermission(PERMISSIONS.BARCODE_GENERATE, { locationId: currentLocationId });

  const locationDocs = locationIdsToValidate.length
    ? await CompanyLocation.find({ _id: { $in: locationIdsToValidate } }).select('_id businessId name').lean()
    : [];
  const savedCompany = companyId && isValidObjectId(companyId)
    ? await Business.findById(companyId).select('name').lean()
    : null;
  const locationById = new Map(locationDocs.map((location) => [String(location._id), location]));
  for (const locationId of locationIdsToValidate) {
    if (!locationById.get(locationId)) return json({ error: 'A selected location does not exist.' }, 422);
  }
  if (currentLocationId && locationById.get(currentLocationId)?.businessId
    && companyId && String(locationById.get(currentLocationId).businessId) !== companyId) {
    return json({ error: 'The selected Location does not belong to the selected Company.' }, 422);
  }

  /* ---------------------------------------------------------- validate ---- */
  const updates = {};
  const itemUpdates = {};
  const errors = [];
  const audit = [];
  const recordAudit = (category, field, oldValue, newValue, label) => {
    const oldText = valueText(oldValue);
    const newText = valueText(newValue);
    if (oldText === newText) return;
    audit.push({
      category, field, fieldLabel: label || FIELD_LABELS[field] || field,
      oldValue: oldText, newValue: newText,
      reason: category === 'pricing' ? pricingReason
        : (category === 'stock' || category === 'origin' || category === 'barcode') ? (reasonInput || originReason || stockReason)
        : reasonInput,
    });
  };

  if (quantityProvided) {
    if (!Number.isFinite(requestedQty) || requestedQty < 0) {
      errors.push('Quantity must be a valid non-negative number.');
    } else {
      if (quantityChanged) updates.qtyNum = requestedQty;
      updates.qty = String(requestedQty);
      recordAudit('stock', 'quantity', oldQty, requestedQty, 'Quantity');
    }
  }

  if (has(body, 'itemName')) {
    updates.itemName = str(body.itemName);
    recordAudit('product', 'itemName', initial.itemName || linkedItem?.name || '', updates.itemName);
  }
  if (has(body, 'itemCode')) {
    updates.itemCode = str(body.itemCode);
    recordAudit('product', 'itemCode', initial.itemCode || linkedItem?.itemCode || '', updates.itemCode);
  }
  if (has(body, 'description')) {
    updates.description = str(body.description);
    recordAudit('product', 'description', initial.description || '', updates.description);
  }
  if (has(body, 'printDescription')) {
    updates.printDescription = str(body.printDescription);
    recordAudit('product', 'printDescription', initial.printDescription || '', updates.printDescription);
  }
  if (has(body, 'pma')) {
    updates.p_m_f = str(body.pma);
    /* old value is what the report showed, so a legacy row whose PM / PMA was
       resolved from its description audits against that displayed value */
    recordAudit('product', 'pma', resolveBarcodePma(initial).value, updates.p_m_f);
  }
  if (has(body, 'designNo')) {
    updates.designNo = str(body.designNo);
    recordAudit('product', 'designNo', initial.designNo || '', updates.designNo);
  }
  if (has(body, 'hsn')) {
    updates.hsn = str(body.hsn);
    recordAudit('product', 'hsn', initial.hsn || '', updates.hsn);
  }
  if (has(body, 'uom')) updates.uom = str(body.uom);
  if (companyId && isValidObjectId(companyId) && String(initial.companyId || '') !== companyId) {
    updates.companyId = new Types.ObjectId(companyId);
  }
  if (companyChanged) {
    updates.companyId = new Types.ObjectId(companyId);
    /* The unit follows the company that owns it now: businessId is the scope
       key every report and top-bar filter reads, currentBusinessId keeps the
       same move explicit for newer rows (matches the previous behaviour). */
    updates.businessId = companyId;
    updates.currentBusinessId = new Types.ObjectId(companyId);
    recordAudit('stock', 'companyId', currentCompanyId, companyId, 'Company');
  }

  if (has(body, 'grcDate')) {
    const raw = str(body.grcDate);
    if (!raw) errors.push('Enter the GRC Date.');
    else {
      const grcDate = new Date(raw);
      if (Number.isNaN(grcDate.getTime())) errors.push('Enter a valid GRC Date.');
      else if (grcDate.getTime() > Date.now() + 24 * 60 * 60 * 1000) errors.push('The GRC Date cannot be in the future.');
      else {
        updates.stockDate = grcDate;
        recordAudit('origin', 'grcDate', initial.stockDate ? new Date(initial.stockDate) : '', grcDate, 'GRC Date');
      }
    }
  }

  if (has(body, 'age')) {
    const raw = str(body.age);
    if (!raw) {
      updates.stockAge = null;
      recordAudit('additional', 'age', initial.stockAge ?? '', '', 'Product Age');
    } else {
      const age = Number(raw);
      if (!Number.isInteger(age) || age < 0) errors.push('Age must be a whole number of days, 0 or more.');
      else if (age > 36500) errors.push('Age must be 36500 days or fewer.');
      else {
        updates.stockAge = age;
        recordAudit('additional', 'age', initial.stockAge ?? '', age, 'Product Age');
      }
    }
  }

  if (has(body, 'serialNumber')) {
    const serial = str(body.serialNumber);
    if (serial.length > 60) errors.push('Serial Number must be 60 characters or fewer.');
    else {
      updates.serialNo = serial;
      recordAudit('additional', 'serialNumber', initial.serialNo ?? '', serial, 'Serial Number');
    }
  }
  if (has(body, 'batchNo')) {
    const batchNo = str(body.batchNo);
    if (batchNo.length > 80) errors.push('Batch Number must be 80 characters or fewer.');
    else {
      updates.batchNo = batchNo;
      recordAudit('additional', 'batchNo', initial.batchNo || '', batchNo, 'Batch Number');
    }
  }

  /* GRC association - controlled correction */
  if (grcChanged) {
    const newGrcNo = str(body.grcNo);
    let grcDoc = null;
    if (newGrcNo) {
      const q = { grcNumber: newGrcNo };
      if (initial.businessId && isValidObjectId(String(initial.businessId))) q.businessId = initial.businessId;
      grcDoc = await Grc.findOne(q).select('_id grcNumber grcDate').lean();
      if (!grcDoc) errors.push(`No GRC found with number ${newGrcNo} for this business.`);
    }
    if (grcDoc) {
      updates.grcNo = str(grcDoc.grcNumber);
      updates.grcId = String(grcDoc._id);
      recordAudit('origin', 'grcNo', initial.grcNo || '', updates.grcNo, 'GRC Number');
    }
  }

  if (has(body, 'currentLocationId') && locationChanged) {
    updates.currentLocationId = new Types.ObjectId(currentLocationId);
    recordAudit('stock', 'currentLocationId', oldCurrentLocationId,
      locationById.get(currentLocationId)?.name || currentLocationId, 'Current Location');
  }
  if (originLocationChanged) {
    updates.locationId = originLocationId;
    recordAudit('origin', 'originLocationId', oldOriginLocationId,
      locationById.get(originLocationId)?.name || originLocationId, 'Original Location');
  }

  if (linkedItem && has(body, 'itemName') && str(body.itemName) !== str(linkedItem.name)) {
    if (!str(body.itemName)) errors.push('Item Name cannot be empty.');
    else itemUpdates.name = str(body.itemName);
  }
  if (linkedItem && has(body, 'itemCode') && str(body.itemCode) !== str(linkedItem.itemCode)) {
    if (!str(body.itemCode)) errors.push('Item Code cannot be empty.');
    else itemUpdates.itemCode = str(body.itemCode);
  }

  /* --------------------------------------------------------- pricing ------ */
  if (pricingProvided) {
    const p = derivePricing({
      purchaseRate: has(body, 'purchaseRate') ? body.purchaseRate : (initial.purRate ?? ''),
      discountType: has(body, 'discountType') ? body.discountType : (initial.discountType || '%'),
      discount: has(body, 'purchaseDiscount') ? body.purchaseDiscount
        : (has(body, 'discount') ? body.discount : (initial.discount ?? initial.disc ?? '')),
      finalRate: has(body, 'finalRate') ? body.finalRate : '',
      rsp: has(body, 'rsp') ? body.rsp : (initial.retailPrice ?? ''),
      offerPrice: has(body, 'offerPrice') ? body.offerPrice : (initial.offerPrice ?? ''),
      offerDiscountPct: has(body, 'offerDiscountPct') ? body.offerDiscountPct
        : (has(body, 'rspOfferPct') ? body.rspOfferPct : ''),
      wsp: has(body, 'wsp') ? body.wsp : (initial.wspPrice || initial.wsp || ''),
      dp: has(body, 'dp') ? body.dp : (initial.dpPrice || initial.dp || ''),
      markupRSP: has(body, 'markupRSP') ? body.markupRSP : initial.markupRSP,
      markupWSP: has(body, 'markupWSP') ? body.markupWSP : initial.markupWSP,
      markupDP: has(body, 'markupDP') ? body.markupDP : initial.markupDP,
    });
    const rawNums = [
      ['purchaseRate', has(body, 'purchaseRate') ? body.purchaseRate : null, 'Purchase Rate'],
      ['discount', has(body, 'discount') ? body.discount : (has(body, 'purchaseDiscount') ? body.purchaseDiscount : null), 'Purchase Discount'],
      ['finalRate', has(body, 'finalRate') ? body.finalRate : null, 'Final Purchase Rate'],
      ['rsp', has(body, 'rsp') ? body.rsp : null, 'RSP'],
      ['offerPrice', has(body, 'offerPrice') ? body.offerPrice : null, 'Offer Price'],
      ['offerDiscountPct', has(body, 'offerDiscountPct') ? body.offerDiscountPct : null, 'Offer Discount %'],
      ['wsp', has(body, 'wsp') ? body.wsp : null, 'WSP'],
      ['dp', has(body, 'dp') ? body.dp : null, 'DP'],
    ];
    for (const [key, raw, label] of rawNums) {
      if (raw === null || raw === undefined || String(raw).trim() === '') continue;
      const v = Number(raw);
      if (!Number.isFinite(v) || v < 0) errors.push(`${label} must be a valid non-negative number.`);
    }
    if (p.discountType && p.discountType !== normalizeDiscountType(initial.discountType)) {
      updates.discountType = p.discountType;
    }
    const setPrice = (field, oldVal, newVal, label, category = 'pricing') => {
      updates[field] = String(newVal);
      recordAudit(category, field, oldVal ?? '', String(newVal), label);
    };
    setPrice('purRate', initial.purRate, p.purchaseRate, 'Purchase Rate');
    setPrice('disc', initial.disc, p.discount, 'Purchase Discount');
    updates.discount = String(p.discount);
    setPrice('finalNet', initial.finalNet, p.finalRate, 'Final Purchase Rate');
    setPrice('retailPrice', initial.retailPrice, p.rsp, 'RSP');
    setPrice('offerPrice', initial.offerPrice, p.offerPrice, 'Offer Price');
    updates.rspOfferPct = String(p.offerDiscountPct);
    if (has(body, 'wsp')) {
      updates.wsp = String(p.wsp);
      setPrice('wspPrice', initial.wspPrice ?? initial.wsp, p.wsp, 'WSP');
    }
    if (has(body, 'dp')) {
      updates.dp = String(p.dp);
      setPrice('dpPrice', initial.dpPrice ?? initial.dp, p.dp, 'DP');
    }
    for (const mk of ['markupRSP', 'markupWSP', 'markupDP']) {
      if (has(body, mk)) updates[mk] = String(body[mk] ?? '');
    }
    if (has(body, 'gst')) {
      const gstVal = Number(body.gst);
      if (!Number.isFinite(gstVal) || gstVal < 0) errors.push('GST % must be a valid non-negative number.');
      else {
        updates.gst = gstVal;
        recordAudit('product', 'gst', initial.gst ?? '', gstVal, 'GST %');
      }
    }
  } else if (has(body, 'gst')) {
    const gstVal = Number(body.gst);
    if (!Number.isFinite(gstVal) || gstVal < 0) errors.push('GST % must be a valid non-negative number.');
    else {
      updates.gst = gstVal;
      recordAudit('product', 'gst', initial.gst ?? '', gstVal, 'GST %');
    }
  }

  /* GST slab - sets the rate from the tax master */
  if (has(body, 'gstSlabId')) {
    const slabId = str(body.gstSlabId);
    if (!slabId) {
      updates.gstSlabId = null;
    } else if (!isValidObjectId(slabId)) {
      errors.push('Select a valid GST Slab.');
    } else {
      const tax = await Tax.findById(slabId).select('businessId taxName igst cgst sgst cess').lean();
      if (!tax) errors.push('The selected GST Slab does not exist.');
      else {
        updates.gstSlabId = new Types.ObjectId(slabId);
        recordAudit('product', 'gstSlabId', initial.gstSlabId ? String(initial.gstSlabId) : '', slabId, 'GST Slab');
        const rate = taxRateOf(tax);
        if (rate !== null && !has(body, 'gst')) {
          updates.gst = rate;
          recordAudit('product', 'gst', initial.gst ?? '', rate, 'GST %');
        }
      }
    }
  }

  /* barcode number - controlled correction, unique within the business */
  if (has(body, 'barcodeNo') && barcodeNoChanged) {
    const newBarcodeNo = str(body.barcodeNo);
    if (!newBarcodeNo) errors.push('Barcode number cannot be empty.');
    else {
      const existing = await BarcodeLabel.findOne({
        barcodeNo: newBarcodeNo,
        _id: { $ne: unitId },
        ...(initial.businessId && isValidObjectId(String(initial.businessId)) ? { businessId: initial.businessId } : {}),
      }).select('_id').lean();
      if (existing) errors.push(`Barcode number ${newBarcodeNo} is already in use.`);
      else {
        updates.barcodeNo = newBarcodeNo;
        recordAudit('barcode', 'barcodeNo', initial.barcodeNo || '', newBarcodeNo, 'Barcode Number');
      }
    }
  }

  /* group / sub group / hsn / uom - validated against masters */
  const hasGroupSelection = has(body, 'subGroupId') || has(body, 'groupId');
  if (linkedItem && hasGroupSelection) {
    const subGroupId = str(body.subGroupId);
    const groupId = str(body.groupId);
    if (!isValidObjectId(subGroupId) || !isValidObjectId(groupId)) {
      errors.push('Select a valid Group and Sub Group.');
    } else {
      const [subGroup, group] = await Promise.all([
        ProductGroup.findById(subGroupId).select('businessId parentId name').lean(),
        ProductGroup.findById(groupId).select('businessId parentId name').lean(),
      ]);
      const ownerBusinessId = String(linkedItem.businessId || initial.businessId || '');
      const sameOwner = (master) => !master?.businessId || !ownerBusinessId || String(master.businessId) === ownerBusinessId;
      const relationshipMatches = subGroup?.parentId
        ? String(subGroup.parentId) === groupId
        : String(subGroup?._id || '') === groupId;
      if (!subGroup || !group || !sameOwner(subGroup) || !sameOwner(group) || !relationshipMatches) {
        errors.push('The selected Group and Sub Group are not a valid matching pair.');
      } else if (String(linkedItem.subGroupId || '') !== subGroupId) {
        itemUpdates.subGroupId = new Types.ObjectId(subGroupId);
        updates.groupId = groupId;
        recordAudit('product', 'subGroupId',
          linkedItem.subGroupId ? String(linkedItem.subGroupId) : '',
          subGroupId, 'Sub Group');
      }
    }
  }

  if (linkedItem && has(body, 'hsnId') && str(body.hsnId) !== String(linkedItem.hsnId || '')) {
    const hsnId = str(body.hsnId);
    const hsn = isValidObjectId(hsnId)
      ? await Hsn.findById(hsnId).select('businessId code').lean()
      : null;
    const ownerBusinessId = String(linkedItem.businessId || initial.businessId || '');
    if (!hsn || (hsn.businessId && ownerBusinessId && String(hsn.businessId) !== ownerBusinessId)) {
      errors.push('Select a valid HSN for this business.');
    } else {
      itemUpdates.hsnId = new Types.ObjectId(hsnId);
      updates.hsn = str(hsn.code);
      recordAudit('product', 'hsnId', linkedItem.hsnId ? String(linkedItem.hsnId) : '', hsnId, 'HSN');
    }
  }

  if (linkedItem && has(body, 'uomId') && str(body.uomId) !== String(linkedItem.uomId || '')) {
    const uomId = str(body.uomId);
    const uom = isValidObjectId(uomId)
      ? await Uom.findById(uomId).select('businessId name shortName').lean()
      : null;
    const ownerBusinessId = String(linkedItem.businessId || initial.businessId || '');
    if (!uom || (uom.businessId && ownerBusinessId && String(uom.businessId) !== ownerBusinessId)) {
      errors.push('Select a valid UOM for this business.');
    } else {
      itemUpdates.uomId = new Types.ObjectId(uomId);
      updates.uomId = new Types.ObjectId(uomId);
      updates.uom = str(uom.shortName || uom.name);
      recordAudit('product', 'uomId', linkedItem.uomId ? String(linkedItem.uomId) : '', uomId, 'UOM');
    }
  }

  if (has(body, 'supplierId')) {
    const deniedSupplierRead = await screenDenial({
      session, screen: SCREENS.SUPPLIER, label: 'suppliers', action: PERM.READ, businessId: initial.businessId,
    });
    if (deniedSupplierRead) return json({ error: deniedSupplierRead.message, code: deniedSupplierRead.code }, 403);

    const supplierId = str(body.supplierId);
    if (!supplierId) {
      updates.supplierId = '';
      recordAudit('supplier', 'supplierId', initial.supplierId || '', '', 'Supplier');
    } else if (!isValidObjectId(supplierId)) {
      errors.push('Select a valid supplier.');
    } else {
      const supplier = await Supplier.findById(supplierId).select('businessId').lean();
      if (!supplier) errors.push('The selected supplier does not exist.');
      else if (initial.businessId && String(supplier.businessId || '') !== String(initial.businessId)) {
        errors.push('The selected supplier belongs to another business.');
      } else {
        updates.supplierId = supplierId;
        recordAudit('supplier', 'supplierId', initial.supplierId || '', supplierId, 'Supplier');
      }
    }
  }

  if (has(body, 'taxRegion')) {
    const taxRegion = str(body.taxRegion);
    if (taxRegion.length > 120) errors.push('Tax Region must be 120 characters or fewer.');
    else {
      updates.supplierTaxRegion = taxRegion;
      recordAudit('supplier', 'taxRegion', initial.supplierTaxRegion || '', taxRegion, 'Tax Region');
    }
  }

  if (errors.length > 0) return json({ error: errors.join(' ') }, 422);

  const hasUpdates = Object.keys(updates).length > 0 && audit.length > 0;
  if (!hasUpdates && Object.keys(itemUpdates).length === 0) {
    return json({ ok: true, updated: {}, saved: {}, changed: [], message: 'No changes to save.' });
  }

  const result = await withTransaction(async (dbSession) => {
    const options = dbSession ? { session: dbSession } : {};
    const updateFilter = {
      _id: initial._id,
      status: initial.status,
      currentLocationId: initial.currentLocationId || null,
      locationId: initial.locationId || '',
      ...(initial.updatedAt ? { updatedAt: initial.updatedAt } : {}),
    };
    if (hasUpdates) {
      const updateResult = await BarcodeLabel.updateOne(updateFilter, { $set: updates }, options);
      if (!updateResult.matchedCount) {
        return { error: json({ error: 'This barcode changed while you were editing. Reload it and try again.' }, 409) };
      }
    }

    if (Object.keys(itemUpdates).length) {
      const itemResult = await Item.updateOne({ _id: initial.itemId }, { $set: itemUpdates }, options);
      if (!itemResult.matchedCount) {
        return { error: json({ error: 'The linked item no longer exists.' }, 409) };
      }
    }

    /* audit rows: one per changed field */
    const businessIdForAudit = String(companyId || initial.businessId || '');
    const locationForAudit = String(currentLocationId || oldCurrentLocationId || '');
    if (audit.length) {
      const changedAt = new Date();
      const auditDocs = audit.map((entry) => ({
        unitId: initial._id,
        barcodeNo: updates.barcodeNo || initial.barcodeNo || initial.barcodeGenerated || '',
        businessId: businessIdForAudit,
        companyId: isValidObjectId(businessIdForAudit) ? new Types.ObjectId(businessIdForAudit) : null,
        locationId: locationForAudit,
        category: entry.category,
        field: entry.field,
        fieldLabel: entry.fieldLabel,
        oldValue: entry.oldValue,
        newValue: entry.newValue,
        reason: entry.reason || reasonInput || '',
        changedBy: userIdOf(session),
        changedByName: session.name || '',
        changedByEmail: session.email || '',
        changedAt,
      }));
      await BarcodeAuditLog.insertMany(auditDocs, options);
    }

    const movementBase = {
      businessId: isValidObjectId(businessIdForAudit) ? new Types.ObjectId(businessIdForAudit) : null,
      finYear: initial.finYear || '',
      barcodeId: initial._id,
      barcodeNo: updates.barcodeNo || initial.barcodeNo || initial.barcodeGenerated || '',
      itemId: initial.itemId || null,
      itemCode: updates.itemCode || initial.itemCode || '',
      itemName: updates.itemName || initial.itemName || '',
      uom: updates.uom || initial.uom || '',
      batchType: initial.batchType || '',
      statusBefore: initial.status,
      statusAfter: initial.status,
      userId: userIdOf(session),
      userName: session.name || '',
      userEmail: session.email || '',
    };
    const auditNote = audit.map((a) => `${a.fieldLabel}: ${a.oldValue || 'blank'} -> ${a.newValue || 'blank'}`).join('; ');

    if (updates.currentLocationId !== undefined) {
      const fromLocationId = initial.currentLocationId || initial.locationId || null;
      const toLocationId = updates.currentLocationId;
      const quantity = Number(initial.qtyNum ?? initial.qty ?? 0);
      const base = {
        ...movementBase,
        refModel: 'barcodeDetailEdit',
        refNo: movementBase.barcodeNo,
        reason: stockReason || 'Current location corrected from Barcode Report',
        at: new Date(),
      };
      const locationMovements = [];
      if (fromLocationId && quantity > 0) {
        locationMovements.push({
          ...base, type: MOVEMENT_TYPES.ADJUST_OUT, qty: -quantity,
          fromLocationId, toLocationId: null,
          notes: `Barcode moved from ${fromLocationId} to ${toLocationId}. ${auditNote}`.trim(),
        });
      }
      if (quantity > 0) {
        locationMovements.push({
          ...base, type: MOVEMENT_TYPES.ADJUST_IN, qty: quantity,
          fromLocationId: null, toLocationId,
          notes: `Barcode moved from ${fromLocationId || 'unassigned'} to ${toLocationId}. ${auditNote}`.trim(),
        });
      }
      if (locationMovements.length) await StockMovement.create(locationMovements, options);
    }

    if (updates.locationId !== undefined) {
      await StockMovement.create([{
        ...movementBase,
        type: MOVEMENT_TYPES.ORIGIN_CORRECTION,
        qty: 0,
        fromLocationId: initial.locationId && isValidObjectId(String(initial.locationId))
          ? new Types.ObjectId(String(initial.locationId)) : null,
        toLocationId: updates.locationId && isValidObjectId(String(updates.locationId))
          ? new Types.ObjectId(String(updates.locationId)) : null,
        refModel: 'barcodeDetailEdit',
        refNo: movementBase.barcodeNo,
        reason: originReason || 'Origin location corrected from Barcode Report',
        notes: `Origin location changed from ${initial.locationId || 'unassigned'} to ${updates.locationId || 'unassigned'}. ${auditNote}`.trim(),
        at: new Date(),
      }], options);
    }

    if ([
      updates.businessId, updates.stockDate, updates.stockAge, updates.serialNo,
      updates.batchNo, updates.grcNo, updates.barcodeNo,
    ].some((value) => value !== undefined)) {
      await StockMovement.create([{
        ...movementBase,
        type: MOVEMENT_TYPES.ORIGIN_CORRECTION,
        qty: 0,
        fromLocationId: null,
        toLocationId: updates.currentLocationId || initial.currentLocationId || null,
        refModel: 'barcodeDetailEdit',
        refNo: movementBase.barcodeNo,
        reason: originReason || 'Barcode details corrected from Barcode Report',
        notes: auditNote || 'Barcode details corrected from Barcode Report.',
        at: new Date(),
      }], options);
    }

    if (updates.qtyNum !== undefined) {
      const oldQuantity = Number(initial.qtyNum ?? initial.qty ?? 0);
      const newQuantity = updates.qtyNum;
      const delta = newQuantity - oldQuantity;
      if (delta !== 0) {
        const locationId = updates.currentLocationId || initial.currentLocationId || initial.locationId || null;
        await StockMovement.create([{
          ...movementBase,
          type: delta > 0 ? MOVEMENT_TYPES.ADJUST_IN : MOVEMENT_TYPES.ADJUST_OUT,
          qty: delta,
          fromLocationId: delta < 0 ? locationId : null,
          toLocationId: delta > 0 ? locationId : null,
          refModel: 'barcodeDetailEdit',
          refNo: movementBase.barcodeNo,
          reason: stockReason || 'Barcode edited from detail page',
          notes: `Quantity changed from ${oldQuantity} to ${newQuantity}. ${auditNote}`.trim(),
          at: new Date(),
        }], options);
      }
    }

    return {
      ok: true,
      updated: updates,
      changed: audit.map((a) => ({ field: a.field, fieldLabel: a.fieldLabel, oldValue: a.oldValue, newValue: a.newValue, category: a.category })),
      saved: {
        companyId,
        companyName: str(savedCompany?.name),
        currentLocationId,
        locationName: str(locationById.get(currentLocationId)?.name),
        grcDate: updates.stockDate || null,
        stockAge: updates.stockAge !== undefined ? updates.stockAge : null,
        serialNo: updates.serialNo !== undefined ? updates.serialNo : '',
      },
    };
  });

  if (result.error) return result.error;
  return json(result);
});

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  const code = str(sp.get('barcodeNo'));
  if (!code) return json({ error: 'No barcode given.' }, 400);

  await dbConnect();

  const business = sp.get('business');
  const scope = await resolveAuthorizedScope(session, {
    businessId: business || '',
    locationId: sp.get('location') || '',
  });
  if (!scope.ok) return json({ error: scope.error, code: scope.code }, scope.status || 403);

  const denied = await screenDenialAny({
    session,
    screens: [SCREENS.BARCODE_REPORT, SCREENS.MASTER_STOCK_REPORT],
    action: PERM.READ,
    businessId: scope.businessId || business,
    label: 'the barcode report',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  /* A barcode number shared across companies (inter-company sale) has one row
     per company: the source row is kept as HISTORY with qty 0 and the
     destination row holds the stock. Look across every business this session
     may access and prefer the row that actually carries stock, instead of
     letting the top-bar company hide it behind the historical source row. */
  const requestedBusiness = isValidObjectId(str(business)) ? str(business) : '';
  const candidateFilter = { ...barcodeFilter([code]) };
  const access = scope.access;
  if (access && !access.unrestricted) {
    const allowedBizIds = Array.isArray(access.allowedBusinessIds)
      ? access.allowedBusinessIds.filter((id) => isValidObjectId(String(id)))
      : [];
    candidateFilter.businessId = allowedBizIds.length ? { $in: allowedBizIds } : { $in: [] };
  }
  const matches = await BarcodeLabel.find(candidateFilter).limit(50).lean();
  const activeRow = (u) => u && u.status === BARCODE_STATUS.IN_STOCK && inHandQty(u) > 0;
  const orderedMatches = [...matches].sort((a, b) => {
    const activeDiff = Number(activeRow(b)) - Number(activeRow(a));
    if (activeDiff) return activeDiff;
    if (requestedBusiness) {
      const bizDiff = Number(String(b.businessId || '') === requestedBusiness)
        - Number(String(a.businessId || '') === requestedBusiness);
      if (bizDiff) return bizDiff;
    }
    return new Date(b.updatedAt || b.createdAt || 0).getTime()
      - new Date(a.updatedAt || a.createdAt || 0).getTime();
  });

  let unit = null;
  let unitLocDeny = null;
  for (const candidate of orderedMatches) {
    if (!unitFor([candidate], code)) continue;
    const deny = await assertDocumentLocationAccess(session, candidate, {
      locationKeys: ['currentLocationId', 'locationId'],
    });
    if (deny) { if (!unitLocDeny) unitLocDeny = deny; continue; }
    unit = candidate;
    break;
  }
  if (!unit) {
    if (unitLocDeny) return unitLocDeny;
    return json({ error: 'Barcode ' + code + ' was not found.' }, 404);
  }

  const caps = await computeBarcodeCapabilities({
    session,
    businessId: String(unit.businessId || scope.businessId || ''),
    locationId: String(unit.currentLocationId || unit.locationId || ''),
  });

  const supSelect = 'businessId businessName firstName lastName contactId gstNo billingMobile billingEmail billingAddressLine1 billingAddressLine2 billingCity billingState billingZipCode';
  const rawSupKey = str(unit.supplierId);
  const supQuery = rawSupKey
    ? (isValidObjectId(rawSupKey) ? { _id: rawSupKey } : { contactId: rawSupKey })
    : null;
  const resolveSupplierDoc = async () => {
    if (!supQuery) return null;
    const fromSup = await Supplier.findOne(supQuery).select(supSelect).lean();
    if (fromSup) return fromSup;
    if (Supplier !== Contact) return Contact.findOne(supQuery).select(supSelect).lean();
    return null;
  };
  const resolveGrcDoc = async () => {
    if (unit.grcId && isValidObjectId(String(unit.grcId))) {
      const g = await Grc.findById(unit.grcId).select('grcNumber grcDate vendorDocNo stockPointName businessId locationId').lean();
      if (g) return g;
    }
    if (str(unit.grcNo)) {
      const q = { grcNumber: str(unit.grcNo) };
      if (unit.businessId && isValidObjectId(String(unit.businessId))) q.businessId = unit.businessId;
      return Grc.findOne(q).select('grcNumber grcDate vendorDocNo stockPointName businessId locationId').lean();
    }
    return null;
  };
  const grcDoc = await resolveGrcDoc();
  const currentLocationKey = String(unit.currentLocationId || unit.locationId || '');
  /* Origin is fixed when the barcode is generated: unit.locationId carries it.
     The GRC is the fallback for imported rows that never stored it. */
  const originLocationKey = String(unit.locationId || grcDoc?.locationId || '');
  const companyKey = String(unit.companyId || unit.currentBusinessId || unit.businessId || '');
  /* Original Company comes from the GRC that created the unit, so a company
     move (which updates businessId for scope) does not erase where it began. */
  const originCompanyKey = String(grcDoc?.businessId || unit.companyId || unit.currentBusinessId || unit.businessId || '');

  const [item, currentLoc, originLoc, supplier, company, originCompany, stockPointDoc] = await Promise.all([
    unit.itemId && isValidObjectId(String(unit.itemId))
      ? Item.findById(unit.itemId).select('name itemCode description image subGroupId hsnId uomId').lean() : null,
    currentLocationKey && isValidObjectId(currentLocationKey)
      ? CompanyLocation.findById(currentLocationKey).select('name businessId').lean() : null,
    originLocationKey && isValidObjectId(originLocationKey)
      ? CompanyLocation.findById(originLocationKey).select('name businessId').lean() : null,
    resolveSupplierDoc(),
    companyKey && isValidObjectId(companyKey) ? Business.findById(companyKey).select('name').lean() : null,
    originCompanyKey && isValidObjectId(originCompanyKey) ? Business.findById(originCompanyKey).select('name').lean() : null,
    unit.currentStockPointId && isValidObjectId(String(unit.currentStockPointId))
      ? StockPoint.findById(unit.currentStockPointId).select('name').lean() : null,
  ]);

  const sub = item?.subGroupId && isValidObjectId(String(item.subGroupId))
    ? await ProductGroup.findById(item.subGroupId).select('name parentId').lean() : null;
  const isSubGroup = Boolean(sub?.parentId && isValidObjectId(String(sub.parentId)));
  const group = isSubGroup
    ? await ProductGroup.findById(String(sub.parentId)).select('name').lean() : null;
  const hsn = item?.hsnId && isValidObjectId(String(item.hsnId))
    ? await Hsn.findById(item.hsnId).select('taxSlabs code').lean() : null;
  const slabId = hsn?.taxSlabs?.[0]?.gstTaxNameId;
  const [slab, unitSlab] = await Promise.all([
    slabId && isValidObjectId(String(slabId)) ? Tax.findById(slabId).select('taxName igst cgst sgst cess').lean() : null,
    unit.gstSlabId && isValidObjectId(String(unit.gstSlabId))
      ? Tax.findById(unit.gstSlabId).select('taxName igst cgst sgst cess').lean() : null,
  ]);

  const subGroupId = sub?._id ? String(sub._id) : (item?.subGroupId ? String(item.subGroupId) : '');
  const groupId = group?._id ? String(group._id)
    : (isSubGroup && sub?.parentId ? String(sub.parentId)
    : (sub?._id ? String(sub._id) : ''));
  const hsnId = hsn?._id ? String(hsn._id) : (item?.hsnId ? String(item.hsnId) : '');
  const resolvedSlab = unitSlab || slab;
  const gstSlabId = resolvedSlab?._id ? String(resolvedSlab._id) : (slab?._id ? String(slab._id) : '');
  const uomId = item?.uomId ? String(item.uomId) : (unit.uomId && isValidObjectId(String(unit.uomId)) ? String(unit.uomId) : '');

  /* the movement ledger, oldest first */
  const movements = await StockMovement.find({
    $or: [
      ...(unit._id ? [{ barcodeId: unit._id }] : []),
      { barcodeNo: str(unit.barcodeNo) || code },
    ],
  }).sort({ at: 1, createdAt: 1, _id: 1 }).lean();

  const locIds = [...new Set(
    movements.flatMap((m) => [m.fromLocationId, m.toLocationId])
      .concat([currentLocationKey, originLocationKey])
      .filter((v) => v && isValidObjectId(String(v)))
      .map(String)
  )];
  const locs = locIds.length
    ? await CompanyLocation.find({ _id: { $in: locIds } }).select('name').lean()
    : [];
  const locName = new Map(locs.map((l) => [String(l._id), l.name]));

  const includeParam = str(sp.get('include'));
  const includeList = includeParam ? includeParam.split(',').map((s) => s.trim()) : [];
  const wantMovements = (includeParam ? includeList.includes('movements') : true) && caps.canViewDetailedMovements;
  const mayViewProfit = wantMovements && caps.canViewCost;

  const effectiveFinalPrice = Number(unit.finalNet) > 0 ? Number(unit.finalNet) : Number(unit.purRate || 0);
  let balance = 0;
  const rows = movements.map((m) => {
    const qty = Number(m.qty || 0);
    balance = Math.round((balance + qty) * 1000) / 1000;
    const at = qty >= 0 ? m.toLocationId : m.fromLocationId;
    return {
      _id: String(m._id),
      location: locName.get(String(at)) || '',
      fromLocation: locName.get(String(m.fromLocationId || '')) || '',
      toLocation: locName.get(String(m.toLocationId || '')) || '',
      docDate: m.at || m.createdAt || null,
      docNo: m.refNo || '',
      refModel: m.refModel || '',
      message: m.type || '',
      typeLabel: movementLabel(m.type),
      qty,
      stockPoint: m.stockPoint || '',
      reason: m.reason || '',
      userName: m.userName || '',
      receipts: qty > 0 ? qty : null,
      issues: qty < 0 ? Math.abs(qty) : null,
      balanceQty: balance,
      finalPrice: caps.canViewCost ? effectiveFinalPrice : null,
      netAmount: caps.canViewCost ? Math.abs(qty) * effectiveFinalPrice : null,
      statusBefore: m.statusBefore || '',
      statusAfter: m.statusAfter || '',
      createdAt: m.createdAt || null,
    };
  });

  /* Realized profit per movement (POS sales and their returns only). Computed
     only for roles allowed to see cost; unauthorized roles never receive the
     profit fields in the response. */
  let profitSummary = null;
  if (mayViewProfit && movements.length) {
    const profit = await computeBarcodeMovementProfits({
      movements,
      code: str(unit.barcodeNo) || code,
      unit,
    });
    profit.byIndex.forEach((entry, index) => {
      if (!rows[index]) return;
      rows[index].profit = entry.profit;
      rows[index].profitStatus = entry.status;
      if (entry.kind) rows[index].profitKind = entry.kind;
    });
    profitSummary = profit.summary;
  }

  /* ---------------------------------------------- reconciliation ------- */
  const ledgerUnitOwnCheck = selectUnitLedgerMovements(movements, unit._id, 2);
  const unitBarcodeKey = str(unit.barcodeNo) || code;
  const unitSiblingCount = ledgerUnitOwnCheck.length === 0 && movements.length > 0 && unitBarcodeKey
    ? await BarcodeLabel.countDocuments({ barcodeNo: unitBarcodeKey })
    : 1;
  const ledgerMovements = selectUnitLedgerMovements(movements, unit._id, unitSiblingCount);
  const receipts = round2(ledgerMovements.reduce((s, m) => s + Math.max(0, Number(m.qty) || 0), 0));
  const issues = round2(ledgerMovements.reduce((s, m) => s + Math.max(0, -(Number(m.qty) || 0)), 0));
  const ledgerBalance = round2(ledgerMovements.reduce((s, m) => s + (Number(m.qty) || 0), 0));
  const availableQty = inHandQty(unit);
  const hasLedgerRows = ledgerMovements.length > 0;
  const balanceMismatch = unit.status === BARCODE_STATUS.IN_STOCK && availableQty > 0
    && hasLedgerRows && Math.abs(ledgerBalance - availableQty) > 1e-6;
  const statusMismatch = unit.status === BARCODE_STATUS.IN_STOCK && availableQty <= 0;
  const discrepancy = balanceMismatch || statusMismatch;
  const statusLabel = statusLabelFor(unit, availableQty, ledgerBalance, hasLedgerRows, discrepancy);
  const hasNumericValue = (v) => v !== null && v !== undefined
    && String(v).trim() !== '' && Number.isFinite(Number(v));
  const originalQty = hasNumericValue(unit.receivedQtyNum)
    ? Number(unit.receivedQtyNum)
    : (hasNumericValue(unit.receivedQty)
      ? Number(unit.receivedQty)
      : Number(unit.qtyNum ?? unit.qty ?? 1));

  /* Status dropdown model: which statuses exist, which is selected, and which
     the signed-in account may switch to with the current reconciliation facts. */
  const statusRole = String(session.role || '').trim();
  const statusPendingDc = (await blockedInterStoreStock([unit], null)).size > 0;
  const statusBizKeys = [unit.businessId, unit.companyId, unit.currentBusinessId]
    .map((v) => String(v || '')).filter(Boolean);
  const statusHasValidLocation = Boolean(currentLoc)
    && (!currentLoc.businessId || statusBizKeys.length === 0
      || statusBizKeys.includes(String(currentLoc.businessId)));
  const statusSalesHistory = (Array.isArray(unit.sales) && unit.sales.length > 0)
    || Boolean(unit.soldAt) || Boolean(unit.billingId || unit.billingNo);
  const statusRoleAllowed = statusRole === 'Super Admin' || statusRole === 'Admin';
  const statusCanEdit = statusRoleAllowed && Boolean(caps.canEditBarcodeStatus);
  const statusDenyReason = !statusRoleAllowed
    ? 'Only a Super Admin or Admin user can change a barcode status.'
    : (statusCanEdit ? ''
      : 'Your role is not allowed to change the barcode status. Ask an administrator to grant Edit Barcode Status on Staff Management > Roles & Permissions.');
  const statusControls = buildStatusControls({
    storedStatus: str(unit.status),
    currentLabel: statusLabel,
    canEdit: statusCanEdit,
    denyReason: statusDenyReason,
    facts: {
      availableQty,
      originalQty,
      ledgerBalance,
      hasLedgerRows,
      reconciliationBroken: discrepancy,
      pendingDc: statusPendingDc,
      hasValidLocation: statusHasValidLocation,
      hasSalesHistory: statusSalesHistory,
    },
  });
  const pma = resolveBarcodePma(unit);

  const warnings = [];
  if (balanceMismatch) {
    warnings.push({
      code: 'BALANCE_MISMATCH',
      message: `Stored status is IN STOCK with available quantity ${availableQty}, but the movement ledger of ${ledgerMovements.length} row(s) for this unit nets to ${ledgerBalance} (receipts ${receipts}, issues ${issues}).`,
      evidence: ledgerMovements.map((m) => String(m._id)),
    });
  }
  if (statusMismatch) {
    warnings.push({
      code: 'STATUS_MISMATCH',
      message: `Stored status is IN STOCK but available quantity is ${availableQty}.`,
      evidence: movements.slice(-3).map((m) => String(m._id)),
    });
  }
  const dateOnlyMovements = movements.filter((m) => {
    const d = m.at ? new Date(m.at) : null;
    if (!d || Number.isNaN(d.getTime())) return false;
    return d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;
  });
  if (dateOnlyMovements.length) {
    warnings.push({
      code: 'DATE_ONLY_TIMESTAMP',
      message: `${dateOnlyMovements.length} movement date(s) are stored as midnight UTC (12:00 AM UTC), which displays as 05:30 AM IST when the document carried a date but no time. The stored timestamps were not altered.`,
      evidence: dateOnlyMovements.map((m) => String(m._id)),
    });
  }
  const timeOf = (m) => new Date(m.at || m.createdAt || 0).getTime();
  const firstSale = movements.find((m) => String(m.type) === MOVEMENT_TYPES.POS_OUT);
  const firstReceipt = movements.find((m) => [MOVEMENT_TYPES.GRC_IN, MOVEMENT_TYPES.ADJUST_IN, MOVEMENT_TYPES.MERGE_IN, MOVEMENT_TYPES.SPLIT_IN].includes(String(m.type)));
  if (firstSale && firstReceipt && timeOf(firstSale) < timeOf(firstReceipt)) {
    warnings.push({
      code: 'CHRONOLOGY',
      message: 'A POS sale is dated before the first recorded receipt in the ledger. Document dates may have been entered without a time or imported from another system.',
      evidence: [String(firstSale._id), String(firstReceipt._id)],
    });
  }

  /* ---------------------------------------------- stock journey -------- */
  const journey = [];
  const used = new Set();
  const locOf = (id) => locName.get(String(id || '')) || '';
  const rowStatus = (type) => {
    switch (String(type)) {
      case MOVEMENT_TYPES.GRC_IN: return 'Received';
      case MOVEMENT_TYPES.GRC_VOID: return 'Returned';
      case MOVEMENT_TYPES.POS_OUT: return 'Sold';
      case MOVEMENT_TYPES.POS_RETURN_IN: return 'Returned to Stock';
      case MOVEMENT_TYPES.ADJUST_IN: return 'Increased';
      case MOVEMENT_TYPES.ADJUST_OUT: return 'Decreased';
      case MOVEMENT_TYPES.ORIGIN_CORRECTION: return 'Corrected';
      case MOVEMENT_TYPES.TRANSFER_OUT: return 'In Transit';
      case MOVEMENT_TYPES.TRANSFER_IN: return 'Received';
      case MOVEMENT_TYPES.TRANSFER_RETURN_OUT: return 'Return In Transit';
      case MOVEMENT_TYPES.TRANSFER_RETURN_IN: return 'Return Received';
      case MOVEMENT_TYPES.ECOM_OUT: return 'Despatched';
      default: return movementLabel(type);
    }
  };
  for (let i = 0; i < movements.length; i += 1) {
    if (used.has(i)) continue;
    const m = movements[i];
    const type = String(m.type || '');
    const isOut = type === MOVEMENT_TYPES.TRANSFER_OUT || type === MOVEMENT_TYPES.TRANSFER_RETURN_OUT;
    const pairType = type === MOVEMENT_TYPES.TRANSFER_OUT ? MOVEMENT_TYPES.TRANSFER_IN
      : (type === MOVEMENT_TYPES.TRANSFER_RETURN_OUT ? MOVEMENT_TYPES.TRANSFER_RETURN_IN : null);
    if (isOut && pairType) {
      let j = -1;
      for (let k = i + 1; k < movements.length; k += 1) {
        if (used.has(k)) continue;
        const n = movements[k];
        if (String(n.type) !== pairType) continue;
        if (str(m.refNo) && str(n.refNo) && str(m.refNo) !== str(n.refNo)) continue;
        if (!str(m.refNo) && m.refId && n.refId && String(m.refId) !== String(n.refId)) continue;
        if (str(m.refNo) || m.refId) { j = k; break; }
      }
      if (j !== -1) {
        const n = movements[j];
        used.add(i); used.add(j);
        const qty = Math.abs(Number(m.qty ?? n.qty ?? 0));
        journey.push({
          id: `j-${String(m._id)}`,
          date: m.at || m.createdAt || null,
          transaction: type === MOVEMENT_TYPES.TRANSFER_RETURN_OUT ? 'Stock Return Sent' : 'Stock Sent',
          from: locOf(m.fromLocationId),
          to: locOf(n.toLocationId || m.toLocationId || n.fromLocationId),
          reference: str(m.refNo) || str(n.refNo),
          qty,
          status: 'Completed',
          movementIds: [String(m._id), String(n._id)],
          rawTypes: [type, String(n.type)],
        });
        continue;
      }
    }
    used.add(i);
    journey.push({
      id: `j-${String(m._id)}`,
      date: m.at || m.createdAt || null,
      transaction: movementLabel(type),
      from: locOf(m.fromLocationId),
      to: locOf(m.toLocationId),
      reference: str(m.refNo),
      qty: Math.abs(Number(m.qty ?? 0)),
      status: rowStatus(type),
      movementIds: [String(m._id)],
      rawTypes: [type],
    });
  }

  /* ---------------------------------------------- location balances ---- */
  const locBalances = new Map();
  const bump = (id, delta) => {
    const key = String(id || '');
    if (!key) return;
    locBalances.set(key, round2((locBalances.get(key) || 0) + delta));
  };
  movements.forEach((m) => {
    const qty = Number(m.qty) || 0;
    if (qty > 0 && m.toLocationId) bump(m.toLocationId, qty);
    if (qty < 0 && m.fromLocationId) bump(m.fromLocationId, qty);
  });
  if (currentLocationKey && availableQty > 0 && !locBalances.has(currentLocationKey)) {
    locBalances.set(currentLocationKey, round2(availableQty));
  }
  const allLocKeys = new Set([...locBalances.keys(), ...[currentLocationKey, originLocationKey].filter(Boolean)]);
  const lastKnownLocation = availableQty <= 0 ? (currentLoc?.name || originLoc?.name || '') : '';
  const stockEntries = [...allLocKeys].map((id) => {
    const q = round2(locBalances.get(id) || 0);
    return {
      locationId: id,
      location: locName.get(id) || (id === currentLocationKey ? (currentLoc?.name || '') : (id === originLocationKey ? (originLoc?.name || '') : '')),
      availableQty: q,
      status: q > 0 ? 'IN STOCK' : 'OUT OF STOCK',
      isCurrent: id === currentLocationKey,
      isOrigin: id === originLocationKey,
      isLastKnown: Boolean(availableQty <= 0 && id === currentLocationKey),
    };
  }).sort((a, b) => (Number(b.isCurrent) - Number(a.isCurrent)) || (b.availableQty - a.availableQty));
  const unpairedTransit = journey
    .filter((j) => j.status === 'In Transit' || j.status === 'Return In Transit')
    .reduce((s, j) => s + (Number(j.qty) || 0), 0);
  const stockSummary = {
    entries: stockEntries,
    totalAvailable: availableQty,
    originalWarehouse: {
      companyId: originCompanyKey,
      companyName: str(originCompany?.name),
      locationId: originLocationKey,
      location: originLoc?.name || locOf(originLocationKey),
      grcNo: str(unit.grcNo) || str(grcDoc?.grcNumber),
      grcDate: unit.stockDate || grcDoc?.grcDate || null,
      quantity: originalQty,
    },
    currentStock: {
      companyId: companyKey,
      companyName: str(company?.name),
      locationId: currentLocationKey,
      location: currentLoc?.name || locOf(currentLocationKey),
      stockPoint: str(stockPointDoc?.name) || str(grcDoc?.stockPointName) || '',
      availableQty,
      status: statusLabel,
    },
    lastKnownLocation,
    inTransitQty: round2(unpairedTransit || (unit.status === BARCODE_STATUS.IN_TRANSIT ? availableQty : 0)),
  };

  const latestTransfer = [...movements].reverse().find((m) => /TRANSFER/i.test(String(m.type || '')) && str(m.refNo));
  const latestBilling = [...movements].reverse().find((m) => /POS_OUT|SALE/i.test(String(m.type || '')) && str(m.refNo));
  const lastMovementDate = movements.length ? (movements[movements.length - 1].at || movements[movements.length - 1].createdAt || null) : null;

  const supplierReadDenied = supplier
    ? await screenDenial({
      session, screen: SCREENS.SUPPLIER, label: 'suppliers', action: PERM.READ, businessId: supplier.businessId,
    })
    : null;
  const mayReadSupplierDetails = caps.canViewSupplierDetails && !supplierReadDenied;
  const mayViewCost = caps.canViewCost;

  const supplierName = mayReadSupplierDetails && supplier
    ? [supplier.businessName || [supplier.firstName, supplier.lastName].filter(Boolean).join(' ')]
      .filter(Boolean)
      .concat(supplier.contactId ? ['[' + supplier.contactId + ']'] : [])
      .join(' ')
    : '';

  const barcodeImageUrl = imageUrl(unit.imageUrl || unit.filePath || '', unit.barcodeNo || unit.barcodeGenerated, unit.oldBarcode);
  const itemImageUrl = imageUrl(str(item?.image));

  const pricing = derivePricing({
    purchaseRate: unit.purRate,
    discountType: unit.discountType || '%',
    purchaseDiscount: unit.discount ?? unit.disc ?? '',
    finalRate: unit.finalNet,
    rsp: unit.retailPrice,
    offerPrice: unit.offerPrice,
    offerDiscountPct: unit.rspOfferPct,
    wsp: unit.wspPrice ?? unit.wsp,
    dp: unit.dpPrice ?? unit.dp,
    markupRSP: unit.markupRSP,
    markupWSP: unit.markupWSP,
    markupDP: unit.markupDP,
  });

  const wantAudit = includeList.includes('audit') && caps.canViewAuditHistory;
  let auditRows = [];
  if (wantAudit) {
    const logs = await BarcodeAuditLog.find({
      $or: [{ unitId: unit._id }, ...(str(unit.barcodeNo) ? [{ barcodeNo: str(unit.barcodeNo) }] : [])],
    }).sort({ changedAt: -1, _id: -1 }).limit(200).lean();
    const auditBizIds = [...new Set(logs.map((l) => String(l.businessId || '')).filter((v) => isValidObjectId(v)))];
    const auditLocIds = [...new Set(logs.map((l) => String(l.locationId || '')).filter((v) => isValidObjectId(v)))];
    const [auditBizDocs, auditLocDocs] = await Promise.all([
      auditBizIds.length ? Business.find({ _id: { $in: auditBizIds } }).select('name').lean() : [],
      auditLocIds.length ? CompanyLocation.find({ _id: { $in: auditLocIds } }).select('name').lean() : [],
    ]);
    const auditBizName = new Map(auditBizDocs.map((b) => [String(b._id), b.name]));
    const auditLocName = new Map(auditLocDocs.map((l) => [String(l._id), l.name]));
    auditRows = logs.map((l) => ({
      _id: String(l._id),
      category: l.category || '',
      field: l.field || '',
      fieldLabel: l.fieldLabel || l.field || '',
      oldValue: l.oldValue ?? '',
      newValue: l.newValue ?? '',
      reason: l.reason || '',
      changedBy: l.changedByName || l.changedByEmail || 'System',
      changedByEmail: l.changedByEmail || '',
      changedAt: l.changedAt || l.createdAt || null,
      businessId: l.businessId || '',
      business: auditBizName.get(String(l.businessId || '')) || '',
      locationId: l.locationId || '',
      location: locName.get(String(l.locationId || '')) || auditLocName.get(String(l.locationId || '')) || '',
    }));
  }

  const response = {
    detail: {
      unitId: String(unit._id),
      updatedAt: unit.updatedAt || null,
      businessId: str(unit.businessId),
      barcodeImageUrl,
      barcodeImageStored: String(unit.imageUrl ?? ''),
      itemImageUrl,
      itemName: item?.name || str(unit.itemName) || str(unit.itemCode),
      itemCode: str(unit.itemCode) || item?.itemCode || '',
      barcodeNo: str(unit.barcodeNo),
      barcodeGenerated: str(unit.barcodeGenerated),
      /* Description and Print Description are separate fields; older rows
         with only printDescription fall back to it for Description. */
      description: str(unit.description) || str(unit.printDescription) || item?.description || '',
      printDescription: str(unit.printDescription),
      hsn: str(unit.hsn),
      gst: unit.gst ?? '',
      uom: str(unit.uom),
      status: str(unit.status),
      statusLabel,
      updatedBy: unit.updatedBy || null,
      quantity: Number(unit.qtyNum ?? unit.qty ?? 0),
      originalQty,
      availableQty,
      imageUrl: barcodeImageUrl || itemImageUrl,

      purchaseRate: mayViewCost ? (unit.purRate ?? null) : null,
      discountType: mayViewCost ? (pricing.discountType || '%') : '',
      discount: mayViewCost ? (pricing.discount || null) : null,
      rsp: unit.retailPrice ?? null,
      offerPrice: unit.offerPrice ?? null,
      offerDiscountPct: pricing.offerDiscountPct,
      offerDiscountAmount: pricing.offerDiscountAmount,
      wsp: mayViewCost ? (pricing.wsp || null) : null,
      finalRate: mayViewCost ? (pricing.finalRate || null) : null,
      dp: mayViewCost ? (pricing.dp || null) : null,
      markupRSP: mayViewCost ? num(unit.markupRSP) : null,
      markupWSP: mayViewCost ? num(unit.markupWSP) : null,
      markupDP: mayViewCost ? num(unit.markupDP) : null,

      subGroup: (sub && isSubGroup ? sub.name : '') || '',
      group: group?.name || (sub && !isSubGroup ? sub.name : '') || '',
      gstSlab: resolvedSlab?.taxName || (str(unit.gst) ? 'GST ' + str(unit.gst) + ' %' : ''),
      subGroupId,
      groupId,
      hsnId,
      gstSlabId,
      uomId,
      pma: pma.value,
      pmaStored: pma.stored,
      pmaSource: pma.source,
      designNo: str(unit.designNo || unit.supplierDescription),
      taxRegion: mayReadSupplierDetails ? (str(unit.supplierTaxRegion) || str(supplier?.billingState)) : '',
      source: str(unit.source),

      supplierId: mayReadSupplierDetails ? str(unit.supplierId) : '',
      supplierDisplayName: mayReadSupplierDetails && supplier
        ? str(supplier.businessName) || [supplier.firstName, supplier.lastName].filter(Boolean).join(' ')
        : '',
      supplierCode: mayReadSupplierDetails ? str(supplier?.contactId) : '',
      supplierGstin: mayReadSupplierDetails ? str(supplier?.gstNo) : '',
      supplierContact: mayReadSupplierDetails ? str(supplier?.billingMobile) : '',
      supplierEmail: mayReadSupplierDetails ? str(supplier?.billingEmail) : '',
      supplierAddress: mayReadSupplierDetails ? [
        supplier?.billingAddressLine1, supplier?.billingAddressLine2,
        supplier?.billingCity, supplier?.billingState, supplier?.billingZipCode,
      ].map(str).filter(Boolean).join(', ') : '',
      supplierName,
      purchaseInvoiceNo: str(grcDoc?.vendorDocNo),

      companyId: companyKey,
      companyName: str(company?.name),
      currentCompanyId: companyKey,
      currentCompanyName: str(company?.name),
      locationId: currentLocationKey,
      currentLocationId: currentLocationKey,
      originLocationId: originLocationKey,
      currentLocation: currentLoc?.name || '',
      originLocation: originLoc?.name || '',
      originalCompanyId: originCompanyKey,
      originalCompanyName: str(originCompany?.name),
      currentStockPoint: str(stockPointDoc?.name) || '',
      grcId: str(unit.grcId) || str(grcDoc?._id || ''),
      grcNo: str(unit.grcNo) || str(grcDoc?.grcNumber),
      grcDate: unit.stockDate || grcDoc?.grcDate || unit.createdAt || null,
      barcodeGeneratedAt: unit.createdAt || null,
      stockAge: resolveAgeDays({
        stockDate: unit.stockDate, grcDate: grcDoc?.grcDate, createdAt: unit.createdAt, stockAge: unit.stockAge,
      }),
      serialNo: unit.serialNo ?? unit.billSlNo ?? '',
      batchNo: str(unit.batchNo),
      transferNo: str(unit.transferNo) || str(latestTransfer?.refNo),
      billingNo: str(unit.billingNo) || str(latestBilling?.refNo),
      lastTransferNo: str(latestTransfer?.refNo),
      lastSalesBillNo: str(latestBilling?.refNo),
      lastMovementDate,
    },
    permissions: caps,
    statusControls,
    reconciliation: {
      availableQty,
      ledgerBalance,
      receipts,
      issues,
      originalQty,
      storedStatus: str(unit.status),
      statusLabel,
      hasLedgerRows,
      discrepancy,
      balanceMismatch,
      statusMismatch,
    },
    warnings,
    journey,
    stockSummary,
    history: unit.sourceMovements?.length || unit.sourceStock?.length ? {
      movements: (unit.sourceMovements || []).map((m) => ({ ...m, locationId: undefined, stockPointId: undefined })),
      totals: unit.sourceTotals || null,
      stock: (unit.sourceStock || []).map((s) => ({ ...s, locationId: undefined, stockPointId: undefined })),
    } : null,
  };
  if (wantMovements) response.movements = rows;
  if (mayViewProfit && profitSummary) response.profitSummary = profitSummary;
  if (wantAudit) response.audit = auditRows;
  return json(response);
}


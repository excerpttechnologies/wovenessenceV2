/* Barcode lifecycle status - one client-safe definition shared by the Barcode
   Report detail API and its Status dropdown.

   The stored statuses are the seven BARCODE_STATUS values in lib/barcodeLabel.js.
   Two further labels - OUT OF STOCK and RECONCILIATION REQUIRED - are calculated
   from the row and its StockMovement ledger; they are never written to the
   database and are never valid API targets.

   Only two manual transitions are safe without touching stock quantity or the
   movement ledger, so only those are offered:
     IN_STOCK -> VOID  (mark returned / void, while in stock and reconciled)
     VOID -> IN_STOCK  (restore to stock, only when the ledger, quantity,
                        location, pending delivery challans and sale history
                        all agree)
   Every other status is owned by an inventory workflow (POS Sale/Return,
   Stock Transfer, inter-company transfer, Barcode Merge) and stays read-only
   here with the workflow named in the reason. */

export const BARCODE_STATUS_VALUES = {
  IN_STOCK: 'IN_STOCK',
  IN_TRANSIT: 'IN_TRANSIT',
  SOLD: 'SOLD',
  RETURN_IN_TRANSIT: 'RETURN_IN_TRANSIT',
  VOID: 'VOID',
  HISTORY: 'HISTORY',
  MERGED: 'MERGED',
};

export const BARCODE_STATUS_DEFINITIONS = [
  {
    value: 'IN_STOCK',
    label: 'IN STOCK',
    description: 'Available in stock at the barcode current location.',
  },
  {
    value: 'IN_TRANSIT',
    label: 'IN TRANSIT',
    description: 'Despatched on a stock transfer and awaiting receipt at the destination.',
  },
  {
    value: 'SOLD',
    label: 'SOLD',
    description: 'Sold through the POS Sale / Sales Invoice workflow.',
  },
  {
    value: 'RETURN_IN_TRANSIT',
    label: 'RETURN IN TRANSIT',
    description: 'Returned from a destination and awaiting receipt back at the source.',
  },
  {
    value: 'VOID',
    label: 'RETURNED / VOID',
    description: 'Returned to the vendor / voided and no longer available as stock.',
  },
  {
    value: 'HISTORY',
    label: 'HISTORY',
    description: 'Historical source row kept for its movement history after an ownership transfer.',
  },
  {
    value: 'MERGED',
    label: 'MERGED',
    description: 'Consumed by Tools > Barcode Merge and kept for genealogy.',
  },
];

export const BARCODE_DERIVED_STATUS_DEFINITIONS = [
  {
    value: 'DERIVED:OUT_OF_STOCK',
    key: 'OUT OF STOCK',
    label: 'OUT OF STOCK',
    description: 'Stored status is IN STOCK but the current available quantity is 0.',
  },
  {
    value: 'DERIVED:RECONCILIATION_REQUIRED',
    key: 'RECONCILIATION REQUIRED',
    label: 'RECONCILIATION REQUIRED',
    description: 'Stored status is IN STOCK but the available quantity does not agree with the movement ledger.',
  },
];

export const VALID_BARCODE_STATUSES = BARCODE_STATUS_DEFINITIONS.map((s) => s.value);

const STATUS_META = new Map(BARCODE_STATUS_DEFINITIONS.map((s) => [s.value, s]));

export function statusMeta(value) {
  return STATUS_META.get(String(value || '')) || null;
}

/* The one display-label rule for a stored status plus its stock reconciliation
   facts (moved here from the barcode-detail route so API and dropdown agree). */
export function statusLabelFor(unit, availableQty, ledgerBalance, hasLedgerRows, reconciliationBroken) {
  const stored = String(unit?.status ?? '').trim();
  if (stored === BARCODE_STATUS_VALUES.IN_TRANSIT) return 'IN TRANSIT';
  if (stored === BARCODE_STATUS_VALUES.RETURN_IN_TRANSIT) return 'RETURN IN TRANSIT';
  if (stored === BARCODE_STATUS_VALUES.SOLD) return 'SOLD';
  if (stored === BARCODE_STATUS_VALUES.VOID) return 'RETURNED / VOID';
  if (stored === BARCODE_STATUS_VALUES.HISTORY) return availableQty > 0 ? 'IN STOCK' : 'OUT OF STOCK';
  if (stored === BARCODE_STATUS_VALUES.MERGED) return 'MERGED';
  if (stored === BARCODE_STATUS_VALUES.IN_STOCK) {
    if (availableQty <= 0) return 'OUT OF STOCK';
    if (reconciliationBroken) return 'RECONCILIATION REQUIRED';
    if (hasLedgerRows && Math.abs(ledgerBalance - availableQty) > 1e-6) return 'RECONCILIATION REQUIRED';
    return 'IN STOCK';
  }
  return stored ? stored.replace(/_/g, ' ') : 'RECONCILIATION REQUIRED';
}

const WORKFLOW_OWNER = {
  SOLD: 'POS Sale / Sales Invoice',
  IN_TRANSIT: 'Stock Transfer despatch',
  RETURN_IN_TRANSIT: 'Stock Transfer return',
  HISTORY: 'inter-company ownership transfer',
  MERGED: 'Barcode Merge',
  VOID: 'Purchase Return (GRT) / GRC void',
};

const PENDING_DC_REASON = 'Stock is pending purchase acceptance. Accept the Delivery Challan before changing this barcode status.';

const fmtQty = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.round(n * 1000) / 1000) : String(v ?? '0');
};

function targetControlledReason(to) {
  switch (to) {
    case 'SOLD':
      return 'SOLD is controlled by the POS Sale / Sales Invoice workflow. Use POS Return for a sold barcode.';
    case 'IN_TRANSIT':
      return 'IN TRANSIT is controlled by Stock Transfer. Despatch the barcode on a stock transfer instead.';
    case 'RETURN_IN_TRANSIT':
      return 'RETURN IN TRANSIT is controlled by the Stock Transfer return workflow.';
    case 'HISTORY':
      return 'HISTORY is created automatically by the inter-company ownership transfer workflow.';
    case 'MERGED':
      return 'MERGED is created automatically by Tools > Barcode Merge.';
    default:
      return 'This status is controlled by an inventory workflow and cannot be set manually.';
  }
}

function manualBlockReason(from, facts = {}) {
  const availableQty = Number(facts.availableQty ?? 0) || 0;
  const ledgerBalance = Number(facts.ledgerBalance ?? 0) || 0;
  const originalQty = Number(facts.originalQty ?? 0) || 0;
  const exceedsOriginal = originalQty > 0 && availableQty > originalQty + 1e-6;
  if (from === BARCODE_STATUS_VALUES.IN_STOCK) {
    if (facts.reconciliationBroken) {
      return `Stock reconciliation is required before changing status: available quantity ${fmtQty(availableQty)} does not agree with the movement ledger balance ${fmtQty(ledgerBalance)}. Resolve the reconciliation first.`;
    }
    if (exceedsOriginal) {
      return `Available quantity ${fmtQty(availableQty)} exceeds the original generated quantity ${fmtQty(originalQty)}. Correct it through the Stock Correction workflow before changing status.`;
    }
    if (availableQty <= 0) {
      return 'Current available quantity is 0 (OUT OF STOCK). Correct stock through the Stock Correction workflow before changing status.';
    }
    if (facts.pendingDc) return PENDING_DC_REASON;
  }
  if (from === BARCODE_STATUS_VALUES.VOID) {
    if (availableQty <= 0) return 'Current available quantity is 0, so this barcode cannot be restored to IN STOCK.';
    if (exceedsOriginal) {
      return `Available quantity ${fmtQty(availableQty)} exceeds the original generated quantity ${fmtQty(originalQty)}. Correct it through the Stock Correction workflow before changing status.`;
    }
    if (facts.pendingDc) return PENDING_DC_REASON;
    if (!facts.hasValidLocation) {
      return 'The barcode has no valid current stock location for this company. Set the location through the stock correction workflow first.';
    }
    if (facts.hasSalesHistory) {
      return 'This barcode has sales / return history. Restore it through POS Return instead of changing the status manually.';
    }
    if (!facts.hasLedgerRows) {
      return 'No stock movements exist for this barcode, so stock availability cannot be verified.';
    }
    if (Math.abs(ledgerBalance - availableQty) > 1e-6) {
      return `Stock movements do not agree with the available quantity (ledger balance ${fmtQty(ledgerBalance)}, available ${fmtQty(availableQty)}). Correct it through the stock correction workflow first.`;
    }
  }
  return '';
}

/* Server-side validation used by the status-only PATCH branch. */
export function evaluateStatusTransition({ from, to, facts = {} } = {}) {
  const source = String(from || '');
  const target = String(to || '');
  if (!VALID_BARCODE_STATUSES.includes(target)) {
    return { ok: false, reason: 'Select a valid barcode status.' };
  }
  if (target === source) {
    const block = (source === BARCODE_STATUS_VALUES.IN_STOCK || source === BARCODE_STATUS_VALUES.VOID)
      ? manualBlockReason(source, facts) : '';
    return { ok: false, reason: block || `The barcode is already ${statusMeta(source)?.label || source}.` };
  }
  if (source === BARCODE_STATUS_VALUES.IN_STOCK && target === BARCODE_STATUS_VALUES.VOID) {
    const block = manualBlockReason(source, facts);
    return block ? { ok: false, reason: block } : { ok: true, reason: '' };
  }
  if (source === BARCODE_STATUS_VALUES.VOID && target === BARCODE_STATUS_VALUES.IN_STOCK) {
    const block = manualBlockReason(source, facts);
    return block ? { ok: false, reason: block } : { ok: true, reason: '' };
  }
  if (target === BARCODE_STATUS_VALUES.IN_STOCK || target === BARCODE_STATUS_VALUES.VOID) {
    /* Moving INTO stock or void from a workflow-owned status is not a manual
       operation - name the workflow that owns the current status. */
    const owner = WORKFLOW_OWNER[source] || 'inventory';
    return {
      ok: false,
      reason: `The barcode is ${statusMeta(source)?.label || source}, which is controlled by the ${owner} workflow. No manual status change is allowed from this status.`,
    };
  }
  return { ok: false, reason: targetControlledReason(target) };
}

/* The complete dropdown model sent to the Barcode Report Details view. */
export function buildStatusControls({
  storedStatus, currentLabel, canEdit = false, denyReason = '', facts = {},
} = {}) {
  const stored = String(storedStatus || '').trim();
  const shown = String(currentLabel || '').trim()
    || (statusMeta(stored)?.label || stored.replace(/_/g, ' ') || 'UNKNOWN');
  const permissionReason = denyReason || 'You do not have permission to change barcode status.';
  const options = [];
  let selectedValue = stored;

  for (const def of BARCODE_STATUS_DEFINITIONS) {
    const isCurrent = def.value === stored && def.label === shown;
    let disabled = false;
    let reason = '';
    if (!canEdit) {
      disabled = true;
      reason = permissionReason;
    } else {
      const evaluation = evaluateStatusTransition({ from: stored, to: def.value, facts });
      if (isCurrent) {
        disabled = true;
        reason = evaluation.reason || 'This is the current status.';
      } else if (!evaluation.ok) {
        disabled = true;
        reason = evaluation.reason;
      }
    }
    options.push({
      value: def.value,
      label: def.label,
      description: def.description,
      stored: true,
      derived: false,
      isCurrent,
      disabled,
      reason,
    });
    if (isCurrent) selectedValue = def.value;
  }

  for (const def of BARCODE_DERIVED_STATUS_DEFINITIONS) {
    const isCurrent = def.key === shown;
    options.push({
      value: def.value,
      label: def.label,
      description: def.description,
      stored: false,
      derived: true,
      isCurrent,
      disabled: true,
      reason: `${def.description} Resolve this through the Stock Correction / reconciliation workflow.`,
    });
    if (isCurrent) selectedValue = def.value;
  }

  if (!options.some((o) => o.isCurrent)) {
    /* A stored status whose display label is calculated (e.g. HISTORY shown as
       IN STOCK) or an unknown legacy value - show the displayed label as the
       selected current entry so it is never mistaken for another stored one. */
    const meta = statusMeta(stored);
    const owner = WORKFLOW_OWNER[stored] || 'inventory';
    options.unshift({
      value: '__current__',
      label: shown,
      description: 'Currently displayed status.',
      stored: false,
      derived: false,
      isCurrent: true,
      disabled: true,
      reason: `Stored status is ${meta?.label || stored || 'unknown'}, which is controlled by the ${owner} workflow and cannot be selected directly.`,
    });
    selectedValue = '__current__';
  }

  return {
    storedStatus: stored,
    currentLabel: shown,
    selectedValue,
    canEdit: Boolean(canEdit),
    denyReason: canEdit ? '' : permissionReason,
    options,
  };
}

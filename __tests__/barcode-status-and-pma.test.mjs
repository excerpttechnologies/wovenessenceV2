import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BARCODE_STATUS_DEFINITIONS,
  BARCODE_DERIVED_STATUS_DEFINITIONS,
  VALID_BARCODE_STATUSES,
  statusLabelFor,
  evaluateStatusTransition,
  buildStatusControls,
} from '@/lib/barcodeStatus';
import { resolveBarcodePma } from '@/lib/barcodePma';
import {
  BARCODE_CAPABILITIES,
  CATEGORY_CAPABILITY,
  computeBarcodeCapabilities,
} from '@/lib/barcodePermissions';

const IN_STOCK = 'IN_STOCK';
const VOID = 'VOID';

/* ------------------------------------------------------------ statuses -- */

test('status list is the seven stored lifecycle values plus two calculated labels', () => {
  assert.deepEqual(VALID_BARCODE_STATUSES, [
    'IN_STOCK', 'IN_TRANSIT', 'SOLD', 'RETURN_IN_TRANSIT', 'VOID', 'HISTORY', 'MERGED',
  ]);
  assert.equal(BARCODE_STATUS_DEFINITIONS.length, 7);
  assert.equal(BARCODE_DERIVED_STATUS_DEFINITIONS.length, 2);
  const labels = Object.fromEntries(BARCODE_STATUS_DEFINITIONS.map((d) => [d.value, d.label]));
  assert.equal(labels.IN_STOCK, 'IN STOCK');
  assert.equal(labels.VOID, 'RETURNED / VOID');
  assert.equal(labels.RETURN_IN_TRANSIT, 'RETURN IN TRANSIT');
  assert.ok(!VALID_BARCODE_STATUSES.includes('OUT OF STOCK'));
  assert.ok(!VALID_BARCODE_STATUSES.includes('RECONCILIATION REQUIRED'));
});

test('statusLabelFor computes derived labels without changing stored statuses', () => {
  const label = (status, qty, ledger, hasRows, broken) => statusLabelFor(
    { status }, qty, ledger, hasRows, broken,
  );
  assert.equal(label(IN_STOCK, 6, 10, true, false), 'RECONCILIATION REQUIRED');
  assert.equal(label(IN_STOCK, 6, 6, true, false), 'IN STOCK');
  assert.equal(label(IN_STOCK, 0, 0, true, true), 'OUT OF STOCK');
  assert.equal(label(IN_STOCK, 1, 1, true, true), 'RECONCILIATION REQUIRED');
  assert.equal(label('SOLD', 0, 0, true, false), 'SOLD');
  assert.equal(label(VOID, 0, 0, true, false), 'RETURNED / VOID');
  assert.equal(label('MERGED', 0, 0, true, false), 'MERGED');
  assert.equal(label('HISTORY', 1, 1, true, false), 'IN STOCK');
  assert.equal(label('HISTORY', 0, 0, true, false), 'OUT OF STOCK');
});

/* --------------------------------------------------------- transitions -- */

const healthyFacts = (overrides = {}) => ({
  availableQty: 1,
  originalQty: 1,
  ledgerBalance: 1,
  hasLedgerRows: true,
  reconciliationBroken: false,
  pendingDc: false,
  hasValidLocation: true,
  hasSalesHistory: false,
  ...overrides,
});

test('IN_STOCK -> VOID is the only allowed transition out of stock', () => {
  assert.equal(evaluateStatusTransition({ from: IN_STOCK, to: VOID, facts: healthyFacts() }).ok, true);
  for (const to of ['SOLD', 'IN_TRANSIT', 'RETURN_IN_TRANSIT', 'HISTORY', 'MERGED']) {
    const result = evaluateStatusTransition({ from: IN_STOCK, to, facts: healthyFacts() });
    assert.equal(result.ok, false, `IN_STOCK -> ${to} must stay disabled`);
    assert.ok(result.reason.length > 0);
  }
  const sold = evaluateStatusTransition({ from: IN_STOCK, to: 'SOLD', facts: healthyFacts() });
  assert.match(sold.reason, /POS Sale/);
  const transit = evaluateStatusTransition({ from: IN_STOCK, to: 'IN_TRANSIT', facts: healthyFacts() });
  assert.match(transit.reason, /Stock Transfer/);
});

test('IN_STOCK -> VOID is blocked by reconciliation, zero stock, pending DC or excess quantity', () => {
  const broken = evaluateStatusTransition({
    from: IN_STOCK, to: VOID, facts: healthyFacts({ reconciliationBroken: true, availableQty: 6, ledgerBalance: 10 }),
  });
  assert.equal(broken.ok, false);
  assert.match(broken.reason, /reconciliation/i);

  const zero = evaluateStatusTransition({ from: IN_STOCK, to: VOID, facts: healthyFacts({ availableQty: 0 }) });
  assert.equal(zero.ok, false);
  assert.match(zero.reason, /available quantity is 0/i);

  const dc = evaluateStatusTransition({ from: IN_STOCK, to: VOID, facts: healthyFacts({ pendingDc: true }) });
  assert.equal(dc.ok, false);
  assert.match(dc.reason, /Delivery Challan/i);

  const excess = evaluateStatusTransition({
    from: IN_STOCK, to: VOID, facts: healthyFacts({ availableQty: 3, originalQty: 1, ledgerBalance: 3 }),
  });
  assert.equal(excess.ok, false);
  assert.match(excess.reason, /original generated quantity/i);
});

test('VOID -> IN_STOCK requires verified stock, location, ledger and no sales history', () => {
  assert.equal(evaluateStatusTransition({ from: VOID, to: IN_STOCK, facts: healthyFacts() }).ok, true);
  const cases = [
    [{ availableQty: 0 }, /available quantity is 0/i],
    [{ pendingDc: true }, /Delivery Challan/i],
    [{ hasValidLocation: false }, /stock location/i],
    [{ hasSalesHistory: true }, /POS Return/i],
    [{ hasLedgerRows: false }, /No stock movements/i],
    [{ ledgerBalance: 2 }, /do not agree/i],
  ];
  for (const [overrides, pattern] of cases) {
    const result = evaluateStatusTransition({ from: VOID, to: IN_STOCK, facts: healthyFacts(overrides) });
    assert.equal(result.ok, false, JSON.stringify(overrides));
    assert.match(result.reason, pattern);
  }
});

test('workflow-owned statuses cannot be reached or left manually', () => {
  for (const from of ['SOLD', 'IN_TRANSIT', 'RETURN_IN_TRANSIT', 'HISTORY', 'MERGED']) {
    for (const to of [IN_STOCK, VOID]) {
      const result = evaluateStatusTransition({ from, to, facts: healthyFacts() });
      assert.equal(result.ok, false, `${from} -> ${to}`);
      assert.match(result.reason, /workflow/i);
    }
  }
  const invalid = evaluateStatusTransition({ from: IN_STOCK, to: 'OUT OF STOCK', facts: healthyFacts() });
  assert.equal(invalid.ok, false);
  assert.match(invalid.reason, /valid barcode status/i);
  const same = evaluateStatusTransition({ from: 'SOLD', to: 'SOLD', facts: healthyFacts() });
  assert.equal(same.ok, false);
});

test('buildStatusControls selects the displayed status and disables blocked options with reasons', () => {
  /* PA11766 shape: stored IN_STOCK, qty disagrees with ledger -> shown as
     RECONCILIATION REQUIRED, current selection is the calculated status. */
  const controls = buildStatusControls({
    storedStatus: IN_STOCK,
    currentLabel: 'RECONCILIATION REQUIRED',
    canEdit: true,
    facts: healthyFacts({ reconciliationBroken: true, availableQty: 6, ledgerBalance: 10 }),
  });
  assert.equal(controls.options.length, 9);
  assert.equal(controls.selectedValue, 'DERIVED:RECONCILIATION_REQUIRED');
  const current = controls.options.find((o) => o.isCurrent);
  assert.equal(current.label, 'RECONCILIATION REQUIRED');
  assert.equal(current.derived, true);
  assert.equal(current.disabled, true);
  assert.equal(controls.options.find((o) => o.value === 'DERIVED:OUT_OF_STOCK').disabled, true);
  const voidOption = controls.options.find((o) => o.value === VOID);
  assert.equal(voidOption.disabled, true);
  assert.match(voidOption.reason, /reconciliation/i);
  assert.ok(controls.options.every((o) => o.disabled), 'nothing can be picked while reconciliation is broken');
});

test('buildStatusControls offers VOID->IN_STOCK only for a reconciled void row', () => {
  const allowed = buildStatusControls({
    storedStatus: VOID,
    currentLabel: 'RETURNED / VOID',
    canEdit: true,
    facts: healthyFacts(),
  });
  assert.equal(allowed.selectedValue, VOID);
  assert.equal(allowed.options.find((o) => o.value === VOID).isCurrent, true);
  assert.equal(allowed.options.find((o) => o.value === IN_STOCK).disabled, false);
  assert.equal(allowed.options.find((o) => o.value === 'SOLD').disabled, true);
});

test('buildStatusControls disables everything for accounts without edit permission', () => {
  const readonly = buildStatusControls({
    storedStatus: IN_STOCK,
    currentLabel: 'IN STOCK',
    canEdit: false,
    denyReason: 'Cashier cannot change status.',
    facts: healthyFacts(),
  });
  assert.equal(readonly.canEdit, false);
  assert.equal(readonly.denyReason, 'Cashier cannot change status.');
  assert.equal(readonly.selectedValue, IN_STOCK);
  assert.ok(readonly.options.every((o) => o.disabled));
  assert.equal(readonly.options.find((o) => o.value === VOID).reason, 'Cashier cannot change status.');
});

/* ---------------------------------------------------------- permissions -- */

test('Edit Barcode Status capability is granted to Super Admin and denied to Cashier', async () => {
  assert.equal(BARCODE_CAPABILITIES.EDIT_BARCODE_STATUS, 'editBarcodeStatus');
  assert.equal(CATEGORY_CAPABILITY.status, 'editBarcodeStatus');
  const superAdmin = await computeBarcodeCapabilities({ session: { role: 'Super Admin' } });
  assert.equal(superAdmin.canEditBarcodeStatus, true);
  const cashier = await computeBarcodeCapabilities({ session: { role: 'Cashier' } });
  assert.equal(cashier.canEditBarcodeStatus, false);
});

/* --------------------------------------------------------------- PM/PMA -- */

test('resolveBarcodePma keeps any stored p_m_f value authoritative', () => {
  assert.equal(resolveBarcodePma({ p_m_f: 'PURE', printDescription: '(SM) FAUX' }).value, 'PURE');
  assert.equal(resolveBarcodePma({ p_m_f: '(SM)', printDescription: 'PURE SILK' }).value, '(SM)');
  assert.equal(resolveBarcodePma({ p_m_f: 0, description: 'PURE' }).value, '0');
  assert.equal(resolveBarcodePma({ p_m_f: '0', description: 'PURE' }).source, 'p_m_f');
});

test('resolveBarcodePma resolves legacy rows from their own description or payload', () => {
  /* PA11766 (NEWDATA import): p_m_f blank, marker lives in Print Description. */
  const pa = resolveBarcodePma({
    p_m_f: '',
    printDescription: 'APX 0.97 MTR CUT, (SM) PURE RAW SILK DUPION WEAVE DYED FABRIC BIT',
  });
  assert.equal(pa.value, '(SM) PURE');
  assert.equal(pa.source, 'description');

  /* ORBITEERP snapshot: P-M-F explicit attribute in Item Attributes payload. */
  const pure = resolveBarcodePma({
    p_m_f: '',
    sourcePayload: JSON.stringify({ 'Item Attributes': 'P-M-F :\nPURE' }),
  });
  assert.equal(pure.value, 'PURE');
  assert.equal(pure.source, 'sourcePayload');

  const faux = resolveBarcodePma({
    p_m_f: '',
    sourcePayload: JSON.stringify({ 'Item Attributes': 'P-M-F :\nFAUX' }),
  });
  assert.equal(faux.value, 'FAUX');

  /* Description carrying the explicit attribute without a space before P-M-F. */
  assert.equal(resolveBarcodePma({ printDescription: 'paithani vol -11P-M-F :FAUX' }).value, 'FAUX');
});

test('resolveBarcodePma falls back to goodsType then markers, else stays empty', () => {
  assert.equal(resolveBarcodePma({ p_m_f: '', goodsType: 'P-M-F' }).value, 'P-M-F');
  assert.equal(resolveBarcodePma({ description: 'Pure silk saree' }).value, 'PURE');
  assert.equal(resolveBarcodePma({ description: 'Faux georgette (sm)' }).value, '(SM) FAUX');
  assert.equal(resolveBarcodePma({ description: 'Dupatta (SM) only' }).value, '(SM)');
  /* WHSTK 8A2898: blank p_m_f and unrelated Print Description -> genuinely unavailable. */
  assert.equal(resolveBarcodePma({ p_m_f: undefined, printDescription: 'CRB' }).value, '');
  assert.equal(resolveBarcodePma({ p_m_f: undefined, printDescription: 'CRB' }).source, 'none');
  assert.equal(resolveBarcodePma(null).value, '');
});

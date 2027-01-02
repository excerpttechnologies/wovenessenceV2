import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  evaluateStatusTransition,
  statusLabelFor,
  buildStatusControls,
} from '../lib/barcodeStatus.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('PASS:', name); };

// Mirrors selectUnitLedgerMovements in app/api/reports/barcode-detail/route.js
function selectUnitLedgerMovements(movements, unitId, siblingCount = 1) {
  if (!Array.isArray(movements) || !movements.length) return [];
  const key = String(unitId || '');
  const own = key ? movements.filter((m) => String(m?.barcodeId || '') === key) : [];
  if (own.length > 0) return own;
  if (siblingCount <= 1) return movements;
  return [];
}

test('PA11766 multi-row batch barcode isolates each unit own ledger (no false RECONCILIATION REQUIRED)', () => {
  const whId = '6b180996eb84c789e8a26f9c';
  const hsrId = '6b1cfc0a8a58a20f16c64805';
  const allMovs = [
    { barcodeId: whId, qty: 3 },
    { barcodeId: whId, qty: -2 }, // WH own net = 1
    { barcodeId: hsrId, qty: 1 },
    { barcodeId: hsrId, qty: -1 },
    { barcodeId: hsrId, qty: -2 }, // HSR own net = -2
  ];
  const whMovs = selectUnitLedgerMovements(allMovs, whId, 10);
  const whBal = whMovs.reduce((s, m) => s + m.qty, 0);
  assert.equal(whBal, 1);
  assert.equal(statusLabelFor({ status: 'IN_STOCK' }, 1, whBal, true, false), 'IN STOCK');

  const hsrMovs = selectUnitLedgerMovements(allMovs, hsrId, 10);
  const hsrBal = hsrMovs.reduce((s, m) => s + m.qty, 0);
  assert.equal(hsrBal, -2);
  assert.equal(statusLabelFor({ status: 'IN_STOCK' }, 1, hsrBal, true, true), 'RECONCILIATION REQUIRED');
});

test('Legacy barcode without barcodeId falls back only when single row', () => {
  const legacy = [{ barcodeId: null, qty: 1 }];
  assert.equal(selectUnitLedgerMovements(legacy, 'u1', 1).length, 1);
  assert.equal(selectUnitLedgerMovements(legacy, 'u1', 3).length, 0);
});

test('Valid manual transitions: IN_STOCK -> VOID and VOID -> IN_STOCK when reconciled', () => {
  const okFacts = {
    availableQty: 1, originalQty: 1, ledgerBalance: 1,
    hasLedgerRows: true, reconciliationBroken: false,
    pendingDc: false, hasValidLocation: true, hasSalesHistory: false,
  };
  assert.equal(evaluateStatusTransition({ from: 'IN_STOCK', to: 'VOID', facts: okFacts }).ok, true);
  assert.equal(evaluateStatusTransition({ from: 'VOID', to: 'IN_STOCK', facts: okFacts }).ok, true);
});

test('Blocks manual transition when reconciliation is genuinely broken or workflow-owned', () => {
  const broken = {
    availableQty: 1, originalQty: 1, ledgerBalance: -2,
    hasLedgerRows: true, reconciliationBroken: true,
    pendingDc: false, hasValidLocation: true, hasSalesHistory: false,
  };
  assert.equal(evaluateStatusTransition({ from: 'IN_STOCK', to: 'VOID', facts: broken }).ok, false);
  assert.equal(evaluateStatusTransition({ from: 'IN_STOCK', to: 'SOLD', facts: broken }).ok, false);
  assert.equal(evaluateStatusTransition({ from: 'IN_STOCK', to: 'IN_TRANSIT', facts: broken }).ok, false);
});

test('buildStatusControls disables all options for unauthorized users', () => {
  const controls = buildStatusControls({
    storedStatus: 'IN_STOCK',
    currentLabel: 'IN STOCK',
    canEdit: false,
    denyReason: 'Only Super Admin or Admin.',
    facts: { availableQty: 1, originalQty: 1, ledgerBalance: 1, hasLedgerRows: true },
  });
  assert.equal(controls.canEdit, false);
  assert.equal(controls.options.every((o) => o.disabled), true);
});

test('Source wiring: status dropdown enabled in edit mode and hidden as editable for unauthorized users', () => {
  const viewSrc = fs.readFileSync(new URL('../components/BarcodeDetailView.jsx', import.meta.url), 'utf8');
  assert.match(viewSrc, /statusControls\?\.canEdit\s*\?/);
  assert.match(viewSrc, /disabled=\{false\}/);
  const routeSrc = fs.readFileSync(new URL('../app/api/reports/barcode-detail/route.js', import.meta.url), 'utf8');
  assert.match(routeSrc, /function selectUnitLedgerMovements/);
});

console.log(`\nALL ${passed} TESTS PASSED`);

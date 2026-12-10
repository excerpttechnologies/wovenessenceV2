import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distinctContactTypeOptions } from '../lib/contactTypeLabels.js';

const customerType = (id, name, fields = {}) => ({
  _id: id,
  name,
  contactType: 'Customer',
  status: 'Active',
  ...fields,
});

test('uses one active type per label and prefers the selected company', () => {
  const rows = [
    customerType('a', 'POS CUSTOMER', { businessId: 'other' }),
    customerType('b', 'POS CUSTOMER'),
    customerType('c', 'POS CUSTOMER', { businessId: 'current', status: 'Inactive' }),
    customerType('d', ' POS   CUSTOMER ', { businessId: 'current', loyaltySchemeId: 'loyalty' }),
    customerType('e', 'pos customer', { businessId: 'current' }),
    customerType('f', 'Inactive type', { status: ' inactive ' }),
    customerType('g', ' '),
  ];

  const [preferred, ...remaining] = distinctContactTypeOptions(rows, { businessId: 'current' });
  assert.equal(preferred.value, 'd');
  assert.equal(preferred.loyaltySchemeId, 'loyalty');
  assert.deepEqual(remaining, []);
  assert.equal(distinctContactTypeOptions([...rows].reverse(), { businessId: 'current' })[0].value, 'd');
  assert.equal(distinctContactTypeOptions(rows)[0].value, 'b');
});

test('searching an alias or a legacy name keeps the same option ID', () => {
  const rows = [
    customerType('a', 'RETAIL'),
    customerType('b', 'E-COMM', { businessId: 'current' }),
  ];

  for (const query of ['', 'retail', 'e-comm']) {
    const options = distinctContactTypeOptions(rows, { businessId: 'current', query });
    assert.deepEqual(options.map(({ value, label }) => ({ value, label })), [{ value: 'b', label: 'E-COMM' }]);
  }
});

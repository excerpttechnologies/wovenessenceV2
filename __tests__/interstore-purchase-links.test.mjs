import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Types } from 'mongoose';
import {
  indexInterStorePurchases, loadInterStorePurchaseLinks, resolveInterStorePurchases, salesInvoicesForChallan,
} from '../lib/interStorePurchaseLinks.js';

const id = () => new Types.ObjectId();
const sender = { businessId: id(), locationId: id() };
const receiver = { toBusinessId: id(), toLocationId: id() };
const dc = dcNo => ({ _id: id(), ...sender, ...receiver, dcNo, finYear: '2026-2027' });
const purchase = (sales, fields) => ({
  _id: id(), businessId: receiver.toBusinessId, locationId: receiver.toLocationId,
  sourceType: 'interStoreSell', purchaseInvoiceNo: 'PI/TEST', status: 'accepted',
  salesInvoiceId: sales._id, ...fields,
});
const invoices = (challan, sales, purchases) => resolveInterStorePurchases(
  challan, receiver.toBusinessId, salesInvoicesForChallan(challan, sales, receiver.toBusinessId),
  indexInterStorePurchases(purchases),
);

test('each billed DC resolves the same rejected historical purchase without a direct pointer', async () => {
  const first = dc('DC/1');
  const second = dc('DC/2');
  const sales = { _id: id(), deliveryChallanIds: [first._id, second._id] };
  const linked = purchase(sales, {
    deliveryChallanId: first._id, deliveryChallanIds: [first._id, String(second._id)],
    status: 'rejected', items: [{ challanId: String(first._id) }, { challanId: String(second._id) }],
  });
  for (const challan of [first, second]) assert.deepEqual(invoices(challan, [sales], [linked]), [linked]);

  let lookup;
  await loadInterStorePurchaseLinks({
    challans: [second], sales: [sales],
    collection: { find(filter) { lookup = filter; return { toArray: async () => [linked] }; } },
  });
  const [entry] = lookup.$or.filter(clause => clause.deliveryChallanIds);
  assert.ok(entry.deliveryChallanIds.$in.some(value => value === String(second._id)));
  assert.ok(entry.deliveryChallanIds.$in.some(value => value instanceof Types.ObjectId && value.equals(second._id)));
});

test('a shared Sales Invoice and invoice number do not link unrelated or differently scoped DCs', () => {
  const first = dc('DC/1');
  const second = dc('DC/2');
  const sales = { _id: id(), deliveryChallanIds: [first._id, second._id] };
  const linked = purchase(sales, { deliveryChallanId: first._id, items: [{ challanId: first._id }] });
  const foreign = purchase(sales, { businessId: id(), deliveryChallanId: second._id });
  const foreignLocation = purchase(sales, { locationId: id(), deliveryChallanId: second._id });
  const cancelled = purchase(sales, { deliveryChallanId: second._id, status: 'cancelled' });
  const onlySales = purchase(sales, {});
  assert.deepEqual(invoices(second, [sales], [linked, foreign, foreignLocation, cancelled, onlySales]), []);
  assert.deepEqual(invoices({ ...second, dcType: 'return' }, [sales], [purchase(sales, { deliveryChallanId: second._id })]), []);
});

test('legacy number linkage requires verified DC membership on the matching Sales Invoice', () => {
  const first = dc('DC/1');
  const second = dc('DC/2');
  const sales = { _id: id(), deliveryChallanIds: [first._id, second._id] };
  const legacy = purchase(sales, { deliveryChallanId: first._id, deliveryChallanNo: 'DC/1, DC/2' });
  assert.deepEqual(invoices(second, [sales], [legacy]), [legacy]);
  const unbilled = { ...sales, items: [{ challanId: first._id }] };
  assert.deepEqual(invoices(second, [unbilled], [legacy]), []);
});

test('partial billing returns each verified purchase and prefers the accepted purchase', () => {
  const part = dc('DC/1');
  const salesA = { _id: id(), deliveryChallanIds: [part._id] };
  const salesB = { ...salesA, _id: id() };
  const accepted = purchase(salesA, { deliveryChallanId: part._id });
  const pending = purchase(salesB, { deliveryChallanId: part._id, status: 'pending' });
  assert.deepEqual(invoices({ ...part, purchaseInvoiceId: pending._id }, [salesA, salesB], [pending, accepted]), [accepted, pending]);
});

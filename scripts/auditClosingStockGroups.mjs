/* Read-only audit: which IN_STOCK barcodes the closing-stock route would
   bucket under 'General' via its !sub / missing-parent fallbacks. */
import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI;
await mongoose.connect(MONGODB_URI);
const db = mongoose.connection.db;

const businessId = process.argv[2] || '';
const locationId = process.argv[3] || '';

const filter = { status: 'IN_STOCK' };
if (businessId) filter.businessId = String(businessId);
if (locationId) {
  filter.$or = [
    { currentLocationId: new mongoose.Types.ObjectId(locationId) },
    { locationId: String(locationId) },
    { currentLocationId: String(locationId) },
  ];
}

const rows = await db.collection('barcodeLabel').find(filter)
  .project({ barcodeNo: 1, barcodeGenerated: 1, itemId: 1, itemCode: 1, itemName: 1, supplierId: 1, businessId: 1, locationId: 1, currentLocationId: 1, qtyNum: 1, qty: 1, finalNet: 1, purRate: 1 })
  .toArray();
console.log('eligible barcode rows:', rows.length);

const itemIds = [...new Set(rows.map(r => r.itemId).filter(Boolean).map(String))];
const items = await db.collection('item').find({ _id: { $in: itemIds.map(id => new mongoose.Types.ObjectId(id)) } })
  .project({ subGroupId: 1, name: 1, itemCode: 1 }).toArray();
const itemById = new Map(items.map(i => [String(i._id), i]));

const subIds = [...new Set(items.map(i => i.subGroupId).filter(Boolean).map(String))];
const subs = await db.collection('productgroup').find({ _id: { $in: subIds.map(id => new mongoose.Types.ObjectId(id)) } })
  .project({ name: 1, parentId: 1 }).toArray();
const subById = new Map(subs.map(g => [String(g._id), g]));
const parentIds = [...new Set(subs.map(g => g.parentId).filter(Boolean).map(String))];
const parents = await db.collection('productgroup').find({ _id: { $in: parentIds.map(id => new mongoose.Types.ObjectId(id)) } })
  .project({ name: 1 }).toArray();
const parentById = new Map(parents.map(g => [String(g._id), g]));

const costOf = (r) => { const fn = Number(r.finalNet) || 0; return fn > 0 ? fn : (Number(r.purRate) || 0); };
const qtyOf = (r) => (Number(r.qtyNum) > 0 ? Number(r.qtyNum) : 1);

const reasons = { noItem: 0, noSubGroupId: 0, subGroupMissing: 0, parentMissing: 0, emptySubName: 0 };
const mis = [];
let misQty = 0, misVal = 0;
const groupBuckets = new Map();

for (const row of rows) {
  const qty = qtyOf(row);
  if (qty <= 0.0005) continue;
  const value = qty * costOf(row);
  const item = itemById.get(String(row.itemId || ''));
  const sub = item ? subById.get(String(item.subGroupId || '')) : null;

  let label, key;
  if (!item) { reasons.noItem++; label = 'General'; key = 'unresolvable:noItem'; }
  else if (!item.subGroupId) { reasons.noSubGroupId++; label = 'General'; key = 'unresolvable:noSubGroupId'; }
  else if (!sub) { reasons.subGroupMissing++; label = 'General'; key = 'unresolvable:subGroupMissing'; }
  else if (sub.parentId && !parentById.get(String(sub.parentId))) { reasons.parentMissing++; label = sub.name || 'General'; key = 'unresolvable:parentMissing'; }
  else if (sub.parentId) { label = parentById.get(String(sub.parentId))?.name || sub.name || 'General'; key = 'g:' + String(sub.parentId); }
  else { label = sub.name || 'General'; key = 'g:' + String(item.subGroupId); if (!sub.name) reasons.emptySubName++; }

  const b = groupBuckets.get(key) || { label, qty: 0, value: 0 };
  b.qty += qty; b.value += value;
  groupBuckets.set(key, b);

  if (key.startsWith('unresolvable')) {
    misQty += qty; misVal += value;
    if (mis.length < 15) mis.push({
      barcode: row.barcodeNo || row.barcodeGenerated, itemId: row.itemId, itemCode: row.itemCode,
      itemName: row.itemName, itemFound: !!item, subGroupId: item?.subGroupId || null,
      subName: sub?.name || null, parentId: sub?.parentId || null, qty, value: Math.round(value * 100) / 100,
    });
  }
}

console.log('\nfallback reasons:', reasons);
console.log('misclassified qty:', Math.round(misQty * 100) / 100, 'value:', Math.round(misVal * 100) / 100);
console.log('\nsample misclassified rows:');
mis.forEach(m => console.log(' ', JSON.stringify(m)));
console.log('\ngroup buckets (all):');
[...groupBuckets.values()].sort((a, b) => b.value - a.value)
  .forEach(g => console.log(`  ${g.label}: qty=${Math.round(g.qty * 100) / 100} value=${Math.round(g.value * 100) / 100}`));

await mongoose.disconnect();

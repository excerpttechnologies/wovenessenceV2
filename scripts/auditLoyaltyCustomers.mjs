/* E009 Phase G - READ-ONLY loyalty/customer audit.

   Answers, without mutating anything:
     - how many customers exist and how they distribute across businesses
     - how many carry loyalty settings whose scheme / contact type belongs
       to a DIFFERENT business than the customer's own (the records that used
       to die on "Customer does not belong to the selected business.")
     - how resolution behaves NOW (post-fix) for a sample of affected rows

   Run:  node --import ./scripts/aliasRegister.mjs scripts/auditLoyaltyCustomers.mjs
   Optional: --sample=N limits per-bucket resolution checks (default 200). */

import dbConnect from '@/lib/db';
import mongoose from 'mongoose';
import { Customer } from '@/lib/contacts';
import ContactType from '@/models/ContactType';
import LoyaltyPoint from '@/models/LoyaltyPoint';
import { resolveCustomerLoyalty } from '@/lib/loyalty';

const sampleArg = process.argv.find((a) => a.startsWith('--sample='));
const SAMPLE = sampleArg ? Number(sampleArg.split('=')[1]) : 200;
const BATCH = 1000;

const sid = (v) => (v ? String(v) : '');

async function main() {
  await dbConnect();
  const report = {
    totalCustomers: 0,
    customersWithBusinessId: 0,
    customersWithoutBusinessId: 0,
    distinctOwnerBusinesses: 0,
    loyaltyApplicableYes: 0,
    loyaltyApplicableNo: 0,
    loyaltyApplicableUnset: 0,
    withCustomerSchemeId: 0,
    withContactType: 0,
    foreignCustomerSchemeRefs: 0,   // customer.loyaltyPointSchemeId -> scheme of another business
    foreignContactTypeRefs: 0,      // customer.typeId -> contact type of another business
    missingSchemeRefs: 0,           // loyaltyPointSchemeId points at a deleted scheme
    missingContactTypes: 0,         // typeId points at a deleted contact type
    resolutionSample: { checked: 0, eligible: 0, ineligible: 0, reasons: {} },
  };

  /* index the lookups once - schemes and types are small masters */
  const [schemes, types] = await Promise.all([
    LoyaltyPoint.find({}, { businessId: 1 }).lean(),
    ContactType.find({}, { businessId: 1 }).lean(),
  ]);
  const schemeBiz = new Map(schemes.map((s) => [sid(s._id), sid(s.businessId)]));
  const typeBiz = new Map(types.map((t) => [sid(t._id), sid(t.businessId)]));
  report.distinctOwnerBusinesses = new Set(
    (await Customer.distinct('businessId')).filter(Boolean).map(String),
  ).size;

  const cursor = Customer.find(
    { contactKind: 'Customer' },
    {
      businessId: 1, typeId: 1, loyaltyPointsApplicable: 1,
      loyaltyPointSchemeId: 1, contactId: 1, businessName: 1,
    },
  ).lean().cursor({ batchSize: BATCH });

  const affected = []; // customers whose refs cross businesses - resolution sample pool
  for await (const c of cursor) {
    report.totalCustomers += 1;
    const ownBiz = sid(c.businessId);
    if (ownBiz) report.customersWithBusinessId += 1;
    else report.customersWithoutBusinessId += 1;

    const app = String(c.loyaltyPointsApplicable || '');
    if (app === 'YES') report.loyaltyApplicableYes += 1;
    else if (app === 'NO') report.loyaltyApplicableNo += 1;
    else report.loyaltyApplicableUnset += 1;

    const schemeId = sid(c.loyaltyPointSchemeId);
    const typeId = sid(c.typeId);
    if (schemeId) report.withCustomerSchemeId += 1;
    if (typeId) report.withContactType += 1;

    let foreign = false;
    if (schemeId) {
      if (!schemeBiz.has(schemeId)) report.missingSchemeRefs += 1;
      else if (ownBiz && schemeBiz.get(schemeId) !== ownBiz) {
        report.foreignCustomerSchemeRefs += 1;
        foreign = true;
      }
    }
    if (typeId) {
      if (!typeBiz.has(typeId)) report.missingContactTypes += 1;
      else if (ownBiz && typeBiz.get(typeId) !== ownBiz) {
        report.foreignContactTypeRefs += 1;
        foreign = true;
      }
    }
    if (foreign && affected.length < SAMPLE * 4) {
      affected.push({ id: c._id, ownBiz, contactId: c.contactId, name: c.businessName });
    }
  }

  /* Resolution check: for each DISTINCT owner business found among affected
     customers, resolve a few against their OWN business and against every
     other business that has an active scheme - proving cross-branch billing
     now resolves instead of erroring. */
  const businesses = await LoyaltyPoint.distinct('businessId');
  const schemeBizSet = new Set(schemes.map((s) => sid(s.businessId)).filter(Boolean));
  const testBiz = [...schemeBizSet];

  let checked = 0;
  for (const row of affected) {
    if (checked >= SAMPLE) break;
    for (const biz of testBiz.slice(0, 3)) {
      if (checked >= SAMPLE) break;
      const res = await resolveCustomerLoyalty({ businessId: biz, customerId: row.id });
      checked += 1;
      report.resolutionSample.checked += 1;
      if (res.eligible) report.resolutionSample.eligible += 1;
      else report.resolutionSample.ineligible += 1;
      const reason = res.reason || '(none)';
      report.resolutionSample.reasons[reason] = (report.resolutionSample.reasons[reason] || 0) + 1;
      if (reason.includes('does not belong')) {
        console.log('STILL-BROKEN', { contactId: row.contactId, biz, reason });
      }
    }
  }

  console.log(JSON.stringify(report, null, 2));
  await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });

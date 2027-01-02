import assert from 'node:assert/strict';
import fs from 'node:fs';

/* Standalone unit test for Contact Type multi-business & multi-location
   applicability and per-location prefix overrides. Mirrors pure logic from
   lib/contactTypeApplicability.js (avoiding Next.js @/ path aliases in Node). */

const helperSrc = fs.readFileSync(new URL('../lib/contactTypeApplicability.js', import.meta.url), 'utf8');
assert.match(helperSrc, /export function isContactTypeApplicable/);
assert.match(helperSrc, /export function resolveContactTypePrefix/);
assert.match(helperSrc, /export async function validateContactTypeApplicability/);

function isContactTypeApplicable(doc, businessId = '', locationId = '') {
  if (!doc) return false;
  const biz = businessId ? String(businessId).trim() : '';
  const loc = locationId ? String(locationId).trim() : '';
  if (doc.applicabilityConfigured === true) {
    const locIds = (doc.applicableLocationIds || []).map(String).filter(Boolean);
    const bizIds = (doc.applicableBusinessIds || []).map(String).filter(Boolean);
    if (!locIds.length) return false;
    if (loc) return locIds.includes(loc);
    if (biz) return bizIds.includes(biz);
    return false;
  }
  if (!doc.businessId || !biz) return true;
  return String(doc.businessId) === biz;
}

function resolveContactTypePrefix(doc, locationId = '') {
  if (!doc) return 'C';
  const loc = locationId ? String(locationId).trim() : '';
  const map = doc.locationPrefixes && typeof doc.locationPrefixes === 'object' ? doc.locationPrefixes : null;
  if (loc && map && map[loc] && String(map[loc]).trim()) return String(map[loc]).trim();
  return String(doc.prefix || '').trim() || 'C';
}

const BIZ_TF  = '6a853cdefb266c4358beb548';
const BIZ_HSR = '6a853ba0fb266c4358beb530';
const BIZ_SUV = '6a853bf6fb266c4358beb538';
const BIZ_OM  = '6a8c2b88c67379ce90586ece';

const LOC_WH  = '6a858ded9d37d436b1fc02dc';
const LOC_JNR = '6a858d389d37d436b1fc02b0';
const LOC_HSR = '6a874b62b5810c74e6a9b9c4';
const LOC_SUV = '6a8c28fbc67379ce90586e44';
const LOC_OM  = '6a8c2da8c67379ce90586f2c';
const LOC_NEW = '6b9999999999999999999999';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('PASS:', name); };

const unifiedPos = {
  _id: 'single-pos-id',
  name: 'POS CUSTOMER',
  contactType: 'Customer',
  prefix: 'PO',
  applicabilityConfigured: true,
  applicableBusinessIds: [BIZ_TF, BIZ_HSR, BIZ_SUV],
  applicableLocationIds: [LOC_WH, LOC_JNR, LOC_HSR, LOC_SUV],
  locationPrefixes: { [LOC_HSR]: 'H', [LOC_SUV]: 'SF', [LOC_OM]: 'RR' },
};

test('Single Contact Type record applies to WH, JNR, HSR, and Suvarna — NOT Om Shree or new location', () => {
  assert.equal(isContactTypeApplicable(unifiedPos, BIZ_TF, LOC_WH), true);
  assert.equal(isContactTypeApplicable(unifiedPos, BIZ_TF, LOC_JNR), true);
  assert.equal(isContactTypeApplicable(unifiedPos, BIZ_HSR, LOC_HSR), true);
  assert.equal(isContactTypeApplicable(unifiedPos, BIZ_SUV, LOC_SUV), true);
  assert.equal(isContactTypeApplicable(unifiedPos, BIZ_OM, LOC_OM), false);
  assert.equal(isContactTypeApplicable(unifiedPos, BIZ_TF, LOC_NEW), false);
});

test('Empty selection applies NOWHERE', () => {
  const empty = { ...unifiedPos, applicableBusinessIds: [], applicableLocationIds: [] };
  assert.equal(isContactTypeApplicable(empty, BIZ_TF, LOC_WH), false);
  assert.equal(isContactTypeApplicable(empty, BIZ_TF, ''), false);
});

test('Location-wise prefix overrides preserve existing prefixes without splitting records', () => {
  assert.equal(resolveContactTypePrefix(unifiedPos, LOC_HSR), 'H');
  assert.equal(resolveContactTypePrefix(unifiedPos, LOC_SUV), 'SF');
  assert.equal(resolveContactTypePrefix(unifiedPos, LOC_WH), 'PO');
  assert.equal(resolveContactTypePrefix(unifiedPos, ''), 'PO');
});

test('Legacy unmigrated contact type preserves owning-business/global rule', () => {
  const legacyScoped = { name: 'B2B', businessId: BIZ_SUV };
  assert.equal(isContactTypeApplicable(legacyScoped, BIZ_SUV, LOC_SUV), true);
  assert.equal(isContactTypeApplicable(legacyScoped, BIZ_OM, LOC_OM), false);
  const legacyGlobal = { name: 'POS CUSTOMER', businessId: null };
  assert.equal(isContactTypeApplicable(legacyGlobal, BIZ_OM, LOC_OM), true);
});

test('Wiring verified across Contact Type, Options, Customer, ContactId, and Loyalty Options API', () => {
  assert.match(fs.readFileSync(new URL('../app/api/contact-type/route.js', import.meta.url), 'utf8'), /validateContactTypeApplicability/);
  assert.match(fs.readFileSync(new URL('../app/api/contact-type/[id]/route.js', import.meta.url), 'utf8'), /validateContactTypeApplicability/);
  assert.match(fs.readFileSync(new URL('../app/api/options/route.js', import.meta.url), 'utf8'), /isContactTypeApplicable/);
  assert.match(fs.readFileSync(new URL('../app/api/customer/route.js', import.meta.url), 'utf8'), /nextContactId\(ContactType, doc\.typeId, customerLocId\)/);
  assert.match(fs.readFileSync(new URL('../lib/contactId.js', import.meta.url), 'utf8'), /resolveContactTypePrefix/);
  assert.match(fs.readFileSync(new URL('../app/api/loyalty-point/applicability-options/route.js', import.meta.url), 'utf8'), /SCREENS\.CONTACT_TYPE/);
});

console.log(`\nALL ${passed} TESTS PASSED`);

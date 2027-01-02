import { isValidObjectId, Types } from 'mongoose';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';

/* Multi-business & multi-location applicability helpers for Contact Types
   (/admin/contact/contact-type). Mirrors lib/loyalty.js rules so both modules
   behave identically:
     - Once `applicabilityConfigured === true`, empty `applicableLocationIds`
       strictly means "applies NOWHERE" (never "all").
     - When `locationId` is provided, eligibility checks exact locationId
       membership so newly added locations are never automatically eligible.
     - Legacy pre-migration docs (`applicabilityConfigured !== true`) preserve
       their existing businessId behaviour until approved migration. */

export function isContactTypeApplicable(doc, businessId = '', locationId = '') {
  if (!doc) return false;
  const biz = businessId ? String(businessId).trim() : '';
  const loc = locationId ? String(locationId).trim() : '';
  const configured = doc.applicabilityConfigured === true;

  if (configured) {
    const locIds = Array.isArray(doc.applicableLocationIds)
      ? doc.applicableLocationIds.map(String).filter(Boolean)
      : [];
    const bizIds = Array.isArray(doc.applicableBusinessIds)
      ? doc.applicableBusinessIds.map(String).filter(Boolean)
      : [];
    if (!locIds.length) return false;
    if (loc) return locIds.includes(loc);
    if (biz) return bizIds.includes(biz);
    return false;
  }

  /* Legacy unmigrated Contact Type: preserve existing owning-business/global rule. */
  if (!doc.businessId || !biz) return true;
  return String(doc.businessId) === biz;
}

export function resolveContactTypePrefix(doc, locationId = '') {
  if (!doc) return 'C';
  const loc = locationId ? String(locationId).trim() : '';
  const map = doc.locationPrefixes && typeof doc.locationPrefixes === 'object'
    ? doc.locationPrefixes
    : null;
  if (loc && map && map[loc] && String(map[loc]).trim()) {
    return String(map[loc]).trim();
  }
  return String(doc.prefix || '').trim() || 'C';
}

export async function validateContactTypeApplicability({
  businessIds = [],
  locationIds = [],
  locationPrefixes = {},
} = {}) {
  const cleanBizIds = [...new Set((Array.isArray(businessIds) ? businessIds : []).map((v) => String(v ?? '').trim()).filter(Boolean))];
  const cleanLocIds = [...new Set((Array.isArray(locationIds) ? locationIds : []).map((v) => String(v ?? '').trim()).filter(Boolean))];

  if (cleanBizIds.some((id) => !isValidObjectId(id))) {
    return { ok: false, error: 'One or more selected business IDs are invalid.' };
  }
  if (cleanLocIds.some((id) => !isValidObjectId(id))) {
    return { ok: false, error: 'One or more selected location IDs are invalid.' };
  }

  const [bizDocs, locDocs] = await Promise.all([
    cleanBizIds.length ? Business.find({ _id: { $in: cleanBizIds } }).select('_id').lean() : [],
    cleanLocIds.length ? CompanyLocation.find({ _id: { $in: cleanLocIds } }).select('_id businessId').lean() : [],
  ]);

  if (bizDocs.length !== cleanBizIds.length) {
    return { ok: false, error: 'One or more selected businesses do not exist.' };
  }
  if (locDocs.length !== cleanLocIds.length) {
    return { ok: false, error: 'One or more selected locations do not exist.' };
  }

  const locOwnerBizIds = [...new Set(locDocs.map((l) => String(l.businessId || '')).filter(isValidObjectId))];
  const locOwnerSet = new Set(locOwnerBizIds);
  if (cleanLocIds.length > 0 && cleanBizIds.some((id) => !locOwnerSet.has(id))) {
    return { ok: false, error: 'Selected businesses and locations do not match.' };
  }
  if (cleanLocIds.length === 0 && cleanBizIds.length > 0) {
    return { ok: false, error: 'Select at least one location for the selected business.' };
  }

  const selectedLocSet = new Set(locDocs.map((l) => String(l._id)));
  const cleanPrefixes = {};
  if (locationPrefixes && typeof locationPrefixes === 'object') {
    for (const [locId, rawPrefix] of Object.entries(locationPrefixes)) {
      const id = String(locId || '').trim();
      const val = String(rawPrefix ?? '').trim();
      if (!selectedLocSet.has(id) || !val) continue;
      cleanPrefixes[id] = val;
    }
  }

  return {
    ok: true,
    applicableBusinessIds: locOwnerBizIds.map((id) => new Types.ObjectId(id)),
    applicableLocationIds: locDocs.map((l) => l._id),
    applicabilityConfigured: true,
    locationPrefixes: cleanPrefixes,
  };
}

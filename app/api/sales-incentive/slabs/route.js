import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { ACTIONS as PERM } from '@/lib/screenPermission';
import { incentiveScope } from '@/lib/salesIncentiveScope';
import { validateStockAgeSlabs } from '@/lib/salesIncentiveAge';
import { istDateString } from '@/lib/stockAge';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import CompanyLocation from '@/models/CompanyLocation';
import SalesIncentive from '@/models/SalesIncentive';
import SalesIncentiveScheme from '@/models/SalesIncentiveScheme';

export const runtime = 'nodejs';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const text = (value) => String(value ?? '').trim();
const fixedDateFields = ['createdFrom', 'createdTo', 'stockFrom', 'stockTo', 'stockCreatedFrom', 'stockCreatedTo'];

async function authorizedScope(business, location, action) {
  const session = await requireSession();
  if (!session) return { response: json({ error: 'Unauthorized' }, 401) };
  const businessId = text(business);
  const locationId = text(location);
  if (!isValidObjectId(businessId) || (locationId && !isValidObjectId(locationId))) {
    return { response: json({ error: 'Select a company and a valid location.' }, 400) };
  }
  await dbConnect();
  const access = await incentiveScope(session, businessId, locationId, action);
  if (access.response) return access;
  if (locationId && !await CompanyLocation.exists({ _id: locationId, businessId })) {
    return { response: json({ error: 'The location does not belong to this company.' }, 422) };
  }
  const { scope } = access;
  const allowed = locationId || scope.access.unrestricted ? null : (scope.locationIds || []).map(String);
  const companyWide = allowed === null || !await CompanyLocation.exists({ businessId, _id: { $nin: allowed } });
  return { session, businessId, locationId, companyWide, allowed };
}

const latestScheme = (businessId, locationId) => SalesIncentiveScheme.findOne({ businessId, locationId }).sort({ revision: -1 }).lean();

export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  const access = await authorizedScope(sp.get('business'), sp.get('location'), PERM.READ);
  if (access.response) return access.response;
  const { businessId, locationId, companyWide, allowed } = access;
  const locations = locationId ? [locationId] : allowed;
  const match = [{ $match: { businessId } }];
  if (locations) match.push(
    { $lookup: { from: BarcodeLabel.collection.name, localField: 'barcodeLabelId', foreignField: '_id', as: 'label' } },
    { $unwind: '$label' },
    { $match: { $expr: { $in: [{ $toString: { $ifNull: ['$label.currentLocationId', '$label.locationId'] } }, locations] } } },
  );
  const [scheme, entries] = await Promise.all([
    latestScheme(businessId, locationId),
    SalesIncentive.collection.aggregate([...match, { $facet: {
      assignments: [{ $count: 'count' }],
      fixedDates: [{ $match: { $or: fixedDateFields.map((field) => ({ [field]: { $exists: true, $nin: ['', null] } })) } },
        { $facet: { count: [{ $count: 'count' }], rows: [{ $limit: 25 }, { $project: {
          _id: 0, barcodeNo: 1, amount: 1, type: 1, ...Object.fromEntries(fixedDateFields.map((field) => [field, 1])),
        } }] } }],
    } }]).next(),
  ]);
  const fixedDates = entries?.fixedDates?.[0];
  return json({ scheme, canSaveScope: Boolean(locationId || companyWide), migrationPreview: {
    assignments: entries?.assignments?.[0]?.count || 0,
    fixedDateCount: fixedDates?.count?.[0]?.count || 0,
    fixedDateRows: fixedDates?.rows || [],
  } });
}

export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const access = await authorizedScope(body.business, body.location, PERM.UPDATE);
  if (access.response) return access.response;
  const { session, businessId, locationId, companyWide } = access;
  if (!locationId && !companyWide) return json({ error: 'Select an authorized location to edit its stock age slabs.' }, 403);
  const validFrom = text(body.validFrom);
  const validTo = text(body.validTo);
  const validDay = (date) => !date || (/^\d{4}-\d{2}-\d{2}$/.test(date) && istDateString(date) === date);
  if (!validDay(validFrom) || !validDay(validTo) || (validFrom && validTo && validFrom > validTo)) {
    return json({ error: 'Enter valid scheme dates. Valid To must be on or after Valid From.' }, 400);
  }
  let stockAgeSlabs;
  try {
    stockAgeSlabs = validateStockAgeSlabs(body.stockAgeSlabs);
  } catch (error) {
    return json({ error: error.message }, 400);
  }
  const previous = await latestScheme(businessId, locationId);
  const revision = (previous?.revision || 0) + 1;
  if (body.revision !== revision - 1) return json({ error: 'This scheme changed. Reload it before saving.' }, 409);
  try {
    const scheme = await SalesIncentiveScheme.create({
      _id: `${businessId}:${locationId}:${revision}`, businessId, locationId, revision, publishedAt: new Date(),
      validFrom, validTo, stockAgeSlabs, updatedBy: { id: text(session.id), name: text(session.name) },
    });
    return json({ scheme });
  } catch (error) {
    if (error.code === 11000) return json({ error: 'This scheme changed. Reload it before saving.' }, 409);
    throw error;
  }
}

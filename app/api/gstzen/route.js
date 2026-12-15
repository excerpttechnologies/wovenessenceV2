import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { getSessionLocationAccess } from '@/lib/locationAccess';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import GstzenRegistration from '@/models/GstzenRegistration';
import { normalizeGstin } from '@/lib/gstin';
import { validGstin } from '@/lib/gstzen/buildINV01';
import { gstzenConfig } from '@/lib/gstzen/config';
import { gstzenRequest } from '@/lib/gstzen/client';

export const runtime = 'nodejs';

async function context() {
  const session = await requireSession();
  if (!session || !['Super Admin', 'Admin'].includes(session.role)) return null;
  await dbConnect();
  const access = await getSessionLocationAccess(session);
  const businesses = await Business.find(access.unrestricted ? {} : { _id: { $in: access.allowedBusinessIds } })
    .select('name gstin').sort({ name: 1 }).lean();
  const locations = await CompanyLocation.find({
    businessId: { $in: businesses.map(row => row._id) },
    ...(access.unrestricted ? {} : { _id: { $in: access.allowedLocationIds } }),
  }).select('name businessId gstin').lean();
  const entries = locations.flatMap(location => {
    const business = businesses.find(row => String(row._id) === String(location.businessId));
    const gstin = normalizeGstin(location.gstin || business?.gstin);
    return gstin ? [{ business: business?.name, location: location.name, gstin }] : [];
  });
  return { session, entries };
}

export async function GET() {
  const ctx = await context();
  if (!ctx) return Response.json({ error: 'Forbidden' }, { status: 403 });
  const config = gstzenConfig();
  const registrations = await GstzenRegistration.find({ _id: { $in: ctx.entries.map(row => row.gstin) } }).lean();
  return Response.json({
    businesses: ctx.entries, registrations, environment: config.environment, enabled: config.enabled,
    tokenConfigured: Boolean(config.token), credentialReference: config.environment === 'production' ? 'GSTZEN_PRODUCTION_API_TOKEN' : 'GSTZEN_API_TOKEN',
  });
}

export async function POST(request) {
  const ctx = await context();
  if (!ctx) return Response.json({ error: 'Forbidden' }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const gstin = normalizeGstin(body.gstin);
  if (!validGstin(gstin) || !ctx.entries.some(row => row.gstin === gstin)) {
    return Response.json({ error: 'Select a valid GSTIN from an authorized business location.' }, { status: 422 });
  }
  if (body.action === 'test') {
    try {
      const response = await gstzenRequest('ping', { sellerGstin: gstin });
      if (String(response.status) !== '1') throw new Error('GSTZen did not respond successfully to the connection test.');
      let connectionStatus = 'ENDPOINT_REACHABLE';
      const ewbNo = String(body.verificationEwbNo || '').trim();
      if (ewbNo) {
        if (!/^\d{12}$/.test(ewbNo)) throw new Error('Enter a 12-digit E-Way Bill number for account verification.');
        const bill = await gstzenRequest('getEwb', { sellerGstin: gstin, data: { ewbNo: Number(ewbNo) } });
        if (String(bill.ewbNo) !== ewbNo || bill.fromGstin !== gstin) {
          throw new Error('GSTZen did not return that E-Way Bill for this seller.');
        }
        connectionStatus = 'ACCOUNT_AUTHENTICATED';
      }
      await GstzenRegistration.updateOne({ _id: gstin }, { $set: { connectionStatus } }, { upsert: true });
      return Response.json({ message: ewbNo ? 'GSTZen authenticated the token and returned the seller’s E-Way Bill.'
        : 'GSTZen is reachable. Enter an existing E-Way Bill number to verify account authorization.' });
    } catch (error) {
      return Response.json({ error: error.message }, { status: 422 });
    }
  }
  if (body.action !== 'save') return Response.json({ error: 'Unsupported action.' }, { status: 400 });
  const registration = Object.fromEntries(['legalName', 'tradeName', 'address', 'city', 'pin'].map(key => [
    key, String(body[key] ?? '').trim(),
  ]));
  const turnoverCrore = body.turnoverCrore == null || body.turnoverCrore === '' ? NaN : Number(body.turnoverCrore);
  if (!registration.legalName || !registration.address || !registration.city || !/^\d{6}$/.test(registration.pin)
    || Object.values(registration).some(value => value.length > 100) || !Number.isFinite(turnoverCrore) || turnoverCrore < 0) {
    return Response.json({ error: 'Enter the registered legal name, address, city, PIN and aggregate turnover.' }, { status: 422 });
  }
  await GstzenRegistration.updateOne({ _id: gstin }, { $set: {
    ...registration, turnoverCrore, enabled: body.enabled === true, exemptEinvoice: body.exemptEinvoice === true,
    autoEinvoice: body.autoEinvoice === true, autoEwayBill: body.autoEwayBill === true, updatedBy: String(ctx.session.id),
  } }, { upsert: true, runValidators: true });
  return Response.json({ message: 'GSTZen configuration saved.' });
}

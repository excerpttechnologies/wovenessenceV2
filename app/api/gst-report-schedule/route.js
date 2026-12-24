
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import GstReportSchedule from '@/models/GstReportSchedule';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { readScheduleBody } from '@/lib/gstReportScheduleBody';
import { startGstScheduler } from '@/lib/gstReportScheduler';

/* /api/gst-report-schedule (user, 24-12-2026)
   GET  - all schedules, newest first, with company / location names
   POST - create one. Body: { businessId, locationId, emails, format,
          sendAt (ISO), periodFrom, periodTo, repeat } */

export const runtime = 'nodejs';

const json = (d, s = 200) => Response.json(d, { status: s });
export async function GET() {
  startGstScheduler(); // also starts the checker if the server began before it existed (24-12-2026)
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  await dbConnect();
  const rows = await GstReportSchedule.find({}).sort({ createdAt: -1 }).limit(500).lean();
  const businessIds = [...new Set(rows.map((r) => r.businessId && String(r.businessId)).filter(Boolean))];
  const locationIds = [...new Set(rows.map((r) => r.locationId && String(r.locationId)).filter(Boolean))];
  const [businesses, locations] = await Promise.all([
    Business.find({ _id: { $in: businessIds } }).select('name').lean(),
    CompanyLocation.find({ _id: { $in: locationIds } }).select('name').lean(),
  ]);
  const bName = new Map(businesses.map((b) => [String(b._id), b.name]));
  const lName = new Map(locations.map((l) => [String(l._id), l.name]));
  return json({
    rows: rows.map((r) => ({
      ...r,
      businessName: r.allCompanies ? 'All Companies' : bName.get(String(r.businessId)) || '',
      locationName: r.locationId ? lName.get(String(r.locationId)) || '' : 'All Locations',
    })),
  });
}

export async function POST(req) {
  startGstScheduler();
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  const body = await req.json().catch(() => null);
  const parsed = readScheduleBody(body);
  if (parsed.error) return json({ error: parsed.error }, 422);
  try {
    await dbConnect();
    const row = await GstReportSchedule.create({
      ...parsed.data,
      status: 'pending',
      createdByUserId: session.id,
    });
    return json({ ok: true, row });
  } catch (e) {
    console.error('gst-report-schedule save failed:', e);
    return json({ error: 'Could not save: ' + (e?.message || 'unknown error') }, 500);
  }
}

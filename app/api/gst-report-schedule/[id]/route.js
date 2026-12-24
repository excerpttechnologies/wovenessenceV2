
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import GstReportSchedule from '@/models/GstReportSchedule';
import { readScheduleBody } from '@/lib/gstReportScheduleBody';

/* /api/gst-report-schedule/[id] (user, 24-12-2026)
   PUT    - edit; the row goes back to pending so it is sent at the new time
   DELETE - remove */

export const runtime = 'nodejs';

const json = (d, s = 200) => Response.json(d, { status: s });

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Schedule not found.' }, 404);
  const parsed = readScheduleBody(await req.json().catch(() => null));
  if (parsed.error) return json({ error: parsed.error }, 422);
  await dbConnect();
  const row = await GstReportSchedule.findOneAndUpdate(
    { _id: id, status: { $ne: 'running' } },
    { $set: { ...parsed.data, status: 'pending', lastError: '', runningSince: null } },
    { new: true },
  ).lean();
  if (!row) return json({ error: 'Schedule not found, or it is being sent right now - try again in a minute.' }, 404);
  return json({ ok: true, row });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Schedule not found.' }, 404);
  await dbConnect();
  const res = await GstReportSchedule.deleteOne({ _id: id });
  if (!res.deletedCount) return json({ error: 'Schedule not found.' }, 404);
  return json({ ok: true });
}

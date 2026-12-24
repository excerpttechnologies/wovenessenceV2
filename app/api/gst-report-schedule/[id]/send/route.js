
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import GstReportSchedule from '@/models/GstReportSchedule';
import { sendScheduleNow } from '@/lib/gstReportScheduler';

/* POST /api/gst-report-schedule/[id]/send (user, 24-12-2026)
   Send Now: mails this schedule's report immediately (to test it). The
   scheduled send date / status are not changed. */

export const runtime = 'nodejs';
export const maxDuration = 300;

const json = (d, s = 200) => Response.json(d, { status: s });

export async function POST(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Schedule not found.' }, 404);
  await dbConnect();
  const schedule = await GstReportSchedule.findById(id).lean();
  if (!schedule) return json({ error: 'Schedule not found.' }, 404);
  try {
    await sendScheduleNow(schedule);
  } catch (e) {
    return json({ error: e?.message || 'Could not send the email.' }, 502);
  }
  await GstReportSchedule.updateOne({ _id: id }, { $set: { lastSentAt: new Date() } });
  return json({ ok: true, to: schedule.emails });
}

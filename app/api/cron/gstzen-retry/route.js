import { timingSafeEqual } from 'node:crypto';
import dbConnect from '@/lib/db';
import { runGstzenQueue } from '@/lib/gstzen/service';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(request) {
  const secret = process.env.GSTZEN_CRON_SECRET;
  const supplied = Buffer.from(request.headers.get('authorization') || '');
  const expected = Buffer.from('Bearer ' + secret);
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  await dbConnect();
  return Response.json({ processed: await runGstzenQueue(2) });
}

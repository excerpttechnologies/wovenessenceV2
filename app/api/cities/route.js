import mongoose, { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import CityGroup from '@/models/CityGroup';

/* /api/cities?q=<term>&cityGroupId=<id> - the city picker. Replaces the `cities`
   branch of the old /api/settings/[action] handler. */

const json = (d, s = 200) => Response.json(d, { status: s });

const citySchema = new mongoose.Schema({
  name: String,
  state: String,
  country: { type: String, default: 'India' },
});

const City = mongoose.models.city || mongoose.model('city', citySchema);

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const q = (sp.get('q') || '').trim();
  const lq = q.toLowerCase();
  const groupIds = String(sp.get('cityGroupId') || '')
    .split(',')
    .map((v) => v.trim())
    .filter((v) => isValidObjectId(v));

  if (groupIds.length) {
    const groups = await CityGroup.find({ _id: { $in: groupIds } }).select('cities').lean();
    const seen = new Set();
    const matched = [];
    for (const g of groups) {
      for (const raw of (Array.isArray(g.cities) ? g.cities : [])) {
        const name = String(raw || '').trim();
        if (!name) continue;
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        if (!lq || key.includes(lq)) matched.push(name);
      }
    }
    matched.sort((a, b) => a.localeCompare(b));
    return json({
      options: matched.slice(0, 200).map((name) => ({ value: name, label: name })),
    });
  }

  const filter = q
    ? { name: { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }
    : {};

  const rows = await City.find(filter).limit(200).lean();

  return json({
    options: rows.map((c) => ({ value: c.name, label: c.name })),
  });
}


import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import BarcodeScanUser from '@/models/BarcodeScanUser';
import { requireSession } from '@/lib/session';
import { hashPassword } from '@/lib/auth';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { resolveRefLabels } from '@/lib/refLabels';
import { validate, escapeRegex } from '@/lib/validate';
import { FIELDS, MIN_PASSWORD } from '@/app/admin/staff-management/barcode-scan-user/fields';
import { sortedPage } from '@/lib/listSort';

/* /api/barcode-scan-user - list + create logins for the mobile barcode-scan
   app (collection barcodeScanStaff). The password is hashed here and never
   returned. */

const json = (d, s = 200) => Response.json(d, { status: s });
const PER_PAGE = 10;

const fmtDateTime = (d) => (d
  ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '-');

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, { businessId: sp.get('business') });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({ session, screen: SCREENS.BARCODE_SCAN_USER, action: PERM.READ, businessId: scope.businessId || sp.get('business'), label: 'barcode scan users' });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(500, Number(sp.get('perPage') || PER_PAGE));
  const search = (sp.get('search') || '').trim();

  const filter = {};
  if (scope.businessFilter) filter.businessId = scope.businessFilter;

  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [{ name: rx }, { loginId: rx }, { status: rx }];
  }

  const total = await BarcodeScanUser.countDocuments(filter);
  const sorted = await sortedPage(BarcodeScanUser, filter, sp, {
    page,
    perPage,
    keys: ['name', 'loginId', 'status'],
  });
  const rows = sorted ?? await BarcodeScanUser.find(filter)
    .select('-password')
    .sort({ createdAt: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)
    .lean();

  const safe = rows.map(({ password, ...r }) => ({
    ...r,
    _id: String(r._id),
    lastLoginLabel: fmtDateTime(r.lastLoginAt),
  }));
  const labels = await resolveRefLabels(safe);

  return json({
    rows: safe,
    labels,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    perPage,
  });
}

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json();
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, { businessId: body.business });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({ session, screen: SCREENS.BARCODE_SCAN_USER, action: PERM.CREATE, businessId: scope.businessId || body.business, label: 'barcode scan users' });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  const password = String(doc.password || '');
  if (!password) errors.password = 'Password is required';
  else if (password.length < MIN_PASSWORD) errors.password = `Use at least ${MIN_PASSWORD} characters`;
  if (!ok || Object.keys(errors).length) return json({ errors }, 422);

  doc.loginId = String(doc.loginId || '').trim().toLowerCase();
  if (await BarcodeScanUser.exists({ loginId: doc.loginId })) {
    return json({ errors: { loginId: 'This Email / Staff ID already exists' } }, 409);
  }
  doc.password = hashPassword(password);
  if (scope.businessId) doc.businessId = scope.businessId;
  else if (body.business && isValidObjectId(body.business)) doc.businessId = body.business;

  try {
    const created = await BarcodeScanUser.create(doc);
    return json({ ok: true, id: String(created._id) });
  } catch (err) {
    if (err?.code === 11000) return json({ errors: { loginId: 'This Email / Staff ID already exists' } }, 409);
    throw err;
  }
}

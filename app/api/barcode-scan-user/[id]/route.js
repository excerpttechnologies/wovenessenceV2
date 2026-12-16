
import dbConnect from '@/lib/db';
import BarcodeScanUser from '@/models/BarcodeScanUser';
import { requireSession } from '@/lib/session';
import { hashPassword } from '@/lib/auth';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import {
  assertDocumentLocationAccess, resolveAuthorizedScope, scopeErrorResponse,
} from '@/lib/locationAccess';
import { validate } from '@/lib/validate';
import { FIELDS, MIN_PASSWORD } from '@/app/admin/staff-management/barcode-scan-user/fields';

/* /api/barcode-scan-user/<id> - read one, update, delete.
   The password is never returned; a blank password on edit keeps the old one. */

const json = (d, s = 200) => Response.json(d, { status: s });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const doc = await BarcodeScanUser.findById(id).select('-password').lean();
  if (!doc) return json({ doc: null }, 404);
  const docDenied = await assertDocumentLocationAccess(session, doc);
  if (docDenied) return docDenied;
  const denied = await screenDenial({ session, screen: SCREENS.BARCODE_SCAN_USER, action: PERM.READ, businessId: doc.businessId, label: 'barcode scan users' });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);
  return json({ doc: { ...doc, _id: String(doc._id), password: '' } });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  const body = await req.json();
  await dbConnect();

  const existing = await BarcodeScanUser.findById(id).select('businessId').lean();
  if (!existing) return json({ error: 'Not found' }, 404);
  const docDenied = await assertDocumentLocationAccess(session, existing);
  if (docDenied) return docDenied;
  if (body.business) {
    const scope = await resolveAuthorizedScope(session, { businessId: body.business });
    if (!scope.ok) return scopeErrorResponse(scope);
  }
  const denied = await screenDenial({ session, screen: SCREENS.BARCODE_SCAN_USER, action: PERM.UPDATE, businessId: existing.businessId, label: 'barcode scan users' });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const { errors, doc, ok } = validate(FIELDS, body.data || {});
  const password = String(doc.password || '');
  if (password && password.length < MIN_PASSWORD) errors.password = `Use at least ${MIN_PASSWORD} characters`;
  if (!ok || Object.keys(errors).length) return json({ errors }, 422);

  doc.loginId = String(doc.loginId || '').trim().toLowerCase();
  if (await BarcodeScanUser.exists({ loginId: doc.loginId, _id: { $ne: id } })) {
    return json({ errors: { loginId: 'This Email / Staff ID already exists' } }, 409);
  }
  /* Only overwrite the password when a new one was typed */
  if (password) doc.password = hashPassword(password);
  else delete doc.password;

  try {
    const updated = await BarcodeScanUser.findByIdAndUpdate(id, doc, { new: true, runValidators: true });
    if (!updated) return json({ error: 'Not found' }, 404);
  } catch (err) {
    if (err?.code === 11000) return json({ errors: { loginId: 'This Email / Staff ID already exists' } }, 409);
    throw err;
  }
  return json({ ok: true, id });
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const existing = await BarcodeScanUser.findById(id).select('businessId').lean();
  if (!existing) return json({ ok: true });
  const docDenied = await assertDocumentLocationAccess(session, existing);
  if (docDenied) return docDenied;
  const denied = await screenDenial({ session, screen: SCREENS.BARCODE_SCAN_USER, action: PERM.DELETE, businessId: existing.businessId, label: 'barcode scan users' });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  await BarcodeScanUser.findByIdAndDelete(id);
  return json({ ok: true });
}

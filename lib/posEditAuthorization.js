import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { COOKIE, cookieOptions, verifyPassword } from '@/lib/auth';
import { cashierPosDocument } from '@/lib/cashierData';
import { getSessionLocationAccess, assertDocumentLocationAccess } from '@/lib/locationAccess';
import { assertCashierDocumentAccess } from '@/lib/posOwnership';
import { ROLES, isCashierRole } from '@/lib/roles';
import { screenDenial, SCREENS, ACTIONS } from '@/lib/screenPermission';
import PosEditAuthorization, { PosEditAttemptWindow } from '@/models/PosEditAuthorization';
import PosInvoice from '@/models/PosInvoice';
import User from '@/models/User';

const LIFETIME = 5 * 60;
const WINDOW_MS = 10 * 60_000;
const LIMIT = 5;
const digest = value => createHash('sha256').update(value).digest('hex');
const approvalCookie = id => 'orbit_pos_edit_' + String(id).toLowerCase();
const posUpdate = (session, invoice) => screenDenial({
  session, screen: SCREENS.POS, action: ACTIONS.UPDATE, businessId: invoice.businessId, label: 'POS bills',
});

export const approvalRequired = {
  error: 'Admin authorization is required to edit this invoice.',
  code: 'POS_EDIT_AUTHORIZATION_REQUIRED',
};

export async function cashierEditDenial(session, invoice) {
  return (await assertDocumentLocationAccess(session, invoice))
    || assertCashierDocumentAccess(session, invoice)
    || await posUpdate(session, invoice);
}

async function takeAttempt(cashierId) {
  const now = Date.now();
  const window = Math.floor(now / WINDOW_MS);
  const id = cashierId + ':' + window;
  try {
    await PosEditAttemptWindow.updateOne({ _id: id }, {
      $setOnInsert: { count: 0, expiresAt: new Date((window + 2) * WINDOW_MS) },
    }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  return Boolean(await PosEditAttemptWindow.findOneAndUpdate(
    { _id: id, count: { $lt: LIMIT } }, { $inc: { count: 1 } },
  ));
}

export function auditInvoiceValues(invoice) {
  const values = cashierPosDocument(invoice);
  delete values.customerSnapshot;
  return values;
}

export async function authorizeCashierEdit({ session, invoice, email, password }) {
  const record = {
    invoiceId: invoice._id, invoiceNo: invoice.invoiceNo,
    businessId: invoice.businessId, locationId: invoice.locationId,
    cashierId: session.id, cashierName: session.name || session.email || '',
  };
  if (!(await takeAttempt(session.id))) {
    return { status: 429, error: 'Too many authorization attempts. Try again later.' };
  }

  const valid = typeof email === 'string' && email.length <= 254
    && typeof password === 'string' && Boolean(password) && password.length <= 512;
  const admin = valid ? await User.findOne({
    email: email.trim().toLowerCase(),
    isActive: { $ne: false },
    role: { $in: [ROLES.ADMIN, ROLES.SUPER_ADMIN] },
  }).select('name email password role businessId locationIds allow deny').lean() : null;

  let allowed = false;
  if (admin && verifyPassword(password, admin.password)) {
    const access = await getSessionLocationAccess(admin);
    allowed = Boolean(access.unrestricted || (
      access.allowedBusinessIdSet.has(String(invoice.businessId))
      && access.allowedLocationIdSet.has(String(invoice.locationId))
    )) && !admin.deny?.includes('pos.sell') && !(await posUpdate(admin, invoice));
  }
  if (!allowed) {
    await PosEditAuthorization.create({ ...record, status: 'denied', reason: 'credentials_or_permission' });
    return { status: 403, error: 'Admin credentials or permissions could not be verified.' };
  }

  const jar = await cookies();
  const login = jar.get(COOKIE)?.value;
  if (!login) return { status: 401, error: 'Sign in to continue.' };
  const token = randomBytes(32).toString('base64url');
  const authorizedAt = new Date();
  await PosEditAuthorization.create({
    ...record, adminId: admin._id, adminName: admin.name || admin.email,
    authorizedAt, expiresAt: new Date(authorizedAt.getTime() + LIFETIME * 1000),
    invoiceVersion: invoice.updatedAt || null,
    status: 'approved', sessionKey: digest(login), tokenHash: digest(token),
    originalValues: auditInvoiceValues(invoice),
  });
  jar.set(approvalCookie(invoice._id), token, { ...cookieOptions, maxAge: LIFETIME });
  return { status: 200 };
}

export async function cashierEditApproval(session, invoice) {
  const jar = await cookies();
  const token = jar.get(approvalCookie(invoice._id))?.value;
  const login = jar.get(COOKIE)?.value;
  if (!token || !login) return null;
  return PosEditAuthorization.findOne({
    invoiceId: invoice._id, cashierId: session.id, sessionKey: digest(login),
    tokenHash: digest(token), status: 'approved', expiresAt: { $gt: new Date() },
    invoiceVersion: invoice.updatedAt || null,
    businessId: invoice.businessId, locationId: invoice.locationId,
  }).select('_id').lean();
}

export async function cashierMayOpenInvoiceEditor(session, id) {
  if (!isCashierRole(session.role)) return true;
  const invoice = await PosInvoice.findById(id).lean();
  return Boolean(invoice && !(await cashierEditDenial(session, invoice)) && await cashierEditApproval(session, invoice));
}

export async function recordCashierEdit(approval, invoice, session) {
  const result = await PosEditAuthorization.updateOne(
    { _id: approval._id, status: 'approved', expiresAt: { $gt: new Date() } },
    { $set: { status: 'saved', savedAt: new Date(), modifiedValues: auditInvoiceValues(invoice) } },
    { session },
  );
  if (!result.modifiedCount) {
    throw Object.assign(new Error(approvalRequired.error), { status: 403, code: approvalRequired.code });
  }
}

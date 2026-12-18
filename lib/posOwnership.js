import { isValidObjectId, Types } from 'mongoose';
import { isCashierRole } from '@/lib/roles';

/**
 * Resolve the authenticated user's ObjectId from the server-verified session.
 */
export function cashierOwnerId(session) {
  const raw = String(session?.id || '').trim();
  return raw && isValidObjectId(raw) ? new Types.ObjectId(raw) : null;
}

/**
 * Build a mandatory ownership filter when the authenticated user is a Cashier.
 * Admin / Super Admin / Manager roles receive `{}` and retain full authorised
 * business and location visibility. Cashiers with a missing/invalid session ID
 * fail closed (`{ [field]: { $in: [] } }`). Unresolved historical documents with
 * null/absent creator IDs never match and are never exposed to Cashiers.
 */
export function cashierOwnershipFilter(session, field = 'createdByUserId') {
  if (!isCashierRole(session?.role)) return {};
  const oid = cashierOwnerId(session);
  if (!oid) return { [field]: { $in: [] } };
  return { [field]: oid };
}

/**
 * Verify document-level Cashier ownership for single-record endpoints
 * (`GET /api/sell-pos/[id]`, print, share, email, WhatsApp, archive, etc.).
 * Returns `null` when authorised, or an HTTP 403 Response otherwise.
 */
export function assertCashierDocumentAccess(session, doc, field = 'createdByUserId') {
  if (!isCashierRole(session?.role)) return null;
  const sessionUserId = String(session?.id || '').trim();
  const ownerId = doc?.[field] ? String(doc[field]).trim() : '';
  if (!sessionUserId || !isValidObjectId(sessionUserId) || !ownerId || ownerId !== sessionUserId) {
    return Response.json(
      {
        error: 'You do not have permission to access another cashier\'s POS invoice.',
        code: 'CASHIER_INVOICE_FORBIDDEN',
      },
      { status: 403 }
    );
  }
  return null;
}

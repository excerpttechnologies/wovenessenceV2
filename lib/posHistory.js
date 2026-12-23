import { isValidObjectId, Types } from 'mongoose';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { assertCashierDocumentAccess, cashierOwnerId, cashierOwnershipFilter } from '@/lib/posOwnership';
import { isCashierRole } from '@/lib/roles';
import { istDateRange } from '@/lib/stockAge';
import { escapeRegex } from '@/lib/validate';
import PosInvoice from '@/models/PosInvoice';
import PosReturn from '@/models/PosReturn';

// Existing HSR1 and HSR2 cashier account IDs. A display name change must not
// change a cashier's transaction scope.
const ownerOnlyCashierIds = new Set([
  '6b0b9a92e2a8a1228dcf9398', // HSR1
  '6b0b9b2ce2a8a1228dcf9406', // HSR2
]);

export function cashierHasBranchHistory(session) {
  if (!isCashierRole(session?.role)) return false;
  const id = cashierOwnerId(session);
  return Boolean(id && !ownerOnlyCashierIds.has(String(id)));
}

// The caller must also apply the authorized business and location filter.
export function cashierHistoryOwnershipFilter(session, field) {
  if (cashierHasBranchHistory(session)) return {};
  const ownership = cashierOwnershipFilter(session, field);
  if ((field || 'createdByUserId') !== 'createdByUserId') return ownership;
  const counterId = legacyCounterId(session);
  if (!counterId) return ownership;
  // Unowned bills written at this cashier's own counter before creator
  // attribution existed stay visible inside the caller's business/location scope.
  return { $or: [ownership, { createdByUserId: null, counterId }] };
}

// POS returns carry no counter of their own, so legacy unowned returns are
// attributed through the invoice (parent or exchange) they were raised against.
export async function cashierHistoryReturnOwnershipFilter(session, base) {
  if (cashierHasBranchHistory(session)) return {};
  const ownership = base || cashierHistoryOwnershipFilter(session, 'processedByUserId');
  const counterId = legacyCounterId(session);
  if (!counterId) return ownership;
  const invoices = await PosInvoice.find({
    $or: [cashierOwnershipFilter(session), { createdByUserId: null, counterId }],
  }).select('_id').lean();
  const invoiceIds = invoices.map((row) => row._id);
  if (!invoiceIds.length) return ownership;
  const candidates = await PosReturn.find({
    processedByUserId: null,
    $or: [{ parentInvoiceId: { $in: invoiceIds } }, { exchangeInvoiceId: { $in: invoiceIds } }],
  }).select('_id parentInvoiceId exchangeInvoiceId').lean();
  const visible = new Set(invoiceIds.map(String));
  const ids = candidates.filter((row) => {
    const links = [row.parentInvoiceId, row.exchangeInvoiceId].filter(Boolean).map(String);
    return links.length > 0 && links.every((id) => visible.has(id));
  }).map((row) => row._id);
  if (!ids.length) return ownership;
  return { $or: [ownership, { processedByUserId: null, _id: { $in: ids } }] };
}

function legacyCounterId(session) {
  if (!isCashierRole(session?.role) || cashierHasBranchHistory(session)) return null;
  const ownerId = cashierOwnerId(session);
  const raw = String(session?.counterId || '').trim();
  if (!ownerId || !isValidObjectId(raw)) return null;
  return new Types.ObjectId(raw);
}

async function legacyDocumentVisible(session, doc, field) {
  const counterId = legacyCounterId(session);
  if (!counterId) return false;
  const { businessId, locationId } = doc || {};
  if (!businessId || !locationId) return false;
  const scope = await resolveAuthorizedScope(session, { businessId, locationId });
  if (!scope.ok) return false;
  const docOwner = doc?.[field] ? String(doc[field]).trim() : '';
  if (docOwner) return false;
  if (isValidObjectId(doc?.counterId) && String(doc.counterId) === String(counterId)) return true;
  if (field === 'processedByUserId' || doc?.parentInvoiceId || doc?.exchangeInvoiceId) {
    const linkedIds = [doc.parentInvoiceId, doc.exchangeInvoiceId].filter((id) => id != null && id !== '');
    if (!linkedIds.length || linkedIds.some((id) => !isValidObjectId(id))) return false;
    const visible = await PosInvoice.find({
      _id: { $in: linkedIds }, businessId, locationId,
      $or: [cashierOwnershipFilter(session), { createdByUserId: null, counterId }],
    }).select('_id').lean();
    return visible.length === linkedIds.length;
  }
  return false;
}

export async function assertCashierHistoryAccess(session, doc, field = 'createdByUserId') {
  if (!isCashierRole(session?.role)) return null;
  if (cashierHasBranchHistory(session)) {
    const { businessId, locationId } = doc;
    if (!businessId || !locationId) {
      return Response.json({ error: 'The record has no assigned business or location.', code: 'WRONG_LOCATION' }, { status: 403 });
    }
    const scope = await resolveAuthorizedScope(session, { businessId, locationId });
    return scope.ok ? null : scopeErrorResponse(scope);
  }
  const ownerDenied = assertCashierDocumentAccess(session, doc, field);
  if (!ownerDenied) return null;
  if (await legacyDocumentVisible(session, doc, field)) return null;
  return ownerDenied;
}

export function posHistoryDateBounds(session, from, to, legacyEnd = '23:59:59') {
  const { start, end } = cashierHasBranchHistory(session)
    ? istDateRange(from, to)
    : { start: from ? new Date(from) : null, end: to ? new Date(`${to}T${legacyEnd}`) : null };
  return { ...(start ? { $gte: start } : {}), ...(end ? { $lte: end } : {}) };
}

export function posHistoryInvoiceSearch(params) {
  return ['search', 'invoiceNo'].map(key => params.get(key)?.trim()).filter(Boolean)
    .map(value => ({ invoiceNo: { $regex: escapeRegex(value), $options: 'i' } }));
}

import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { assertCashierDocumentAccess, cashierOwnerId, cashierOwnershipFilter } from '@/lib/posOwnership';
import { isCashierRole } from '@/lib/roles';
import { istDateRange } from '@/lib/stockAge';
import { escapeRegex } from '@/lib/validate';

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
  return cashierHasBranchHistory(session) ? {} : cashierOwnershipFilter(session, field);
}

export async function assertCashierHistoryAccess(session, doc, field) {
  if (!cashierHasBranchHistory(session)) return assertCashierDocumentAccess(session, doc, field);
  const { businessId, locationId } = doc;
  if (!businessId || !locationId) {
    return Response.json({ error: 'The record has no assigned business or location.', code: 'WRONG_LOCATION' }, { status: 403 });
  }
  const scope = await resolveAuthorizedScope(session, { businessId, locationId });
  return scope.ok ? null : scopeErrorResponse(scope);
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

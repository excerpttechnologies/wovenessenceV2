import { activePosTransaction } from '@/lib/posFinancials';
import { istDateRange } from '@/lib/stockAge';
import { escapeRegex } from '@/lib/validate';

// Only for original-invoice lookup after the receiving location and return
// permission have been authorized. Counters at one location share this scope.
export function originalPosInvoiceFilter(scope) {
  return {
    ...activePosTransaction,
    ...(scope.businessFilter ? { businessId: scope.businessFilter } : {}),
    ...(scope.locationFilter ? { locationId: scope.locationFilter } : {}),
  };
}

export function originalPosInvoiceSearch(params) {
  const customer = (params.get('customerSearch') || '').trim().slice(0, 100);
  const day = (params.get('invoiceDate') || '').trim();
  const conditions = [];
  if (customer) {
    const parts = customer.split(/\s+/);
    for (const part of parts) {
      const match = { $regex: escapeRegex(part), $options: 'i' };
      conditions.push({ $or: [
        { customerContact: match },
        { 'customerSnapshot.billingMobile': match },
        { 'customerSnapshot.businessName': match },
        { 'customerSnapshot.firstName': match },
        { 'customerSnapshot.middleName': match },
        { 'customerSnapshot.lastName': match },
      ] });
    }
  }
  if (day) {
    const { start, end } = istDateRange(day, day);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(+start)) {
      return { _id: { $in: [] } };
    }
    const bounds = { $gte: start, $lte: end };
    conditions.push({ $or: [{ date: bounds }, { date: null, createdAt: bounds }] });
  }
  return conditions.length ? { $and: conditions } : {};
}

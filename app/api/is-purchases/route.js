import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import { escapeRegex } from '@/lib/validate';

const json = (d, s = 200) => Response.json(d, { status: s });
const PER_PAGE = 10;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session,
    screen: SCREENS.IS_PURCHASES,
    action: PERM.READ,
    businessId: scope.businessId,
    label: 'inter store purchases',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(200, Math.max(1, Number(sp.get('perPage') || PER_PAGE)));

  const filter = { sourceType: 'interStoreSell' };
  if (scope.businessFilter) filter.businessId = scope.businessFilter;
  if (scope.locationFilter) filter.locationId = scope.locationFilter;
  if (sp.get('finYear')) filter.finYear = sp.get('finYear');

  const fromDate = sp.get('startDate');
  const toDate = sp.get('endDate');
  if (fromDate) filter.purchaseDate = { ...(filter.purchaseDate || {}), $gte: new Date(fromDate) };
  if (toDate) filter.purchaseDate = { ...(filter.purchaseDate || {}), $lte: new Date(toDate + 'T23:59:59.999Z') };

  const search = String(sp.get('search') || '').trim();
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [
      { purchaseInvoiceNo: rx },
      { vendorDocNo: rx },
      { salesInvoiceNo: rx },
      { deliveryChallanNo: rx },
      { fromBusinessName: rx },
      { fromLocationName: rx },
    ];
  }

  const [total, rawRows] = await Promise.all([
    PurchaseInvoice.countDocuments(filter),
    PurchaseInvoice.find(filter)
      .sort({ purchaseDate: -1, _id: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean(),
  ]);

  const rows = rawRows.map((p) => {
    const gstAmount = Number(((p.igstTotal || 0) + (p.cgstTotal || 0) + (p.sgstTotal || 0)).toFixed(2));
    return {
      _id: String(p._id),
      purchaseInvoiceNo: p.purchaseInvoiceNo || '',
      vendorDocNo: p.vendorDocNo || p.salesInvoiceNo || '',
      fromBusinessName: p.fromBusinessName || '',
      fromLocationName: p.fromLocationName || '',
      deliveryChallanId: p.deliveryChallanId ? String(p.deliveryChallanId) : '',
      deliveryChallanNo: p.deliveryChallanNo || p.grcNumber || '',
      salesInvoiceId: p.salesInvoiceId ? String(p.salesInvoiceId) : '',
      salesInvoiceNo: p.salesInvoiceNo || p.vendorDocNo || '',
      purchaseDate: p.purchaseDate || p.createdAt,
      totalQuantity: Number(p.totalQuantity) || 0,
      taxableValue: Number(p.taxableValue) || 0,
      gstAmount,
      igstTotal: Number(p.igstTotal) || 0,
      cgstTotal: Number(p.cgstTotal) || 0,
      sgstTotal: Number(p.sgstTotal) || 0,
      roundOff: Number(p.roundOff) || 0,
      netAmount: Number(p.netPurchaseAmt ?? p.totalPayable ?? 0),
      status: p.status || 'accepted',
      acceptedAt: p.acceptedAt || null,
      acceptedBy: p.acceptedBy || '',
      itemCount: Array.isArray(p.items) ? p.items.length : 0,
    };
  });

  return json({
    rows,
    total,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
  });
}

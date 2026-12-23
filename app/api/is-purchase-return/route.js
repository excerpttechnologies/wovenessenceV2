import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { withTransaction } from '@/lib/inventory';
import StoreSalesReturn, { MODULE } from '@/models/StoreSalesReturn';
import StoreDeliveryChallan from '@/models/StoreDeliveryChallan';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { escapeRegex } from '@/lib/validate';
import {
  eligibleReturnableItems,
  executeInterStorePurchaseReturn,
  InterStoreWorkflowError,
} from '@/lib/interStoreWorkflow';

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

  const eligibleFor = sp.get('eligibleFor');
  if (eligibleFor) {
    const denied = await screenDenial({
      session,
      screen: SCREENS.IS_PURCHASE_RETURN,
      action: PERM.READ,
      businessId: scope.businessId,
      label: 'inter store purchase returns',
    });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);
    if (!scope.businessId || !scope.locationId) {
      return json({ error: 'Select a business and location first.' }, 422);
    }

    const { purchaseInvoice, items } = await eligibleReturnableItems({
      businessId: scope.businessId,
      locationId: scope.locationId,
      purchaseInvoiceId: eligibleFor,
    });
    if (!purchaseInvoice) {
      return json({ error: 'Accepted Purchase Invoice not found for this store.' }, 404);
    }

    const returnChallans = await StoreDeliveryChallan.find({
      dcType: 'return',
      businessId: scope.businessId,
      locationId: scope.locationId,
      sourcePurchaseInvoiceId: purchaseInvoice._id,
      status: { $ne: 'cancelled' },
      receivingStatus: { $ne: 'rejected' },
      purchaseReturnId: null,
    }).select('dcNo dcDate returnReason totalQty receivingStatus returnStockMoved toLocationId toStockPointId items').sort({ _id: -1 }).lean();

    return json({
      purchaseInvoice: {
        _id: String(purchaseInvoice._id),
        purchaseInvoiceNo: purchaseInvoice.purchaseInvoiceNo,
        vendorDocNo: purchaseInvoice.vendorDocNo || purchaseInvoice.salesInvoiceNo || '',
        fromBusinessId: String(purchaseInvoice.fromBusinessId || ''),
        fromBusinessName: purchaseInvoice.fromBusinessName || '',
        fromLocationId: String(purchaseInvoice.fromLocationId || ''),
        fromLocationName: purchaseInvoice.fromLocationName || '',
        deliveryChallanId: String(purchaseInvoice.deliveryChallanId || ''),
        deliveryChallanNo: purchaseInvoice.deliveryChallanNo || '',
        salesInvoiceId: String(purchaseInvoice.salesInvoiceId || ''),
        salesInvoiceNo: purchaseInvoice.salesInvoiceNo || '',
        gstMode: purchaseInvoice.gstMode || 'cgst_sgst',
      },
      items,
      returnChallans: returnChallans.map((c) => ({ ...c, _id: String(c._id) })),
    });
  }

  const denied = await screenDenial({
    session,
    screen: SCREENS.IS_PURCHASE_RETURN,
    action: PERM.READ,
    businessId: scope.businessId,
    label: 'inter store purchase returns',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(200, Math.max(1, Number(sp.get('perPage') || PER_PAGE)));

  const filter = { module: MODULE };
  if (scope.businessFilter) filter.businessId = scope.businessFilter;
  if (scope.locationFilter) filter.locationId = scope.locationFilter;
  if (sp.get('finYear')) filter.finYear = sp.get('finYear');

  const fromDate = sp.get('startDate');
  const toDate = sp.get('endDate');
  if (fromDate) filter.returnDate = { ...(filter.returnDate || {}), $gte: new Date(fromDate) };
  if (toDate) filter.returnDate = { ...(filter.returnDate || {}), $lte: new Date(toDate + 'T23:59:59.999Z') };

  const search = String(sp.get('search') || '').trim();
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [
      { returnNo: rx },
      { purchaseInvoiceNo: rx },
      { salesInvoiceNo: rx },
      { returnDeliveryChallanNo: rx },
      { reason: rx },
    ];
  }

  const [total, rawRows] = await Promise.all([
    StoreSalesReturn.countDocuments(filter),
    StoreSalesReturn.find(filter)
      .sort({ returnDate: -1, _id: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean(),
  ]);

  const piIds = [...new Set(rawRows.map((r) => r.purchaseInvoiceId).filter(Boolean).map(String))];
  const pis = piIds.length
    ? await PurchaseInvoice.find({ _id: { $in: piIds } }).select('purchaseInvoiceNo vendorDocNo fromBusinessName fromLocationName').lean()
    : [];
  const piMap = new Map(pis.map((p) => [String(p._id), p]));

  const rows = rawRows.map((r) => {
    const pi = piMap.get(String(r.purchaseInvoiceId || ''));
    const gstAmount = Number(((r.igstTotal || 0) + (r.cgstTotal || 0) + (r.sgstTotal || 0)).toFixed(2));
    return {
      _id: String(r._id),
      returnNo: r.returnNo || '',
      returnDate: r.returnDate || r.createdAt,
      purchaseInvoiceId: r.purchaseInvoiceId ? String(r.purchaseInvoiceId) : '',
      purchaseInvoiceNo: r.purchaseInvoiceNo || pi?.purchaseInvoiceNo || '',
      supplierInvoiceNo: pi?.vendorDocNo || r.salesInvoiceNo || '',
      fromBusinessName: pi?.fromBusinessName || '',
      returnDeliveryChallanId: r.returnDeliveryChallanId ? String(r.returnDeliveryChallanId) : '',
      returnDeliveryChallanNo: r.returnDeliveryChallanNo || '',
      reason: r.reason || '',
      totalQty: Number(r.totalQty) || 0,
      taxableValue: Number(r.taxableValue) || 0,
      gstAmount,
      netValue: Number(r.netValue) || 0,
      status: r.status || 'confirmed',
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

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json().catch(() => ({}));
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session,
    screen: SCREENS.IS_PURCHASE_RETURN,
    action: PERM.CREATE,
    businessId: scope.businessId || body.business,
    label: 'inter store purchase returns',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const data = body.data || {};
  if (!isValidObjectId(scope.businessId) || !isValidObjectId(scope.locationId)) {
    return json({ error: 'Select the returning business and location in the top bar.' }, 422);
  }
  if (!isValidObjectId(data.purchaseInvoiceId)) {
    return json({ error: 'Purchase Invoice is required.' }, 422);
  }
  if (!Array.isArray(data.items) || !data.items.length) {
    return json({ error: 'Select at least one item and its return reason.' }, 422);
  }

  try {
    const result = await withTransaction((dbSession) => executeInterStorePurchaseReturn({
      businessId: scope.businessId,
      locationId: scope.locationId,
      finYear: body.finYear || '',
      purchaseInvoiceId: data.purchaseInvoiceId,
      returnDeliveryChallanId: data.returnDeliveryChallanId || null,
      returnDate: data.returnDate || new Date(),
      items: data.items,
      requireItemReasons: true,
      user: session,
      session: dbSession,
    }));

    return json({
      ok: true,
      id: String(result.salesReturn._id),
      returnNo: result.salesReturn.returnNo,
      alreadyCreated: result.alreadyCreated,
    });
  } catch (err) {
    if (err instanceof InterStoreWorkflowError || err.status) {
      return json({ error: err.message, code: err.code || 'RETURN_ERROR' }, err.status || 422);
    }
    throw err;
  }
}

import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { withTransaction } from '@/lib/inventory';
import { escapeRegex } from '@/lib/validate';
import StoreDeliveryChallan, { MODULE } from '@/models/StoreDeliveryChallan';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { loadReturnAllocations } from '@/lib/interStoreReturnAllocations';
import { dispatchInterStoreRdc } from '@/lib/interStoreRdc';
import { deriveReceivingStatus, InterStoreWorkflowError } from '@/lib/interStoreWorkflow';
import { cashierRdcAllocation } from '@/lib/cashierData';
import { isCashierRole } from '@/lib/roles';
import { storeMenuProfile } from '@/lib/storeLocations';

const json = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'private, no-store' } });
const PER_PAGE = 10;

export async function GET(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const sp = new URL(req.url).searchParams;
  const cashier = isCashierRole(session.role);
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: sp.get('business'),
    locationId: sp.get('location'),
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  // Barcode lookup & selector modal (reuses exact Purchase Return eligibility engine)
  if (sp.get('mode') === 'barcodes') {
    if (!scope.businessId || !scope.locationId) {
      return json({ error: 'Select the returning business and location in the top bar.' }, 422);
    }
    const denied = await screenDenial({
      session,
      screen: SCREENS.IS_DC_RETURN,
      action: PERM.CREATE,
      businessId: scope.businessId,
      locationId: scope.locationId,
      label: 'inter store return delivery challans',
    });
    if (denied) return json({ error: denied.message, code: denied.code }, 403);

    const stockPointId = sp.get('stockPoint') || '';
    if (stockPointId && !isValidObjectId(stockPointId)) {
      return json({ error: 'Select a valid stock point.' }, 422);
    }
    const barcode = (sp.get('barcode') || '').trim().slice(0, 150);
    const search = (sp.get('search') || '').trim().slice(0, 150);

    const result = await loadReturnAllocations({
      businessId: scope.businessId,
      locationId: scope.locationId,
      stockPointId,
      barcode,
      search,
      includeDisplay: true,
      cashierDisplay: cashier,
      metadataOnly: sp.get('metadataOnly') === '1',
    });

    const page = Math.max(1, parseInt(sp.get('page'), 10) || 1);
    const perPage = 50;
    const visible = cashier
      ? result.rows.map(cashierRdcAllocation).filter(Boolean)
      : result.rows.map(({ allocations, ...row }) => row);
    const rows = barcode ? visible : visible.slice((page - 1) * perPage, page * perPage);
    return json({
      stockPoints: result.stockPoints,
      stockPointId: result.pointId || '',
      rows,
      page,
      total: visible.length,
      totalPages: Math.max(1, Math.ceil(visible.length / perPage)),
    });
  }

  const denied = await screenDenial({
    session,
    screen: SCREENS.IS_DC_RETURN,
    action: PERM.READ,
    businessId: scope.businessId,
    locationId: scope.locationId,
    label: 'inter store return delivery challans',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(200, Math.max(1, Number(sp.get('perPage') || PER_PAGE)));

  const filter = {
    module: MODULE,
    dcType: 'return',
    returnDispatchMode: 'rdc',
  };
  if (scope.businessFilter) {
    filter.$or = [{ businessId: scope.businessFilter }, { toBusinessId: scope.businessFilter }];
  }
  if (scope.locationFilter) {
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ locationId: scope.locationFilter }, { toLocationId: scope.locationFilter }] },
    ];
  }
  if (sp.get('finYear')) filter.finYear = sp.get('finYear');

  const statusFilter = sp.get('status');
  if (statusFilter === 'pending') {
    filter.receivingStatus = 'pending';
    filter.status = { $ne: 'cancelled' };
  } else if (statusFilter === 'accepted') {
    filter.receivingStatus = 'accepted';
  } else if (statusFilter === 'rejected') {
    filter.receivingStatus = 'rejected';
  } else if (statusFilter === 'cancelled') {
    filter.status = 'cancelled';
  }

  const finStatus = sp.get('financialStatus');
  if (finStatus) filter.financialStatus = finStatus;

  const fromDate = sp.get('startDate');
  const toDate = sp.get('endDate');
  if (fromDate) filter.dcDate = { ...(filter.dcDate || {}), $gte: new Date(fromDate) };
  if (toDate) filter.dcDate = { ...(filter.dcDate || {}), $lte: new Date(toDate + 'T23:59:59.999Z') };

  const search = String(sp.get('search') || '').trim();
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    filter.$and = [
      ...(filter.$and || []),
      {
        $or: [
          { dcNo: rx },
          { originalDcNos: rx },
          { salesReturnNo: rx },
          { purchaseReturnNo: rx },
          { 'items.barcodeNo': rx },
          { 'items.originalDcNo': rx },
          { returnReason: rx },
        ],
      },
    ];
  }

  const [total, rawRows] = await Promise.all([
    StoreDeliveryChallan.countDocuments(filter),
    StoreDeliveryChallan.find(filter)
      .sort({ dcDate: -1, _id: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean(),
  ]);

  const locIds = [...new Set(rawRows.flatMap((r) => [r.locationId, r.toLocationId]).filter(Boolean).map(String))];
  const bizIds = [...new Set(rawRows.flatMap((r) => [r.businessId, r.toBusinessId]).filter(Boolean).map(String))];
  const [locs, bizs] = await Promise.all([
    locIds.length ? CompanyLocation.find({ _id: { $in: locIds } }).select('name').lean() : [],
    bizIds.length ? Business.find({ _id: { $in: bizIds } }).select('name businessPrintName').lean() : [],
  ]);
  const locMap = new Map(locs.map((l) => [String(l._id), l.name || '']));
  const bizMap = new Map(bizs.map((b) => [String(b._id), b.businessPrintName || b.name || '']));

  const rows = rawRows.map((dc) => {
    const origDcs = Array.isArray(dc.originalDcNos) && dc.originalDcNos.length
      ? dc.originalDcNos
      : [...new Set((dc.items || []).map((i) => i.originalDcNo).filter(Boolean))];
    return {
      _id: String(dc._id),
      dcNo: dc.dcNo || '',
      dcDate: dc.dcDate || dc.createdAt,
      originalDcNos: cashier ? origDcs.filter(no => typeof no === 'string') : origDcs,
      fromBusinessName: bizMap.get(String(dc.businessId || '')) || '',
      fromLocationName: locMap.get(String(dc.locationId || '')) || '',
      toBusinessName: bizMap.get(String(dc.toBusinessId || '')) || '',
      toLocationName: dc.toLocationName || locMap.get(String(dc.toLocationId || '')) || '',
      totalPcs: Number(dc.totalPcs) || 0,
      totalMtr: Number(dc.totalMtr) || 0,
      totalQty: Number(dc.totalQty) || 0,
      itemCount: Array.isArray(dc.items) ? dc.items.length : 0,
      status: dc.status === 'cancelled' ? 'cancelled' : deriveReceivingStatus(dc),
      financialStatus: dc.financialStatus || 'sales_return_pending',
      ...(!cashier ? {
        salesReturnId: dc.salesReturnId ? String(dc.salesReturnId) : '',
        purchaseReturnId: dc.purchaseReturnId ? String(dc.purchaseReturnId) : '',
      } : {}),
      salesReturnNo: dc.salesReturnNo || '',
      purchaseReturnNo: dc.purchaseReturnNo || '',
      returnReason: dc.returnReason || '',
      rejectionReason: dc.rejectionReason || '',
      createdBy: dc.createdBy || '',
      canCancel: dc.status !== 'cancelled' && deriveReceivingStatus(dc) === 'pending',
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

  if (!isValidObjectId(scope.businessId) || !isValidObjectId(scope.locationId)) {
    return json({ error: 'Select the returning business and location in the top bar.' }, 422);
  }

  // Enforce non-Warehouse restriction dynamically via storeMenuProfile
  const profile = await storeMenuProfile({ businessId: scope.businessId, locationId: scope.locationId });
  if (profile.interStoreMenuMode === 'warehouse_group') {
    return json({ error: 'DC Return (RDC) creation is restricted to non-Warehouse branches.' }, 403);
  }

  const denied = await screenDenial({
    session,
    screen: SCREENS.IS_DC_RETURN,
    action: PERM.CREATE,
    businessId: scope.businessId,
    locationId: scope.locationId,
    label: 'inter store return delivery challans',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  try {
    const rdcs = await withTransaction((dbSession) => dispatchInterStoreRdc({
      businessId: scope.businessId,
      locationId: scope.locationId,
      finYear: body.finYear || '',
      data: body.data || {},
      user: session,
      session: dbSession,
    }));

    return json({ ok: true, id: rdcs[0]?.id, dcNo: rdcs[0]?.dcNo, rdcs });
  } catch (err) {
    if (err instanceof InterStoreWorkflowError || err.status) {
      return json({ error: err.message, code: err.code || 'RDC_ERROR' }, err.status || 422);
    }
    throw err;
  }
}

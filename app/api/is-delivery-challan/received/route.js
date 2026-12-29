import { cashierInwardLocations, isCashierRole } from '@/lib/roles';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import StoreDeliveryChallan, { MODULE } from '@/models/StoreDeliveryChallan';
import StoreSalesInvoice from '@/models/StoreSalesInvoice';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import StoreSalesReturn from '@/models/StoreSalesReturn';
import Business from '@/models/Business';
import CompanyLocation from '@/models/CompanyLocation';
import { escapeRegex } from '@/lib/validate';
import { deriveReceivingStatus, deriveInvoiceStatus } from '@/lib/interStoreWorkflow';
import {
  loadInterStoreSalesLinks, loadInterStorePurchaseLinks,
  resolveInterStorePurchases, salesInvoicesForChallan,
} from '@/lib/interStorePurchaseLinks';

const json = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'private, no-store' } });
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
    screen: SCREENS.IS_DELIVERY_CHALLAN_RECEIVED,
    action: PERM.READ,
    businessId: scope.businessId,
    locationId: scope.locationId,
    label: 'inter store delivery challan received',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(200, Math.max(1, Number(sp.get('perPage') || PER_PAGE)));

  // Strictly show Delivery Challans addressed TO the active/authorized destination location(s)
  const filter = { module: MODULE };
  const cashier = isCashierRole(session.role);
  if (cashier) {
    const locations = cashierInwardLocations(scope.access, scope);
    filter.$or = locations.map(({ locationId, businessId }) => ({
      toLocationId: locationId,
      toBusinessId: { $in: [businessId, null] },
    }));
    if (!filter.$or.length) return json({ error: 'No authorized receiving locations.' }, 403);
  } else if (scope.locationFilter) {
    filter.toLocationId = scope.locationFilter;
  } else if (scope.businessFilter) {
    const ownLocs = await CompanyLocation.find({ businessId: scope.businessFilter }).select('_id').lean();
    filter.toLocationId = { $in: ownLocs.map((l) => l._id) };
  }

  const finYear = sp.get('finYear');
  if (finYear) filter.finYear = finYear;

  const fromLoc = sp.get('fromLocationId');
  if (fromLoc && isValidObjectId(fromLoc)) filter.locationId = fromLoc;

  const fromDate = sp.get('startDate');
  const toDate = sp.get('endDate');
  if (fromDate) filter.dcDate = { ...(filter.dcDate || {}), $gte: new Date(fromDate) };
  if (toDate) filter.dcDate = { ...(filter.dcDate || {}), $lte: new Date(toDate + 'T23:59:59.999Z') };

  const recStatus = sp.get('receivingStatus');
  if (recStatus === 'pending') {
    filter.$and = [
      ...(filter.$and || []),
      {
        $or: [
          { receivingStatus: 'pending' },
          { receivingStatus: { $exists: false } },
          { receivingStatus: null },
        ],
      },
      { status: { $ne: 'received' } },
    ];
  } else if (recStatus === 'accepted') {
    filter.$and = [
      ...(filter.$and || []),
      {
        $or: [
          { receivingStatus: 'accepted' },
          { status: 'received' },
        ],
      },
    ];
  } else if (recStatus === 'rejected') {
    filter.receivingStatus = 'rejected';
  }

  const invStatus = sp.get('invoiceStatus');
  if (invStatus === 'awaiting_sales_invoice') {
    filter.dcType = { $ne: 'return' };
    filter.status = 'pending_invoice';
  } else if (invStatus === 'partially_invoiced') {
    filter.dcType = { $ne: 'return' };
    filter.status = 'partially_invoiced';
  } else if (invStatus === 'invoiced') {
    filter.dcType = { $ne: 'return' };
    filter.status = 'invoiced';
  } else if (invStatus === 'return_challan') {
    filter.dcType = 'return';
  }

  const search = String(sp.get('search') || '').trim();
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    const matchedInvoices = await StoreSalesInvoice.find({ module: MODULE, invoiceNo: rx })
      .select('_id deliveryChallanId deliveryChallanIds').lean();
    const matchedDcIds = matchedInvoices.flatMap(inv => [inv.deliveryChallanId, ...(inv.deliveryChallanIds || [])])
      .filter(isValidObjectId);
    filter.$and = [
      ...(filter.$and || []),
      {
        $or: [
          { dcNo: rx },
          { toLocationName: rx },
          { originalDcNos: rx },
          { 'items.barcodeNo': rx },
          ...(!cashier ? [{ remarks: rx }, { returnReason: rx }] : []),
          ...(matchedDcIds.length ? [{ _id: { $in: matchedDcIds } }] : []),
          ...(matchedInvoices.length ? [{ salesInvoiceId: { $in: matchedInvoices.map(invoice => invoice._id) } }] : []),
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

  // Batch lookup related businesses, locations, invoices, purchase invoices, returns
  const bizIds = [...new Set(rawRows.flatMap((d) => [d.businessId, d.fromBusinessId, d.toBusinessId]).filter(Boolean).map(String))];
  const locIds = [...new Set(rawRows.flatMap((d) => [d.locationId, d.toLocationId]).filter(Boolean).map(String))];
  const retIds = [...new Set(rawRows.map((d) => d.purchaseReturnId).filter(Boolean).map(String))];

  const [businesses, locations, invoices, returns] = await Promise.all([
    bizIds.length ? Business.find({ _id: { $in: bizIds } }).select('name businessPrintName gstin').lean() : [],
    locIds.length ? CompanyLocation.find({ _id: { $in: locIds } }).select('name businessId gstin').lean() : [],
    loadInterStoreSalesLinks(rawRows, StoreSalesInvoice.collection),
    !cashier && retIds.length ? StoreSalesReturn.find({ _id: { $in: retIds } }).select('returnNo netValue').lean() : [],
  ]);

  const locMap = new Map(locations.map((l) => [String(l._id), l]));
  const locationPurchaseRights = new Map();
  if (!cashier) {
    await Promise.all([...new Set(rawRows.map(dc => String(dc.toLocationId || '')).filter(Boolean))].map(async locationId => {
      const businessId = locMap.get(locationId)?.businessId
        || rawRows.find(dc => String(dc.toLocationId) === locationId)?.toBusinessId;
      if (!businessId) return;
      const denied = await screenDenial({
        session, screen: SCREENS.IS_PURCHASES, action: PERM.READ, businessId, locationId,
      });
      locationPurchaseRights.set(locationId, !denied);
    }));
  }
  const permittedRows = rawRows.filter(dc => locationPurchaseRights.get(String(dc.toLocationId)));
  const purchaseIndex = permittedRows.length
    ? await loadInterStorePurchaseLinks({ challans: permittedRows, sales: invoices, collection: PurchaseInvoice.collection })
    : null;
  const extraBizIds = [...new Set(locations.map((l) => l.businessId).filter((b) => b && !bizIds.includes(String(b))).map(String))];
  if (extraBizIds.length) {
    const extraBiz = await Business.find({ _id: { $in: extraBizIds } }).select('name businessPrintName gstin').lean();
    businesses.push(...extraBiz);
  }
  const bizMap = new Map(businesses.map((b) => [String(b._id), b]));
  const retMap = new Map(returns.map((r) => [String(r._id), r]));

  const invByDcId = new Map();
  for (const inv of invoices) {
    const references = new Set([
      inv.deliveryChallanId, ...(inv.deliveryChallanIds || []), ...(inv.items || []).map(line => line.challanId),
    ].filter(Boolean).map(String));
    for (const dId of references) {
      const k = String(dId);
      if (!invByDcId.has(k)) invByDcId.set(k, []);
      invByDcId.get(k).push(inv);
    }
  }

  const invById = new Map(invoices.map(invoice => [String(invoice._id), invoice]));
  const rows = rawRows.map((dc) => {
    const idStr = String(dc._id);
    const related = invByDcId.get(idStr) || [];
    const directLink = invById.get(String(dc.salesInvoiceId || ''));
    const candidates = directLink && !related.includes(directLink) ? [...related, directLink] : related;
    const fromLocDoc = locMap.get(String(dc.locationId || ''));
    const toLocDoc = locMap.get(String(dc.toLocationId || ''));
    const fromBizDoc = bizMap.get(String(dc.fromBusinessId || dc.businessId || fromLocDoc?.businessId || ''));
    const toBusinessId = toLocDoc?.businessId || dc.toBusinessId;
    const toBizDoc = bizMap.get(String(toBusinessId || ''));
    const linkedInvoices = salesInvoicesForChallan(dc, candidates, toBusinessId);
    const permitsPurchaseRead = locationPurchaseRights.get(String(dc.toLocationId));
    const purchases = permitsPurchaseRead && purchaseIndex && (!dc.toBusinessId || String(dc.toBusinessId) === String(toBusinessId))
      ? resolveInterStorePurchases(dc, toBusinessId, linkedInvoices, purchaseIndex)
      : [];
    const piDoc = purchases[0];
    const srcPiDoc = permitsPurchaseRead ? purchaseIndex?.byId.get(String(dc.sourcePurchaseInvoiceId || '')) : null;
    const retDoc = retMap.get(String(dc.purchaseReturnId || '')) || null;

    const receivingStatus = deriveReceivingStatus(dc);
    const invoiceStatus = deriveInvoiceStatus(dc, linkedInvoices);
    const hasSalesInvoice = linkedInvoices.some(invoice => invoice.status !== 'cancelled') && invoiceStatus !== 'cancelled';
    const isReturn = dc.dcType === 'return';
    const canAct = receivingStatus === 'pending' && dc.status !== 'cancelled' && (isReturn || hasSalesInvoice);

    return {
      _id: idStr,
      dcNo: dc.dcNo,
      dcDate: dc.dcDate,
      dcType: dc.dcType || 'transfer',
      status: dc.status,
      receivingStatus,
      invoiceStatus,
      fromBusinessName: fromBizDoc?.businessPrintName || fromBizDoc?.name || '',
      fromLocationName: fromLocDoc?.name || '',
      fromLocationId: String(dc.locationId || ''),
      toBusinessName: toBizDoc?.businessPrintName || toBizDoc?.name || '',
      toLocationName: toLocDoc?.name || dc.toLocationName || '',
      toLocationId: String(dc.toLocationId || ''),
      itemCount: Array.isArray(dc.items) ? dc.items.length : 0,
      totalQty: Number(dc.totalQty) || 0,
      ...(!cashier ? { salesInvoiceIds: linkedInvoices.map((i) => String(i._id)) } : {}),
      salesInvoiceNo: linkedInvoices.map((i) => i.invoiceNo).filter(Boolean).join(', '),
      hasSalesInvoice,
      canAct,
      warehouseReturnReceipt: Boolean(dc.unacceptedReturnInvoiceIds?.length),
      waitingMessage: (!isReturn && !hasSalesInvoice && dc.status !== 'cancelled')
        ? 'Waiting for the sending business to generate the Sales Invoice.'
        : '',
      ...(!cashier ? {
        returnDispatchMode: dc.returnDispatchMode || '',
        financialStatus: dc.financialStatus || '',
        originalDcNos: Array.isArray(dc.originalDcNos) && dc.originalDcNos.length
          ? dc.originalDcNos
          : [...new Set((dc.items || []).map((i) => i.originalDcNo).filter(Boolean))],
        totalPcs: Number(dc.totalPcs) || 0,
        totalMtr: Number(dc.totalMtr) || 0,
        remarks: dc.remarks || '',
        salesReturnId: dc.salesReturnId ? String(dc.salesReturnId) : '',
        salesReturnNo: dc.salesReturnNo || '',
        purchaseReturnId: dc.purchaseReturnId ? String(dc.purchaseReturnId) : '',
        purchaseInvoiceId: piDoc ? String(piDoc._id) : '',
        purchaseInvoiceNo: piDoc?.purchaseInvoiceNo || '',
        purchaseInvoiceStatus: piDoc?.status || '',
        purchaseInvoices: purchases.map(purchase => ({
          id: String(purchase._id), number: purchase.purchaseInvoiceNo, status: purchase.status || '',
          salesInvoiceId: String(purchase.salesInvoiceId || ''), salesInvoiceNo: purchase.salesInvoiceNo || '',
        })),
        purchaseInvoiceLinkMissing: Boolean(permitsPurchaseRead && invoiceStatus === 'invoiced' && !piDoc),
        sourcePurchaseInvoiceNo: srcPiDoc?.purchaseInvoiceNo || '',
        purchaseReturnNo: dc.purchaseReturnNo || retDoc?.returnNo || '',
        returnReason: dc.returnReason || '',
        rejectionReason: dc.rejectionReason || '',
      } : {}),
      acceptedAt: dc.acceptedAt || null,
      acceptedBy: dc.acceptedBy || '',
      rejectedAt: dc.rejectedAt || null,
      rejectedBy: dc.rejectedBy || '',
    };
  });

  // Return available sender locations for filter dropdown
  return json({
    rows,
    total,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
  });
}

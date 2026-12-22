import { isValidObjectId, Types } from 'mongoose';
import dbConnect from '@/lib/db';
import StockAdjustment from '@/models/StockAdjustment';
import SalesPerson from '@/models/SalesPerson';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { requireSession } from '@/lib/session';
import { resolveRefLabels } from '@/lib/refLabels';
import { escapeRegex } from '@/lib/validate';
import { handler } from '@/lib/apiError';
import { withTransaction } from '@/lib/inventory';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { sortedPage } from '@/lib/listSort';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { nextSeriesNumber } from '@/lib/docnumber';
import {
  APPROVAL_STATUS,
  CORRECTION_STATUS,
  STOCK_CORRECTION_MTR_THRESHOLD,
  evaluateCorrectionLines,
  normalizeCorrectionStatus,
} from '@/lib/stockCorrection';
import {
  StockCorrectionError,
  applyStockCorrectionLines,
  barcodeImageOf,
  currentStockOf,
  findScopedBarcode,
} from '@/lib/stockCorrectionApply';

const STOCK_CORRECTION = { screen: SCREENS.STOCK_ADJUSTMENT, label: 'stock corrections' };
const json = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'private, no-store' } });
const PER_PAGE = 10;
const toId = (v) => (v && isValidObjectId(String(v)) ? new Types.ObjectId(String(v)) : null);

/**
 * Enrich legacy or new correction items with `barcodeNo` and resolved R2
 * `imageUrl` from `BarcodeLabel` so barcodes/images are never blank.
 */
async function enrichRowsWithBarcodes(rows) {
  const allBarcodes = new Set();
  for (const r of rows) {
    for (const it of Array.isArray(r.items) ? r.items : []) {
      const code = String(it?.barcodeNo || it?.barcode || it?.['Barcode No'] || '').trim();
      if (code && !it?.imageUrl) allBarcodes.add(code);
    }
  }
  const imgByCode = new Map();
  if (allBarcodes.size) {
    const labels = await BarcodeLabel.find({ barcodeNo: { $in: [...allBarcodes] } })
      .select('barcodeNo imageUrl image')
      .lean();
    for (const l of labels) {
      const img = barcodeImageOf(l);
      if (img && !imgByCode.has(String(l.barcodeNo))) imgByCode.set(String(l.barcodeNo), img);
    }
  }
  return rows.map((r) => {
    const items = (Array.isArray(r.items) ? r.items : []).map((it) => {
      const barcodeNo = String(it?.barcodeNo || it?.barcode || it?.['Barcode No'] || '').trim();
      const imageUrl = String(it?.imageUrl || it?.image || '').trim() || imgByCode.get(barcodeNo) || '';
      return { ...it, barcodeNo, imageUrl };
    });
    return {
      ...r,
      _id: String(r._id),
      status: normalizeCorrectionStatus(r),
      approvalStatus: r.approvalStatus || APPROVAL_STATUS.NOT_REQUIRED,
      items,
    };
  });
}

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
    ...STOCK_CORRECTION,
    action: PERM.READ,
    businessId: scope.businessId || sp.get('business'),
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const page = Math.max(1, Number(sp.get('page') || 1));
  const perPage = Math.min(500, Number(sp.get('perPage') || PER_PAGE));
  const search = (sp.get('search') || '').trim();

  const filter = {};
  if (scope.businessFilter) filter.businessId = scope.businessFilter;
  if (scope.locationFilter) filter.locationId = scope.locationFilter;
  const y = sp.get('finYear');
  if (y) filter.finYear = y;

  const statusFilter = (sp.get('status') || '').trim();
  if (statusFilter === CORRECTION_STATUS.COMPLETED) {
    filter.$and = [...(filter.$and || []), {
      $or: [{ status: CORRECTION_STATUS.COMPLETED }, { status: { $exists: false } }, { status: '' }, { status: null }],
    }];
  } else if (statusFilter) {
    filter.status = statusFilter;
  }

  const direction = (sp.get('direction') || '').trim();
  if (direction === 'Addition') filter.type = /add/i;
  else if (direction === 'Subtraction') filter.type = /sub|issue/i;
  else if (direction === 'Mixed') filter.type = 'Mixed';

  const spId = sp.get('salesPersonId');
  if (spId && isValidObjectId(spId)) filter.salesPersonId = toId(spId);

  const barcode = (sp.get('barcode') || '').trim();
  if (barcode) {
    filter['items.barcodeNo'] = { $regex: escapeRegex(barcode), $options: 'i' };
  }

  const createdBy = (sp.get('createdBy') || '').trim();
  if (createdBy) filter.createdBy = { $regex: escapeRegex(createdBy), $options: 'i' };
  const acceptedBy = (sp.get('acceptedBy') || '').trim();
  if (acceptedBy) filter.acceptedBy = { $regex: escapeRegex(acceptedBy), $options: 'i' };
  const rejectedBy = (sp.get('rejectedBy') || '').trim();
  if (rejectedBy) filter.rejectedBy = { $regex: escapeRegex(rejectedBy), $options: 'i' };

  const startDate = sp.get('startDate');
  const endDate = sp.get('endDate');
  if (startDate || endDate) {
    const range = {};
    if (startDate) range.$gte = new Date(`${startDate}T00:00:00.000+05:30`);
    if (endDate) range.$lte = new Date(`${endDate}T23:59:59.999+05:30`);
    filter.createdAt = range;
  }

  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    filter.$and = [...(filter.$and || []), {
      $or: [
        { adjustmentNo: rx },
        { remarks: rx },
        { adjustmentReason: rx },
        { salesPersonName: rx },
        { createdBy: rx },
        { 'items.barcodeNo': rx },
        { 'items.itemCode': rx },
      ],
    }];
  }

  const summaryScope = {};
  if (scope.businessFilter) summaryScope.businessId = scope.businessFilter;
  if (scope.locationFilter) summaryScope.locationId = scope.locationFilter;
  if (y) summaryScope.finYear = y;

  const [total, rawRows, summaryAgg] = await Promise.all([
    StockAdjustment.countDocuments(filter),
    sortedPage(StockAdjustment, filter, sp, {
      page,
      perPage,
      keys: ['adjustmentNo', 'type', 'createdAt', 'adjustmentReason', 'createdBy', 'status', 'salesPersonName'],
    }).then((s) => s ?? StockAdjustment.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean()),
    StockAdjustment.aggregate([
      { $match: summaryScope },
      {
        $group: {
          _id: null,
          totalCorrections: { $sum: 1 },
          completedCorrections: {
            $sum: {
              $cond: [
                { $in: [{ $ifNull: ['$status', 'Completed'] }, ['Completed', '']] },
                1, 0,
              ],
            },
          },
          pendingApprovals: {
            $sum: { $cond: [{ $eq: ['$status', 'Pending Approval'] }, 1, 0] },
          },
          rejectedCorrections: {
            $sum: { $cond: [{ $eq: ['$status', 'Rejected'] }, 1, 0] },
          },
          addedMtr: {
            $sum: {
              $cond: [{ $in: [{ $ifNull: ['$status', 'Completed'] }, ['Completed', '']] }, { $ifNull: ['$totalAddedMtr', 0] }, 0],
            },
          },
          reducedMtr: {
            $sum: {
              $cond: [{ $in: [{ $ifNull: ['$status', 'Completed'] }, ['Completed', '']] }, { $ifNull: ['$totalReducedMtr', 0] }, 0],
            },
          },
          addedPc: {
            $sum: {
              $cond: [{ $in: [{ $ifNull: ['$status', 'Completed'] }, ['Completed', '']] }, { $ifNull: ['$totalAddedPc', 0] }, 0],
            },
          },
          reducedPc: {
            $sum: {
              $cond: [{ $in: [{ $ifNull: ['$status', 'Completed'] }, ['Completed', '']] }, { $ifNull: ['$totalReducedPc', 0] }, 0],
            },
          },
        },
      },
    ]),
  ]);

  const enriched = await enrichRowsWithBarcodes(rawRows);
  const s = summaryAgg[0] || {};
  const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

  return json({
    rows: enriched,
    labels: await resolveRefLabels(rawRows),
    summary: {
      totalCorrections: s.totalCorrections || 0,
      completedCorrections: s.completedCorrections || 0,
      pendingApprovals: s.pendingApprovals || 0,
      rejectedCorrections: s.rejectedCorrections || 0,
      addedMtr: r2(s.addedMtr),
      reducedMtr: r2(s.reducedMtr),
      addedPc: r2(s.addedPc),
      reducedPc: r2(s.reducedPc),
    },
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    perPage,
  });
}

export const POST = handler(async (req) => {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json();
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location,
  });
  if (!scope.ok) return scopeErrorResponse(scope);
  if (!scope.businessId || !scope.locationId) {
    return json({ error: 'Please select a business and authorized location in the top bar.', code: 'LOCATION_REQUIRED' }, 422);
  }

  const denied = await screenDenial({
    session,
    ...STOCK_CORRECTION,
    action: PERM.CREATE,
    businessId: scope.businessId,
    locationId: scope.locationId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const data = body.data || {};
  const reason = String(data.adjustmentReason || data.reason || '').trim();
  if (!reason) return json({ error: 'Correction Reason is required.' }, 422);

  const salesPersonId = String(data.salesPersonId || '').trim();
  if (!salesPersonId || !isValidObjectId(salesPersonId)) {
    return json({ error: 'Please select a Salesperson.' }, 422);
  }
  const spDoc = await SalesPerson.findById(salesPersonId).select('name firstName lastName').lean();
  if (!spDoc) return json({ error: 'Selected Salesperson was not found.' }, 422);
  const salesPersonName = String(
    spDoc.name || [spDoc.firstName, spDoc.lastName].filter(Boolean).join(' ') || ''
  ).trim();

  const rawItems = Array.isArray(data.items) ? data.items : [];
  if (!rawItems.length) {
    return json({ error: 'Add at least one barcode item for stock correction.' }, 422);
  }

  // Re-fetch authoritative current stock, barcodeNo, UOM, and imageUrl on the server
  const serverLines = [];
  try {
    for (const raw of rawItems) {
      const unit = await findScopedBarcode({
        barcodeId: raw.barcodeId,
        barcodeNo: raw.barcodeNo || raw.barcode,
        businessId: scope.businessId,
        locationId: scope.locationId,
        stockPointId: raw.stockPointId || data.stockPointId,
      });
      serverLines.push({
        ...raw,
        barcodeId: String(unit._id),
        barcodeNo: String(unit.barcodeNo || raw.barcodeNo || ''),
        itemId: unit.itemId ? String(unit.itemId) : '',
        itemCode: String(unit.itemCode || raw.itemCode || ''),
        itemName: String(unit.itemName || raw.itemName || ''),
        printDescription: String(unit.printDescription || unit.supplierDescription || unit.itemName || raw.printDescription || ''),
        imageUrl: barcodeImageOf(unit),
        hsn: String(unit.hsn || raw.hsn || ''),
        gst: Number(unit.gst || raw.gst || 0) || 0,
        uom: String(unit.uom || raw.uom || ''),
        stockPointId: String(raw.stockPointId || data.stockPointId || unit.stockPointId || ''),
        originalStock: currentStockOf(unit),
        physicalStock: raw.physicalStock ?? raw.correctedStock,
        rate: Number(unit.rsp || unit.offerPrice || unit.retailPrice || raw.rate || 0) || 0,
        purRate: Number(unit.purRate || unit.purchaseRate || raw.purRate || 0) || 0,
      });
    }
  } catch (err) {
    if (err instanceof StockCorrectionError) {
      return json({ error: err.message, code: err.code }, err.status || 422);
    }
    throw err;
  }

  const evaluated = evaluateCorrectionLines(serverLines);
  if (!evaluated.ok) {
    return json({ error: evaluated.errors[0], errors: evaluated.errors }, 422);
  }
  if (!evaluated.hasAnyDiff) {
    return json({ error: 'No stock difference detected. Zero-difference corrections are not saved.' }, 422);
  }

  const finYear = String(body.finYear || data.finYear || '').trim();
  const shortFy = finYear ? finYear.replace(/^(\d{2})(\d{2})-(\d{2})(\d{2})$/, '$2-$4') : '26-27';
  const adjustmentNo = await nextSeriesNumber(StockAdjustment, 'adjustmentNo', `SC/${shortFy}/`, {
    scope: { businessId: scope.businessId, locationId: scope.locationId, finYear },
    pad: 4,
  });

  const now = new Date();
  const creatorName = session.name || session.email || '';
  const needsApproval = evaluated.approvalRequired;

  const doc = {
    businessId: toId(scope.businessId),
    locationId: toId(scope.locationId),
    finYear,
    adjustmentNo,
    adjustmentDate: data.adjustmentDate ? new Date(data.adjustmentDate) : now,
    adjustmentReason: reason,
    stockPointId: data.stockPointId && isValidObjectId(data.stockPointId) ? toId(data.stockPointId) : null,
    remarks: String(data.remarks || '').trim(),
    salesPersonId: toId(salesPersonId),
    salesPersonName,
    createdBy: creatorName,
    createdByUserId: String(session.id || ''),
    type: evaluated.correctionDirection,
    items: evaluated.lines,
    status: needsApproval ? CORRECTION_STATUS.PENDING_APPROVAL : CORRECTION_STATUS.COMPLETED,
    approvalStatus: needsApproval ? APPROVAL_STATUS.PENDING : APPROVAL_STATUS.NOT_REQUIRED,
    approvalRequired: needsApproval,
    approvalThreshold: STOCK_CORRECTION_MTR_THRESHOLD,
    totalAddedMtr: evaluated.totals.addedMtr,
    totalReducedMtr: evaluated.totals.reducedMtr,
    combinedAbsMtr: evaluated.totals.combinedAbsMtr,
    totalAddedPc: evaluated.totals.addedPc,
    totalReducedPc: evaluated.totals.reducedPc,
    auditLog: [{
      action: needsApproval ? 'SUBMITTED_FOR_APPROVAL' : 'COMPLETED_DIRECT',
      by: creatorName,
      userId: String(session.id || ''),
      at: now,
      previousStatus: 'Draft',
      updatedStatus: needsApproval ? CORRECTION_STATUS.PENDING_APPROVAL : CORRECTION_STATUS.COMPLETED,
      note: needsApproval
        ? `Combined MTR correction ${evaluated.totals.combinedAbsMtr.toFixed(2)} exceeds ${STOCK_CORRECTION_MTR_THRESHOLD.toFixed(2)} MTR threshold.`
        : 'Applied directly within threshold.',
    }],
  };

  try {
    const created = await withTransaction(async (dbSession) => {
      const [adjustment] = await StockAdjustment.create(
        [doc],
        dbSession ? { session: dbSession } : {}
      );

      if (!needsApproval) {
        const { appliedLines } = await applyStockCorrectionLines({
          lines: evaluated.lines,
          adjustmentDoc: adjustment,
          businessId: scope.businessId,
          locationId: scope.locationId,
          finYear,
          reason,
          user: session,
          verifyOriginal: false,
          session: dbSession,
        });
        await StockAdjustment.updateOne(
          { _id: adjustment._id },
          { $set: { items: appliedLines } },
          dbSession ? { session: dbSession } : {}
        );
      }

      return adjustment;
    });

    return json({
      ok: true,
      id: String(created._id),
      adjustmentNo: created.adjustmentNo,
      status: created.status,
      approvalStatus: created.approvalStatus,
      approvalRequired: needsApproval,
    });
  } catch (err) {
    if (err instanceof StockCorrectionError) {
      return json({ error: err.message, code: err.code, details: err.details }, err.status || 409);
    }
    throw err;
  }
});

import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import StockAdjustment from '@/models/StockAdjustment';
import { requireSession } from '@/lib/session';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { withTransaction } from '@/lib/inventory';
import {
  APPROVAL_STATUS,
  CORRECTION_STATUS,
  isApproverRole,
  isSameUser,
} from '@/lib/stockCorrection';
import { StockCorrectionError, applyStockCorrectionLines } from '@/lib/stockCorrectionApply';

const json = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'private, no-store' } });

export async function POST(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  if (!isApproverRole(session.role)) {
    return json({ error: 'Only authorized Admin or Super Admin users can accept stock corrections.', code: 'FORBIDDEN' }, 403);
  }

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Invalid Stock Correction ID.' }, 404);

  const body = await req.json().catch(() => ({}));
  const remarks = String(body.remarks || '').trim();
  await dbConnect();

  const existing = await StockAdjustment.findById(id).lean();
  if (!existing) return json({ error: 'Stock Correction not found.' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, existing);
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session,
    screen: SCREENS.STOCK_ADJUSTMENT,
    action: PERM.UPDATE,
    businessId: existing.businessId,
    locationId: existing.locationId,
    label: 'stock corrections',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (existing.status !== CORRECTION_STATUS.PENDING_APPROVAL) {
    return json({ error: `Cannot accept a correction with status "${existing.status}".` }, 409);
  }

  if (isSameUser(existing.createdByUserId, session.id)) {
    return json({ error: 'You cannot accept your own approval-required stock correction.', code: 'SELF_APPROVAL_BLOCKED' }, 403);
  }

  const now = new Date();
  const actorName = session.name || session.email || '';

  try {
    const result = await withTransaction(async (dbSession) => {
      // Optimistic concurrency guard: only transition if STILL Pending Approval
      const claimed = await StockAdjustment.findOneAndUpdate(
        { _id: existing._id, status: CORRECTION_STATUS.PENDING_APPROVAL },
        {
          $set: {
            status: CORRECTION_STATUS.COMPLETED,
            approvalStatus: APPROVAL_STATUS.ACCEPTED,
            acceptedBy: actorName,
            acceptedUserId: String(session.id || ''),
            acceptedAt: now,
            acceptanceRemarks: remarks,
          },
          $push: {
            auditLog: {
              action: 'ACCEPTED',
              by: actorName,
              userId: String(session.id || ''),
              at: now,
              previousStatus: CORRECTION_STATUS.PENDING_APPROVAL,
              updatedStatus: CORRECTION_STATUS.COMPLETED,
              note: remarks || 'Accepted and applied to inventory.',
            },
          },
        },
        { new: true, ...(dbSession ? { session: dbSession } : {}) }
      );

      if (!claimed) {
        throw new StockCorrectionError('This Stock Correction has already been processed by another user.', 409, 'ALREADY_PROCESSED');
      }

      const { appliedLines, movementCount } = await applyStockCorrectionLines({
        lines: existing.items || [],
        adjustmentDoc: claimed,
        businessId: existing.businessId,
        locationId: existing.locationId,
        finYear: existing.finYear,
        reason: existing.adjustmentReason || '',
        user: session,
        verifyOriginal: true,
        session: dbSession,
      });

      await StockAdjustment.updateOne(
        { _id: claimed._id },
        { $set: { items: appliedLines } },
        dbSession ? { session: dbSession } : {}
      );

      return { correction: claimed, movementCount };
    });

    return json({
      ok: true,
      id: String(result.correction._id),
      adjustmentNo: result.correction.adjustmentNo,
      status: CORRECTION_STATUS.COMPLETED,
      approvalStatus: APPROVAL_STATUS.ACCEPTED,
      movementCount: result.movementCount,
    });
  } catch (err) {
    if (err instanceof StockCorrectionError) {
      return json({ error: err.message, code: err.code, details: err.details }, err.status || 409);
    }
    throw err;
  }
}

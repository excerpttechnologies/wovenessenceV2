import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import StockAdjustment from '@/models/StockAdjustment';
import { requireSession } from '@/lib/session';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import {
  APPROVAL_STATUS,
  CORRECTION_STATUS,
  isApproverRole,
  isSameUser,
} from '@/lib/stockCorrection';

const json = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'private, no-store' } });

export async function POST(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  if (!isApproverRole(session.role)) {
    return json({ error: 'Only authorized Admin or Super Admin users can reject stock corrections.', code: 'FORBIDDEN' }, 403);
  }

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Invalid Stock Correction ID.' }, 404);

  const body = await req.json().catch(() => ({}));
  const reason = String(body.reason || body.rejectionReason || '').trim();
  if (!reason) {
    return json({ error: 'Rejection reason is required.', code: 'MISSING_REASON' }, 422);
  }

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
    return json({ error: `Cannot reject a correction with status "${existing.status}".` }, 409);
  }

  if (isSameUser(existing.createdByUserId, session.id)) {
    return json({ error: 'You cannot reject your own approval-required stock correction.', code: 'SELF_APPROVAL_BLOCKED' }, 403);
  }

  const now = new Date();
  const actorName = session.name || session.email || '';

  const updated = await StockAdjustment.findOneAndUpdate(
    { _id: existing._id, status: CORRECTION_STATUS.PENDING_APPROVAL },
    {
      $set: {
        status: CORRECTION_STATUS.REJECTED,
        approvalStatus: APPROVAL_STATUS.REJECTED,
        rejectedBy: actorName,
        rejectedUserId: String(session.id || ''),
        rejectedAt: now,
        rejectionReason: reason,
      },
      $push: {
        auditLog: {
          action: 'REJECTED',
          by: actorName,
          userId: String(session.id || ''),
          at: now,
          previousStatus: CORRECTION_STATUS.PENDING_APPROVAL,
          updatedStatus: CORRECTION_STATUS.REJECTED,
          note: reason,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    return json({ error: 'This Stock Correction has already been processed by another user.' }, 409);
  }

  return json({
    ok: true,
    id: String(updated._id),
    adjustmentNo: updated.adjustmentNo,
    status: CORRECTION_STATUS.REJECTED,
    approvalStatus: APPROVAL_STATUS.REJECTED,
    rejectionReason: reason,
  });
}

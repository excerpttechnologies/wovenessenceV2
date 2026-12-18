import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { withTransaction } from '@/lib/inventory';
import { rejectInterStoreChallan, InterStoreWorkflowError } from '@/lib/interStoreWorkflow';

const json = (d, s = 200) => Response.json(d, { status: s });

export async function POST(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ error: 'Invalid Delivery Challan ID.' }, 404);

  const body = await req.json().catch(() => ({}));
  await dbConnect();

  const scope = await resolveAuthorizedScope(session, {
    businessId: body.business,
    locationId: body.location,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session,
    screen: SCREENS.IS_DELIVERY_CHALLAN_RECEIVED,
    action: PERM.REJECT,
    businessId: scope.businessId || body.business,
    label: 'inter store delivery challan received',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (!scope.locationId) {
    return json({ error: 'Select the receiving location in the top bar first.' }, 422);
  }

  try {
    const result = await withTransaction((dbSession) => rejectInterStoreChallan({
      challanId: id,
      locationId: scope.locationId,
      reason: body.reason,
      user: session,
      session: dbSession,
    }));

    return json({
      ok: true,
      challan: {
        _id: String(result.challan._id),
        dcNo: result.challan.dcNo,
        receivingStatus: result.challan.receivingStatus,
        rejectionReason: result.challan.rejectionReason,
        rejectedAt: result.challan.rejectedAt,
        rejectedBy: result.challan.rejectedBy,
      },
    });
  } catch (err) {
    if (err instanceof InterStoreWorkflowError || err.status) {
      return json({ error: err.message, code: err.code || 'WORKFLOW_ERROR' }, err.status || 409);
    }
    throw err;
  }
}

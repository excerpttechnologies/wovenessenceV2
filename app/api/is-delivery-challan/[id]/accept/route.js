import { isCashierRole } from '@/lib/roles';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { withTransaction } from '@/lib/inventory';
import { acceptInterStoreChallan, InterStoreWorkflowError } from '@/lib/interStoreWorkflow';

const json = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'private, no-store' } });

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
    requireLocation: true,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const denied = await screenDenial({
    session,
    screen: SCREENS.IS_DELIVERY_CHALLAN_RECEIVED,
    action: PERM.ACCEPT,
    businessId: scope.businessId || body.business,
    locationId: scope.locationId,
    label: 'inter store delivery challan received',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  if (!scope.locationId) {
    return json({ error: 'Select the receiving location in the top bar first.' }, 422);
  }

  try {
    const result = await withTransaction((dbSession) => {
      if (!dbSession && isCashierRole(session.role)) {
        throw new InterStoreWorkflowError('Stock receiving is temporarily unavailable.', 503, 'TRANSACTION_REQUIRED');
      }
      return acceptInterStoreChallan({
        challanId: id,
        businessId: scope.businessId,
        locationId: scope.locationId,
        user: session,
        session: dbSession,
      });
    });

    if (isCashierRole(session.role)) return json({
      ok: true,
      alreadyAccepted: Boolean(result.alreadyAccepted),
      challan: { dcNo: result.challan.dcNo, receivingStatus: result.challan.receivingStatus },
    });
    return json({
      ok: true,
      alreadyAccepted: Boolean(result.alreadyAccepted),
      awaitingAllChallans: Boolean(result.awaitingAllChallans),
      pendingSiblingDcs: result.pendingSiblingDcs || [],
      challan: {
        _id: String(result.challan._id),
        dcNo: result.challan.dcNo,
        receivingStatus: result.challan.receivingStatus,
        purchaseInvoiceId: result.challan.purchaseInvoiceId ? String(result.challan.purchaseInvoiceId) : null,
        purchaseReturnId: result.challan.purchaseReturnId ? String(result.challan.purchaseReturnId) : null,
      },
      purchaseInvoice: result.purchaseInvoice ? {
        _id: String(result.purchaseInvoice._id),
        purchaseInvoiceNo: result.purchaseInvoice.purchaseInvoiceNo,
      } : null,
      purchaseReturn: result.purchaseReturn ? {
        _id: String(result.purchaseReturn._id),
        returnNo: result.purchaseReturn.returnNo,
      } : null,
    });
  } catch (err) {
    if (err instanceof InterStoreWorkflowError || err.status) {
      if (isCashierRole(session.role) && (!err.code || err.code === 'WORKFLOW_CONFLICT' || err.status >= 500)) {
        return json({ error: 'The Delivery Challan could not be processed. Refresh the list and check its status.' }, err.status || 409);
      }
      return json({ error: err.message, code: err.code || 'WORKFLOW_ERROR' }, err.status || 409);
    }
    throw err;
  }
}

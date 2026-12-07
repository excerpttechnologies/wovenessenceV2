import { handler, json } from '@/lib/apiError';
import { requirePermission, PERMISSIONS } from '@/lib/rbac';
import { getSessionLocationAccess } from '@/lib/locationAccess';
import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { MASTER_DATA_SCOPES } from '@/models/MasterDataScope';
import {
  applyScopeChange, previewScopeChange, scopeOverview,
} from '@/lib/masterDataScope';

/* /api/master-data-scope - the Universal / Location Based setting for each
   master data module, per business.

     GET  ?business=<id>            every module, its scope and its counts
     GET  ?business=<id>&module=<key>
                                    what a scope change would affect
     POST { business, module, scope, strategy?, locationId? }
                                    save the setting and run the migration

   ONLY AN ADMINISTRATOR MAY CHANGE THIS. A branch user must not be able to
   decide that the warehouse's customers are now shared with every branch, so
   the same ADMIN_ALL gate that protects the role matrix protects this. Reading
   needs it too: the counts describe other branches' data.

   The business is always taken from the query/body and validated as an
   ObjectId - never defaulted - because a missing scope here would read every
   tenant's configuration.

   `strategy` is REQUIRED when converting to location based and only then:
   keep-universal leaves existing records shared, assign moves the unassigned
   ones to one chosen location. Without it the change is refused rather than
   guessing, which is what keeps a conversion from silently hiding a master. */

const requireAdmin = () => requirePermission(PERMISSIONS.ADMIN_ALL);

export const GET = handler(async (req) => {
  await requireAdmin();
  const sp = new URL(req.url).searchParams;
  const business = String(sp.get('business') || '');

  if (!isValidObjectId(business)) {
    return json({ errors: { business: 'Choose a business in the top bar first.' } }, 422);
  }

  await dbConnect();

  const moduleKey = String(sp.get('module') || '').trim();
  if (moduleKey) {
    const preview = await previewScopeChange({ businessId: business, moduleKey });
    if (preview.error) return json({ error: preview.error }, 422);
    return json({ preview });
  }

  const overview = await scopeOverview(business);
  return json({ ...overview, scopes: MASTER_DATA_SCOPES });
});

export const POST = handler(async (req) => {
  const session = await requireAdmin();
  const body = await req.json().catch(() => ({}));
  await dbConnect();

  const business = String(body.business || '');
  const moduleKey = String(body.module || '').trim();
  const scope = String(body.scope || '').trim();

  if (!isValidObjectId(business)) {
    return json({ errors: { business: 'Choose a business in the top bar first.' } }, 422);
  }
  if (!moduleKey) return json({ errors: { module: 'Choose a master data module.' } }, 422);
  if (!MASTER_DATA_SCOPES.includes(scope)) {
    return json({ errors: { scope: 'Choose Universal or Location Based.' } }, 422);
  }

  /* This endpoint is deliberately NOT scoped to the administrator's own
     locations: an administrator configuring a business-wide master may assign
     to any of that business's locations. The business itself is still checked
     here, so a restricted account cannot configure somebody else's tenant. */
  const access = await getSessionLocationAccess(session);
  if (access.isRestricted && !access.allowedBusinessIdSet.has(business)) {
    return json({ error: 'Your account is not authorized to access this company.', code: 'FORBIDDEN_BUSINESS' }, 403);
  }

  const result = await applyScopeChange({
    businessId: business,
    moduleKey,
    targetScope: scope,
    strategy: body.strategy,
    locationId: body.locationId,
    updatedBy: session?.name || session?.email || '',
  });

  if (result.error) return json({ error: result.error }, 422);
  return json(result);
});

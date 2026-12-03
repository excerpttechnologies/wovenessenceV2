import mongoose, { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import { syncEcommerceImagesBatch } from '@/lib/ecommerceImageSync';

const json = (data, status = 200) => Response.json(data, { status });

/**
 * POST /api/v1/admin/ecommerce-product/sync-images
 * Runs safe batched image synchronization from ERP barcode/item/upload sources
 * into ecommerceproduct, logging updated/unchanged/valid/broken/missing counts
 * and returning failedIds so failed records can be retried cleanly.
 */
export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const body = await req.json().catch(() => ({}));
  const business = String(body.business || '').trim();
  if (business && !isValidObjectId(business)) {
    return json({ error: 'Invalid business ID.' }, 422);
  }

  const scope = await resolveAuthorizedScope(session, {
    businessId: business || undefined,
  });
  if (!scope.ok) return scopeErrorResponse(scope);

  const targetBusiness = scope.businessId || business;
  const denied = await screenDenial({
    session,
    screen: SCREENS.ECOM_PRODUCTS,
    action: PERM.UPDATE,
    businessId: targetBusiness,
    label: 'Ecommerce product image sync',
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  await dbConnect();
  const result = await syncEcommerceImagesBatch({
    database: mongoose.connection.db,
    businessId: targetBusiness || undefined,
    batchSize: body.batchSize,
    cursorId: body.cursorId,
    failedIds: Array.isArray(body.failedIds) ? body.failedIds : [],
    onlyMissingOrOutdated: body.onlyMissingOrOutdated !== false,
    revalidate: true,
  });

  return json(result);
}

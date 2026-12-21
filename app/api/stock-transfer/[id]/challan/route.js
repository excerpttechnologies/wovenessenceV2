import { handler, json } from '@/lib/apiError';
import { requirePermission } from '@/lib/rbac';
import { loadStockTransferChallan } from '@/lib/stockTransferPacketPrintData';

export const GET = handler(async (_req, { params }) => {
  const session = await requirePermission(null);
  const { id } = await params;
  const doc = await loadStockTransferChallan(id, session);
  if (!doc) return json({ error: 'Stock transfer not found. Check the transfer link and try again.' }, 404);
  return Response.json({ doc }, { headers: { 'Cache-Control': 'private, no-store' } });
});

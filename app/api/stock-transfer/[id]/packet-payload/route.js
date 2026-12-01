import { handler, json } from '@/lib/apiError';
import { requirePermission } from '@/lib/rbac';
import { loadPrintableStockTransfer } from '@/lib/stockTransferPacketPrintData';

/* The selected Stock Transfer's packet data, in one call. The id comes from
   the row's Print action - there is deliberately no "latest transfer" path. */

export const GET = handler(async (_req, { params }) => {
  const session = await requirePermission(null);
  const { id } = await params;
  const payload = await loadPrintableStockTransfer(id, session);
  if (!payload) return json({ error: 'Transfer not found.' }, 404);
  return json(payload);
});

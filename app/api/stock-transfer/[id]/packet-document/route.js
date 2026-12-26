import { handler, json } from '@/lib/apiError';
import { requirePermission } from '@/lib/rbac';
import { loadPrintableStockTransfer } from '@/lib/stockTransferPacketPrintData';
import { buildStockTransferPacketPrintHtml } from '@/lib/stockTransferPacketPrintLayout';

/* Standalone A4 HTML document for the selected transfer. Opens in a tab for
   browser Print / Save as PDF. The download route builds its PDF from the
   very same HTML, so preview, print and file cannot drift apart. */

export const GET = handler(async (req, { params }) => {
  const session = await requirePermission(null);
  const { id } = await params;
  const orientation = new URL(req.url).searchParams.get('orientation') === 'landscape' ? 'landscape' : 'portrait';
  const payload = await loadPrintableStockTransfer(id, session);
  if (!payload) return json({ error: 'Transfer not found.' }, 404);

  const html = buildStockTransferPacketPrintHtml(payload, {
    title: `Stock Transfer Packet ${payload.packetNo}`,
    orientation,
  });
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
});

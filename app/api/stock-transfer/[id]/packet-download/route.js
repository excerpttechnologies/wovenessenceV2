import { handler, json } from '@/lib/apiError';
import { requirePermission } from '@/lib/rbac';
import { loadPrintableStockTransfer } from '@/lib/stockTransferPacketPrintData';
import { buildStockTransferPacketPrintHtml } from '@/lib/stockTransferPacketPrintLayout';

/* /api/stock-transfer/<id>/packet-download
   Server-side PDF of one selected stock transfer, generated from the same
   HTML used by the on-screen preview and the print route. */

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
  const filename = `Stock_Transfer_Packet_${String(payload.packetNo).replace(/[^\w.-]+/g, '_')}.pdf`;

  const { default: html2pdf } = await import('html2pdf.js');
  const pdfBuffer = await html2pdf()
    .set({
      margin: 0,
      filename,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format: 'a4', orientation },
    })
    .from(html)
    .toPdf()
    .get('pdfarraybuffer');

  return new Response(pdfBuffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
});

'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import { STOCK_TRANSFER_PACKET_PRINT_CSS, renderStockTransferPacketPrintBody } from '@/lib/stockTransferPacketPrintLayout';

/* Print preview for one Stock Transfer Packet.

   The id is the row id from /admin/transaction/stocktransfers/transfer. Every
   surface (this preview, the standalone print route and the PDF download)
   renders the same body from lib/stockTransferPacketPrintLayout.js.

   The document is portalled to <body>: app/globals.css hides the admin shell
   in print, and body.printing-stp keeps this wrapper visible. */

const PAGE_CSS = `
  .stp-print-page { min-height: 100vh; background: #eceff1; padding: 16px 12px 36px; }
  .stp-print-page .stp-doc-paper {
    width: 100%; max-width: 210mm; margin: 0 auto; background: #fff;
    box-shadow: 0 0 0 1px #d0d0d0;
  }
  @media print {
    .stp-print-page { background: #fff !important; padding: 0 !important; min-height: 0 !important; }
    .stp-print-page .stp-doc-paper { box-shadow: none !important; max-width: none !important; }
  }
`;

export default function StockTransferPacketPrintView({ id }) {
  const router = useRouter();
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    document.body.classList.add('printing-stp');
    return () => document.body.classList.remove('printing-stp');
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    fetch('/api/stock-transfer/' + encodeURIComponent(id) + '/packet-payload', { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || 'Could not load this transfer.');
        return body;
      })
      .then((body) => { if (!cancelled) setPayload(body); })
      .catch((err) => { if (!cancelled) setError(err.message || 'Could not load this transfer.'); });
    return () => { cancelled = true; };
  }, [id]);

  const back = '/admin/transaction/stocktransfers/transfer';

  if (!mounted) return null;

  return createPortal(
    <div className="stp-print-page fixed inset-0 z-[60] overflow-auto">
      <style>{STOCK_TRANSFER_PACKET_PRINT_CSS + PAGE_CSS}</style>

      <div className="no-print mx-auto mb-3 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-1">
        <button type="button" className="btn" onClick={() => router.push(back)}>
          <Icon name="back" size={14} /> Back
        </button>
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={() => window.print()}>Print</button>
          <button
            type="button"
            className="btn"
            onClick={() => window.open('/api/stock-transfer/' + encodeURIComponent(id) + '/packet-download', '_blank')}
          >
            Download PDF
          </button>
          <button type="button" className="btn" onClick={() => window.open('/api/stock-transfer/' + encodeURIComponent(id) + '/packet-document', '_blank')}>
            Open standalone
          </button>
          <button
            type="button"
            className="btn border-danger bg-danger text-white hover:border-[#9f1d17] hover:bg-[#9f1d17]"
            title="Close"
            aria-label="Close"
            onClick={() => router.push(back)}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      </div>

      {error && (
        <div className="no-print mx-auto max-w-[210mm] rounded border border-red-300 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {!error && !payload && (
        <div className="no-print mx-auto max-w-[210mm] rounded bg-white p-8 text-center text-sm text-slate-500">
         Loading packet...
        </div>
      )}

      {payload && (
        <div
          className="stp-doc-paper"
          dangerouslySetInnerHTML={{ __html: renderStockTransferPacketPrintBody(payload) }}
        />
      )}
    </div>,
    document.body
  );
}

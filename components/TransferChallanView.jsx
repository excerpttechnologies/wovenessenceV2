'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import Icon from './Icon';
import StockTransferChallanSheet from './StockTransferChallanSheet';
import PrintOrientationControl, { usePrintOrientation } from './PrintOrientationControl';

/* Delivery Challan for a stock transfer.

   The printed document is StockTransferChallanSheet, which reuses the
   Interstore Delivery Challan theme (StoreChallanPrintSheet.module.css).
   Screen preview, browser print and PDF download all render that same sheet,
   and the body-level portal is the only copy that reaches paper so the
   application shell, buttons and headers never print. */

const transferPath = '/admin/transaction/stocktransfers/transfer';

export default function TransferChallanView({ id }) {
  const router = useRouter();
  const [result, setResult] = useState(null);
  const [mounted, setMounted] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [orientation, setOrientation] = usePrintOrientation();
  const previewRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!/^[a-f0-9]{24}$/i.test(id || '')) return;
    const controller = new AbortController();
    fetch('/api/stock-transfer/' + encodeURIComponent(id) + '/challan', {
      cache: 'no-store', signal: controller.signal,
    }).then(async (response) => {
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.doc) throw new Error(body.error || 'Could not load this Delivery Challan.');
      return body.doc;
    }).then(doc => setResult({ id, doc })).catch(error => {
      if (!controller.signal.aborted) setResult({ id, error: error.message || 'Could not reach the server.' });
    });
    return () => controller.abort();
  }, [id]);

  const valid = /^[a-f0-9]{24}$/i.test(id || '');
  const close = () => router.push(valid ? transferPath + '/' + id : transferPath);
  const doc = result?.id === id ? result.doc : null;
  const error = !valid ? 'Invalid stock transfer ID. Open the challan from the transfer details.'
    : result?.id === id ? result.error : '';

  async function downloadPdf() {
    if (!doc || !previewRef.current) return;
    setPdfBusy(true);
    setPdfError('');
    try {
      const { default: html2pdf } = await import('html2pdf.js');
      await html2pdf().set({
        margin: 0,
        filename: 'Delivery_Challan_' + String(doc.transferNo || id).replace(/[^\w.-]+/g, '_') + '.pdf',
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['tr'] },
        jsPDF: { unit: 'mm', format: 'a4', orientation },
      }).from(previewRef.current).save();
    } catch {
      setPdfError('Could not download the Delivery Challan PDF. Please try again.');
    } finally {
      setPdfBusy(false);
    }
  }

  if (error) return <div className="card"><div className="card-body">
    <p role="alert" className="text-danger">{error}</p>
    <button type="button" className="btn mt-2" onClick={close}>Close</button>
  </div></div>;
  if (!doc) return <div className="card"><div role="status" className="card-body text-inkmuted">Loading Delivery Challan…</div></div>;

  return (
    <>
      <div className="card no-print mb-3">
        <div className="card-body flex flex-wrap items-center gap-3">
          <span className="text-[13px] font-semibold">Delivery Challan · {doc.transferNo}</span>
          <span className="flex-1" />
          <PrintOrientationControl value={orientation} onChange={setOrientation} />
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Icon name="printer" size={14} /> Print
          </button>
          <button type="button" className="btn" disabled={pdfBusy} onClick={downloadPdf}>
            {pdfBusy ? 'Preparing PDF…' : 'Download PDF'}
          </button>
          <button
            type="button"
            className="btn border-danger bg-danger text-white hover:border-[#9f1d17] hover:bg-[#9f1d17]"
            title="Close"
            aria-label="Close"
            onClick={close}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      </div>

      {pdfError && <p role="alert" className="no-print mb-3 text-danger">{pdfError}</p>}

      <div className="overflow-x-auto bg-white">
        <div ref={previewRef} className="mx-auto" style={{ width: orientation === 'landscape' ? '297mm' : '210mm' }}>
          <StockTransferChallanSheet doc={doc} preview orientation={orientation} />
        </div>
      </div>

      {mounted && createPortal(
        <div className="print-doc stock-transfer-challan-copy">
          <StockTransferChallanSheet doc={doc} orientation={orientation} />
        </div>,
        document.body,
      )}

      <style jsx global>{`
        .stock-transfer-challan-copy { display: none; }
        @media print {
          .stock-transfer-challan-copy { display: block !important; }
        }
      `}</style>
    </>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import StoreSalesReturnSheet from './StoreSalesReturnSheet';
import EWayBillSheet from './EWayBillSheet';
import SalesReturnEwayBillDialog from './SalesReturnEwayBillDialog';
import { usePrintOrientation } from './PrintOrientationControl';
import styles from './StoreTradeDocument.module.css';

/* Matches InterStoreStatutoryActions button styling pixel-for-pixel without
   modifying the Sales Invoice component. Renders horizontally inside the
   Sales Return STATUTORY DOCS column. */
const PRINT_SCOPE = '@media print { body > .print-doc:not(.sr-list-print-target) { display: none !important; } }';

function buttonStyle(status, { hasDoc = false, queued = false, compact = true } = {}) {
  const base = compact
    ? 'inline-flex h-7 items-center justify-center whitespace-nowrap rounded border px-2 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50'
    : 'inline-flex h-9 items-center justify-center whitespace-nowrap rounded border px-3 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50';
  if (hasDoc || status === 'GENERATED') return `${base} border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`;
  if (status === 'FAILED' || status === 'RECONCILIATION_REQUIRED') return `${base} border-rose-500 bg-rose-50 text-rose-700 hover:bg-rose-100`;
  if (queued || status === 'PENDING') return `${base} border-amber-500 bg-amber-50 text-amber-800 hover:bg-amber-100`;
  return `${base} border-line bg-white text-ink hover:bg-slate-50`;
}

function ewbPartiesFromDoc(parties) {
  const fmt = (biz, loc, gstin) => ({
    name: loc?.name || biz?.businessPrintName || biz?.name || '',
    addressLine1: loc?.addressLine1 || biz?.addressLine1 || '',
    addressLine2: loc?.addressLine2 || biz?.addressLine2 || '',
    city: loc?.city || biz?.city || '',
    state: loc?.state || biz?.state || '',
    zipCode: loc?.zipCode || biz?.zipCode || '',
    gstin: gstin || loc?.gstin || biz?.gstin || '',
  });
  return {
    source: fmt(parties?.returningBusiness, parties?.returningLocation, parties?.returningGstin),
    destination: fmt(parties?.warehouseBusiness, parties?.warehouseLocation, parties?.warehouseGstin),
  };
}

export default function SalesReturnStatutoryActions({
  row,
  mayGenerateEinvoice = false,
  mayGenerateEwayBill = false,
  onChange,
  onError,
  onNotice,
  compact = true,
}) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [busyEinvoice, setBusyEinvoice] = useState(false);
  const [busyPrint, setBusyPrint] = useState(false);
  const [ewbOpen, setEwbOpen] = useState(false);
  const [combinedData, setCombinedData] = useState(null);
  const [printingCombined, setPrintingCombined] = useState(false);
  const [orientation] = usePrintOrientation();
  const printRef = useRef(null);

  useEffect(() => { setMounted(true); }, []);

  const id = row._id;
  const ei = row.einvoiceSummary || {};
  const ewb = row.ewayBillSummary || {};
  const isCancelled = row.status === 'cancelled';
  const eiStatus = ei.status || '';
  const ewbStatus = ewb.status || '';
  const hasIrn = Boolean(ei.irn);
  const einvGenerated = hasIrn && eiStatus === 'GENERATED';
  const ewbGenerated = Boolean(ewb.ewbNo) && ewbStatus === 'GENERATED';
  const ewbNotApplicable = ewbStatus === 'NOT_APPLICABLE';
  const canCombinedPrint = Boolean(einvGenerated && ewbGenerated && !busyPrint && !busyEinvoice);
  const canGenEinvoice = Boolean(
    mayGenerateEinvoice && !isCancelled && row.status === 'confirmed'
    && row.sourceType !== 'purchaseReturn' && !hasIrn && (!eiStatus || ['PENDING', 'FAILED'].includes(eiStatus))
  );
  const canOpenEwb = Boolean(
    !isCancelled && row.sourceType !== 'purchaseReturn'
    && (ewbGenerated || mayGenerateEwayBill)
  );

  async function handleEinvoiceClick() {
    if (einvGenerated || hasIrn || eiStatus === 'RECONCILIATION_REQUIRED' || !canGenEinvoice) {
      router.push(`/admin/transaction/interstoresell/salesreturn/${id}#einvoice`);
      return;
    }
    if (busyEinvoice) return;
    setBusyEinvoice(true);
    onError?.('');
    onNotice?.('');
    try {
      const res = await fetch(`/api/is-sales-return/${id}/einvoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'invoice' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not generate Credit Note E-Invoice.');
      onNotice?.(`E-Invoice IRN generated for ${row.returnNo}.`);
      onChange?.();
    } catch (err) {
      onError?.(err.message || 'Could not generate Credit Note E-Invoice.');
      onChange?.();
    } finally {
      setBusyEinvoice(false);
    }
  }

  async function handlePrintCombined() {
    if (!canCombinedPrint) return;
    setBusyPrint(true);
    onError?.('');
    try {
      const res = await fetch(`/api/is-sales-return/${id}`, { cache: 'no-store' });
      const fullDoc = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(fullDoc.error || 'Could not load documents for combined printing.');
      setCombinedData(fullDoc);
      setPrintingCombined(true);
      setTimeout(() => {
        const cleanup = () => setPrintingCombined(false);
        window.addEventListener('afterprint', cleanup, { once: true });
        const imgs = Array.from(printRef.current?.querySelectorAll('img') || []);
        Promise.race([
          Promise.allSettled(imgs.map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => {})))),
          new Promise((resolve) => setTimeout(resolve, 3000)),
        ]).finally(() => {
          window.print();
          setTimeout(cleanup, 600);
        });
      }, 80);
    } catch (err) {
      onError?.(err.message || 'Could not print E-Invoice & E-Way Bill.');
    } finally {
      setBusyPrint(false);
    }
  }

  const eiLabel = busyEinvoice
    ? 'Generating…'
    : einvGenerated
      ? 'E-Invoice'
      : eiStatus === 'FAILED'
        ? 'Retry E-Invoice'
        : eiStatus === 'RECONCILIATION_REQUIRED'
          ? 'Reconcile E-Inv'
          : eiStatus === 'CANCELLED'
            ? 'E-Inv Cancelled'
            : 'Generate E-Invoice';

  const ewbLabel = ewbGenerated
    ? 'E-Way Bill'
    : ewbNotApplicable
      ? 'Not Applicable'
      : ewbStatus === 'FAILED'
        ? 'Retry E-Way Bill'
        : ewbStatus === 'RECONCILIATION_REQUIRED'
          ? 'Reconcile EWB'
          : ewbStatus === 'CANCELLED'
            ? 'EWB Cancelled'
            : 'Generate E-Way Bill';

  const pageRule = `${PRINT_SCOPE} @media print { @page { size: A4 ${orientation}; margin: 9mm; } }`;

  return (
    <>
      <div className="inline-flex flex-nowrap items-center gap-1.5 print:hidden" role="group" aria-label="Sales Return Statutory Docs">
        <button
          type="button"
          className={buttonStyle(eiStatus, { hasDoc: einvGenerated, queued: ei.processing, compact })}
          disabled={busyEinvoice || (!einvGenerated && !hasIrn && !canGenEinvoice && eiStatus !== 'RECONCILIATION_REQUIRED')}
          title={einvGenerated ? `E-Invoice IRN: ${ei.irn}` : (ei.errorMessage || 'Generate or view Credit Note E-Invoice')}
          onClick={handleEinvoiceClick}
        >
          {busyEinvoice && <span className="spin mr-1" />}
          {eiLabel}
        </button>

        <button
          type="button"
          className={buttonStyle(ewbStatus, { hasDoc: ewbGenerated, queued: ewb.processing, compact })}
          disabled={ewbNotApplicable || !canOpenEwb}
          title={ewbGenerated ? `E-Way Bill: ${ewb.ewbNo}` : (ewb.errorMessage || 'Generate or view Sales Return E-Way Bill')}
          onClick={() => setEwbOpen(true)}
        >
          {ewbLabel}
        </button>

        <button
          type="button"
          className={buttonStyle('', { compact })}
          disabled={!canCombinedPrint}
          title={canCombinedPrint
            ? 'Print Sales Return E-Invoice and E-Way Bill together'
            : !einvGenerated
              ? 'Generate the E-Invoice (IRN) first.'
              : 'Generate the E-Way Bill first.'}
          onClick={handlePrintCombined}
        >
          {busyPrint ? 'Loading…' : 'Print E-Invoice & E-Way Bill'}
        </button>
      </div>

      {ewbOpen && (
        <SalesReturnEwayBillDialog
          id={id}
          returnNo={row.returnNo || ''}
          onClose={() => setEwbOpen(false)}
          onChange={onChange}
        />
      )}

      {mounted && printingCombined && combinedData?.doc && createPortal(
        <div className={'print-doc sr-list-print-target ' + styles.printCopy} ref={printRef}>
          <style>{pageRule}</style>
          <StoreSalesReturnSheet
            doc={combinedData.doc}
            parties={combinedData.parties}
            acknowledgement={combinedData.acknowledgement}
            einvoiceEnvironment={combinedData.einvoiceEnvironment}
            ewayBill={combinedData.ewayBill}
            transport={combinedData.transport}
            orientation={orientation}
            viewMode="summary"
          />
          <div style={{ breakBefore: 'page', pageBreakBefore: 'always' }}>
            <EWayBillSheet
              doc={{
                invoiceNo: combinedData.doc.returnNo,
                invoiceDate: combinedData.doc.returnDate,
                netValue: combinedData.doc.netValue,
                customerGstn: combinedData.parties?.warehouseGstin,
              }}
              parties={ewbPartiesFromDoc(combinedData.parties)}
              salesReturnDoc={combinedData.doc}
              ewayBill={combinedData.ewayBill}
              transport={combinedData.transport || {}}
              generatedBy={combinedData.ewayBill?.generatedBy || ''}
              qrSrc={combinedData.ewayBill?.hasQr ? `/api/is-sales-return/${id}/ewaybill?qr=1` : ''}
              environment={combinedData.einvoiceEnvironment || ''}
              docTypeLabel="Delivery Challan (Sales Return · CHL)"
              itemSummaryTitle="Returned Item Summary"
              orientation={orientation}
              viewMode="summary"
            />
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

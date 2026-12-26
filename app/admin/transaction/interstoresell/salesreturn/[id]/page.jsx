'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import Icon from '@/components/Icon';
import StoreSalesReturnSheet from '@/components/StoreSalesReturnSheet';
import EWayBillSheet from '@/components/EWayBillSheet';
import SalesReturnEinvoiceStatus from '@/components/SalesReturnEinvoiceStatus';
import PrintOrientationControl, { usePrintOrientation } from '@/components/PrintOrientationControl';
import { useScope } from '@/components/ScopeContext';
import styles from '@/components/StoreTradeDocument.module.css';

const SCREEN = '/admin/transaction/interstoresell/salesreturn';

function ewbBarcodeRows(items = []) {
  return (Array.isArray(items) ? items : []).map((line, index) => {
    const qty = Number(line.qty ?? line.quantity) || 0;
    const beforeTax = Number(line.beforeTax ?? line.taxableAmount ?? line.taxableValue ?? 0);
    const rate = qty > 0 ? Math.round((beforeTax / qty) * 100) / 100 : Number(line.unitRate || 0);
    return {
      key: String(line.lineId || index),
      barcodeNo: String(line.barcodeNo || '').trim(),
      hsn: String(line.hsn || line.hsnCode || '').trim(),
      qty,
      uom: String(line.uom || line.unit || '').trim(),
      averageRate: rate,
      beforeTax,
    };
  });
}

function ewbSheetParties(parties) {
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

export default function StoreSalesReturnDetailPage({ params }) {
  const { id } = use(params);
  const { can } = useScope();
  const mayDelete = can(SCREEN, 'delete');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [orientation, setOrientation] = usePrintOrientation();
  const [viewMode, setViewMode] = useState('summary');
  const [printMode, setPrintMode] = useState('return');

  useEffect(() => { setMounted(true); }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/is-sales-return/' + id, { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not load Sales Return.');
      setData(d);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function handleCancel() {
    if (cancelling || !data?.doc) return;
    const doc = data.doc;
    const rdcList = (Array.isArray(doc.returnDeliveryChallanNos) && doc.returnDeliveryChallanNos.length)
      ? doc.returnDeliveryChallanNos.join(', ')
      : (doc.returnDeliveryChallanNo || 'linked RDC(s)');
    if (!window.confirm(
      `Cancel Sales Return ${doc.returnNo}?\n\n`
      + `Releases ${rdcList} back to pending, cancels linked auto Purchase Return ${doc.linkedPurchaseReturnNo || ''}, and preserves document number ${doc.returnNo} (never reused).`
    )) return;
    setCancelling(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch('/api/is-sales-return/' + id, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Cancelled from Sales Return detail view' }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not cancel Sales Return.');
      setNotice(`Cancelled ${doc.returnNo}. Released RDC(s): ${(d.releasedRdcNos || []).join(', ') || '—'}.`);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setCancelling(false);
    }
  }

  const doc = data?.doc;
  const rdcIds = Array.isArray(doc?.returnDeliveryChallanIds) && doc.returnDeliveryChallanIds.length
    ? doc.returnDeliveryChallanIds
    : (doc?.returnDeliveryChallanId ? [doc.returnDeliveryChallanId] : []);
  const rdcNos = Array.isArray(doc?.returnDeliveryChallanNos) && doc.returnDeliveryChallanNos.length
    ? doc.returnDeliveryChallanNos
    : String(doc?.returnDeliveryChallanNo || '').split(',').map((s) => s.trim()).filter(Boolean);
  const irnBlocksDelete = Boolean(doc?.einvoice?.irn)
    || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(doc?.einvoice?.status || '');
  const ewbBlocksDelete = Boolean(data?.ewayBill?.ewbNo)
    || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(data?.ewayBill?.status || '');
  const statutoryBlocksDelete = irnBlocksDelete || ewbBlocksDelete;
  const hasEwb = Boolean(data?.ewayBill?.ewbNo && data?.ewayBill?.status === 'GENERATED');
  const ewbSheetProps = hasEwb ? {
    doc: {
      invoiceNo: doc?.returnNo,
      invoiceDate: doc?.returnDate,
      netValue: doc?.netValue,
      customerGstn: data?.parties?.warehouseGstin,
    },
    parties: ewbSheetParties(data?.parties),
    itemRows: ewbBarcodeRows(doc?.items),
    ewayBill: data.ewayBill,
    transport: data.transport || {},
    generatedBy: data.ewayBill.generatedBy || '',
    qrSrc: data.ewayBill.hasQr ? `/api/is-sales-return/${id}/ewaybill?qr=1` : '',
    environment: data.einvoiceEnvironment || '',
    docTypeLabel: 'Delivery Challan (Sales Return · CHL)',
    itemSummaryTitle: 'Returned Item Summary',
    itemColumnLabel: 'Barcode',
    showBarcode: true,
    orientation,
    salesReturnDoc: doc,
    viewMode,
  } : null;
  const canCancel = Boolean(
    mayDelete && doc && doc.status !== 'cancelled' && doc.sourceType !== 'purchaseReturn' && doc.physicalStockViaRdc
  );

  return (
    <section className="card">
      <div className="card-head flex-wrap gap-2">
        <span className="card-title">Inter Store Sales Return</span>
        {doc?.status === 'cancelled' && <span className="pill pill-grey">Cancelled</span>}
        <span className="flex-1" />
        {data && (
          <>
            <button
              type="button"
              className="btn btn-outline"
              aria-pressed={viewMode === 'barcodes'}
              onClick={() => setViewMode((cur) => (cur === 'summary' ? 'barcodes' : 'summary'))}
            >
              {viewMode === 'summary' ? 'View Barcode Details' : 'View Item Summary'}
            </button>
            {hasEwb && (
              <select
                className="inp !h-8 !py-0 text-[12.5px]"
                aria-label="Print content selection"
                value={printMode}
                onChange={(e) => setPrintMode(e.target.value)}
              >
                <option value="return">Print Sales Return</option>
                <option value="ewaybill">Print E-Way Bill</option>
                <option value="both">Print Sales Return with E-Way Bill</option>
              </select>
            )}
            <PrintOrientationControl value={orientation} onChange={setOrientation} />
            <button type="button" className="btn btn-primary" onClick={() => window.print()}>
              <Icon name="file" size={14} /> Print / Download PDF
            </button>
          </>
        )}
        {rdcIds.map((rdcId, idx) => (
          <Link
            key={String(rdcId)}
            className="btn btn-ghost"
            href={'/admin/transaction/interstoresell/dcreturn/' + rdcId}
          >
            View {rdcNos[idx] || 'RDC'}
          </Link>
        ))}
        {doc?.linkedPurchaseReturnId && (
          <Link className="btn btn-ghost" href={'/admin/transaction/interstoresell/purchasereturn/' + doc.linkedPurchaseReturnId}>
            View Auto PR
          </Link>
        )}
        {canCancel && (
          <button
            type="button"
            className="btn btn-outline"
            disabled={cancelling || statutoryBlocksDelete}
            title={irnBlocksDelete
              ? 'Cannot cancel: an E-Invoice IRN exists for this Sales Return.'
              : ewbBlocksDelete
                ? 'Cannot cancel: an E-Way Bill exists for this Sales Return.'
                : 'Cancel Sales Return and release linked RDC(s)'}
            onClick={handleCancel}
          >
            {cancelling ? 'Cancelling…' : 'Cancel Sales Return'}
          </button>
        )}
        <Link className="btn btn-ghost" href={SCREEN}>
          <Icon name="back" size={14} /> Back
        </Link>
      </div>
      <div className="card-body">
        {notice && <div role="status" className="flash flash-ok mb-3">{notice}</div>}
        {error && data && <div role="alert" className="flash flash-err mb-3">{error}</div>}
        {data && <SalesReturnEinvoiceStatus id={id} returnNo={doc?.returnNo || ''} onChange={load} />}
        {data ? (
          <div className="space-y-4">
            {(printMode === 'return' || printMode === 'both' || !hasEwb) && (
              <StoreSalesReturnSheet
                doc={data.doc}
                parties={data.parties}
                acknowledgement={data.acknowledgement}
                einvoiceEnvironment={data.einvoiceEnvironment}
                ewayBill={data.ewayBill}
                transport={data.transport}
                orientation={orientation}
                viewMode={viewMode}
              />
            )}
            {hasEwb && (printMode === 'ewaybill') && (
              <EWayBillSheet {...ewbSheetProps} />
            )}
          </div>
        ) : <p>{error || 'Loading Sales Return…'}</p>}
      </div>
      {mounted && data && createPortal(
        <div className={'print-doc ' + styles.printCopy}>
          {(printMode === 'return' || printMode === 'both' || !hasEwb) && (
            <StoreSalesReturnSheet
              doc={data.doc}
              parties={data.parties}
              acknowledgement={data.acknowledgement}
              einvoiceEnvironment={data.einvoiceEnvironment}
              ewayBill={data.ewayBill}
              transport={data.transport}
              orientation={orientation}
              viewMode={viewMode}
            />
          )}
          {hasEwb && (printMode === 'ewaybill' || printMode === 'both') && (
            <div className={printMode === 'both' ? 'break-before-page' : undefined}>
              <EWayBillSheet {...ewbSheetProps} />
            </div>
          )}
        </div>,
        document.body
      )}
    </section>
  );
}

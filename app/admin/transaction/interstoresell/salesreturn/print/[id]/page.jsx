'use client';

import { use, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import StoreSalesReturnSheet from '@/components/StoreSalesReturnSheet';
import EWayBillSheet from '@/components/EWayBillSheet';
import PrintOrientationControl, { usePrintOrientation } from '@/components/PrintOrientationControl';
import styles from '@/components/StoreTradeDocument.module.css';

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

export default function StoreSalesReturnPrintPage({ params }) {
  const { id } = use(params);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);
  const [orientation, setOrientation] = usePrintOrientation();
  const [viewMode, setViewMode] = useState('summary');
  const [printMode, setPrintMode] = useState('return');

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    let off = false;
    fetch('/api/is-sales-return/' + id, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Could not load Sales Return.');
        if (!off) setData(d);
      })
      .catch((e) => { if (!off) setError(e.message); });
    return () => { off = true; };
  }, [id]);

  useEffect(() => {
    if (mounted && data) {
      const t = setTimeout(() => window.print(), 250);
      return () => clearTimeout(t);
    }
  }, [mounted, data]);

  const hasEwb = Boolean(data?.ewayBill?.ewbNo && data?.ewayBill?.status === 'GENERATED');
  const ewbSheetProps = hasEwb ? {
    doc: {
      invoiceNo: data?.doc?.returnNo,
      invoiceDate: data?.doc?.returnDate,
      netValue: data?.doc?.netValue,
      customerGstn: data?.parties?.warehouseGstin,
    },
    parties: ewbSheetParties(data?.parties),
    itemRows: ewbBarcodeRows(data?.doc?.items),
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
    salesReturnDoc: data?.doc || null,
    viewMode,
  } : null;

  return (
    <section className="card">
      <div className="card-head flex-wrap gap-2 print:hidden">
        <span className="card-title">Print Sales Return</span>
        <span className="flex-1" />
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
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print / Download PDF</button>
        <Link className="btn btn-ghost" href="/admin/transaction/interstoresell/salesreturn">Back</Link>
      </div>
      <div className="card-body">
        {data ? (
          <>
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
            {hasEwb && printMode === 'ewaybill' && <EWayBillSheet {...ewbSheetProps} />}
          </>
        ) : <p>{error || 'Loading…'}</p>}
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

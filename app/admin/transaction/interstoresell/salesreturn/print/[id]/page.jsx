'use client';

import { use, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import StoreSalesReturnSheet from '@/components/StoreSalesReturnSheet';
import PrintOrientationControl, { usePrintOrientation } from '@/components/PrintOrientationControl';
import styles from '@/components/StoreTradeDocument.module.css';

export default function StoreSalesReturnPrintPage({ params }) {
  const { id } = use(params);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);
  const [orientation, setOrientation] = usePrintOrientation();
  const [viewMode, setViewMode] = useState('summary');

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
        <PrintOrientationControl value={orientation} onChange={setOrientation} />
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print / Download PDF</button>
        <Link className="btn btn-ghost" href="/admin/transaction/interstoresell/salesreturn">Back</Link>
      </div>
      <div className="card-body">
        {data ? (
          <StoreSalesReturnSheet
            doc={data.doc}
            parties={data.parties}
            acknowledgement={data.acknowledgement}
            einvoiceEnvironment={data.einvoiceEnvironment}
            orientation={orientation}
            viewMode={viewMode}
          />
        ) : <p>{error || 'Loading…'}</p>}
      </div>
      {mounted && data && createPortal(
        <div className={'print-doc ' + styles.printCopy}>
          <StoreSalesReturnSheet
            doc={data.doc}
            parties={data.parties}
            acknowledgement={data.acknowledgement}
            einvoiceEnvironment={data.einvoiceEnvironment}
            orientation={orientation}
            viewMode={viewMode}
          />
        </div>,
        document.body
      )}
    </section>
  );
}

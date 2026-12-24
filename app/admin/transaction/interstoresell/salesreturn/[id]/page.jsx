'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import Icon from '@/components/Icon';
import StoreSalesReturnSheet from '@/components/StoreSalesReturnSheet';
import SalesReturnEinvoiceStatus from '@/components/SalesReturnEinvoiceStatus';
import styles from '@/components/StoreTradeDocument.module.css';

export default function StoreSalesReturnDetailPage({ params }) {
  const { id } = use(params);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);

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

  return (
    <section className="card">
      <div className="card-head flex-wrap gap-2">
        <span className="card-title">Inter Store Sales Return</span>
        <span className="flex-1" />
        {data && (
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Icon name="file" size={14} /> Print / Download PDF
          </button>
        )}
        {data?.doc?.returnDeliveryChallanId && (
          <Link className="btn btn-ghost" href={'/admin/transaction/interstoresell/dcreturn/' + data.doc.returnDeliveryChallanId}>
            View RDC
          </Link>
        )}
        {data?.doc?.linkedPurchaseReturnId && (
          <Link className="btn btn-ghost" href={'/admin/transaction/interstoresell/purchasereturn/' + data.doc.linkedPurchaseReturnId}>
            View Auto PR
          </Link>
        )}
        <Link className="btn btn-ghost" href="/admin/transaction/interstoresell/salesreturn">
          <Icon name="back" size={14} /> Back
        </Link>
      </div>
      <div className="card-body">
        {data && <SalesReturnEinvoiceStatus id={id} onChange={load} />}
        {data ? (
          <StoreSalesReturnSheet
            doc={data.doc}
            parties={data.parties}
            acknowledgement={data.acknowledgement}
            einvoiceEnvironment={data.einvoiceEnvironment}
          />
        ) : <p>{error || 'Loading Sales Return…'}</p>}
      </div>
      {mounted && data && createPortal(
        <div className={'print-doc ' + styles.printCopy}>
          <StoreSalesReturnSheet
            doc={data.doc}
            parties={data.parties}
            acknowledgement={data.acknowledgement}
            einvoiceEnvironment={data.einvoiceEnvironment}
          />
        </div>,
        document.body
      )}
    </section>
  );
}

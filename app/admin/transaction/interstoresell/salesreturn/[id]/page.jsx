'use client';

import { use, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import Icon from '@/components/Icon';
import StoreSalesReturnSheet from '@/components/StoreSalesReturnSheet';
import styles from '@/components/StoreTradeDocument.module.css';

export default function StoreSalesReturnDetailPage({ params }) {
  const { id } = use(params);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);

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
        {data ? <StoreSalesReturnSheet doc={data.doc} parties={data.parties} /> : <p>{error || 'Loading Sales Return…'}</p>}
      </div>
      {mounted && data && createPortal(
        <div className={'print-doc ' + styles.printCopy}>
          <StoreSalesReturnSheet doc={data.doc} parties={data.parties} />
        </div>,
        document.body
      )}
    </section>
  );
}

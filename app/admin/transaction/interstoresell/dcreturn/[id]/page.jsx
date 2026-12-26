'use client';

import { Suspense, use, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Icon from '@/components/Icon';
import StoreChallanPrintSheet from '@/components/StoreChallanPrintSheet';
import PrintOrientationControl, { usePrintOrientation } from '@/components/PrintOrientationControl';
import styles from '@/components/StoreTradeDocument.module.css';

function DcReturnViewInner({ id }) {
  const searchParams = useSearchParams();
  const autoPrint = searchParams.get('print') === '1';

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);
  const [orientation, setOrientation] = usePrintOrientation();

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    let off = false;
    fetch('/api/is-dc-return/' + id, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Could not load Return Delivery Challan.');
        if (!off) setData(d);
      })
      .catch((e) => { if (!off) setError(e.message); });
    return () => { off = true; };
  }, [id]);

  useEffect(() => {
    if (autoPrint && mounted && data) {
      const t = setTimeout(() => window.print(), 250);
      return () => clearTimeout(t);
    }
  }, [autoPrint, mounted, data]);

  const doc = data?.doc;

  return (
    <section className="space-y-3">
      <div className="card">
        <div className="card-head flex-wrap gap-2">
          <span className="card-title">Return Delivery Challan {doc?.dcNo ? `— ${doc.dcNo}` : ''}</span>
          <span className="flex-1" />
          {doc && (
            <>
              <PrintOrientationControl value={orientation} onChange={setOrientation} />
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                <Icon name="file" size={14} /> Print / Download PDF
              </button>
            </>
          )}
          <Link className="btn btn-ghost" href="/admin/transaction/interstoresell/dcreturn">
            <Icon name="back" size={14} /> Back
          </Link>
        </div>

        {doc && (
          <div className="card-body border-b border-line text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span><strong>Physical Status:</strong> {doc.derivedReceivingStatus}</span>
              <span><strong>Financial Status:</strong> {doc.financialStatus || 'sales_return_pending'}</span>
              {data.salesReturns?.length > 0 && (
                <span>
                  <strong>Sales Return(s):</strong>{' '}
                  {data.salesReturns.map((sr) => (
                    <Link key={sr._id} className="mr-2 text-brand underline" href={`/admin/transaction/interstoresell/salesreturn/print/${sr._id}`}>
                      {sr.returnNo}
                    </Link>
                  ))}
                </span>
              )}
              {data.purchaseReturns?.length > 0 && (
                <span>
                  <strong>Purchase Return(s):</strong>{' '}
                  {data.purchaseReturns.map((pr) => (
                    <Link key={pr._id} className="mr-2 text-brand underline" href={`/admin/transaction/interstoresell/purchasereturn/${pr._id}`}>
                      {pr.returnNo}
                    </Link>
                  ))}
                </span>
              )}
            </div>
          </div>
        )}

        <div className="card-body overflow-x-auto">
          {data ? <StoreChallanPrintSheet doc={data.doc} parties={data.parties} preview orientation={orientation} /> : <p className="text-sm">{error || 'Loading Return Delivery Challan…'}</p>}
        </div>
      </div>

      {mounted && data && createPortal(
        <div className={'print-doc ' + styles.printCopy}>
          <StoreChallanPrintSheet doc={data.doc} parties={data.parties} orientation={orientation} />
        </div>,
        document.body
      )}
    </section>
  );
}

export default function DcReturnDetailPage({ params }) {
  const { id } = use(params);
  return (
    <Suspense fallback={<div className="p-6 text-sm text-inkmuted">Loading Return Delivery Challan...</div>}>
      <DcReturnViewInner id={id} />
    </Suspense>
  );
}

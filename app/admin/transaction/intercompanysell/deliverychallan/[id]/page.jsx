'use client';
import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import IcChallanForm from '@/components/IcChallanForm';
import { COMPACT_GRID_COLS } from '../fields';

/* Edit Inter Company Delivery Challan.

   The deployed app routes this as /deliverychallan/edit/518. This project
   addresses a record as /<slug>/<id> everywhere else, so the route is
   /admin/transaction/intercompanysell/deliverychallan/<id> - same shape as
   Purchase Invoice, Sales Invoice and every master. */

export default function EditIcDeliveryChallanPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const [doc, setDoc] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/ic-delivery-challan/' + id, { signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Challan not available.');
        setDoc(data.doc);
        setRemarks(data.doc.remarks || '');
      }).catch(err => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [id]);

  if (!doc) return <div className="card p-4">{error || 'Loading challan?'}</div>;
  if (doc.transactionType === 'consignment') {
    async function save() {
      setBusy(true);
      setError('');
      try {
        const response = await fetch('/api/ic-delivery-challan/' + id, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: { remarks } }),
        });
        if (!response.ok) throw new Error((await response.json()).error || 'Could not save remarks.');
        router.push('/admin/transaction/intercompanysell/deliverychallan');
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
    }
    return <div className="card">
      <div className="card-head"><h1 className="card-title">Consignment Given {doc.dcNo}</h1></div>
      <div className="card-body space-y-3">
        {error && <div className="flash flash-err">{error}</div>}
        <label className="block">Remarks<input className="f-input" value={remarks} disabled={!!doc.receivedAt} onChange={e => setRemarks(e.target.value)} /></label>
        {!doc.receivedAt && <button type="button" className="btn btn-primary mr-2" disabled={busy} onClick={save}>Save remarks</button>}
        <a className="btn btn-outline" href={'/admin/transaction/intercompanysell/deliverychallan/print/' + id}>View and print challan</a>
      </div>
    </div>;
  }
  return (
    <IcChallanForm
      id={id}
      cfg={{
        title: 'Inter Company Delivery Challans',
        addTitle: 'Inter Company Delivery Challan',
        basePath: '/admin/transaction/intercompanysell/',
        slugPath: 'deliverychallan',
        endpoint: '/api/ic-delivery-challan',
        scope: ['business', 'location', 'finYear'],
        docType: 'Inter Company Delivery Challan',
        /* the three-rule Info panel is hidden on this screen - the rules still
           apply, they are just not printed above every challan */
        showInfo: false,
        /* the printed challan's column set - see COMPACT_GRID_COLS */
        gridCols: COMPACT_GRID_COLS,
        compactGrid: true,
        /* totals panel hidden - still computed and still saved */
        showTotals: false,
        /* Submit lands on the print preview; Print is pressed there */
        afterSaveHref: (savedId) =>
          '/admin/transaction/intercompanysell/deliverychallan/print/' + savedId,
      }}
    />
  );
}

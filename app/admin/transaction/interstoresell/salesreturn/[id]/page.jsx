'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import Icon from '@/components/Icon';
import StoreSalesReturnSheet from '@/components/StoreSalesReturnSheet';
import SalesReturnEinvoiceStatus from '@/components/SalesReturnEinvoiceStatus';
import PrintOrientationControl, { usePrintOrientation } from '@/components/PrintOrientationControl';
import { useScope } from '@/components/ScopeContext';
import styles from '@/components/StoreTradeDocument.module.css';

const SCREEN = '/admin/transaction/interstoresell/salesreturn';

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
            disabled={cancelling || irnBlocksDelete}
            title={irnBlocksDelete
              ? 'Cannot cancel: an E-Invoice IRN exists for this Sales Return.'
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
        {data && <SalesReturnEinvoiceStatus id={id} onChange={load} />}
        {data ? (
          <StoreSalesReturnSheet
            doc={data.doc}
            parties={data.parties}
            acknowledgement={data.acknowledgement}
            einvoiceEnvironment={data.einvoiceEnvironment}
            orientation={orientation}
            viewMode={viewMode}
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
            orientation={orientation}
            viewMode={viewMode}
          />
        </div>,
        document.body
      )}
    </section>
  );
}

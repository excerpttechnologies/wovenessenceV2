'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import ChallanDocument, { transferDateText } from './ChallanDocument';
import { qtyText, summarise } from '@/lib/challan';

/* Delivery Challan for a stock transfer.

   This file used to carry its own copy of the printed layout and its own
   quantity arithmetic. Both now come from ChallanDocument and lib/challan, so
   the transfer challan and the sell delivery challan cannot drift apart on
   what a consignment contains - which is the number that gets checked when
   the goods arrive.

   The transfer-specific work is loading the document and switching between
   the dispatched and received quantities. */

const transferPath = '/admin/transaction/stocktransfers/transfer';
const quantity = ({ totalPc, totalMtr }) => [
  totalPc ? qtyText(totalPc) + ' PC' : '', totalMtr ? qtyText(totalMtr) + ' MTR' : '',
].filter(Boolean).join(' / ') || '0';

export default function TransferChallanView({ id }) {
  const router = useRouter();
  const [result, setResult] = useState(null);
  /* A challan normally lists what was despatched. Once part of it has come
     back, the receiving branch wants the accepted position instead - so the
     view can be switched, and the summary says which it is showing. */
  const [scope, setScope] = useState('sent');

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
  if (error) return <div className="card"><div className="card-body">
    <p role="alert" className="text-danger">{error}</p>
    <button type="button" className="btn mt-2" onClick={close}>Close</button>
  </div></div>;
  if (!doc) return <div className="card"><div role="status" className="card-body text-inkmuted">Loading Delivery Challan…</div></div>;

  const received = doc.lines.filter(line => line.received && !line.returned);
  const returned = doc.lines.filter(line => line.returned);
  const lines = scope === 'accepted' ? received : doc.lines;
  const party = (side, label) => ({
    label, name: side.locationName, businessName: side.businessName, address: side.address, gstn: side.gstin,
  });
  const event = (name, date) => [name, transferDateText(date)].filter(Boolean).join(' · ');

  return (
    <ChallanDocument
      title="Delivery Challan"
      docNo={doc.transferNo}
      docDate={doc.transferDate}
      transferCopy
      from={party(doc.from, 'Dispatched From')}
      to={party(doc.to, 'Delivered To')}
      meta={[
        ...(doc.waybill ? [{ label: 'Waybill / LR', value: doc.waybill }] : []),
        { label: 'Status', value: String(doc.status || '').replace(/_/g, ' ') },
        { label: 'Dispatched', value: event(doc.submittedBy, doc.submittedAt) },
        { label: 'Received', value: event(doc.receivedBy, doc.receivedAt) },
      ]}
      lines={lines}
      remarks={doc.remarks}
      extraSummary={[
        { label: 'Dispatched', value: quantity(summarise(doc.lines)) },
        { label: 'Received', value: quantity(summarise(received)) },
        ...(returned.length ? [{ label: 'Returned', value: quantity(summarise(returned)) }] : []),
      ]}
      signatures={[
        { label: 'Authorized Signature', value: doc.submittedBy },
        { label: 'Driver / Transporter' },
        { label: 'Receiver Signature', value: doc.receivedBy },
      ]}
      scopeOptions={[
        { value: 'sent', label: 'Everything despatched' },
        { value: 'accepted', label: 'Received items only' },
      ]}
      scopeValue={scope}
      onScopeChange={setScope}
      /* Close (21-10-2026): back to the transfer this challan belongs to */
      onClose={close}
    />
  );
}

'use client';
import { useMemo, useState } from 'react';
import ListView from '@/components/ListView';
import PosReturnView from '@/components/PosReturnView';
import PosReturnPaymentsView from '@/components/PosReturnPaymentsView';
import { useScope } from '@/components/ScopeContext';

/* POS Returns - list. Columns declared here, not fetched from a registry.

   Returns are read-only: each row offers the same three independent actions
   as a RETURN row on the POS list - View Bill (details popup), View Payments
   (refund / exchange settlement popup) and Print Bill (return print preview).
   No Edit or Delete action is offered. */

const CONFIG = {
  title: "POS Returns",
  basePath: '/admin/',
  slugPath: "transaction/sell/pos-return",
  endpoint: '/api/sell-pos-return',
  /* numbered pager with Rows-per-page, and every column header sorts on
     click (components/ListView.jsx) */
  pager: 'numbered',
  sortable: true,
  scope: ["business","location","finYear"],
  addHref: '/admin/transaction/sell/pos-return/add',
  nowrapHead: true,
  /* three destinations shown side by side rather than behind one Action menu */
  actionVariant: "buttons",
  filters: [
    { k: "invoiceNo", label: "Invoice No", type: "text" },
    { k: "startDate", label: "From Date", type: "date" },
    { k: "endDate", label: "To Date", type: "date" },
  ],
  columns: [
    { k: "date", t: "Date", f: "date" },
    { k: "invoiceNo", t: "Invoice No" },
    { k: "parentInvoice", t: "Parent Invoice" },
    { k: "customerId", t: "Customer Name", f: "ref" },
    { k: "paymentStatus", t: "Payment Status" },
    { k: "returnedCount", t: "Items" },
    { k: "totalAmount", t: "Total Amount", f: "amount" },
    { k: "refundAmount", t: "Refunded", f: "amount" },
    { k: "reason", t: "Reason" },
    { k: "processedBy", t: "Processed By" },
    { k: "locationId", t: "Location", f: "ref" },
  ],
};

export default function TransactionSellPosreturnListPage() {
  const { can, permsReady } = useScope();
  const mayRead = permsReady && can('/admin/transaction/sell/pos-return', 'read');
  /* the return open in a popup, and which view: 'view' or 'payments' */
  const [popup, setPopup] = useState(null);   // { id, kind }

  /* Memoised so the list keeps one cfg object - a new one on every render
     would look like a changed screen to ListView. setPopup is stable. */
  const cfg = useMemo(() => ({
    ...CONFIG,
    actionMenu: [
      {
        label: 'View Bill', title: 'View Bill', icon: 'eye',
        show: () => mayRead,
        onClick: (row) => setPopup({ id: row._id, kind: 'view' }),
      },
      {
        label: 'View Payments', title: 'View Payments', icon: 'ledger',
        show: () => mayRead,
        onClick: (row) => setPopup({ id: row._id, kind: 'payments' }),
      },
      {
        label: 'Print Bill', title: 'Print Bill', icon: 'printer',
        show: () => mayRead,
        to: (row) => '/admin/transaction/sell/pos-return/print/' + row._id + '?source=return',
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [mayRead]);

  const close = () => setPopup(null);

  return (
    <>
      <ListView cfg={cfg} />
      {popup && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onMouseDown={close}
        >
          <div
            className="my-6 w-full max-w-6xl overflow-hidden rounded-lg bg-white shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            {popup.kind === 'payments' ? (
              <PosReturnPaymentsView id={popup.id} onBack={close} backLabel="Close" />
            ) : (
              <PosReturnView id={popup.id} onBack={close} backLabel="Close" source="return" />
            )}
          </div>
        </div>
      )}
    </>
  );
}

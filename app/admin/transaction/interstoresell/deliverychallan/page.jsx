'use client';
import ListView from '@/components/ListView';
import StoreTradeDocument from '@/components/StoreTradeDocument';
import { useScope } from '@/components/ScopeContext';
import StoreReceivePanel from '@/components/StoreReceivePanel';

const CONFIG = {
  title: 'Inter Store Delivery Challans',
  addTitle: 'Inter Store Delivery Challan',
  basePath: '/admin/transaction/interstoresell/',
  slugPath: 'deliverychallan',
  endpoint: '/api/is-delivery-challan',
  scope: ['business', 'location', 'finYear'],
  pager: 'numbered',
  sortable: true,
  nowrapHead: true,
  actionIcons: r => ['view', ...(r.status === 'cancelled' || r.salesInvoiceId ? [] : ['edit']), 'print', ...(r.receivedAt || r.salesInvoiceId || r.status === 'cancelled' ? [] : ['delete'])],
  actionTitles: { delete: 'Cancel DC' },
  viewModalRender: (row, _labels, close) => <StoreTradeDocument kind="challan" id={row._id} onClose={close} />,
  printHref: (r) => '/admin/transaction/interstoresell/deliverychallan/print/' + r._id,
  summaryCards: [
    { k: 'count', label: 'Total DC No' },
    { k: 'totalQty', label: 'Total Qty', f: 'amount' },
  ],
  filters: [
    { k: 'toLocationId', label: 'Destination Store', type: 'ref', ref: 'companylocations', placeholder: 'Select Store' },
    /* real receipt states - components/ListView.jsx's Filter supports a
       select with {v,l} options, and the endpoint already honours ?status= */
    {
      k: 'status',
      label: 'Status',
      type: 'select',
      all: 'All Statuses',
      opts: [
        { v: 'pending_invoice', l: 'Pending Invoice' },
        { v: 'partially_invoiced', l: 'Partially Invoiced' },
        { v: 'dispatched', l: 'Dispatched' },
        { v: 'received', l: 'Received' },
        { v: 'invoiced', l: 'Invoiced' },
        { v: 'cancelled', l: 'Cancelled' },
      ],
    },
    { k: 'startDate', label: 'Start Date', type: 'date' },
    { k: 'endDate', label: 'End Date', type: 'date' },
  ],
  /* the destination store accepts its deliveries here, above the list - the
     slot components/ListView.jsx documents as `beforeTable` */
  beforeTable: <StoreReceivePanel />,
  columns: [
    { k: 'dcNo', t: 'DC No' },
    { k: 'dcDate', t: 'DC Date', f: 'date' },
    { k: 'locationId', t: 'From Store', f: 'ref' },
    { k: 'toLocationId', t: 'To Store', f: 'ref' },
    { k: 'stockPointId', t: 'Stock Point', f: 'ref' },
    { k: 'totalQty', t: 'Total Qty', f: 'amount' },
    {
      k: 'status',
      t: 'Status',
      f: 'badges',
      value: (r) => String(r.status || '').replaceAll('_', ' '),
      tone: (v) => (v === 'Received' ? 'green' : 'yellow'),
    },
  ],
};

export default function StoreDeliveryChallanListPage() {
  const { location } = useScope();
  return <ListView cfg={{ ...CONFIG, columns: [...CONFIG.columns, {
    k: 'salesInvoiceId', t: 'Sales Invoice', render: row => (
      <div className="flex gap-2">
        {String(row.locationId) === location && ['pending_invoice', 'partially_invoiced', 'received'].includes(row.status) &&
          <a className="text-brand-link" href={'/admin/transaction/interstoresell/salesinvoice/add?dc=' + row._id}>Generate Sales Invoice</a>}
        {row.salesInvoiceId && <a className="text-brand-link" href={'/admin/transaction/interstoresell/salesinvoice/print/' + row.salesInvoiceId}>View invoice</a>}
      </div>
    ),
  }] }} />;
}

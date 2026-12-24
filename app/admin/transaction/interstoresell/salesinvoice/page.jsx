'use client';
import ListView from '@/components/ListView';
import StoreTradeDocument from '@/components/StoreTradeDocument';
import InterStoreStatutoryActions from '@/components/InterStoreStatutoryActions';

/* Inter Store Sell > Sales Invoice - list.

   One row per invoice, with the challans it billed. The Add screen picks a
   received Delivery Challan and copies its saved lines into the invoice; the
   API refuses to bill a quantity twice. */

const CONFIG = {
  title: 'Inter Store Sales Invoices',
  addTitle: 'Inter Store Sales Invoice',
  basePath: '/admin/transaction/interstoresell/',
  slugPath: 'salesinvoice',
  endpoint: '/api/is-sales-invoice',
  scope: ['business', 'location', 'finYear'],
  pager: 'numbered',
  sortable: true,
  nowrapHead: true,
  actionIcons: (row) => {
    const einvStatus = row?.statutory?.einvoice?.status || '';
    const ewbStatus = row?.statutory?.ewayBill?.status || '';
    const blocked = ['accepted', 'partially_accepted'].includes(row?.receivingStatus)
      || Boolean(row?.statutory?.einvoice?.irn)
      || Boolean(row?.statutory?.ewayBill?.ewbNo)
      || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(einvStatus)
      || ['GENERATED', 'CANCELLED', 'RECONCILIATION_REQUIRED', 'PROCESSING'].includes(ewbStatus);
    return blocked ? ['view', 'print'] : ['view', 'print', 'delete'];
  },
  deleteDialog: {
    title: 'Delete Inter Store Sales Invoice?',
    confirmLabel: 'Delete Invoice',
    message: (row) => (
      `Delete ${row?.invoiceNo || 'this Sales Invoice'}? This releases the linked Delivery Challan quantities back for invoicing. `
      + 'Deletion is blocked if an E-Invoice IRN / E-Way Bill exists, if the branch already accepted the invoice, or if a Sales Return / Debit Note references it.'
    ),
  },
  viewModalRender: (row, _labels, close) => <StoreTradeDocument kind="invoice" id={row._id} onClose={close} />,
  printHref: (r) => '/admin/transaction/interstoresell/salesinvoice/print/' + r._id,
  summaryCards: [
    { k: 'count', label: 'Total Invoices' },
    { k: 'totalQty', label: 'Total Qty', f: 'amount' },
    { k: 'netValue', label: 'Total Value', f: 'amount' },
  ],
  filters: [
    { k: 'toLocationId', label: 'Buying Store', type: 'ref', ref: 'companylocations', placeholder: 'Select Store' },
    { k: 'startDate', label: 'Start Date', type: 'date' },
    { k: 'endDate', label: 'End Date', type: 'date' },
  ],
  columns: [
    {
      k: 'statutory',
      t: 'Statutory Docs',
      value: (r) => {
        const einv = r.statutory?.einvoice?.irn || r.statutory?.einvoice?.status || 'PENDING';
        const ewb = r.statutory?.ewayBill?.ewbNo || r.statutory?.ewayBill?.status || 'PENDING';
        return `E-Inv: ${einv} | EWB: ${ewb}`;
      },
      render: (r) => <InterStoreStatutoryActions id={r._id} initialSummary={r.statutory} compact />,
    },
    { k: 'invoiceNo', t: 'Invoice No' },
    { k: 'invoiceDate', t: 'Invoice Date', f: 'date' },
    { k: 'locationId', t: 'From Store', f: 'ref' },
    { k: 'toLocationId', t: 'To Store', f: 'ref' },
    { k: 'customerName', t: 'Buying Customer' },
    {
      k: 'deliveryChallanNos',
      t: 'DC No(s)',
      value: (r) => (r.deliveryChallanNos || []).join(', ') || '-',
    },
    { k: 'taxableValue', t: 'Taxable Value', f: 'amount' },
    { k: 'igstTotal', t: 'IGST', f: 'amount' },
    { k: 'cgstTotal', t: 'CGST', f: 'amount' },
    { k: 'sgstTotal', t: 'SGST', f: 'amount' },
    { k: 'netValue', t: 'Net Value', f: 'amount' },
  ],
};

export default function StoreSalesInvoiceListPage() {
  return <ListView cfg={CONFIG} />;
}

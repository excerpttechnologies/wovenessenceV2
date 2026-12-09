/* Supplier Outstanding Report - spec.

   What you still owe each supplier.

     Total Due = purchase documents - debit notes

   Purchase documents are the GRCs (goods receipts) that have not been turned
   into a Purchase Invoice, plus the Purchase Invoices themselves - see the
   route for why counting both without that test bills a GRC twice.

   Tabs sit ABOVE the filter card here, matching the deployed screen, because
   each tab is a different question rather than a different view of one answer.

   PAYMENTS ARE NOT NETTED OFF - see the note at the top of
   app/api/reports/supplier-outstanding/route.js for why, and what to change
   if you want the settled position instead. */

export const REPORT = {
  slug: 'supplier-outstanding',
  title: 'Supplier Outstanding Report',
  subtitle: 'What you still owe each supplier, and the documents behind it.',
  filterTitle: 'Summary Filters',
  filterLayout: 'grid',
  exportAll: true,
  hint: 'One row per supplier, netting outstanding invoices against debit notes.',
  tabsPosition: 'top',
  perPage: 15,
  /* the report's own Location filter says All Locations -> the top-bar
     location is not applied on top of it */
  locationAll: true,

  filters: [
    { k: 'location', label: 'Business Location', type: 'ref', ref: 'companylocations', all: 'All Locations' },
    { k: 'fromDate', label: 'Date From', type: 'date', req: true, def: '-1month' },
    { k: 'toDate', label: 'Date To', type: 'date', req: true, def: 'today' },
    { k: 'supplierId', label: 'Supplier', type: 'ref', ref: 'supplier', multi: true, all: 'All Suppliers' },
    { k: 'cityGroupId', label: 'City Group', type: 'ref', ref: 'citygroup', all: 'All City Groups' },
    { k: 'city', label: 'City', type: 'city', dependsOn: 'cityGroupId', dependsParam: 'cityGroupId', placeholder: 'Type city' },
  ],

  tiles: [
    { k: 'totalSuppliers', label: 'Total Suppliers', icon: 'users', cls: 'bg-[#a9dfe8]', f: 'count' },
    { k: 'outstandingPi', label: 'Total Outstanding PI', icon: 'file', cls: 'bg-[#f4a7bb]' },
    { k: 'outstandingDn', label: 'Total Outstanding DN', icon: 'back', cls: 'bg-[#e3c765]' },
    { k: 'grandTotalDue', label: 'Grand Total Due', icon: 'register', cls: 'bg-[#90ddc4]' },
  ],

  tabs: [
    {
      k: 'summary',
      label: 'Supplier-wise Summary',
      sections: [{
        key: 'summary',
        title: 'Supplier-wise Summary',
        totalsRow: true,
        columns: [
          { k: 'supplier', t: 'Supplier' },
          { k: 'outstandingPi', t: 'Outstanding Purchase Invoice', f: 'amount', total: true },
          { k: 'outstandingDn', t: 'Outstanding Debit Note', f: 'amount', total: true },
          { k: 'totalDue', t: 'Total Due', f: 'amount', total: true },
        ],
      }],
    },
    {
      k: 'detailed',
      label: 'Detailed',
      sections: [{
        key: 'detailed',
        title: 'Detailed',
        totalsRow: true,
        columns: [
          { k: 'supplier', t: 'Supplier' },
          { k: 'docType', t: 'Document' },
          { k: 'docNo', t: 'Doc No' },
          { k: 'date', t: 'Date', f: 'date' },
          { k: 'amount', t: 'Amount', f: 'amount', total: true },
          /* no payment document exists in this database - see the route */
          { k: 'paid', t: 'Paid / Adjusted', f: 'amount', total: true },
          { k: 'balance', t: 'Balance', f: 'amount', total: true },
        ],
      }],
    },
  ],
};

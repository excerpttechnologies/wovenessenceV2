/* Item Stock Report - spec.

   Opening, inward, outward and closing stock, four ways.

   HOW THE NUMBERS ARE DERIVED. Every stock event is recorded in the movement
   ledger (models/StockMovement.js) as it happens, so:

     opening  net of every movement before the window
     inward   positive movements inside it
     outward  negative movements inside it
     close    opening + inward - outward

   The received / transferred / sold / returned columns are the same
   movements split by what caused them, so a figure can be traced to the
   documents behind it rather than only totalled.

   (This report previously had to infer all of that - there was no ledger, and
   its own note recorded that outward always read 0.00 and closing stock
   therefore equalled everything ever received.) */

/* the five movement columns every tab shows */
const MOVEMENT = [
  { k: 'open', t: 'Open Qty', f: 'amount', total: true },
  { k: 'inward', t: 'Inward Qty', f: 'amount', total: true },
  { k: 'outward', t: 'Outward Qty', f: 'amount', total: true },
  { k: 'closeQty', t: 'Close Qty', f: 'amount', total: true },
  { k: 'closeValue', t: 'Close Value', f: 'amount', total: true },
];

/* where the movement came from - shown on the item-level tabs, where a
   single figure is not enough to act on */
const BREAKDOWN = [
  { k: 'received', t: 'Received', f: 'amount', total: true },
  { k: 'transferredIn', t: 'Transfer In', f: 'amount', total: true },
  { k: 'transferredOut', t: 'Transfer Out', f: 'amount', total: true },
  { k: 'sold', t: 'Sold', f: 'amount', total: true },
  { k: 'returned', t: 'Returned', f: 'amount', total: true },
  { k: 'adjusted', t: 'Adjusted', f: 'amount', total: true },
  { k: 'rate', t: 'Avg Rate', f: 'amount' },
];

export const REPORT = {
  slug: 'item-stock',
  title: 'Item Stock Report',
  subtitle: 'Opening, inward, outward and closing stock reconciled in IST (PC & MTR separated).',
  filterTitle: 'Item Stock Report Filters',
  hint: 'Close Qty = Open Qty + Inward Qty − Outward Qty. All outward figures are shown as positive quantities across all tabs.',
  exportAll: true,
  perPage: 15,
  /* The Location filter offers All Locations, and choosing it overrides the
     top-bar location rather than falling back to it. */
  locationAll: true,

  filters: [
    { k: 'location', label: 'Business Location', type: 'ref', ref: 'companylocations', all: 'All Locations', always: true },
    { k: 'fromDate', label: 'Date From', type: 'date', req: true, def: 'today' },
    { k: 'toDate', label: 'Date To', type: 'date', req: true, def: 'today' },
    /* a parent group also covers its children (ProductGroup.parentId) */
    { k: 'subGroupId', label: 'Item Group', type: 'ref', ref: 'product/group', multi: true, all: 'All Groups', always: true },
    { k: 'uom', label: 'UOM', type: 'select', all: 'All UOM', always: true, opts: [
      { v: 'PC', l: 'PC' },
      { v: 'MTR', l: 'MTR' },
    ] },
    { k: 'stockStatus', label: 'Stock Filter', type: 'select', all: 'All Items', always: true, opts: [
      { v: 'in_stock', l: 'In Stock (> 0)' },
      { v: 'moved', l: 'Moved in Period' },
      { v: 'zero', l: 'Zero Stock (= 0)' },
      { v: 'negative', l: 'Negative Stock (< 0)' },
    ] },
    { k: 'movementType', label: 'Movement Event', type: 'select', all: 'All Events', always: true, opts: [
      { v: 'GRC_IN', l: 'GRC In' },
      { v: 'TRANSFER_IN', l: 'Transfer In' },
      { v: 'TRANSFER_OUT', l: 'Transfer Out' },
      { v: 'POS_OUT', l: 'POS Sale' },
      { v: 'POS_RETURN_IN', l: 'POS Return' },
      { v: 'ECOM_OUT', l: 'Ecommerce Out' },
      { v: 'ADJUST_IN', l: 'Adjust In' },
      { v: 'ADJUST_OUT', l: 'Adjust Out' },
      { v: 'GRC_VOID', l: 'GRC Void / Return' },
      { v: 'TRANSFER_RETURN_IN', l: 'Transfer Return In' },
      { v: 'TRANSFER_RETURN_OUT', l: 'Transfer Return Out' },
    ] },
    { k: 'itemSearch', label: 'Item Code / Name', type: 'text', placeholder: 'Code or name', always: true },
  ],

  tiles: [
    /* Row 1: Groups + Opening & Inward (PC / MTR separated) */
    { k: 'totalGroups', label: 'Total Groups', icon: 'grid', cls: 'bg-[#e0f2fe] text-[#0c4a6e]', f: 'count' },
    { k: 'openPc', label: 'Open (PC)', icon: 'box', cls: 'bg-[#fce7f3] text-[#831843]' },
    { k: 'openMtr', label: 'Open (MTR)', icon: 'box', cls: 'bg-[#fdf2f8] text-[#9d174d]' },
    { k: 'inwardPc', label: 'Inward (PC)', icon: 'plus', cls: 'bg-[#d1fae5] text-[#065f46]' },
    { k: 'inwardMtr', label: 'Inward (MTR)', icon: 'plus', cls: 'bg-[#ecfdf5] text-[#047857]' },
    /* Row 2: Outward & Closing (PC / MTR separated) + Valuation */
    { k: 'outwardPc', label: 'Outward (PC)', icon: 'shuffle', cls: 'bg-[#fee2e2] text-[#991b1b]' },
    { k: 'outwardMtr', label: 'Outward (MTR)', icon: 'shuffle', cls: 'bg-[#fef2f2] text-[#b91c1c]' },
    { k: 'closePc', label: 'Close (PC)', icon: 'bag', cls: 'bg-[#fef3c7] text-[#92400e]' },
    { k: 'closeMtr', label: 'Close (MTR)', icon: 'bag', cls: 'bg-[#fffbeb] text-[#b45309]' },
    { k: 'closeValue', label: 'Close Value (₹)', icon: 'register', cls: 'bg-[#ede9fe] text-[#5b21b6]' },
    /* Row 3: Movement Breakdown */
    { k: 'receivedQty', label: 'Received (GRC)', icon: 'box', cls: 'bg-[#dcfce7] text-[#166534]' },
    { k: 'transferredInQty', label: 'Transfer In', icon: 'shuffle', cls: 'bg-[#e0f2fe] text-[#075985]' },
    { k: 'transferredOutQty', label: 'Transfer Out', icon: 'shuffle', cls: 'bg-[#ffedd5] text-[#9a3412]' },
    { k: 'soldQty', label: 'Sold', icon: 'cart', cls: 'bg-[#dbeafe] text-[#1e40af]' },
    { k: 'returnedQty', label: 'Returned', icon: 'undo', cls: 'bg-[#ffe4e6] text-[#9f1239]' },
  ],

  tabs: [
    {
      k: 'groupwise',
      label: 'Group Wise Summary',
      sections: [{
        key: 'groupwise',
        title: 'Group Wise Summary',
        totalsRow: true,
        columns: [
          { k: 'location', t: 'Location Name' },
          { k: 'group', t: 'Group Name' },
          ...MOVEMENT,
        ],
      }],
    },
    {
      k: 'detailed',
      label: 'Group Wise Detailed',
      sections: [{
        key: 'detailed',
        title: 'Group Wise Detailed',
        totalsRow: true,
        columns: [
          { k: 'location', t: 'Location Name' },
          { k: 'group', t: 'Group Name' },
          { k: 'code', t: 'Item Code' },
          { k: 'itemName', t: 'Item Name' },
          { k: 'uom', t: 'UOM' },
          ...MOVEMENT,
          ...BREAKDOWN,
        ],
      }],
    },
    {
      k: 'itemwise',
      label: 'Item Wise Summary',
      sections: [{
        key: 'itemwise',
        title: 'Item Wise Summary',
        totalsRow: true,
        columns: [
          { k: 'code', t: 'Item Code' },
          { k: 'itemName', t: 'Item Name' },
          { k: 'group', t: 'Group Name' },
          { k: 'uom', t: 'UOM' },
          ...MOVEMENT,
          ...BREAKDOWN,
        ],
      }],
    },
    {
      /* Barcode-level history: every event in the window, newest first.
         This is the "barcode-wise movement" and "transaction history" view -
         it answers where one specific piece went, which a rolled-up quantity
         never can. */
      k: 'movementwise',
      label: 'Barcode Movements',
      sections: [{
        key: 'movementwise',
        title: 'Barcode Movements',
        columns: [
          { k: 'at', t: 'Date / Time', f: 'datetime' },
          { k: 'type', t: 'Event' },
          { k: 'barcodeNo', t: 'Barcode' },
          { k: 'code', t: 'Item Code' },
          { k: 'itemName', t: 'Item Name' },
          { k: 'uom', t: 'UOM' },
          { k: 'inwardQty', t: 'Inward', f: 'amount', total: true },
          { k: 'outwardQty', t: 'Outward', f: 'amount', total: true },
          { k: 'qty', t: 'Net Qty', f: 'amount', total: true },
          { k: 'from', t: 'From' },
          { k: 'to', t: 'To' },
          { k: 'refNo', t: 'Document' },
          { k: 'reason', t: 'Reason' },
          { k: 'user', t: 'User' },
        ],
      }],
    },
  ],
};

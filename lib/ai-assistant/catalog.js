/* ERP data catalog for the assistant's dynamic query tool.

   This is the allow-list the model is allowed to query dynamically. It is
   deliberately a curated catalog, not a schema dump: every entry names the
   collection, its date field, the numeric fields that may be summed or
   averaged, the text fields that may be grouped or filtered, and reference
   fields whose ids are resolved to names for display.

   Safety properties:
     - Only these collections can ever be read through queryERPData.
     - Only the declared numeric fields can be aggregated; only declared
       group-by keys can bucket rows; only declared text fields accept an
       equality filter.
     - The runner always ANDs the session's authorised businessIds (and
       locationIds where the collection carries them) into the match - the
       model cannot widen scope.
     - Everything is read-only aggregation with a row cap.

   Adding a collection here is the supported way to widen dynamic coverage;
   it is a code-reviewed allow-list, not runtime schema discovery. */

import PosInvoice from '@/models/PosInvoice';
import SalesInvoice from '@/models/SalesInvoice';
import PosReturn from '@/models/PosReturn';
import SalesReturn from '@/models/SalesReturn';
import PurchaseInvoice from '@/models/PurchaseInvoice';
import Grc from '@/models/Grc';
import Grt from '@/models/Grt';
import Voucher from '@/models/Voucher';
import StockMovement from '@/models/StockMovement';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { Customer, Supplier } from '@/lib/contacts';
import Item from '@/models/Item';

export const COLLECTIONS = {
  posinvoice: {
    model: PosInvoice,
    label: 'POS invoices',
    dateField: 'date',
    fallbackDateField: 'createdAt',
    scopeField: 'businessId',
    locationField: 'locationId',
    numbers: {
      totalAmount: 'Bill total', paid: 'Amount paid', sellDue: 'Amount due',
      shipping: 'Shipping', roundOff: 'Round off', loyaltyAmount: 'Loyalty value',
    },
    texts: {
      invoiceNo: 'Invoice number', salesChannel: 'Sales channel',
      billingType: 'Billing type', paymentStatus: 'Payment status', exempted: 'Tax exemption',
    },
    refs: { customerId: 'customer', counterId: 'counter' },
    snapshot: true,
  },
  salesinvoice: {
    model: SalesInvoice,
    label: 'Sales invoices',
    dateField: 'createdAt',
    scopeField: 'businessId',
    locationField: 'locationId',
    numbers: { netValue: 'Net value', taxableValue: 'Taxable value' },
    texts: {
      salesInvoiceNo: 'Invoice number', salesChannel: 'Sales channel',
      customerGstn: 'Customer GSTIN', deliveryChallanNo: 'Delivery challan',
    },
    refs: { customerId: 'customer' },
    snapshot: true,
  },
  posreturn: {
    model: PosReturn,
    label: 'POS returns',
    dateField: 'date',
    fallbackDateField: 'createdAt',
    scopeField: 'businessId',
    locationField: 'locationId',
    numbers: {
      totalAmount: 'Return total', taxableAmount: 'Taxable amount',
      taxAmount: 'Tax amount', refundAmount: 'Refund amount',
    },
    texts: {
      invoiceNo: 'Invoice number', refundMode: 'Refund mode',
      paymentStatus: 'Payment status', reason: 'Reason',
    },
    refs: { customerId: 'customer', parentInvoiceId: 'invoice' },
    snapshot: true,
  },
  salesreturn: {
    model: SalesReturn,
    label: 'Sales invoice returns',
    dateField: 'returnDate',
    fallbackDateField: 'createdAt',
    scopeField: 'businessId',
    locationField: 'locationId',
    numbers: {},
    texts: { salesReturnNo: 'Return number', salesChannel: 'Sales channel' },
    refs: { customerId: 'customer' },
    snapshot: true,
  },
  purchaseinvoice: {
    model: PurchaseInvoice,
    label: 'Purchase invoices',
    dateField: 'purchaseDate',
    fallbackDateField: 'createdAt',
    scopeField: 'businessId',
    locationField: 'locationId',
    numbers: {
      totalPayable: 'Total payable', netPurchaseAmt: 'Net purchase',
      taxableValue: 'Taxable value', igstTotal: 'IGST', cgstTotal: 'CGST',
      sgstTotal: 'SGST', totalQuantity: 'Total quantity',
    },
    texts: { purchaseInvoiceNo: 'Invoice number' },
    refs: { supplierId: 'supplier' },
    snapshot: true,
  },
  grc: {
    model: Grc,
    label: 'Goods receipt challans',
    dateField: 'grcDate',
    fallbackDateField: 'createdAt',
    scopeField: 'businessId',
    locationField: 'locationId',
    numbers: {
      netAmount: 'Net amount', totalAmount: 'Total amount',
      taxable: 'Taxable', gst: 'GST', totalQuantity: 'Total quantity',
    },
    texts: { grcNumber: 'GRC number' },
    refs: { supplierId: 'supplier' },
    snapshot: true,
  },
  grt: {
    model: Grt,
    label: 'Goods return challans',
    dateField: 'grtDate',
    fallbackDateField: 'createdAt',
    scopeField: 'businessId',
    locationField: 'locationId',
    numbers: { netAmount: 'Net amount', taxable: 'Taxable', gst: 'GST' },
    texts: { grtNo: 'GRT number' },
    refs: { supplierId: 'supplier' },
    snapshot: true,
  },
  voucher: {
    model: Voucher,
    label: 'Payment and receipt vouchers',
    dateField: 'voucherDate',
    scopeField: 'businessId',
    locationField: 'locationId',
    numbers: { totalAmount: 'Voucher amount' },
    texts: { type: 'Voucher type', voucherNo: 'Voucher number' },
    refs: {},
    snapshot: true,
  },
  stockmovement: {
    model: StockMovement,
    label: 'Stock movements',
    dateField: 'at',
    scopeField: 'businessId',
    locationField: null, /* movements span from/to locations; scope by business only */
    numbers: { qty: 'Quantity moved' },
    texts: {
      type: 'Movement type', barcodeNo: 'Barcode', itemCode: 'Item code',
      itemName: 'Item name', refNo: 'Document number', reason: 'Reason',
      userName: 'User',
    },
    refs: {},
    snapshot: true,
  },
  barcodelabel: {
    model: BarcodeLabel,
    label: 'Barcode stock rows (current position)',
    dateField: null, /* a snapshot, not a dated ledger */
    scopeField: 'currentBusinessId',
    locationField: 'currentLocationId',
    numbers: { qtyNum: 'Quantity on hand' },
    texts: {
      status: 'Stock status', itemCode: 'Item code', itemName: 'Item name',
      barcodeNo: 'Barcode', supplierId: 'Supplier id', uomType: 'UOM',
    },
    refs: { supplierId: 'supplier' },
    snapshot: true,
  },
  customer: {
    model: Customer,
    label: 'Customers',
    dateField: 'createdAt',
    scopeField: 'businessId',
    locationField: null,
    numbers: {},
    texts: { businessName: 'Business name', businessType: 'Business type' },
    refs: {},
    snapshot: false,
  },
  supplier: {
    model: Supplier,
    label: 'Suppliers',
    dateField: 'createdAt',
    scopeField: 'businessId',
    locationField: null,
    numbers: {},
    texts: { businessName: 'Business name' },
    refs: {},
    snapshot: false,
  },
  item: {
    model: Item,
    label: 'Item master',
    dateField: 'createdAt',
    scopeField: 'businessId',
    locationField: null,
    numbers: {},
    texts: { itemCode: 'Item code', itemName: 'Item name', hsnCode: 'HSN' },
    refs: {},
    snapshot: false,
  },
};

export const COLLECTION_KEYS = Object.keys(COLLECTIONS);

/* Group-by keys the runner understands. `month`/`day` bucket the date
   field; the rest are plain field paths (refs are resolved to names). */
export const GROUP_BY = [
  'none', 'month', 'day', 'businessId', 'locationId', 'salesChannel',
  'type', 'status', 'supplierId', 'customerId', 'counterId', 'itemCode',
  'invoiceNo', 'voucherNo', 'reason', 'paymentStatus', 'refundMode',
  'billingType', 'uomType', 'userName',
];

/* Map a group-by key onto the catalog entry it needs. Fields that exist on
   several collections are only offered when the chosen collection declares
   them (as a number for metrics, a text for filters/group-by). */
export function collectionOf(key) {
  return COLLECTIONS[String(key || '').toLowerCase()] || null;
}

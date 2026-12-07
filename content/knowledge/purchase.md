---
title: Purchase: GRC, purchase invoices, GRT and debit notes
module: purchase
source: content/knowledge/purchase.md
tags: purchase, grc, goods receipt challan, purchase invoice, grt, goods return note, debit note, supplier
---

# Purchase

## The document flow

1. **Goods Receipt Challan (GRC)** records goods arriving from a supplier.
2. **Purchase Invoice** picks up unconverted GRCs for that supplier and books the
   payable.
3. **Goods Return Note (GRT)** records goods going back to the supplier.
4. **Debit Note** picks up unconverted GRTs for that supplier and carries the
   value back.

GRC and GRT move stock. Purchase Invoice and Debit Note carry money and appear on
Ledger Transactions.

## Raising a GRC

Purchase > Goods Receipt Challan. There are two ways to get one:

- The **ADD** form captures the header and lines.
- **Inventory > Barcode Generation** creates the GRC and its barcode rows
  together. This is the path that also creates stock.

Capture the supplier, document date, stock point or location, supplier bill
number and the item lines with quantity, purchase rate, discount, GST and
charges. The row Action menu offers **Edit**, **Barcode Print** and **GRC Print**.

## Turning a GRC into a Purchase Invoice

Purchase > Purchase Invoice > ADD. Pick the supplier; the GRC List shows that
supplier's challans that have not yet been invoiced. Tick one or more.

Once invoiced, a GRC drops out of the unconverted list. The invoice writes its
Taxable, Total Quantity, GST and Net Amount back onto the GRC, split pro-rata
when several GRCs are merged.

Line arithmetic:

```
Discount     = Purchase Rate x Discount %
Final Rate   = Rate - Discount - R.Off Discount
Before Tax   = Final Rate x QTY
GST          = per slab (IGST, or CGST + SGST for intra-state)
Net          = Before Tax + GST
```

The tax split follows the GSTIN state codes: same state gives CGST + SGST,
different states give IGST.

## Returning goods to a supplier

Two steps:

1. **Purchase > Goods Return Note** records the goods going back and voids the
   stock.
2. **Purchase > Debit Note** picks up unconverted GRTs for that supplier and
   carries the value.

The Debit Note is what appears on Ledger Transactions, because it is the document
that carries money.

## Purchase terms and charges

Purchase charge and term masters live under Masters. Charges (freight, packing,
etc.) are added on the purchase document and included in the payable according to
the document layout. Purchase rate codes can print a purchase rate in encoded
form on a barcode label.

## What a purchase document refuses to do

A GRC that has been consumed downstream is locked. Editing or deleting it returns
409 until the downstream document is deleted, which releases what it claimed.
Numbers are issued through Doc Setup and fall back to a bare number if no row
exists for the business and financial year.

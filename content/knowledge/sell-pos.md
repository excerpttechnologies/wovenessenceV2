---
title: Sell, delivery challans, POS and customer returns
module: sales
source: content/knowledge/sell-pos.md
tags: sell, delivery challan, sales invoice, pos, till, counter, return, credit note, customer
---

# Sell and POS

## Delivery Challan to Sales Invoice

Sell > Delivery Challan records goods leaving. Sell > Sales Invoice then picks up
that customer's unconverted challans and consolidates them.

- The challan list on the invoice is filtered by the customer selected, so only
  that customer's challans appear.
- A challan that has been invoiced drops out of the unconverted list.
- Unit rate comes from the item's **RSP Price**. If RSP is missing, every line is
  `0.00` and all totals stay zero.

## POS till

Sell > POS opens a full-screen till with no sidebar or top bar.

- Scan or type into the product box and press **Enter**, **F9** or **Tab** to add
  a line.
- Scanning the same barcode again adds one to the existing line.
- **Counter** comes from Masters > Cash Counter Master.
- **Sales Person** comes from the agent list.
- Payment is captured on the payment screen; the printed invoice uses the POS
  footer template selected for the counter.

POS sales write `POS_OUT` movements, so the barcode moves to `SOLD` and the stock
ledger records the sale.

## POS Return

Sell > POS Return handles refunds of sold items. A return writes
`POS_RETURN_IN`, puts the quantity back on the barcode and increments the
matching sale's returned quantity. A partial return keeps the remainder sold.

The POS Credit Note report lists credit notes produced by POS returns.

## Customer returns without POS

1. **Sell > Sales Return** records goods coming back.
2. **Sell > Credit Note** picks up unconverted sales returns for that customer.

Both appear on Ledger Transactions as a credit against the customer. The Sales
Return moves stock; the Credit Note carries the money.

## Known gaps in the till

**Hold**, **Multiple Pay** and **Recent Transactions** render but do not persist
anything. Do not rely on them to park a sale.

## Printing

Delivery challans and POS invoices have print screens. The challan print supports
Qty / PC / MTR summaries and detailed or non-detailed formats. PDF output uses
the browser print dialog; the project has no server-side PDF renderer.

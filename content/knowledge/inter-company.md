---
title: Inter Company Sell, consignment and stock movement between businesses
module: sales
source: content/knowledge/inter-company.md
tags: inter company, ic, consignment, auto purchase, branch transfer, gstin, igst, cgst, e-invoice
---

# Inter Company Sell

## What it is

Inter Company Sell moves goods between two of your own businesses and carries the
paperwork that follows. The top-bar business selector is "which branch am I
standing in" - half of this flow is switching it. If a list looks empty, check the
selected business first.

The current menu is:

1. **Consignment Given** - the sender's delivery challan.
2. **Consignment Receive** - the receiving branch accepts the goods.
3. **Sales Invoice** - picks up unconverted challans for the destination and
   prints as a Tax Invoice.

Earlier Auto Purchases Received / Return and Sales Return screens still exist for
records already raised on them. On receipt, the receiver gets barcode rows under
its own business, because POS can only sell rows scoped to its own business. A
batch row is split: the transferred quantity lands at the receiver and the
remainder stays at the sender.

## Stock movements

- Sending a challan writes `TRANSFER_OUT` for each source row drawn from. A row
  emptied by the transfer becomes `IN_TRANSIT`.
- Receiving creates receiver-side barcode rows and writes `TRANSFER_IN` for each.
- A return writes `TRANSFER_RETURN_IN` at the sender and removes the returned
  quantity from the receiver's rows.
- Receiving is idempotent on the source barcode plus challan, so a double submit
  cannot create the same stock twice.

## GST: IGST versus CGST + SGST

The first two digits of the two GSTINs are state codes.

- Same state code: intra-state, split into CGST + SGST.
- Different state code: inter-state, charged as IGST.

On an inter-company document the two businesses' GSTINs are compared; on a stock
transfer the two locations' GSTINs are compared. The printed invoice switches its
column layout to match.

## Why a document is locked (409)

Once a document has been consumed downstream it locks, because the downstream
document copied its lines:

- Editing or deleting a delivery challan that is on a sales invoice returns 409.
- Deleting a sales invoice the other branch has received returns 409.
- Receiving an invoice twice, or accepting a return twice, returns 409.
- Receiving an invoice not addressed to you returns 403.
- Reversing a receipt whose GRC is already on a purchase invoice returns 409.

Deleting the downstream document releases what it claimed, so nothing is
stranded. A 409 saying "refresh and try again" is a lost race between two users;
refresh and repeat.

## Profit-sharing transfer rate

When the receiving customer contact has `priceList: 'ON Profit Sharing'`, each
challan line snapshots a transfer rate of:

```
netCost + (assessableValue - netCost) x sharePct / 100
```

On receipt, the receiver-side barcode row's purchase rate and net values are set
from that saved transfer rate. Returns always use the original saved snapshot, so
later rate changes do not rewrite history.

## E-invoice fields

The invoice model has fields for IRN, Ack No, Ack Date and a QR data URI, but
nothing in this project calls an IRP. The printed invoice is a plain Tax Invoice
and omits those lines. They appear automatically if a real integration writes
them.

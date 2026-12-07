---
title: Stock transfers between locations and inter-store sell
module: inventory
source: content/knowledge/stock-transfers.md
tags: stock transfer, transfer, location, in transit, receive, return, inter store, packet, despatch
---

# Stock transfers

## What a stock transfer is

A stock transfer moves goods between two locations of the **same business**. If
the goods change owner, use Inter Company Sell instead. If they only change
shelf, this is the module.

Stock Transfers > Stock Transfer is the barcode-driven screen: scan the units
out, receive them in, and return or bill them from the same document.

## Raising a transfer

1. Choose the source location and the destination location. They must differ.
2. Scan or search the barcodes to move. Only units that are `IN_STOCK` at the
   source can be selected.
3. Submit. The transfer writes `TRANSFER_OUT` at the source and `TRANSFER_IN` at
   the destination.

The simplified workflow receives the units as part of the same transaction, so a
transfer created on this screen normally ends `RECEIVED` with the units
`IN_STOCK` at the destination.

## Pending transfers, returns and cancellation

- A transfer that has not been received leaves the units `IN_TRANSIT`. The
  destination can receive it from the transfer screen, which writes
  `TRANSFER_IN`.
- The destination can return units to the source; that writes
  `TRANSFER_RETURN_OUT` and leaves them `RETURN_IN_TRANSIT` until the source
  accepts the return, which writes `TRANSFER_RETURN_IN`.
- An unreceived transfer can be cancelled. Cancelling brings the units back to
  the source and records `TRANSFER_RETURN_IN`.
- A unit in transit cannot be sold, transferred again or written off.

## Rules the server enforces

- Source and destination must differ.
- A transfer must have at least one line.
- Only units that are actually available at the source can be despatched; this is
  re-checked at write time.
- A fully received transfer cannot be cancelled.
- Two people receiving at once: the loser is rolled back with a 409.
- A unit can only be sold once, because barcode state changes are guarded
  updates. A lost race returns `MOVEMENT_CONFLICT` naming the barcodes that did
  not commit.

## Old three-stage screens

The earlier document flow - Transfer Stock Packet, Transfer Stock Location and
Transfer Stock Received - still exists for records already raised on it:

1. **Packet** boxes goods at the source and gets a packet number.
2. **Location** consolidates packets into a despatch.
3. **Received** accepts the despatch at the destination.

A packet alone never reaches the Received page; it is goods boxed, not goods
sent. For new transfers use the barcode-driven Stock Transfer screen.

## INTER STORE SELL

The **INTER STORE SELL** menu holds Delivery Challan, Sales Invoice, Received
Debit Note and Sales Return for a store-to-store sale where the receiving store
is billed. It uses the same stock movement engine (`TRANSFER_OUT`,
`TRANSFER_IN` and the return types) as a stock transfer, but adds the sales
documents around it.

## E-commerce stock transfer

**E-commerce > Direct Stock Transfer** uses the same transfer engine as Stock
Transfers. It is not a separate inventory path. An e-commerce despatch currently
records `TRANSFER_OUT`; the reserved `ECOM_OUT` movement type is defined but no
writer emits it yet.

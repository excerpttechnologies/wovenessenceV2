---
title: Inventory, barcodes, stock adjustment and stock movement
module: inventory
source: content/knowledge/inventory-barcodes.md
tags: barcode, generation, label, stock, adjustment, movement, ledger, print, scan, unique, batch
---

# Inventory and barcodes

## How stock is represented

Two records work together:

- A **barcode row** (`barcodeLabel`) is one unit or one batch line. It holds the
  current status (`IN_STOCK`, `IN_TRANSIT`, `RETURN_IN_TRANSIT`, `SOLD`, `VOID`,
  `HISTORY`, `MERGED`), the current location, the business and the quantity.
- A **stock movement** row (`stockmovement`) is the append-only history of every
  event that changed a barcode: received, transferred, sold, returned, adjusted,
  split or merged.

Stock reports read the movement ledger; the barcode row is the current balance.
A module that changes a barcode's status directly, without writing a movement, is
a bug.

## Generating barcodes and receiving stock

Inventory > Barcode Generation is where stock comes from. It writes a GRC plus
the barcode rows, and those barcode rows are the stock every other screen reads.

1. Type an Item Code and press Enter; the item master fills the row.
2. Choose **UNIQUE** (one barcode per piece, split into that many rows) or
   **BATCH** (one barcode for the whole lot, a single row).
3. Enter QTY and press Enter.
4. Fill the shared fields - UOM, HSN, Purchase Rate, GST % and prices. They
   propagate live to every row in the group.
5. Choose **Generate All Barcodes**, then **Submit**.

Generation reads the Barcode Setting whose Effective and Expiry window covers
today, and pushes the advanced serial back onto that setting, so numbering
survives a page reload.

## Printing labels

Inventory > Print Label, or **Barcode Print** from a GRC. Labels render with
JsBarcode bundled into the app, so there is no CDN call to fail.

Label sizes come from Masters > Barcode Label Settings, a choice table over the
seeded catalog: tick the sizes you use and mark one Default. Split barcode
settings control how a barcode number is divided into its parts.

## Barcode Item

Inventory > Barcode Item is a read-only list of generated barcode rows joined
back to the GRC that produced them. Filter by group, item, RSP range, cost range
or barcode range.

## Scanning on entry screens

In any "Enter item code" box, press **Enter**, **F9** or **Tab** to add the item;
the box must have focus. Scanning a code already on the grid adds one to that
line instead of creating a duplicate row.

A scan fails with "No GRC item found" when the item has never been received
through a GRC, because there is no barcode row for it. Receive it first at
Inventory > Barcode Generation.

## Stock Adjustment

Inventory > Stock Adjustment records a correction that is not a normal sale or
purchase. Pick a reason (Lost, Damaged, Expired, Theft, Other), a date and a
stock point, then add lines under the **Stock Addition** or **Stock Subtraction**
tab.

Adjustments write `ADJUST_IN` or `ADJUST_OUT` movements, so they appear on the
stock movement ledger and in opening / inward / outward / closing figures. A line
may name a barcode or only an item and quantity; a quantity-level line still
changes the quantity on hand.

## Stock movement and current position

- **Reports > Stock Movement** reads the ledger by day, event type, location,
  barcode or document. It shows received, transferred out and in, sold, returned
  and net quantities.
- **Reports > Item Stock** computes opening, inward, outward and closing from the
  ledger for a chosen window.
- **Reports > Stock Summary** answers "stock as on a date". For a past date it
  resolves each barcode's last movement at or before that date.
- **Reports > Master Stock Report** is the operational stock list, and each
  barcode links to its report detail.
- **Reports > Barcode Report** shows one barcode's detail and its running
  balance trail.

The ledger starts on the date it was installed. A window before that is reported
as partial rather than showing a confident zero. `npm run backfill:history`
reconstructs movements from existing dated documents; add `:apply` to write them.

## Split and merge

- **Tools > Barcode Split** divides one barcode into child barcodes; finalising
  writes `SPLIT_OUT` for the original and `SPLIT_IN` for each child. A draft
  reserves numbers but moves no stock.
- **Tools > Barcode Merge** combines source barcodes into one; finalising writes
  `MERGE_OUT` for each source and `MERGE_IN` for the merged unit.
- Cancelling a split or merge reverses it, and is refused if a child or source has
  already moved or been billed.

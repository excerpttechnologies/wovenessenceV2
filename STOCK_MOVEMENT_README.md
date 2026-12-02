# Stock Movement — how the inventory ledger works

This is the reference for stock movement in this ERP: what a movement is, who
writes one, how the barcode's current state stays in step, what every number on
the reports means, and how to add a new kind of movement without breaking the
audit trail.

It describes the code as it exists in this repository. Every path, function and
movement type named here is real.

---

## Contents

1. [In one paragraph](#1-in-one-paragraph)
2. [The mental model: two planes](#2-the-mental-model-two-planes)
3. [The movement record](#3-the-movement-record)
4. [Movement types](#4-movement-types)
5. [The four invariants](#5-the-four-invariants)
6. [How a movement is written](#6-how-a-movement-is-written)
7. [The barcode lifecycle](#7-the-barcode-lifecycle)
8. [Everything that moves stock](#8-everything-that-moves-stock)
9. [Flow by flow](#9-flow-by-flow)
10. [How the reports read the ledger](#10-how-the-reports-read-the-ledger)
11. [The arithmetic: opening, closing, location](#11-the-arithmetic-opening-closing-location)
12. [Backdating and the history backfill](#12-backdating-and-the-history-backfill)
13. [Scoping, permissions and navigation](#13-scoping-permissions-and-navigation)
14. [API surface](#14-api-surface)
15. [File map](#15-file-map)
16. [Adding a new movement type](#16-adding-a-new-movement-type)
17. [Known limits and gotchas](#17-known-limits-and-gotchas)
18. [Operations and verification](#18-operations-and-verification)
19. [FAQ](#19-faq)
20. [Glossary](#20-glossary)

---

## 1. In one paragraph

Stock movement is an **append-only ledger** (`stockmovement` collection, one row
per barcode per event) that records *how* every unit of stock got where it is.
The barcode row (`barcodeLabel`) holds the unit's *current* state — status,
location, quantity. Both are written together, inside one transaction, by
`lib/inventory.js`. Nothing reports stock by counting rows and guessing; reports
sum the signed quantities in the ledger. That is what makes the answers
auditable: a sale, a transfer, a return, a split and a write-off are all distinct
events on the trail, not an inferred difference.

---

## 2. The mental model: two planes

```
                    CURRENT STATE                        HISTORY
                    (what is true now)                   (how it became true)

  barcodeLabel ────────────────────────────►   stockmovement
  • status: IN_STOCK / IN_TRANSIT /             • type: GRC_IN / POS_OUT / ...
    RETURN_IN_TRANSIT / SOLD / VOID /           • qty: signed (+ in, − out)
    HISTORY / MERGED                            • fromLocationId / toLocationId
  • qtyNum, qty                                 • statusBefore / statusAfter
  • currentLocationId, currentBusinessId        • refModel / refId / refNo
  • currentStockPointId                         • reason / notes
  • transferId, billingId, receivedId           • user, at
  • sales[] (one entry per invoice)             • derived / derivedFrom
```

Think of the barcode row as the **balance** and the movement row as the
**transaction line**. The balance is authoritative for "where is this piece right
now"; the ledger is authoritative for "what happened, when, by whom".

Why both are needed:

- A barcode row can tell you a unit is at Store B. It cannot tell you whether it
  was received there or transferred from Store A, or that it sat at Store A for
  two months first.
- A ledger alone cannot answer "what is on the shelf" in one indexed read, and
  cannot enforce "a piece can only be sold once".
- If the two were written by different modules, they would eventually disagree.
  They are therefore written by **one function** (`applyMovement`) in **one
  transaction**.

The rule that follows from this, and that the code states explicitly:

> A module that updates `barcodeLabel.status` directly is a bug.

---

## 3. The movement record

Schema: [`models/StockMovement.js`](models/StockMovement.js). The collection name
is pinned to `stockmovement` (lowercase) because MongoDB collection names are
case-sensitive and Mongoose would otherwise pluralise it.

| Field | Type | Meaning |
| --- | --- | --- |
| `businessId` | ObjectId | Company/branch the movement belongs to |
| `finYear` | String | Financial year label (may be blank on older/imported rows) |
| `type` | String | Event type — see [§4](#4-movement-types) |
| `barcodeId` | ObjectId | The `barcodeLabel` row at the time of the event |
| `barcodeNo` | String | Denormalised barcode number, so the row stays readable if the unit is purged |
| `itemId` / `itemCode` / `itemName` / `uom` / `batchType` | — | Denormalised identity of the unit |
| `qty` | Number | **Signed** quantity. Positive = stock into `toLocationId`; negative = stock out of `fromLocationId` |
| `fromLocationId` | ObjectId | Where it left (outbound events) |
| `toLocationId` | ObjectId | Where it arrived (inbound events) |
| `statusBefore` / `statusAfter` | String | Lifecycle status on either side of the event |
| `refModel` | String | Causing document: `grc`, `stockTransfer`, `posInvoice`, `posReturn`, `stockAdjustment`, `icDeliveryChallan`, `barcodeDetailEdit`, … |
| `refId` / `refNo` | ObjectId / String | The document's id and human number |
| `reason` / `notes` | String | Why, and free-text detail |
| `userId` / `userName` / `userEmail` | — | Who |
| `at` | Date | The **event clock**. Separate from `createdAt` so a back-dated document reports on its own date while the audit row keeps its real write time |
| `derived` / `derivedFrom` | Boolean / String | `true` when reconstructed from an existing document by the backfill script — never mistaken for a captured event |

Indexes (in addition to the single-field indexes declared on the schema):

```
{ businessId: 1, at: -1 }              // report windows
{ barcodeNo: 1, at: 1 }                // one barcode's trail
{ businessId: 1, type: 1, at: -1 }     // type breakdowns
{ refModel: 1, refId: 1 }              // a document's movements
```

### Relation to the barcode row

`barcodeId` points at the row that existed when the movement was written. A
barcode can be re-created by a migration or a re-import, leaving that id pointing
at nothing while the **number** still matches. Report code therefore resolves a
movement's unit by `barcodeNo` first and falls back to `barcodeId` — for example
`lib/stockPosition.js`. On the live database that is the difference between
20,273 imported transfer rows resolving and none.

---

## 4. Movement types

Defined in `MOVEMENT_TYPES` in [`models/StockMovement.js`](models/StockMovement.js).

| Type | Meaning | Direction |
| --- | --- | --- |
| `GRC_IN` | Received from a supplier; stock created | in |
| `GRC_VOID` | GRC deleted / vendor return (GRT) / receipt restated | out |
| `TRANSFER_OUT` | Despatched from source on a stock transfer or inter-company challan | out |
| `TRANSFER_IN` | Accepted at destination | in |
| `TRANSFER_RETURN_OUT` | Destination sends back (damaged / wrong / excess) | out |
| `TRANSFER_RETURN_IN` | Source takes the return back into stock; also a cancelled transfer | in |
| `POS_OUT` | Sold at the till | out |
| `POS_RETURN_IN` | Customer return, back into stock | in |
| `ADJUST_IN` | Stock adjustment, positive (also opening-stock imports) | in |
| `ADJUST_OUT` | Stock adjustment, negative | out |
| `ORIGIN_CORRECTION` | Audit-only correction to a barcode's origin/company/attributes. `qty: 0`, moves no stock | none |
| `ECOM_OUT` | E-commerce direct despatch | out |
| `SPLIT_OUT` | Original barcode reduced by a split | out |
| `SPLIT_IN` | Child barcode created by a split | in |
| `SPLIT_REVERSE` | Split cancelled — child removed, original restored | reversal |
| `MERGE_OUT` | Source barcode consumed by a merge | out |
| `MERGE_IN` | Merged barcode created in stock | in |
| `MERGE_REVERSE` | Merge cancelled — sources restored, merged removed | reversal |

There is one legacy type read but not defined: `OPENING_STOCK`. It is treated as
part of the opening balance by `lib/stockPosition.js` because it *is* the opening
balance a stock import created — counting it as this month's buying would report
a warehouse's opening stock as a purchase.

---

## 5. The four invariants

These are the guarantees the rest of the system relies on.

**1. Every state change is guarded.**
A unit is moved with `updateOne({ _id, status: <the status we read> })`, never a
bare `save`. If another request changed it in between, the update matches nothing
and the caller is told (`matchedCount === 0` → `skipped`). This is what stops a
barcode being sold twice, despatched twice or received twice when two requests
interleave.

**2. Every state change writes its history.**
Current state and ledger row are written in one transaction. The ledger can never
disagree with the shelf because they commit together.

**3. Nothing is updated or deleted.**
The ledger is append-only. A correction writes a reversal and a new event; it
never rewrites the old one. That is what makes it auditable.

**4. The ledger is the only source for movement reports.**
Reports do not re-derive "in" or "out" from document presence. They sum signed
`qty` in the ledger. A window with no trading returns empty rows and says so,
rather than inventing activity.

### Transactions

`withTransaction(fn)` in `lib/inventory.js` runs on a MongoDB session. On Atlas
(replica set) a 40-row transfer plus its 40 ledger rows are all-or-nothing. On a
standalone `mongod` that cannot do transactions it falls back to running without
a session — the guarded updates still prevent double-commits; only the
all-or-nothing guarantee is lost. That keeps a developer on a local single node
able to work.

---

## 6. How a movement is written

Two functions in [`lib/inventory.js`](lib/inventory.js) do almost all of it:
`applyMovement` and its private helper `ledgerRow`.

### `applyMovement`

```js
applyMovement({
  units,          // rows already read (must carry _id and the status we expect)
  expect,         // status each unit must still be in, or null
  set,            // fields to write on the barcode row
  movement,       // ledger template: type, direction, locations, ref, reason, at
  user, session,
  strict = true,  // throw if any unit lost the race
})
```

Step by step, per unit:

1. `updateOne({ _id, status: expect }, { $set: { ...set, updatedAt } })`.
2. If `matchedCount === 0`, push to `skipped` and continue.
3. Otherwise build the ledger row with `ledgerRow(unit, { set, movement, user, expect })`.
4. After the loop, insert every ledger row with `insertMany(..., { session })`.
5. If `strict` and anything was skipped, throw `InventoryError('MOVEMENT_CONFLICT')`
   naming up to 8 barcodes, so the screen can tell the operator exactly what
   did not commit.

### `ledgerRow`

Copies the unit's identity, signs the quantity, and stamps the event:

```js
qty: movement.direction === 'out' ? -qty : qty,
statusBefore: expect || unit.status,
statusAfter: set.status || unit.status,
at: movement.at ? new Date(movement.at) : new Date(),
```

`qty` defaults to the unit's own `qtyNum` and can be overridden for a part-sale,
part-transfer or part-return.

### Part-quantity operations

A "unit" is one row only for a unique barcode. A batch/MTR row can hold several
pieces or metres (`qtyNum`). Selling, transferring and returning support moving
**less than the whole row**:

- `sellUnits(..., qtyByUnit)` decrements `qtyNum`, appends a `sales[]` entry,
  and only flips to `SOLD` when the remainder reaches 0.
- `despatchTransfer(..., qtyByUnit)` splits off a child row carrying exactly the
  transferred quantity, leaving the remainder sellable at source.
- `returnSoldUnits(..., qtyByUnit)` adds the returned quantity back and increments
  the matching `sales[].returnedQty`.

---

## 7. The barcode lifecycle

Statuses from `BARCODE_STATUS` in [`lib/barcodeLabel.js`](lib/barcodeLabel.js):

```
                 receiveIntoStock (GRC, import)
        ┌────────────────────────────────────────────┐
        │                                            ▼
   ┌─────────┐  despatchTransfer                 ┌──────────┐
   │   —     │ ───────────────────────────────►  │ IN_STOCK │
   └─────────┘                                   └──────────┘
                                                      │  ▲
                                   sellUnits          │  │ returnSoldUnits
                                                      ▼  │
                                                  ┌────────┐
                                                  │  SOLD  │
                                                  └────────┘

 IN_STOCK ──despatchTransfer──► IN_TRANSIT ──receiveTransfer──► IN_STOCK
                                    │
                                    └─returnToSource─► RETURN_IN_TRANSIT
                                                          │
                                                          └─receiveReturnAtSource─► IN_STOCK

 IN_STOCK ──voidUnits / adjustStock(out)──► VOID
 MERGED  ◄── barcodeMerge (sources consumed)
 HISTORY ◄── barcode report import (kept for history, never counted)
```

| Status | Meaning | Sellable? |
| --- | --- | --- |
| `IN_STOCK` | Available at `currentLocationId` | yes |
| `IN_TRANSIT` | Despatched, not yet received at destination | no |
| `RETURN_IN_TRANSIT` | Destination sent it back, source has not taken it in | no |
| `SOLD` | Billed at the till | no |
| `VOID` | Returned to vendor (GRT), written off, or its GRC was deleted | no |
| `HISTORY` | Imported from the other ERP with nothing left in stock; kept for its history | no |
| `MERGED` | Consumed by a merge; kept for genealogy, holds no stock | no |

`scanBarcode` enforces the status a given intent requires (`SELL` needs
`IN_STOCK` here, `RECEIVE` needs `IN_TRANSIT`, `POS_RETURN` needs `SOLD`, etc.)
and returns a typed error code (`BARCODE_ALREADY_SOLD`, `BARCODE_IN_TRANSIT`,
`BARCODE_WRONG_LOCATION`, …) rather than a generic failure.

---

## 8. Everything that moves stock

| Operation | Screen / route | Function | Ledger type(s) |
| --- | --- | --- | --- |
| GRC receive | `app/api/barcode-generation` | `receiveIntoStock` | `GRC_IN` |
| GRC re-save with corrections | `app/api/barcode-generation` | `restateReceipt` | `GRC_VOID` + `GRC_IN` |
| GRC delete / GRT vendor return | `app/api/barcode-generation`, GRT | `voidUnits` | `GRC_VOID` |
| Stock transfer create (despatch) | `app/api/stock-transfer` | `despatchTransfer` | `TRANSFER_OUT` |
| Stock transfer receive | `app/api/stock-transfer/[id]/receive` | `receiveTransfer` | `TRANSFER_IN` |
| Stock transfer return | `app/api/stock-transfer/[id]/return` | `returnToSource` | `TRANSFER_RETURN_OUT` |
| Accept a return at source | `app/api/stock-transfer/[id]/accept-return` | `receiveReturnAtSource` | `TRANSFER_RETURN_IN` |
| Cancel an unreceived transfer | `DELETE /api/stock-transfer/[id]` | `applyMovement` | `TRANSFER_RETURN_IN` |
| POS sale | `app/api/sell-pos` | `sellUnits` | `POS_OUT` |
| POS / credit-note return | POS return routes | `returnSoldUnits` | `POS_RETURN_IN` |
| Stock adjustment | `app/api/stock-adjustment` | `adjustStock` | `ADJUST_IN` / `ADJUST_OUT` |
| Inter-company challan ship | `app/api/ic-delivery-challan` | `shipChallanStock` | `TRANSFER_OUT` |
| Inter-company challan receive | `app/api/ic-receive-delivery-challan` | `receiveChallanStock` | `TRANSFER_IN` |
| Inter-company return | `app/api/ic-receive-delivery-challan` | `restoreReturnedStock` | `TRANSFER_RETURN_IN` |
| Inter-store sell | `lib/storeStock.js` | store stock services | `TRANSFER_OUT/IN/RETURN_*` |
| Barcode split | `lib/barcodeSplit.js` | finalise / cancel | `SPLIT_OUT`, `SPLIT_IN`, `SPLIT_REVERSE` |
| Barcode merge | `lib/barcodeMerge.js` | finalise / cancel | `MERGE_OUT`, `MERGE_IN`, `MERGE_REVERSE` |
| HSR opening-stock import | `lib/hsrImportOperations.js` | `openBarcodeRows` etc. | `ADJUST_IN`, `ADJUST_OUT`, `TRANSFER_OUT/IN` |
| Item-wise summary import | `lib/itemWiseSummaryServer.js` | import executor | `ADJUST_IN` / `ADJUST_OUT` |
| Barcode Report edits | `app/api/reports/barcode-detail` | POST/PUT | `ADJUST_OUT`+`ADJUST_IN`, `ORIGIN_CORRECTION`, `ADJUST_*` |
| Barcode Report import | `lib/barcodeReportImportService.js` | import executor | same patterns |
| E-commerce transfer | `app/api/stock-transfer` with a `source` | `despatchTransfer` | `TRANSFER_OUT` today (`ECOM_OUT` is reserved but not written — see [§17](#17-known-limits-and-gotchas)) |

`lib/icStock.js` and `lib/storeStock.js` deliberately do **not** use
`applyMovement`: they move a *quantity* off a row (33 metres ships 5, keeps 28),
not a whole unit. They write the same ledger directly, so both mechanisms remain
readable side by side.

---

## 9. Flow by flow

### 9.1 GRC — stock arrives from a supplier

```
GRC saved
  └─ barcode rows inserted
       └─ receiveIntoStock()
            ├─ barcode: status=IN_STOCK, currentLocationId, currentBusinessId
            └─ ledger:  GRC_IN, +qty, toLocationId, refModel=grc, refNo=GRC no
```

Editing the GRC does not receive the unit again. `restateReceipt` writes a
`GRC_VOID` for what was first recorded and a fresh `GRC_IN` for the corrected
quantity — same barcode row, same `_id`, history intact.

### 9.2 Stock transfer

```
create ──► TRANSFER_OUT  (−qty, from=source, to=destination)
           status IN_TRANSIT
              │
              ├─ receive ──► TRANSFER_IN (+qty) ──► IN_STOCK at destination
              │
              ├─ return  ──► TRANSFER_RETURN_OUT (−qty) ──► RETURN_IN_TRANSIT
              │                    └─ accept ──► TRANSFER_RETURN_IN (+qty) at source
              │
              └─ cancel (only while fully IN_TRANSIT)
                             └─► TRANSFER_RETURN_IN (+qty) back at source
```

The transfer screen's simplified workflow calls `despatchTransfer` and then
`receiveTransfer` in the same transaction, so a transfer created today ends up
`RECEIVED` and the unit is `IN_STOCK` at the destination. The separate
receive/return endpoints exist for pending transfers and for returns.

### 9.3 POS sale and return

```
sellUnits()
  ├─ guard: status IN_STOCK + the qtyNum that was read
  ├─ qtyNum -= sold;  sales[] += { invoiceId, qty, returnedQty: 0 }
  ├─ if qtyNum == 0 → status SOLD, billingId/billingNo, soldAt
  └─ ledger: POS_OUT, −sold, from=locationId, refModel=posInvoice

returnSoldUnits()
  ├─ guard: the row was SOLD on this invoice (or has a sales[] entry for it)
  ├─ qtyNum += returned;  sales[].returnedQty += returned
  ├─ status IN_STOCK; clear billing fields if it was fully SOLD
  └─ ledger: POS_RETURN_IN, +returned, to=locationId
```

Selling part of a batch row keeps the remainder sellable; the ledger records the
quantity actually sold, not the row's whole quantity.

### 9.4 Stock adjustment

Adjustments are the one movement that is **not barcode-driven**: the screen says
"we are 3 short of item X", not which three pieces. `adjustStock` writes
quantity-level rows with `barcodeNo` possibly blank, and moves an actual unit only
for lines that name one. A line with no barcode is still a real change to the
quantity on hand, and the report must see it — which is why the ledger row is
written here rather than in the route.

### 9.5 Barcode split and merge

```
SPLIT (finalised)     original: SPLIT_OUT  (−totalQty)
                      each child: SPLIT_IN  (+child qty)
SPLIT cancelled       child: SPLIT_REVERSE, original restored

MERGE (finalised)     each source: MERGE_OUT (−qty), qtyNum 0, status MERGED
                      merged unit: MERGE_IN  (+total)
MERGE cancelled       MERGE_REVERSE, sources restored, merged removed
```

A Draft split/merge reserves numbers and writes no stock; only finalising moves
anything, in one transaction. Cancelling is refused if a child/source has already
moved or been billed since (`SPLIT_IN_USE`, `MERGE_IN_USE`).

### 9.6 Inter-company challan

```
shipChallanStock      plan every line, prove the whole document is affordable,
                      then: TRANSFER_OUT per row actually drawn from,
                      row emptied → IN_TRANSIT, stockMoves[] recorded on the line

receiveChallanStock   creates receiver-side barcode rows
                      (idempotent on sourceBarcodeId + icChallanId)
                      TRANSFER_IN per created row

return / damaged      restoreReturnedStock → TRANSFER_RETURN_IN at sender
                      withdrawReceivedStock → decrements receiver rows
```

`receiveChallanStock` creates *new* rows under the receiving business because POS
can only sell rows scoped to its own business. A batch row is split: 28 stay at
the sender, 5 land at the receiver.

**Profit Sharing transfer-rate valuation.** When the receiving Customer Contact has
`priceList: 'ON Profit Sharing'`, each challan line computes and snapshots its
`transferRate` (`netCost + (assessableValue - netCost) * sharePct / 100`) using
`lib/profitSharePricing.js`. On receipt, `receiveChallanStock` sets the
receiver-side barcode row's `purRate`, `finalNet`, and `hsrPurPrice` to the saved
`transferRate` (clearing any sender purchase discount on the receiver row), while
preserving all movement types, quantities, and idempotency on
`sourceBarcodeId + icChallanId`. Returns (`restoreReturnedStock` /
`withdrawReceivedStock`) always use the original saved challan line snapshot.

### 9.7 Corrections made from the Barcode Report

`app/api/reports/barcode-detail` and the barcode report importer record edits
that are not a normal business event:

| Edit | Ledger rows |
| --- | --- |
| Current location changed | `ADJUST_OUT` from old **and** `ADJUST_IN` to new (keeps per-location totals right; nets to zero globally) |
| Origin location / company / GRC date / age / serial changed | one `ORIGIN_CORRECTION` with `qty: 0` |
| Quantity changed | one `ADJUST_IN` or `ADJUST_OUT` for the exact delta |

Because these carry `refModel: barcodeDetailEdit` (or the import source), "why did
the stock change?" is answerable from the trail alone.

### 9.8 Opening stock imports

HSR opening-stock import and the Item Wise Summary import write `ADJUST_IN` (and
`ADJUST_OUT` when they reduce) rather than a purchase, because opening stock is
not a GRC. Their `refNo` is the import job, so imported quantity is separable from
trading quantity.

---

## 10. How the reports read the ledger

### 10.1 Stock Movement Report (the operational one)

- Screen: `/admin/reports/stock-movement`
- Spec: [`app/admin/reports/stock-movement/fields.js`](app/admin/reports/stock-movement/fields.js)
- API: [`app/api/reports/stock-movement/route.js`](app/api/reports/stock-movement/route.js) — read-only

Five views over the same window and filters:

| Tab | One row per | Columns |
| --- | --- | --- |
| `daily` | calendar day | movements, barcodes, received, transferred out/in, sold, returned, in/out/net |
| `bytype` | event type | movements, in/out/net |
| `bylocation` | location | movements, in/out/net |
| `bybarcode` | barcode | item, event count, movement trail (`GRC IN -> TRANSFER OUT -> ...`), first/last seen, position |
| `bydocument` | document (`refModel:refNo`) | date, type, number, from, to, lines, qty, user |

Tiles: movements, barcodes moved, received, transferred out, sold, returned.

Filters:

- **Business Location** (`location` / `locationId` / `branch`) — validated against the
  session's assigned locations by `requireReportScope`.
- **Date From / Date To** — both required; the UI defaults to last month → today.
- **Event Type** — sent as `type`; the API accepts any known `MOVEMENT_TYPES`
  key, but the dropdown only offers the business-facing ones (GRC, transfer,
  POS, return, e-commerce). Adjustment, split, merge and correction movements
  are still counted in the tables and tiles; they just cannot be selected as a
  filter from the screen.

Window boundaries are inclusive of the whole `toDate`
(`new Date(to + 'T23:59:59.999')`).

**Coverage.** Because the ledger starts when it was installed, the response
includes:

```json
"coverage": {
  "ledgerStartsAt": "...",
  "windowStart": "...",
  "partial": true,
  "note": "Stock movements have been recorded since ... Anything before that date is not in the ledger ..."
}
```

The screen prints that note instead of letting an empty August look like a month
with no trade. An empty window is empty; it is not back-filled with guesses.

### 10.2 Item Stock Report

[`app/api/reports/item-stock/route.js`](app/api/reports/item-stock/route.js)
computes opening / inward / outward / closing **from the ledger**:

```
opening = net of every movement before the window
inward  = positive movements inside it
outward = negative movements inside it
closing = opening + inward − outward
```

Location handling is deliberate: an inbound event affects `toLocationId`; an
outbound event affects `fromLocationId`. A transfer writes both ends, so "All
Locations" nets internal transfers to zero, while a single location shows its own
open/in/out/close. `ORIGIN_CORRECTION` is audit-only and moves no quantity, so it
is excluded from every figure.

### 10.3 Stock Summary Report

[`app/api/reports/stock-summary/route.js`](app/api/reports/stock-summary/route.js)
answers "stock as on a date".

- **Today or a future date:** it reads barcode rows filtered to
  `status: IN_STOCK` — the fast current-stock path.
- **A past date:** it still loads the barcode rows, but keeps only rows created
  on or before that date, and decides each row's status and location from its
  **last movement at or before the date** (`statusAfter`, and
  `toLocationId ?? fromLocationId`). A row whose last movement says `IN_STOCK`
  counts; one sold by then does not.

So "as on" reports the state the ledger says each unit was in at that moment,
rather than the quantity the row happens to hold now. Note the aggregation is
keyed on `barcodeId`, so a movement without one is not considered when resolving
the historical state.

### 10.4 Stock Position (supplier / bill / item)

[`lib/stockPosition.js`](lib/stockPosition.js) powers the supplier summary,
supplier bill-wise and supplier batch-wise reports. It sums signed `qty` by
barcode and then groups at supplier, bill or item grain.

Key points:

- `closing = SUM(qty) where at < toDate` (with the `finYear` rule below applied to
  in-window rows)
- `opening = SUM(qty) where at < fromDate` **plus** any `OPENING_STOCK` entry
- `finYear` narrows *this period's activity* but **not** the opening balance —
  stock received in an earlier year and still on the shelf is exactly what
  "opening" means.
- Supplier attribution comes from the **unit** (`$lookup` on `barcodeId`/
  `barcodeNo`), because the movement has no `supplierId`. Cost per unit is
  `finalNet` when it carries a figure, else `purRate`.
- Every known type is counted into exactly one bucket. Anything unknown is folded
  into `adjustmentQty` and reported as `unclassifiedQty`, so
  `opening + in − out = closing` still ties out.
- `coverage` warns when the window starts before the ledger does, and when
  movements carry no resolvable barcode.

### 10.5 Transaction Summary Report

[`app/api/reports/transaction-summary-report/route.js`](app/api/reports/transaction-summary-report/route.js)
takes purchases from GRC documents, purchase returns from GRT documents, sales
from sales documents, and **transfers from the movement ledger** (`TRANSFER_IN` /
`TRANSFER_OUT`), valuing them with the barcode's `purRate`/`finalNet`.

### 10.6 Barcode traceability

- `GET /api/barcode/<code>` → [`app/api/barcode/[code]/route.js`](app/api/barcode/[code]/route.js)
- `barcodeHistory()` in `lib/inventory.js`

Returns the unit's identity, current/origin location, supplier, GRC and every
event oldest first. Matched on the number in every spelling **and** the unit id,
so a movement written under another spelling still shows.

`GET /api/reports/barcode-detail` builds the same trail with a **running
balance**: `balance += qty` row by row, so the last row is the quantity the
barcode holds today.

### 10.7 Where else the ledger is read

- `app/api/stock-transfer/[id]` — the document's audit trail panel.
- `app/api/reports/transaction-summary-report/stock-in` and `/stock-out`.
- `app/api/purchase-grt/[id]` — refuses to delete a GRT that already has
  movements.
- `lib/hsrImportOperations.js` — a retry checks for the `ADJUST_IN` before
  writing again.

---

## 11. The arithmetic: opening, closing, location

### Sign convention

One number carries both quantity and direction:

```
+Q  →  Q arrived at toLocationId
−Q  →  Q left fromLocationId
```

A transfer therefore writes **two** rows: one negative at the source, one
positive at the destination. Summing every row in the ledger gives the quantity
on hand across the whole business; summing to a date gives the quantity on that
date.

### Date windows

```
opening  = Σ qty  where at <  fromDate
movement = Σ qty  where fromDate ≤ at ≤ toDate, split by type
closing  = Σ qty  where at <  toDate (inclusive)
```

`at` is the event date, not the row's `createdAt`. A GRC dated 15 August writes
its `GRC_IN` at 15 August even if it was keyed on 20 August, so monthly reports
follow the document, not data-entry lag.

### Current location vs origin location

- `currentLocationId` — where the unit is **now**. Changed by every move.
- `locationId` — where the unit **originated** (the GRC's location). Changed only
  by an explicit correction, recorded as `ORIGIN_CORRECTION`.

Changing the origin is not a physical movement; changing the current location is.

---

## 12. Backdating and the history backfill

The ledger only begins when it is installed. The documents that came before it
are real, dated and still on disk — GRCs, POS invoices, vendor returns. The
backfill script reads them and writes the movements they imply.

[`scripts/backfillMovementHistory.mjs`](scripts/backfillMovementHistory.mjs)

- **Read-only by default.** Reports what it would write; pass `--apply` to write.
- **Idempotent.** Keyed on `(barcodeId, type, refNo)`; a re-run adds nothing.
- **Nothing invented.** Every row is marked `derived: true` with
  `derivedFrom` naming the document it was read from, and carries that document's
  own date and number.
- It also repairs stock that was wrong before the ledger existed: units shown as
  available that a POS invoice proves were sold are marked `SOLD` against that
  invoice.

```bash
npm run backfill:history          # dry run
npm run backfill:history:apply    # write
```

Because derived rows are flagged, a report can distinguish "captured as it
happened" from "reconstructed from a document" without treating either as fake.

---

## 13. Scoping, permissions and navigation

- Register path: `SCREENS.STOCK_MOVEMENT = '/admin/reports/stock-movement'` in
  [`lib/screenPermission.js`](lib/screenPermission.js).
- The API calls `screenDenial({ screen: SCREENS.STOCK_MOVEMENT, action: READ })`
  and returns 403 with a reason when the role's matrix withholds it.
- `requireReportScope` validates the requested company/location against the
  user's assignments and returns a `$`-ready filter. A restricted user cannot
  read another branch's movements by guessing an id.
- `finYear` from the query narrows the window in the operational report.
- Navigation: **Reports → Stock Movement**, `config/nav.js`.

Data scoping fields on the movement itself:

```
businessId     which company owns the event
finYear        which year's book
fromLocationId / toLocationId   which shelves were affected
```

---

## 14. API surface

| Method & path | Purpose |
| --- | --- |
| `GET /api/reports/stock-movement` | Five-way stock movement report (read-only) |
| `GET /api/reports/item-stock` | Opening/inward/outward/closing from the ledger |
| `GET /api/reports/stock-summary` | Stock as on a date |
| `GET /api/reports/transaction-summary-report` | Purchases, sales, returns, **transfers** |
| `GET /api/reports/transaction-summary-report/stock-in` | Ledger in-movements |
| `GET /api/reports/transaction-summary-report/stock-out` | Ledger out-movements |
| `GET /api/barcode/<code>` | Full traceable history of one barcode |
| `GET /api/reports/barcode-detail` | Barcode detail + running-balance trail |
| `GET /api/stock-transfer/<id>` | Transfer document + its ledger trail |
| `POST /api/stock-transfer` | Despatch (and immediately receive, simplified) |
| `POST /api/stock-transfer/<id>/receive` | Receive a pending transfer |
| `POST /api/stock-transfer/<id>/return` | Return units to source |
| `POST /api/stock-transfer/<id>/accept-return` | Source accepts a return |
| `DELETE /api/stock-transfer/<id>` | Cancel an unreceived transfer |
| `POST /api/stock-adjustment` | Stock adjustment (writes `ADJUST_*`) |
| `POST /api/ic-delivery-challan` | Inter-company ship (`TRANSFER_OUT`) |
| `POST /api/ic-receive-delivery-challan` | Inter-company receive/return |
| `POST /api/sell-pos` | POS sale (`POS_OUT`) |

---

## 15. File map

### Core

| File | Role |
| --- | --- |
| [`models/StockMovement.js`](models/StockMovement.js) | The ledger schema, movement types, indexes |
| [`lib/inventory.js`](lib/inventory.js) | The inventory engine: scan, apply, every named operation |
| [`lib/barcodeLabel.js`](lib/barcodeLabel.js) | The current-state model and `BARCODE_STATUS` |
| [`lib/barcodeValue.js`](lib/barcodeValue.js) | Barcode spellings and matching |
| [`lib/locks.js`](lib/locks.js) | Pair locks that turn a lost race into a clear message |

### Other writers

| File | Role |
| --- | --- |
| [`lib/icStock.js`](lib/icStock.js) | Inter-company quantities: ship / receive / return / withdraw |
| [`lib/icReceive.js`](lib/icReceive.js) | Idempotent challan receipt and return |
| [`lib/storeStock.js`](lib/storeStock.js) | Inter-store quantities |
| [`lib/barcodeSplit.js`](lib/barcodeSplit.js) | Split finalise / cancel |
| [`lib/barcodeMerge.js`](lib/barcodeMerge.js) | Merge finalise / cancel |
| [`lib/hsrImportOperations.js`](lib/hsrImportOperations.js) | HSR opening-stock import operations |
| [`lib/itemWiseSummaryServer.js`](lib/itemWiseSummaryServer.js) | Item-wise summary import |
| [`lib/barcodeReportImportService.js`](lib/barcodeReportImportService.js) | Barcode report import + corrections |
| [`lib/stockAdjustmentImport.js`](lib/stockAdjustmentImport.js) | Adjustment import |

### Readers

| File | Role |
| --- | --- |
| [`app/api/reports/stock-movement/route.js`](app/api/reports/stock-movement/route.js) | Stock Movement Report |
| [`app/admin/reports/stock-movement/fields.js`](app/admin/reports/stock-movement/fields.js) | Report spec (tabs, columns, tiles) |
| [`app/api/reports/item-stock/route.js`](app/api/reports/item-stock/route.js) | Opening/inward/outward/closing |
| [`app/api/reports/stock-summary/route.js`](app/api/reports/stock-summary/route.js) | Stock as on a date |
| [`lib/stockPosition.js`](lib/stockPosition.js) | Supplier / bill / item position |
| [`app/api/reports/transaction-summary-report/route.js`](app/api/reports/transaction-summary-report/route.js) | Transfers inside the transaction summary |
| [`app/api/reports/barcode-detail/route.js`](app/api/reports/barcode-detail/route.js) | Barcode trail + edits |
| [`app/api/barcode/[code]/route.js`](app/api/barcode/[code]/route.js) | Traceability |

### History

| File | Role |
| --- | --- |
| [`scripts/backfillMovementHistory.mjs`](scripts/backfillMovementHistory.mjs) | Reconstruct + repair |

---

## 16. Adding a new movement type

If a feature changes where stock is, or whose it is, it goes through
`lib/inventory.js`. Do not write `barcodeLabel.status` from a route.

1. **Add the type** to `MOVEMENT_TYPES` in `models/StockMovement.js` with a
   comment saying what it means. Names are `SCREAMING_SNAKE_CASE` and read as
   `<thing>_<direction>`.
2. **Decide the direction and locations.** Inbound events are positive and land
   on `toLocationId`; outbound events are negative and leave `fromLocationId`.
   If the event moves stock between two places, write two rows.
3. **Call `applyMovement`** with an `expect` guard (or `null` only for freshly
   created rows that nothing else can hold yet) and a `movement` template carrying
   `type`, `direction`, `refModel`, `refId`, `refNo`, `reason`, `at`.
4. **Wrap the document write and the movement in one `withTransaction`.**
5. **Teach the readers.** Reports bucket by explicit type lists:
   - `INBOUND` / `OUTBOUND` in `app/api/reports/item-stock/route.js`
   - the `bucketSum(...)` calls in `lib/stockPosition.js`
   - `bump()` and the tile sums in `app/api/reports/stock-movement/route.js`

   A type that no reader knows is neither lost nor misreported: `stockPosition`
   folds it into `adjustmentQty`/`unclassifiedQty` so the balance still ties out,
   and `item-stock` ignores it because it is not in either list. Decide
   deliberately which of those you want.
6. **Add it to the report dropdown** in
   `app/admin/reports/stock-movement/fields.js` if operators should filter by it.
7. **Test.** `npm run test:inventory` exercises the core transitions; add a case
   for the new event.

Checklist for review: guarded update, ledger row, one transaction, type in
readers, reverse path exists for anything reversible.

---

## 17. Known limits and gotchas

These are behaviours you should know about when reading or changing the code.

**The ledger has a start date.** Windows before it report only what was captured
(or back-filled) and the screen says so. The operational report and
`stockPosition` both expose `coverage`.

**The operational report caps at 20,000 rows.** `StockMovement.find(...).limit(20000)`
is applied before the tabs are built in memory, and totals are computed over that
capped set, not the whole ledger. Very large windows can therefore under-report
totals while still looking complete.

**`bylocation` counts both ends of every row.** A transfer writes two rows, and
each row carries both `fromLocationId` and `toLocationId`; the location tab adds
an in for `toLocationId` and an out for `fromLocationId` on *every* row. A
transfer can therefore appear at the destination before it is received, and a
two-row transfer doubles the location totals. The item-stock report avoids this
by reading location from the event's direction (`inbound → to`, `outbound →
from`); use that when per-location accuracy matters.

**The `Returned` tile is net, the daily columns are gross.** The tile sums signed
`POS_RETURN_IN + TRANSFER_RETURN_OUT + TRANSFER_RETURN_IN` and then takes the
absolute value, so a completed return-out/return-in pair can cancel to zero. The
daily and type tabs use `Math.abs(qty)` per row, so their `Returned` column is the
gross quantity. They are not the same number.

**`bybarcode` position is based on the window's net, not the unit's status.**
A barcode received and sold inside the same window nets to 0 and shows "Out" even
though its current status is `SOLD`; a barcode that did not move in the window
does not appear at all. Use the barcode's detail/traceability screen for current
status.

**Duplicate barcode numbers exist.** Labels issued before the atomic counter was
introduced can share a number. `scanBarcode` picks the row that can actually be
used for the requested intent, so stock figures stay correct, but piece-level
traceability for those labels is inherently degraded. Never assume
`barcodeNo` is unique.

**`barcodeId` can dangle.** Re-created barcodes leave old movement ids pointing at
nothing. Resolve by `barcodeNo` first; treat `barcodeId` as a fallback.

**Supplier keys are mixed String/ObjectId.** `barcodeLabel.supplierId` may hold a
contact `_id` or a `contactId` code (`G1000`). `lib/stockPosition.js` converts keys
to strings and matches both spellings; do the same in new code or one supplier
splits into two rows.

**`finYear` is not the same filter everywhere.** The stock movement report applies
`finYear` to the whole window; `stockPosition` applies it to *activity* but not to
the opening balance. Copy the right one for the question being asked.

**Inter-company withdrawal writes no ledger row.** `withdrawReceivedStock` in
`lib/icStock.js` decrements the receiver's rows and voids emptied ones so the
return is capped at what is physically there, but it does not insert a
`StockMovement` row on the receiver side. `restoreReturnedStock` does record the
sender's `TRANSFER_RETURN_IN`. If you need the receiver's outflow on the trail,
that is the gap to close.

**`ORIGIN_CORRECTION` moves nothing.** It carries `qty: 0`. Reports exclude it from
quantity maths; it exists so "who changed the company/date/serial" is answerable.

**`OPENING_STOCK` is legacy.** It is not in `MOVEMENT_TYPES`, so the report's
type filter cannot select it, but `stockPosition` treats it as opening stock.

**`ECOM_OUT` is defined and read, but nothing writes it.** The reports bucket it
with transfers and the dropdown offers "E-commerce Transfer", but an e-commerce
despatch currently goes through the stock-transfer endpoint and records
`TRANSFER_OUT` (the document carries `source`). Filtering the report by
`ECOM_OUT` will therefore always be empty until a writer emits it.

**A standalone MongoDB loses atomicity.** `withTransaction` falls back to no
session when the server has no replica set; guarded updates still prevent double
commits, but a failure mid-document can leave a partial write. Use a replica set
(Atlas) for correctness.

---

## 18. Operations and verification

```bash
# core inventory transitions
npm run test:inventory

# GRC receive / restate / void pipeline
npm run test:grc

# barcode rows keep their identity through changes
npm run test:barcode-preserve

# reconstruct history from existing documents
npm run backfill:history          # dry run
npm run backfill:history:apply    # write

# barcode split / merge and import flows have their own suites under scripts/
```

When investigating a discrepancy:

1. Open the barcode's traceability screen (`/api/barcode/<code>` or the Barcode
   Report detail) and read the trail oldest first.
2. Compare the running balance with `barcodeLabel.qtyNum` / `status`.
3. If the trail begins later than the movement you expected, the window predates
   the ledger (or the document was back-filled) — check `coverage`.
4. If a movement has no unit, it will be excluded from supplier/item reports and
   counted in `coverage.note`; search by `barcodeNo` to confirm.

---

## 19. FAQ

**Why not just count barcode rows and subtract sales?**
That cannot answer "where did this piece go", cannot survive a deletion, and
cannot distinguish a transfer from a sale. The ledger records the event; row
counting records only the residue.

**Why is there both `qty` and `qtyNum`?**
The commercial fields are stored as strings (they come straight from form
inputs). `qtyNum` is the parsed numeric companion used for arithmetic and guarded
updates. Read `qtyNum` for maths.

**Why does a transfer create two movement rows?**
Because stock left one place and arrived at another; both are facts. Summed
across the business the two cancel; filtered to one location they show that
location's out and in.

**Why does a cancelled transfer say `TRANSFER_RETURN_IN`, not a reversed
`TRANSFER_OUT`?**
The despatch happened. Cancelling brings the units back, which is an inbound
event at the source. The trail reads as the story: out, then back in.

**Why can't I see movements from before the ledger?**
They were never captured. The backfill script can reconstruct those that a dated
document proves; until it is run (or for documents it cannot prove), the report
says the window is partial rather than showing a confident zero.

**Why does `ORIGIN_CORRECTION` have zero quantity?**
Nothing physically moved. It is an audit entry recording that the unit's origin,
company or descriptions were corrected.

**Can the ledger be edited?**
No. It is append-only by design. A correction is a new event (a reversal, or a
`GRC_VOID` + `GRC_IN` pair, or an `ADJUST_*`).

**What happens if two tills sell the same piece at once?**
One of them loses the guarded update, gets `MOVEMENT_CONFLICT`, and is told which
barcodes did not commit. The other succeeds. Stock is never decremented twice.

---

## 20. Glossary

| Term | Meaning |
| --- | --- |
| **Unit** | One `barcodeLabel` row. Unique barcode = one piece; batch barcode = a quantity held on one row |
| **Movement** | One row in `stockmovement`: one event for one unit |
| **Ledger** | The `stockmovement` collection, append-only |
| **Signed quantity** | `qty` where positive is in and negative is out |
| **Guard** | Including the expected status (and often `qtyNum`) in the update filter so a lost race matches nothing |
| **Ref** | The document that caused a movement (`refModel`, `refId`, `refNo`) |
| **Derived** | A movement reconstructed from an existing document, flagged `derived: true` |
| **Coverage** | The report's statement of how far back the ledger can answer |
| **GRC** | Goods Receipt Challan — supplier receipt that creates stock |
| **GRT** | Goods Return — vendor return that voids stock |
| **IC** | Inter-company — between two businesses |
| **IS** | Inter-store — between two locations of one business |
| **Position** | Current quantity and value of a unit/group, derived from the ledger |

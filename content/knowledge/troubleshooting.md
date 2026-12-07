---
title: Troubleshooting common ERP problems
module: general
source: content/knowledge/troubleshooting.md
tags: troubleshooting, empty list, error, 409, zero, location, barcode, stock, gst, number, conflict
---

# Troubleshooting

## A list is empty but I know the records exist

Check in this order:

1. Wrong **Business** in the top bar - everything is scoped by it.
2. Wrong **Financial Year**.
3. Wrong **Location**, on screens that scope by location.
4. On a receiving screen, you are standing in the sending branch rather than the
   destination.
5. On a filter-card screen, you have not pressed **Search** yet. Filters apply on
   Search, not while typing.

## The Pending list on a receiving screen is empty

An inbox shows what is addressed to the current top-bar scope.

- For inter-company receipt, switch the top-bar **Business** to the destination
  branch.
- For a pending stock transfer, switch the top-bar **Location** to the destination
  location. It is correctly empty at the source.
- If it is still empty: the document may already be received (look in the lower
  card), the financial years differ, or the sender never despatched it.

## My document number is 0001 with no prefix

There is no Doc Setup row for that document type under that business and
financial year. Numbering falls back silently rather than erroring.

Add the row at Masters > Doc Setup for the correct business and year. New
documents pick up the prefix; existing documents keep their issued number.

## "No GRC item found" when I scan an item code

The item has never been received through a Goods Receipt Challan, so there is no
barcode row and therefore no stock. Receive it at Inventory > Barcode Generation:
enter the item code, set QTY, Generate, Submit.

## "No stock of X at this business"

The item exists and has barcode rows, but they belong to a different business.
Stock is scoped by business, so another branch's rows cannot be shipped from here.
Receive it into this business first, or transfer it in.

## Unit Rate is 0.00 on every line

The item has no **RSP Price**, which is the unit rate every selling document
reads. Set it on Inventory > Item.

Editing a master does not update a row already on an open document. Delete the
grid row and add the item again.

## GST shows 0.00 even though the slab says 5%

The Tax Master row has CGST and SGST blank; only IGST was filled. Fill all four
rate fields on Masters > Tax Master. An intra-state document needs CGST and SGST
to compute tax.

## The Location dropdown is empty

There is no Company Location under the selected business. Switch the top bar to
that business and add one at Masters > Company Locations.

## A 409 error when editing or deleting

A 409 means the document has been consumed downstream and its lines were copied.
Editing it would put the two documents out of step. Delete the downstream document
first - that releases what it claimed - then edit.

A 409 saying "refresh and try again" is different: two people acted at the same
moment and the loser was rolled back. Refresh and repeat.

## A packet has a green tick and no Edit or Delete buttons

A Stock Transfer Location (the older three-stage flow) has claimed that packet.
The API would refuse both actions, so the buttons are not rendered. Delete the
Stock Transfer Location to release it.

## "No active Barcode Setting covers today's date"

Barcode generation reads the setting whose Effective and Expiry dates bracket
today, for the current business and financial year. Add or edit a period at
Masters > Barcode Settings so its window covers today.

## A barcode cannot be sold or transferred

Check its status:

- `IN_TRANSIT` - despatched but not received. Receive it first.
- `RETURN_IN_TRANSIT` - returned but the source has not accepted it.
- `SOLD` - already billed. Use POS Return to bring it back.
- `VOID` - written off or returned to the vendor.
- `MERGED` - consumed by a barcode merge.

A `MOVEMENT_CONFLICT` error means another request changed the same unit at the
same moment. Nothing was double-committed; refresh and retry.

## The AI assistant says the knowledge base is unavailable

Open the **Knowledge Base** tab. If the vector index is missing, run
`npm run create-vector-index`; if it is building, wait one to two minutes. If the
index is ready but no document matches, the question may not be covered yet - add
a markdown document under `content/knowledge` and run
`npm run ingest:knowledge:apply`.

## The AI assistant quotes documents but does not explain

No AI provider key is configured, so the assistant is using its deterministic
fallback. Business numbers are still computed correctly. Configure the provider
key on the server if a written explanation is needed.

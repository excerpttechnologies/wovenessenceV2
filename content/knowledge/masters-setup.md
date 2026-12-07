---
title: Masters setup: numbering, branches, tax, items and barcodes
module: masters
source: content/knowledge/masters-setup.md
tags: masters, doc setup, numbering, business, branch, location, tax, hsn, item, uom, barcode settings, stock point, ledger
---

# Masters setup

## Document numbering (Doc Setup)

Masters > Doc Setup holds one row per document type. A document number is the
prefix, then a running number zero-padded to **Auto Number Length**, starting at
**Start From**.

- Doc Setup is scoped by **business AND financial year**. A row must exist under
  whichever branch raises the document.
- Prefix tokens: `[MMM]` short month, `[YY]` short year, `[YYYY]` full year,
  `[FYY]` and `[FYYYY]` financial year. `WH/DC/[YY]/` becomes
  `WH/DC/26/0001`.
- If no row exists, numbering falls back to a bare number such as `0001` without
  an error. Add the row and new documents pick up the prefix; existing documents
  keep the number they were issued.

Switch the top bar to each branch and repeat, because rows do not carry across.

## Business masters and branches

Masters > Business Masters. The seed creates one business flagged as the main
branch, shown with a green **Main Branch** badge.

- Anything added through the form becomes a sub-branch pointing at the main
  branch.
- A second main branch cannot be created from the UI; the flag is set
  server-side and is never read from the form.
- The main branch cannot be deleted. The API returns 409 and the delete button
  is not offered on that row.
- Renaming the main branch does not demote it; identity lives in the stored flag.

## Company locations

Masters > Company Locations saves against whatever business the top bar is
showing. To give a second business a location, switch the top bar to that
business first, then add it.

If the Location dropdown is empty on every screen, there is no Company Location
under the selected business. That is a setup gap, not a display bug.

## Tax Master

Masters > Tax Master holds one row per slab, for example "GST 5 %". Fill all four
rate fields, not only IGST. If CGST and SGST are blank, an intra-state document
computes zero tax while still showing the slab name.

## HSN Master

Masters > HSN Master. Each HSN carries one or more Tax Slab rows, and each slab
points at a Tax Master row. Documents walk this chain: item to HSN to slab to the
IGST / CGST / SGST percentages.

Tax slabs can only be added while creating an HSN, not while editing. If a slab
is wrong, delete the HSN and create it again.

## Unit of Measurement

Masters > Unit of Measurement defines the units used on items and documents,
including conversion where a unit has a base unit. UOM Conversion under **Tools**
converts quantities between units.

## Item master

Inventory > Item. Create masters in dependency order: Tax Master, HSN Master,
Unit of Measurement, Group, then Item.

Key fields:

- **Name, Sub Group, UOM and HSN** identify and classify the item.
- **Item Code and Prefix** form the operational item code.
- **RSP Price** is the unit rate every selling document reads. Without RSP,
  challan and invoice lines come out at 0.00.
- **Unique Barcode = Yes** makes barcode generation default to one barcode per
  piece.

Editing a master does not update a line already on an open document. Delete the
grid row and add the item again.

## Product filters and groups

Inventory > Filter and Inventory > Group classify items for reporting and for
barcode generation. E-commerce product classification (weave, fabric, craft,
occasion, colour and product type) lives under the E-commerce menu and feeds the
storefront filters; it is separate from the ERP item master.

## Barcode Settings

Masters > Barcode Settings has one row per period: Monthly produces 12 rows for
the financial year, Quarterly 4 and Yearly 1. Each row is independently editable
and deletable.

- ADD opens a full-screen overlay where Type and Sub Type are chosen once and
  every period is filled below. **Copy** pushes the first period settings down;
  **Clear** empties them. Both appear only for Monthly and Quarterly.
- **Sample Barcode** is derived, never typed: prefix + start number padded to
  Number Length + suffix.
- The Effective and Expiry dates must cover today, or barcode generation refuses
  to run with "No active Barcode Setting covers today's date".

## Stock Point Master

Masters > Stock Point Master defines named places stock sits: Warehouse,
Stockroom, Showroom or Transit Stock. Stock points can nest through the Parent
field. GRC, Delivery Challan, Stock Transfer and inter-company documents require
one.

## Ledger setup

- **Ledger Group** is the tree; the seed creates 18 groups rooted at Assets,
  Liabilities and EXPENSES.
- **Ledger** is an individual account under a group, carrying an opening balance.
- **Ledger Mapping** and **Voucher Settings** decide which groups feed which
  dropdowns. Voucher Settings has Receipt, Payment and Contra sections, each with
  a Dr and a Cr multi-select.
- The Dashboard **Expenses** tile sums the opening balance of ledgers whose group
  tree is rooted at EXPENSES.

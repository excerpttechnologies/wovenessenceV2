---
title: Known limits and behaviours to expect
module: general
source: content/knowledge/known-limits.md
tags: limits, known gaps, stock accuracy, pos, e-invoice, pdf, numbering, duplicate barcode
---

# Known limits

These are current behaviours of the ERP, not bugs to work around silently.

## POS Hold, Multiple Pay and Recent Transactions do not persist

The buttons render, but they do not save anything yet. Do not use them to park a
sale or split a payment. Complete the sale in one payment flow.

## E-invoice fields are not populated

The invoice model has fields for IRN, Ack No, Ack Date and a QR data URI, but no
code calls an IRP. A printed invoice is a plain Tax Invoice and omits those lines.
The block appears automatically if a real integration writes the values.

## PDF is the browser print dialog

Every list and document exports to CSV and Excel. PDF is produced through the
browser's print dialog; there is no server-side PDF renderer.

## Document numbering is not collision-proof under concurrency

Numbers are derived by reading the highest issued number and adding one. Two
simultaneous inserts could in theory receive the same number. A unique index or
counter collection is the fix. Deleting a document cannot make the next number
collide with a live one, because the maximum is read rather than a count.

## Barcode numbers may repeat on older labels

Labels issued before the atomic counter was introduced can share a number.
Scanning picks a row that can be used for the requested action, so stock figures
stay correct, but piece-level traceability for those labels is degraded. Never
assume a barcode number is unique in old data.

## Stock movement has a start date

The movement ledger only knows what happened after it was installed (or
back-filled). A window before that date is partial, and the stock reports say so.
Run `npm run backfill:history` to reconstruct movements from dated documents, then
`npm run backfill:history:apply` to write them.

## The stock movement report caps at 20,000 rows

Totals are computed over the capped set, so a very large window can under-report
while still looking complete. Narrow the window or use the item and stock summary
reports for exact figures.

## Transfers double-count in the location tab

A transfer writes two ledger rows, one at each end. The Stock Movement Report's
location tab adds both ends of every row, so a transfer can appear at the
destination before receipt and location totals can double. The Item Stock report
reads location from the movement's direction and is the accurate per-location
figure.

## Anonymous website visitors cannot be counted as "not logged in"

The ERP tracks visits anonymously; storefront customer identity is known only when
an order is placed. The assistant reports sessions and visitors and explains the
gap rather than guessing.

## E-commerce and cart data depend on the storefront collections

If the storefront collections are empty or absent in an installation, the answer
says so. Cart abandonment and refunds are reported only where records exist.

## Profitability needs cost data

Margin is computed only where cost is recorded. Otherwise the answer states that
margin cannot be computed from the recorded data.

## Rate limits, audit and conversation history

- Chat requests are rate-limited per account (20 per minute) with a `Retry-After`
  response.
- The audit buffer is in-process, so a multi-instance deployment would need a
  shared store.
- Conversation history is stored in the browser, not on the server, so it does not
  follow a user between devices.

## The knowledge base indexes documents, not live data

Never expect the knowledge base to contain current stock, sales or prices. It
holds ERP documentation only. Current figures always come from the read-only ERP
tools, which query the live database within the signed-in account's scope.

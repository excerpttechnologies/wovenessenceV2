---
title: Reports, accounting books and financial statements
module: reports
source: content/knowledge/reports-accounting.md
tags: report, stock, sales, gst, outstanding, day end, accounting, journal, ledger, trial balance, profit and loss, balance sheet
---

# Reports and accounting

## How reports get their numbers

Reports are read-only. They read the documents and the stock movement ledger; they
never recompute a number from a different rule than the screen that created it.
If a report is empty, check the top-bar business, location, financial year and the
report's date filters before assuming data is missing.

## Stock reports

- **Main Reports > Master Stock Report** is the operational stock list. Each
  barcode on it links into the Barcode Report.
- **Reports > Barcode Report** shows one barcode's detail, running balance and
  movement trail.
- **Reports > Stock Summary Report** shows stock as on a date. For a past date it
  resolves each barcode's last movement at or before that date.
- **Reports > Item Stock** shows opening, inward, outward and closing from the
  ledger for a window.
- **Reports > Stock Movement** groups the ledger by day, event type, location,
  barcode or document.
- **Reports > Stock Image** and **Stock Gallery View** are visual stock views.

The stock movement ledger has a start date. Windows before it are reported as
partial; `npm run backfill:history` reconstructs history from dated documents.

## Sales reports

- **Sales Report** lists sales documents for the chosen period.
- **Sales Analysis** groups sales for comparison.
- **Sales Person** reports by the sales person on the document.
- **Performance Log Report** reports recorded performance events.
- **Sales Image** is the image-based sales view.
- **POS Summary** and **POS Report** summarise till sales.
- **POS Credit Note** lists credit notes from POS returns.
- **Day End Report** summarises a day's till activity, with a details screen.

Sales figures come from the actual sales documents and POS totals, not from
hard-coded values.

## Tax reports

- **GST Report** lists taxable documents and their tax.
- **GST Summary Report** groups output tax by rate and document type, with bill
  detail and item detail drill-downs.
- **HSN Summary** groups quantities and values by HSN code.

The IGST versus CGST + SGST split follows the GSTIN state codes of the parties.

## Party reports

- **Supplier Bill Report** lists supplier bills and their status.
- **Supplier Outstanding Report** shows what is still owed per supplier.
- **Supplier Summary / Bill-wise / Batch-wise** reports show the stock side by
  supplier.
- **Customer Report** and **Customer Outstanding Report** cover customers.
- **Transaction Summary Report** covers purchases, purchase returns, sales, sales
  returns, stock in and stock out.

## Voucher reports

Receipt, Payment and Journal Voucher reports list the vouchers recorded in the
Voucher module. They are separate from the computed **Ledger Transaction**
screen.

## Ledger Transaction

**Ledger Transaction** is a read-only Dr / Cr list computed from documents. It
has no ADD button because it owns no data. Its sources are Purchase Invoice
(Cr), Debit Note (Dr), Sales Invoice (Dr), Credit Note (Cr), Sales Return (Cr),
POS (Dr), POS Return (Cr) and Inter Company Sales Invoice (Dr).

Direction is from the party's point of view: buying on credit credits the
supplier, returning goods debits them. GRC, GRT and Delivery Challan are absent
because they move stock, not money.

## Accounts module

The **Accounts** menu keeps the books:

- **Chart of Accounts** - the accounts ledger postings point at.
- **Journal Entries** - manual double-entry journals, each with balanced Dr and
  Cr lines.
- **Accounting Settings** - maps posting roles (Inventory, Accounts Payable,
  Sales, Input/Output GST, Cash, Bank, etc.) to accounts per business and
  location. A missing mapping is an error, never a guessed account.
- **Ledger**, **Trial Balance**, **Profit & Loss**, **Balance Sheet**,
  **GST Ledger** and **Bank & Cash** read those entries.

A **GRC posts automatically** when accounting settings map the required roles. A
posting failure never blocks the receipt: the GRC still saves and stores why the
posting failed so it can be retried. One journal is written per document; editing
the document reverses the old journal and writes a new one, so history stays
intact. Sales and purchase documents outside that automatic GRC posting are
recorded through manual journal entries.

Do not treat the computed **Ledger Transaction** list as a double-entry ledger:
the Accounts module's Journal Entries and Trial Balance are the books of account.

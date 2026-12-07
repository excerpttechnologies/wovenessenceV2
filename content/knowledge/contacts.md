---
title: Suppliers, customers, agents and contact ledgers
module: contacts
source: content/knowledge/contacts.md
tags: supplier, customer, agent, contact, contact type, contact id, ledger, outstanding
---

# Contacts

## One collection, three kinds

Suppliers, customers and agents live in one collection and are told apart by a
kind stamped server-side, so it cannot be spoofed from the form.

- **Contacts > Contact Types** - create these first: the type prefix drives the
  generated Contact ID.
- **Contacts > Suppliers** - parties you buy from.
- **Contacts > Customers** - parties you sell to; POS can select them.
- **Contacts > Agents** - sales agents and sales persons.

Each form has four tabs with its own Submit button. The record is created on the
first tab and updated as you move through the rest.

## Contact ID

Contact ID is the Contact Type prefix plus a running number, for example `G1`,
`G2`, `PO510` or `AGENT7`. It is issued server-side on create and sorts on its
numeric part, so it counts past 9 into 10 correctly.

## Financial details and payment ledger

Open a contact and set **Payment Ledger** on the Financial Details tab. Until
that is done, the party appears on Ledger Transactions as `<Party> A/C` rather
than a real ledger name.

Mapping the ledger renames every entry for that party, including old rows,
because ledger entries are computed at read time.

## Outstanding balances

- **Reports > Supplier Outstanding Report** shows what is still owed to each
  supplier, built from purchase documents.
- **Reports > Customer Outstanding Report** shows what customers still owe.
- **Reports > Supplier Bill Report** is the bill-level view behind the
  outstanding figure.

Outstanding figures come from documents and payments recorded in the ERP.
Nothing is estimated; a party with no documents has nothing outstanding.

## GSTIN and tax split

The first two digits of a GSTIN are the state code. Same state code means
intra-state (CGST + SGST); different means inter-state (IGST). A contact with a
missing or malformed GSTIN cannot produce a reliable split, so fill GSTIN on the
Financial Details tab before raising taxed documents.

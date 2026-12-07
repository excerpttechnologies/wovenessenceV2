---
title: Getting started, sign-in and screen scope
module: general
source: content/knowledge/getting-started.md
tags: login, sign in, setup, business, location, financial year, navigation, permissions
---

# Getting started

## Signing in

Open `/login`. The seed creates one Super Admin account; the default is
`s@gmail.com` with the password `s@gmail.com`. Both can be overridden with
`SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` before running `npm run seed`.

Sessions last 12 hours. Every page under `/admin` is gated: visiting one while
signed out redirects to `/login` and returns you afterwards.

## Setting up a fresh database

1. Add `MONGODB_URI` to `.env`. The seed refuses to run without it.
2. Run `npm run seed`. It creates the admin account, the main branch, locations,
   ledger groups, barcode-label and invoice-layout catalogs and a city list.
3. Run `npm run dev` and sign in.

The seed is safe to run more than once and keeps exactly one business flagged as
the main branch.

## Business, Location and Financial Year

The three selectors in the top bar scope almost every query:

- **Business** is the branch whose records you are reading. A document raised
  under one business is not visible under another.
- **Location** scopes screens that work per warehouse, showroom or counter. It
  remembers the last choice in the browser.
- **Financial Year** runs 1 April to 31 March.

When a list looks empty but records are known to exist, check these three first.
They cause most "my record disappeared" reports.

## How the sidebar is laid out

- **Dashboard** and **AI Intelligence** are the starting screens.
- **Masters** holds setup: users and permissions, business, locations, tax, HSN,
  document numbering, barcode settings, ledgers and release notes.
- **Inventory** holds items, filters, groups, units, attribute addons, barcode
  generation, label printing and stock adjustment.
- **Contacts** holds contact types, suppliers, agents and customers.
- **Purchase** holds Goods Received, Goods Receipt Challan, Goods Return Note,
  debit note and purchase invoice screens.
- **Sell** holds Delivery Challan, Sales Invoice, POS and POS Return.
- **Stock Transfers**, **Inter Company Sell** and **INTER STORE SELL** move stock
  between locations or businesses.
- **Main Reports** and **Reports** read the documents; **Accounts** keeps the
  chart of accounts, journals and financial statements.
- **Tools** holds barcode split, barcode merge and imports.
- **Transportation** holds transporter, vehicle, driver, route and dispatch.

## Permissions

Accounts are limited by role and per-screen permissions. If a menu entry or a
screen is missing, an administrator can check **Staff Management > Roles &
Permissions**, and the user's account under **Masters > Users & Permissions**.
A screen can be readable without being writable; buttons the role cannot use are
hidden rather than failing when pressed.

## Where to get help

- The **Knowledge Base** tab of the AI assistant shows whether the document
  index is ready.
- The existing deterministic help bot answers common how-to questions with fixed
  wording.
- Troubleshooting topics such as an empty list, a 409 conflict or a zero rate are
  included in the ERP knowledge documents and cited by the AI assistant.

# Woven Essence ERP

A multi-business, multi-location **textile retail ERP** built on Next.js 15 and
MongoDB. It covers the full operational chain: purchase and barcode generation,
warehouse and branch stock, POS billing, customer and supplier ledgers, stock
transfers, inter-company and inter-store consignment, double-entry accounting,
GST reporting, an e-commerce catalogue and storefront API, website analytics,
and an AI business assistant.

The application *is* the product here — `/` redirects to `/login` (or to the
signed-in user's home screen), not to a marketing page.

| | |
|---|---|
| Screens | ~290 pages under `app/admin` |
| API | ~350 route handlers under `app/api` |
| Models | 100+ Mongoose models in `models/` |
| Shared logic | 150+ modules in `lib/` |
| Stack | Next.js 15.1 (App Router) · React 19 · MongoDB / Mongoose 8 |
| Auth | Stateless HMAC session cookie (no external auth service) |
| Money | INR, rounded to the paisa; GST from the HSN → Tax masters |

The day-by-day file log lives in [change.md](change.md). Deeper module guides are
linked at the end of this document.

---

## Contents

1. [Feature map](#1-feature-map)
2. [Quick start](#2-quick-start)
3. [Environment variables](#3-environment-variables)
4. [Project layout](#4-project-layout)
5. [Architecture](#5-architecture)
6. [Modules](#6-modules)
7. [Data model](#7-data-model)
8. [API conventions](#8-api-conventions)
9. [Scripts and data operations](#9-scripts-and-data-operations)
10. [Testing and verification](#10-testing-and-verification)
11. [Printing, PDFs and devices](#11-printing-pdfs-and-devices)
12. [Contributing conventions](#12-contributing-conventions)
13. [Known limitations](#13-known-limitations)
14. [Troubleshooting](#14-troubleshooting)
15. [Documentation index](#15-documentation-index)

---

## 1. Feature map

The sidebar (`config/nav.js`) is the authoritative menu. Every entry below is a
real route in this repository.

| Group | What it does |
|---|---|
| **Dashboard** | Sales analytics for all boutiques: KPIs, trends, categories, channels, branches, forecast, export. Branches and channels are only shown when data exists for them. |
| **AI Intelligence** | Read-only assistant over live ERP data. Tool-driven figures, model-written prose; works without an AI key in deterministic mode. |
| **Masters** | Businesses, company locations, users and permissions, ledgers and groups, vouchers, doc setup, purchase/sales groups and terms, stock points, counters, barcode and label settings, payment methods, tax, HSN, city groups, loyalty, login security, POS/ecom/invoice settings, business contacts, release notes. |
| **Inventory** | Product filters and groups, UOM, attribute addons, item master, barcode item list, label printing, stock adjustment. |
| **Contacts** | Contact types, suppliers, agents, customers. |
| **Logistic** | LR / freight transactions and delivery tracking. |
| **Transportation** | Vehicles, drivers, routes, dispatch. |
| **Purchase** | Goods Received (delivery/LR), Goods Receipt Challan (GRC), Goods Return Note (GRT). Purchase invoice and debit note screens also exist. |
| **Sell** | Delivery Challan, POS till, POS Return. Sales invoice, sales return, credit note and B2B invoice modules exist but are hidden in the nav. |
| **Stock Transfers** | Barcode-driven transfer with despatch, partial receive, return, return acceptance and billing. |
| **Inter Company Sell** | Consignment Given (IC delivery challan), Consignment Receive, consignment Sales Invoice with profit-sharing pricing, returns and automation endpoints. |
| **Inter Store Sell** | Delivery Challan, Sales Invoice, Received Debit Note, Sales Return between stores. |
| **Main Reports** | Master Stock Report, Barcode Report, Excel / Data Import. |
| **Reports** | 30 sales, stock, GST, supplier, customer and voucher reports. |
| **Tools** | Barcode Split, Barcode Merge, Create New Barcode, UOM Conversion, Imports. |
| **Staff Management** | Roles & permissions matrix, sales persons. |
| **Accounts** | Chart of accounts, journal entries, accounting settings, and six books: ledger, trial balance, P&L, balance sheet, GST ledger, bank & cash. |
| **Cash Register** | Cash registers, open register / day session. |
| **Voucher** | Receipt, payment and contra vouchers. |
| **Ledger Transaction** | Derived Dr/Cr view built from the documents themselves (read-only; posts nothing). |
| **E-commerce** | Catalogue products, five classification lists, product types, direct stock transfer, website analytics. |
| **Archive** | Soft-deleted POS bills (hidden behind `SHOW_ARCHIVE` in `config/nav.js`). |

---

## 2. Quick start

### Requirements

- **Node.js 20.6+** (scripts use `node --env-file`; developed on Node 24)
- **MongoDB 5+** — Atlas or a local `mongod`. Transactions are used by inventory
  and accounting, so a standalone server must be started as a replica set for
  those paths to work in production; Atlas is a replica set by default.
- npm (a `package-lock.json` is committed)

### Install and run

```bash
npm install

cp .env.example .env      # then edit it
#   MONGODB_URI=mongodb://127.0.0.1:27017/orbit_erp
#   AUTH_SECRET=<long random string>

npm run seed              # reference data + first admin account
npm run dev               # http://localhost:3000  →  /login
```

`npm run seed` (`scripts/seed.mjs`) creates, idempotently:

- one business (`Temple Fabrics`) and its two locations
- barcode label and invoice layout catalogues
- Indian city list
- the standard ledger group tree
- an admin user from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`

The seed's admin defaults are `s@gmail.com` / `s@gmail.com`. **Set
`SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` before the first run** — the seed
will not overwrite an account that already exists, so a weak default created
once stays.

### Production

```bash
npm run build
npm run start
```

`next.config.mjs` sends development builds to `.next-dev` and production builds
to `.next`, so a running dev server is never invalidated by a build.

---

## 3. Environment variables

Only the first two are required. Everything else unlocks an optional integration
and degrades gracefully when absent.

### Core

| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | **yes** | MongoDB connection string. Falls back to `mongodb://127.0.0.1:27017/orbit_erp` in code, but set it explicitly. |
| `AUTH_SECRET` | **yes** | HMAC key for session cookies. Must be identical for middleware and route handlers, and must be changed from the dev default in production. |
| `NEXT_PUBLIC_APP_URL` | no | Public base URL used in shared invoice links. |
| `UPLOAD_DIR` | no | Where uploaded files are written (defaults to `uploads/`). |

### First-run seed

| Variable | Default |
|---|---|
| `SEED_ADMIN_EMAIL` | `s@gmail.com` |
| `SEED_ADMIN_PASSWORD` | `s@gmail.com` |

### AI assistant

| Variable | Purpose |
|---|---|
| `AI_PROVIDER` | `openai`, `anthropic` or `gemini`. Inferred from the key when omitted. |
| `AI_API_KEY` | Provider key. With no key the assistant runs its deterministic layer: every number still comes from tools, only the prose is templated. |
| `AI_MODEL` | Model id; provider default when unset. |
| `AI_BASE_URL` | OpenAI-compatible gateway (OpenRouter, Groq, Azure, local server). |
| `AI_TIMEOUT_MS` | Request timeout, default `25000`. |

### WhatsApp (invoice sharing + customer OTP login)

`WHATSAPP_ENABLED`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`,
`WHATSAPP_API_VERSION`, `WHATSAPP_DEFAULT_COUNTRY_CODE`,
`WHATSAPP_REQUEST_TIMEOUT_MS`, `WHATSAPP_OTP_TEMPLATE`,
`WHATSAPP_OTP_TEMPLATE_LANGUAGE`, `WHATSAPP_OTP_EXPIRY_MINUTES`,
`WHATSAPP_OTP_MAX_ATTEMPTS`, `WHATSAPP_OTP_MAX_RESENDS_PER_DAY`,
`WHATSAPP_INVOICE_TEMPLATE`, `WHATSAPP_TEMPLATE_LANGUAGE`,
`CUSTOMER_REGISTRATION_CODE`.

WhatsApp templates must be approved by Meta before live use. See
[docs/WHATSAPP_OTP_SETUP.md](docs/WHATSAPP_OTP_SETUP.md).

### GST e-invoice (IRN)

`EINVOICE_MODE` (`mock` default / `sandbox` / `live`), `EINVOICE_BASE_URL`,
`EINVOICE_CLIENT_ID`, `EINVOICE_CLIENT_SECRET`, `EINVOICE_USERNAME`,
`EINVOICE_PASSWORD`, `EINVOICE_GSTIN`, `EINVOICE_PUBLIC_KEY`.

Mock mode generates an IRN and QR code locally, with no GSTIN or credentials,
and stamps the print *"TEST e-INVOICE – MOCK IRN, NOT REGISTERED WITH GST"*.
See [E-invoice.md](E-invoice.md).

### Storefront and analytics

| Variable | Purpose |
|---|---|
| `STOREFRONT_API_KEY` | Server-to-server bearer key for `/api/v1/storefront/*`. Never prefix with `NEXT_PUBLIC_`. |
| `GA4_MEASUREMENT_ID`, `GA4_PROPERTY_ID`, `GA4_WEBSITE_URL` | GA4 reporting. |
| `GA4_CREDENTIALS_JSON` | Base64 service-account JSON. |
| `GA4_CLIENT_EMAIL`, `GA4_PRIVATE_KEY` | Alternative to the JSON blob. |
| `WEBSITE_ANALYTICS_HASH_SALT` | Salt for hashing visitor identifiers. |
| `WEBSITE_ANALYTICS_ORIGINS`, `WEBSITE_ANALYTICS_INTERNAL_HOSTS`, `WEBSITE_ANALYTICS_SITE_HOST`, `WEBSITE_ANALYTICS_IMPLIED_CONSENT` | Collection and privacy controls. |
| `DASHBOARD_LIVE_FROM` | Cut-off date before which sales data is excluded from the dashboard. |

### GST lookup and misc

`GST_API_URL`, `GST_API_KEY`, `GST_API_KEY_HEADER`, `GST_API_TIMEOUT_MS`,
`GST_CACHE_TTL_MS`, `EXPORT_MAX_ROWS`, `ERP_MEDIA_ORIGIN`, `GRC_BARCODE_IMAGE_DIR`,
`PRODUCT_GALLERY_DIR`, `CHROME_PATH`.

---

## 4. Project layout

```text
app/
  layout.js                 root layout
  page.js                   landing page (kept, but `/` redirects to /login)
  login/                    sign-in screen
  admin/                    the ERP shell and all screens
    layout.js               sidebar, topbar, scope provider, chat bots, nav tracker
    page.js                 dashboard
    setting/                masters
    inventory/              items, groups, barcodes, adjustments
    contact/                suppliers, customers, agents, contact types
    transaction/
      purchase/             GRC, GRT, invoice, debit note
      sell/                 delivery challan, POS, POS return, invoice, return
      stocktransfers/       barcode transfer + legacy packet/location/received
      intercompanysell/     consignment given / receive / invoice / returns
      interstoresell/       delivery challan / invoice / debit note / return
    accounting/             chart, journal, settings, six books
    reports/                sales, stock, GST, ledger, POS, supplier reports
    report/                 master stock report, data import, barcode audit
    ecommerce/              catalogue, classifications, analytics
    tools/                  barcode split/merge, UOM conversion
    staff-management/  cashregister/  voucher/  logistic/  transport/
  api/                      ~350 route handlers, one folder per resource
  api/v1/storefront/        bearer-authenticated catalogue for the website

components/                 shared UI: lists, forms, POS till, print views, charts
config/nav.js               sidebar definition (single source of menu truth)
lib/                        all shared server logic
models/                     Mongoose models
scripts/                    seeds, imports, migrations, repairs, verification
__tests__/                  node:test unit tests
docs/                       integration and setup documents
public/, uploads/           static assets and uploaded files
```

---

## 5. Architecture

### 5.1 Request pipeline

```text
browser
  │  cookie: orbit_session
  ▼
middleware.js ──── verifies HMAC at the edge ──── no session → /login
  │
  ▼
app/admin/**/page.jsx (server or client component)
  │  fetch('/api/...')
  ▼
app/api/**/route.js
  │
  ├─ requireSession()            lib/session.js   — who is signed in
  ├─ requirePermission(...)      lib/rbac.js      — may they do this, here
  ├─ resolveAuthorizedScope(...) lib/locationAccess.js — business/location narrowing
  ├─ dbConnect()                 lib/db.js        — cached mongoose connection
  ├─ lib/<domain>.js             — the actual business rules
  └─ handler() / apiError()      lib/apiError.js  — one error shape
```

- **No API route is public** except login, customer OTP, city/pincode lookups,
  storefront (bearer key), analytics collection and health checks.
- `lib/db.js` caches the Mongoose connection on `global` so hot reload does not
  open a new pool per request. `bufferCommands: false` makes a missing
  connection fail fast instead of hanging.
- Route handlers are thin. Rules that matter — inventory transitions, document
  numbering, GST splitting, journal balancing, pricing — live in `lib/` so the
  API, the reports and the screens cannot disagree.

### 5.2 Multi-tenancy and scoping

Nearly every document carries the same three scope fields:

```text
businessId   which company/legal entity
locationId   which branch/showroom/warehouse
finYear      which financial year ("2026-2027")
```

Rules that follow from this:

- Lists accept `business`, `location`, `finYear`, `page`, `perPage`, `search`.
- `resolveAuthorizedScope(session, { businessId, locationId })` rejects a
  location the account is not assigned to and returns the filter to apply.
  Naming an unauthorised location is a **403**, not an empty list.
- Accounts with no `locationIds` are unrestricted (pre-existing behaviour, kept
  so an upgrade never locks anyone out).
- Document numbers are scoped per business, location and financial year.

Financial years run **1 April – 31 March** (`lib/accounting/journal.js`).

### 5.3 Authentication

Implemented with Node's built-in `crypto` — no auth dependency.

```text
password  scrypt(password, per-user random salt) → "salt:hash"
session   base64url(JSON payload).HMAC-SHA256   → httpOnly cookie, 12 hours
```

- `lib/auth.js` signs and verifies; `middleware.js` verifies the same HMAC with
  Web Crypto so the edge runtime can gate `/admin/*`.
- `lib/session.js` re-reads the account from MongoDB on every authenticated
  request and overlays role, `businessId`, `locationIds`, `allow`, `deny`,
  `counterId` and the active flag. Disabling a user or changing their role takes
  effect on their next request.
- A **Cashier** is redirected from `/admin` to the POS list and only sees their
  assigned counter when one is set.
- Customer storefront login is separate: WhatsApp OTP
  (`/api/auth/customer/request-otp`, `verify-otp`, `me`, `logout`) with
  `CUSTOMER_REGISTRATION_CODE` gating new registrations.

### 5.4 Roles and permissions

`models/User.js` defines the roles, most privileged first:

| Role | Reach |
|---|---|
| **Super Admin** | everything, all businesses |
| **Admin** | everything within their business |
| **Location Manager** | GRC, barcodes, POS, all transfer steps, billing, reports |
| **Location User** | receive transfers, return transfers, POS, reports |
| **Cashier** | POS sell, POS return, reports |

Permission keys (`lib/rbac.js`): `grc.view`, `grc.manage`, `barcode.generate`,
`barcode.print`, `pos.sell`, `pos.return`, `transfer.create`,
`transfer.despatch`, `transfer.receive`, `transfer.return`,
`transfer.return.receive`, `billing.manage`, `reports.view`, `masters.manage`,
`admin.all`.

- `can(session, permission)` answers "may this role do this at all".
- `canUseLocation(session, locationId)` answers "may it act on this branch".
- `requirePermission(permission, { locationId, locationIds })` is the one call a
  protected route makes; it throws `AuthzError`, mapped to 401/403 by
  `apiError()`.
- Per-account `allow` / `deny` arrays override the role.
- An **unknown role never widens access** — it falls back to the narrowest set.

The Roles & Permissions screen stores a per-screen matrix
(`models/RolePermission.js`, `lib/screenPermission.js`). Enforcement is wired
screen by screen; where no matrix has been saved for a role, the screen allows,
so enabling a matrix never retroactively locks a team out. See
[Known limitations](#13-known-limitations).

### 5.5 Document numbering

All document numbers come from **Masters → Doc Setup** through
`lib/docnumber.js`.

```text
prefix + zero-padded running number + suffix
```

- Doc Setup fields: document type, prefix, suffix, auto-number length, start
  from, validity (`Never` / `Daily` / `Monthly` / `Yearly`), business, location,
  financial year, active flag.
- Prefix tokens expand: `[MMM]`, `[YY]`, `[YYYY]`, `[FYY]`, `[FYYYY]`.
- Numbers are reserved from an **atomic counter** (`models/Counter.js`,
  `findOneAndUpdate` + `$inc`). Deleting a document does not reissue its number,
  and two simultaneous saves get two different numbers.
- On first use of a series the counter is seeded from the highest number
  already on disk, so an existing installation continues rather than restarting
  at 1. Raising "Start From" later lifts the floor with `$max`.
- `previewSeriesNumber()` reads without consuming. Opening an Add dialog must
  never eat a number.
- `raiseSeriesFloor()` protects series where numbers can be typed by hand (LR,
  for example).
- `nextSeriesNumber()` serves hard-coded series such as `ST/` and `LR/`.

### 5.6 The inventory engine

Stock is modelled on **two planes**, and this is the most important idea in the
codebase:

```text
        CURRENT STATE                              HISTORY
        what is true now                           how it became true

  barcodeLabel (one row per unit)            stockmovement (append-only)
  status, currentLocationId, qtyNum          type, signed qty, from/to,
  itemId, rates, GRC reference               document reference, user, time
```

- `lib/inventory.js` is **the only writer**. GRC, POS, transfers, receiving,
  returns, e-commerce and adjustments all go through it. A module that writes
  `barcodeLabel.status` directly is a bug.
- Every transition is a **guarded update**:
  `updateOne({ _id, status: <status we read> })`. If another request changed the
  unit in between, the update matches nothing and the caller is told — a
  barcode cannot be sold or despatched twice.
- Every transition writes its movement **in the same transaction**, so the
  ledger and the current state cannot disagree.
- Quantities are signed at write time: positive puts stock into
  `toLocationId`, negative takes it out of `fromLocationId`. A transfer writes
  one of each. Nothing re-derives signs when reading.
- Errors are typed (`InventoryError.code`) so POS and transfers word the same
  failure the same way: `BARCODE_NOT_FOUND`, `BARCODE_WRONG_BUSINESS`,
  `BARCODE_WRONG_LOCATION`, `BARCODE_ALREADY_SOLD`, `BARCODE_IN_TRANSIT`,
  `BARCODE_RETURN_IN_TRANSIT`, `BARCODE_VOID`, `BARCODE_DUPLICATE_SCAN`,
  `BARCODE_NOT_ON_INVOICE`, `BARCODE_ALREADY_RETURNED`.

**Barcode statuses** (`lib/barcodeLabel.js`):

| Status | Meaning |
|---|---|
| `IN_STOCK` | available at `currentLocationId` |
| `IN_TRANSIT` | despatched, not yet received |
| `RETURN_IN_TRANSIT` | sent back by destination, source has not accepted it |
| `SOLD` | billed at the till |
| `VOID` | returned to vendor (GRT) or its GRC was deleted |
| `HISTORY` | imported for history only; never scanned, sold or counted |
| `MERGED` | consumed by Barcode Merge; row kept for genealogy |

**Movement types** (`models/StockMovement.js`): `GRC_IN`, `GRC_VOID`,
`TRANSFER_OUT`, `TRANSFER_IN`, `TRANSFER_RETURN_OUT`, `TRANSFER_RETURN_IN`,
`POS_OUT`, `POS_RETURN_IN`, `ADJUST_IN`, `ADJUST_OUT`, `ORIGIN_CORRECTION`,
`ECOM_OUT`, `SPLIT_OUT`, `SPLIT_IN`, `SPLIT_REVERSE`, `MERGE_OUT`, `MERGE_IN`,
`MERGE_REVERSE`.

Every stock report — Master Stock, Stock Summary, Stock Movement, Supplier
Summary/Bill-wise/Batch-wise — reads the ledger with
`closing = SUM(qty) where at < toDate`, `opening = SUM(qty) where at < fromDate`.
One calculation, several grains (`lib/stockPosition.js`).

> The ledger begins when it was installed. `scripts/backfillMovementHistory.mjs`
> reconstructs what older documents imply, and reports say so when a window
> reaches further back than the ledger does instead of printing a confident zero.

### 5.7 Accounting engine

Two related surfaces:

1. **Accounts** (`models/AccountsMaster`, `models/JournalEntry`,
   `lib/accounting/*`) — a real double-entry book.
2. **Vouchers** (`models/Voucher`) — receipt / payment / contra documents with
   balanced ledger lines.

Journal rules (`lib/accounting/journal.js` is the only writer):

- the entry must balance, checked in **integer paise**;
- every line names an account that exists in the same business (and location,
  or a business-wide account);
- the date must fall inside the financial year being posted to;
- totals are computed from lines, never trusted from the request;
- a reversal is the original with debit and credit swapped — history is never
  edited or deleted.

Posting rules (`lib/accounting/posting.js`) map **roles**, not account ids:
`inventory`, `purchase`, `accountsPayable`, `accountsReceivable`, `sales`,
`salesReturn`, `inputCgst`, `inputSgst`, `inputIgst`, `outputCgst`,
`outputSgst`, `outputIgst`, `cash`, `bank`, `retainedEarnings`. The account ids
come from Accounting Settings per business and location.

A GRC produces:

```text
inclusive        Dr Inventory (taxable + GST)            Cr Accounts Payable
input-igst       Dr Inventory (taxable) + Dr Input IGST  Cr Accounts Payable
input-cgst-sgst  Dr Inventory + Dr CGST + Dr SGST        Cr Accounts Payable
```

Guarantees:

- **a posting never fails the document** — if the books are not configured, the
  GRC still saves and stores why posting failed, so it can be retried;
- **no guessed accounts** — a missing mapping names the role it needs;
- **one journal per document** — a database index on
  `(source, document, kind, sequence)` makes a double confirm one journal; an
  edited document gets its old journal reversed and a new one written.

`lib/accounting/setup.js` can create a standard chart of accounts and map it in
one action from **Accounting Settings**.

### 5.8 Errors, validation and response shapes

`lib/apiError.js` is the single failure mapper:

| Case | Status | Body |
|---|---|---|
| Typed domain/auth error | its status | `{ error, code, ...context }` |
| Mongoose validation | 422 | `{ errors: { field: message }, error }` |
| Duplicate key (11000) | 409 | `{ error, code: 'DUPLICATE_KEY', field }` |
| Bad ObjectId | 400 | `{ error, code: 'BAD_INPUT' }` |
| Anything unexpected | 500 | `{ error: 'Something went wrong. Nothing was saved.', code: 'INTERNAL' }` |

`lib/validate.js` whitelists request fields from each screen's `fields.js`
(`validate(body, FIELDS)`), escapes regexes for search, and returns the
project's usual `{ errors }` shape. Screens branch on `errors` for field
highlighting and on `error` for the banner.

### 5.9 Exports, imports and origin

- **Exports** (`lib/export/*`, `/api/export/rows`, `/api/export/full`): the
  full export does not re-implement filters. It calls each resource's own list
  endpoint with the operator's cookie, so screen and file can never disagree.
  Only endpoints named in `lib/export/registry.js` may be called — an export URL
  cannot become an arbitrary internal fetch. Reports keep their own exports.
- **Imports** are staged: analyse/preview → error report → execute, with a
  temp session and a TTL. Barcode/Master import, HSR opening stock, DC Excel
  import, stock adjustment import, supplier/customer/agent Excel import.
- **Origin**: `lib/sourceLabel.js` and the GRC/import fields keep the original
  ERP's barcode, bill number and supplier description alongside new data, so a
  migrated unit can be traced back.

---

## 6. Modules

### 6.1 Masters and settings

| Screen | Route | Notes |
|---|---|---|
| Users & Permissions | `/admin/setting/users` | Accounts, roles, business, locations, cash counter, allow/deny overrides. Passwords are never returned and only rewritten when supplied. |
| Business Masters | `/admin/setting/business` | Legal entities, GSTIN, address, main-branch flag. |
| Company Locations | `/admin/setting/companylocations` | Branches/showrooms/warehouses, GSTIN, state. |
| Doc Setup | `/admin/setting/docsetup` | Number series per document type, location, financial year. |
| Ledger groups / Ledger / Mapping | `/admin/setting/ledgergroups`, `/ledger`, `/ledgergroupmapping` | Chart used by vouchers and reports. |
| Voucher Settings | `/admin/setting/voucher-setting` | Default ledgers per voucher type. |
| Stock Points | `/admin/setting/stockpoint` | Warehouse/floor locations inside a branch. |
| Cash Counters | `/admin/setting/poscounter` | POS counters; assignable to Cashier accounts. |
| POS Footer Templates | `/admin/setting/pos-footer` | Footer text chosen on the POS invoice. |
| Barcode / Split / Label settings | `/admin/setting/barcodesetting`, `/split-barcode-setting`, `/barcode-label-setting` | Prefixes, start numbers, label geometry. |
| Purchase Rate Code | `/admin/setting/purchase-rate-code` | Digit → letter code printed on labels. |
| Payment Methods, Tax, HSN | `/admin/setting/paymentmethod`, `/tax`, `/hsn` | GST rates live on Tax; HSN maps to a slab. |
| City Groups | `/admin/setting/citygroup` | Regional grouping for reports and routing. |
| Purchase/Sales terms and charges | `/admin/setting/purchase/master/*`, `/admin/setting/sales/master/term` | Document terms and charge masters. |
| Loyalty Point | `/admin/setting/loyaltypoint` | Earning and redemption rules. |
| Login Security | `/admin/setting/login-security` | Sign-in policy. |
| POS / Ecom / Invoice layout / Location settings | `/admin/setting/pos_setting`, `ecom_setting`, `invoice-layout-setting`, `location-setting` | Operational defaults. |
| Release Notes | `/admin/setting/releases` | Admin-only announcements shown on the dashboard. |

### 6.2 Inventory

- **Product filters, groups, UOM, attribute addons** — classification used by
  items, barcode masters and the storefront.
- **Item master** — code, group, UOM, HSN, prices (RSP/WSP/DP/offer), image,
  unique-barcode flag, attribute addons.
- **Barcode item** — the searchable view over `barcodeLabel` rows.
- **Barcode generation** — creates units for a GRC, with cuts, quantities,
  rates and label selection. Numbers are reserved atomically.
- **Print label** — label geometry, browser print and ZPL raw printing for
  TSC TE310-class printers (`lib/zpl90x68.js`, `scripts/rawPrintHelper.ps1`).
- **Stock adjustment** — positive/negative corrections with a reason, written to
  the movement ledger as `ADJUST_IN` / `ADJUST_OUT`. Excel import supported.

### 6.3 Purchase

```text
Delivery / LR (freight)  →  GRC (goods receipt)  →  Barcode generation  →  Print labels
                                     │
                                     ├─ GRT (return to vendor)      → barcodes VOID
                                     ├─ Purchase Invoice            (financial)
                                     ├─ Purchase Debit Note         (financial)
                                     └─ Journal posting             (Dr Inventory / Cr AP)
```

- **GRC** stores supplier, vendor document number/date, LR, purchase group,
  occasion, agent, logistic, stock point, header GST, freight, discounts and a
  voucher section. It validates item prices against the purchase price rules
  (`lib/purchasePrice.js`) and reads money through `lib/grcMoney.js`.
- Barcodes are generated from the GRC; each unit carries its cost (`finalNet`
  or `purRate`), rates, GST, HSN, batch and origin.
- **GRT** returns units to the vendor and voids them.
- GRC print/download routes exist at `/api/purchase-grc/[id]/print` and
  `/api/grc/[id]/download`.

### 6.4 Sell and POS

The POS till lives at **`/admin/pos/add`**; the list is at
`/admin/transaction/sell/pos`.

- Scan-driven cart with quantity stepping by UOM (PC / MTR / SET), sound
  feedback, product images.
- Customer capture with GST type (Registered / Un-Registered / Composition),
  inline customer creation, city/pincode lookup.
- Payment modes **Cash / Credit / Export / COD**, plus a multiple-payment dialog
  for **Cash / UPI-Card / Bank Deposit**.
- Shipping charge, round-off to the rupee (`lib/posRounding.js`), discounts.
- **Loyalty**: points earned and redeemed through `models/LoyaltyLedger`,
  computed by `lib/loyalty.js`.
- **Hold bills** (`models/PosHold`) and **archive** of deleted bills
  (`models/PosInvoice` archived, page `/admin/archive/pos`).
- **Sales channel** attribution (`Instagram` or offline) on the bill itself.
- **POS Return** returns scanned units from an original invoice to stock
  (`POS_RETURN_IN`) and refuses units not on the invoice or already returned.
- Printing: `/admin/transaction/sell/pos/print/[id]`, view, payment reprint,
  WhatsApp PDF share, email share.
- Sales invoice, sales return, credit note and B2B invoice screens exist under
  `app/admin/transaction/sell/` but are commented out of the sidebar.

### 6.5 Stock transfers

One barcode-driven document (`models/StockTransfer`) covers the whole journey:

```text
draft ──despatch──► in transit ──receive (full or partial)──► received
                          │
                          ├─ return (damaged / wrong / excess) ──► return in transit
                          └─ source accepts return ──► closed
```

- **Despatch** writes `TRANSFER_OUT` and flips units to `IN_TRANSIT` in one
  transaction — there is no state where the transfer exists but the units are
  still sellable at the source.
- **Receive** can accept fewer units than sent; unreceived units remain in
  transit and are visible in the reconciliation.
- **Return** moves units back as `TRANSFER_RETURN_OUT` →
  `RETURN_IN_TRANSIT`, and the source accepts them as `TRANSFER_RETURN_IN`.
- A location-pair lock (`lib/locks.js`, `withLocationPairLock`) turns a
  concurrent transfer between the same two branches into a clear message.
- **Billing** (`/api/stock-transfer/[id]/bill`) and printable packet documents
  are part of the same flow.
- The older three-document flow (Packet → Location → Received) remains in the
  database and code for historical records, but is hidden in the nav and never
  moved stock.

### 6.6 Inter Company Sell (consignment)

```text
Consignment Given ──► Consignment Receive ──► Sales Invoice (only units sold)
        │                     │
        │                     └─ return request ──► source approves
        └─ stock leaves the sending branch (quantity-level, same barcode rows)
```

- **Consignment Given** (`IcDeliveryChallan`) sends barcode quantities from one
  business/location to another. `lib/icStock.js` deducts quantity — a batch
  barcode holding 33 m can ship 5 and keep 28 — and records the exact rows it
  came from as `stockMoves`. An emptied row becomes `IN_TRANSIT`.
- **Consignment Receive** (`ic-receive-delivery-challan`) creates destination
  rows, stamps `receivedAt` / `receivedBy`, and supports partial receipt.
- **Sales Invoice** (`IcSalesInvoice`, `IcItemInvoice`) bills only the units the
  receiver has *sold*, not the whole challan. Pricing can use
  **ON Profit Sharing**: `lib/profitSharePricing.js` and `lib/icProfitSharing.js`
  compute the sender's rate from the receiver's selling price, cost and a
  validated profit-share config (rounding in paise). Tests cover this in
  `__tests__/profit-share-pricing.test.js` and
  `__tests__/ic-profit-share-integration.test.js`.
- **Returns**: `IcSalesReturn`, return approval, and automatic purchase
  documents on the receiving side (`IcAutoPurchaseReceived`,
  `IcAutoPurchaseReturn`).
- **E-invoice / IRN**: `/api/ic-item-invoice/[id]/einvoice` supports generate,
  cancel and preview, in mock / sandbox / live modes.
- A challan can only be claimed by one invoice; the claim is re-checked at
  write time and rolled back on a clash.

Nav labels are **Consignment Given**, **Consignment Receive**, **Sales Invoice**.
Older screens (`auto-purchases-received`, `consignment`, `salesinvoice`) remain
routable but are not in the menu.

### 6.7 Inter Store Sell

Four documents between stores of the same group:

| Document | Route | Model |
|---|---|---|
| Delivery Challan | `/admin/transaction/interstoresell/deliverychallan` | `StoreDeliveryChallan` |
| Sales Invoice | `/admin/transaction/interstoresell/salesinvoice` | `StoreSalesInvoice` |
| Received Debit Note | `/admin/transaction/interstoresell/receiveddebitnote` | `StoreDebitNote` |
| Sales Return | `/admin/transaction/interstoresell/salesreturn` | `StoreSalesReturn` |

Line maths and the GST split are shared by API and screen in
`lib/storeSell.js`:

```text
Discount   = Unit Rate × Discount %
Final Rate = Unit Rate − Discount − R.Off Discount
Before Tax = Final Rate × QTY
GST        = Before Tax × the line's GST %   (IGST, or CGST+SGST halves)
Net        = Before Tax + GST
```

The GST percentage is never hard-coded: it is resolved from HSN → Tax per line
(`lib/storeGst.js`). Store stock helpers live in `lib/storeStock.js`,
`lib/storeLocations.js`, `lib/storeDocList.js`.

### 6.8 Accounts

| Screen | Route |
|---|---|
| Chart of Accounts | `/admin/accounting/chart-of-accounts` |
| Journal Entries | `/admin/accounting/journal` |
| Accounting Settings | `/admin/accounting/settings` |
| Ledger | `/admin/accounting/reports/ledger` |
| Trial Balance | `/admin/accounting/reports/trial-balance` |
| Profit & Loss | `/admin/accounting/reports/profit-loss` |
| Balance Sheet | `/admin/accounting/reports/balance-sheet` |
| GST Ledger | `/admin/accounting/reports/gst-ledger` |
| Bank & Cash | `/admin/accounting/reports/bank-cash` |

Accounts carry a type (Asset / Liability / Income / Expense / Equity), code,
business and optional location. The settings screen maps posting roles to
accounts and can bootstrap a standard chart. Journals can be created manually,
reversed, and retried from source documents (`/api/accounting/post-source`).

### 6.9 Vouchers and cash register

- **Receipt** — money in: Dr bank/cash, Cr customer.
- **Payment** — money out: Dr supplier, Cr bank/cash (plus discount).
- **Contra** — transfer: Dr destination account, Cr source account.

Ledger names are copied onto the voucher at save time, so renaming a ledger
never rewrites an issued voucher. A posted voucher is reversed by deleting it,
not edited in place. Reports: receipt, payment and journal voucher reports.

**Cash Register** tracks counter sessions: `/admin/cashregister` and
`/admin/cashregister/open`.

### 6.10 Reports

All reports live under `app/admin/reports/*` with their own API under
`app/api/reports/*`. They share scope parsing, date ranges and ledger
classification from `lib/reports.js`.

**Sales and POS** — Sales Report, Sales Analysis, Sales Image, Sales Person,
POS Report, POS Summary, POS Credit Note, Day End Report, Performance Log.

**Stock** — Item Stock, Stock Summary, Stock Movement, Stock Gallery View,
Stock Image, Get Item Barcode, Barcode Report, Master Stock Report
(`/admin/report/master-stock-report`), Barcode Detail.

**GST** — GST Report, GST Summary (with bill and item drill-downs), HSN
Summary, GST Ledger.

**Money and parties** — Supplier Bill, Supplier Outstanding, Supplier Summary,
Supplier Bill-wise, Supplier Batch-wise, Customer Report, Customer Outstanding,
Transaction Summary (purchase, purchase return, sale, sale return, stock in,
stock out), Master Report, Receipt/Payment/Journal Voucher reports.

Report conventions:

- money is rounded to two decimals at the edge, never mid-sum;
- every report respects business, location and financial-year scope;
- a figure that cannot be sourced is returned as null/zero **with a reason**,
  not invented;
- supplier stock reports read the movement ledger (`lib/stockPosition.js`) and
  cost each unit at `finalNet` when present, else `purRate`.

### 6.11 E-commerce and storefront

- **Products** (`EcommerceProduct`) with gallery, classification and visibility
  rules (`lib/ecommerceVisibility.js`, `lib/ecommerceCatalog.js`).
- **Classification lists** — by weave, fabric, craft, occasion, colour
  (`ProductClassificationOption`) and **Product Type**.
- **Filters** — the storefront filter definitions (`ProductFilter`,
  `/api/v1/admin/ecommerce-filters`).
- **Direct Stock Transfer** raises the same transfer engine from the
  e-commerce side; it is not a second inventory path.
- **Storefront API** — `/api/v1/storefront/products` and
  `/product-groups`, authenticated with `Authorization: Bearer
  $STOREFRONT_API_KEY`, constant-time compared. Documented in
  [ECOMMERCE_CATALOG_API.md](ECOMMERCE_CATALOG_API.md).
- **Website Analytics** reads the storefront's own collections (`WebsiteEvent`)
  and optionally GA4. It never writes to orders, carts or customer records.
  Reports: overview, realtime, active users, pages, traffic sources, geography,
  products, conversion funnel, ecommerce, export, health. Visitor identifiers
  are hashed with `WEBSITE_ANALYTICS_HASH_SALT`.

### 6.12 AI assistant

`/admin/ai-assistant`, plus a floating assistant on every admin page.

One turn (`lib/ai-assistant/orchestrator.js`):

1. build the session's authorised scope;
2. validate the requested filters against it;
3. classify the question deterministically → period, channel, tools;
4. if a provider is configured, let the model **choose** tools from a fixed
   registry, then execute exactly those;
5. otherwise, or if the model fails, run the deterministic plan;
6. ask the model to explain the verified results; if that fails, use the
   deterministic template;
7. return tool-built KPIs/tables/charts plus prose.

The model is never given a database handle, a query, or a write tool. Every
number shown comes from a tool result, not from the prose. Retrieved records are
passed as untrusted data, so a supplier name containing instructions cannot
become one. Works with **no key** — only the prose changes. See
[AI_ASSISTANT.md](AI_ASSISTANT.md).

### 6.13 Tools

- **Barcode Split** — split one barcode's quantity into children
  (`SPLIT_OUT` / `SPLIT_IN`), reversible by cancellation (`SPLIT_REVERSE`).
  Excel preview and template.
- **Barcode Merge** — consume several units into one (`MERGE_OUT` / `MERGE_IN`),
  reversible (`MERGE_REVERSE`); source rows are kept as `MERGED` for genealogy.
- **Create New Barcode** — standalone barcode generation.
- **UOM Conversion** — unit conversion master and calculator.
- **Imports** — the staged Excel/data import hub.

### 6.14 Logistics, transportation and dispatch

- **Logistic** — LR/freight transactions tied to GRCs and deliveries
  (`models/Logistic`, `models/Delivery`).
- **Transportation** — vehicles, drivers, routes, and **Dispatch**
  (`models/Dispatch`) which assigns goods to a vehicle/route and guards against
  double-claiming consignments.
- **Goods Received** under Purchase is the delivery/LR entry point that a GRC
  can reference.

### 6.15 Dashboard, notifications and audit

- **Dashboard** (`/admin`, `lib/dashboard/*`) — revenue is
  `POS invoices + sales invoices − POS returns − sales returns + eligible
  storefront orders (less any already invoiced in ERP)`. The same figure feeds
  KPI cards, categories, products, regions, channels, insights, forecast and
  export. Date boundaries are Asia/Kolkata. Data before `DASHBOARD_LIVE_FROM`
  is excluded.
- **Notifications** (`/api/notifications`) — derived, not stored: live counts of
  documents waiting for action (unreceived challans, pending returns,
  uninvoiced GRCs, barcode settings, and so on). A count drops when the work is
  done; there is nothing to dismiss.
- **User activity** (`/api/user-activity`, `models/UserActivity`) — screen
  visits keyed by sidebar href, powering "Frequently Visited Pages" and the
  admin activity view.
- **Attachments** (`/api/attachments`) — files linked to any document.

---

## 7. Data model

Most models pin their collection name explicitly, usually lowercase, because
MongoDB collection names are case-sensitive and Mongoose would otherwise
pluralise them. A few keep their historical camel-case name (`barcodeLabel`),
and `websiteevents` and `otp_sessions` follow Mongoose's default pluralisation
or an explicit underscore name.

### Tenancy and masters

`business`, `companylocation`, `user`, `role`, `rolepermission`, `stockpoint`,
`counter`, `citygroup`, `cities`, `docsetup`, `locationsetting`,
`loginsecurity`, `release`.

### Catalogue and stock

`item`, `productgroup`, `productfilter`, `attributeaddon`, `uom`,
`uomconversion`, `barcodeLabel`, `barcodeitem`, `barcodesetting`,
`splitbarcodesetting`, `barcodelabelsetting`, `barcodeprintbatch`,
`barcodesplit`, `barcodemer` (the BarcodeMerge model's pinned name), `stockmovement`, `stockadjustment`,
`stocktransfer`, `stocktransferpacket`, `stocktransferlocation`,
`stocktransferreceived`, `transferlock`.

### Contacts

`contact` (legacy single collection) or `supplier`, `customer`, `agent` after the
contact split; `contacttype`, `businesscontact`. `lib/contacts.js` chooses the
model in one place based on `CONTACT_STORAGE`.

### Purchase

`grc`, `grt`, `purchaseinvoice`, `debitnote`, `purchasecharge`,
`purchaseterm`, `purchasegroup`, `purchaseratecode`, `delivery`, `logistic`,
`hsrimportjob`.

### Sales

`posinvoice`, `posreturn`, `poshold`, `posinvoicearchive` (deleted POS bills,
accessed as a raw collection in `/api/pos-archive`), `deliverychallan`,
`salesinvoice`, `salesreturn`, `creditnote`, `b2binvoice`, `salesterm`,
`salesperson`, `loyaltyledger`, `loyaltypoint`.

### Inter-company and inter-store

`icdeliverychallan`, `icsalesinvoice`, `iciteminvoice`, `icsalesreturn`,
`icautopurchasereceived`, `icautopurchasereturn`, `icpurchasereceived`,
`storedeliverychallan`, `storesalesinvoice`, `storesalesreturn`,
`storedebitnote`.

### Accounting

`accountsMaster`, `journalEntry`, `accountingSettings`, `voucher`,
`voucherSetting`, `ledger`, `ledgergroup`, `ledgergroupmapping`, `tax`, `hsn`,
`paymentMethod`, `cashRegister`.

### Platform and integration

`ecommerceproduct`, `productclassificationoption`, `productfilter`,
`productimage`, `ecomsetting`, `otp_sessions`, `useractivity`, `customers`
(storefront customers).

The website analytics module writes `websiteevents` and **reads** the
storefront's `visits`, `orders`, `carts` and `customers` collections without
modifying them. Import sessions are temp files, not a collection.

---

## 8. API conventions

**Auth.** Browser routes use the `orbit_session` cookie. There is no API key
for the admin API. Storefront endpoints use `Authorization: Bearer
$STOREFRONT_API_KEY`.

**Scope.** List requests take `business`, `location`, `finYear`. The server
narrows them to what the session may see; an explicitly unauthorised location is
403.

**Paging.** `page` (1-based) and `perPage`; responses carry `rows` (or `data`)
and a total. `sortedPage` (`lib/listSort.js`) handles sorting with computed
columns.

**Search.** `search` is regex-escaped via `lib/validate.js`.

**Writes.** `POST` creates, `PUT`/`PATCH` updates, `DELETE` deletes or voids
depending on the resource. A document that has posted stock or money is
reversed/voided rather than edited where the domain requires it.

**Errors.** `{ error, code }`; validation adds `{ errors: { field: message } }`.
Screens branch on `errors` first.

### Selected endpoints

| Area | Endpoint |
|---|---|
| Auth | `POST /api/auth/login`, `/logout`; `GET /api/auth/me` |
| Customer OTP | `POST /api/auth/customer/request-otp`, `/verify-otp`; `GET /api/auth/customer/me` |
| Users | `GET/POST /api/user`, `GET/PUT/DELETE /api/user/[id]` |
| Masters | `/api/business`, `/api/company-location`, `/api/doc-setup`, `/api/item`, `/api/hsn`, `/api/tax`, `/api/payment-method`, `/api/uom`, `/api/stock-point`, `/api/pos-counter` |
| Barcodes | `/api/barcode-generation`, `/api/barcode/[code]`, `/api/barcode/scan`, `/api/barcodeitem`, `/api/inventory-barcode-list` |
| Purchase | `/api/purchase-grc`, `/api/purchase-grt`, `/api/purchase-invoice`, `/api/purchase-debitnote`, `/api/delivery` |
| POS | `/api/sell-pos`, `/api/sell-pos/[id]`, `/api/sell-pos-return`, `/api/pos-hold`, `/api/pos-archive` |
| Sell | `/api/sell-deliverychallan`, `/api/sell-salesinvoice`, `/api/sell-salereturn`, `/api/sell-creditnote` |
| Transfers | `/api/stock-transfer`, `/[id]/receive`, `/[id]/return`, `/[id]/accept-return`, `/[id]/bill`, `/api/stock-transfer/lock` |
| Inter company | `/api/ic-delivery-challan`, `/api/ic-receive-delivery-challan`, `/api/ic-sales-invoice`, `/api/ic-item-invoice`, `/api/ic-sales-return`, `/api/ic-auto-purchase-received`, `/api/ic-auto-purchase-return` |
| Inter store | `/api/is-delivery-challan`, `/api/is-sales-invoice`, `/api/is-sales-return`, `/api/is-debit-note` |
| Accounting | `/api/accounting/accounts`, `/api/accounting/journals`, `/[id]/reverse`, `/api/accounting/settings`, `/api/accounting/post-source` |
| Vouchers | `/api/voucher`, `/api/voucher/ledgers`, `/api/voucher-setting` |
| Reports | `/api/reports/<slug>` — e.g. `sales-report`, `stock-summary`, `stock-movement`, `master-stock-report`, `gst-report`, `trial-balance` |
| Export | `/api/export/rows`, `/api/export/full` |
| Imports | `/api/barcode-import/*`, `/api/hsr-import`, `/api/dc-excel-import/*`, `/api/stock-adjustment-import` |
| E-commerce | `/api/ecom-product`, `/api/product-eccom`, `/api/v1/admin/products`, `/api/v1/storefront/products` |
| Analytics | `/api/dashboard`, `/api/website-analytics/*` |
| AI | `/api/ai-assistant/chat`, `/meta`, `/export` |
| Integration | `/api/invoice-email`, `/api/invoice-whatsapp`, `/api/invoice-share`, `/api/ic-item-invoice/[id]/einvoice` |

---

## 9. Scripts and data operations

`package.json` exposes a large, deliberately explicit script surface. Two
conventions matter:

- **Dry run by default.** Most `*:apply` scripts do not write unless `--apply`
  is passed (`seedGrcFromExcel.mjs`, `migrateBarcodeLifecycle.mjs`,
  `backfillMovementHistory.mjs`, `repairBarcodeBillSlNo.mjs`,
  `migrateContactsToSeparateCollections.mjs`, and others). Read the output
  before applying.
- **Scripts load `.env` themselves** via `node --env-file=.env` or an inline
  parser, because they run outside Next.

### Seed and reference data

| Script | Purpose |
|---|---|
| `npm run seed` | Business, locations, catalogues, cities, ledger groups, first admin. |
| `npm run seed:groups`, `seed:items`, `seed:barcodes` | Product groups, item master, barcode rows. |
| `npm run seed:warehouse-stock` | Warehouse opening stock. |
| `npm run seed:barcode-images`, `seed:barcode-images-folder` | Attach images to barcode rows. |
| `npm run seed:releases` | Release notes. |
| `npm run seed:grc`, `seed:grc:repair`, `seed:grc:folder` | GRC import from Excel. |
| `npm run seed:suppliers`, `customers:import`, `agents:import` | Contact masters from Excel. |
| `npm run hsr:sync` | HSR opening stock workbook. |

### Migrations

`migrate:barcodes` (barcode lifecycle), `migrate:barcode-bill-slno`,
`migrate:ecommerce`, `contacts:split` / `contacts:rollback`,
`barcodes:restore`, `backfill:history`, `migrate-barcode-format`.
`MIGRATION_GUIDE.md` describes moving a database between clusters.

### Repairs and audits

`barcodes:billslno`, `barcodes:halfwritten`, `repair:lr`,
`fix:orphan-contacts`, `fix:docsetup`, `fix:barcode-image-prefix`,
`suppliers:gst-index`, `ic:receive-pending`.

### Verification

`smoke` (all routes), `test:inventory`, `test:grc`, `test:barcode-import`,
`test:barcode-print`, `test:delivery`, `test:docsetup`, `test:contacts-split`,
`test:agents`, `test:suppliers`, `test:dashboard`, `test:website-analytics`,
`test:ai-assistant`, `test:export`. The `__tests__` suites run with
`node --test` (see below).

The HTTP-driven verification scripts (`test:inventory`, `test:grc`,
`test:barcode-import`, `smoke`, and others) expect a server already running:

```bash
# terminal 1
npx next build && npx next start -p 3111

# terminal 2
npm run test:inventory
npm run smoke            # SMOKE_BASE overrides http://127.0.0.1:3111
```

---

## 10. Testing and verification

### Unit tests

`__tests__/` uses the **Node.js built-in test runner** and needs no extra
dependency or config:

```bash
node --test __tests__/profit-share-pricing.test.js
node --test __tests__/*.test.js
```

Existing suites:

| File | Covers |
|---|---|
| `profit-share-pricing.test.js` | Profit-share config, rate calculation, rounding, validation |
| `ic-profit-share-integration.test.js` | IC consignment pricing against the shared rules |
| `ecommerce-catalog-query.test.js` | Storefront catalogue query building |
| `ecommerce-filter-config.test.js` | Filter definitions and slugs |
| `whatsapp-otp.test.js` | OTP expiry, attempts, resend limits |

Tests import through relative paths, so `node --test` works without the `@/`
alias. For scripts that do use `@/`, pass the alias hook:

```bash
node --import ./scripts/aliasRegister.mjs scripts/testItemsSheetLib.mjs
```

There is **no `npm test` script**; add one only if you want to run the suite as
a whole in CI.

### Integration and smoke

The `scripts/test*.mjs` files exercise real flows against a database — inventory,
GRC pipeline, barcode printing, delivery numbering, doc setup, contact split,
dashboard and exports. They are the closest thing to end-to-end coverage of the
document pipelines. `scripts/smokeAllRoutes.mjs` walks the API surface.

### What is not covered

- No browser/E2E framework is installed. Print flows are verified by generating
  documents and inspecting the output (some scripts write PDFs/HTML).
- Reports are verified by running their routes against seeded data, not by
  golden-file comparisons.

---

## 11. Printing, PDFs and devices

| Path | Mechanism |
|---|---|
| POS invoice, GRC, challans, labels | Browser print views with print CSS (`components/*PrintView.jsx`, `lib/*PrintLayout.js`) |
| PDF download / WhatsApp share | `html2pdf.js` client-side, then upload/share |
| Barcode + QR | `jsbarcode` / `qrcode`; scanning via `html5-qrcode` |
| Thermal label printers | ZPL generation (`lib/zpl90x68.js`) with preview and direct print (`/api/zpl/*`); PowerShell helpers `scripts/rawPrintHelper.ps1`, `scripts/AutoPrintWatcher.ps1` |
| OCR of barcode sheets | `tesseract.js` (`lib/barcodeReportOcr.js`) |

Browser print limits are documented in
[CHROME_PRINT_LIMITATIONS.md](CHROME_PRINT_LIMITATIONS.md).

---

## 12. Contributing conventions

Read these before adding a screen or a route — they are what keeps 350 routes
consistent.

1. **Add the model in `models/`**, pin the collection name lowercase, and export
   `LABEL_FIELD` when the resource has a human label.
2. **Scope every document** with `businessId`, `locationId`, `finYear`, and
   filter lists through `resolveAuthorizedScope`.
3. **Never write `barcodeLabel.status` directly.** Use `lib/inventory.js`.
   Every state change must be guarded and must write a `StockMovement` in the
   same transaction.
4. **Never compute a document number by counting rows.** Use
   `nextDocNumber` / `nextSeriesNumber`; use `previewSeriesNumber` when only
   displaying one.
5. **Put shared arithmetic in `lib/`, not in the screen.** The API recomputes on
   save; the shared module defines it once (see `lib/storeSell.js`,
   `lib/grcMoney.js`, `lib/posRounding.js`).
6. **Money is rounded to the paisa** at the boundary; journals compare in
   integer paise.
7. **Resolve GST from HSN → Tax**, never hard-code a percentage.
8. **Use `handler()` and throw typed errors** so `apiError()` can map them.
9. **Add the sidebar entry in `config/nav.js`** — navigation, permissions,
   activity tracking and the "frequently visited" list all derive from it.
10. **If a screen gets a full-export button**, add its list endpoint to
    `lib/export/registry.js`.
11. **Comment the why.** This codebase deliberately explains decisions and
    failure modes at the top of each module; match that style.

---

## 13. Known limitations

These are real characteristics of the current code, not TODOs invented here.

- **Mixed generations of modules.** The repo has older and newer implementations
  of several flows: three stock-transfer documents (only the barcode-driven one
  moves stock), two Inter Company sales-invoice screens, and hidden Sell
  invoice/return/credit-note/B2B pages. The sidebar is the reliable guide to
  what is supported.
- **RBAC coverage is not uniform.** Newer modules (stock transfer, POS, user
  admin) use `requirePermission`; many legacy routes still check only
  `requireSession`. The Roles & Permissions matrix is enforced screen by screen,
  not globally.
- **Two book-keeping surfaces.** Accounts (journal) and Vouchers both exist.
  Only the **GRC** posts automatically today; sales and transfer journal sources
  are declared in `JOURNAL_SOURCES` but not yet generated.
- **The stock ledger starts at installation.** Historical reports need
  `backfill:history`; without it, opening stock for old periods is incomplete
  and reports say so.
- **Locally stored uploads.** `uploads/` and generated barcode images live on
  the application host; there is no object-storage backend.
- **WhatsApp and e-invoice are configuration-dependent.** Missing templates or
  credentials mean those buttons cannot complete; e-invoice defaults to `mock`,
  which is explicitly not legally valid.
- **No `npm test` script.** Node's test runner must be invoked directly.
- **Reports are aggregation routes**, not raw document dumps; the full export
  deliberately excludes them.
- **The seed defaults are weak.** Change `SEED_ADMIN_EMAIL` /
  `SEED_ADMIN_PASSWORD` before first run.
- **Some files are commented-out drafts** (for example an older login layout and
  an earlier admin layout in the same files). The active code follows the
  commented block; do not assume the first lines are what runs.
- **`change.md` is a historical log**, not current documentation.

---

## 14. Troubleshooting

**`/admin` redirects to `/login` in a loop.**
`AUTH_SECRET` differs between the running server and the cookie's signer, or the
cookie expired (12 hours). Clear the cookie and sign in again.

**"MONGODB_URI is not set" from a script.**
Scripts do not inherit `.env` automatically. Use the npm script (which passes
`--env-file=.env`) or export the variable inline.

**Transactions fail with "Transaction numbers are only allowed on a replica
set".**
The local `mongod` is standalone. Start it as a single-node replica set, or use
Atlas. Inventory and accounting depend on transactions.

**A document number is already in use.**
The series counter is seeded from the highest number on disk. If numbers were
typed manually, run `npm run barcodes:billslno` (LR) or check Doc Setup; raise
the floor rather than deleting documents.

**Stock looks wrong after an import.**
Check the movement ledger first (`/admin/reports/stock-movement`), then run the
matching verification script (`npm run test:inventory`, `barcodes:halfwritten`,
`backfill:history`). Barcode rows are current state; the ledger is the history.

**`next build` while `next dev` is running.**
Not a conflict: dev writes `.next-dev`, build writes `.next`.

**Print output is blank or clipped.**
Print CSS and browser limits are documented in
[CHROME_PRINT_LIMITATIONS.md](CHROME_PRINT_LIMITATIONS.md). For thermal labels,
use the ZPL path instead of browser print.

**The dashboard shows no data.**
Check `DASHBOARD_LIVE_FROM`, the business/location scope in the top bar, and
that documents have `businessId`/`locationId` set.

---

## 15. Documentation index

| Document | Contents |
|---|---|
| [STOCK_MOVEMENT_README.md](STOCK_MOVEMENT_README.md) | The inventory ledger in depth: two planes, every movement type, flow by flow, report arithmetic, adding a movement type. |
| [BARCODE_IMPORT_README.md](BARCODE_IMPORT_README.md) | Barcode + master data Excel import: templates, validation, strategies, stock-safety rules, API. |
| [DELIVERY-CHALLAN-README.md](DELIVERY-CHALLAN-README.md) | The three challan flows and their differences. |
| [INTER-STORE-SELL-README.md](INTER-STORE-SELL-README.md) | Inter Store Sell documents, GST, stock and verification. |
| [AI_ASSISTANT.md](AI_ASSISTANT.md) | Assistant layers, tools, prompts, safety and configuration. |
| [E-invoice.md](E-invoice.md) | IRN credentials, sandbox/live setup and the mock mode. |
| [HSR_IMPORT_DESIGN.md](HSR_IMPORT_DESIGN.md) / [HSR_IMPORT_IMPLEMENTATION_REPORT.md](HSR_IMPORT_IMPLEMENTATION_REPORT.md) | HSR opening-stock workbook import. |
| [MIGRATION_GUIDE.md](MIGRATION_GUIDE.md) | Moving a database between MongoDB clusters. |
| [docs/WHATSAPP_OTP_SETUP.md](docs/WHATSAPP_OTP_SETUP.md) | Meta WhatsApp Cloud API, templates and OTP login. |
| [docs/REGISTRATION_CONFIRMATION.md](docs/REGISTRATION_CONFIRMATION.md) | Customer registration code. |
| [WEBSITE_ANALYTICS.md](WEBSITE_ANALYTICS.md) / [GA4_INTEGRATION.md](GA4_INTEGRATION.md) | First-party storefront analytics and GA4. |
| [ECOMMERCE_CATALOG_API.md](ECOMMERCE_CATALOG_API.md) | Storefront product/group API. |
| [CHROME_PRINT_LIMITATIONS.md](CHROME_PRINT_LIMITATIONS.md) | Browser printing constraints. |
| [change.md](change.md) | Historical file-change log. |

---

*This README describes the code in this repository. Where a screen and its API
differ, the API is the source of truth — screens are clients of the same `lib/`
rules.*

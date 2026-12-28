# Cashier access to Inter Store financial documents

## Root cause

The Cashier role could receive Inter Store financial permissions from a saved business matrix. RRN's production matrix granted Purchase Return access, and its RDC records `RDCRRN/26/0001` and `RDCRRN/26/0002` linked to `TFJ/SR/26/0074` and `ISPR/0005`. The RDC page turned those references into links whenever it received a document ID. The RDC detail and barcode picker APIs also exposed financial fields in stored challans, linked return summaries and item allocations. The production inspection was read-only.

## Authorization and response changes

- The existing role policy denies all cashier actions on Inter Store Purchase Return, Warehouse Sales Return, Purchase Invoice and Sales Invoice before applying business or location grants. The sidebar and direct-page guard use that policy. Authorized Admin and Super Admin accounts keep their existing access and links.
- The signed-session middleware denies the financial API families, including nested print and statutory routes. The Purchase Return delete handler and full-export handler enforce authorization on the server. Authenticated API and financial page responses carry `private, no-store`.
- Cashier RDC responses are built from an explicit field list. Linked returns contribute the display numbers only. RDC responses omit financial IDs and URLs, purchase rates and encoded prices, taxable amounts, taxes, totals, and profit-sharing data, including in nested items and barcode allocations. An allowed print request uses the same operational response.
- RDC quantities, barcodes, original DC references, reasons, remarks, and physical and financial completion statuses remain available. Inter Store Delivery Challan stock lookups keep public RSP where applicable. The RDC dispatch transaction still reads its financial values on the server, and existing customer-facing POS prices remain available.

## Affected routes

| Surface | Routes |
| --- | --- |
| Financial pages | `/admin/transaction/interstoresell/{purchasereturn,salesreturn,purchases,salesinvoice}` and child pages, including Warehouse Sales Return print |
| Operational pages | `/admin/transaction/interstoresell/dcreturn` and its add and detail pages, plus the return entry from `/admin/transaction/interstoresell/deliverychallan/add` |
| Financial APIs | `/api/is-purchase-return`, `/api/is-sales-return`, `/api/is-purchases`, `/api/is-sales-invoice`, and their child routes, including Warehouse Sales Return E-Invoice and E-Way Bill |
| Operational APIs | `/api/is-dc-return`, `/api/is-dc-return/[id]`, `/api/is-delivery-challan`, `/api/is-delivery-challan/item-lookup` |
| Export and files | `/api/export/full` denies cashier exports for the financial families. The existing cashier file access rule also rejects financial PDFs at `/api/files/...`. |

## Modified files

- Authorization and response policy — `lib/roles.js`, `lib/cashierApi.js`, `lib/cashierData.js`, `middleware.js`, `components/AdminAccessGuard.jsx`
- Operational views — `app/admin/transaction/interstoresell/dcreturn/page.jsx`, `app/admin/transaction/interstoresell/dcreturn/[id]/page.jsx`, `app/admin/transaction/interstoresell/dcreturn/add/page.jsx`, `app/admin/transaction/interstoresell/deliverychallan/add/page.jsx`, `components/StoreDeliveryChallanView.jsx`
- Route handlers — `app/api/is-dc-return/route.js`, `app/api/is-dc-return/[id]/route.js`, `app/api/is-delivery-challan/route.js`, `app/api/is-delivery-challan/item-lookup/route.js`, `app/api/is-purchase-return/[id]/route.js`, `app/api/export/full/route.js`
- Shared data access — `lib/interStoreReturnAllocations.js`, `lib/storeDocList.js`
- Regression tests — `__tests__/cashier-interstore-access.test.mjs`, `scripts/test-cashier-interstore-access.mjs`

## Validation

| Check | Result |
| --- | --- |
| RRN browser fixture | The RDC list and detail showed both plain-text references and the completion status. Direct links to the Purchase Return list and detail, Warehouse Sales Return detail, and Warehouse Sales Return print showed Access Denied before requesting either document. The Admin fixture displayed clickable references. |
| RRN, HSR, JNR and Suvarna API fixtures | Requests for financial documents, statutory APIs, PDF file access and exports returned HTTP 403. RDC list, detail, barcode lookup and the permitted operational print responses contained only allowed fields. Cross-store list and detail requests, a client-supplied Admin role, and reopening an Admin URL in a cashier session each returned HTTP 403. |
| RDC workflow | Each branch fixture scanned a barcode and submitted an RDC. The test verified the resulting quantity and stored rate. Operational print was permitted for the assigned fixtures with download access and denied for the Suvarna fixture without that grant. |
| Authorized roles | Admin and Super Admin fetched the Purchase Return with its financial data and the original linked RDC records. Admin opened the Purchase Return preview and Super Admin opened the Warehouse Sales Return print preview. Both showed the print and PDF control. |
| POS regression | An ordinary POS sale posted at the expected RSP and bill total and issued stock. The isolated cross-cashier HTTP suite passed for eligible same-store POS bills, including receipt, return and exchange settlement. The focused Node suite passed 63 tests covering POS, cashier access and inter-store stock. |
| Production build | `npm run build` exited successfully and generated all 490 static pages. `git diff --check` passed. |

Browser and write-based checks used an isolated local replica and test accounts. The named production records and grants were inspected read-only. The fix is local and awaits deployment.

## Screenshots

The same RRN cashier fixture was opened on the previous commit (`ae0c495b`) and on the fixed code.

- [Cashier before the fix](../outputs/cashier-interstore-access/rrn-cashier-before.png)
- [Cashier after the fix](../outputs/cashier-interstore-access/rrn-cashier-after.png)
- [Direct Purchase Return link as Cashier](../outputs/cashier-interstore-access/rrn-purchase-return-denied.png)
- [RDC references as Admin](../outputs/cashier-interstore-access/rrn-admin-references.png)

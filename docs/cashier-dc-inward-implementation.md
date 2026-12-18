# Cashier delivery challan inward

## Permissions

Cashier navigation previously used the per-business role matrix. The default Cashier matrix omitted Delivery Challan Received, and some saved matrices granted inventory, purchase-related lookup, or AI screens intended for broader roles. The shared Inter Store Sell detail route could select the sender's screen or return the full trading document.

The existing receiving screen now defaults to Read, Accept, Reject, and Download for Cashiers assigned to HSR, RR Nagar, or Suvarna Fabrics. Read covers the list and details. Download controls the inward summary print action. An explicit business matrix entry can narrow those actions or hide the sidebar entry. The server checks the assigned destination location and its owning business. Direct API calls also pass the receiving permission check.

Cashier access uses a server-side list of supported ERP endpoints and methods. Saved permissions still control the supported screens. Supplier and purchase masters, sales invoice posting, statutory documents, raw label exports, and AI Assistant endpoints are outside the Cashier policy. The policy keeps the existing POS invoice edit, delete, and manual discount restrictions. POS drafts use a per-Cashier browser key.

## Confidential fields

- Cost and margin fields include CP, purchase and cost rates, wholesale cost, landed cost, average cost, basic cost, cost-based stock values, markup, profit, and margin.
- Supplier fields include names, identifiers, G.No., contact details, supplier descriptions, GRC and purchase references, supplier bill details, and generated barcode references that contain a supplier code.
- Cashier POS, hold, return, barcode, and inward responses project operational fields. Restricted item stock and master stock fields and filters are excluded from report responses and applicable column and export controls.
- The inward summary shows the sending and receiving businesses and locations, the sales invoice number, the receiving status, and the barcode-level RSP. A missing RSP appears blank. The print sheet uses serial number, physical barcode number, item code, item name, HSN, UOM, quantity, and RSP.
- Existing invoice share and full export endpoints check Cashier scope. Full POS exports call the authorised POS read endpoints. Stock report exports use the same restricted response as the table.

## Receiving and stock reconciliation

Accept and Reject call the existing transaction-backed workflow. A standard transfer needs a linked active Sales Invoice. The current invoice-posting workflow moves stock before receiving acceptance. Accept reconciles those movements and links or creates the receiving purchase invoice through the existing workflow. Return challans still use the existing return workflow. Both actions record the operator and timestamp.

Automated fixtures covered destination and business mismatch, missing Sales Invoice, missing invoice-backed stock movements, already accepted and rejected states, repeat acceptance, a 2.75 MTR line, and rejection reasons. The pre-posted acceptance fixture reused the linked purchase invoice and recorded zero additional destination barcode inserts. Live stock reconciliation requires a suitable staging challan or an approved production transaction.

## Verification

| Location | Assigned accounts and incoming DCs | Checks |
| --- | --- | --- |
| HSR | No matching location in the configured database | Named location fixture passed |
| RR Nagar | No matching location in the configured database | Named location fixture passed |
| Suvarna Fabrics | One assigned active Cashier and zero incoming inter-store DCs | Live read-only permission evaluation granted list, detail, accept, reject, and print. AI Assistant access was denied |

The local HTTP smoke test passed 16 checks. The active Suvarna Cashier could list incoming DCs, read POS invoices and returns, and search barcodes. Unassigned destinations and direct calls to supplier, purchase, sender, and AI routes were denied. Anonymous raw label access required authentication. The active Super Admin could load the supplier picker. The active Admin authenticated and had no assigned location. An assigned Admin fixture retained authorized access to supplier and cost fields.

The browser opened a sample inward document in the existing received DC page, verified exactly eight columns in the print sheet, and rendered a PDF. Browser fixtures exercised Accept, the disabled button while submitting, Reject with a reason, and the updated receipt list. These browser actions used synthetic responses. Tests read a generated POS XLSX workbook and CSV back and confirmed the original barcode and selling amount were present and cost, supplier, and generated barcode fields were absent. Database verification was read-only.

The production build passed. All 168 repository tests and 36 separate export checks passed. Live branch testing remains limited by the available records in the configured database.

## Frontend files

- `app/admin/reports/item-stock/page.jsx`
- `app/admin/reports/stock-summary/StockSummaryView.jsx`
- `app/admin/setting/users/fields.js`
- `app/admin/staff-management/roles-permissions/fields.js`
- `app/admin/staff-management/roles-permissions/page.jsx`
- `app/admin/transaction/interstoresell/receivedeliverychallan/page.jsx`
- `components/PosTill.jsx`
- `components/ReportView.jsx`
- `components/ScopeContext.jsx`
- `components/StoreTradeDocument.jsx`

## Backend files

- `app/api/barcode/scan/route.js`
- `app/api/customer/[id]/route.js`
- `app/api/customer/route.js`
- `app/api/export/full/route.js`
- `app/api/files/[...path]/route.js`
- `app/api/inventory-barcode-list/route.js`
- `app/api/invoice-share/route.js`
- `app/api/is-delivery-challan/[id]/accept/route.js`
- `app/api/is-delivery-challan/[id]/reject/route.js`
- `app/api/is-delivery-challan/[id]/route.js`
- `app/api/is-delivery-challan/received/route.js`
- `app/api/item/[id]/detail/route.js`
- `app/api/item/route.js`
- `app/api/my-permissions/route.js`
- `app/api/options/route.js`
- `app/api/pos-hold/[id]/route.js`
- `app/api/pos-hold/route.js`
- `app/api/reports/item-stock/route.js`
- `app/api/reports/master-stock-report/route.js`
- `app/api/reports/pos-credit-note/route.js`
- `app/api/reports/pos-report/route.js`
- `app/api/reports/pos-summary/route.js`
- `app/api/reports/stock-summary/route.js`
- `app/api/role-permission/route.js`
- `app/api/sell-pos-return/[id]/route.js`
- `app/api/sell-pos-return/lookup/route.js`
- `app/api/sell-pos-return/route.js`
- `app/api/sell-pos/[id]/route.js`
- `app/api/sell-pos/recent/route.js`
- `app/api/sell-pos/route.js`
- `app/api/zpl/[id]/route.js`
- `lib/apiError.js`
- `lib/cashierApi.js`
- `lib/cashierData.js`
- `lib/interStoreWorkflow.js`
- `lib/roles.js`
- `lib/screenPermission.js`
- `lib/session.js`
- `lib/storeDocumentView.js`
- `middleware.js`

## Tests

- `__tests__/interstore-workflow.test.mjs`

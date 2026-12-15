# GSTZen integration report

15 December 2026 · Sandbox verification

## ERP audit

- Regular Sales Invoices use `SalesInvoice` and `/api/sell-salesinvoice`. Interstore Sales Invoices use `StoreSalesInvoice` and `/api/is-sales-invoice`. POS bills use a separate model and posting flow. The intercompany consignment and existing direct-NIC item-invoice workflows are separate from this integration.
- Interstore posting already claims the challan quantities, transfers stock, calculates profit sharing and posts the sharing journal in one MongoDB transaction. GSTZen work is recorded on the invoice and runs after that transaction commits. The worker updates statutory fields and the statutory document index.
- The mapper uses the saved selling location and business, the buyer or destination master, and the saved invoice lines and financial totals. The existing interstore posting logic resolves HSN-dependent GST before saving its lines. The mapper validates the saved rate, split tax, taxable amount and total. GSTZen rejects unequal CGST and SGST, including a one-paisa difference. The invoice retains its ERP figures and gets a line-level error.
- Interstore challan printing checks that applicable statutory documents are ready for dispatch. The application can withhold its dispatch printout. Physical handover outside the ERP still depends on warehouse procedures.
- The workspace `.env` targets `grooretailerp1`. The database refused the read-only connection with `ECONNREFUSED`, so the named businesses and live registration data could not be audited. Verification used two synthetic businesses and an isolated MongoDB replica set. No PM2 configuration was present in the workspace, and PM2 was unavailable on this host.

## Environment and storage

The original environment is preserved byte-for-byte in `.env.backup.20261215-134301` at the repository root. Its Windows ACL grants access only to the creating identity. Git ignores the backup. The original file content is an identical prefix of the current `.env`.

| Variables | Purpose |
| --- | --- |
| `GSTZEN_ENABLED`, `GSTZEN_ENV`, `GSTZEN_BASE_URL` | Integration switch, sandbox or production, and the GSTZen account host |
| `GSTZEN_API_TOKEN`, `GSTZEN_SANDBOX_GSTINS` | Sandbox account token and allowed synthetic GSTINs |
| `GSTZEN_PRODUCTION_ENABLED`, `GSTZEN_PRODUCTION_API_TOKEN` | Separate production authorization switch and production account token |
| `GSTZEN_AUTO_EINVOICE`, `GSTZEN_AUTO_EWAYBILL` | Global automatic-generation switches |
| `GSTZEN_TIMEOUT_MS`, `GSTZEN_MAX_RETRIES`, `GSTZEN_CRON_SECRET` | Network timeout, rate-limit retries and the retry endpoint bearer secret |
| `GSTZEN_IRP_SIGNING_PUBLIC_KEYS` | Optional JSON object mapping IRP JWT key IDs to trusted PEM public keys for signed-response recovery |

Both invoice collections embed `gstzen`, `einvoice` and `ewayBill`. Government numbers and acknowledgements are stored as strings. `gstzenregistrations` holds settings keyed by GSTIN. `gstzendocuments` holds a unique environment, seller GSTIN, financial year, document type and number key shared by the invoice collections. The invoice holds the worker lease, retry time, transport details and request audit entries. Historical invoices are excluded from automatic processing.

## Provider documentation

- [GSTZen API index](https://my.gstzen.in/p/useful-tools/api-docs/) and [GSTZen e-invoice API and demo registrations](https://gstzen.in/einvoicing/e-invoice/generate-e-invoice-api.html)
- [GSTZen request and response contract](https://docs.google.com/document/d/1BTKCNTJp-Lrq64Ro_h9byxEOUSsUVVphzJYlXBXxXhs/edit) and [GSTZen credential setup](https://gstzen.in/a/creating-e-invoice-api-login-details-andproviding-it-to-gstzen.html)
- [Standalone E-Way Bill generation](https://my.gstzen.in/docs/api/ewaybill-api/create-eway-bill/) and [E-Way Bill lookup](https://my.gstzen.in/docs/api/ewaybill-api/get-eway-bill/)
- [IRP e-invoicing mandate](https://einvoice6.gst.gov.in/content/einvoice-mandate/), [GST reporting time limit](https://einvoice6.gst.gov.in/content/revised-time-limit-for-e-invoice-reporting-for-businesses-with-aato-of-%E2%82%B910-crores-above/), and [Karnataka E-Way Bill provisions](https://gst.karnataka.gov.in/latestupdates/Ewaybillprovisions.pdf)

## Sandbox evidence

The GSTZen version endpoint returned status `1` for both the demo token and a deliberately invalid token. In Settings, the ping reports endpoint reachability. A read-only E-Way Bill lookup for an existing seller document is available for account verification. Successful signed registrations verified the published demo credential in the sandbox.

| Actual operation | Result |
| --- | --- |
| Karnataka B2B invoice for ₹4,887.62 | IRN `98a4f07c18b0a72b8fb86ba70e9d70195d6f24b0f6e1202ad7ffaede5abe877b`, acknowledgement `112610280786408` |
| Interstate B2B invoice for ₹62,872.95 | IRN `2c11e6d8d34b20cf9778c1de594cb7528af458671a27c09bf62b19fcf15b391a`, acknowledgement `112610280786417`, E-Way Bill `101013006435` |
| E-Way Bill generated later from an existing IRN | E-Way Bill `161013006433` persisted in the isolated ERP database |
| Alternate seller registration | IRN `37aeb01c71080aa72d7966e7bcf223d4ce2d54e98883347d5e3454835d7a7d1c`, acknowledgement `172610026710263` |
| Duplicate request and IRN cancellation | GSTZen returned the same IRN for the duplicate and confirmed cancellation with `IrnStatus: CAN` |
| Signed QR | Actual NIC Sandbox signed payloads decoded back to their exact original text from the QR PNGs |
| Invoice view and browser print | The authenticated ERP document view returned the signed QR. The Chrome-generated one-page invoice PDF showed the test label, IRN, acknowledgement and E-Way Bill validity. The QR decoded correctly after rasterizing the PDF at 300 DPI |
| E-Way Bill PDF | The server adapter downloaded E-Way Bill `161013006433` and verified its `%PDF-` signature. The GSTZen token was used with GSTZen and omitted from the signed storage download |
| Standalone lookup of the linked test bill | GSTZen returned `status: 0` and reported that it could not fetch the E-Way Bill |
| Linked E-Way Bill cancellation | GSTZen returned an upstream NIC sandbox HTTP 404. The ERP does not mark that bill cancelled |

Sanitized INV-01 request from the successful Karnataka run. Seller and buyer are publicly documented demo registrations. Financial values and schema fields are preserved.

```json
{
  "Version": "1.1",
  "TranDtls": { "TaxSch": "GST", "SupTyp": "B2B", "RegRev": "N", "IgstOnIntra": "N" },
  "DocDtls": { "Typ": "INV", "No": "GZSMXOG4MHPL", "Dt": "15/12/2026" },
  "SellerDtls": { "Gstin": "29AADCG4992P1ZP", "LglNm": "Synthetic demo seller", "Addr1": "Demo Road", "Loc": "Bengaluru", "Pin": 560001, "Stcd": "29" },
  "BuyerDtls": { "Gstin": "29AAFCC9980M1ZR", "LglNm": "Synthetic demo buyer", "Addr1": "Demo Avenue", "Loc": "Bengaluru", "Pin": 560077, "Stcd": "29", "Pos": "29" },
  "ItemList": [
    { "SlNo": "1", "PrdDesc": "Synthetic cotton fabric", "IsServc": "N", "HsnCd": "520811", "Qty": 2.5, "Unit": "MTR", "UnitPrice": 2003, "TotAmt": 5007.5, "Discount": 752.62, "AssAmt": 4254.88, "GstRt": 5, "IgstAmt": 0, "CgstAmt": 106.37, "SgstAmt": 106.37, "TotItemVal": 4467.62 },
    { "SlNo": "2", "PrdDesc": "Synthetic cotton shirt", "IsServc": "N", "HsnCd": "62052000", "Qty": 2, "Unit": "PCS", "UnitPrice": 200, "TotAmt": 400, "Discount": 0, "AssAmt": 400, "GstRt": 5, "IgstAmt": 0, "CgstAmt": 10, "SgstAmt": 10, "TotItemVal": 420 }
  ],
  "ValDtls": { "AssVal": 4654.88, "CgstVal": 116.37, "SgstVal": 116.37, "IgstVal": 0, "RndOffAmt": 0, "TotInvVal": 4887.62 }
}
```

Sanitized GSTZen interstate response excerpt. The signed invoice, signed QR and temporary download URL are omitted.

```json
{
  "status": 1,
  "IrnStatus": "GEN",
  "Irn": "2c11e6d8d34b20cf9778c1de594cb7528af458671a27c09bf62b19fcf15b391a",
  "AckNo": 112610280786417,
  "AckDt": "2026-12-15 14:05:00",
  "EwbStatus": "GEN",
  "EwbNo": 101013006435
}
```

## Verification and activation

- The final production build passed, including the GSTZen API, retry route, settings page and Sales Invoice print route.
- All 44 targeted unit and regression tests passed. They cover INV-01, GST and HSN validation, INR totals, UQC mapping, eligibility, signed recovery, invoice presentation, stock and profit-sharing behavior. Invalid GSTIN was tested locally. GSTZen sandbox independently rejected a CGST/SGST difference, a four-digit HSN and a synthetic invalid HSN.
- The real sandbox and disposable database test verified atomic worker claims, cross-invoice duplicate blocking, independent E-Way Bill completion after missing transport details, and issuance for a second GST registration. The worker left the synthetic invoice, stock movement and profit-share journal counts at one each. Rate-limit retry and ambiguous network loss were injected locally.
- The HTTP check against the built app confirmed that the interstore document view returned a sandbox-labelled signed QR and that an unauthenticated request to the retry endpoint returned HTTP 401.
- The public GSTZen contract did not expose a confirmed read-only IRN-by-document API using the e-invoicing token. Ambiguous submissions require an administrator to verify the active IRN in GSTZen and import the signed response using trusted IRP signing keys. E-Way Bill reconciliation uses the documented lookup and verifies document identity before saving.
- Standalone creation is wired for applicable sales-invoice movements through GSTZen’s dedicated endpoint. Standalone creation and cancellation require provider-account verification. Standalone cancellation remains in GSTZen. Intercompany consignments require their own statutory workflow. State-specific thresholds, exempt or mixed goods and other exceptional movements are presented for applicability review when the ordinary invoice rules cannot decide them.
- Production remains disabled. Before authorizing activation, verify all live GST registrations, use the GSTZen account and IRP credentials registered for those GSTINs, confirm the required E-Way Bill lookup and cancellation contracts, and complete a physical print scan. Set the production account token server-side, review each registration in **Settings → GSTZen**, set the separate production switch and set `GSTZEN_ENABLED=true`. Configure the deployment scheduler to POST `/api/cron/gstzen-retry` with the configured bearer secret. The workspace adds the endpoint. The server’s scheduler and PM2 were not changed.

## File inventory

- New server services and models are in [lib/gstzen](lib/gstzen), [lib/autoEinvoice.js](lib/autoEinvoice.js), [models/GstzenRegistration.js](models/GstzenRegistration.js), and [models/GstzenDocument.js](models/GstzenDocument.js).
- New API entry points are in [app/api/gstzen](app/api/gstzen) and [app/api/cron/gstzen-retry/route.js](app/api/cron/gstzen-retry/route.js). The new settings and invoice UI use [app/admin/setting/gstzen/page.jsx](app/admin/setting/gstzen/page.jsx), [components/GstzenInvoiceStatus.jsx](components/GstzenInvoiceStatus.jsx), and the regular Sales Invoice [print route](app/admin/transaction/sell/salesinvoice/%5Bid%5D/print/page.jsx).
- Existing integration touchpoints include [SalesInvoice](models/SalesInvoice.js), [StoreSalesInvoice](models/StoreSalesInvoice.js), the [regular sales invoice API](app/api/sell-salesinvoice), [interstore sales invoice API](app/api/is-sales-invoice), [interstore challan API](app/api/is-delivery-challan), both Sales Invoice lists and the regular detail page, [navigation](config/nav.js), [GST lookup](lib/gstLookup.js), [store document list](lib/storeDocList.js), [store document view](lib/storeDocumentView.js), [shared invoice print template](components/StoreTradeDocument.jsx), [.env.example](.env.example), and [.gitignore](.gitignore).
- Verification uses [GSTZen unit tests](__tests__/gstzen.test.mjs), the [provider sandbox script](scripts/testGstzenSandbox.mjs), and the [isolated MongoDB and sandbox script](scripts/testGstzenQueue.mjs).

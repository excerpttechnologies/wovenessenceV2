# HSR cross-cashier POS returns and exchanges

## Cause and authorization

The standalone return lookup and submission required the original invoice owner to match the cashier. The exchange picker and barcode scan inherited the same history restriction for the HSR accounts, and exchange checkout independently reapplied invoice ownership. The till also used the latest barcode matches to reload original pricing, so the selected invoice could disappear from that query. The two checkout paths now authorize original invoices by the receiving cashier's permitted business and selected company location. The exchange pricing query carries the selected invoice ID.

The mapping is one business and one Company Location with separate POS Counter assignments. No account IDs or dates were added to the authorization rule. The local HSR backups identify the historical HSR billing location and counter. Live assignments for both users still need to be confirmed. If they are assigned separate Company Location records, the current rule keeps those records separate pending a verified store mapping.

Normal POS history, original invoice view and edits, and credit-note ownership continue to use their existing permissions. Standalone returns and exchange return legs record original invoice and cashier metadata alongside the receiving location and processing cashier and counter. The POS counter summary assigns refunds to the processing counter, as do cash registers with an explicit counter assignment.

## Historical and manual-bill reconciliation

The available December 17 reconciliation backup contains five HSR bills dated December 2, 4 and 9. The December 14 exchange backups contain two more HSR bills dated December 2 and 14. All seven snapshots reference the same HSR business, location and counter. They predate or lack persisted billing cashier attribution. The backup scope is a sample and does not establish the total eligible bill count for December 2–17.

One local return record is a reconciliation lead. Confirm the incident's manual invoice or barcode before treating it as the reported transaction.

| Check | Evidence from local backups |
| --- | --- |
| Invoice link | Return **POSR/26/0012** names **TFH/26/09648** as its parent. Its parent ID matches the sale entry on barcode **9A2115**. |
| Sale and stock | The December 14 HSR inventory snapshot has one sale movement for **9A2115** against this invoice, dated December 12, and one HSR transfer-in. The snapshot shows the barcode as sold. |
| Refund and attribution | The return backup records one piece, **₹2,680 cash**, processed by **cashier hsr 2**. Its note says the stock import had already restored the piece and the credit was inserted without another stock addition. |
| Open discrepancies | The credit's business date is December 5, earlier than the sale movement's December 12 date. The live cash settlement, current stock, duplicate sales or returns, and linkage to the reported manual bill remain unverified. The available snapshots do not establish whether the refund was paid or whether the stock was restored exactly once in production. |

The configured production connection refused the local database request, and the existing SSH authentication did not open the tunnel. No production invoices, returns, inventory, or financial records were changed. Live reconciliation requires read-only database access and the original or manual bill number or barcode from the incident.

## Validation

The isolated MongoDB replica-set regression uses separate cashier accounts, counters and branches. It covers both directions, original invoices dated December 2 and December 17, invoice and barcode lookup, customer name and mobile search, invoice-date search, original pricing, full and partial returns, concurrent checkout, idempotent retries, cashier-specific sales history, branch denial, positive/negative/zero exchange settlement, credit-note access, stock-ledger rollback, and counter refund attribution. The production build generated all 490 pages and exited successfully. All 57 POS and inter-store return tests passed. A separate replay loaded the seven historical HSR invoice snapshots into the isolated replica set and resolved each invoice in both workflows for both cashier fixtures.

## Changed source paths

- Original-invoice scope and posted return workflow live in `lib/posReturnScope.js`, `lib/posReturn.js`, `app/api/sell-pos-return/lookup/route.js` and `app/api/sell-pos-return/route.js`.
- Exchange checkout and barcode validation are in `app/api/sell-pos/recent/route.js`, `app/api/sell-pos/route.js` and `app/api/barcode/scan/route.js`.
- The cashier screens are `components/PosReturnForm.jsx` and `components/PosTill.jsx`.
- The audit and counter reporting changes are in `models/PosInvoice.js`, `models/PosReturn.js`, `lib/cashierData.js`, `lib/posHistory.js`, `lib/posCombinedListing.js`, `app/api/reports/pos-summary/route.js` and `app/api/cash-register/[id]/route.js`.
- Regression coverage is in `scripts/test-pos-cross-cashier.mjs`, `__tests__/pos-cashier-ownership.test.mjs` and `__tests__/pos-return-redesign.test.mjs`.

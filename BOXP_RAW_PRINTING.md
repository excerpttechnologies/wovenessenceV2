# BOXP BP 4304E Direct RAW printing

## Start and pair the workstation

1. Connect the BOXP to the Windows PC and verify that Print Spooler is running. Use the BOXP BP 4304E ZPL driver for USB.
2. Run `npm run print:boxp` from the ERP checkout on that **Windows workstation**. Start the bridge again after Windows restarts. A hosted Linux ERP deployment does not run this command.
3. In a second terminal, run `npm run print:boxp:pair` to copy the local pairing key. Open GRC → Print Label Picker → BOXP → Settings, paste it, and click **Detect Printer**. Allow the ERP to access the local network in Chrome or Edge when prompted. [Chrome Local Network Access guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access)
4. Choose **USB** and the detected BOXP queue. For Ethernet or Wi-Fi, choose **Network RAW** and enter the printer's private IPv4 address and RAW port, normally 9100. **Test Connection**, **Save Connection Settings**, and **Print Test Label** are in the same panel.
5. When the printer's IP changes, read the new address from the printer/network configuration. Update it under BOXP Settings, test the port from the workstation, and save. USB uses the Windows queue name and port assignment.

Connection settings and the pairing key belong to this browser profile. The bridge listens only on `127.0.0.1:17843` and accepts the configured production ERP origin. The optional `--allow-dev` switch adds the workstation's localhost ERP on port 3000. Keep the pairing key private.

## What changed

The November 24 routing change in commit `5be44931` restricted the previous Windows spooler call to localhost ERP pages. On the production HTTPS page, the shared ZPL handler skipped that call and fell back to Zebra Browser Print's default-device endpoint. The subsequent error was emitted whenever those localhost Zebra requests failed. This Windows workstation detected a USB BOXP on USB004 and no Zebra Browser Print listener. A changed BOXP IP cannot explain this USB connection. A causal link to the office network change was not established.

**Previous flow:** Hosted ERP → Zebra Browser Print fallback → default printer.

**BOXP flow:** Hosted ERP → paired loopback bridge on the workstation → existing Windows RAW spooler helper for USB, or private TCP RAW for Network mode. The original BOXP ZPL generator and label layout still supply the bytes. Browser printing and PRN download remain available from the existing picker.

USB success reports the Windows spooler job ID. On a TCP RAW connection, success means the bytes were sent. It gives no printer-side completion receipt. Each request reserves its job ID before submission. If the result is uncertain, use **Check Last Job** and inspect the queue and physical labels before clearing that job for manual retry. Refreshing the ERP or restarting the bridge does not resend a job.

## Verify

Run `npm run test:boxp-print` for the BOXP ZPL layouts, 100-label order, target and request validation, confirmation and disconnected cases, duplicate submission tests, and a controlled TCP RAW transfer.

On the connected Windows workstation the USB printer was **Normal**, its PnP device was present, and Print Spooler was **Running**. The paired bridge was reachable in headless Chrome from the actual production HTTPS origin with the workstation permission granted. Windows accepted a single BOXP calibration label as RAW spooler job **#2**. Job #2 remained queryable after a bridge restart. Compilation and type checks passed with webpack caching off, and all 437 production pages generated in a one-worker retry after the initial static worker ran out of memory. The temporary build settings were restored. Physical label appearance and scanning need an operator check. The available BOXP is connected by USB, so live Ethernet/Wi-Fi and a workstation reboot were not exercised.

## Code paths

- `components/GCRBarcodeGeneration.jsx` and `app/admin/transaction/purchase/barcode-print/[id]/page.jsx` route BOXP RAW jobs to the bridge.
- `components/ZplPrinterConfigModal.jsx` and `components/BoxpTransportSettings.jsx` expose workstation setup and job status.
- `lib/boxpRawPrint.js`, `lib/boxpPrintProtocol.mjs`, `scripts/boxpPrintBridge.mjs` and the BOXP-only option in `scripts/rawPrintHelper.ps1` handle submission.
- `__tests__/boxp-print.test.mjs` covers the transport guardrails. TSC keeps its existing renderer and print paths.

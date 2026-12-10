# TSC dual-column label alignment

The existing GRC Print Label Picker and Barcode Print page offer **TSC Dual-column (50 × 40 mm stickers)**. Select **TSC calibration** to measure and enter the roll geometry, choose the printer resolution, and print or download one test row. Saved calibration applies to both screens on the same browser and workstation.

## What changed

The previous TSC path used the browser's generic stock layout. It fitted the 50 × 40 mm stickers down to 48 × 36 mm, used a 100 mm page with 2 mm horizontal padding, and put the two drawn labels next to each other with no gap. The two sticker origins on that print page were 2 and 50 mm. The 90 × 68 mm PRNs in the repository are ZPL jobs for the separate single-label path.

The TSC preview and browser printing now use the same monochrome dot raster as the binary TSPL PRN. Each raster represents one row, with an optional blank second slot. The second sticker starts at the measured left liner margin plus one full sticker width plus the horizontal gap. The TSPL `GAP` command controls only the vertical feed between rows. The printer feeds once per `PRINT 1,1`, so the job adds no cumulative software offset between rows.

| Setting | Previous browser path | Initial TSC calibration |
|---|---:|---:|
| Sticker size | 48 × 36 mm drawn | 50 × 40 mm |
| Physical media width | 100 mm assumed | 102 mm derived |
| Left and right sticker origins | 2 / 50 mm | 0 / 52 mm |
| Horizontal gap | 0 mm | 2 mm |
| Vertical feed gap | Driver-dependent | 2 mm |
| Left sticker content envelope X | 3.4–48.6 mm | 2.5–46 mm (20–368 dots) |
| Right sticker content envelope X | 51.4–96.6 mm | 56.5–99 mm (452–792 dots) |
| Vertical content envelope | Browser CSS | 2–38 mm (16–304 dots) |
| Barcode centre X | Depends on fitted sticker | 25 / 77 mm (200 / 616 dots) |

The initial job uses `SIZE 102 mm,40 mm`, `GAP 2 mm,0 mm`, `DIRECTION 0`, `REFERENCE 0,0`, and `OFFSET 0 mm`. Each row emits `CLS`, a binary `BITMAP`, then `PRINT 1,1`. The content has a minimum 2 mm margin and extra clearance along the centre gap. For the six calibration IDs, Code 128 uses two dots per module, a 34-dot bar height, and ten modules of blank space on both sides at 203 DPI. The barcode value and ERP label pricing and count functions are shared with the existing label flow.

## Print and scan a test

1. Measure one sticker, the cross-roll gap, the feed gap, and both exposed liner edges with the roll flat. If the roll measures 100 mm across, enter the measured sticker width and margins rather than combining a 100 mm roll setting with two full 50 mm stickers and a positive gap.
2. Choose **203 DPI** for a TTP-244 Pro or **300 DPI** for a TE310. The corresponding profiles use 8 or 12 dots per millimetre and support up to 108 or 105.7 mm across. [TTP-244 Pro user manual](https://fs.tscprinters.com/system/files/31-0570003-00_ttp-244-pro-user_manual_en_a.pdf#page=8) · [TE310 user manual](https://fs.tscprinters.com/system/files/31-0650003-00_te200_user_manual_en_c.pdf#page=12)
3. Under **TSC calibration**, choose **Print Test Label** or **Download Test PRN**. For browser printing, set the driver to the derived width and sticker height, set the measured feed gap in the driver, and use 100% scale. For RAW, send the PRN as binary to the verified TSC queue. The existing Windows `scripts/rawPrintHelper.ps1` takes `-PrinterName` and `-FilePath`.
4. Check the first two stickers and scan both barcodes. Adjust X and Y in 0.1 mm steps and print again. Use **Right sticker X adjustment** if only the second sticker is displaced. If image position drifts in the feed direction, verify the measured vertical gap and run the printer's gap sensor calibration. Save the measured settings after the test.
5. Print three consecutive rows and check the left-to-right order against the preview before running a full batch.

## Files changed

- `components/GCRBarcodeGeneration.jsx` and `app/admin/transaction/purchase/barcode-print/[id]/page.jsx` route TSC jobs through the calibrated print controls.
- `components/TscLabelPanel.jsx` provides the preview, calibration, test print and PRN download.
- `lib/tscLabelPrint.js` calculates dot coordinates, renders the raster and packages the TSPL commands.
- `scripts/testTscLabelPrint.mjs` verifies the output and generates the test artifacts.

## Reproduce verification

Run `node scripts/testTscLabelPrint.mjs tsc-calibration-output`. It uses installed Chrome and produces a three-row 203 DPI test PRN and a screenshot. It exercises both resolutions, 1- and 5-label runs, 50- and 100-label runs, long fields, actual raster bounds, blank gap, Code 128 modules and quiet zones, browser print paper size and raster reuse, and TSPL byte framing.

The test artwork uses the six requested calibration numbers and example field values. An independent ZXing decoder read all six values directly from the three TSPL bitmap payloads. The installed TTP-244 Pro queue was offline and its RAW port could not be reached. Roll measurements, physical output and POS scanner verification are pending.

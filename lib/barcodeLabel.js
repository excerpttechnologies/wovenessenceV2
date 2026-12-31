// // import mongoose from 'mongoose';

// // /* ==========================================================================
// //    barcodeLabel - ONE ROW IS ONE UNIT OF STOCK.

// //    This collection was already the only thing that put stock into the system
// //    (Barcode Generation writes it, every stock report reads it back). What it
// //    did not carry was any notion of WHERE a unit currently is or WHAT HAS
// //    HAPPENED to it, so nothing downstream could tell available stock from sold
// //    stock, and a barcode could be billed twice.

// //    The lifecycle block below closes that. It is added to the existing schema
// //    rather than to a second collection on purpose: a parallel inventory model
// //    would leave two answers to "what is in stock".

// //    Current state lives here; how it got here lives in models/StockMovement.js.
// //    The two are always written together, inside one transaction, by
// //    lib/inventory.js. Nothing else may write the lifecycle fields.

// //    The original commercial fields are unchanged and still typed as String -
// //    they are written straight from form inputs and are read with Number()
// //    everywhere. qtyNum below is the parsed companion used for arithmetic.
// //    ========================================================================== */

// // /* A unit's lifecycle. Every transition is enumerated in lib/inventory.js. */
// // export const BARCODE_STATUS = {
// //   IN_STOCK: 'IN_STOCK',                     // available at currentLocationId
// //   IN_TRANSIT: 'IN_TRANSIT',                 // despatched on a transfer, not yet received
// //   SOLD: 'SOLD',                             // billed at the till
// //   RETURN_IN_TRANSIT: 'RETURN_IN_TRANSIT',   // destination sent it back, source has not taken it in
// //   VOID: 'VOID',                             // returned to vendor (GRT) or its GRC was deleted
// // };

// // const barcodeLabelSchema = new mongoose.Schema(
// //   {
// //     grcId: { type: String, default: '', index: true },
// //     supplierId: { type: String, default: '' },
// //     groupId: { type: String, default: '' },
// //     oldBarcode: { type: String, default: '' },
// //     itemCode: { type: String, default: '', index: true },
// //     batchUnique: { type: String, default: '' },
// //     billSlNo: { type: String, default: '' },
// //     seq: { type: String, default: '' },
// //     dummy: { type: String, default: '' },
// //     supplierDescription: { type: String, default: '' },
// //     qty: { type: String, default: '' },
// //     /* How many cuts the received metreage was split into, as the Barcode
// //        Generation grid shows it. No stock arithmetic reads it - it is kept so
// //        an edited No. of Cut survives a reload instead of reverting to blank. */
// //     noOfCuts: { type: String, default: '' },
// //     /* The screen's own id for the row this unit was created from (Add Item,
// //        the ITEMS sheet, an import). A Submit repeated before the screen has
// //        re-read the GRC sends that id again, and the save matches it instead of
// //        inserting the row twice (lib/barcodeRowSync.js). Identity only - never
// //        shown and never edited. */
// //     clientRowId: { type: String, default: '' },
// //     uom: { type: String, default: '' },
// //     hsn: { type: String, default: '' },
// //     purRate: { type: String, default: '' },
// //     /* The purchase rate written through the Purchase Rate Code Master's
// //        digit -> letter table (Masters -> Purchase Rate Code Master). Stored
// //        ALONGSIDE purRate, never instead of it: purRate stays the real number
// //        every report and valuation reads, and this is only what gets printed.
// //        Empty when no mapping is configured - nothing is ever encoded with a
// //        built-in default alphabet. */
// //     encodedPurRate: { type: String, default: '' },
// //     disc: { type: String, default: '' },
// //     finalNet: { type: String, default: '' },
// //     gst: { type: String, default: '' },
// //     printDescription: { type: String, default: '' },
// //     retailPrice: { type: String, default: '' },
// //     disc2: { type: String, default: '' },
// //     offerPrice: { type: String, default: '' },
// //     wspPrice: { type: String, default: '' },
// //     dpPrice: { type: String, default: '' },
// //     goodsType: { type: String, default: '' },
// //    sm: { type: String, default: '' },
// //    p_m_f: { type: String, default: '' },
// //     fma: { type: String, default: '' },
// //     silkMark: { type: String, default: '' },
// //     barcodeGenerated: { type: String, default: '', index: true },
// //     customFields: { type: mongoose.Schema.Types.Mixed, default: {} },

// //     /* Staff-uploaded product photo. The mobile app used to write these to a
// //        separate productImage collection; it now writes them straight onto the
// //        barcode row, which is why they are declared here. Declared rather than
// //        left implicit so they survive a non-lean read or a .select(). */
// //     imageUrl: { type: String, default: '' },
// //     filePath: { type: String, default: '' },
// //     mimeType: { type: String, default: '' },
// //     originalName: { type: String, default: '' },

// //     businessId: { type: String, default: '', index: true },
// //     locationId: { type: String, default: '' },
// //     finYear: { type: String, default: '' },

// //     /* ==================================================== lifecycle ===== */

// //     /* The unit's own barcode number ("9A1135"), from the Barcode Setting
// //        counter. NOT the composed value - that is barcodeGenerated
// //        ("G1318 * 05178 * 1 * 1"), which the label's bars encode. */
// //     barcodeNo: { type: String, default: '', index: true },

// //     /* What this unit is, resolved at generation time rather than re-matched
// //        on itemCode text at read time. itemCode above stays as the display /
// //        legacy key. */
// //     itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'item', default: null, index: true },
// //     itemName: { type: String, default: '' },

// //     /* 'PC' or 'MTR' - which of the two quantity rules applies. */
// //     uomType: { type: String, default: 'PC' },
// //     uomId: { type: mongoose.Schema.Types.ObjectId, ref: 'uom', default: null },

// //     /* 'batch'  - this one barcode stands for the whole quantity
// //        'unique' - this barcode stands for exactly one unit */
// //     batchType: { type: String, default: 'unique', index: true },

// //     /* The quantity this single barcode represents, as a number.
// //          PC  + unique -> 1
// //          PC  + batch  -> the whole received quantity
// //          MTR + unique -> the metres on this one cut
// //          MTR + batch  -> the whole received metreage */
// //     qtyNum: { type: Number, default: 1 },

// //     /* Set on a batch row so the label can print "5 MTR" and a report can tell
// //        a 5-metre batch barcode from five 1-metre unique ones. */
// //     batchNo: { type: String, default: '' },
// //     serialNo: { type: String, default: '' },

// //     /* ------------------------------------------------ current state ---- */
// //     status: { type: String, default: BARCODE_STATUS.IN_STOCK, index: true },

// //     /* Where the unit physically is now. Starts as the GRC's location and is
// //        moved by the transfer / receive / return engine. locationId above is
// //        left as the ORIGINATING location so the source of a unit stays known. */
// //     currentLocationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
// //     currentBusinessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
// //     currentStockPointId: { type: mongoose.Schema.Types.ObjectId, ref: 'stockPoint', default: null },

// //     /* ------------------------------------------- document references --- */
// //     grcNo: { type: String, default: '' },
// //     transferId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
// //     transferNo: { type: String, default: '' },
// //     receivedId: { type: mongoose.Schema.Types.ObjectId, default: null },
// //     returnId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
// //     returnReason: { type: String, default: '' },
// //     billingId: { type: mongoose.Schema.Types.ObjectId, default: null },
// //     billingNo: { type: String, default: '' },
// //     soldAt: { type: Date, default: null },
// //   },
// //   { timestamps: true }
// // );

// // /* --------------------------------------------------------------- indexes --
// //    Scanning must be instant at the till and on the transfer screen, and both
// //    look a barcode up by number within a business. The rest support the
// //    location-wise and status-wise stock queries the reports run. */
// // barcodeLabelSchema.index({ barcodeNo: 1, businessId: 1 });
// // /* every scan also answers to a unit's old barcode (lib/inventory.js
// //    barcodeFilter) - the same index scripts/migrateBarcodeLifecycle.mjs creates */
// // barcodeLabelSchema.index({ oldBarcode: 1, businessId: 1 });
// // barcodeLabelSchema.index({ businessId: 1, status: 1, currentLocationId: 1 });
// // barcodeLabelSchema.index({ businessId: 1, itemCode: 1, status: 1 });
// // barcodeLabelSchema.index({ transferId: 1, status: 1 });
// // barcodeLabelSchema.index({ billingId: 1 });
// // barcodeLabelSchema.index({ createdAt: -1 });

// // /* There is deliberately NO hook copying barcodeNo and barcodeGenerated into
// //    each other. They are two different things - the unit's own number and the
// //    composed value - and a copy of one in the other is exactly the half-written
// //    record that prints a label with nothing on its right-hand side
// //    (lib/barcodeValue.js encodedBarcodeValue, lib/barcodeLabelPrint.js). A
// //    screen that needs "the barcode" of a record asks those helpers. */

// // // collection pinned lowercase, same reasoning as the models/ directory
// // export const BarcodeLabel =
// //   mongoose.models.barcodeLabel ||
// //   mongoose.model('barcodeLabel', barcodeLabelSchema, 'barcodeLabel');

// // export default BarcodeLabel;

















// import mongoose from 'mongoose';

// /* ==========================================================================
//    barcodeLabel - ONE ROW IS ONE UNIT OF STOCK.

//    This collection was already the only thing that put stock into the system
//    (Barcode Generation writes it, every stock report reads it back). What it
//    did not carry was any notion of WHERE a unit currently is or WHAT HAS
//    HAPPENED to it, so nothing downstream could tell available stock from sold
//    stock, and a barcode could be billed twice.

//    The lifecycle block below closes that. It is added to the existing schema
//    rather than to a second collection on purpose: a parallel inventory model
//    would leave two answers to "what is in stock".

//    Current state lives here; how it got here lives in models/StockMovement.js.
//    The two are always written together, inside one transaction, by
//    lib/inventory.js. Nothing else may write the lifecycle fields.

//    The original commercial fields are unchanged and still typed as String -
//    they are written straight from form inputs and are read with Number()
//    everywhere. qtyNum below is the parsed companion used for arithmetic.
//    ========================================================================== */

// /* A unit's lifecycle. Every transition is enumerated in lib/inventory.js. */
// export const BARCODE_STATUS = {
//   IN_STOCK: 'IN_STOCK',                     // available at currentLocationId
//   IN_TRANSIT: 'IN_TRANSIT',                 // despatched on a transfer, not yet received
//   SOLD: 'SOLD',                             // billed at the till
//   RETURN_IN_TRANSIT: 'RETURN_IN_TRANSIT',   // destination sent it back, source has not taken it in
//   VOID: 'VOID',                             // returned to vendor (GRT) or its GRC was deleted
//   /* brought in from the other ERP's Barcode Report with nothing left in
//      stock there - kept for its history (sourceMovements), never scanned,
//      sold or counted (lib/barcodeReportImport.js) */
//   HISTORY: 'HISTORY',
//   /* consumed by Tools > Barcode Merge. The row is kept for genealogy and for
//      its source-movement history; it holds no stock of its own any more. */
//   MERGED: 'MERGED',
// };

// /* One row of the other ERP's stock movement list for a barcode, as its
//    Details page showed it. History only: this ERP's own stock is the
//    stockMovement ledger, which an import does not write these into (user,
//    2026-09-29). `key` dedupes a re-import (lib/barcodeReportImport.js
//    movementKey). */
// const sourceMovementSchema = new mongoose.Schema({
//   key: { type: String, default: '' },
//   location: { type: String, default: '' },
//   locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null },
//   docDate: { type: Date, default: null },
//   docType: { type: String, default: '' },
//   docNo: { type: String, default: '' },
//   party: { type: String, default: '' },
//   particulars: { type: String, default: '' },
//   stockPoint: { type: String, default: '' },
//   stockPointId: { type: mongoose.Schema.Types.ObjectId, ref: 'stockPoint', default: null },
//   receipts: { type: Number, default: 0 },
//   issues: { type: Number, default: 0 },
//   balance: { type: Number, default: 0 },
//   qty: { type: Number, default: 0 },
//   finalPrice: { type: Number, default: 0 },
//   netAmount: { type: Number, default: 0 },
//   /* receipts and issues are quantities (an issue printed -1 is 1); this is
//      the direction: receipts - issues */
//   signedQty: { type: Number, default: 0 },
// }, { _id: false });

// /* The other ERP's stock-by-location summary for a barcode. */
// const sourceStockSchema = new mongoose.Schema({
//   location: { type: String, default: '' },
//   locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null },
//   stockPoint: { type: String, default: '' },
//   stockPointId: { type: mongoose.Schema.Types.ObjectId, ref: 'stockPoint', default: null },
//   qty: { type: Number, default: 0 },
// }, { _id: false });

// const barcodeLabelSchema = new mongoose.Schema(
//   {
//     grcId: { type: String, default: '', index: true },
//     supplierId: { type: String, default: '' },
//     groupId: { type: String, default: '' },
//     oldBarcode: { type: String, default: '' },
//     itemCode: { type: String, default: '', index: true },
//     batchUnique: { type: String, default: '' },
//     billSlNo: { type: String, default: '' },
//     seq: { type: String, default: '' },
//     dummy: { type: String, default: '' },
//     supplierDescription: { type: String, default: '' },
//     qty: { type: String, default: '' },
//     /* How many cuts the received metreage was split into, as the Barcode
//        Generation grid shows it. No stock arithmetic reads it - it is kept so
//        an edited No. of Cut survives a reload instead of reverting to blank. */
//     noOfCuts: { type: String, default: '' },
//     /* The screen's own id for the row this unit was created from (Add Item,
//        the ITEMS sheet, an import). A Submit repeated before the screen has
//        re-read the GRC sends that id again, and the save matches it instead of
//        inserting the row twice (lib/barcodeRowSync.js). Identity only - never
//        shown and never edited. */
//     clientRowId: { type: String, default: '' },
//     uom: { type: String, default: '' },
//     hsn: { type: String, default: '' },
//     purRate: { type: String, default: '' },
//     /* The purchase rate written through the Purchase Rate Code Master's
//        digit -> letter table (Masters -> Purchase Rate Code Master). Stored
//        ALONGSIDE purRate, never instead of it: purRate stays the real number
//        every report and valuation reads, and this is only what gets printed.
//        Empty when no mapping is configured - nothing is ever encoded with a
//        built-in default alphabet. */
//     encodedPurRate: { type: String, default: '' },
//     disc: { type: String, default: '' },
//     finalNet: { type: String, default: '' },
//     gst: { type: String, default: '' },
//     printDescription: { type: String, default: '' },
//     retailPrice: { type: String, default: '' },
//     disc2: { type: String, default: '' },
//     offerPrice: { type: String, default: '' },
//     wspPrice: { type: String, default: '' },
//     dpPrice: { type: String, default: '' },
//     /* The rest of the Barcode Generation ITEMS grid's columns, every one of
//        which the operator can type into (2026-09-29) - stored so a value typed
//        there survives Submit and a reload. The pricing inputs behind the
//        prices above, and the metreage the cuts came from. Nothing that counts
//        stock or money reads them: the GRC totals read finalNet, and `disc`
//        above stays the percentage grcTotals has always read. RSP is not here -
//        it is retailPrice. */
//     totalMtr: { type: String, default: '' },
//     discountType: { type: String, default: '' },
//     discount: { type: String, default: '' },
//     disc1: { type: String, default: '' },
//     wsp: { type: String, default: '' },
//     dp: { type: String, default: '' },
//     rspOfferPct: { type: String, default: '' },
//     wspOfferPct: { type: String, default: '' },
//     dpOfferPct: { type: String, default: '' },
//     markupRSP: { type: String, default: '' },
//     markupWSP: { type: String, default: '' },
//     markupDP: { type: String, default: '' },
//     goodsType: { type: String, default: '' },
//    sm: { type: String, default: '' },
//    p_m_f: { type: String, default: '' },
//     fma: { type: String, default: '' },
//     silkMark: { type: String, default: '' },
//     barcodeGenerated: { type: String, default: '', index: true },
//     customFields: { type: mongoose.Schema.Types.Mixed, default: {} },
//     /* Where a unit came from when it was NOT received on a GRC here - the
//        Barcode Report import stamps ORBITEERP_BARCODE_REPORT
//        (lib/barcodeReportImport.js), the warehouse workbook seed WHSTK_EXCEL.
//        '' for every barcode Barcode Generation made. Declared so a write
//        through this model keeps it (an undeclared field is dropped). */
//     source: { type: String, default: '' },
//     /* What the other ERP's Barcode Report Details page says about a unit
//        imported from it, where this ERP has no master of its own for it
//        (a Design master does not exist; the supplier's own state is left as
//        the supplier master has it). Everything with a master is linked
//        instead - itemId (group, sub group, HSN, GST slab through the item),
//        supplierId, locationId. */
//     designNo: { type: String, default: '' },
//     supplierTaxRegion: { type: String, default: '' },
//     sourceMovements: { type: [sourceMovementSchema], default: undefined },
//     sourceStock: { type: [sourceStockSchema], default: undefined },
//     /* receipts / issues / balance / net amount as the source printed them,
//        and as worked out from sourceMovements - kept both, so a mismatch
//        stays visible */
//     sourceTotals: { type: mongoose.Schema.Types.Mixed, default: undefined },
//     /* the text / cells the unit was read from, for traceability */
//     sourcePayload: { type: String, default: undefined },

//     /* Staff-uploaded product photo. The mobile app used to write these to a
//        separate productImage collection; it now writes them straight onto the
//        barcode row, which is why they are declared here. Declared rather than
//        left implicit so they survive a non-lean read or a .select(). */
//     imageUrl: { type: String, default: '' },
//     filePath: { type: String, default: '' },
//     mimeType: { type: String, default: '' },
//     originalName: { type: String, default: '' },

//     businessId: { type: String, default: '', index: true },
//     /* THE COMPANY this unit belongs to, as picked in the Barcode Report's
//        Details view ("Company", user 27-10-2026). Kept beside businessId
//        rather than instead of it: businessId stays the plain string every
//        stock report already filters on, and this is the typed reference a
//        new save writes together with it. Null on every row that predates the
//        picker - those read their company through businessId, so nothing has
//        to be backfilled. */
//     companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
//     locationId: { type: String, default: '' },
//     finYear: { type: String, default: '' },

//     /* ==================================================== lifecycle ===== */

//     /* The unit's own barcode number ("9A1135"), from the Barcode Setting
//        counter. NOT the composed value - that is barcodeGenerated
//        ("G1318 * 05178 * 1 * 1"), which the label's bars encode. */
//     barcodeNo: { type: String, default: '', index: true },

//     /* What this unit is, resolved at generation time rather than re-matched
//        on itemCode text at read time. itemCode above stays as the display /
//        legacy key. */
//     itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'item', default: null, index: true },
//     itemName: { type: String, default: '' },

//     /* 'PC' or 'MTR' - which of the two quantity rules applies. */
//     uomType: { type: String, default: 'PC' },
//     uomId: { type: mongoose.Schema.Types.ObjectId, ref: 'uom', default: null },

//     /* 'batch'  - this one barcode stands for the whole quantity
//        'unique' - this barcode stands for exactly one unit */
//     batchType: { type: String, default: 'unique', index: true },

//     /* The quantity this single barcode represents, as a number.
//          PC  + unique -> 1
//          PC  + batch  -> the whole received quantity
//          MTR + unique -> the metres on this one cut
//          MTR + batch  -> the whole received metreage */
//     qtyNum: { type: Number, default: 1 },
//     /* Immutable quantity received on the originating GRC - never decremented
//        when POS partial sales or partial stock transfers reduce qty / qtyNum. */
//     receivedQty: { type: String, default: '' },
//     receivedQtyNum: { type: Number, default: null },

//     /* Opening stock audit fields from HSR Excel import */
//     openingQty: { type: Number, default: 0 },      // Raw "Open Qty" from Excel
//     hsrPurPrice: { type: Number, default: 0 },     // HSR purchase price from Excel

//     /* The stock date and age the opening-stock workbook carries. Declared here
//        so a schema-aware write keeps them (an undeclared path is dropped) and
//        the Master Stock Report reads the workbook's Date/Age instead of falling
//        back to createdAt. Null - not 0 - when unknown: the report treats a
//        missing stockAge as "calculate it from stockDate", and age 0 is a real
//        age. */
//     stockDate: { type: Date, default: null },
//     stockAge: { type: Number, default: null },

//     /* Set on a batch row so the label can print "5 MTR" and a report can tell
//        a 5-metre batch barcode from five 1-metre unique ones. */
//     batchNo: { type: String, default: '' },
//     serialNo: { type: String, default: '' },

//     /* ------------------------------------------------ current state ---- */
//     status: { type: String, default: BARCODE_STATUS.IN_STOCK, index: true },

//     /* Where the unit physically is now. Starts as the GRC's location and is
//        moved by the transfer / receive / return engine. locationId above is
//        left as the ORIGINATING location so the source of a unit stays known. */
//     currentLocationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
//     currentBusinessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
//     currentStockPointId: { type: mongoose.Schema.Types.ObjectId, ref: 'stockPoint', default: null },

//     /* ------------------------------------------- document references --- */
//     grcNo: { type: String, default: '' },
//     transferId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
//     transferNo: { type: String, default: '' },
//     receivedId: { type: mongoose.Schema.Types.ObjectId, default: null },
//     returnId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
//     returnReason: { type: String, default: '' },
//     billingId: { type: mongoose.Schema.Types.ObjectId, default: null },
//     billingNo: { type: String, default: '' },
//     soldAt: { type: Date, default: null },

//     /* ------------------------ barcode genealogy (Tools > Barcode Split) --

//        A child barcode keeps a permanent link to the barcode it came off, the
//        root of its chain, and the split document that made it. The original
//        barcode is never deleted or overwritten, so following parentBarcodeId
//        (or rootBarcodeId directly) always leads back to the received unit.

//        splitDepth 0 is a barcode Barcode Generation made; 1 is its first
//        child; 2 a split of that child, and so on. */
//     parentBarcodeId: { type: mongoose.Schema.Types.ObjectId, ref: 'barcodeLabel', default: null, index: true },
//     rootBarcodeId: { type: mongoose.Schema.Types.ObjectId, ref: 'barcodeLabel', default: null, index: true },
//     splitId: { type: mongoose.Schema.Types.ObjectId, ref: 'barcodeSplit', default: null, index: true },
//     splitFromBarcodeNo: { type: String, default: '' },
//     splitDepth: { type: Number, default: 0 },
//     splitChildCount: { type: Number, default: 0 },
//     totalSplitQty: { type: Number, default: 0 },

//     /* Barcode Merge: the merged unit names the merge document and every source
//        it was made from. Source rows are marked MERGED, never deleted, and
//        carry mergedIntoBarcodeNo so their history reads forwards too. */
//     mergeId: { type: mongoose.Schema.Types.ObjectId, ref: 'barcodeMerge', default: null, index: true },
//     mergedFromBarcodes: { type: [String], default: undefined },
//     mergedIntoBarcodeNo: { type: String, default: '' },

//     /* Selling Price - one of the prices a split/merge requires the operator
//        to enter for the new barcode. Kept beside retailPrice (RSP), wspPrice
//        (WSP) and dpPrice (DP) rather than overloading one of them. */
//     sellingPrice: { type: String, default: '' },

//     /* ------------------------- inter company consignment billing ------
//        A row the RECEIVING branch got through an IC delivery challan carries
//        the challan and the sender's row it came off (written by
//        lib/icStock.js receiveChallanStock since that flow began - declared
//        here so schema-aware reads and writes see them). Strings, exactly as
//        receiveChallanStock stores them. */
//     sourceBarcodeId: { type: String, default: '' },
//     icChallanId: { type: String, default: '', index: true },
//     icChallanNo: { type: String, default: '' },

//     /* Set when the SENDER invoices this unit after the receiver sold it -
//        the Inter Company Sell > Sales Invoice screen's Billed tick. Null =
//        sold by the receiver but not yet billed by the sender. */
//     icBilledId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
//     icBilledNo: { type: String, default: '' },

//     /* EVERY SALE OF THIS ROW (lib/inventory.js sellUnits, 05-10-2026).
//        A batch row holds several pieces / metres, and one bill may take only
//        part of it - so a sale now takes its quantity OFF qtyNum and the row
//        turns SOLD only when nothing is left. Each sale is one entry:
//          { invoiceId, invoiceNo, qty, at, returnedQty,
//            icBilledId, icBilledNo }   (the last two: consignment billing)
//        Written through the raw driver, like the IC fields above. */
//     sales: { type: [mongoose.Schema.Types.Mixed], default: undefined },
//   },
//   { timestamps: true }
// );

// /* --------------------------------------------------------------- indexes --
//    Scanning must be instant at the till and on the transfer screen, and both
//    look a barcode up by number within a business. The rest support the
//    location-wise and status-wise stock queries the reports run. */
// barcodeLabelSchema.index({ barcodeNo: 1, businessId: 1 });
// barcodeLabelSchema.index({ barcodeGenerated: 1, businessId: 1 });
// /* every scan also answers to a unit's old barcode (lib/inventory.js
//    barcodeFilter) - the same index scripts/migrateBarcodeLifecycle.mjs creates */
// barcodeLabelSchema.index({ oldBarcode: 1, businessId: 1 });
// barcodeLabelSchema.index({ status: 1, businessId: 1 });
// barcodeLabelSchema.index({ businessId: 1, status: 1, currentLocationId: 1 });
// barcodeLabelSchema.index({ businessId: 1, itemCode: 1, status: 1 });
// barcodeLabelSchema.index({ transferId: 1, status: 1 });
// barcodeLabelSchema.index({ billingId: 1 });
// /* the sender's "what has the receiver sold" question - rows by challan and
//    state, see /api/ic-item-invoice */
// barcodeLabelSchema.index({ icChallanId: 1, status: 1 });
// barcodeLabelSchema.index({ createdAt: -1 });

// /* There is deliberately NO hook copying barcodeNo and barcodeGenerated into
//    each other. They are two different things - the unit's own number and the
//    composed value - and a copy of one in the other is exactly the half-written
//    record that prints a label with nothing on its right-hand side
//    (lib/barcodeValue.js encodedBarcodeValue, lib/barcodeLabelPrint.js). A
//    screen that needs "the barcode" of a record asks those helpers. */

// // collection pinned lowercase, same reasoning as the models/ directory
// export const BarcodeLabel =
//   mongoose.models.barcodeLabel ||
//   mongoose.model('barcodeLabel', barcodeLabelSchema, 'barcodeLabel');

// export default BarcodeLabel;



















import mongoose from 'mongoose';

/* ==========================================================================
   barcodeLabel - ONE ROW IS ONE UNIT OF STOCK.

   This collection was already the only thing that put stock into the system
   (Barcode Generation writes it, every stock report reads it back). What it
   did not carry was any notion of WHERE a unit currently is or WHAT HAS
   HAPPENED to it, so nothing downstream could tell available stock from sold
   stock, and a barcode could be billed twice.

   The lifecycle block below closes that. It is added to the existing schema
   rather than to a second collection on purpose: a parallel inventory model
   would leave two answers to "what is in stock".

   Current state lives here; how it got here lives in models/StockMovement.js.
   The two are always written together, inside one transaction, by
   lib/inventory.js. Nothing else may write the lifecycle fields.

   The original commercial fields are unchanged and still typed as String -
   they are written straight from form inputs and are read with Number()
   everywhere. qtyNum below is the parsed companion used for arithmetic.
   ========================================================================== */

/* A unit's lifecycle. Every transition is enumerated in lib/inventory.js. */
export const BARCODE_STATUS = {
  IN_STOCK: 'IN_STOCK',                     // available at currentLocationId
  IN_TRANSIT: 'IN_TRANSIT',                 // despatched on a transfer, not yet received
  SOLD: 'SOLD',                             // billed at the till
  RETURN_IN_TRANSIT: 'RETURN_IN_TRANSIT',   // destination sent it back, source has not taken it in
  VOID: 'VOID',                             // returned to vendor (GRT) or its GRC was deleted
  /* brought in from the other ERP's Barcode Report with nothing left in
     stock there - kept for its history (sourceMovements), never scanned,
     sold or counted (lib/barcodeReportImport.js) */
  HISTORY: 'HISTORY',
  /* consumed by Tools > Barcode Merge. The row is kept for genealogy and for
     its source-movement history; it holds no stock of its own any more. */
  MERGED: 'MERGED',
};

/* One row of the other ERP's stock movement list for a barcode, as its
   Details page showed it. History only: this ERP's own stock is the
   stockMovement ledger, which an import does not write these into (user,
   2026-09-29). `key` dedupes a re-import (lib/barcodeReportImport.js
   movementKey). */
const sourceMovementSchema = new mongoose.Schema({
  key: { type: String, default: '' },
  location: { type: String, default: '' },
  locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null },
  docDate: { type: Date, default: null },
  docType: { type: String, default: '' },
  docNo: { type: String, default: '' },
  party: { type: String, default: '' },
  particulars: { type: String, default: '' },
  stockPoint: { type: String, default: '' },
  stockPointId: { type: mongoose.Schema.Types.ObjectId, ref: 'stockPoint', default: null },
  receipts: { type: Number, default: 0 },
  issues: { type: Number, default: 0 },
  balance: { type: Number, default: 0 },
  qty: { type: Number, default: 0 },
  finalPrice: { type: Number, default: 0 },
  netAmount: { type: Number, default: 0 },
  /* receipts and issues are quantities (an issue printed -1 is 1); this is
     the direction: receipts - issues */
  signedQty: { type: Number, default: 0 },
}, { _id: false });

/* The other ERP's stock-by-location summary for a barcode. */
const sourceStockSchema = new mongoose.Schema({
  location: { type: String, default: '' },
  locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null },
  stockPoint: { type: String, default: '' },
  stockPointId: { type: mongoose.Schema.Types.ObjectId, ref: 'stockPoint', default: null },
  qty: { type: Number, default: 0 },
}, { _id: false });

const barcodeLabelSchema = new mongoose.Schema(
  {
    grcId: { type: String, default: '', index: true },
    supplierId: { type: String, default: '' },
    groupId: { type: String, default: '' },
    oldBarcode: { type: String, default: '' },
    itemCode: { type: String, default: '', index: true },
    batchUnique: { type: String, default: '' },
    billSlNo: { type: String, default: '' },
    seq: { type: String, default: '' },
    dummy: { type: String, default: '' },
    supplierDescription: { type: String, default: '' },
    qty: { type: String, default: '' },
    /* How many cuts the received metreage was split into, as the Barcode
       Generation grid shows it. No stock arithmetic reads it - it is kept so
       an edited No. of Cut survives a reload instead of reverting to blank. */
    noOfCuts: { type: String, default: '' },
    /* The screen's own id for the row this unit was created from (Add Item,
       the ITEMS sheet, an import). A Submit repeated before the screen has
       re-read the GRC sends that id again, and the save matches it instead of
       inserting the row twice (lib/barcodeRowSync.js). Identity only - never
       shown and never edited. */
    clientRowId: { type: String, default: '' },
    uom: { type: String, default: '' },
    hsn: { type: String, default: '' },
    purRate: { type: String, default: '' },
    /* The purchase rate written through the Purchase Rate Code Master's
       digit -> letter table (Masters -> Purchase Rate Code Master). Stored
       ALONGSIDE purRate, never instead of it: purRate stays the real number
       every report and valuation reads, and this is only what gets printed.
       Empty when no mapping is configured - nothing is ever encoded with a
       built-in default alphabet. */
    encodedPurRate: { type: String, default: '' },
    disc: { type: String, default: '' },
    finalNet: { type: String, default: '' },
    gst: { type: String, default: '' },
    printDescription: { type: String, default: '' },
    /* Short product description shown beside Print Description on the Barcode
       Report. Kept separate from printDescription (the text printed on the
       label) - older rows carry only printDescription, so readers fall back to
       it when this is blank. */
    description: { type: String, default: '' },
    /* The GST slab chosen on the Barcode Report - the tax master row whose
       rate was copied into `gst`. Null on rows that only carry the number. */
    gstSlabId: { type: mongoose.Schema.Types.ObjectId, ref: 'tax', default: null },
    retailPrice: { type: String, default: '' },
    disc2: { type: String, default: '' },
    offerPrice: { type: String, default: '' },
    wspPrice: { type: String, default: '' },
    dpPrice: { type: String, default: '' },
    /* The rest of the Barcode Generation ITEMS grid's columns, every one of
       which the operator can type into (2026-09-29) - stored so a value typed
       there survives Submit and a reload. The pricing inputs behind the
       prices above, and the metreage the cuts came from. Nothing that counts
       stock or money reads them: the GRC totals read finalNet, and `disc`
       above stays the percentage grcTotals has always read. RSP is not here -
       it is retailPrice. */
    totalMtr: { type: String, default: '' },
    discountType: { type: String, default: '' },
    discount: { type: String, default: '' },
    disc1: { type: String, default: '' },
    wsp: { type: String, default: '' },
    dp: { type: String, default: '' },
    rspOfferPct: { type: String, default: '' },
    wspOfferPct: { type: String, default: '' },
    dpOfferPct: { type: String, default: '' },
    markupRSP: { type: String, default: '' },
    markupWSP: { type: String, default: '' },
    markupDP: { type: String, default: '' },
    goodsType: { type: String, default: '' },
   sm: { type: String, default: '' },
   p_m_f: { type: String, default: '' },
    fma: { type: String, default: '' },
    silkMark: { type: String, default: '' },
    barcodeGenerated: { type: String, default: '', index: true },
    customFields: { type: mongoose.Schema.Types.Mixed, default: {} },
    /* Where a unit came from when it was NOT received on a GRC here - the
       Barcode Report import stamps ORBITEERP_BARCODE_REPORT
       (lib/barcodeReportImport.js), the warehouse workbook seed WHSTK_EXCEL.
       '' for every barcode Barcode Generation made. Declared so a write
       through this model keeps it (an undeclared field is dropped). */
    source: { type: String, default: '' },
    /* What the other ERP's Barcode Report Details page says about a unit
       imported from it, where this ERP has no master of its own for it
       (a Design master does not exist; the supplier's own state is left as
       the supplier master has it). Everything with a master is linked
       instead - itemId (group, sub group, HSN, GST slab through the item),
       supplierId, locationId. */
    designNo: { type: String, default: '' },
    supplierTaxRegion: { type: String, default: '' },
    sourceMovements: { type: [sourceMovementSchema], default: undefined },
    sourceStock: { type: [sourceStockSchema], default: undefined },
    /* receipts / issues / balance / net amount as the source printed them,
       and as worked out from sourceMovements - kept both, so a mismatch
       stays visible */
    sourceTotals: { type: mongoose.Schema.Types.Mixed, default: undefined },
    /* the text / cells the unit was read from, for traceability */
    sourcePayload: { type: String, default: undefined },

    /* Staff-uploaded product photo. The mobile app used to write these to a
       separate productImage collection; it now writes them straight onto the
       barcode row, which is why they are declared here. Declared rather than
       left implicit so they survive a non-lean read or a .select(). */
    imageUrl: { type: String, default: '' },
    filePath: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    originalName: { type: String, default: '' },

    /* E-COM IMAGES (19-12-2026) - photos uploaded from the mobile app's
       E-com Login, for the e-commerce project. Up to 6 per barcode, never
       replaced; separate from the staff photo above. Each entry:
       { _id, imageUrl, filePath, mimeType, originalName, uploadedAt,
         source: 'ecom', uploadedById, uploadedBy }. Written by the mobile
       backend (POST /api/barcode/ecom-images). */
    ecomImages: { type: [mongoose.Schema.Types.Mixed], default: undefined },

    businessId: { type: String, default: '', index: true },
    /* THE COMPANY this unit belongs to, as picked in the Barcode Report's
       Details view ("Company", user 27-10-2026). Kept beside businessId
       rather than instead of it: businessId stays the plain string every
       stock report already filters on, and this is the typed reference a
       new save writes together with it. Null on every row that predates the
       picker - those read their company through businessId, so nothing has
       to be backfilled. */
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    locationId: { type: String, default: '' },
    finYear: { type: String, default: '' },

    /* ==================================================== lifecycle ===== */

    /* The unit's own barcode number ("9A1135"), from the Barcode Setting
       counter. NOT the composed value - that is barcodeGenerated
       ("G1318 * 05178 * 1 * 1"), which the label's bars encode. */
    barcodeNo: { type: String, default: '', index: true },

    /* What this unit is, resolved at generation time rather than re-matched
       on itemCode text at read time. itemCode above stays as the display /
       legacy key. */
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'item', default: null, index: true },
    itemName: { type: String, default: '' },

    /* 'PC' or 'MTR' - which of the two quantity rules applies. */
    uomType: { type: String, default: 'PC' },
    uomId: { type: mongoose.Schema.Types.ObjectId, ref: 'uom', default: null },

    /* 'batch'  - this one barcode stands for the whole quantity
       'unique' - this barcode stands for exactly one unit */
    batchType: { type: String, default: 'unique', index: true },

    /* The quantity this single barcode represents, as a number.
         PC  + unique -> 1
         PC  + batch  -> the whole received quantity
         MTR + unique -> the metres on this one cut
         MTR + batch  -> the whole received metreage */
    qtyNum: { type: Number, default: 1 },
    /* Immutable quantity received on the originating GRC - never decremented
       when POS partial sales or partial stock transfers reduce qty / qtyNum. */
    receivedQty: { type: String, default: '' },
    receivedQtyNum: { type: Number, default: null },

    /* Opening stock audit fields from HSR Excel import */
    openingQty: { type: Number, default: 0 },      // Raw "Open Qty" from Excel
    hsrPurPrice: { type: Number, default: 0 },     // HSR purchase price from Excel

    /* The stock date and age the opening-stock workbook carries. Declared here
       so a schema-aware write keeps them (an undeclared path is dropped) and
       the Master Stock Report reads the workbook's Date/Age instead of falling
       back to createdAt. Null - not 0 - when unknown: the report treats a
       missing stockAge as "calculate it from stockDate", and age 0 is a real
       age. */
    stockDate: { type: Date, default: null },
    stockAge: { type: Number, default: null },

    /* Set on a batch row so the label can print "5 MTR" and a report can tell
       a 5-metre batch barcode from five 1-metre unique ones. */
    batchNo: { type: String, default: '' },
    serialNo: { type: String, default: '' },

    /* ------------------------------------------------ current state ---- */
    /* Library stock transitions still run through lib/inventory.js. The one
       approved manual status override (Barcode Report -> Status dropdown,
       Super Admin / Admin with Edit Barcode Status) updates ONLY this field,
       updatedBy and a barcodeauditlog row through
       app/api/reports/barcode-detail - no quantity, location or movement
       change. */
    status: { type: String, default: BARCODE_STATUS.IN_STOCK, index: true },
    /* Who last changed the status manually (and when):
       { userId, name, email, at }. Null until a manual status change. */
    updatedBy: { type: mongoose.Schema.Types.Mixed, default: null },

    /* Where the unit physically is now. Starts as the GRC's location and is
       moved by the transfer / receive / return engine. locationId above is
       left as the ORIGINATING location so the source of a unit stays known. */
    currentLocationId: { type: mongoose.Schema.Types.ObjectId, ref: 'companyLocation', default: null, index: true },
    currentBusinessId: { type: mongoose.Schema.Types.ObjectId, ref: 'business', default: null, index: true },
    currentStockPointId: { type: mongoose.Schema.Types.ObjectId, ref: 'stockPoint', default: null },
    storeReceiptState: String,
    dcReservation: {
      type: new mongoose.Schema({
        dcId: mongoose.Schema.Types.ObjectId,
        dcNo: String,
        barcodeKey: String,
        businessId: String,
        locationId: String,
        qty: Number,
        reservedBy: String,
        reservedAt: Date,
      }, { _id: false }),
      default: undefined,
    },
    storeDestinationLocationId: String,
    storeChallanId: String,
    storeInvoiceId: String,
    storeReturnRestoredFromId: String,

    /* ------------------------------------------- document references --- */
    grcNo: { type: String, default: '' },
    transferId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    transferNo: { type: String, default: '' },
    receivedId: { type: mongoose.Schema.Types.ObjectId, default: null },
    returnId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    returnReason: { type: String, default: '' },
    billingId: { type: mongoose.Schema.Types.ObjectId, default: null },
    billingNo: { type: String, default: '' },
    soldAt: { type: Date, default: null },

    /* ------------------------ barcode genealogy (Tools > Barcode Split) --

       A child barcode keeps a permanent link to the barcode it came off, the
       root of its chain, and the split document that made it. The original
       barcode is never deleted or overwritten, so following parentBarcodeId
       (or rootBarcodeId directly) always leads back to the received unit.

       splitDepth 0 is a barcode Barcode Generation made; 1 is its first
       child; 2 a split of that child, and so on. */
    parentBarcodeId: { type: mongoose.Schema.Types.ObjectId, ref: 'barcodeLabel', default: null, index: true },
    rootBarcodeId: { type: mongoose.Schema.Types.ObjectId, ref: 'barcodeLabel', default: null, index: true },
    splitId: { type: mongoose.Schema.Types.ObjectId, ref: 'barcodeSplit', default: null, index: true },
    splitFromBarcodeNo: { type: String, default: '' },
    splitDepth: { type: Number, default: 0 },
    splitChildCount: { type: Number, default: 0 },
    totalSplitQty: { type: Number, default: 0 },

    /* Barcode Merge: the merged unit names the merge document and every source
       it was made from. Source rows are marked MERGED, never deleted, and
       carry mergedIntoBarcodeNo so their history reads forwards too. */
    mergeId: { type: mongoose.Schema.Types.ObjectId, ref: 'barcodeMerge', default: null, index: true },
    mergedFromBarcodes: { type: [String], default: undefined },
    mergedIntoBarcodeNo: { type: String, default: '' },

    /* Selling Price - one of the prices a split/merge requires the operator
       to enter for the new barcode. Kept beside retailPrice (RSP), wspPrice
       (WSP) and dpPrice (DP) rather than overloading one of them. */
    sellingPrice: { type: String, default: '' },

    /* ------------------------- inter company consignment billing ------
       A row the RECEIVING branch got through an IC delivery challan carries
       the challan and the sender's row it came off (written by
       lib/icStock.js receiveChallanStock since that flow began - declared
       here so schema-aware reads and writes see them). Strings, exactly as
       receiveChallanStock stores them. */
    sourceBarcodeId: { type: String, default: '' },
    icChallanId: { type: String, default: '', index: true },
    icChallanNo: { type: String, default: '' },

    /* Set when the SENDER invoices this unit after the receiver sold it -
       the Inter Company Sell > Sales Invoice screen's Billed tick. Null =
       sold by the receiver but not yet billed by the sender. */
    icBilledId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    icBilledNo: { type: String, default: '' },

    /* EVERY SALE OF THIS ROW (lib/inventory.js sellUnits, 05-10-2026).
       A batch row holds several pieces / metres, and one bill may take only
       part of it - so a sale now takes its quantity OFF qtyNum and the row
       turns SOLD only when nothing is left. Each sale is one entry:
         { invoiceId, invoiceNo, qty, at, returnedQty,
           icBilledId, icBilledNo }   (the last two: consignment billing)
       Written through the raw driver, like the IC fields above. */
    sales: { type: [mongoose.Schema.Types.Mixed], default: undefined },
  },
  { timestamps: true }
);

/* --------------------------------------------------------------- indexes --
   Scanning must be instant at the till and on the transfer screen, and both
   look a barcode up by number within a business. The rest support the
   location-wise and status-wise stock queries the reports run. */
barcodeLabelSchema.index({ barcodeNo: 1, businessId: 1 });
barcodeLabelSchema.index({ 'dcReservation.dcId': 1, 'dcReservation.barcodeKey': 1 }, { sparse: true });
barcodeLabelSchema.index({ barcodeGenerated: 1, businessId: 1 });
/* every scan also answers to a unit's old barcode (lib/inventory.js
   barcodeFilter) - the same index scripts/migrateBarcodeLifecycle.mjs creates */
barcodeLabelSchema.index({ oldBarcode: 1, businessId: 1 });
barcodeLabelSchema.index({ status: 1, businessId: 1 });
barcodeLabelSchema.index({ businessId: 1, status: 1, currentLocationId: 1 });
barcodeLabelSchema.index({ businessId: 1, itemCode: 1, status: 1 });
barcodeLabelSchema.index({ transferId: 1, status: 1 });
barcodeLabelSchema.index({ billingId: 1 });
/* the sender's "what has the receiver sold" question - rows by challan and
   state, see /api/ic-item-invoice */
barcodeLabelSchema.index({ icChallanId: 1, status: 1 });
barcodeLabelSchema.index({ createdAt: -1 });

/* There is deliberately NO hook copying barcodeNo and barcodeGenerated into
   each other. They are two different things - the unit's own number and the
   composed value - and a copy of one in the other is exactly the half-written
   record that prints a label with nothing on its right-hand side
   (lib/barcodeValue.js encodedBarcodeValue, lib/barcodeLabelPrint.js). A
   screen that needs "the barcode" of a record asks those helpers. */

// collection pinned lowercase, same reasoning as the models/ directory
export const BarcodeLabel =
  mongoose.models.barcodeLabel ||
  mongoose.model('barcodeLabel', barcodeLabelSchema, 'barcodeLabel');

export default BarcodeLabel;
